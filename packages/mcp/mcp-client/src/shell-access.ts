/**
 * Shell access to one deferred server's tools.
 *
 * A model that reaches a tool through `call` pays one tool round trip; the same
 * dispatch from a shell command can pipe the result through `grep`, so this
 * module also publishes launchers on a per-agent `PATH` directory. The
 * directory is the capability: it is resolved per execution from the calling
 * agent, it holds one launcher per tool of the current generation, and each
 * launcher carries a secret bound to that agent. A shell therefore reaches only
 * the tools of the agent that ran it, through the same `ctx.tools.execute`
 * pipeline — approval, guards, and step admission included — that a direct call
 * uses.
 *
 * The endpoint is loopback HTTP rather than a named pipe because the Windows
 * write-restriction sandbox lowers the child's token: a pipe created here would
 * need its DACL opened to the restricting SID, while the sandbox intersects
 * write accesses only and leaves loopback reach intact. Measured on Windows:
 * one launcher dispatch costs ~78 ms, of which 1.5 ms is the endpoint.
 *
 * @module
 */

import { randomBytes } from 'node:crypto'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ToolCallId } from '@deepseek-ai/dsh-llm'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import { resultText } from './tool-loading.ts'

/**
 * The shape `ctx.shellEnv.registerPath` accepts. It is declared structurally so
 * this package does not take a dependency on the shell service it may never find
 * loaded; a deployment without `ctx.shellEnv` simply has no shell access.
 */
export interface ShellPathProvider {
  /** Stable provider name. */
  readonly name: string
  /** What the directories make reachable. */
  readonly description: string
  /**
   * Resolve directories for one shell execution.
   * @param execution - that execution's calling agent, when one exists.
   * @returns directories to place ahead of `PATH`.
   */
  resolve(execution: { readonly agent?: Agent }): readonly string[]
}

/** The registry surface this module mounts into. */
export interface ShellPathRegistry {
  /**
   * Register one path provider.
   * @param provider - the provider to mount.
   * @returns the disposer that unmounts it.
   */
  registerPath(provider: ShellPathProvider): () => void
}

/** What one launcher asks the endpoint to do. */
interface ShellCallRequest {
  /** Raw tool name within the server, not the public `mcp__…` name. */
  readonly tool: string
}

/** The endpoint's reply; the launcher prints `text` and exits non-zero on `isError`. */
interface ShellCallReply {
  readonly text: string
  readonly isError: boolean
}

/** One agent's launcher directory and the secret its launchers carry. */
interface AgentAccess {
  readonly dir: string
  readonly secret: string
}

/** How long a launcher waits for the harness before giving up. */
const LAUNCHER_TIMEOUT_MS = 120_000

/**
 * Serve one deferred server's tools to the shells of agents that may call it.
 *
 * The returned `pathProvider` registers through `ctx.shellEnv.registerPath`;
 * `register()` starts the endpoint and mounts the provider, and `dispose()`
 * removes both, so a deployment that never registers sees no listener.
 */
export class ShellAccess {
  private readonly agents = new Map<Agent, AgentAccess>()
  private readonly secrets = new Map<string, Agent>()
  private server: Server | undefined
  private root: string | undefined
  private endpoint: string | undefined
  private unregister: (() => void) | undefined

  /**
   * Prepare access for one server.
   * @param ctx - the server plugin's context; it owns the listener and provider.
   * @param serverName - the server's tool namespace, used in the provider name and launcher names.
   * @param tools - resolves the current generation's tools by public name.
   * @param timeoutMs - per-dispatch budget handed to the nested call's signal.
   */
  constructor(
    private readonly ctx: Context,
    private readonly serverName: string,
    private readonly tools: () => ReadonlyMap<string, ToolDefinition>,
    private readonly timeoutMs: number,
  ) {}

  /** The provider a `registerPath` call mounts; it resolves nothing until `register()`. */
  get pathProvider(): ShellPathProvider {
    return {
      name: `mcp-client:${this.serverName}:shell`,
      description: `Launchers for MCP server ${this.serverName}'s deferred tools, one directory per calling agent.`,
      resolve: (execution) => {
        const agent = execution.agent
        if (agent === undefined || this.server === undefined) return []
        return [this.accessFor(agent).dir]
      },
    }
  }

  /** The listening endpoint, or undefined before `register()` and after `dispose()`. */
  get url(): string | undefined {
    return this.endpoint
  }

