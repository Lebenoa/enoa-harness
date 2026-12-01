/**
 * Deferred tool loading for one MCP server: every server tool is registered
 * with `deferLoading`, so the adapters keep its schema out of each model
 * request, and one advertised search tool is the model's discoverer. A search
 * returns the matching tools' names, descriptions, and parameter schemas, and
 * the model then calls a returned tool directly by its name — there is no
 * load step and no per-agent state.
 *
 * @module
 */

import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { truncateWithoutSplittingSurrogatePair } from '@deepseek-ai/dsh-output-retention'
import { createScope, type Scope } from '@deepseek-ai/dsh-scope'
import { defineTool, type ToolDefinition } from '@deepseek-ai/dsh-tools'
import type { McpToolRegistrar } from './status.ts'
import { publicToolName, SEARCH_RAW_NAME } from './tools.ts'

export { SEARCH_RAW_NAME } from './tools.ts'

/**
 * How the adapters declare a deferred server's tools.
 *
 * `'listed'` declares each tool with its name and description but no
 * parameters, so any provider that only calls declared functions can still
 * call it. `'search'` withholds every declaration, which needs provider-side
 * activation of a searched tool: DeepSeek's `defer_loading` and Anthropic's
 * tool search provide it, and a plain OpenAI-compatible route does not, where
 * the model then refuses to call a tool it cannot see declared.
 */
export type DeferralMode = 'listed' | 'search'

/**
 * One agent's tools that a search declared for it: a nearer scope whose
 * registrations shadow this server's deferred ones, so the next request
 * carries those definitions fully declared. A name stays declared while the
 * generation still offers it.
 */
interface AgentDeclarations {
  readonly scope: Scope
  /** Raw names declared for this agent, by the registration that declares each. */
  readonly names: Map<string, () => void>
}

/**
 * Owns one deferred server's search tool and the generation of deferred
 * definitions. A published generation registers the search tool and every
 * server tool marked `deferLoading`.
 */
export class McpToolLoader {
  /** Model-facing name of this server's search tool. */
  readonly name: string
  private readonly searchTool: ToolDefinition
  /** The published generation's tools by raw name; empty while none is published. */
  private offered: ReadonlyMap<string, ToolDefinition> = new Map()
  /** Tools a search declared for one agent, released with that agent. */
  private readonly declarations = new Map<Agent, AgentDeclarations>()

