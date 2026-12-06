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
    // No agent runtime in the plain mount: chat refuses with a clear message.
    get: () => undefined,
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
        `${BOTS_ROUTE}/chat`,
        `${BOTS_ROUTE}/create`,
        `${BOTS_ROUTE}/messages`,
        `${BOTS_ROUTE}/options`,
        `${BOTS_ROUTE}/remember`,
        `${BOTS_ROUTE}/send`,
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
      expect(listed.body.bots).toEqual([{ name: 'release-captain', role: 'cuts releases', updatedAt: expect.any(Number), sessionId: null }])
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
      const noUrl = await call(routes.get(`${BOTS_ROUTE}/bots`)!, { method: 'GET' })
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

describe('bot chat session', () => {
  /** A stubbed agent runtime around one created session. */
  function chatServices(): {
    services: Record<string, unknown>
    created: { sessionId?: string; preset?: string | undefined; sections: { name: string; text: string }[] }[]
    resumed: string[]
    live: Map<string, unknown>
  } {
    const created: { sessionId?: string; preset?: string | undefined; sections: { name: string; text: string }[] }[] = []
    const resumed: string[] = []
    const live = new Map<string, unknown>()
    const services: Record<string, unknown> = {
      agents: {
        get: (id: string) => live.get(id),
        create: async (options: { sessionId: string; setup: (ctx: unknown) => Promise<void> }) => {
          const record: { sessionId: string; preset?: string; sections: { name: string; text: string }[] } = {
            sessionId: options.sessionId,
            sections: [],
          }
          created.push(record)
          await options.setup({
            systemPrompt: {
              getSectionOrder: () => 100,
              section: (entry: { name: string; text: string }) => {
                record.sections.push({ name: entry.name, text: entry.text })
                return () => {}
              },
            },
          })
          live.set(options.sessionId, {})
          return { agent: { session: { id: options.sessionId } }, dispose: async () => {} }
        },
        resume: async (options: { resumeSessionId: string; setup: (ctx: unknown) => Promise<void> }) => {
          resumed.push(options.resumeSessionId)
          await options.setup({
            systemPrompt: {
              getSectionOrder: () => 100,
              section: () => () => {},
            },
          })
          return { agent: { session: { id: options.resumeSessionId } }, dispose: async () => {} }
        },
      },
      agentPresets: {
        mount: async (_ctx: unknown, id?: string) => {
          const last = created.at(-1)
          if (last !== undefined) last.preset = id
          return {}
        },
      },
    }
    return { services, created, resumed, live }
  }

  it('creates the session with the bot instructions as prompt sections', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = new Map<string, Handler>()
      const harness = chatServices()
      const ctx = {
        webServer: { register: ({ path, handler }: { path: string; handler: Handler }) => { routes.set(path, handler); return () => {} } },
        effect: (factory: () => unknown) => factory(),
        provide: () => {},
        get: (name: string) => harness.services[name],
      }
      apply(ctx as never, { dataDir: dir, agentPreset: 'reviewer' })
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout', role: 'watches CI' } })
      await call(routes.get(`${BOTS_ROUTE}/remember`)!, { body: { bot: 'scout', note: 'Flaky: auth' } })

      const opened = await call(routes.get(`${BOTS_ROUTE}/chat`)!, { body: { bot: 'scout' } })
      expect(opened.status).toBe(200)
      expect(opened.body.sessionId).toMatch(/^session-/u)
      const session = harness.created[0]!
      expect(session.preset).toBe('reviewer')
      expect(session.sections.map(section => section.name)).toEqual(['bots:identity', 'bots:memory'])
      expect(session.sections[0]!.text).toContain('watches CI')
      expect(session.sections[1]!.text).toContain('Flaky: auth')

      // A second open resumes the same conversation instead of starting another.
      const again = await call(routes.get(`${BOTS_ROUTE}/chat`)!, { body: { bot: 'scout' } })
      expect(again.body.sessionId).toBe(opened.body.sessionId)
      expect(harness.created).toHaveLength(1)
    } finally { await close() }
  })

  it('resumes a remembered session that is no longer live', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = new Map<string, Handler>()
      const harness = chatServices()
      const ctx = {
        webServer: { register: ({ path, handler }: { path: string; handler: Handler }) => { routes.set(path, handler); return () => {} } },
        effect: (factory: () => unknown) => factory(),
        provide: () => {},
        get: (name: string) => harness.services[name],
      }
      apply(ctx as never, { dataDir: dir })
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      const first = await call(routes.get(`${BOTS_ROUTE}/chat`)!, { body: { bot: 'scout' } })
      harness.live.clear()

      const second = await call(routes.get(`${BOTS_ROUTE}/chat`)!, { body: { bot: 'scout' } })
      expect(second.body.sessionId).toBe(first.body.sessionId)
      expect(harness.resumed).toEqual([first.body.sessionId])
    } finally { await close() }
  })

  it('skips the memory section for a bot that has none', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = new Map<string, Handler>()
      const harness = chatServices()
      const ctx = {
        webServer: { register: ({ path, handler }: { path: string; handler: Handler }) => { routes.set(path, handler); return () => {} } },
        effect: (factory: () => unknown) => factory(),
        provide: () => {},
        get: (name: string) => harness.services[name],
      }
      apply(ctx as never, { dataDir: dir })
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      await call(routes.get(`${BOTS_ROUTE}/chat`)!, { body: { bot: 'scout' } })
      expect(harness.created[0]!.sections.map(section => section.name)).toEqual(['bots:identity'])
    } finally { await close() }
  })

  it('refuses to chat where the profile has no agent runtime', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mount(dir)
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      const refused = await call(routes.get(`${BOTS_ROUTE}/chat`)!, { body: { bot: 'scout' } })
      expect(refused).toMatchObject({ status: 400, body: { error: expect.stringMatching(/no agent runtime/u) } })
    } finally { await close() }
  })
})
describe('chat session alongside other bots', () => {
  it('records the session on one bot and leaves the others untouched', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = new Map<string, Handler>()
      const created: string[] = []
      const ctx = {
        webServer: { register: ({ path, handler }: { path: string; handler: Handler }) => { routes.set(path, handler); return () => {} } },
        effect: (factory: () => unknown) => factory(),
        provide: () => {},
        get: (name: string) => {
          if (name === 'agents') {
            return {
              get: () => undefined,
              create: async (options: { sessionId: string; setup: (c: unknown) => Promise<void> }) => {
                created.push(options.sessionId)
                return { agent: { session: { id: options.sessionId } }, dispose: async () => {} }
              },
              resume: async () => { throw new Error('unexpected resume') },
            }
          }
          if (name === 'agentPresets') return { mount: async () => ({}) }
          return undefined
        },
      }
      apply(ctx as never, { dataDir: dir })
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'atlas' } })
      await call(routes.get(`${BOTS_ROUTE}/chat`)!, { body: { bot: 'scout' } })

      const stored = JSON.parse(await readFile(join(dir, 'bots.json'), 'utf8')) as { bots: { name: string; sessionId?: string }[] }
      expect(stored.bots.find(bot => bot.name === 'scout')?.sessionId).toBe(created[0])
      expect(stored.bots.find(bot => bot.name === 'atlas')?.sessionId).toBeUndefined()
    } finally { await close() }
  })
})
describe('sending a bot message', () => {
  /** A live bot session whose transcript gains one answer after the prompt. */
  function chatRuntime(answer: string | undefined, options: { timeoutMs?: number } = {}): {
    services: Record<string, unknown>
    prompts: { sessionId: string; text: string }[]
  } {
    const prompts: { sessionId: string; text: string }[] = []
    const events: { type: string; seq: number; data: { message: { content: { type: string; text?: string }[] } } }[] = []
    const agent = {
      session: {
        id: 'session-chat',
        ownEvents: () => events,
      },
    }
    const services: Record<string, unknown> = {
      agents: {
        get: () => agent,
        create: async (spec: { sessionId: string; setup: (c: unknown) => Promise<void> }) => {
          await spec.setup({ systemPrompt: { getSectionOrder: () => 0, section: () => () => {} } })
          return { agent: { session: { id: 'session-chat' } }, dispose: async () => {} }
        },
        resume: async () => { throw new Error('unexpected resume') },
      },
      agentPresets: { mount: async () => ({}) },
      sessionController: {
        prompt: async (request: { sessionId: string; content: { type: string; text: string }[] }) => {
          prompts.push({ sessionId: request.sessionId, text: request.content[0]?.text ?? '' })
          if (answer !== undefined) {
            events.push({ type: 'assistant/message', seq: 7, data: { message: { content: [{ type: 'text', text: answer }] } } })
          }
          return { accepted: true }
        },
      },
    }
    void options
    return { services, prompts }
  }

  /** Mount with the given runtime services. */
  function mountChat(dir: string, services: Record<string, unknown>, config: Record<string, unknown> = {}): Map<string, Handler> {
    const routes = new Map<string, Handler>()
    const ctx = {
      webServer: { register: ({ path, handler }: { path: string; handler: Handler }) => { routes.set(path, handler); return () => {} } },
      effect: (factory: () => unknown) => factory(),
      provide: () => {},
      get: (name: string) => services[name],
    }
    apply(ctx as never, { dataDir: dir, ...config })
    return routes
  }

  it('accepts a message and delivers it to the session', async () => {
    const { dir, close } = await dataDir()
    try {
      const runtime = chatRuntime('On it: the queue is empty.')
      const routes = mountChat(dir, runtime.services)
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      const sent = await call(routes.get(`${BOTS_ROUTE}/send`)!, { body: { bot: 'scout', text: '  check the queue  ' } })
      // The turn runs on after the request; the panel reads the transcript.
      expect(sent).toMatchObject({ status: 200, body: { accepted: true } })
      expect(runtime.prompts).toEqual([{ sessionId: 'session-chat', text: 'check the queue' }])
    } finally { await close() }
  })

  it('refuses an empty message before touching the session', async () => {
    const { dir, close } = await dataDir()
    try {
      const runtime = chatRuntime('unused')
      const routes = mountChat(dir, runtime.services)
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      const refused = await call(routes.get(`${BOTS_ROUTE}/send`)!, { body: { bot: 'scout', text: '   ' } })
      expect(refused).toMatchObject({ status: 400, body: { error: expect.stringMatching(/cannot be empty/u) } })
      expect(runtime.prompts).toEqual([])
    } finally { await close() }
  })


  it('refuses to send where the profile has no session controller', async () => {
    const { dir, close } = await dataDir()
    try {
      const runtime = chatRuntime('unused')
      const { sessionController: _dropped, ...withoutController } = runtime.services
      const routes = mountChat(dir, withoutController)
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      const refused = await call(routes.get(`${BOTS_ROUTE}/send`)!, { body: { bot: 'scout', text: 'hi' } })
      expect(refused).toMatchObject({ status: 400, body: { error: expect.stringMatching(/no agent runtime/u) } })
    } finally { await close() }
  })
})

