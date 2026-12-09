/**
 * Deferred tool loading for one MCP server: every server tool is registered
 * with `deferLoading`, so the adapters keep its schema out of each model
 * request, and one advertised `call` tool lists, explains, and dispatches them.
 *
 * The tool list never changes after the first request: listing, help, and
 * execution all arrive as this tool's result, which the provider caches as an
 * append. Declaring a discovered tool into the request instead would rewrite
 * the cached prefix — `tools` precedes the system prompt and every message — and
 * bill the whole conversation again on every discovery.
 *
 * @module
 */

import type { Context } from '@deepseek-ai/cordis'
import type { ContentBlock } from '@deepseek-ai/dsh-llm'
import { truncateWithoutSplittingSurrogatePair } from '@deepseek-ai/dsh-output-retention'
import { defineTool, type ToolDefinition, type ToolRunContext } from '@deepseek-ai/dsh-tools'
import type { McpToolRegistrar } from './status.ts'
import { CALL_RAW_NAME, publicToolName } from './tools.ts'

export { CALL_RAW_NAME } from './tools.ts'

/**
 * How the adapters declare a deferred server's tools.
 *
 * `'listed'` declares each tool with its name and description but no
 * parameters, so any provider that only calls declared functions can still call
 * it. `'dispatch'` withholds every declaration; `call` remains the only way to
 * reach those tools, which keeps the request's tool list fixed for the Session.
 * `'shell'` registers no model-facing tool at all: the tools are reachable only
 * through the shell launchers `shellAccess` publishes, and a system prompt
 * section teaches that surface. The retired `search` spelling resolves to
 * `'dispatch'`, so an existing profile keeps loading.
 */
export type DeferralMode = 'listed' | 'dispatch' | 'shell'

/** Arguments one `call` invocation accepts. */
interface CallArgs {
  /** Tool to inspect or run; omitted lists the server's tools. */
  readonly tool?: string
  /**
   * The tool's arguments as a plain object, or `--help` for its parameters.
   * A JSON string is also accepted, for a caller that must encode them.
   */
  readonly args?: Readonly<Record<string, unknown>> | string
}

/** Content requesting a tool's usage instead of a call: `--help`, `help`, or `?`. */
const HELP_RE = /^\s*(?:--help|help|\?)?\s*$/iu

/** Tools one listing names before it summarizes the rest. */
const LISTING_LIMIT = 60

/**
 * Flatten a nested call's content to the text this tool returns, naming any
 * block a text-only result cannot carry.
 * @param content - the nested call's content blocks.
 * @param isError - whether the nested call failed.
 * @returns the text, prefixed with `Error:` for a failed call.
 */
export function resultText(content: readonly ContentBlock[], isError: boolean): string {
  const parts = content.map(block => block.type === 'text' ? block.text : `[${block.type} result omitted]`)
  const body = parts.join('\n')
  return isError ? `Error: ${body}` : body
}

/**
 * Owns one deferred server's `call` tool and the generation of deferred
 * definitions. A published generation registers the `call` tool and every
 * server tool marked `deferLoading`; on a `shell` server it registers no tool
 * and instead mounts a system prompt section teaching the launcher surface.
 */
export class McpToolLoader {
  /** Model-facing name of this server's `call` tool; also the section name stem on a `shell` server. */
  readonly name: string
  private readonly callTool: ToolDefinition
  /** The published generation's tools by raw name; empty while none is published. */
  private offered: ReadonlyMap<string, ToolDefinition> = new Map()

