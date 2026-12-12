/** Per-provider staged state over compaction-basic's whole-table modelPolicies field. */

import type { SettingsPathOpView } from '@deepseek-ai/dsh-settings/types'
import type { JsonValue } from '@deepseek-ai/dsh-util-values'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client'

/** One accepted or drafted exact provider/model override. */
export interface CompactionModelPolicy {
  readonly provider: string
  readonly model: string
  readonly thresholdRatio?: number
  readonly headroomTokens?: number
  readonly retainRatio?: number
  readonly retainTokens?: number
  readonly summarizationProvider?: string
  readonly summarizationModel?: string
  readonly maxTokens?: number
  readonly compactionRetries?: number
  readonly maxOverflowRetries?: number
}

/** Editable policy fields; the provider id comes from the enclosing Models row. */
export type CompactionModelPolicyField = keyof Omit<CompactionModelPolicy, 'provider'>

/** Draft row. Numeric values remain text until the Host-bound save validates them. */
export interface CompactionModelPolicyDraft {
  readonly key: number
  readonly provider: string
  readonly model: string
  readonly thresholdRatio: string
  readonly headroomTokens: string
  readonly retainRatio: string
  readonly retainTokens: string
  readonly summarizationProvider: string
  readonly summarizationModel: string
  readonly maxTokens: string
  readonly compactionRetries: string
  readonly maxOverflowRetries: string
  readonly overridden: boolean
  readonly composition: boolean
  readonly fieldOverrides: readonly CompactionModelPolicyField[]
  readonly open: boolean
  readonly error?: 'modelRequired' | 'duplicatePolicy' | 'invalidPolicy' | undefined
}

/** Shared settings form used by the Models extension. */
export interface CompactionModelPoliciesState {
  readonly writable: boolean
  readonly ready: boolean
  readonly dirtyProviders: readonly string[]
  readonly invalidProviders: readonly string[]
  readonly savingProviders: readonly string[]
  readonly failedProviders: readonly string[]
  readonly overriddenProviders: readonly string[]
  readonly rows: readonly CompactionModelPolicyDraft[]
}

/** Narrow callbacks injected into the Models slot. */
export interface CompactionModelPoliciesActions {
  readonly add: (provider: string, model?: string) => void
  readonly edit: (provider: string, key: number, field: CompactionModelPolicyField, text: string) => void
  readonly resetField: (provider: string, key: number, field: CompactionModelPolicyField) => void
  readonly toggle: (provider: string, key: number) => void
  readonly remove: (provider: string, key: number) => void
  readonly save: (provider: string) => void
  readonly discard: (provider: string) => void
  readonly reset: (provider: string) => void
}

/** Injected store and callbacks; no settings service reaches the component. */
export interface CompactionModelPoliciesFace extends CompactionModelPoliciesActions {
  readonly hooks: { readonly policies: SnapshotStore<CompactionModelPoliciesState> }
}

interface PolicySection { modelPolicies?: readonly CompactionModelPolicy[]; thresholdRatio?: number }
/** The policy section of one model's compaction config, edited through the shared settings form. */
export interface CompactionModelPolicyScope extends ConfigForm<PolicySection> {}

const NUMERIC_FIELDS = ['thresholdRatio', 'headroomTokens', 'retainRatio', 'retainTokens', 'maxTokens', 'compactionRetries', 'maxOverflowRetries'] as const
const POLICY_FIELDS = [...NUMERIC_FIELDS, 'summarizationProvider', 'summarizationModel'] as const

function pair(provider: string, model: string): string { return `${provider}\u0000${model}` }
function text(value: unknown): string { return typeof value === 'number' || typeof value === 'string' ? String(value) : '' }
function policies(layer: unknown): CompactionModelPolicy[] {
  if (layer === null || typeof layer !== 'object' || Array.isArray(layer)) return []
  const value = (layer as PolicySection).modelPolicies
  if (!Array.isArray(value)) return []
  return value as CompactionModelPolicy[]
}

