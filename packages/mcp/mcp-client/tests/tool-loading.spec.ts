import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { ToolCallId } from '@deepseek-ai/dsh-llm'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import { executeToolFixture } from '@deepseek-ai/dsh-tool-testkit'
import * as NativeToolRegistry from '@deepseek-ai/dsh-tool-registry-native'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { createScope, type Scope } from '@deepseek-ai/dsh-scope'
import * as McpClient from '../src/index.ts'
import { connectionStatusIn, McpStatusCell } from '../src/status.ts'
import { McpToolLoader, resultText, type DeferralMode } from '../src/tool-loading.ts'
import { McpToolRegistrationError, syncTools, type ToolBridgeOptions, type ToolDisposers } from '../src/tools.ts'
import { startHttpMcpFixture } from './http-fixture.ts'

const roots: Context[] = []
afterEach(async () => { await Promise.all(roots.splice(0).map(ctx => ctx.fiber.dispose())) })

async function host(): Promise<Context> {
  const ctx = new Context()
  roots.push(ctx)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolRuntime)
  await ctx.plugin(NativeToolRegistry)
  return ctx
}

/** An agent with its own scope, announced as disposed after the scope unwinds. */
async function createAgent(ctx: Context): Promise<{ agent: Agent; scope: Scope; dispose: () => Promise<void> }> {
  const agent = {} as Agent
  let scope!: Scope
  await ctx.plugin({ inject: ['tools'], apply(inner: Context) { scope = createScope(inner, agent) } })
  return { agent, scope, dispose: async () => {
    await scope.dispose()
    ctx.emit('agent/disposed', { agent })
  } }
}

interface MockTool {
  name: string
  description?: string
  inputSchema: Record<string, unknown>
}

function createMockClient(tools: MockTool[]) {
  return {
    listTools: vi.fn(async () => ({ tools, nextCursor: undefined })),
    callTool: vi.fn(async (params: { name: string }) => ({ content: [{ type: 'text', text: `called ${params.name}` }] })),
    getServerCapabilities: (): object => ({ tools: {} }),
  }
}

const object = { type: 'object' }

/** One deferred server in its own plugin context: a loader plus the generation each sync publishes to it. */
async function deferred(ctx: Context, maxLength = 160, mode: DeferralMode = 'dispatch') {
  let owner!: Context
  await ctx.plugin({ inject: ['tools'], apply(inner: Context) { owner = inner } })
  const status = new McpStatusCell(() => {})
  const loader = new McpToolLoader(owner, 'srv', maxLength, mode, status)
  const opts: ToolBridgeOptions = { signal: new AbortController().signal, serverName: 'srv', toolCallTimeoutMs: 60_000, loader, registrar: status }
  let disposers: ToolDisposers = new Map()
  return {
    owner,
    loader,
    status,
    async sync(tools: MockTool[]): Promise<ToolDisposers> {
      disposers = await syncTools(createMockClient(tools) as never, owner, opts, disposers)
      return disposers
    },
    clear(): void {
      for (const dispose of disposers.values()) dispose()
      disposers = new Map()
    },
  }
}

const CALL_TOOL = 'mcp__srv__call'

it('registers every tool deferred plus one advertised call tool', async () => {
  const ctx = await host()
  const server = await deferred(ctx, 24)
  const disposers = await server.sync([
    { name: 'search', description: '  Search   the workspace.\nLonger details stay out of the summary.', inputSchema: object },
    { name: 'fetch', description: 'Fetch one page by its identifier from the workspace.', inputSchema: object },
    { name: 'ping', inputSchema: object },
  ])

  // One combined withdrawal covers the search tool and every deferred tool.
  expect([...disposers.keys()]).toEqual([CALL_TOOL])
  expect(server.loader.size).toBe(3)
  const call = ctx.tools.get(CALL_TOOL)!
  expect(call).toBeDefined()
  expect(call.deferLoading).toBeUndefined()
  expect(call.description).toBe('List, explain, or run the tools of MCP server srv. Omit every argument to list them; pass a tool with no arguments (or with "--help") for its parameters; pass a tool and a JSON arguments object to run it.')
  for (const name of ['mcp__srv__search', 'mcp__srv__fetch', 'mcp__srv__ping']) {
    expect(ctx.tools.get(name)?.deferLoading).toBe(true)
  }
})