  /**
   * Define the search tool.
   * @param ctx - the server plugin's context; it owns the search tool.
   * @param serverName - the server's tool namespace.
   * @param descriptionMaxLength - maximum characters of each tool's search summary.
   * @param registrar - registers the search tool and the deferred tools for the instance's status handle.
   */
  constructor(
    private readonly ctx: Context,
    private readonly serverName: string,
    private readonly descriptionMaxLength: number,
    private readonly mode: DeferralMode,
    private readonly registrar: McpToolRegistrar,
  ) {
    this.name = publicToolName(serverName, SEARCH_RAW_NAME)
    this.searchTool = defineTool({
      name: this.name,
      description: `Search the tools of MCP server ${serverName} by capability. Returns each match's name, description, and parameter schema; call a returned tool directly by its name.`,
      guidance: {
        section: `mcp:${serverName}:tools`,
        order: 'MCP_SERVERS',
        // Conditional wording: on routes that withhold deferred schemas this is
        // the only teaching; on routes that send everything eagerly the second
        // sentence keeps it truthful and the model calls tools without searching.
        text: () => this.guidance(),
        retirement: `MCP server ${JSON.stringify(serverName)} no longer defers its tools; call its tools directly from your tool list.`,
      },
      parameters: {
        query: { type: 'string', required: true, description: 'Words describing the capability you need.' },
      },
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: value }],
      },
      // `exec.agent` is absent outside an agent, where a match cannot be
      // declared; the search still answers with the schemas it found.
      execute: (args, exec) => Promise.resolve(this.search(args.query, exec.agent)),
    })
    ctx.on('agent/disposed', ({ agent }) => {
      const declarations = this.declarations.get(agent)
      this.declarations.delete(agent)
      // Cordis contains disposal failures, and this plugin's unload awaits a disposal still in flight.
      void declarations?.scope.dispose()
    })
  }

  /** Number of tools the published generation offers. */
  get size(): number {
    return this.offered.size
  }

  /**
   * The system prompt section teaching the deferred surface: which tools exist,
   * that their schemas may be withheld, and the search-then-call-directly flow.
   * @returns the section text, or an empty string while nothing is published.
   */
  private guidance(): string {
    if (this.offered.size === 0) return ''
    const listed = this.mode === 'listed'
    return [
      `### Tools from MCP server ${this.serverName}`,
      `This server exposes ${this.offered.size} tools, and ${listed
        ? 'each is declared with its name and description but without its parameters'
        : 'their names, descriptions, and schemas are not in your tool list'}.`
        + ` Call ${this.name} with a description of the capability you need before calling one of`
        + ' them: it declares the matching tools for you and returns their parameter schemas, and you'
        + ' then call one directly by its name, passing those parameters.',
    ].join('\n\n')
  }

  /**
   * Publish one generation: register the search tool and every server tool
   * marked `deferLoading`, so the adapters keep their schemas out of each
   * model request while the step still declares them callable.
   * @param tools - the generation's tool definitions by raw name, without a tool named like the search tool.
   * @returns the withdrawal, which unregisters the search tool and every deferred tool.
   * @throws when the search tool name is already registered; nothing is published then.
   */
  publish(tools: ReadonlyMap<string, ToolDefinition>): () => void {
    let offered = tools
    if (offered.has(SEARCH_RAW_NAME)) {
      this.ctx.logger.warn(`mcp-client(${this.serverName}): server tool "search_tools" is not offered because its name is the search tool's`)
      const filtered = new Map(offered)
      filtered.delete(SEARCH_RAW_NAME)
      offered = filtered
    }
    const unregisterSearch = this.registrar.register(this.ctx, this.searchTool)
    const unregisterTools = [...offered.values()].map(definition =>
      this.registrar.register(this.ctx, this.mode === 'listed'
        ? { ...definition, elidedDeclaration: true }
        : { ...definition, deferLoading: true }))
    this.offered = offered
    return () => {
      unregisterSearch()
      for (const unregister of unregisterTools) unregister()
      // A declared tool whose generation is gone can no longer be called, so
      // each agent's declaration is released with the generation that offered it.
      for (const declarations of this.declarations.values()) {
        for (const unregister of declarations.names.values()) unregister()
        declarations.names.clear()
      }
      this.offered = new Map()
    }
  }

  /** Rank offered tools by a capability query and return at most three with their parameter schemas. */
  private search(query: string, agent: Agent | undefined): string {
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
    // Declaring the matches is what makes them callable: a model calls only
    // tools its request carries, so a result that merely printed the schema
    // sent the next step looking for a tool that was never declared.
    const declared = agent === undefined ? [] : this.declare(agent, matches.map(match => match.name))
    return [
      declared.length === 0
        ? 'Matches. Call a returned tool directly by its name.'
        : `Matches, now declared for you: ${declared.join(', ')}. Call one directly by its name.`,
      ...matches.map(match => [
        `### ${publicToolName(this.serverName, match.name)}`,
        this.summary(match.definition.description),
        `Parameters: ${JSON.stringify(match.definition.parameters)}`,
      ].join('\n')),
    ].join('\n\n')
  }

  /**
   * Declare offered tools for one agent in a scope nearer than this server's
   * deferred registrations, so the next request carries them fully declared.
   * @param agent - the agent whose following requests receive the declarations.
   * @param names - raw names to declare; an already-declared name is skipped.
   * @returns the public names this call newly declared.
   */
  private declare(agent: Agent, names: readonly string[]): string[] {
    let declarations = this.declarations.get(agent)
    if (declarations === undefined) {
      declarations = { scope: createScope(this.ctx, agent), names: new Map() }
      this.declarations.set(agent, declarations)
    }
    const declared: string[] = []
    for (const name of names) {
      if (declarations.names.has(name)) continue
      const definition = this.offered.get(name)
      if (definition === undefined) continue
      declarations.names.set(name, this.registrar.register(declarations.scope.ctx, definition))
      declared.push(definition.name)
    }
    return declared
  }

  /** First description line with whitespace collapsed, capped at the configured length. */
  private summary(description: string): string {
    const [first = ''] = description.trim().split('\n', 1)
    const line = first.replaceAll(/\s+/g, ' ').trim()
    if (line.length <= this.descriptionMaxLength) return line
    return truncateWithoutSplittingSurrogatePair(line, this.descriptionMaxLength - 3) + '...'
  }
}
