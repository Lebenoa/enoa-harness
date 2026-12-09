/**
 * The shell transport for one deferred server: a per-agent launcher directory,
 * a loopback endpoint that dispatches through the shared pipeline, and refusal
 * of anything that cannot prove which agent it speaks for.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { defineTool, type ToolDefinition } from '@deepseek-ai/dsh-tools'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import * as NativeToolRegistry from '@deepseek-ai/dsh-tool-registry-native'
import { ShellAccess, type ShellPathProvider } from '../src/shell-access.ts'

const roots: Context[] = []
afterEach(async () => { await Promise.all(roots.splice(0).map(ctx => ctx.fiber.dispose())) })

/** A server tool as the loader offers it: keyed by raw name, named publicly. */
function pingTool(): ToolDefinition {
  return defineTool({
    name: 'mcp__srv__ping',
    description: 'Ping the server.',
    parameters: {},
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    execute: async () => 'called ping',
  })
}

/** The agent a launcher speaks for; its identity is the only thing the endpoint checks. */
function agent(): Agent { return {} as Agent }

/** The secret a materialized launcher carries, read back the way the wrapper reads it. */
function secretOf(dir: string): string {
  const match = /Bearer ([0-9a-f]{48})/u.exec(readFileSync(`${dir}/_call.cjs`, 'utf8'))
  if (match?.[1] === undefined) throw new Error('launcher carries no secret')
  return match[1]
}

/** Run one launcher script's request body the way its fetch would, at the secret's endpoint. */
async function callThrough(dir: string, tool: string, args: unknown, secret = secretOf(dir)): Promise<{ status: number; reply: unknown }> {
  return call(urlOf(dir), { tool, args }, secret)
}

/** The endpoint a launcher in `dir` posts to, extracted from its source. */
function urlOf(dir: string): string {
  return /fetch\('([^']+)'/u.exec(readFileSync(`${dir}/_call.cjs`, 'utf8'))![1] as string
}

/** One launcher request, as the generated wrapper sends it. */
async function call(url: string, body: unknown, secret?: string): Promise<{ status: number; reply: unknown }> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...secret === undefined ? {} : { authorization: `Bearer ${secret}` },
    },
    body: JSON.stringify(body),
  })
  return { status: response.status, reply: await response.json() }
}

/** A host with one registered `ping` tool and a mounted transport. */
async function setup(): Promise<{
  access: ShellAccess
  provider: () => ShellPathProvider | undefined
  url: string
  close: () => Promise<void>
}> {
  const ctx = new Context()
  roots.push(ctx)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolRuntime)
  await ctx.plugin(NativeToolRegistry)
  const tool = pingTool()
  const tools = ctx.get('tools')
  if (tools === undefined) throw new Error('tools service missing')
  tools.register(tool)
  let provider: ShellPathProvider | undefined
  const access = new ShellAccess(ctx, 'srv', () => new Map([['ping', tool]]), 5_000, 'listed')
  const close = await access.register({
    registerPath(candidate) { provider = candidate; return () => { provider = undefined } },
  })
  const url = access.url!
  return { access, provider: () => provider, url, close }
}