it('keeps deferred tools out of the model request while the step declares them callable', async () => {
  const ctx = await host()
  const server = await deferred(ctx)
  const { agent } = await createAgent(ctx)
  await server.sync([{ name: 'fetch', description: 'Fetch one page.', inputSchema: object }])

  const deferredTool = ctx.tools.get('mcp__srv__fetch')!
  expect(deferredTool.deferLoading).toBe(true)
  // The declared step includes the deferred tool, so a direct call executes
  // even though the adapters keep its schema out of the request.
  await expect(executeToolFixture(ctx, {
    name: 'mcp__srv__fetch', arguments: {}, callId: ToolCallId('fetch'), signal: new AbortController().signal, agent: agent,
  })).resolves.toMatchObject({ isError: false, value: { content: [{ type: 'text', text: 'called fetch' }] } })
})

it('teaches the deferred flow through a system prompt section that follows the generation', async () => {
  const ctx = await host()
  const server = await deferred(ctx)
  await server.sync([{ name: 'fetch', description: 'Fetch one page.', inputSchema: object }])

  // The section renders while the generation is published and counts its tools.
  const prompt = await ctx.systemPrompt.assemble({})
  const guidance = prompt.sections.find(section => section.text.includes('### Tools from MCP server srv'))
  expect(guidance).toBeDefined()
  expect(guidance?.text).toContain('This server exposes 1 tools')
  expect(guidance?.text).toContain('their names, descriptions, and schemas are not in your tool list')
  expect(guidance?.text).toContain(`${CALL_TOOL} with no arguments to list them`)

  // Withdrawing the generation withdraws the section: no stale instructions remain.
  server.clear()
  const after = await ctx.systemPrompt.assemble({})
  expect(after.sections.find(section => section.name.includes('mcp:srv:tools'))).toBeUndefined()
})

it('a shell server registers no call tool and teaches the launcher surface', async () => {
  const ctx = await host()
  const server = await deferred(ctx, 160, 'shell')
  await server.sync([
    { name: 'fetch', description: 'Fetch one page.', inputSchema: object },
    { name: 'ping', description: 'Ping the server.', inputSchema: object },
  ])

  // No model-facing tool at all: no call tool, and every server entry is deferred
  // (the adapters keep `deferLoading` schemas out of each model request).
  expect(ctx.tools.get(CALL_TOOL)).toBeUndefined()
  const assembled = await ctx.systemPrompt.assemble({})
  const srv = assembled.tools.filter(tool => tool.name.startsWith('mcp__srv__'))
  expect(srv.length).toBe(2)
  expect(srv.every(tool => tool.deferLoading === true)).toBe(true)

  // The tools stay registered as deferred entries — the launchers' catalog.
  expect(ctx.tools.get('mcp__srv__fetch')?.deferLoading).toBe(true)
  expect(ctx.tools.get('mcp__srv__ping')?.deferLoading).toBe(true)

  // The section names the tools and teaches the launcher command form.
  const prompt = await ctx.systemPrompt.assemble({})
  const guidance = prompt.sections.find(section => section.text.includes('### Tools from MCP server srv'))
  expect(guidance).toBeDefined()
  expect(guidance?.text).toContain('only as shell commands')
  expect(guidance?.text).toContain('mcp__srv__call <tool> [JSON arguments]')
  expect(guidance?.text).toContain('- fetch — Fetch one page.')

  // Withdrawing the generation withdraws the section and the deferred entries.
  server.clear()
  const after = await ctx.systemPrompt.assemble({})
  expect(after.sections.find(section => section.name.includes('mcp:srv:tools'))).toBeUndefined()
  expect(ctx.tools.get('mcp__srv__fetch')).toBeUndefined()
})

it('runs a deferred tool without changing the request\'s tool list', async () => {
  const ctx = await host()
  const server = await deferred(ctx)
  const { agent } = await createAgent(ctx)
  await server.sync([{ name: 'fetch', description: 'Fetch one page.', inputSchema: object }])

  // The assembly carries it only as a deferred declaration, which the adapters
  // keep out of the request.
  const before = await ctx.systemPrompt.assemble({ scope: agent })
  expect(before.tools.find(tool => tool.name === 'mcp__srv__fetch')?.deferLoading).toBe(true)

  const result = await executeToolFixture(ctx, {
    name: CALL_TOOL, arguments: { tool: 'fetch', args: '{}' }, callId: ToolCallId('call'), signal: new AbortController().signal, agent,
  })
  expect(JSON.stringify(result)).toContain('called fetch')

  // Dispatching leaves the tool list untouched: declaring it here would rewrite
  // the cached prefix and bill the whole conversation again.
  const after = await ctx.systemPrompt.assemble({ scope: agent })
  expect(after.tools.find(tool => tool.name === 'mcp__srv__fetch')?.deferLoading).toBe(true)
})
it('teaches the listed flow: names in the tool list, parameters through the search', async () => {
  const ctx = await host()
  const server = await deferred(ctx, 160, 'listed')
  await server.sync([{ name: 'fetch', description: 'Fetch one page.', inputSchema: object }])

  // The mode marks declarations for elided parameters, not for withholding.
  expect(ctx.tools.get('mcp__srv__fetch')?.elidedDeclaration).toBe(true)
  expect(ctx.tools.get('mcp__srv__fetch')?.deferLoading).toBeUndefined()

  const prompt = await ctx.systemPrompt.assemble({})
  const guidance = prompt.sections.find(section => section.text.includes('### Tools from MCP server srv'))
  expect(guidance?.text).toContain('each is declared with its name and description but without its parameters')
})