/** Merge user rows over composition rows in composition order. */
function mergePolicies(base: readonly CompactionModelPolicy[], user: readonly CompactionModelPolicy[]): CompactionModelPolicy[] {
  const userByTarget = new Map(user.map(row => [pair(row.provider, row.model), row]))
  const seen = new Set<string>()
  const result = base.map((row) => {
    const identity = pair(row.provider, row.model)
    seen.add(identity)
    return { ...row, ...userByTarget.get(identity) }
  })
  for (const row of user) {
    const identity = pair(row.provider, row.model)
    if (seen.has(identity)) continue
    seen.add(identity)
    result.push(row)
  }
  return result
}

/** Keep only user fields whose values differ from the matching composition row. */
function overridesOverBase(
  userRows: readonly CompactionModelPolicy[],
  baseRows: readonly CompactionModelPolicy[],
): CompactionModelPolicy[] {
  return userRows.flatMap((user) => {
    const base = baseRows.find(row => pair(row.provider, row.model) === pair(user.provider, user.model))
    if (base === undefined) {
      return POLICY_FIELDS.some(field => Object.hasOwn(user, field)) ? [user] : []
    }
    const result: CompactionModelPolicy = { ...user }
    for (const field of POLICY_FIELDS) {
      if (Object.hasOwn(user, field) && Object.hasOwn(base, field) && user[field] === base[field]) {
        Reflect.deleteProperty(result, field)
      }
    }
    return POLICY_FIELDS.some(field => Object.hasOwn(result, field)) ? [result] : []
  })
}

