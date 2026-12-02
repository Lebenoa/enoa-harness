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
        `${BOTS_ROUTE}/options`,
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

  it('creates the home from the harness home when no dataDir is given', async () => {
    const { dir, close } = await dataDir()
    const previous = process.env.ENOA_HOME
    process.env.ENOA_HOME = dir
    try {
      const routes = new Map<string, Handler>()
      const ctx = {
        webServer: { register: ({ path, handler }: { path: string; handler: Handler }) => { routes.set(path, handler); return () => {} } },
        effect: (factory: () => unknown) => factory(),
        provide: () => {},
      }
      apply(ctx as never, {})
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      await expect(stat(join(dir, 'bots', 'scout', 'BOT.md'))).resolves.toBeDefined()
    } finally {
      if (previous === undefined) delete process.env.ENOA_HOME
      else process.env.ENOA_HOME = previous
      await close()
    }
  })

  it('honours a configured memory ceiling', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = new Map<string, Handler>()
      const ctx = {
        webServer: { register: ({ path, handler }: { path: string; handler: Handler }) => { routes.set(path, handler); return () => {} } },
        effect: (factory: () => unknown) => factory(),
        provide: () => {},
      }
      apply(ctx as never, { dataDir: dir, maxMemoryChars: 40 })
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      const refused = await call(routes.get(`${BOTS_ROUTE}/remember`)!, { body: { bot: 'scout', note: 'x'.repeat(30) } })
      expect(refused).toMatchObject({ status: 400, body: { error: expect.stringMatching(/40 characters/u) } })
    } finally { await close() }
  })

  it('leaves an existing instruction file alone when a bot is recreated elsewhere', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mount(dir)
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout', role: 'first' } })
      const written = await readFile(join(dir, 'scout', 'BOT.md'), 'utf8')
      expect(written).toMatch(/first/u)
      // A second registry entry cannot reuse the slug, so the file stays as written.
      const duplicate = await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout', role: 'second' } })
      expect(duplicate.status).toBe(400)
      expect(await readFile(join(dir, 'scout', 'BOT.md'), 'utf8')).toBe(written)
    } finally { await close() }
  })

  it('refuses an empty memory note', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mount(dir)
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      const empty = await call(routes.get(`${BOTS_ROUTE}/remember`)!, { body: { bot: 'scout', note: '   ' } })
      expect(empty).toMatchObject({ status: 400, body: { error: expect.stringMatching(/cannot be empty/u) } })
    } finally { await close() }
  })

  it('reads a bot whose memory file was removed, and writes it back on a note', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mount(dir)
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      const { rm } = await import('node:fs/promises')
      await rm(join(dir, 'scout', 'MEMORY.md'))
      const read = await call(routes.get(`${BOTS_ROUTE}/bot`)!, { url: `${BOTS_ROUTE}/bot?name=scout` })
      expect(read.body.memory).toBe('')
      const noted = await call(routes.get(`${BOTS_ROUTE}/remember`)!, { body: { bot: 'scout', note: 'first' } })
      expect(noted.status).toBe(200)
      expect(await readFile(join(dir, 'scout', 'MEMORY.md'), 'utf8')).toMatch(/# Memory\n- .*first/u)
    } finally { await close() }
  })

  it('refuses a body that is not a JSON object', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mount(dir)
      const handler = routes.get(`${BOTS_ROUTE}/create`)!
      const chunks = [Buffer.from('7')]
      const request = Object.assign((async function* () { for (const chunk of chunks) yield chunk })(), { method: 'POST', url: '/' })
      let body = ''
      await handler(request, { writeHead: () => {}, end: (value: string) => { body = value } })
      expect(JSON.parse(body)).toMatchObject({ error: expect.stringMatching(/JSON object body/u) })
    } finally { await close() }
  })

  it('keeps files a person already wrote in a bot home', async () => {
    const { dir, close } = await dataDir()
    try {
      const { mkdir, writeFile } = await import('node:fs/promises')
      await mkdir(join(dir, 'scout'), { recursive: true })
      await writeFile(join(dir, 'scout', 'BOT.md'), '# mine\n', 'utf8')
      await writeFile(join(dir, 'scout', 'MEMORY.md'), '# Memory\n- keep me\n', 'utf8')
      const routes = mount(dir)
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      const read = await call(routes.get(`${BOTS_ROUTE}/bot`)!, { url: `${BOTS_ROUTE}/bot?name=scout` })
      expect(read.body.identity).toBe('# mine\n')
      expect(read.body.memory).toMatch(/keep me/u)
    } finally { await close() }
  })

  it('reports an unreadable instruction file instead of pretending the bot is empty', async () => {
    const { dir, close } = await dataDir()
    try {
      const { mkdir } = await import('node:fs/promises')
      // A directory where the file belongs makes the read fail with something
      // other than "absent", which must not read as an empty identity.
      await mkdir(join(dir, 'scout', 'BOT.md'), { recursive: true })
      const routes = mount(dir)
      const created = await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      expect(created).toMatchObject({ status: 400, body: { error: expect.stringMatching(/EISDIR|illegal operation|directory/iu) } })
    } finally { await close() }
  })

  it('reads a bot whose identity file was removed', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mount(dir)
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      const { rm } = await import('node:fs/promises')
      await rm(join(dir, 'scout', 'BOT.md'))
      const read = await call(routes.get(`${BOTS_ROUTE}/bot`)!, { url: `${BOTS_ROUTE}/bot?name=scout` })
      expect(read.body.identity).toBe('')
    } finally { await close() }
  })

  it('refuses a note for a bot that is not registered', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mount(dir)
      const refused = await call(routes.get(`${BOTS_ROUTE}/remember`)!, { body: { bot: 'ghost', note: 'x' } })
      expect(refused).toMatchObject({ status: 400, body: { error: expect.stringMatching(/no bot named "ghost"/u) } })
    } finally { await close() }
  })

  it('leaves the other bots untouched when one gains a note', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mount(dir)
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'atlas' } })
      const noted = await call(routes.get(`${BOTS_ROUTE}/remember`)!, { body: { bot: 'scout', note: 'one' } })
      expect(noted.status).toBe(200)
      const listed = await call(routes.get(`${BOTS_ROUTE}/bots`)!, { method: 'GET' })
      expect((listed.body.bots as { name: string }[]).map(bot => bot.name)).toEqual(['scout', 'atlas'])
    } finally { await close() }
  })

  it('accepts an empty body and reports the missing name', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mount(dir)
      const refused = await call(routes.get(`${BOTS_ROUTE}/create`)!)
      expect(refused).toMatchObject({ status: 400, body: { error: expect.stringMatching(/at least one letter or digit/u) } })
    } finally { await close() }
  })

  it('answers a request that carries no url or parameters', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mount(dir)
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      const noName = await call(routes.get(`${BOTS_ROUTE}/bot`)!, { url: `${BOTS_ROUTE}/bot` })
      expect(noName.status).toBe(400)
      const noUrl = await call(routes.get(`${BOTS_ROUTE}/bots`)!, { method: 'GET', url: undefined })
      expect(noUrl.status).toBe(200)
    } finally { await close() }
  })

  it('treats an empty note body as an empty note', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mount(dir)
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      const refused = await call(routes.get(`${BOTS_ROUTE}/remember`)!, { body: {} })
      expect(refused).toMatchObject({ status: 400, body: { error: expect.stringMatching(/cannot be empty/u) } })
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

describe('requests without a url', () => {
  it('reads the route defaults instead of throwing', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mount(dir)
      // No url property at all: the route falls back to '/', which carries no name.
      const request = Object.assign((async function* () {})(), { method: 'GET' })
      let body = ''
      await routes.get(`${BOTS_ROUTE}/bot`)!(request, { writeHead: () => {}, end: (value: string) => { body = value } })
      expect(JSON.parse(body)).toMatchObject({ error: expect.stringMatching(/at least one letter or digit/u) })
    } finally { await close() }
  })
})

