/**
 * Persistent bot teammates: a registry, one home directory per bot, and the
 * routes the **Bots** panel calls.
 *
 * A bot outlives the chat it was created in. `BOT.md` holds its standing
 * instructions, `MEMORY.md` holds what a person chose to keep, and `bots.json`
 * records the home so a later session finds it. Creation is user-facing only:
 * this package registers no model-facing tools.
 *
 * @module @deepseek-ai/dsh-bots
 */

import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { SessionId } from '@deepseek-ai/dsh-session'
import type { SessionRequestId } from '@deepseek-ai/dsh-api-session-controller/types'
// Type-only: loads the sessionController service declaration.
import type {} from '@deepseek-ai/dsh-api-session-controller'
// Type-only: loads the `agents`, `agentPresets` and `systemPrompt` service declarations.
import type {} from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-agent-preset-registry'
import type {} from '@deepseek-ai/dsh-system-prompt'
import z from '@deepseek-ai/schemastery'
import { z as zod } from 'zod'
import { dshHomePath } from '@deepseek-ai/dsh-home-paths'
import { Buffer } from 'node:buffer'
import type { IncomingMessage, ServerResponse } from 'node:http'
// Type-only: loads the `ctx.webServer` service declaration these routes register on.
import type {} from '@deepseek-ai/dsh-host-webserver'

/** Identity file carrying a bot's standing instructions. */
export const IDENTITY_FILE = 'BOT.md'
/** Memory file a bot appends durable notes to. */
export const MEMORY_FILE = 'MEMORY.md'
/** Registry document stored beside the bot homes. */
export const REGISTRY_FILE = 'bots.json'
/** Longest accepted bot name, in characters. */
const MAX_NAME_LENGTH = 32
/** Base path of the panel API. */
export const BOTS_ROUTE = '/bots/api'

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Bot registry and the files behind each home. */
    bots: BotsService
  }
}

/** Where a bot runs, as the panel offers it. */
export interface BotOption {
  /** Stable id stored on the record. */
  id: string
  /** Shown label. */
  label: string
}

/** One exchange as the chat page renders it. */
export interface ChatMessage {
  /** Who wrote it. */
  role: 'user' | 'bot'
  /** The text body. */
  text: string
}

/** One registered bot. */
export interface BotRecord {
  /** Lower-case slug, also the home directory name. */
  name: string
  /** One line describing what the bot owns. */
  role: string
  /** Absolute home directory. */
  home: string
  /** Creation time, epoch milliseconds. */
  createdAt: number
  /** Last change, epoch milliseconds. */
  updatedAt: number
  /** Where it runs; absent on records written before the panel offered a choice. */
  computer?: BotOption | undefined
  /** Which agent composition it starts from; absent on older records. */
  agent?: BotOption | undefined
  /** Session the bot chats in; created on first open, absent until then. */
  sessionId?: string | undefined
}


/** Deployment choices for this plugin. */
export interface Config {
  /** Directory holding `bots.json` and one directory per bot; defaults to `<home>/bots`. */
  dataDir?: string
  /** Largest accepted `MEMORY.md`; a note that would exceed it is refused. */
  maxMemoryChars?: number
  /** Agent composition a bot session mounts; the profile default when absent. */
  agentPreset?: string
  /** How long one message may take before the panel reports a timeout, ms. */
  chatTimeoutMs?: number
  /** Provider route a bot session runs on; the profile default when absent. */
  provider?: string
  /** Model id a bot session runs on; the profile default when absent. */
  model?: string
}

/** Loader validation for the configurable pieces. */
export const Config: z<Config> = z.object({
  dataDir: z.string().description('registry and bot homes; defaults to <home>/bots'),
  maxMemoryChars: z.number().description('largest accepted MEMORY.md, in characters'),
  agentPreset: z.string().description('agent composition a bot session mounts; the profile default when absent'),
  chatTimeoutMs: z.number().description('how long one chat message may take, ms'),
  provider: z.string().description('provider route for bot sessions'),
  model: z.string().description('model id for bot sessions'),
})

