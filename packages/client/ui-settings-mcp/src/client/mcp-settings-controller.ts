/**
 * The MCP settings page: live server status from the manager's `watch` stream,
 * restart and probe actions, and the profile's managed `servers` entries edited
 * through the shared Settings form. Editing writes the `mcp-manager` entry's
 * volatile dictionary; the manager reconciles its fleet without a restart.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { RemoteStream } from '@deepseek-ai/dsh-api-gateway/client'
import type { ClientRemote } from '@deepseek-ai/dsh-api-remotes/client'
import type { McpManagedServerView } from '@deepseek-ai/dsh-mcp-manager/types'
import type { JsonValue } from '@deepseek-ai/dsh-util-values'
import { createSnapshotStore, type SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { ConfigForm, ConfigForms } from '@deepseek-ai/dsh-client-ui-settings/client'

/** Profile entry that owns the managed server dictionary. */
export const MCP_MANAGER_NAMESPACE = 'mcp-manager'

/** One `servers` entry as the Settings form resolves it. */
type ServerConfig = Record<string, JsonValue>

/** The manager namespace's volatile section. */
interface ManagerSection {
  servers?: Record<string, ServerConfig>
}

/** One server as the page lists it: live status plus its configuration entry. */
export interface McpServerRow {
  view: McpManagedServerView
  config: ServerConfig | undefined
  enabled: boolean
  /** Whether the profile's user layer stores this entry, so removing it restores no inherited server. */
  removable: boolean
}

/** A server draft the editor saves. */
export interface McpServerDraft {
  /** Name of the server being edited; absent when adding one. */
  original?: string
  name: string
  transport: 'stdio' | 'streamable-http'
  /** Command for `stdio`, endpoint URL for `streamable-http`. */
  target: string
  /** One process argument per entry for `stdio`. */
  args: string[]
  enabled: boolean
}

/** One operation outcome, localized by the component. */
export interface McpNotice {
  kind: 'ok' | 'error'
  key: 'restarted' | 'tested' | 'testFailed' | 'saveRefused' | 'requestFailed' | 'nameTaken' | 'invalidName'
  /** Host diagnostic or tool count, appended as data. */
  detail?: string
}

/** What the page renders. */
export interface McpSettingsState {
  linked: boolean
  servers: readonly McpServerRow[]
  busy: readonly string[]
  notices: ReadonlyMap<string, McpNotice>
  /** Outcome of the entry editor, which has no row of its own while adding. */
  editorNotice: McpNotice | undefined
  available: boolean
  writable: boolean
}

/** Registration-side data and actions for the page. */
export interface McpSettingsFace {
  hooks: { mcp: SnapshotStore<McpSettingsState> }
  restart: (name: string) => void
  probe: (name: string) => void
  toggle: (name: string, enabled: boolean) => void
  remove: (name: string) => void
  save: (draft: McpServerDraft) => void
  dismissNotice: (name: string) => void
  dismissEditorNotice: () => void
}

/** A server name the manager accepts as a key and tool namespace. */
const SERVER_NAME = /^[A-Za-z0-9._-]+$/u

/** Owns the watch subscription and the settings form for the page's lifetime. */
export class McpSettingsController {
  /** Page state; credentials never ride this store. */
  readonly state = createSnapshotStore<McpSettingsState>({
    linked: true, servers: [], busy: [], notices: new Map(), editorNotice: undefined, available: false, writable: false,
  })

  private readonly form: ConfigForm<ManagerSection>
  private readonly stream: RemoteStream<McpManagedServerView[]>
  private readonly observing: Promise<void>
  private readonly probes = new Map<string, AbortController>()
  private readonly notices = new Map<string, McpNotice>()
  private readonly busy = new Set<string>()
  private views: readonly McpManagedServerView[] = []
  private editorNotice: McpNotice | undefined
  private disposed = false
  private unsubscribe: () => void

  /**
   * @param ctx - the browser context carrying the Remote stream helper.
   * @param configForms - shared configuration forms resolved from the Host.
   * @param remote - generated MCP manager methods.
   */
  constructor(
    private readonly ctx: Context,
    configForms: ConfigForms,
    private readonly remote: Pick<ClientRemote['mcpManager'], 'watch' | 'restart' | 'probe'>,
  ) {
    this.form = configForms.get<ManagerSection>(MCP_MANAGER_NAMESPACE)
    this.unsubscribe = this.form.subscribe(() => { this.publish() })
    this.stream = ctx.remote.$stream<McpManagedServerView[]>({
      name: 'MCP servers',
      open: signal => remote.watch(signal),
      ended: () => new Error('MCP server stream ended'),
      carrierFailed: () => { this.publish({ linked: false }) },
    })
    this.observing = this.observe()
    this.publish()
  }

  /** Stop the watch stream and cancel in-flight probes. */
  async dispose(): Promise<void> {
    this.disposed = true
    this.unsubscribe()
    for (const controller of this.probes.values()) controller.abort()
    this.probes.clear()
    await this.stream.dispose()
    await this.observing
  }