describe('answering edge cases', () => {
  /** Mount a chat runtime whose session behaves the given way. */
  function mountEdge(
    dir: string,
    behaviour: { events: (call: number) => unknown[]; live?: boolean },
    config: Record<string, unknown> = {},
  ): { routes: Map<string, Handler>; prompts: { text: string }[] } {
    const prompts: { text: string }[] = []
    let reads = 0
    const agent = { session: { id: 'session-chat', ownEvents: () => { reads += 1; return behaviour.events(reads) } } }
    const services: Record<string, unknown> = {
      agents: {
        get: (id: string) => (behaviour.live === false && id === 'session-chat' ? undefined : agent),
        create: async (spec: { setup: (c: unknown) => Promise<void> }) => {
          await spec.setup({ systemPrompt: { getSectionOrder: () => 0, section: () => () => {} } })
          return { agent: { session: { id: 'session-chat' } }, dispose: async () => {} }
        },
        resume: async () => ({ agent: { session: { id: 'session-chat' } }, dispose: async () => {} }),
      },
      agentPresets: { mount: async () => ({}) },
      sessionController: {
        prompt: async (request: { content: { text: string }[] }) => {
          prompts.push({ text: request.content[0]?.text ?? '' })
          return { accepted: true }
        },
      },
    }
    const routes = new Map<string, Handler>()
    const ctx = {
      webServer: { register: ({ path, handler }: { path: string; handler: Handler }) => { routes.set(path, handler); return () => {} } },
      effect: (factory: () => unknown) => factory(),
      provide: () => {},
      get: (name: string) => services[name],
    }
    apply(ctx as never, { dataDir: dir, ...config })
    return { routes, prompts }
  }


  it('reports a session that is no longer live', async () => {
    const { dir, close } = await dataDir()
    try {
      const { routes } = mountEdge(dir, { events: () => [], live: false })
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      const refused = await call(routes.get(`${BOTS_ROUTE}/send`)!, { body: { bot: 'scout', text: 'go' } })
      expect(refused).toMatchObject({ status: 400, body: { error: expect.stringMatching(/not live/u) } })
    } finally { await close() }
  })
})
describe('reading the exchange', () => {
  /** Mount with a session that already holds messages. */
  function mountHistory(dir: string, events: unknown[], live = true): Map<string, Handler> {
    const agent = { session: { id: 'session-chat', ownEvents: () => events } }
    const services: Record<string, unknown> = {
      agents: {
        get: () => (live ? agent : undefined),
        create: async () => ({ agent, dispose: async () => {} }),
        resume: async () => ({ agent, dispose: async () => {} }),
      },
      agentPresets: { mount: async () => ({}) },
    }
    const routes = new Map<string, Handler>()
    const ctx = {
      webServer: { register: ({ path, handler }: { path: string; handler: Handler }) => { routes.set(path, handler); return () => {} } },
      effect: (factory: () => unknown) => factory(),
      provide: () => {},
      get: (name: string) => services[name],
    }
    apply(ctx as never, { dataDir: dir })
    return routes
  }

  it('returns the text both sides wrote, in log order', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mountHistory(dir, [
        { type: 'user/message', seq: 1, data: { content: [{ type: 'text', text: 'hello' }] } },
        { type: 'assistant/message', seq: 2, data: { message: { content: [{ type: 'text', text: 'hi there' }] } } },
        { type: 'tool/result', seq: 3, data: {} },
        { type: 'user/message', seq: 4, data: { content: [{ type: 'image' }] } },
      ])
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      await call(routes.get(`${BOTS_ROUTE}/chat`)!, { body: { bot: 'scout' } })
      const read = await call(routes.get(`${BOTS_ROUTE}/messages`)!, { url: `${BOTS_ROUTE}/messages?bot=scout` })
      expect(read.body).toEqual({ messages: [{ role: 'user', text: 'hello' }, { role: 'bot', text: 'hi there' }] })
    } finally { await close() }
  })

  it('returns nothing before the bot has a session', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mountHistory(dir, [])
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      const read = await call(routes.get(`${BOTS_ROUTE}/messages`)!, { url: `${BOTS_ROUTE}/messages?bot=scout` })
      expect(read.body).toEqual({ messages: [] })
    } finally { await close() }
  })

  it('returns nothing when the session is not live', async () => {
    const { dir, close } = await dataDir()
    try {
      const routes = mountHistory(dir, [], false)
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      // Record a session id without a live agent, as after a restart.
      const stored = JSON.parse(await readFile(join(dir, 'bots.json'), 'utf8')) as { bots: Record<string, unknown>[] }
      stored.bots[0]!.sessionId = 'session-gone'
      await import('node:fs/promises').then(fs => fs.writeFile(join(dir, 'bots.json'), JSON.stringify(stored), 'utf8'))
      const read = await call(routes.get(`${BOTS_ROUTE}/messages`)!, { url: `${BOTS_ROUTE}/messages?bot=scout` })
      expect(read.body).toEqual({ messages: [] })
    } finally { await close() }
  })
})

