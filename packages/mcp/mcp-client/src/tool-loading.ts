/**
 * On-demand tool loading for one MCP server: the server's tools stay out of the
 * tool registry, a system prompt section lists them, and the server's loader
 * tool registers the selected ones in the calling agent's own scope.
 *
 * @module
 */

import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { truncateWithoutSplittingSurrogatePair } from '@deepseek-ai/dsh-output-retention'
import { createScope, type Scope } from '@deepseek-ai/dsh-scope'
import { defineTool, type ToolDefinition } from '@deepseek-ai/dsh-tools'
import type { McpToolRegistrar } from './status.ts'
import { publicToolName } from './tools.ts'

/** Raw name of the loader tool inside the server's `mcp__<serverName>__` namespace. */
export const LOADER_RAW_NAME = 'load_tools'

/** Raw name of the search tool used by the zero-catalog mode. */
export const SEARCH_RAW_NAME = 'search_tools'

/** One agent's loaded tools from this server. */
interface AgentLoads {
  readonly scope: Scope
  /** Raw names this agent loaded; a name stays loaded while the server offers it. */
  readonly names: Set<string>
  /** Live registrations by raw name; empty while no generation is published. */
  readonly registered: Map<string, () => void>
}

/**
 * Owns one on-demand server's loader tool, its prompt catalog, and each agent's
 * loaded tools. A published generation registers the loader and re-registers
 * every agent's loaded tools that the generation still offers.
 */
export class McpToolLoader {
  /** Model-facing name of this server's loader tool. */
  readonly name: string
  private readonly tool: ToolDefinition
  private readonly searchTool: ToolDefinition | undefined
  private readonly mode: 'on-demand' | 'search'
  /** The published generation's tools by raw name; empty while none is published. */
  private offered: ReadonlyMap<string, ToolDefinition> = new Map()
  private readonly loads = new Map<Agent, AgentLoads>()