/** Replace a provider's rows in place while preserving the order of other providers. */
function replaceProvider(
  table: readonly CompactionModelPolicy[],
  provider: string,
  replacements: readonly CompactionModelPolicy[],
): CompactionModelPolicy[] {
  const result: CompactionModelPolicy[] = []
  let insertion = -1
  for (const row of table) {
    if (row.provider === provider) {
      if (insertion < 0) insertion = result.length
      continue
    }
    result.push(row)
  }
  result.splice(insertion < 0 ? result.length : insertion, 0, ...replacements)
  return result
}
function drafts(
  rows: readonly CompactionModelPolicy[],
  userRows: readonly CompactionModelPolicy[],
  baseRows: readonly CompactionModelPolicy[],
  keyFor: (provider: string, model: string) => number,
): CompactionModelPolicyDraft[] {
  const userByTarget = new Map(userRows.map(row => [pair(row.provider, row.model), row]))
  const baseByTarget = new Map(baseRows.map(row => [pair(row.provider, row.model), row]))
  return rows.map((row) => {
    const identity = pair(row.provider, row.model)
    const fieldOverrides = POLICY_FIELDS.filter((field) => {
      const source = userByTarget.get(identity)
      if (source === undefined || !Object.hasOwn(source, field)) return false
      const inherited = baseByTarget.get(identity)
      return inherited === undefined || !Object.hasOwn(inherited, field) || source[field] !== inherited[field]
    })
    return {
      key: keyFor(row.provider, row.model),
      provider: row.provider,
      model: row.model,
      thresholdRatio: text(row.thresholdRatio),
      headroomTokens: text(row.headroomTokens),
      retainRatio: text(row.retainRatio),
      retainTokens: text(row.retainTokens),
      summarizationProvider: text(row.summarizationProvider),
      summarizationModel: text(row.summarizationModel),
      maxTokens: text(row.maxTokens),
      compactionRetries: text(row.compactionRetries),
      maxOverflowRetries: text(row.maxOverflowRetries),
      fieldOverrides,
      overridden: userByTarget.has(identity) && (!baseByTarget.has(identity) || fieldOverrides.length > 0),
      composition: baseByTarget.has(identity),
      open: false,
    }
  })
}
function numberValue(row: CompactionModelPolicyDraft, field: typeof NUMERIC_FIELDS[number]): number | undefined {
  const raw = row[field].trim()
  if (raw === '') return undefined
  const value = Number(raw)
  if (!Number.isFinite(value)) throw /* plain-error: field-level validation */ new Error('invalidPolicy')
  if (field === 'thresholdRatio' || field === 'retainRatio') {
    if (value <= 0 || value > 1) throw /* plain-error: field-level validation */ new Error('invalidPolicy')
  } else if (!Number.isInteger(value) || value < (field === 'maxTokens' ? 1 : 0)) {
    throw /* plain-error: field-level validation */ new Error('invalidPolicy')
  }
  return value
}
function toPolicy(row: CompactionModelPolicyDraft, defaultThreshold: number): CompactionModelPolicy {
  const model = row.model.trim()
  if (model === '') throw /* plain-error: field-level validation */ new Error('modelRequired')
  const summarizationProvider = row.summarizationProvider.trim()
  const summarizationModel = row.summarizationModel.trim()
  if ((summarizationProvider === '') !== (summarizationModel === '')) {
    throw /* plain-error: field-level validation */ new Error('invalidPolicy')
  }
  const thresholdRatio = numberValue(row, 'thresholdRatio')
  const headroomTokens = numberValue(row, 'headroomTokens')
  const retainRatio = numberValue(row, 'retainRatio')
  const retainTokens = numberValue(row, 'retainTokens')
  if (retainRatio !== undefined && retainTokens !== undefined) throw /* plain-error: field-level validation */ new Error('invalidPolicy')
  if (retainRatio !== undefined && retainRatio >= (thresholdRatio ?? defaultThreshold)) {
    throw /* plain-error: field-level validation */ new Error('invalidPolicy')
  }
  const maxTokens = numberValue(row, 'maxTokens')
  const compactionRetries = numberValue(row, 'compactionRetries')
  const maxOverflowRetries = numberValue(row, 'maxOverflowRetries')
  return {
    provider: row.provider, model,
    ...(thresholdRatio === undefined ? {} : { thresholdRatio }),
    ...(headroomTokens === undefined ? {} : { headroomTokens }),
    ...(retainRatio === undefined ? {} : { retainRatio }),
    ...(retainTokens === undefined ? {} : { retainTokens }),
    ...(summarizationProvider === '' ? {} : { summarizationProvider, summarizationModel }),
    ...(maxTokens === undefined ? {} : { maxTokens }),
    ...(compactionRetries === undefined ? {} : { compactionRetries }),
    ...(maxOverflowRetries === undefined ? {} : { maxOverflowRetries }),
  }
}
function validate(rows: readonly CompactionModelPolicyDraft[], defaultThreshold: number): CompactionModelPolicyDraft[] {
  const seen = new Set<string>()
  return rows.map((row) => {
    try {
      const policy = toPolicy(row, defaultThreshold)
      const identity = pair(policy.provider, policy.model)
      if (seen.has(identity)) return { ...row, error: 'duplicatePolicy' }
      seen.add(identity)
      return { ...row, error: undefined }
    } catch (error) {
      return { ...row, error: error instanceof Error && error.message === 'modelRequired' ? 'modelRequired' : 'invalidPolicy' }
    }
  })
}
function equal(left: readonly CompactionModelPolicy[], right: readonly CompactionModelPolicy[]): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

function overriddenProviders(
  current: readonly CompactionModelPolicy[],
  base: readonly CompactionModelPolicy[],
): string[] {
  const providers = new Set([...current, ...base].map(row => row.provider))
  const merged = mergePolicies(base, current)
  return [...providers].filter(provider => !equal(
    merged.filter(row => row.provider === provider),
    base.filter(row => row.provider === provider),
  ))
}