describe('transcript and route edge cases', () => {
  it('skips non-object parts and empty assistant messages, and answers without a bot parameter', async () => {
    const { dir, close } = await dataDir()
    try {
      const events = [
        { type: 'user/message', seq: 1, data: { content: ['not-a-part', { type: 'text', text: 'hello' }] } },
        { type: 'assistant/message', seq: 2, data: { message: { content: [] } } },
      ]
      const agent = { session: { id: 'session-chat', ownEvents: () => events } }
      const services: Record<string, unknown> = {
        agents: {
          get: () => agent,
          create: async () => ({ agent, dispose: async () => {} }),
          resume: async () => ({ agent, dispose: async () => {} }),
        },
        agentPresets: { mount: async () => ({}) },
      }
      const routes = new Map<string, Handler>()
      const ctx = {
        webServer: { register: ({ path, handler }: { path: string; handler: Handler }) => { routes.set(path, handler); return () => {} } },
        effect: (factory: () => unknown) => factory(),
        provide: () => {},
        get: (name: string) => services[name],
      }
      apply(ctx as never, { dataDir: dir })
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      await call(routes.get(`${BOTS_ROUTE}/chat`)!, { body: { bot: 'scout' } })
      const read = await call(routes.get(`${BOTS_ROUTE}/messages`)!, { url: `${BOTS_ROUTE}/messages?bot=scout` })
      expect(read.body).toEqual({ messages: [{ role: 'user', text: 'hello' }] })

      // No bot parameter, and no url at all: both fall back instead of throwing.
      const noBot = await call(routes.get(`${BOTS_ROUTE}/messages`)!, { url: `${BOTS_ROUTE}/messages` })
      expect(noBot.status).toBe(400)
      const bare = Object.assign((async function* () {})(), { method: 'GET' })
      let body = ''
      await routes.get(`${BOTS_ROUTE}/messages`)!(bare, { writeHead: () => {}, end: (value: string) => { body = value } } as never)
      expect(JSON.parse(body)).toMatchObject({ error: expect.stringMatching(/at least one letter or digit/u) })
    } finally { await close() }
  })
})