/** Durable-file validation: a corrupt registry must fail loudly, not silently reset. */
const optionSchema = zod.object({ id: zod.string().min(1), label: zod.string().min(1) })
const recordSchema = zod.object({
  name: zod.string().min(1),
  role: zod.string(),
  home: zod.string().min(1),
  createdAt: zod.number(),
  updatedAt: zod.number(),
  computer: optionSchema.optional(),
  agent: optionSchema.optional(),
  sessionId: zod.string().min(1).optional(),
})
const snapshotSchema = zod.object({ version: zod.literal(1), bots: zod.array(recordSchema) })

/** The routes mount only where a Web server can carry them. */
export const inject = ['webServer']

/**
 * Read a memory file without its scaffold heading.
 * @param text - the file's contents.
 * @returns the notes, or an empty string when only the heading is present.
 */
function memoryBody(text: string): string {
  return text.replace(/^#\s*Memory\b/u, '').trim()
}

/**
 * Read what the person typed, without the harness reminders injected into the
 * same turn: a reminder is context for the model, not something they said.
 * @param content - the message content parts.
 * @returns the remaining text, trimmed.
 */
function userText(content: readonly unknown[]): string {
  return contentText(content)
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/gu, '')
    .trim()
}

/**
 * Read the text parts of a message body.
 * @param content - the message content parts.
 * @returns the joined text, trimmed.
 */
function contentText(content: readonly unknown[]): string {
  return content
    .map((part) => {
      if (typeof part !== 'object' || part === null) return ''
      const candidate = part as { type?: unknown; text?: unknown }
      return candidate.type === 'text' && typeof candidate.text === 'string' ? candidate.text : ''
    })
    .join('\n')
    .trim()
}

/** Failure raised at the panel boundary. */
export class BotError extends Error {
  /**
   * @param message - actionable description of the refusal.
   * @param code - stable machine-routable classification.
   */
  constructor(
    message: string,
    readonly code: 'duplicate-name' | 'unknown-bot' | 'registry' | 'chat-unavailable' | 'chat-timeout',
  ) {
    super(message)
    this.name = 'BotError'
  }
}

/**
 * Reduce a bot name to its directory and identifier form.
 * @param name - caller-supplied name.
 * @returns lower-case hyphenated slug.
 */
export function slugOf(name: string): string {
  const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-+|-+$/gu, '')
  if (slug === '') throw new BotError('a bot name needs at least one letter or digit', 'unknown-bot')
  if (slug.length > MAX_NAME_LENGTH) throw new BotError(`a bot name must be at most ${MAX_NAME_LENGTH} characters`, 'unknown-bot')
  return slug
}

/**
 * Read one optional text file.
 * @param path - absolute path.
 * @returns content, or undefined when the file is absent.
 */
