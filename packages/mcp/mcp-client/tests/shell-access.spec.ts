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
  const access = new ShellAccess(ctx, 'srv', () => new Map([['ping', tool]]), 5_000)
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
    expect(existsSync(dir!)).toBe(true)

    await close()
    expect(provider()).toBeUndefined()
    expect(existsSync(dir!)).toBe(false)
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