  /**
   * Start the endpoint and mount the path provider.
   * @param shellEnv - the registry to register with.
   * @returns the unmount, which also closes the endpoint and removes every directory.
   */
  async register(shellEnv: ShellPathRegistry): Promise<() => Promise<void>> {
    this.root = mkdtempSync(join(tmpdir(), 'enoa-mcp-shell-'))
    const server = createServer((request, response) => { void this.serve(request, response) })
    this.server = server
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', () => { resolve() })
    })
    const { port } = server.address() as AddressInfo
    this.endpoint = `http://127.0.0.1:${String(port)}/call`
    this.unregister = shellEnv.registerPath(this.pathProvider)
    return async () => {
      this.unregister?.()
      this.unregister = undefined
      await this.dispose()
    }
  }

  /** Remove every directory and close the endpoint. */
  async dispose(): Promise<void> {
    this.invalidate()
    const server = this.server
    this.server = undefined
    this.endpoint = undefined
    if (this.root !== undefined) rmSync(this.root, { recursive: true, force: true })
    this.root = undefined
    if (server !== undefined) await new Promise<void>((resolve) => { server.close(() => { resolve() }) })
  }

  /**
   * Drop the materialized directories so the next shell execution rewrites the
   * current generation's launchers; the endpoint and its registrations stay.
   */
  invalidate(): void {
    for (const { dir } of this.agents.values()) rmSync(dir, { recursive: true, force: true })
    this.agents.clear()
    this.secrets.clear()
  }

  /** This agent's directory, materialised on first use with the current generation's launchers. */
  private accessFor(agent: Agent): AgentAccess {
    const existing = this.agents.get(agent)
    if (existing !== undefined) return existing
    const root = this.root
    if (root === undefined) throw new Error('shell access is not registered')
    const secret = randomBytes(24).toString('hex')
    const dir = join(root, basename(randomBytes(8).toString('hex')))
    mkdirSync(dir, { recursive: true })
    this.secrets.set(secret, agent)
    this.writeLaunchers(dir, secret)
    const access = { dir, secret }
    this.agents.set(agent, access)
    return access
  }

  /** One launcher per offered tool, plus the shared Node entry they call. */
  private writeLaunchers(dir: string, secret: string): void {
    const endpoint = this.endpoint
    if (endpoint === undefined) return
    const entry = join(dir, '_call.cjs')
    writeFileSync(entry, LAUNCHER_SOURCE
      .replaceAll('__ENDPOINT__', endpoint)
      .replaceAll('__SECRET__', secret)
      .replaceAll('__TIMEOUT__', String(LAUNCHER_TIMEOUT_MS)))
    for (const [raw, definition] of this.tools()) {
      const publicName = definition.name
      if (process.platform === 'win32') {
        writeFileSync(join(dir, `${publicName}.cmd`), `@echo off\r\n"${process.execPath}" "%~dp0_call.cjs" ${raw} %*\r\n`)
        continue
      }
      const path = join(dir, publicName)
      writeFileSync(path, `#!/bin/sh\nexec "\${DSH_NODE_EXECUTABLE:-node}" "$(dirname "$0")/_call.cjs" ${raw} "$@"\n`)
      chmodSync(path, 0o755)
    }
  }

  /** Answer one launcher request, or refuse it. */
  private async serve(request: import('node:http').IncomingMessage, response: import('node:http').ServerResponse): Promise<void> {
    const unauthorized = (): void => { response.writeHead(401, { 'content-type': 'application/json' }).end('{"isError":true}') }
    const authorization = request.headers.authorization
    const agent = authorization?.startsWith('Bearer ') === true ? this.secrets.get(authorization.slice('Bearer '.length)) : undefined
    if (agent === undefined) { unauthorized(); return }
    let body = ''
    request.setEncoding('utf8')
    request.on('data', (chunk: string) => { body += chunk })
    await new Promise<void>((resolve) => { request.once('end', resolve) })
    let call: ShellCallRequest
    try {
      call = JSON.parse(body) as ShellCallRequest
    } catch {
      response.writeHead(400, { 'content-type': 'application/json' }).end('{"isError":true,"text":"malformed launcher request"}')
      return
    }
    const found = [...this.tools().entries()]
      .find(([raw, definition]) => raw === call.tool || definition.name === call.tool)
    if (found === undefined) {
      response.writeHead(404, { 'content-type': 'application/json' })
        .end(JSON.stringify({ isError: true, text: `MCP server ${this.serverName} has no tool ${JSON.stringify(call.tool)}` }))
      return
    }
    const [, tool] = found
    const reply = await this.dispatch(tool.name, tool, agent, request)
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(reply))
  }

  /** Run the nested call through the shared pipeline and reduce its result to the launcher's reply. */
  private async dispatch(
    publicName: string,
    tool: ToolDefinition,
    agent: Agent,
    request: import('node:http').IncomingMessage,
  ): Promise<ShellCallReply> {
    const timeout = AbortSignal.timeout(this.timeoutMs)
    const cancellation = new AbortController()
    const cancel = (): void => { cancellation.abort() }
    request.once('close', cancel)
    try {
      const result = await this.ctx.tools.execute({
        calls: [{ type: 'tool-call' as const, id: brandCallId(), name: publicName, arguments: '{}' }],
        signal: AbortSignal.any([timeout, cancellation.signal]),
        agent,
      })
      const outcome = result.results[0]?.result
      if (outcome === undefined) return { text: `${tool.name} returned no result.`, isError: true }
      return { text: resultText(outcome.content, outcome.isError), isError: outcome.isError }
    } finally {
      request.off('close', cancel)
    }
  }
}

/** The launcher the generated wrappers exec: one JSON request, one text reply. */
const LAUNCHER_SOURCE = `#!/usr/bin/env node
const [tool, ...rest] = process.argv.slice(2)
const args = rest.length === 0 || rest[0] === '' ? '{}' : rest.join(' ')
fetch('__ENDPOINT__', {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: 'Bearer __SECRET__' },
  body: JSON.stringify({ tool, args }),
  signal: AbortSignal.timeout(__TIMEOUT__),
}).then(async response => {
  const reply = await response.json()
  const text = typeof reply.text === 'string' ? reply.text : ''
  if (reply.isError === true || !response.ok) process.exitCode = 1
  if (text !== '') process.stdout.write(text + '\\n')
}).catch(error => {
  process.stderr.write('mcp shell launcher: ' + String(error && error.message ? error.message : error) + '\\n')
  process.exitCode = 1
})
`

/** A stable-enough call identity for one launcher dispatch. */
function brandCallId(): ToolCallId {
  return brandString<ToolCallId>(`mcp-shell-${randomBytes(8).toString('hex')}`)
}