async function readOptional(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

/**
 * Replace a file so readers observe either the old or the new content.
 * @param path - destination path.
 * @param text - complete new content.
 * @returns resolves once the rename commits.
 */
async function writeAtomic(path: string, text: string): Promise<void> {
  const temp = `${path}.tmp`
  await writeFile(temp, text, 'utf8')
  await rename(temp, path)
}

/**
 * Owns the registry and the files behind each bot home.
 *
 * Mutations queue behind one another: a read-modify-write that interleaved with
 * another would lose a bot or a memory note.
 */
export class BotsService {

  /** Absolute directory holding the registry and the homes. */
  private readonly root: string
  /** Largest accepted memory file. */
  private readonly maxMemoryChars: number
  /** Preset a bot session mounts; undefined uses the profile default. */
  private readonly agentPreset: string | undefined
  /** Longest one message may take before the route reports a timeout. */
  private readonly chatTimeoutMs: number
  /** Route and model a bot session runs on; undefined leaves it to the profile. */
  private readonly agentOptions: { provider: string; model: string } | undefined
  /** Live sessions this service opened, so an idle agent is not collected. */
  private readonly handles = new Map<string, { agent: { session: { id: string } }; dispose: () => Promise<void> }>()
  /** Tail of the mutation queue. */
  private tail: Promise<unknown> = Promise.resolve()

  /**
   * @param ctx - plugin context.
   * @param config - deployment choices.
   */
  constructor(readonly ctx: Context, config: Config) {
    this.root = config.dataDir ?? join(dshHomePath(), 'bots')
    this.maxMemoryChars = config.maxMemoryChars ?? 4000
    this.agentPreset = config.agentPreset
    this.chatTimeoutMs = config.chatTimeoutMs ?? 120_000
    this.agentOptions = config.provider === undefined || config.model === undefined
      ? undefined
      : { provider: config.provider, model: config.model }
  }

  /**
   * Run one mutation exclusively.
   * @param work - mutation body.
   * @returns the mutation's result.
   */
  private exclusive<T>(work: () => Promise<T>): Promise<T> {
    const run = this.tail.then(work, work)
    this.tail = run.then(() => undefined, () => undefined)
    return run
  }

  /**
   * Load every registered bot.
   * @returns records in creation order.
   */
  async list(): Promise<BotRecord[]> {
    const text = await readOptional(join(this.root, REGISTRY_FILE))
    if (text === undefined) return []
    const parsed = snapshotSchema.safeParse(JSON.parse(text))
    if (!parsed.success) throw new BotError(`${join(this.root, REGISTRY_FILE)} is not a version 1 bot registry`, 'registry')
    return parsed.data.bots
  }

  /**
   * Find one bot by slug.
   * @param key - slug.
   * @returns the record.
   */
  async find(key: string): Promise<BotRecord> {
    const slug = slugOf(key)
    const record = (await this.list()).find(bot => bot.name === slug)
    if (record === undefined) throw new BotError(`no bot named "${slug}" is registered`, 'unknown-bot')
    return record
  }

  /**
   * The choices the panel offers when a bot is created.
   * @returns one computer (this Host) and one agent (the composition runs start from).
   */
  options(): { computers: BotOption[]; agents: BotOption[] } {
    let platform: string
    if (process.platform === 'win32') platform = 'Local Windows'
    else if (process.platform === 'darwin') platform = 'Local macOS'
    else platform = 'Local Linux'
    return { computers: [{ id: 'local', label: platform }], agents: [{ id: 'default', label: 'Chat default' }] }
  }

  /**
   * Register a bot and scaffold its home.
   * @param request - name, role, and the chosen computer and agent.
   * @returns the stored record.
   */
  async create(request: {
    name: string
    role: string
    computer?: BotOption | undefined
    agent?: BotOption | undefined
  }): Promise<BotRecord> {
    const name = slugOf(request.name)
    return this.exclusive(async () => {
      const bots = await this.list()
      if (bots.some(bot => bot.name === name)) throw new BotError(`bot "${name}" already exists`, 'duplicate-name')
      const now = Date.now()
      const home = join(this.root, name)
      await mkdir(home, { recursive: true })
      if (await readOptional(join(home, IDENTITY_FILE)) === undefined) {
        await writeFile(join(home, IDENTITY_FILE), [
          `# ${name}`,
          '',
          request.role === '' ? 'No role recorded yet.' : request.role,
          '',
          '## Working agreements',
          '',
          '- Keep work inside this home or the directory the task names.',
          '',
        ].join('\n'), 'utf8')
      }
      if (await readOptional(join(home, MEMORY_FILE)) === undefined) {
        await writeFile(join(home, MEMORY_FILE), '# Memory\n\n', 'utf8')
      }
      const record: BotRecord = { name, role: request.role, home, createdAt: now, updatedAt: now }
      record.computer = request.computer
      record.agent = request.agent
      await this.save([...bots, record])
      return record
    })
  }

  /**
   * Open the session a bot chats in, creating it on first use.
   *
   * The session mounts the profile's agent preset and carries the bot's
   * `BOT.md` and `MEMORY.md` as prompt sections, so every reply starts from the
   * bot's own instructions. The session id is remembered on the record, so a
   * later open resumes the same conversation, and the handle is held here so
   * the agent is not collected between requests.
   * @param key - bot slug.
   * @returns the session to chat in.
   */
  async openChat(key: string): Promise<{ sessionId: SessionId }> {
    const record = await this.find(key)
    return { sessionId: (await this.ensureChat(record)).sessionId }
  }

  /**
   * Make the bot's session live, creating or resuming it as needed.
   * @param record - the bot to open.
   * @returns the live session id.
   */
  private async ensureChat(record: BotRecord): Promise<{ sessionId: SessionId }> {
    const agents = this.ctx.get('agents')
    const presets = this.ctx.get('agentPresets')
    if (agents === undefined || presets === undefined) {
      throw new BotError('this profile has no agent runtime, so a bot cannot chat here', 'chat-unavailable')
    }
    const existing = record.sessionId === undefined ? undefined : brandString<SessionId>(record.sessionId)
    if (existing !== undefined && agents.get(existing) !== undefined) {
      return { sessionId: existing }
    }
    const setup = async (agentCtx: Context): Promise<void> => {
      await presets.mount(agentCtx, this.agentPreset)
      const files = await this.read(record.name)
      const order = agentCtx.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX')
      agentCtx.systemPrompt.section({
        name: 'bots:identity',
        order,
        interpolate: false,
        text: `# ${record.name}\n\n${files.identity.trim()}`,
      })
      const memory = memoryBody(files.memory)
      if (memory !== '') {
        agentCtx.systemPrompt.section({
          name: 'bots:memory',
          order: order + 1,
          interpolate: false,
          text: memory,
        })
      }
    }
    let handle
    if (existing === undefined) {
      handle = await agents.create({
        sessionId: brandString<SessionId>(`session-${randomUUID()}`),
        meta: {
          cwd: record.home,
          ...(this.agentPreset === undefined ? {} : { agentPreset: this.agentPreset }),
        },
        // A fresh agent with no route cannot start a turn, so the profile must
        // name one; the row's config does that.
        ...(this.agentOptions === undefined ? {} : { agentOptions: this.agentOptions }),
        setup,
      })
    } else {
      handle = await agents.resume({
        resumeSessionId: existing,
        ...(this.agentOptions === undefined ? {} : { agentOptions: this.agentOptions }),
        setup,
      })
    }
    const sessionId = handle.agent.session.id
    // The handle owns the agent: dropping it lets the runtime collect an idle
    // session between two requests, which would strand a queued prompt.
    this.handles.set(String(sessionId), handle)
    await this.exclusive(async () => {
      const bots = await this.list()
      const updated: BotRecord = { ...record, sessionId: String(sessionId), updatedAt: Date.now() }
      await this.save(bots.map(bot => (bot.name === record.name ? updated : bot)))
    })
    return { sessionId }
  }

  /**
   * Dispose every agent this service opened.
   * @returns resolves once all are released.
   */
  async dispose(): Promise<void> {
    const handles = [...this.handles.values()]
    this.handles.clear()
    await Promise.all(handles.map(handle => handle.dispose()))
  }

  /**
   * Read the exchange so far, as the chat page renders it.
   *
   * Only the text the two parties wrote is returned: system, developer and tool
   * traffic stay in the session log.
   * @param key - bot slug.
   * @returns the messages in log order, empty before the first open.
   */
  async messages(key: string): Promise<{ messages: ChatMessage[] }> {
    const record = await this.find(key)
    const agents = this.ctx.get('agents')
    if (agents === undefined || record.sessionId === undefined) return { messages: [] }
    // A session is persisted, not live: reopen it so history survives a restart.
    const reopened = agents.get(brandString<SessionId>(record.sessionId)) === undefined
      ? await this.ensureChat(record).then(() => true, () => false)
      : true
    if (!reopened) return { messages: [] }
    const agent = agents.get(brandString<SessionId>(record.sessionId))
    if (agent === undefined) return { messages: [] }
    const messages: ChatMessage[] = []
    for (const event of agent.session.ownEvents()) {
      if (event.type === 'user/message') {
        const text = userText(event.data.content)
        if (text !== '') messages.push({ role: 'user', text })
      } else if (event.type === 'assistant/message') {
        const text = contentText(event.data.message.content)
        if (text !== '') messages.push({ role: 'bot', text })
      }
    }
    return { messages }
  }

  /**
   * Send one message to a bot and wait for its answer.
   *
   * The prompt goes through the session controller, the same path the chat
   * composer uses, so the turn is an ordinary one. The answer is the last
   * `assistant/message` that lands after the prompt.
   * @param key - bot slug.
   * @param text - message body.
   * @returns the assistant answer.
   */
  async send(key: string, text: string): Promise<{ accepted: true }> {
    const body = text.trim()
    if (body === '') throw new BotError('a message cannot be empty', 'unknown-bot')
    const { sessionId } = await this.openChat(key)
    const controller = this.ctx.get('sessionController')
    const agents = this.ctx.get('agents')
    if (controller === undefined || agents === undefined) {
      throw new BotError('this profile has no agent runtime, so a bot cannot chat here', 'chat-unavailable')
    }
    const agent = agents.get(sessionId)
    if (agent === undefined) throw new BotError(`the session for "${key}" is not live`, 'chat-unavailable')
    await controller.prompt({
      requestId: brandString<SessionRequestId>(randomUUID()),
      sessionId,
      mode: 'queue',
      content: [{ type: 'text', text: body }],
    }, AbortSignal.timeout(this.chatTimeoutMs))
    // The turn outlives this request: the panel reads the answer from the
    // session transcript, because a proxy will not hold the connection open.
    return { accepted: true }
  }

  /**
   * Read one bot's standing instructions and memory.
   * @param key - slug.
   * @returns the record with both files' contents.
   */
  async read(key: string): Promise<{ record: BotRecord; identity: string; memory: string }> {
    const record = await this.find(key)
    return {
      record,
      identity: await readOptional(join(record.home, IDENTITY_FILE)) ?? '',
      memory: await readOptional(join(record.home, MEMORY_FILE)) ?? '',
    }
  }

  /**
   * Append one durable note to a bot's memory.
   * @param key - slug.
   * @param note - note text.
   * @returns the record and the resulting file length.
   */
  async remember(key: string, note: string): Promise<{ record: BotRecord; memoryChars: number }> {
    const text = note.trim()
    if (text === '') throw new BotError('a memory note cannot be empty', 'unknown-bot')
    const target = slugOf(key)
    return this.exclusive(async () => {
      const bots = await this.list()
      const record = bots.find(bot => bot.name === target)
      if (record === undefined) throw new BotError(`no bot named "${target}" is registered`, 'unknown-bot')
      const path = join(record.home, MEMORY_FILE)
      const existing = await readOptional(path) ?? '# Memory\n\n'
      const next = `${existing.trimEnd()}\n- ${new Date().toISOString()} ${text}\n`
      if (next.length > this.maxMemoryChars) {
        throw new BotError(`memory for "${record.name}" would exceed ${this.maxMemoryChars} characters`, 'unknown-bot')
      }
      await writeFile(path, next, 'utf8')
      const updated = { ...record, updatedAt: Date.now() }
      await this.save(bots.map(bot => (bot.name === updated.name ? updated : bot)))
      return { record: updated, memoryChars: next.length }
    })
  }

  /**
   * Persist the complete registry.
   * @param bots - every record to keep.
   * @returns resolves once the registry commits.
   */
  private async save(bots: readonly BotRecord[]): Promise<void> {
    await mkdir(this.root, { recursive: true })
    await writeAtomic(join(this.root, REGISTRY_FILE), `${JSON.stringify({ version: 1, bots }, null, 2)}\n`)
  }
}

/**
 * Answer one request with JSON.
 * @param res - response to complete.
 * @param status - HTTP status code.
 * @param value - JSON-serializable body.
 * @returns nothing.
 */
function sendJson(res: ServerResponse, status: number, value: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(value))
}