function jsonTable(rows: readonly CompactionModelPolicy[]): JsonValue[] {
  return rows.map(row => ({
    provider: row.provider,
    model: row.model,
    ...(row.thresholdRatio === undefined ? {} : { thresholdRatio: row.thresholdRatio }),
    ...(row.headroomTokens === undefined ? {} : { headroomTokens: row.headroomTokens }),
    ...(row.retainRatio === undefined ? {} : { retainRatio: row.retainRatio }),
    ...(row.retainTokens === undefined ? {} : { retainTokens: row.retainTokens }),
    ...(row.summarizationProvider === undefined ? {} : { summarizationProvider: row.summarizationProvider }),
    ...(row.summarizationModel === undefined ? {} : { summarizationModel: row.summarizationModel }),
    ...(row.maxTokens === undefined ? {} : { maxTokens: row.maxTokens }),
    ...(row.compactionRetries === undefined ? {} : { compactionRetries: row.compactionRetries }),
    ...(row.maxOverflowRetries === undefined ? {} : { maxOverflowRetries: row.maxOverflowRetries }),
  }))
}

/** Shared owner for compaction-basic's volatile whole-table model policy. */
export class CompactionModelPoliciesController {
  /** Latest accepted policy snapshot; components read and stage edits through it. */
  readonly store: SnapshotStore<CompactionModelPoliciesState>
  private accepted: CompactionModelPolicy[]
  private base: CompactionModelPolicy[]
  private readonly drafts = new Map<string, CompactionModelPolicyDraft[]>()
  private readonly dirty = new Set<string>()
  private readonly saving = new Set<string>()
  private readonly failed = new Set<string>()
  private readonly fences = new Map<string, number | undefined>()
  private userRows: CompactionModelPolicy[] = []
  private readonly rowKeys = new Map<string, number>()
  private nextKey = 1
  private revision: number | undefined
  private defaultThreshold = 0.8
  private disposed = false
  private readonly unsubscribe: () => void

  /** @param scope - shared Host form for the compaction-basic settings namespace. */
  constructor(private readonly scope: CompactionModelPolicyScope) {
    const snapshot = scope.getSnapshot()
    this.base = [...policies(snapshot.base)]
    this.userRows = [...policies(snapshot.user)]
    this.accepted = mergePolicies(this.base, this.userRows)
    if (this.base.length === 0 && this.userRows.length === 0) this.accepted = [...policies(snapshot.value)]
    this.revision = snapshot.revision
    this.defaultThreshold = numberValueFrom(snapshot.value, 0.8)
    this.store = createSnapshotStore(this.project(snapshot))
    this.unsubscribe = scope.subscribe(() => { this.accept() })
  }

  /** Expose the shared policy snapshot and provider-scoped edit callbacks to components.
   * @returns shared policy snapshot and provider-scoped edit callbacks.
   */
  face(): CompactionModelPoliciesFace {
    return {
      hooks: { policies: this.store },
      add: (provider, model) => { this.add(provider, model) },
      edit: (provider, key, field, value) => { this.edit(provider, key, field, value) },
      resetField: (provider, key, field) => { this.resetField(provider, key, field) },
      toggle: (provider, key) => { this.toggle(provider, key) },
      remove: (provider, key) => { this.remove(provider, key) },
      save: (provider) => { void this.save(provider) },
      discard: (provider) => { this.discard(provider) },
      reset: (provider) => { this.reset(provider) },
    }
  }

  /** Stop observing the Host form. */
  dispose(): void { this.disposed = true; this.unsubscribe() }

  private accept(): void {
    /* v8 ignore next -- dispose() unsubscribes synchronously, so a later publish never reaches this listener */
    if (this.disposed) return
    const snapshot = this.scope.getSnapshot()
    this.base = [...policies(snapshot.base)]
    this.userRows = [...policies(snapshot.user)]
    const next = mergePolicies(this.base, this.userRows)
    if (this.base.length === 0 && this.userRows.length === 0) next.push(...policies(snapshot.value))
    for (const provider of this.drafts.keys()) if (!this.dirty.has(provider)) this.drafts.delete(provider)
    this.accepted = next
    this.revision = snapshot.revision
    this.defaultThreshold = numberValueFrom(snapshot.value, 0.8)
    this.publish()
  }