  /**
   * Define the `call` tool.
   * @param ctx - the server plugin's context; it owns the `call` tool.
   * @param serverName - the server's tool namespace.
   * @param descriptionMaxLength - maximum characters of each tool's listing summary.
   * @param registrar - registers the `call` tool and the deferred tools for the instance's status handle.
   */
  constructor(
    private readonly ctx: Context,
    private readonly serverName: string,
    private readonly descriptionMaxLength: number,
    private readonly mode: DeferralMode,
    private readonly registrar: McpToolRegistrar,
  ) {
    this.name = publicToolName(serverName, CALL_RAW_NAME)
    this.callTool = defineTool({
      name: this.name,
      description: `List, explain, or run the tools of MCP server ${serverName}. Omit every argument to list them; pass a tool with no arguments (or with "--help") for its parameters; pass a tool and a JSON arguments object to run it.`,
      guidance: {
        section: `mcp:${serverName}:tools`,
        order: 'MCP_SERVERS',
        // Conditional wording: on routes that withhold deferred schemas this is
        // the only teaching; on routes that send everything eagerly the second
        // sentence keeps it truthful and the model calls tools without it.
        text: () => this.guidance(),
        retirement: `MCP server ${JSON.stringify(serverName)} no longer defers its tools; call its tools directly from your tool list.`,
      },
      parameters: {
        tool: { type: 'string', description: 'Tool to list, explain, or run. Omit to list this server\'s tools.' },
        args: {
          // The object form comes first on purpose: a JSON string forces the
          // model to escape every quote in a nested command, and a single wrong
          // escape makes the arguments unparseable. The string form stays for a
          // provider or caller that can only send strings.
          oneOf: [{ type: 'object', additionalProperties: true }, { type: 'string' }],
          description: 'Arguments for the tool, as a plain object such as {"query":"x"}; a JSON string is accepted too. Omit it, or pass "--help", to get the tool\'s parameters instead of running it.',
        },
      },
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: value }],
      },
      execute: async (args, exec) => {
        const { tool, args: raw } = args as CallArgs
        if (tool === undefined) return this.listing()
        const definition = this.offered.get(tool)
        if (definition === undefined) return this.unknown(tool)
        if (raw === undefined || (typeof raw === 'string' && HELP_RE.test(raw))) return this.help(definition)
        return this.dispatch(definition, raw, exec)
      },
    })
  }

  /** Number of tools the published generation offers. */
  get size(): number {
    return this.offered.size
  }

  /**
   * The published generation's tools by public name.
   * @returns the tool definitions a `call` invocation can reach.
   */
  definitions(): ReadonlyMap<string, ToolDefinition> {
    return this.offered
  }

  /**
   * The system prompt section teaching the deferred surface: which tools exist,
   * that their schemas are withheld, and the list/help/run flow — or, on a
   * `shell` server, the launcher command form.
   * @returns the section text, or an empty string while nothing is published.
   */
  private guidance(): string {
    if (this.offered.size === 0) return ''
    if (this.mode === 'shell') return this.shellGuidance()
    const listed = this.mode === 'listed'
    return [
      `### Tools from MCP server ${this.serverName}`,
      `This server exposes ${this.offered.size} tools, and ${listed
        ? 'each is declared with its name and description but without its parameters'
        : 'their names, descriptions, and schemas are not in your tool list'}.`
        + ` Call ${this.name} with no arguments to list them, with a tool name to read its parameters,`
        + ' and with a tool name plus a JSON arguments object to run it.',
    ].join('\n\n')
  }

  /**
   * The system prompt section for a `shell` server: the tools are shell-only, so
   * the section names them and teaches the launcher command form.
   * @returns the section text, or an empty string while nothing is published.
   */
  private shellGuidance(): string {
    if (this.offered.size === 0) return ''
    const names = [...this.offered.keys()]
    const shown = names.slice(0, LISTING_LIMIT)
    const lines = shown.map((name) => {
      const definition = this.offered.get(name)
      return `- ${name} — ${this.summary(definition?.description ?? '')}`
    })
    if (names.length > shown.length) {
      lines.push(`- … ${String(names.length - shown.length)} more tools.`)
    }
    return [
      `### Tools from MCP server ${this.serverName}`,
      `This server exposes ${this.offered.size} tools only as shell commands, not in your`
        + ` tool list: run ${this.name} <tool> [JSON arguments] (or mcp__${this.serverName}__<tool> [JSON`
        + ' arguments]) through the bash tool, and pipe its text through grep or head before'
        + ' relaying it. Its tools:',
      ...lines,
    ].join('\n')
  }

  /**
   * Publish one generation. On `listed` and `dispatch` servers this registers
   * the `call` tool plus every server tool marked `deferLoading` (or
   * `elidedDeclaration` on `listed`), so the adapters keep the schemas out of
   * each model request while `call` still reaches them. On a `shell` server it
   * registers no tool and instead mounts a system prompt section teaching the
   * launcher surface; the deferred registrations remain, both as the launchers'
   * catalog and so an Agent can call a tool by name programmatically.
   * @param tools - the generation's tool definitions by raw name, without a tool named like the `call` tool.
   * @returns the withdrawal, which unregisters the section (or `call` tool) and every deferred tool.
   * @throws when the `call` tool name is already registered on a non-shell server; nothing is published then.
   */
  publish(tools: ReadonlyMap<string, ToolDefinition>): () => void {
    let offered = tools
    if (offered.has(CALL_RAW_NAME)) {
      this.ctx.logger.warn(`mcp-client(${this.serverName}): server tool "${CALL_RAW_NAME}" is not offered because its name is the call tool's`)
      const filtered = new Map(offered)
      filtered.delete(CALL_RAW_NAME)
      offered = filtered
    }
    const unregisterSurface = this.mode === 'shell'
      ? this.registerShellSection()
      : this.registrar.register(this.ctx, this.callTool)
    const unregisterTools = [...offered.values()].map(definition =>
      this.registrar.register(this.ctx, this.mode === 'listed'
        ? { ...definition, elidedDeclaration: true }
        : { ...definition, deferLoading: true }))
    this.offered = offered
    return () => {
      unregisterSurface()
      for (const unregister of unregisterTools) unregister()
      this.offered = new Map()
    }
  }

  /**
   * Mount the `shell` mode's system prompt section for the current generation.
   * @returns the withdrawal, which removes the section.
   */
  private registerShellSection(): () => void {
    // Optional in a deployment, so it is read through `ctx.get` rather than
    // injected; a property read would throw `cannot get property … without
    // inject` and fail the server's activation (postmortem 0001).
    const systemPrompt = this.ctx.get('systemPrompt') as {
      getSectionOrder(name: 'MCP_SERVERS'): number
      section(section: { name: string; order: number; text: () => string; replacement: string; retirement: string }): () => void
    } | undefined
    if (systemPrompt === undefined) {
      this.ctx.logger.warn(`mcp-client(${this.serverName}): shell-only server has no system prompt to teach its launchers`)
      return () => undefined
    }
    const name = `mcp:${this.serverName}:tools`
    return systemPrompt.section({
      name,
      order: systemPrompt.getSectionOrder('MCP_SERVERS'),
      text: () => this.shellGuidance(),
      replacement: `MCP server ${JSON.stringify(this.serverName)} no longer serves its tools through shell launchers.`,
      retirement: `MCP server ${JSON.stringify(this.serverName)} no longer serves its tools through shell launchers.`,
    })
  }

  /** Every offered tool with its one-line summary, bounded for a single result. */
  private listing(): string {
    if (this.offered.size === 0) return 'No tools are available from this server.'
    const names = [...this.offered.keys()]
    const shown = names.slice(0, LISTING_LIMIT)
    const lines = shown.map((name) => {
      const definition = this.offered.get(name)
      return `- ${name} — ${this.summary(definition?.description ?? '')}`
    })
    if (names.length > shown.length) {
      lines.push(`- … ${String(names.length - shown.length)} more tools; call this tool with a name to read one.`)
    }
    return [
      `${String(this.offered.size)} tools. Pass a name as "tool" for its parameters, or a name plus a JSON object in "args" to run it.`,
      ...lines,
    ].join('\n')
  }

  /** Usage and parameters for one offered tool. */
  private help(definition: ToolDefinition): string {
    return [
      `### ${definition.name}`,
      definition.description,
      `Parameters: ${JSON.stringify(definition.parameters)}`,
      'Run it by passing this name as "tool" and a JSON arguments object as "args".',
    ].join('\n')
  }

  /** The tool names a mistyped request could have meant. */
  private unknown(tool: string): string {
    const names = [...this.offered.keys()]
    return [
      `No tool named ${JSON.stringify(tool)} on MCP server ${this.serverName}.`,
      names.length === 0 ? 'This server offers no tools.' : `Available: ${names.join(', ')}.`,
    ].join(' ')
  }

  /**
   * Run one offered tool through the shared execution pipeline, so approval,
   * guards, step admission, and result rendering behave exactly as a direct call.
   * @param definition - the offered tool to run.
   * @param raw - the JSON arguments object the model supplied.
   * @param exec - the enclosing call's identity, cancellation, and scope.
   * @returns the nested call's text, or an error the model can repair from.
   */
  private async dispatch(
    definition: ToolDefinition,
    raw: Readonly<Record<string, unknown>> | string,
    exec: ToolRunContext,
  ): Promise<string> {
    const argumentsJson = typeof raw === 'string' ? raw : JSON.stringify(raw)
    // The nested call keeps the enclosing call id: it is not logged separately,
    // so the identity only correlates the result with this dispatch.
    const result = await this.ctx.tools.execute({
      calls: [{ type: 'tool-call' as const, id: exec.callId, name: definition.name, arguments: argumentsJson }],
      signal: exec.signal,
      ...exec.agent === undefined ? {} : { agent: exec.agent },
      ...exec.toolStep === undefined ? {} : { toolStep: exec.toolStep },
    })
    const outcome = result.results[0]?.result
    if (outcome === undefined) return `${definition.name} returned no result.`
    return resultText(outcome.content, outcome.isError)
  }

  /** First description line with whitespace collapsed, capped at the configured length. */
  private summary(description: string): string {
    const [first = ''] = description.trim().split('\n', 1)
    const line = first.replaceAll(/\s+/g, ' ').trim()
    if (line.length <= this.descriptionMaxLength) return line
    return truncateWithoutSplittingSurrogatePair(line, this.descriptionMaxLength - 3) + '...'
  }
}
