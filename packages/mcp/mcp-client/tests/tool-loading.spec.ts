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
import { McpToolLoader, type DeferralMode } from '../src/tool-loading.ts'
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
async function deferred(ctx: Context, maxLength = 160, mode: DeferralMode = 'search') {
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

const SEARCH_TOOL = 'mcp__srv__search_tools'

it('registers every tool deferred plus one advertised search tool', async () => {
  const ctx = await host()
  const server = await deferred(ctx, 24)
  const disposers = await server.sync([
    { name: 'search', description: '  Search   the workspace.\nLonger details stay out of the summary.', inputSchema: object },
    { name: 'fetch', description: 'Fetch one page by its identifier from the workspace.', inputSchema: object },
    { name: 'ping', inputSchema: object },
  ])

  // One combined withdrawal covers the search tool and every deferred tool.
  expect([...disposers.keys()]).toEqual([SEARCH_TOOL])
  expect(server.loader.size).toBe(3)
  const search = ctx.tools.get(SEARCH_TOOL)!
  expect(search).toBeDefined()
  expect(search.deferLoading).toBeUndefined()
  expect(search.description).toBe("Search the tools of MCP server srv by capability. Returns each match's name, description, and parameter schema; call a returned tool directly by its name.")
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
  expect(guidance?.text).toContain(`${SEARCH_TOOL} with a description of the capability you need`)

  // Withdrawing the generation withdraws the section: no stale instructions remain.
  server.clear()
  const after = await ctx.systemPrompt.assemble({})
  expect(after.sections.find(section => section.name.includes('mcp:srv:tools'))).toBeUndefined()
})

it('declares the tools a search matched, so the next request can call them', async () => {
  const ctx = await host()
  const server = await deferred(ctx)
  const { agent } = await createAgent(ctx)
  await server.sync([{ name: 'fetch', description: 'Fetch one page.', inputSchema: object }])

  // Before searching, the assembly carries it only as a deferred declaration, which
  // the adapters keep out of the request.
  const before = await ctx.systemPrompt.assemble({ scope: agent })
  expect(before.tools.find(tool => tool.name === 'mcp__srv__fetch')?.deferLoading).toBe(true)

  const result = await executeToolFixture(ctx, {
    name: SEARCH_TOOL, arguments: { query: 'fetch page' }, callId: ToolCallId('search'), signal: new AbortController().signal, agent,
  })
  expect(JSON.stringify(result)).toContain('now declared for you')
  expect(JSON.stringify(result)).toContain('mcp__srv__fetch')

  // The next request declares the matched tool in full, which is what lets the model call it.
  const after = await ctx.systemPrompt.assemble({ scope: agent })
  const declared = after.tools.find(tool => tool.name === 'mcp__srv__fetch')
  expect(declared?.deferLoading).toBeUndefined()
  expect(declared?.parameters).toEqual(object)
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

it('returns at most three matches with name, description, and parameter schema', async () => {
  const ctx = await host()
  const server = await deferred(ctx, 40)
  await server.sync([
    { name: 'create_issue', description: 'Create a GitHub issue.', inputSchema: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] } },
    { name: 'list_issues', description: 'List repository issues.', inputSchema: object },
    { name: 'fetch_page', description: 'Fetch one web page.', inputSchema: object },
    { name: 'create_pr', description: 'Create a pull request.', inputSchema: object },
  ])

  const result = await executeToolFixture(ctx, {
    name: SEARCH_TOOL, arguments: { query: 'issue' }, callId: ToolCallId('search'),
    signal: new AbortController().signal,
  }) as { content: { text: string }[] }
  const text = result.content[0]!.text
  expect(text).toContain('Matches. Call a returned tool directly by its name.')
  expect(text).toContain('### mcp__srv__create_issue')
  expect(text).toContain('Create a GitHub issue.')
  expect(text).toContain('"title"')
  expect(text).not.toContain('fetch_page')
  expect(text.split('### ')).toHaveLength(3)

  const miss = await executeToolFixture(ctx, {
    name: SEARCH_TOOL, arguments: { query: 'zzz' }, callId: ToolCallId('search'),
    signal: new AbortController().signal,
  }) as { content: { text: string }[] }
  expect(miss.content[0]!.text).toBe('No tools matched. Try different words.')
})

it('withdraws every deferred tool and the search tool with the generation and restores them from the next one', async () => {
  const ctx = await host()
  const server = await deferred(ctx)
  await server.sync([{ name: 'fetch', inputSchema: object }])
  const search = ctx.tools.get(SEARCH_TOOL)!
  const fetchTool = ctx.tools.get('mcp__srv__fetch')!
  expect(server.status.registers(search)).toBe(true)
  expect(server.status.registers(fetchTool)).toBe(true)

  server.clear()
  expect(server.status.registers(search)).toBe(false)
  expect(server.status.registers(fetchTool)).toBe(false)
  expect(ctx.tools.get(SEARCH_TOOL)).toBeUndefined()
  expect(ctx.tools.get('mcp__srv__fetch')).toBeUndefined()
  expect(server.loader.size).toBe(0)

  await server.sync([{ name: 'fetch', description: 'New.', inputSchema: object }])
  expect(ctx.tools.get('mcp__srv__fetch')?.description).toBe('New.')
})

it('leaves a server tool named like the search tool out of the generation', async () => {
  const ctx = await host()
  const server = await deferred(ctx)
  const warn = vi.spyOn(server.owner.logger, 'warn')

  await server.sync([{ name: 'search_tools', inputSchema: object }, { name: 'fetch', inputSchema: object }])
  expect(server.loader.size).toBe(1)
  expect(warn).toHaveBeenCalledWith("mcp-client(srv): server tool \"search_tools\" is not offered because its name is the search tool's")
})

it('fails the generation when another registration holds the search tool name', async () => {
  const ctx = await host()
  const { defineTool } = await import('@deepseek-ai/dsh-tools')
  ctx.tools.register(defineTool({
    name: SEARCH_TOOL, description: 'Foreign.', parameters: {},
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
    name: 'mcp__demo__search_tools', arguments: { query: 'ping' }, callId: ToolCallId('search'), signal: new AbortController().signal, agent,
  })).toMatchObject({ isError: false })

  await fiber.dispose()
  expect(ctx.tools.get('mcp__demo__search_tools')).toBeUndefined()
  expect(ctx.tools.get('mcp__demo__ping')).toBeUndefined()
})