  private project(snapshot = this.scope.getSnapshot()): CompactionModelPoliciesState {
    const shown = new Map<string, CompactionModelPolicyDraft[]>()
    for (const row of this.accepted) {
      if (this.dirty.has(row.provider)) continue
      const list = shown.get(row.provider) ?? []
      list.push(...drafts([row], this.userRows, this.base, (target, model) => this.keyFor(target, model)))
      shown.set(row.provider, list)
    }
    for (const [provider, rows] of this.drafts) shown.set(provider, validate(rows, this.defaultThreshold))
    const rows = [...shown.values()].flat()
    return {
      writable: snapshot.writable,
      ready: snapshot.status === 'ready',
      dirtyProviders: [...this.dirty],
      invalidProviders: [...new Set(rows.filter(row => row.error !== undefined).map(row => row.provider))],
      savingProviders: [...this.saving],
      failedProviders: [...this.failed],
      overriddenProviders: overriddenProviders(this.accepted, this.base),
      rows,
    }
  }

  private begin(provider: string): CompactionModelPolicyDraft[] {
    let rows = this.drafts.get(provider)
    if (rows === undefined) {
      rows = drafts(
        this.accepted.filter(row => row.provider === provider), this.userRows, this.base,
        (target, model) => this.keyFor(target, model),
      )
      this.drafts.set(provider, rows)
    }
    return rows
  }

  private keyFor(provider: string, model: string): number {
    const identity = pair(provider, model)
    const existing = this.rowKeys.get(identity)
    if (existing !== undefined) return existing
    const key = this.nextKey++
    this.rowKeys.set(identity, key)
    return key
  }

  private markDirty(provider: string): void {
    if (!this.dirty.has(provider)) {
      this.fences.set(provider, this.revision)
      this.dirty.add(provider)
    }
    this.failed.delete(provider)
  }

  private add(provider: string, model = ''): void {
    const rows = [...this.begin(provider), {
      key: this.nextKey++, provider, model, thresholdRatio: '', headroomTokens: '', retainRatio: '', retainTokens: '',
      summarizationProvider: '', summarizationModel: '', maxTokens: '', compactionRetries: '', maxOverflowRetries: '',
      overridden: false, fieldOverrides: [], open: true,
      composition: false,
    } satisfies CompactionModelPolicyDraft]
    this.drafts.set(provider, rows)
    this.markDirty(provider)
    this.publish()
  }

  private edit(provider: string, key: number, field: CompactionModelPolicyField, value: string): void {
    this.drafts.set(provider, this.begin(provider).map((row) => {
      if (row.key !== key) return row
      if (!POLICY_FIELDS.includes(field as typeof POLICY_FIELDS[number])) {
        return { ...row, [field]: value }
      }
      const fieldOverrides = value.trim() === ''
        ? row.fieldOverrides.filter(current => current !== field)
        : [...new Set([...row.fieldOverrides, field])]
      return { ...row, [field]: value, fieldOverrides }
    }))
    this.markDirty(provider)
    this.publish()
  }

  private resetField(provider: string, key: number, field: CompactionModelPolicyField): void {
    if (!POLICY_FIELDS.includes(field as typeof POLICY_FIELDS[number])) return
    this.drafts.set(provider, this.begin(provider).map((row) => {
      if (row.key !== key) return row
      const base = this.base.find(candidate => candidate.provider === provider && candidate.model === row.model)
      const resetFields = field === 'summarizationProvider' || field === 'summarizationModel'
        ? ['summarizationProvider', 'summarizationModel'] as const
        : [field]
      return resetFields.reduce((draft, resetField) => ({
        ...draft,
        [resetField]: base === undefined ? '' : text(base[resetField]),
        fieldOverrides: draft.fieldOverrides.filter(current => current !== resetField),
      }), row)
    }))
    this.markDirty(provider)
    this.publish()
  }