it('lists the offered tools and explains one on request', async () => {
  const ctx = await host()
  const server = await deferred(ctx, 40)
  await server.sync([
    { name: 'create_issue', description: 'Create a GitHub issue.', inputSchema: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] } },
    { name: 'list_issues', description: 'List repository issues.', inputSchema: object },
    { name: 'fetch_page', description: 'Fetch one web page.', inputSchema: object },
    { name: 'create_pr', description: 'Create a pull request.', inputSchema: object },
  ])

  const listing = await executeToolFixture(ctx, {
    name: CALL_TOOL, arguments: {}, callId: ToolCallId('list'),
    signal: new AbortController().signal,
  }) as { content: { text: string }[] }
  const text = listing.content[0]!.text
  expect(text).toContain('4 tools.')
  for (const name of ['create_issue', 'list_issues', 'fetch_page', 'create_pr']) expect(text).toContain(name)
  expect(text).toContain('Create a GitHub issue.')

  // A name with no arguments, or an explicit help request, answers with parameters.
  const help = await executeToolFixture(ctx, {
    name: CALL_TOOL, arguments: { tool: 'create_issue', args: '--help' }, callId: ToolCallId('help'),
    signal: new AbortController().signal,
  }) as { content: { text: string }[] }
  expect(help.content[0]!.text).toContain('### mcp__srv__create_issue')
  expect(help.content[0]!.text).toContain('"title"')

  const miss = await executeToolFixture(ctx, {
    name: CALL_TOOL, arguments: { tool: 'zzz' }, callId: ToolCallId('miss'),
    signal: new AbortController().signal,
  }) as { content: { text: string }[] }
  expect(miss.content[0]!.text).toContain('No tool named "zzz"')
})

it('summarizes a listing longer than it names', async () => {
  const ctx = await host()
  const server = await deferred(ctx)
  await server.sync(Array.from({ length: 62 }, (_, index) => ({ name: `tool_${String(index)}`, inputSchema: object })))

  const listing = await executeToolFixture(ctx, {
    name: CALL_TOOL, arguments: {}, callId: ToolCallId('long-list'),
    signal: new AbortController().signal,
  }) as { content: { text: string }[] }
  const text = listing.content[0]!.text
  expect(text).toContain('62 tools.')
  expect(text).toContain('- tool_59 —')
  expect(text).not.toContain('- tool_60 —')
  expect(text).toContain('… 2 more tools; call this tool with a name to read one.')
})

it('dispatches outside an agent, where the root resolves the tool', async () => {
  const ctx = await host()
  const server = await deferred(ctx)
  await server.sync([{ name: 'fetch', description: 'Fetch one page.', inputSchema: object }])

  // No Agent means no scope: the nested call resolves the registry's current
  // entries, which is how a standalone service invocation reaches a tool.
  const result = await executeToolFixture(ctx, {
    name: CALL_TOOL, arguments: { tool: 'fetch', args: '{}' }, callId: ToolCallId('no-agent'),
    signal: new AbortController().signal,
  })
  expect(JSON.stringify(result)).toContain('called fetch')
})

it('takes the arguments as a plain object, and still takes a JSON string', async () => {
  const ctx = await host()
  const server = await deferred(ctx)
  await server.sync([
    {
      name: 'query',
      description: 'Query one database.',
      inputSchema: { type: 'object', properties: { statement: { type: 'string' } }, required: ['statement'] },
    },
  ])

  // The object form needs no escaping, which is the whole point: a nested command
  // with quotes survives as-is instead of being encoded a second time.
  const statement = "select name from sqlite_master where type = 'table'"
  const plain = await executeToolFixture(ctx, {
    name: CALL_TOOL, arguments: { tool: 'query', args: { statement } }, callId: ToolCallId('plain'),
    signal: new AbortController().signal,
  })
  expect(JSON.stringify(plain)).toContain('called query')
  expect(JSON.stringify(plain)).not.toContain('isError":true')

  // A caller that can only send strings still works.
  const encoded = await executeToolFixture(ctx, {
    name: CALL_TOOL, arguments: { tool: 'query', args: JSON.stringify({ statement }) }, callId: ToolCallId('encoded'),
    signal: new AbortController().signal,
  })
  expect(JSON.stringify(encoded)).toContain('called query')
})