  /**
   * Define the loader and release each agent's loaded tools with the agent.
   * @param ctx - the server plugin's context; it owns the loader and the agents' scopes.
   * @param serverName - the server's tool namespace.
   * @param descriptionMaxLength - maximum characters of each tool's catalog summary.
   * @param registrar - registers the loader tool and loaded tools for the instance's status handle.
   * @param mode - search omits the name catalog and adds a search tool (default on-demand).
   */
  constructor(
    private readonly ctx: Context,
    private readonly serverName: string,
    private readonly descriptionMaxLength: number,
    private readonly registrar: McpToolRegistrar,
    mode: 'on-demand' | 'search' = 'on-demand',
  ) {
    this.name = publicToolName(serverName, LOADER_RAW_NAME)
    this.mode = mode
    this.tool = defineTool({
      name: this.name,
      description: mode === 'search'
        ? `Add tools from MCP server ${serverName} to your tool list. Search for a capability with ${publicToolName(serverName, SEARCH_RAW_NAME)}, then load the names here.`
        : `Add tools from MCP server ${serverName} to your tool list. The system prompt lists them under "On-demand tools from MCP server ${serverName}".`,
      guidance: { section: `mcp:${serverName}:tools`, order: 'MCP_SERVERS', text: () => this.catalog() },
      parameters: {
        tools: { type: 'array', required: true, items: { type: 'string' }, description: mode === 'search' ? 'Tool names returned by the search.' : 'Tool names exactly as that list shows them.' },
      },
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: value }],
      },
      // The executor turns a synchronous validation failure into a rejected call.
      execute: (args, exec) => new Promise((resolve) => { resolve(this.load(args.tools, exec.agent)) }),
    })
    this.searchTool = mode === 'search' ? defineTool({
      name: publicToolName(serverName, SEARCH_RAW_NAME),
      description: `Search the tools of MCP server ${serverName} by capability. Returns up to three names and descriptions; load one with ${this.name}.`,
      parameters: {
        query: { type: 'string', required: true, description: 'Words describing the capability you need.' },
      },
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: value }],
      },
      execute: args => new Promise((resolve) => { resolve(this.search(args.query)) }),
    }) : undefined
    ctx.on('agent/disposed', ({ agent }) => {
      const loads = this.loads.get(agent)
      this.loads.delete(agent)
      // Cordis contains disposal failures, and this plugin's unload awaits a disposal still in flight.
      void loads?.scope.dispose()
    })
  }

  /** Number of tools the published generation offers. */
  get size(): number {
    return this.offered.size
  }

  /**
   * Publish one generation: register the loader, then re-register each agent's loaded tools the generation still offers.
   * @param tools - the generation's tool definitions by raw name, without a tool named like the loader.
   * @returns the withdrawal, which unregisters the loader and the loaded tools while keeping the loaded names for the next generation.
   * @throws when the loader name is already registered; nothing is published then.
   */
  publish(tools: ReadonlyMap<string, ToolDefinition>): () => void {
    let offered = tools
    if (this.mode === 'search' && offered.has(SEARCH_RAW_NAME)) {
      this.ctx.logger.warn(`mcp-client(${this.serverName}): server tool "search_tools" is not offered because its name is the search tool's`)
      const filtered = new Map(offered)
      filtered.delete(SEARCH_RAW_NAME)
      offered = filtered
    }
    const unregister = this.registrar.register(this.ctx, this.tool)
    const unregisterSearch = this.searchTool === undefined ? undefined : this.registrar.register(this.ctx, this.searchTool)
    this.offered = offered
    for (const loads of this.loads.values()) {
      for (const name of loads.names) {
        const definition = offered.get(name)
        if (definition === undefined) loads.names.delete(name)
        else this.register(loads, name, definition)
      }
    }
    return () => {
      unregister()
      unregisterSearch?.()
      this.offered = new Map()
      for (const loads of this.loads.values()) {
        for (const dispose of loads.registered.values()) dispose()
        loads.registered.clear()
      }
    }
  }

  /**
   * Render the system prompt catalog of the published generation, which registers the loader.
   * @returns the catalog, or an empty string when no generation is published.
   */
  catalog(): string {
    if (this.offered.size === 0) return ''
    if (this.mode === 'search') {
      return [
        `### Tools from MCP server ${this.serverName}`,
        `You have ${this.offered.size} tools available, but their names, descriptions, and schemas are not sent to you. Call ${publicToolName(this.serverName, SEARCH_RAW_NAME)} with a description of the capability you need, then load a result with ${this.name}.`,
      ].join('\n\n')
    }
    const tools = [...this.offered].sort(([a], [b]) => a < b ? -1 : 1).map(([name, definition]) => {
      const summary = this.summary(definition.description)
      return summary === '' ? `- ${name}` : `- ${name}: ${summary}`
    })
    return [
      `### On-demand tools from MCP server ${this.serverName}`,
      `These tools are not in your tool list. Before calling one, load it with ${this.name}.`,
      tools.join('\n'),
    ].join('\n\n')
  }

  /** First description line with whitespace collapsed, capped at the configured length. */
  private summary(description: string): string {
    const [first = ''] = description.trim().split('\n', 1)
    const line = first.replaceAll(/\s+/g, ' ').trim()
    if (line.length <= this.descriptionMaxLength) return line
    return truncateWithoutSplittingSurrogatePair(line, this.descriptionMaxLength - 3) + '...'
  }

  /** Rank offered tools by a capability query and return at most three names and summaries. */
  private search(query: string): string {
    if (this.offered.size === 0) return 'No tools are available from this server.'
    const terms = query.toLowerCase().split(/\s+/).filter(term => term !== '')
    const matches = [...this.offered].map(([name, definition]) => {
      const haystack = `${name} ${definition.description}`.toLowerCase()
      const score = terms.reduce((total, term) =>
        total + (name.toLowerCase().includes(term) ? 3 : 0) + (haystack.includes(term) ? 1 : 0), 0)
      return { name, definition, score }
    }).filter(match => match.score > 0)
      .sort((left, right) => right.score - left.score || left.name.localeCompare(right.name))
      .slice(0, 3)
    if (matches.length === 0) return 'No tools matched. Try different words.'
    return [
      `Matches. Load one with ${this.name}.`,
      ...matches.map(match => `- ${match.name}: ${this.summary(match.definition.description)}`),
    ].join('\n')
  }

  /** Validate every requested name before registering any in the agent's own scope. */
  private load(requested: readonly string[], agent: Agent | undefined): string {
    if (agent === undefined) throw new Error(`${this.name} requires an agent`)
    if (requested.length === 0) throw new Error(`${this.name} requires at least one tool name`)
    const unknown = requested.filter(name => !this.offered.has(name))
    if (unknown.length > 0) {
      throw new Error(`MCP server ${this.serverName} does not offer ${unknown.map(name => `"${name}"`).join(', ')}; use names from its on-demand tool list`)
    }
    let loads = this.loads.get(agent)
    if (loads === undefined) {
      loads = { scope: createScope(this.ctx, agent), names: new Set(), registered: new Map() }
      this.loads.set(agent, loads)
    }
    const loaded: string[] = []
    const present: string[] = []
    for (const name of new Set(requested)) {
      // oxlint-disable-next-line typescript/no-non-null-assertion -- every requested name is offered
      const definition = this.offered.get(name)!
      if (loads.registered.has(name)) {
        present.push(definition.name)
        continue
      }
      loads.registered.set(name, this.registrar.register(loads.scope.ctx, definition))
      loads.names.add(name)
      loaded.push(definition.name)
    }
    return [
      ...loaded.length > 0 ? [`Loaded: ${loaded.join(', ')}.`] : [],
      ...present.length > 0 ? [`Already loaded: ${present.join(', ')}.`] : [],
    ].join('\n')
  }

  /** Register one loaded tool for one agent; a failure drops only that tool for that agent. */
  private register(loads: AgentLoads, name: string, definition: ToolDefinition): void {
    try {
      loads.registered.set(name, this.registrar.register(loads.scope.ctx, definition))
    } catch (error) {
      loads.names.delete(name)
      this.ctx.logger.error(`mcp-client(${this.serverName}): could not restore loaded tool "${name}" for an agent: ${String(error)}`)
    }
  }
}