  private toggle(provider: string, key: number): void {
    this.drafts.set(provider, this.begin(provider).map(row => row.key === key ? { ...row, open: !row.open } : row))
    this.publish()
  }

  private remove(provider: string, key: number): void {
    const rows = this.begin(provider)
    const target = rows.find(row => row.key === key)
    if (target?.composition === true) {
      const base = this.base.find(row => row.provider === provider && row.model === target.model)
      if (base === undefined) return
      const restoredRows = drafts([base], [base], this.base, () => key)
      const restored = restoredRows[0]
      /* v8 ignore next -- drafts() maps over an always-present [base] row */
      if (restored === undefined) return
      this.drafts.set(provider, rows.map(row => row.key === key ? { ...restored, open: target.open } : row))
    } else this.drafts.set(provider, rows.filter(row => row.key !== key))
    this.markDirty(provider)
    this.publish()
  }

  private discard(provider: string): void {
    this.drafts.delete(provider)
    this.dirty.delete(provider)
    this.failed.delete(provider)
    this.fences.delete(provider)
    this.publish()
  }

  private reset(provider: string): void {
    if (!overriddenProviders(this.userRows, this.base).includes(provider)) return
    const restored = replaceProvider(this.accepted, provider, this.base.filter(row => row.provider === provider))
    this.drafts.set(provider, drafts(
      restored.filter(row => row.provider === provider),
      restored,
      this.base,
      (target, model) => this.keyFor(target, model),
    ))
    this.markDirty(provider)
    this.fences.set(provider, this.revision)
    this.failed.delete(provider)
    this.publish()
  }

  private async save(provider: string): Promise<void> {
    const draft = this.drafts.get(provider)
    const snapshotNow = this.scope.getSnapshot()
    if (draft === undefined || this.saving.has(provider) || snapshotNow.status !== 'ready' || !snapshotNow.writable) return
    const valid = validate(draft, this.defaultThreshold)
    if (valid.some(row => row.error !== undefined)) { this.drafts.set(provider, valid); this.publish(); return }
    let providerRows: CompactionModelPolicy[]
    /* v8 ignore next -- validate() above rejects every draft toPolicy could fail on */
    try { providerRows = valid.map(row => toPolicy(row, this.defaultThreshold)) } catch { return }
    const rawUserRows = replaceProvider(this.userRows, provider, providerRows)
    const userNext = overridesOverBase(rawUserRows, this.base)
    const write: SettingsPathOpView[] = userNext.length === 0
      ? [{ op: 'unset', path: ['modelPolicies'] }]
      : [{ op: 'set', path: ['modelPolicies'], value: jsonTable(userNext) }]
    this.saving.add(provider)
    this.failed.delete(provider)
    this.publish()
    try {
      const accepted = await this.scope.mutate(write, this.fences.get(provider))
      if (!accepted) {
        this.failed.add(provider)
        const latest = this.scope.getSnapshot()
        this.revision = latest.revision
        this.fences.set(provider, latest.revision)
        return
      }
      const snapshot = this.scope.getSnapshot()
      this.base = [...policies(snapshot.base)]
      this.userRows = [...policies(snapshot.user)]
      this.accepted = mergePolicies(this.base, this.userRows)
      if (this.base.length === 0 && this.userRows.length === 0) this.accepted = [...policies(snapshot.value)]
      this.revision = snapshot.revision
      this.defaultThreshold = numberValueFrom(snapshot.value, 0.8)
      this.discard(provider)
    } catch {
      this.failed.add(provider)
    } finally {
      this.saving.delete(provider)
      this.publish()
    }
  }

  private publish(): void { this.store.set(this.project()) }
}

function numberValueFrom(section: unknown, fallback: number): number {
  if (section === null || typeof section !== 'object') return fallback
  const value = (section as PolicySection).thresholdRatio
  return typeof value === 'number' ? value : fallback
}
/** Parse a staged numeric policy draft before presenting it to the Host form. */