describe('creation choices', () => {
  it('offers one computer and one agent, and stores the chosen ones', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mount(dir)
      const options = await call(routes.get(`${BOTS_ROUTE}/options`)!, { method: 'GET' })
      expect(options.status).toBe(200)
      const body = options.body as { computers: { id: string }[]; agents: { id: string }[] }
      expect(body.computers).toHaveLength(1)
      expect(body.agents).toHaveLength(1)
      const created = await call(routes.get(`${BOTS_ROUTE}/create`)!, {
        body: { name: 'scout', role: 'watches CI', computer: 'local', agent: 'default' },
      })
      expect(created.body.bot).toMatchObject({ name: 'scout', computer: { id: 'local' }, agent: { id: 'default' } })
      const stored = JSON.parse(await readFile(join(dir, 'bots.json'), 'utf8')) as { bots: { computer?: { id: string } }[] }
      expect(stored.bots[0]?.computer?.id).toBe('local')
    } finally { await close() }
  })

  it('starts a bot with no choices when the panel sends none', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mount(dir)
      const created = await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      expect(created.body.bot).toMatchObject({ name: 'scout', computer: null, agent: null })
      const stored = JSON.parse(await readFile(join(dir, 'bots.json'), 'utf8')) as { bots: { computer?: unknown }[] }
      expect(stored.bots[0]?.computer).toBeUndefined()
    } finally { await close() }
  })
})
describe('host platform label', () => {
  it('names the computer after the platform the Host runs on', async () => {
    const { dir, close } = await dataDir()
    const original = process.platform
    try {
      for (const [platform, label] of [['win32', 'Local Windows'], ['darwin', 'Local macOS'], ['linux', 'Local Linux']] as const) {
        Object.defineProperty(process, 'platform', { value: platform, configurable: true })
        const routes = mount(dir)
        const body = (await call(routes.get(`${BOTS_ROUTE}/options`)!, { method: 'GET' })).body as { computers: { label: string }[] }
        expect(body.computers[0]?.label).toBe(label)
      }
    } finally {
      Object.defineProperty(process, 'platform', { value: original, configurable: true })
      await close()
    }
  })
})