describe('session route', () => {
  /** Capture what the agent factory was asked to create. */
  function mountRoute(dir: string, config: Record<string, unknown>): { routes: Map<string, Handler>; created: Record<string, unknown>[] } {
    const created: Record<string, unknown>[] = []
    const services: Record<string, unknown> = {
      agents: {
        get: () => undefined,
        create: async (spec: Record<string, unknown>) => {
          created.push(spec)
          const setup = spec.setup as (scope: unknown) => Promise<void>
          await setup({ systemPrompt: { getSectionOrder: () => 0, section: () => () => {} } })
          return { agent: { session: { id: 'session-route' } }, dispose: async () => {} }
        },
        resume: async () => { throw new Error('unexpected resume') },
      },
      agentPresets: { mount: async () => ({}) },
    }
    const routes = new Map<string, Handler>()
    const ctx = {
      webServer: { register: ({ path, handler }: { path: string; handler: Handler }) => { routes.set(path, handler); return () => {} } },
      effect: (factory: () => unknown) => factory(),
      provide: () => {},
      get: (name: string) => services[name],
    }
    apply(ctx as never, { dataDir: dir, ...config })
    return { routes, created }
  }

  it('creates a session on the configured route', async () => {
    const { dir, close } = await dataDir()
    try {
      const { routes, created } = mountRoute(dir, { provider: 'lebenoa', model: 'test-model' })
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      await call(routes.get(`${BOTS_ROUTE}/chat`)!, { body: { bot: 'scout' } })
      expect(created[0]?.agentOptions).toEqual({ provider: 'lebenoa', model: 'test-model' })
    } finally { await close() }
  })

  it('leaves the route to the profile when none is configured', async () => {
    const { dir, close } = await dataDir()
    try {
      const { routes, created } = mountRoute(dir, {})
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      await call(routes.get(`${BOTS_ROUTE}/chat`)!, { body: { bot: 'scout' } })
      expect(created[0]).not.toHaveProperty('agentOptions')
    } finally { await close() }
  })
})