describe('shell access', () => {
  it('materializes one launcher per tool for the calling agent, and none without one', async () => {
    const { provider, close } = await setup()

    expect(provider()?.name).toBe('mcp-client:srv:shell')
    // A shell without an agent reaches nothing; the directory is the capability.
    expect(provider()!.resolve({})).toEqual([])

    const [dir] = provider()!.resolve({ agent: agent() })
    expect(dir).toBeDefined()
    expect(readdirSync(dir!)).toContain('_call.cjs')
    // The `call` launcher sits beside the per-tool launchers under the server's
    // public name, so a deferred server is one command on the shell like in the
    // model catalog.
    expect(readdirSync(dir!)).toContain('mcp__srv__call')
    expect(existsSync(dir!)).toBe(true)

    await close()
    expect(provider()).toBeUndefined()
    expect(existsSync(dir!)).toBe(false)
  })

  it('flattens the call launcher request to the named tool with its arguments', async () => {
    const { provider, close } = await setup()
    const [dir] = provider()!.resolve({ agent: agent() })

    const listing = await callThrough(dir!, 'call', { tool: '', args: {} })
    expect(listing.status).toBe(400)
    expect(JSON.stringify(listing.reply)).toContain('usage')

    const ok = await callThrough(dir!, 'call', { tool: 'ping', args: {} })
    expect(ok.status).toBe(200)
    expect(ok.reply).toEqual({ text: 'called ping', isError: false })

    const unknown = await callThrough(dir!, 'call', { tool: 'nope', args: {} })
    expect(unknown.status).toBe(404)
    expect(JSON.stringify(unknown.reply)).toContain('has no tool')

    await close()
  })

  it('a dispatch server materializes the call launcher only', async () => {
    const ctx = new Context()
    roots.push(ctx)
    await ctx.plugin(SessionProjectionRegistry)
    await ctx.plugin(SystemPrompt)
    await ctx.plugin(ToolRuntime)
    await ctx.plugin(NativeToolRegistry)
    const access = new ShellAccess(ctx, 'srv', () => new Map([['ping', pingTool()]]), 5_000, 'dispatch')
    const close = await access.register({ registerPath() { return () => undefined } })
    const [dir] = access.pathProvider.resolve({ agent: agent() })

    // The model catalog of a dispatch server is the `call` tool alone, and the
    // directory mirrors it: no per-tool launchers to bypass the deferral.
    expect(readdirSync(dir!).sort()).toEqual(['_call.cjs', 'mcp__srv__call'].sort())

    await close()
  })

  it('a shell server materializes one launcher per tool and no call launcher', async () => {
    const ctx = new Context()
    roots.push(ctx)
    await ctx.plugin(SessionProjectionRegistry)
    await ctx.plugin(SystemPrompt)
    await ctx.plugin(ToolRuntime)
    await ctx.plugin(NativeToolRegistry)
    const access = new ShellAccess(ctx, 'srv', () => new Map([['ping', pingTool()]]), 5_000, 'shell')
    const close = await access.register({ registerPath() { return () => undefined } })
    const [dir] = access.pathProvider.resolve({ agent: agent() })

    // A shell server has no call tool to advertise, so the directory is the
    // per-tool catalog alone.
    expect(readdirSync(dir!).sort()).toEqual(['_call.cjs', 'mcp__srv__ping'].sort())

    await close()
  })

  it('passes the per-tool launcher arguments through to the tool execution', async () => {
    const ctx = new Context()
    roots.push(ctx)
    await ctx.plugin(SessionProjectionRegistry)
    await ctx.plugin(SystemPrompt)
    await ctx.plugin(ToolRuntime)
    await ctx.plugin(NativeToolRegistry)
    const tools = ctx.get('tools')
    if (tools === undefined) throw new Error('tools service missing')
    const received: unknown[] = []
    const echoTool = defineTool({
      name: 'mcp__srv__echo',
      description: 'Echo the arguments.',
      parameters: {
        query: { type: 'string', description: 'Text to echo back.' },
        limit: { type: 'number', description: 'Repeat count.' },
      },
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
      execute: async (args) => { received.push(args); return 'echoed' },
    })
    tools.register(echoTool)
    const access = new ShellAccess(ctx, 'srv', () => new Map([['echo', echoTool]]), 5_000, 'listed')
    const close = await access.register({
      registerPath() { return () => undefined },
    })
    const [dir] = access.pathProvider.resolve({ agent: agent() })

    const reply = await callThrough(dir!, 'echo', { query: 'x', limit: 2 })
    expect(reply.status).toBe(200)
    expect(reply.reply).toEqual({ text: 'echoed', isError: false })
    expect(received).toEqual([{ query: 'x', limit: 2 }])

    const empty = await callThrough(dir!, 'echo', undefined)
    expect(empty.status).toBe(200)
    expect(received[1]).toEqual({})

    await close()
  })

  it('parses CLI-style flags against the tool schema and refuses unknown ones', async () => {
    const ctx = new Context()
    roots.push(ctx)
    await ctx.plugin(SessionProjectionRegistry)
    await ctx.plugin(SystemPrompt)
    await ctx.plugin(ToolRuntime)
    await ctx.plugin(NativeToolRegistry)
    const tools = ctx.get('tools')
    if (tools === undefined) throw new Error('tools service missing')
    const received: unknown[] = []
    const flagTool = defineTool({
      name: 'mcp__srv__flags',
      description: 'Accept flags.',
      parameters: {
        text: { type: 'array', items: { type: 'string' }, description: 'Search text.' },
        kind: { type: 'string', description: 'Kind.' },
        verbose: { type: 'boolean', description: 'Talk more.' },
        limit: { type: 'integer', description: 'Cap.' },
        instance: { type: 'string', description: 'Instance name.' },
      },
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
      execute: async (args) => { received.push(args); return 'ran' },
    })
    tools.register(flagTool)
    const access = new ShellAccess(ctx, 'srv', () => new Map([['flags', flagTool]]), 5_000, 'dispatch')
    const close = await access.register({ registerPath() { return () => undefined } })
    const [dir] = access.pathProvider.resolve({ agent: agent() })

    const run = async (args: string): Promise<unknown> => {
      received.length = 0
      await callThrough(dir!, 'flags', args)
      return received[0]
    }

    expect(await run('--kind mod --text Sodium,Create --verbose --limit 5 --instance=cool')).toEqual({
      kind: 'mod', text: ['Sodium', 'Create'], verbose: true, limit: 5, instance: 'cool',
    })
    // A positional fills the first required property no flag has set; this
    // schema declares none, so a quoted positional is refused.
    const refused = await callThrough(dir!, 'flags', '"two words" --kind shader')
    expect(JSON.stringify(refused.reply)).toContain('unexpected positional argument')
    expect(await run('--verbose')).toEqual({ verbose: true })

    // A positional fills the first required property no flag has set.
    const reqTool = defineTool({
      name: 'mcp__srv__find',
      description: 'Find by required text.',
      parameters: {
        text: { type: 'array', items: { type: 'string' }, required: true, description: 'Search text.' },
        kind: { type: 'string', description: 'Kind.' },
      },
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
      execute: async (args) => { received.push(args); return 'found' },
    })
    tools.register(reqTool)
    const reqAccess = new ShellAccess(ctx, 'srv', () => new Map([['find', reqTool]]), 5_000, 'dispatch')
    const reqClose = await reqAccess.register({ registerPath() { return () => undefined } })
    const [reqDir] = reqAccess.pathProvider.resolve({ agent: agent() })
    received.length = 0
    await callThrough(reqDir!, 'find', 'Sodium --kind mod')
    expect(received[0]).toEqual({ text: ['Sodium'], kind: 'mod' })
    await reqClose()

    const unknown = await callThrough(dir!, 'flags', '--nope 1')
    expect(JSON.stringify(unknown.reply)).toContain('unknown flag --nope')

    const two = await callThrough(dir!, 'flags', 'alpha beta')
    expect(JSON.stringify(two.reply)).toContain('unexpected positional argument')

    await close()
  })

  it('refuses a request that cannot name its agent, and one for a tool it does not offer', async () => {
    const { provider, url, close } = await setup()
    const [dir] = provider()!.resolve({ agent: agent() })
    const secret = secretOf(dir!)

    expect((await call(url, { tool: 'ping' })).status).toBe(401)
    expect((await call(url, { tool: 'ping' }, 'not-a-secret')).status).toBe(401)

    const missing = await call(url, { tool: 'nope' }, secret)
    expect(missing.status).toBe(404)
    expect(JSON.stringify(missing.reply)).toContain('has no tool')

    await close()
  })

  it('dispatches an authorized call through the shared pipeline and returns its text', async () => {
    const { access, provider, url, close } = await setup()
    const [dir] = provider()!.resolve({ agent: agent() })
    expect(secretOf(dir!)).toHaveLength(48)

    const ok = await call(url, { tool: 'ping' }, secretOf(dir!))
    expect(ok.status).toBe(200)
    expect(ok.reply).toEqual({ text: 'called ping', isError: false })

    // A re-sync drops the stale directory so the next shell call rewrites the current generation.
    access.invalidate()
    expect(existsSync(dir!)).toBe(false)
    expect(provider()!.resolve({ agent: agent() })[0]).not.toBe(dir)

    await close()
  })

  it('answers a malformed body with a status the launcher can report', async () => {
    const { url, close } = await setup()
    const response = await fetch(url, { method: 'POST', headers: { authorization: 'Bearer x' }, body: '{' })
    expect(response.status).toBe(401)
    await close()
  })
})
