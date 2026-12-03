/**
 * REAL-composition coverage: a test-only cordis.yml booted through the vendored
 * Loader mounts the webserver row plus the bots row, and the assertions observe
 * the user-visible surface — the panel routes answer over HTTP, a created bot
 * appears in the registry and its home files, and disposing the row removes the
 * routes again (HMR safety). The filesystem is real; only admission and the
 * module graph are faked.
 */

import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import Include from '@deepseek-ai/cordis-plugin-include'
import WebServer, { type WebRoute } from '@deepseek-ai/dsh-host-webserver'
import * as Bots from '../src/index.ts'

const BOTS = '@deepseek-ai/dsh-bots'

let root: string | undefined
let context: Context | undefined

afterEach(async () => {
  await context?.fiber.dispose()
  context = undefined
  if (root !== undefined) await rm(root, { recursive: true, force: true })
  root = undefined
})

/** Boot the webserver and bots rows through the real Loader. */
async function boot(): Promise<string> {
  root = await mkdtemp(join(tmpdir(), 'dsh-bots-loader-'))
  const configPath = join(root, 'cordis.yml')
  await writeFile(configPath, [
    "- name: '@deepseek-ai/dsh-host-webserver'",
    '  config:',
    "    host: '127.0.0.1'",
    '    port: 0',
    `- name: '${BOTS}'`,
    '  config:',
    `    dataDir: '${join(root, 'bots').replace(/\\/gu, '/')}'`,
    '',
  ].join('\n'))

  context = new Context()
  context.baseUrl = pathToFileURL(root).href + '/'
  type Peer = NonNullable<Parameters<WebRoute['handler']>[2]>
  const abort = new AbortController()
  const peer: Peer = {
    id: 'bots-composition-test' as Peer['id'],
    ctx: context,
    principal: { kind: 'owner' },
    signal: abort.signal,
    interactions: 'none',
    dispose: async () => { abort.abort() },
  }
  context.effect(() => () => peer.dispose())
  context.on('webserver/authorize', () => ({ kind: 'allow', peer }))

  await context.plugin(Loader)
  context.loader.builtins.include = Include
  const modules = new Map<string, unknown>([
    ['@deepseek-ai/dsh-host-webserver', WebServer],
    [BOTS, Bots],
  ])
  context.loader.internal = {
    version: 'v2',
    async import(specifier: string) {
      if (!modules.has(specifier)) throw new Error(`unexpected Loader import: ${specifier}`)
      return modules.get(specifier)
    },
  } as unknown as NonNullable<typeof context.loader.internal>
  await context.loader.create({
    name: 'cordis:include',
    config: { path: pathToFileURL(configPath).href },
  })
  await context.loader.await()
  return `http://127.0.0.1:${String(context.webServer.port)}`
}

describe('bots over a real Loader', () => {
  it('activates both rows and serves the panel routes', async () => {
    const origin = await boot()
    // Every composed row reached an active fiber; a row that throws in apply
    // would still be listed, but with no fiber.
    expect([...context!.loader.entries()].filter(entry => entry.fiber === undefined && !entry.disabled)).toEqual([])
    expect(context!.get('bots')).toBeDefined()

    const empty = await fetch(`${origin}/bots/api/bots`)
    expect(empty.status).toBe(200)
    expect(await empty.json()).toEqual({ bots: [] })

    const created = await fetch(`${origin}/bots/api/create`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Scout', role: 'watches CI', computer: 'local', agent: 'default' }),
    })
    expect(created.status).toBe(200)
    expect(await created.json()).toMatchObject({ bot: { name: 'scout', role: 'watches CI' } })

    const listed = await fetch(`${origin}/bots/api/bots`)
    expect(await listed.json()).toMatchObject({ bots: [{ name: 'scout', role: 'watches CI' }] })

    const detail = await fetch(`${origin}/bots/api/bot?name=scout`)
    expect(await detail.json()).toMatchObject({ name: 'scout', identity: expect.stringContaining('watches CI') })

    // The bot's home exists on disk under the configured data directory.
    expect(await readFile(join(root!, 'bots', 'scout', 'BOT.md'), 'utf8')).toMatch(/watches CI/u)

    // A path the package does not serve stays a 404, so the assertions above
    // cannot pass on a catch-all.
    expect((await fetch(`${origin}/bots/api/nope`)).status).toBe(404)
  })

  it('removes its routes when the row is disposed', async () => {
    const origin = await boot()
    expect((await fetch(`${origin}/bots/api/bots`)).status).toBe(200)

    const row = [...context!.loader.entries()].find(entry => entry.options.name === BOTS)
    expect(row).toBeDefined()
    await row!.fiber!.dispose()

    expect((await fetch(`${origin}/bots/api/bots`)).status).toBe(404)
  })
})