it('renders a nested result as text and names what it cannot carry', () => {
  expect(resultText([{ type: 'text', text: 'first' }, { type: 'text', text: 'second' }], false)).toBe('first\nsecond')
  expect(resultText([{ type: 'text', text: 'boom' }], true)).toBe('Error: boom')
  // Blocks other than text cannot cross this text-only result.
  expect(resultText([{ type: 'reasoning', text: 'why' }], false)).toBe('[reasoning result omitted]')
})

it('withdraws every deferred tool and the call tool with the generation and restores them from the next one', async () => {
  const ctx = await host()
  const server = await deferred(ctx)
  await server.sync([{ name: 'fetch', inputSchema: object }])
  const call = ctx.tools.get(CALL_TOOL)!
  const fetchTool = ctx.tools.get('mcp__srv__fetch')!
  expect(server.status.registers(call)).toBe(true)
  expect(server.status.registers(fetchTool)).toBe(true)

  server.clear()
  expect(server.status.registers(call)).toBe(false)
  expect(server.status.registers(fetchTool)).toBe(false)
  expect(ctx.tools.get(CALL_TOOL)).toBeUndefined()
  expect(ctx.tools.get('mcp__srv__fetch')).toBeUndefined()
  expect(server.loader.size).toBe(0)

  await server.sync([{ name: 'fetch', description: 'New.', inputSchema: object }])
  expect(ctx.tools.get('mcp__srv__fetch')?.description).toBe('New.')
})

it('leaves a server tool named like the call tool out of the generation', async () => {
  const ctx = await host()
  const server = await deferred(ctx)
  const warn = vi.spyOn(server.owner.logger, 'warn')

  await server.sync([{ name: 'call', inputSchema: object }, { name: 'fetch', inputSchema: object }])
  expect(server.loader.size).toBe(1)
  expect(warn).toHaveBeenCalledWith("mcp-client(srv): server tool \"call\" is not offered because its name is the call tool's")
})

it('fails the generation when another registration holds the call tool name', async () => {
  const ctx = await host()
  const { defineTool } = await import('@deepseek-ai/dsh-tools')
  ctx.tools.register(defineTool({
    name: CALL_TOOL, description: 'Foreign.', parameters: {},
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    execute: async () => 'foreign',
  }))
  const server = await deferred(ctx)
  const error = vi.spyOn(server.owner.logger, 'error').mockImplementation(() => {})

  await expect(server.sync([{ name: 'search', inputSchema: object }])).rejects.toBeInstanceOf(McpToolRegistrationError)
  expect(error).toHaveBeenCalledWith(expect.stringContaining('mcp-client(srv): tool registration failed, no tools registered'))
})

it('registers a deferred server through the plugin and calls its tools directly', async () => {
  const ctx = await host()
  const { agent } = await createAgent(ctx)
  const fixture = await startHttpMcpFixture()
  onTestFinished(fixture.close)
  const fiber = await ctx.plugin(McpClient, McpClient.Config({
    transport: 'streamable-http', serverName: 'demo', url: fixture.url,
    toolLoading: 'search', failOnStartupError: true, reconnect: { enabled: false },
  }))

  expect(connectionStatusIn(fiber)!.current()).toMatchObject({ state: 'connected', toolCount: 1 })
  // The deferred tool keeps its schema out of the request but stays callable.
  expect(ctx.tools.get('mcp__demo__ping')?.deferLoading).toBe(true)
  expect(await executeToolFixture(ctx, {
    name: 'mcp__demo__ping', arguments: {}, callId: ToolCallId('ping'), signal: new AbortController().signal, agent,
  })).toMatchObject({ isError: false })
  expect(await executeToolFixture(ctx, {
    name: 'mcp__demo__call', arguments: { tool: 'ping', args: '{}' }, callId: ToolCallId('call'), signal: new AbortController().signal, agent,
  })).toMatchObject({ isError: false })

  await fiber.dispose()
  expect(ctx.tools.get('mcp__demo__call')).toBeUndefined()
  expect(ctx.tools.get('mcp__demo__ping')).toBeUndefined()
})