describe('reopening a cold session', () => {
  it('resumes a persisted session so its history survives a restart', async () => {
    const { dir, close } = await dataDir()
    try {
      const events = [{ type: 'user/message', seq: 1, data: { content: [{ type: 'text', text: 'earlier' }] } }]
      let live = false
      const agent = { session: { id: 'session-cold', ownEvents: () => events } }
      const resumes: string[] = []
      const services: Record<string, unknown> = {
        agents: {
          get: () => (live ? agent : undefined),
          create: async () => { throw new Error('unexpected create') },
          resume: async (spec: { resumeSessionId: string; setup: (c: unknown) => Promise<void> }) => {
            resumes.push(spec.resumeSessionId)
            await spec.setup({ systemPrompt: { getSectionOrder: () => 0, section: () => () => {} } })
            live = true
            return { agent, dispose: async () => {} }
          },
        },
        agentPresets: { mount: async () => ({}) },
      }
      const routes = new Map<string, Handler>()
      const ctx = {
        webServer: { register: ({ path, handler }: { path: string; handler: Handler }) => { routes.set(path, handler); return () => {} } },
        effect: (factory: () => unknown) => factory(),
        provide: () => {},
        get: (name: string) => services[name],
      }
      apply(ctx as never, { dataDir: dir })
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      // Persist a session id without a live agent, as after a restart.
      const stored = JSON.parse(await readFile(join(dir, 'bots.json'), 'utf8')) as { bots: Record<string, unknown>[] }
      stored.bots[0]!.sessionId = 'session-cold'
      await import('node:fs/promises').then(fs => fs.writeFile(join(dir, 'bots.json'), JSON.stringify(stored), 'utf8'))

      const read = await call(routes.get(`${BOTS_ROUTE}/messages`)!, { url: `${BOTS_ROUTE}/messages?bot=scout` })
      expect(resumes).toEqual(['session-cold'])
      expect(read.body).toEqual({ messages: [{ role: 'user', text: 'earlier' }] })
    } finally { await close() }
  })

  it('keeps the history empty when the session cannot be reopened', async () => {
    const { dir, close } = await dataDir()
    try {
      const services: Record<string, unknown> = {
        agents: {
          get: () => undefined,
          create: async () => { throw new Error('unexpected create') },
          resume: async () => { throw new Error('session log is gone') },
        },
        agentPresets: { mount: async () => ({}) },
      }
      const routes = new Map<string, Handler>()
      const ctx = {
        webServer: { register: ({ path, handler }: { path: string; handler: Handler }) => { routes.set(path, handler); return () => {} } },
        effect: (factory: () => unknown) => factory(),
        provide: () => {},
        get: (name: string) => services[name],
      }
      apply(ctx as never, { dataDir: dir })
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      const stored = JSON.parse(await readFile(join(dir, 'bots.json'), 'utf8')) as { bots: Record<string, unknown>[] }
      stored.bots[0]!.sessionId = 'session-lost'
      await import('node:fs/promises').then(fs => fs.writeFile(join(dir, 'bots.json'), JSON.stringify(stored), 'utf8'))
      const read = await call(routes.get(`${BOTS_ROUTE}/messages`)!, { url: `${BOTS_ROUTE}/messages?bot=scout` })
      expect(read.body).toEqual({ messages: [] })
    } finally { await close() }
  })
})

