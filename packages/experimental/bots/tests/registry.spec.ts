/**
 * The bot registry and its panel routes: what a create writes, what a note
 * appends, and which refusals stay refusals.
 */
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { apply, BotError, BOTS_ROUTE, slugOf } from '../src/index.ts'

const roots: string[] = []

/** A scratch data directory for one test. */
async function dataDir(): Promise<{ dir: string; close: () => Promise<void> }> {
  const dir = await mkdtemp(join(tmpdir(), 'bots-'))
  roots.push(dir)
  return { dir, close: async () => { await rm(dir, { recursive: true, force: true }) } }
}

type Handler = (req: unknown, res: unknown, peer?: unknown) => Promise<void>

/** Mount the plugin into a stubbed host and return its routes. */
function mount(dir: string): Map<string, Handler> {
  const routes = new Map<string, Handler>()
  const provided = new Map<string, unknown>()
  const ctx = {
    webServer: {
      register: ({ path, handler }: { path: string; handler: Handler }) => {
        routes.set(path, handler)
        return () => { routes.delete(path) }
      },
    },
    effect: (factory: () => unknown) => factory(),
    // Cordis refuses `set` for an undeclared key, so the plugin declares `bots` first.
    provide: (name: string, value: unknown) => {
      if (provided.has(name)) throw new Error(`${name} is already provided`)
      provided.set(name, value)
    },
  }
  apply(ctx as never, { dataDir: dir })
  if (!provided.has('bots')) throw new Error('the plugin did not provide the bots service')
  return routes
}

/** Drive one route with an optional JSON body. */
async function call(
  handler: Handler,
  options: { method?: string; body?: unknown; url?: string } = {},
): Promise<{ status: number; body: Record<string, unknown> }> {
  const chunks = options.body === undefined ? [] : [Buffer.from(JSON.stringify(options.body))]
  const request = Object.assign((async function* () { for (const chunk of chunks) yield chunk })(), {
    method: options.method ?? 'POST',
    url: options.url ?? '/',
  })
  let status = 0
  let text = ''
  const response = { writeHead: (code: number) => { status = code }, end: (value: string) => { text = value } }
  await handler(request, response, { principal: { kind: 'owner' } })
  return { status, body: JSON.parse(text) as Record<string, unknown> }
}

afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true })
})

describe('bot identity', () => {
  it('slugs a display name into a home directory', () => {
    expect(slugOf('Release Captain')).toBe('release-captain')
  })

  it('refuses a name with nothing usable in it', () => {
    expect(() => slugOf('   ')).toThrow(BotError)
    expect(() => slugOf('!@#')).toThrow(/at least one letter or digit/u)
  })

  it('refuses a name longer than the directory form allows', () => {
    expect(() => slugOf('a'.repeat(33))).toThrow(/at most 32 characters/u)
  })
})

describe('panel routes', () => {
  it('registers exactly the four routes the panel calls', async () => {
    const { dir, close } = await dataDir()
    try {
      expect([...mount(dir).keys()].sort()).toEqual([
        `${BOTS_ROUTE}/bot`,
        `${BOTS_ROUTE}/bots`,
        `${BOTS_ROUTE}/create`,
        `${BOTS_ROUTE}/remember`,
      ])
    } finally { await close() }
  })

  it('creates a bot, scaffold both files, and lists it', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mount(dir)
      const created = await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'Release Captain', role: 'cuts releases' } })
      expect(created).toMatchObject({ status: 200, body: { bot: { name: 'release-captain', role: 'cuts releases' } } })
      expect(await readFile(join(dir, 'release-captain', 'BOT.md'), 'utf8')).toMatch(/cuts releases/u)
      expect(await readFile(join(dir, 'release-captain', 'MEMORY.md'), 'utf8')).toBe('# Memory\n\n')
      const listed = await call(routes.get(`${BOTS_ROUTE}/bots`)!, { method: 'GET' })
      expect(listed.body.bots).toEqual([{ name: 'release-captain', role: 'cuts releases', updatedAt: expect.any(Number) }])
    } finally { await close() }
  })

  it('refuses a duplicate name instead of overwriting the first home', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mount(dir)
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      const again = await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      expect(again).toMatchObject({ status: 400, body: { error: expect.stringMatching(/already exists/u) } })
    } finally { await close() }
  })

  it('appends a note and reads it back with the instructions', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mount(dir)
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout', role: 'watches CI' } })
      const noted = await call(routes.get(`${BOTS_ROUTE}/remember`)!, { body: { bot: 'scout', note: 'Flaky: auth suite' } })
      expect(noted).toMatchObject({ status: 200, body: { name: 'scout', memoryChars: expect.any(Number) } })
      const detail = await call(routes.get(`${BOTS_ROUTE}/bot`)!, { url: `${BOTS_ROUTE}/bot?name=scout` })
      expect(detail.body.identity).toMatch(/watches CI/u)
      expect(detail.body.memory).toMatch(/Flaky: auth suite/u)
    } finally { await close() }
  })

  it('refuses a memory note that would exceed the configured size', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mount(dir)
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      const tooBig = await call(routes.get(`${BOTS_ROUTE}/remember`)!, { body: { bot: 'scout', note: 'x'.repeat(5000) } })
      expect(tooBig).toMatchObject({ status: 400, body: { error: expect.stringMatching(/would exceed/u) } })
    } finally { await close() }
  })

  it('reports an unknown bot rather than inventing an empty one', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mount(dir)
      const missing = await call(routes.get(`${BOTS_ROUTE}/bot`)!, { url: `${BOTS_ROUTE}/bot?name=ghost` })
      expect(missing).toMatchObject({ status: 400, body: { error: expect.stringMatching(/no bot named "ghost"/u) } })
    } finally { await close() }
  })

  it('keeps a corrupt registry a failure instead of an empty one', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mount(dir)
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      await import('node:fs/promises').then(fs => fs.writeFile(join(dir, 'bots.json'), '{"version":9}', 'utf8'))
      const broken = await call(routes.get(`${BOTS_ROUTE}/bots`)!, { method: 'GET' })
      expect(broken).toMatchObject({ status: 400, body: { error: expect.stringMatching(/not a version 1 bot registry/u) } })
      await expect(stat(join(dir, 'scout', 'BOT.md'))).resolves.toBeDefined()
    } finally { await close() }
  })
})