/**
 * Read a request field that must be text.
 * @param value - caller-supplied body field.
 * @returns the string, or an empty string for any other JSON type.
 */
function textOf(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

/**
 * Read one JSON object body.
 * @param req - request to drain.
 * @returns the parsed object, or an empty object when the body is absent.
 */
async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  const text = Buffer.concat(chunks).toString('utf8').trim()
  if (text === '') return {}
  const parsed: unknown = JSON.parse(text)
  if (typeof parsed !== 'object' || parsed === null) throw new Error('expected a JSON object body')
  return parsed as Record<string, unknown>
}

/** One bot as the panel receives it. */
interface BotView {
  name: string
  role: string
  updatedAt: number
  /** Session a click should open, once one exists. */
  sessionId: string | null
}

/**
 * Register the four routes the panel calls.
 * @param ctx - plugin context.
 * @param service - the registry they read and write.
 * @returns nothing.
 */
function registerRoutes(ctx: Context, service: BotsService): void {
  const guard = (handler: (req: IncomingMessage, res: ServerResponse) => Promise<void> | void) =>
    async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      try {
        await handler(req, res)
      } catch (error) {
        /* v8 ignore next -- the handlers throw Errors; a non-Error throw has no source here. */
        sendJson(res, 400, { error: error instanceof Error ? error.message : String(error) })
      }
    }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: `${BOTS_ROUTE}/bots`,
    handler: guard(async (_req, res) => {
      const view: BotView[] = (await service.list()).map(bot => ({
        name: bot.name,
        role: bot.role,
        updatedAt: bot.updatedAt,
        sessionId: bot.sessionId ?? null,
      }))
      sendJson(res, 200, { bots: view })
    }),
  }), 'bots: list')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: `${BOTS_ROUTE}/create`,
    handler: guard(async (req, res) => {
      const body = await readJsonBody(req)
      const options = service.options()
      const record = await service.create({
        name: textOf(body.name),
        role: textOf(body.role),
        computer: options.computers.find(computer => computer.id === body.computer),
        agent: options.agents.find(agent => agent.id === body.agent),
      })
      sendJson(res, 200, { bot: { name: record.name, role: record.role, computer: record.computer ?? null, agent: record.agent ?? null } })
    }),
  }), 'bots: create')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: `${BOTS_ROUTE}/options`,
    handler: guard((_req, res) => {
      sendJson(res, 200, service.options())
    }),
  }), 'bots: options')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: `${BOTS_ROUTE}/chat`,
    handler: guard(async (req, res) => {
      const body = await readJsonBody(req)
      const { sessionId } = await service.openChat(textOf(body.bot))
      sendJson(res, 200, { sessionId })
    }),
  }), 'bots: chat')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: `${BOTS_ROUTE}/send`,
    handler: guard(async (req, res) => {
      const body = await readJsonBody(req)
      sendJson(res, 200, await service.send(textOf(body.bot), textOf(body.text)))
    }),
  }), 'bots: send')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: `${BOTS_ROUTE}/messages`,
    handler: guard(async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://localhost')
      sendJson(res, 200, await service.messages(url.searchParams.get('bot') ?? ''))
    }),
  }), 'bots: messages')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: `${BOTS_ROUTE}/bot`,
    handler: guard(async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://localhost')
      const { record, identity, memory } = await service.read(url.searchParams.get('name') ?? '')
      sendJson(res, 200, { name: record.name, role: record.role, identity, memory })
    }),
  }), 'bots: read')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: `${BOTS_ROUTE}/remember`,
    handler: guard(async (req, res) => {
      const body = await readJsonBody(req)
      const result = await service.remember(textOf(body.bot), textOf(body.note))
      sendJson(res, 200, { name: result.record.name, memoryChars: result.memoryChars })
    }),
  }), 'bots: remember')
}

/**
 * Mount the registry service and the panel routes.
 * @param ctx - plugin context.
 * @param config - deployment choices.
 * @returns nothing.
 */
export function apply(ctx: Context, config: Config = {}): void {
  const service = new BotsService(ctx, config)
  // set alone is refused: a service must be declared before it is provided.
  ctx.provide('bots', service)
  registerRoutes(ctx, service)
  // Every agent this service opened is released with the row.
  ctx.effect(() => () => service.dispose())
}