describe('service disposal', () => {
  it('releases every agent it opened', async () => {
    const { dir, close } = await dataDir()
    try {
      const disposed: string[] = []
      const services: Record<string, unknown> = {
        agents: {
          get: () => undefined,
          create: async (spec: { sessionId: string; setup: (c: unknown) => Promise<void> }) => {
            await spec.setup({ systemPrompt: { getSectionOrder: () => 0, section: () => () => {} } })
            return { agent: { session: { id: spec.sessionId } }, dispose: async () => { disposed.push(spec.sessionId) } }
          },
          resume: async () => { throw new Error('unexpected resume') },
        },
        agentPresets: { mount: async () => ({}) },
      }
      const routes = new Map<string, Handler>()
      const disposers: (() => unknown)[] = []
      const ctx = {
        webServer: { register: ({ path, handler }: { path: string; handler: Handler }) => { routes.set(path, handler); return () => {} } },
        effect: (factory: () => unknown) => { const value = factory(); disposers.push(value as () => unknown); return () => {} },
        provide: () => {},
        get: (name: string) => services[name],
      }
      apply(ctx as never, { dataDir: dir })
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      await call(routes.get(`${BOTS_ROUTE}/chat`)!, { body: { bot: 'scout' } })
      // The service's own disposer is the one returned by its effect.
      const release = disposers.at(-1) as () => Promise<void>
      await release()
      expect(disposed).toHaveLength(1)
    } finally { await close() }
  })

  it('passes the configured route when it resumes a cold session', async () => {
    const { dir, close } = await dataDir()
    try {
      const captured: Record<string, unknown>[] = []
      const agent = { session: { id: 'session-cold', ownEvents: () => [] } }
      const services: Record<string, unknown> = {
        agents: {
          get: () => undefined,
          create: async () => { throw new Error('unexpected create') },
          resume: async (spec: Record<string, unknown>) => {
            captured.push(spec)
            const setup = spec.setup as (scope: unknown) => Promise<void>
            await setup({ systemPrompt: { getSectionOrder: () => 0, section: () => () => {} } })
            return { agent, dispose: async () => {} }
          },
        },
        agentPresets: { mount: async () => ({}) },
      }
      const routes = new Map<string, Handler>()
      const ctx = {
        webServer: { register: ({ path, handler }: { path: string; handler: Handler }) => { routes.set(path, handler); return () => {} } },
        effect: (factory: () => unknown) => factory(),
        provide: () => {},
        get: (name: string) => services[name],
      }
      apply(ctx as never, { dataDir: dir, provider: 'lebenoa', model: 'test-model' })
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      const stored = JSON.parse(await readFile(join(dir, 'bots.json'), 'utf8')) as { bots: Record<string, unknown>[] }
      stored.bots[0]!.sessionId = 'session-cold'
      await import('node:fs/promises').then(fs => fs.writeFile(join(dir, 'bots.json'), JSON.stringify(stored), 'utf8'))
      await call(routes.get(`${BOTS_ROUTE}/messages`)!, { url: `${BOTS_ROUTE}/messages?bot=scout` })
      expect(captured[0]?.agentOptions).toEqual({ provider: 'lebenoa', model: 'test-model' })
    } finally { await close() }
  })
})