describe('chat over a real Loader with a stubbed runtime', () => {
  /** A stubbed agent runtime: one session that records what it was told. */
  const StubRuntime = {
    name: 'stub-runtime',
    apply(ctx: Context): void {
      const events: unknown[] = []
      const prompts: string[] = []
      // The runtime remembers the session it created, so a second open finds it live.
      const live = { id: 'session-stub' }
      const agent = { session: { id: live.id, ownEvents: () => events } }
      ctx.provide('agents', {
        get: (id: string) => (id === live.id ? agent : undefined),
        create: async (spec: { sessionId: string; setup: (scope: unknown) => Promise<void> }) => {
          live.id = spec.sessionId
          await spec.setup({
            systemPrompt: {
              getSectionOrder: () => 0,
              section: (entry: { text: string }) => {
                prompts.push(`section:${entry.text}`)
                return () => {}
              },
            },
          })
          return { agent: { session: { id: spec.sessionId } }, dispose: async () => {} }
        },
        resume: async () => { throw new Error('unexpected resume') },
      })
      ctx.provide('agentPresets', { mount: async () => ({}) })
      ctx.provide('sessionController', {
        prompt: async (request: { content: { text: string }[] }) => {
          const text = request.content[0]?.text ?? ''
          prompts.push(`prompt:${text}`)
          events.push({ type: 'user/message', seq: 1, data: { content: [{ type: 'text', text }] } })
          events.push({ type: 'assistant/message', seq: 2, data: { message: { content: [{ type: 'text', text: 'On it.' }] } } })
          return { accepted: true }
        },
      })
      ctx.provide('stubPrompts', prompts)
    },
  }

  /** Boot webserver, the stub runtime, and bots, in that order. */
  async function bootWithRuntime(): Promise<string> {
    root = await mkdtemp(join(tmpdir(), 'dsh-bots-chat-'))
    const configPath = join(root, 'cordis.yml')
    await writeFile(configPath, [
      "- name: '@deepseek-ai/dsh-host-webserver'",
      '  config:',
      "    host: '127.0.0.1'",
      '    port: 0',
      "- name: 'stub-runtime'",
      `- name: '${BOTS}'`,
      '  config:',
      `    dataDir: '${join(root, 'bots').replace(/\\/gu, '/')}'`,
      '',
    ].join('\n'))

    context = new Context()
    context.baseUrl = pathToFileURL(root).href + '/'
    type Peer = NonNullable<Parameters<WebRoute['handler']>[2]>
    const abort = new AbortController()
    const peer: Peer = {
      id: 'bots-chat-composition-test' as Peer['id'],
      ctx: context,
      principal: { kind: 'owner' },
      signal: abort.signal,
      interactions: 'none',
      dispose: async () => { abort.abort() },
    }
    context.effect(() => () => peer.dispose())
    context.on('webserver/authorize', () => ({ kind: 'allow', peer }))

    await context.plugin(Loader)
    context.loader.builtins.include = Include
    const modules = new Map<string, unknown>([
      ['@deepseek-ai/dsh-host-webserver', WebServer],
      ['stub-runtime', StubRuntime],
      [BOTS, Bots],
    ])
    context.loader.internal = {
      version: 'v2',
      async import(specifier: string) {
        if (!modules.has(specifier)) throw new Error(`unexpected Loader import: ${specifier}`)
        return modules.get(specifier)
      },
    } as unknown as NonNullable<typeof context.loader.internal>
    await context.loader.create({
      name: 'cordis:include',
      config: { path: pathToFileURL(configPath).href },
    })
    await context.loader.await()
    return `http://127.0.0.1:${String(context.webServer.port)}`
  }

  it('opens a seeded session, accepts a message and serves the exchange', async () => {
    const origin = await bootWithRuntime()
    expect([...context!.loader.entries()].filter(entry => entry.fiber === undefined && !entry.disabled)).toEqual([])

    await fetch(`${origin}/bots/api/create`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Scout', role: 'watches CI' }),
    })

    const opened = await fetch(`${origin}/bots/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ bot: 'scout' }),
    })
    const chatBody = await opened.json() as { sessionId?: string; error?: string }
    expect({ status: opened.status, body: chatBody }).toMatchObject({ status: 200 })
    const sessionId = chatBody.sessionId ?? ''
    expect(sessionId).toMatch(/^session-/u)

    // The bot's instructions reached the session prompt, and the id was stored.
    const prompts = context!.get('stubPrompts') as string[]
    expect(prompts.some(entry => entry.startsWith('section:') && entry.includes('watches CI'))).toBe(true)
    const stored = JSON.parse(await readFile(join(root!, 'bots', 'bots.json'), 'utf8')) as { bots: { sessionId?: string }[] }
    expect(stored.bots[0]?.sessionId).toBe(sessionId)

    const sent = await fetch(`${origin}/bots/api/send`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ bot: 'scout', text: 'check the queue' }),
    })
    expect({ status: sent.status, body: await sent.json() }).toMatchObject({ status: 200, body: { accepted: true } })
    expect(prompts).toContain('prompt:check the queue')

    // The transcript the page reads now holds both sides of the exchange.
    const messages = await fetch(`${origin}/bots/api/messages?bot=scout`)
    expect(await messages.json()).toEqual({
      messages: [{ role: 'user', text: 'check the queue' }, { role: 'bot', text: 'On it.' }],
    })
  })
})