  /**
   * Bind stable actions and the private snapshot source to the slot renderer.
   * @returns The page's injection values.
   */
  inject(): McpSettingsFace {
    return {
      hooks: { mcp: this.state },
      restart: (name) => { void this.restart(name) },
      probe: (name) => { void this.probe(name) },
      toggle: (name, enabled) => { void this.toggle(name, enabled) },
      remove: (name) => { void this.remove(name) },
      save: (draft) => { void this.save(draft) },
      dismissNotice: (name) => {
        this.notices.delete(name)
        this.publish()
      },
      dismissEditorNotice: () => {
        this.editorNotice = undefined
        this.publish()
      },
    }
  }

  private async observe(): Promise<void> {
    try {
      for await (const item of this.stream) {
        if (this.disposed) return
        this.views = item.value
        this.publish({ linked: true })
        item.accept()
      }
    } catch (error) {
      if (this.disposed) return
      this.publish({ linked: false })
      this.ctx.logger.warn('MCP server stream failed; reload the page to reconnect: %s', error)
    }
  }

  private async restart(name: string): Promise<void> {
    await this.run(name, async () => {
      const reply = await this.remote.restart(name)
      if (!reply.ok) throw new Error(reply.error.message)
      this.note(name, { kind: 'ok', key: 'restarted' })
    })
  }

  private async probe(name: string): Promise<void> {
    const controller = new AbortController()
    this.probes.set(name, controller)
    await this.run(name, async () => {
      const reply = await this.remote.probe(name, controller.signal)
      if (!reply.ok) throw new Error(reply.error.message)
      const result = reply.value
      this.note(name, result.ok
        ? { kind: 'ok', key: 'tested', detail: String(result.toolNames.length) }
        : { kind: 'error', key: 'testFailed', detail: result.message })
    }, () => { this.probes.delete(name) })
  }

  private async toggle(name: string, enabled: boolean): Promise<void> {
    const server = this.configOf(name)
    if (server === undefined) return
    await this.write(name, { ...server, enabled })
  }

  private async remove(name: string): Promise<void> {
    await this.run(name, async () => {
      const ops = [{ op: 'unset' as const, path: ['servers', name] }]
      if (!await this.form.mutate(ops, this.form.getSnapshot().revision)) this.note(name, { kind: 'error', key: 'saveRefused' })
    })
  }

  private async save(draft: McpServerDraft): Promise<void> {
    const name = draft.name.trim()
    if (!SERVER_NAME.test(name)) {
      this.editorNotice = { kind: 'error', key: 'invalidName' }
      this.publish()
      return
    }
    const existing = this.configOf(name)
    if (draft.original === undefined && existing !== undefined) {
      this.editorNotice = { kind: 'error', key: 'nameTaken' }
      this.publish()
      return
    }
    const enabled = draft.enabled
    const existingFields = { ...existing }
    if (draft.transport === 'streamable-http') delete existingFields.args
    const accepted = await this.write(name, draft.transport === 'stdio'
      ? { ...existingFields, transport: 'stdio', command: draft.target, url: '', headers: {}, args: draft.args, enabled }
      : { ...existingFields, transport: 'streamable-http', url: draft.target, command: '', env: {}, cwd: '', enabled })
    this.editorNotice = accepted ? undefined : { kind: 'error', key: 'saveRefused' }
    this.publish()
  }

  /** Apply one entry write; returns whether the Host accepted it. */
  private async write(name: string, entry: ServerConfig): Promise<boolean> {
    return await this.run(name, async () => {
      const ops = [{ op: 'set' as const, path: ['servers', name], value: entry }]
      if (!await this.form.mutate(ops, this.form.getSnapshot().revision)) return false
      this.notices.delete(name)
      this.publish()
      return true
    }) ?? false
  }

  /** Run one named operation, reporting a transport failure as a notice. */
  private async run<T>(name: string, operation: () => Promise<T>, settle?: () => void): Promise<T | undefined> {
    if (this.disposed || this.busy.has(name)) return undefined
    this.busy.add(name)
    this.publish()
    try {
      return await operation()
    } catch (error) {
      this.note(name, { kind: 'error', key: 'requestFailed', detail: messageOf(error) })
      return undefined
    } finally {
      settle?.()
      this.busy.delete(name)
      this.publish()
    }
  }

  private note(name: string, notice: McpNotice): void {
    this.notices.set(name, notice)
    this.publish()
  }

  private configOf(name: string): ServerConfig | undefined {
    return this.form.getSnapshot().value?.servers?.[name]
  }

  private userStores(name: string): boolean {
    const user = this.form.getSnapshot().user as ManagerSection | undefined
    return user?.servers !== undefined && Object.hasOwn(user.servers, name)
  }

  private publish(patch: { linked?: boolean } = {}): void {
    const snapshot = this.form.getSnapshot()
    const servers = snapshot.value?.servers ?? {}
    this.state.update((state) => {
      if (patch.linked !== undefined) state.linked = patch.linked
      state.available = snapshot.status === 'ready'
      state.writable = snapshot.writable
      state.busy = [...this.busy]
      state.notices = new Map(this.notices)
      state.editorNotice = this.editorNotice
      state.servers = this.views.map((view): McpServerRow => {
        const config = servers[view.name]
        return {
          view,
          config,
          enabled: config === undefined ? view.status.state !== 'disabled' : config.enabled !== false,
          removable: this.userStores(view.name),
        }
      })
    })
  }
}

/** Read a caught value's message without asserting a thrown type. */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