describe('injected reminders', () => {
  it('shows what the person said, not the reminder the harness added', async () => {
    const { dir, close } = await dataDir()
    try {
      const events = [
        { type: 'user/message', seq: 1, data: { content: [{ type: 'text', text: 'Reply with ready' }] } },
        { type: 'user/message', seq: 2, data: { content: [{ type: 'text', text: '<system-reminder>context</system-reminder>' }] } },
        { type: 'user/message', seq: 3, data: { content: [{ type: 'text', text: 'more<system-reminder>skills</system-reminder> words' }] } },
        { type: 'assistant/message', seq: 4, data: { message: { content: [{ type: 'text', text: 'ready' }] } } },
      ]
      const agent = { session: { id: 'session-chat', ownEvents: () => events } }
      const services: Record<string, unknown> = {
        agents: {
          get: () => agent,
          create: async () => ({ agent, dispose: async () => {} }),
          resume: async () => ({ agent, dispose: async () => {} }),
        },
        agentPresets: { mount: async () => ({}) },
      }
      const routes = new Map<string, Handler>()
      const ctx = {
        webServer: { register: ({ path, handler }: { path: string; handler: Handler }) => { routes.set(path, handler); return () => {} } },
        effect: (factory: () => unknown) => factory(),
        provide: () => {},
        get: (name: string) => services[name],
      }
      apply(ctx as never, { dataDir: dir })
      await call(routes.get(`${BOTS_ROUTE}/create`)!, { body: { name: 'scout' } })
      await call(routes.get(`${BOTS_ROUTE}/chat`)!, { body: { bot: 'scout' } })
      const read = await call(routes.get(`${BOTS_ROUTE}/messages`)!, { url: `${BOTS_ROUTE}/messages?bot=scout` })
      expect(read.body).toEqual({
        messages: [
          { role: 'user', text: 'Reply with ready' },
          { role: 'user', text: 'more words' },
          { role: 'bot', text: 'ready' },
        ],
      })
    } finally { await close() }
  })
})
