import { describe, expect, it, vi } from 'vitest'
import type { SettingsPathOpView } from '@deepseek-ai/dsh-api-remotes/client'
import { stubConfigForm, type StubConfigForm } from '@deepseek-ai/dsh-client-test-runtime'
import { CompactionCardController, type CompactionSettings } from '../src/client/compaction-card-controller.ts'
import { CompactionModelPoliciesController } from '../src/client/model-policy-controller.ts'

/** Make the stub behave like a Host that accepts every write. */
function acceptWrites<T>(host: StubConfigForm<T>): void {
  const section = (): Record<string, unknown> => ({ ...host.scope.getSnapshot().value as object })
  const layer = (): Record<string, unknown> => ({ ...host.scope.getSnapshot().user as object })
  host.set.mockImplementation((field: string, value: unknown) => {
    host.publish({ value: { ...section(), [field]: value } as T, user: { ...layer(), [field]: value } })
  })
  host.mutate.mockImplementation((ops: readonly SettingsPathOpView[]) => {
    const value = { ...section() }
    const user = { ...layer() }
    for (const op of ops) {
      const field = op.path[0]!
      if (op.op === 'set') {
        value[field] = op.value
        user[field] = op.value
      } else {
        Reflect.deleteProperty(user, field)
        value[field] = (host.scope.getSnapshot().base as Record<string, unknown> | undefined)?.[field]
      }
    }
    host.publish({ value: value as T, user })
    return Promise.resolve(true)
  })
  host.unset.mockImplementation((field: string) => {
    const user = Object.fromEntries(Object.entries(layer()).filter(([key]) => key !== field))
    const base = host.scope.getSnapshot().base as Record<string, unknown> | undefined
    host.publish({ value: { ...section(), [field]: base?.[field] } as T, user })
  })
}

/** The card plugin's context, scripted down to the namespaces a card reaches. */
describe('CompactionCardController', () => {
  it('saves every field it owns in one atomic write', async () => {
    const host = stubConfigForm<CompactionSettings>()
    acceptWrites(host)
    const controller = new CompactionCardController(host.scope)
    host.publish({
      status: 'ready',
      writable: true,
      value: { thresholdRatio: 0.8, headroomTokens: 65536 },
      base: { thresholdRatio: 0.8, headroomTokens: 65536 },
      user: {},
    })
    const face = controller.inject()

    face.edit('headroomTokens', '16384')
    face.edit('compactionRetries', '2')
    face.save()
    await vi.waitFor(() => {
      expect(host.mutate).toHaveBeenCalledWith([
        { op: 'set', path: ['headroomTokens'], value: 16384 },
        { op: 'set', path: ['compactionRetries'], value: 2 },
      ], undefined)
    })

    expect(face.hooks.compactionCard.getSnapshot()).toMatchObject({
      dirty: false,
      headroomTokens: { text: '16384', overridden: true },
      compactionRetries: { text: '2', overridden: true },
    })
  })

  it('stages a reset for an overridden field', async () => {
    const host = stubConfigForm<CompactionSettings>()
    acceptWrites(host)
    const controller = new CompactionCardController(host.scope)
    host.publish({
      status: 'ready',
      writable: true,
      value: { headroomTokens: 16384 },
      base: { headroomTokens: 65536 },
      user: { headroomTokens: 16384 },
    })
    const face = controller.inject()

    face.resetField('headroomTokens')
    face.save()
    await vi.waitFor(() => {
      expect(host.mutate).toHaveBeenCalledWith([{ op: 'unset', path: ['headroomTokens'] }], undefined)
    })
    expect(face.hooks.compactionCard.getSnapshot().headroomTokens).toMatchObject({ text: '65536', overridden: false })
  })

  it('blocks the save while a draft is not a number', () => {
    const host = stubConfigForm<CompactionSettings>()
    acceptWrites(host)
    const controller = new CompactionCardController(host.scope)
    host.publish({ status: 'ready', writable: true, value: { thresholdRatio: 0.8 }, base: {}, user: {} })
    const face = controller.inject()

    face.edit('thresholdRatio', 'not-a-number')
    expect(face.hooks.compactionCard.getSnapshot()).toMatchObject({ dirty: true, invalid: true })
    face.save()
    expect(host.mutate).not.toHaveBeenCalled()
  })

  it('reports a read-only document so the card can disable its controls', () => {
    const host = stubConfigForm<CompactionSettings>()
    const controller = new CompactionCardController(host.scope)

    host.publish({ status: 'ready', writable: false, value: { thresholdRatio: 0.8 } })

    expect(controller.inject().hooks.compactionCard.getSnapshot().writable).toBe(false)
  })
})

describe('CompactionModelPoliciesController', () => {
  interface PolicyTestTable {
    thresholdRatio?: number
    modelPolicies: {
      provider: string
      model: string
      thresholdRatio?: number
      retainRatio?: number
      maxTokens?: number
      headroomTokens?: number
      compactionRetries?: number
      retainTokens?: number
      summarizationProvider?: string
      summarizationModel?: string
      maxOverflowRetries?: number
    }[]
  }

  it('saves one provider’s user policy rows without pinning other composition rows', async () => {
    const host = stubConfigForm<PolicyTestTable>()
    const other = { provider: 'other-route', model: 'other-model', maxTokens: 128 }
    const own = { provider: 'selected-route', model: 'selected-model', headroomTokens: 256 }
    host.publish({
      status: 'ready', writable: true, revision: 8,
      value: { thresholdRatio: 0.8, modelPolicies: [own, other] },
      base: { thresholdRatio: 0.8, modelPolicies: [other] },
      user: { modelPolicies: [own] },
    })
    host.mutate.mockImplementation(async (ops, _revision) => {
      expect(ops).toEqual([{
        op: 'set', path: ['modelPolicies'], value: [
          { provider: 'selected-route', model: 'selected-model', headroomTokens: 256, maxTokens: 96 },
        ],
      }])
      host.publish({
        value: { thresholdRatio: 0.8, modelPolicies: [
          other,
          { provider: 'selected-route', model: 'selected-model', headroomTokens: 256, maxTokens: 96 },
        ] },
        base: { thresholdRatio: 0.8, modelPolicies: [other] },
        user: { modelPolicies: [
          { provider: 'selected-route', model: 'selected-model', headroomTokens: 256, maxTokens: 96 },
        ] },
        revision: 9,
      })
      return true
    })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    const before = face.hooks.policies.getSnapshot()
    const row = before.rows.find(candidate => candidate.provider === 'selected-route')!
    expect(row.maxTokens).toBe('')
    face.edit('selected-route', row.key, 'maxTokens', '96')
    expect(face.hooks.policies.getSnapshot().rows.find(candidate => candidate.key === row.key)?.maxTokens).toBe('96')
    face.save('selected-route')

    await vi.waitFor(() => { expect(host.mutate).toHaveBeenCalledOnce() })
    expect(host.mutate).toHaveBeenCalledWith([{
      op: 'set', path: ['modelPolicies'], value: [
        { provider: 'selected-route', model: 'selected-model', headroomTokens: 256, maxTokens: 96 },
      ],
    }], 8)
    expect(face.hooks.policies.getSnapshot().rows.map(candidate => candidate.provider)).toEqual(['other-route', 'selected-route'])
    controller.dispose()
  })

  it('rejects duplicate models and invalid policy values before a Host write', () => {
    const host = stubConfigForm<{ thresholdRatio: number; modelPolicies: { provider: string; model: string }[] }>()
    host.publish({ status: 'ready', writable: true, revision: 2, value: { thresholdRatio: 0.8, modelPolicies: [] }, base: {}, user: {} })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    face.add('route-a')
    const created = face.hooks.policies.getSnapshot().rows.find(row => row.provider === 'route-a')!
    face.edit('route-a', created.key, 'model', 'same-model')
    face.edit('route-a', created.key, 'thresholdRatio', '0')
    face.add('route-a')
    const second = face.hooks.policies.getSnapshot().rows.filter(row => row.provider === 'route-a')[1]!
    face.edit('route-a', second.key, 'model', 'same-model')
    expect(face.hooks.policies.getSnapshot().invalidProviders).toContain('route-a')
    face.save('route-a')
    expect(host.mutate).not.toHaveBeenCalled()
    controller.dispose()
  })

  it('clears provider rows to composition defaults and preserves user rows from other providers', async () => {
    const host = stubConfigForm<{ modelPolicies: { provider: string; model: string }[] }>()
    const own = { provider: 'route-a', model: 'model-a' }
    const other = { provider: 'route-b', model: 'model-b' }
    host.publish({ status: 'ready', writable: true, revision: 5, value: { modelPolicies: [own, other] }, base: { modelPolicies: [] }, user: { modelPolicies: [own, other] } })
    host.mutate.mockImplementation(async (ops) => {
      expect(ops).toEqual([{ op: 'set', path: ['modelPolicies'], value: [other] }])
      host.publish({ value: { modelPolicies: [other] }, user: { modelPolicies: [other] }, revision: 6 })
      return true
    })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    face.reset('route-a')
    face.save('route-a')
    await vi.waitFor(() => { expect(host.mutate).toHaveBeenCalledOnce() })
    expect(face.hooks.policies.getSnapshot().rows.map(row => row.provider)).toEqual(['route-b'])
    controller.dispose()
  })

  it('edits one provider without dropping a composition-only policy from another', async () => {
    const host = stubConfigForm<PolicyTestTable>()
    const baseA = { provider: 'route-a', model: 'model-a' }
    const baseB = { provider: 'route-b', model: 'model-b', maxTokens: 384 }
    const userA = { provider: 'route-a', model: 'model-a', headroomTokens: 256 }
    host.publish({
      status: 'ready', writable: true, revision: 20,
      value: { modelPolicies: [userA, baseB] },
      base: { modelPolicies: [baseA, baseB] },
      user: { modelPolicies: [userA] },
    })
    host.mutate.mockImplementation(async (ops) => {
      expect(ops).toEqual([{
        op: 'set', path: ['modelPolicies'], value: [
          { provider: 'route-a', model: 'model-a', headroomTokens: 256, compactionRetries: 2 },
          baseB,
        ],
      }])
      host.publish({
        value: { modelPolicies: [
          { provider: 'route-a', model: 'model-a', headroomTokens: 256, compactionRetries: 2 },
          baseB,
        ] },
        base: { modelPolicies: [baseA, baseB] },
        user: { modelPolicies: [
          { provider: 'route-a', model: 'model-a', headroomTokens: 256, compactionRetries: 2 },
          baseB,
        ] },
        revision: 21,
      })
      return true
    })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    expect(face.hooks.policies.getSnapshot().rows.map(row => row.provider)).toEqual(['route-a', 'route-b'])
    const row = face.hooks.policies.getSnapshot().rows.find(candidate => candidate.provider === 'route-a')!
    face.edit('route-a', row.key, 'compactionRetries', '2')
    face.save('route-a')
    await vi.waitFor(() => { expect(host.mutate).toHaveBeenCalledOnce() })
    controller.dispose()
  })

  it('resets a user field to its explicit composition value', async () => {
    const host = stubConfigForm<{ modelPolicies: { provider: string; model: string; thresholdRatio?: number; maxTokens?: number }[] }>()
    const inherited = { provider: 'route-a', model: 'model-a', thresholdRatio: 0.65, maxTokens: 512 }
    const user = { provider: 'route-a', model: 'model-a', thresholdRatio: 0.72, maxTokens: 512 }
    host.publish({
      status: 'ready', writable: true, revision: 12,
      value: { modelPolicies: [user] },
      base: { modelPolicies: [inherited] },
      user: { modelPolicies: [user] },
    })
    host.mutate.mockImplementation(async (ops) => {
      expect(ops).toEqual([{ op: 'set', path: ['modelPolicies'], value: [inherited] }])
      host.publish({
        value: { modelPolicies: [inherited] },
        base: { modelPolicies: [inherited] },
        user: { modelPolicies: [inherited] },
        revision: 13,
      })
      return true
    })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    const row = face.hooks.policies.getSnapshot().rows[0]!
    expect(row.fieldOverrides).toContain('thresholdRatio')
    face.resetField('route-a', row.key, 'thresholdRatio')
    face.save('route-a')
    await vi.waitFor(() => { expect(host.mutate).toHaveBeenCalledOnce() })
    expect(face.hooks.policies.getSnapshot().rows[0]?.fieldOverrides).toEqual([])
    controller.dispose()
  })

  it('removes one provider user policy while leaving other user rows and composition policies unpinned', async () => {
    const host = stubConfigForm<{ modelPolicies: { provider: string; model: string; thresholdRatio?: number }[] }>()
    const inherited = { provider: 'route-a', model: 'model-a', thresholdRatio: 0.65 }
    const user = { provider: 'route-a', model: 'model-a', thresholdRatio: 0.72 }
    const other = { provider: 'route-b', model: 'model-b', thresholdRatio: 0.9 }
    host.publish({
      status: 'ready', writable: true, revision: 12,
      value: { modelPolicies: [user, other] },
      base: { modelPolicies: [inherited] },
      user: { modelPolicies: [user, other] },
    })
    const receivedOps: unknown[] = []
    host.mutate.mockImplementation(async (ops) => {
      receivedOps.push(ops)
      host.publish({
        value: { modelPolicies: [inherited, other] },
        base: { modelPolicies: [inherited] },
        user: { modelPolicies: [other] },
        revision: 13,
      })
      return true
    })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    face.remove('route-a', face.hooks.policies.getSnapshot().rows.find(candidate => candidate.provider === 'route-a')!.key)
    face.save('route-a')
    await vi.waitFor(() => { expect(host.mutate).toHaveBeenCalledOnce() })
    expect(receivedOps[0]).toEqual([{ op: 'set', path: ['modelPolicies'], value: [other] }])
    expect(face.hooks.policies.getSnapshot().overriddenProviders).toEqual(['route-b'])
    expect(face.hooks.policies.getSnapshot().rows.map(candidate => candidate.provider)).toEqual(['route-a', 'route-b'])
    controller.dispose()
  })

  it('removes one user-added provider while retaining another provider user row', async () => {
    const host = stubConfigForm<{ modelPolicies: { provider: string; model: string }[] }>()
    const base = { provider: 'base-route', model: 'base-model' }
    const userOnly = { provider: 'user-route', model: 'user-model' }
    host.publish({
      status: 'ready', writable: true, revision: 5,
      value: { modelPolicies: [base, userOnly] },
      base: { modelPolicies: [base] },
      user: { modelPolicies: [userOnly] },
    })
    host.mutate.mockImplementation(async (ops) => {
      expect(ops).toEqual([{ op: 'unset', path: ['modelPolicies'] }])
      host.publish({ value: { modelPolicies: [base] }, base: { modelPolicies: [base] }, user: {}, revision: 6 })
      return true
    })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    expect(face.hooks.policies.getSnapshot().overriddenProviders).toEqual(['user-route'])
    face.reset('user-route')
    face.save('user-route')
    await vi.waitFor(() => { expect(host.mutate).toHaveBeenCalledOnce() })
    expect(face.hooks.policies.getSnapshot().rows.map(row => row.provider)).toEqual(['base-route'])
    controller.dispose()
  })

  it('clears one explicit field override while retaining the model route and other fields', async () => {
    const host = stubConfigForm<{ modelPolicies: { provider: string; model: string; maxTokens?: number; retainTokens?: number }[] }>()
    const source = { provider: 'route-a', model: 'model-a', maxTokens: 96, retainTokens: 256 }
    host.publish({ status: 'ready', writable: true, revision: 3, value: { modelPolicies: [source] }, base: {}, user: { modelPolicies: [source] } })
    host.mutate.mockImplementation(async (ops) => {
      host.publish({ value: { modelPolicies: (ops[0] as Extract<SettingsPathOpView, { op: 'set' }>).value as never }, revision: 4 })
      return true
    })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    const row = face.hooks.policies.getSnapshot().rows[0]!
    expect(row.fieldOverrides).toEqual(['retainTokens', 'maxTokens'])
    face.resetField('route-a', row.key, 'maxTokens')
    face.save('route-a')
    await vi.waitFor(() => { expect(host.mutate).toHaveBeenCalledOnce() })
    expect(host.mutate.mock.calls[0]?.[0]).toEqual([{
      op: 'set', path: ['modelPolicies'], value: [{ provider: 'route-a', model: 'model-a', retainTokens: 256 }],
    }])
    controller.dispose()
  })

  it('falls back to the resolved value when neither a composition nor a user layer exists', async () => {
    const host = stubConfigForm<PolicyTestTable>()
    const seeded = { provider: 'other-route', model: 'other-model', maxTokens: 64 }
    host.publish({ status: 'ready', writable: true, revision: 1, value: { modelPolicies: [seeded] } })
    host.mutate.mockImplementation(async () => {
      host.publish({ status: 'ready', writable: true, revision: 2, value: { modelPolicies: [seeded, { provider: 'route-a', model: 'model-a', maxTokens: 128 }] } })
      return true
    })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    expect(face.hooks.policies.getSnapshot().rows.map(row => row.provider)).toEqual(['other-route'])
    face.add('route-a')
    const added = face.hooks.policies.getSnapshot().rows.find(row => row.provider === 'route-a')!
    face.edit('route-a', added.key, 'model', 'model-a')
    face.edit('route-a', added.key, 'maxTokens', '128')
    face.save('route-a')
    await vi.waitFor(() => { expect(host.mutate).toHaveBeenCalledOnce() })
    controller.dispose()
  })

  it('does nothing when saving a provider that has no staged draft', async () => {
    const host = stubConfigForm<PolicyTestTable>()
    host.publish({ status: 'ready', writable: true, revision: 1, value: { modelPolicies: [] }, base: {}, user: {} })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    face.save('route-a')
    await vi.waitFor(() => { expect(host.mutate).not.toHaveBeenCalled() })
    controller.dispose()
  })

  it('presents every policy field in the written table', async () => {
    const host = stubConfigForm<PolicyTestTable>()
    host.publish({ status: 'ready', writable: true, revision: 1, value: { modelPolicies: [] }, base: {}, user: {} })
    host.mutate.mockImplementation(async (ops) => {
      expect(ops).toEqual([{
        op: 'set', path: ['modelPolicies'], value: [{
          provider: 'route-a', model: 'model-a',
          thresholdRatio: 0.7, headroomTokens: 128, retainRatio: 0.2,
          summarizationProvider: 'maybe', summarizationModel: 'summarizer-a', maxTokens: 96,
          compactionRetries: 2, maxOverflowRetries: 3,
        }],
      }])
      host.publish({ value: { modelPolicies: [{
        provider: 'route-a', model: 'model-a',
        thresholdRatio: 0.7, headroomTokens: 128, retainRatio: 0.2,
        summarizationProvider: 'maybe', summarizationModel: 'summarizer-a', maxTokens: 96,
        compactionRetries: 2, maxOverflowRetries: 3,
      }] }, revision: 2 })
      return true
    })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    face.add('route-a')
    const row = face.hooks.policies.getSnapshot().rows[0]!
    for (const [field, value] of [
      ['model', 'model-a'],
      ['thresholdRatio', '0.7'],
      ['headroomTokens', '128'],
      ['retainRatio', '0.2'],
      ['summarizationProvider', 'maybe'],
      ['summarizationModel', 'summarizer-a'],
      ['maxTokens', '96'],
      ['compactionRetries', '2'],
      ['maxOverflowRetries', '3'],
    ] as const) {
      face.edit('route-a', row.key, field, value)
    }
    face.save('route-a')
    await vi.waitFor(() => { expect(host.mutate).toHaveBeenCalledOnce() })
    controller.dispose()
  })

  it('editing a model field leaves the override count unchanged', async () => {
    const host = stubConfigForm<PolicyTestTable>()
    host.publish({ status: 'ready', writable: true, revision: 1, value: { modelPolicies: [] }, base: {}, user: {} })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    face.add('route-a')
    const row = face.hooks.policies.getSnapshot().rows[0]!
    face.edit('route-a', row.key, 'model', 'model-a')
    expect(face.hooks.policies.getSnapshot().rows[0]?.fieldOverrides).toEqual([])
    face.resetField('route-a', row.key, 'model')
    expect(face.hooks.policies.getSnapshot().rows[0]?.model).toBe('model-a')
    controller.dispose()
  })

  it('resets the summarization route as a pair', async () => {
    const host = stubConfigForm<PolicyTestTable>()
    const source = {
      provider: 'route-a', model: 'model-a', summarizationProvider: 'maybe', summarizationModel: 'summarizer-a',
    }
    host.publish({
      status: 'ready', writable: true, revision: 1,
      value: { modelPolicies: [source] }, base: {}, user: { modelPolicies: [source] },
    })
    host.mutate.mockImplementation(async () => {
      host.publish({ value: { modelPolicies: [{ provider: 'route-a', model: 'model-a' }] }, revision: 2 })
      return true
    })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    const row = face.hooks.policies.getSnapshot().rows[0]!
    face.resetField('route-a', row.key, 'summarizationProvider')
    expect(face.hooks.policies.getSnapshot().rows[0]?.summarizationModel).toBe('')
    face.save('route-a')
    await vi.waitFor(() => { expect(host.mutate).toHaveBeenCalledOnce() })
    expect(host.mutate.mock.calls[0]?.[0]).toEqual([{ op: 'unset', path: ['modelPolicies'] }])
    controller.dispose()
  })

  it('marks invalid drafts so the save is refused; toggling and discarding leave the Host untouched', async () => {
    const host = stubConfigForm<PolicyTestTable>()
    host.publish({ status: 'ready', writable: true, revision: 1, value: { modelPolicies: [] }, base: {}, user: {} })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    face.add('route-a')
    face.add('route-a')
    const rows = face.hooks.policies.getSnapshot().rows
    const first = rows[0]!
    const second = rows[1]!
    face.toggle('route-a', first.key)
    face.toggle('route-a', second.key)
    face.edit('route-a', first.key, 'model', 'same-model')
    face.edit('route-a', first.key, 'thresholdRatio', 'not-a-number')
    face.edit('route-a', second.key, 'model', 'same-model')
    face.edit('route-a', second.key, 'headroomTokens', '1.5')
    expect(face.hooks.policies.getSnapshot().invalidProviders).toEqual(['route-a'])
    face.save('route-a')
    await vi.waitFor(() => { expect(host.mutate).not.toHaveBeenCalled() })
    face.discard('route-a')
    expect(face.hooks.policies.getSnapshot().dirtyProviders).toEqual([])
    controller.dispose()
  })

  it('rejects a summarization pair with only one side set', async () => {
    const host = stubConfigForm<PolicyTestTable>()
    host.publish({ status: 'ready', writable: true, revision: 1, value: { modelPolicies: [] }, base: {}, user: {} })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    face.add('route-a')
    const row = face.hooks.policies.getSnapshot().rows[0]!
    face.edit('route-a', row.key, 'model', 'model-a')
    face.edit('route-a', row.key, 'summarizationProvider', 'maybe')
    expect(face.hooks.policies.getSnapshot().invalidProviders).toEqual(['route-a'])
    face.save('route-a')
    await vi.waitFor(() => { expect(host.mutate).not.toHaveBeenCalled() })
    controller.dispose()
  })

  it('rejects mutually exclusive retention fields and a retained tail at or above the threshold', async () => {
    const host = stubConfigForm<PolicyTestTable>()
    host.publish({ status: 'ready', writable: true, revision: 1, value: { modelPolicies: [] }, base: {}, user: {} })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    face.add('route-a')
    const row = face.hooks.policies.getSnapshot().rows[0]!
    face.edit('route-a', row.key, 'model', 'model-a')
    face.edit('route-a', row.key, 'retainRatio', '0.9')
    face.edit('route-a', row.key, 'retainTokens', '200')
    expect(face.hooks.policies.getSnapshot().invalidProviders).toEqual(['route-a'])
    face.edit('route-a', row.key, 'retainTokens', '')
    face.edit('route-a', row.key, 'thresholdRatio', '0.8')
    expect(face.hooks.policies.getSnapshot().invalidProviders).toEqual(['route-a'])
    face.save('route-a')
    await vi.waitFor(() => { expect(host.mutate).not.toHaveBeenCalled() })
    controller.dispose()
  })

  it('removes a user-added row and an inherited row restores its composition values', async () => {
    const host = stubConfigForm<PolicyTestTable>()
    const baseA = { provider: 'route-a', model: 'base-a', maxTokens: 512 }
    const baseB = { provider: 'route-a', model: 'base-b', maxTokens: 256 }
    const user = { provider: 'route-a', model: 'user-model' }
    host.publish({
      status: 'ready', writable: true, revision: 1,
      value: { modelPolicies: [baseA, baseB, user] }, base: { modelPolicies: [baseA, baseB] }, user: { modelPolicies: [user] },
    })
    host.mutate.mockImplementation(async (_ops) => {
      host.publish({ value: { modelPolicies: [baseA, baseB] }, base: { modelPolicies: [baseA, baseB] }, user: {}, revision: 2 })
      return true
    })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    const rows = face.hooks.policies.getSnapshot().rows
    const userRow = rows.find(row => row.model === 'user-model')!
    face.remove('route-a', userRow.key)
    const inheritedRow = face.hooks.policies.getSnapshot().rows.find(row => row.model === 'base-b')!
    face.remove('route-a', inheritedRow.key)
    face.save('route-a')
    await vi.waitFor(() => { expect(host.mutate).toHaveBeenCalledOnce() })
    expect(host.mutate.mock.calls[0]?.[0]).toEqual([{ op: 'unset', path: ['modelPolicies'] }])
    controller.dispose()
  })

  it('resets a provider policy to its composition row', async () => {
    const host = stubConfigForm<PolicyTestTable>()
    const inherited = { provider: 'route-a', model: 'model-a', thresholdRatio: 0.65 }
    const user = { provider: 'route-a', model: 'model-a', thresholdRatio: 0.72 }
    host.publish({
      status: 'ready', writable: true, revision: 12,
      value: { modelPolicies: [user] }, base: { modelPolicies: [inherited] }, user: { modelPolicies: [user] },
    })
    host.mutate.mockImplementation(async (ops) => {
      expect(ops).toEqual([{ op: 'unset', path: ['modelPolicies'] }])
      host.publish({ value: { modelPolicies: [inherited] }, base: { modelPolicies: [inherited] }, user: {}, revision: 13 })
      return true
    })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    face.reset('route-a')
    expect(face.hooks.policies.getSnapshot().rows[0]?.thresholdRatio).toBe('0.65')
    face.save('route-a')
    await vi.waitFor(() => { expect(host.mutate).toHaveBeenCalledOnce() })
    expect(face.hooks.policies.getSnapshot().overriddenProviders).toEqual([])
    controller.dispose()
  })

  it('ignores reset on a provider with no user override', async () => {
    const host = stubConfigForm<PolicyTestTable>()
    host.publish({ status: 'ready', writable: true, revision: 1, value: { modelPolicies: [] }, base: {}, user: {} })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    face.reset('route-a')
    expect(face.hooks.policies.getSnapshot().dirtyProviders).toEqual([])
    controller.dispose()
  })

  it('reports Host refusal and refresh failures on the provider', async () => {
    const host = stubConfigForm<PolicyTestTable>()
    host.publish({ status: 'ready', writable: true, revision: 1, value: { modelPolicies: [] }, base: {}, user: {} })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    face.add('route-a')
    const row = face.hooks.policies.getSnapshot().rows[0]!
    face.edit('route-a', row.key, 'model', 'model-a')
    face.edit('route-a', row.key, 'maxTokens', '96')
    host.mutate.mockResolvedValueOnce(false)
    face.save('route-a')
    await vi.waitFor(() => { expect(host.mutate).toHaveBeenCalledOnce() })
    expect(face.hooks.policies.getSnapshot().failedProviders).toEqual(['route-a'])
    host.mutate.mockRejectedValueOnce(new Error('transport'))
    face.save('route-a')
    await vi.waitFor(() => { expect(host.mutate).toHaveBeenCalledTimes(2) })
    expect(face.hooks.policies.getSnapshot().failedProviders).toEqual(['route-a'])
    controller.dispose()
  })

  it('drops presentation drafts the Host no longer sees as dirty, and ignores publishes after disposal', async () => {
    const host = stubConfigForm<PolicyTestTable>()
    const base = { provider: 'route-a', model: 'model-a', maxTokens: 512 }
    host.publish({ status: 'ready', writable: true, revision: 1, value: { modelPolicies: [base] }, base: { modelPolicies: [base] }, user: {} })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    const key = face.hooks.policies.getSnapshot().rows[0]!.key
    face.toggle('route-a', key)
    expect(face.hooks.policies.getSnapshot().rows[0]?.open).toBe(true)
    expect(face.hooks.policies.getSnapshot().dirtyProviders).toEqual([])
    host.publish({ status: 'ready', writable: true, revision: 2, value: { modelPolicies: [base] }, base: { modelPolicies: [base] }, user: {} })
    expect(face.hooks.policies.getSnapshot().rows[0]?.open).toBe(false)
    controller.dispose()
    expect(() => { host.publish({ status: 'ready', writable: true, revision: 3 }) }).not.toThrow()
    expect(face.hooks.policies.getSnapshot().ready).toBe(true)
  })

  it('marks a duplicate exact model pair invalid even when both rows are otherwise well formed', () => {
    const host = stubConfigForm<PolicyTestTable>()
    host.publish({ status: 'ready', writable: true, revision: 1, value: { modelPolicies: [] }, base: {}, user: {} })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    face.add('route-a')
    face.add('route-a')
    const rows = face.hooks.policies.getSnapshot().rows
    const first = rows[0]!
    const second = rows[1]!
    face.edit('route-a', first.key, 'model', 'duplicate-model')
    face.edit('route-a', first.key, 'maxTokens', '128')
    face.edit('route-a', second.key, 'model', 'duplicate-model')
    face.edit('route-a', second.key, 'maxTokens', '256')
    expect(face.hooks.policies.getSnapshot().invalidProviders).toEqual(['route-a'])
    face.save('route-a')
    expect(host.mutate).not.toHaveBeenCalled()
    controller.dispose()
  })

  it('replaces every existing user row of one provider on save', async () => {
    const host = stubConfigForm<PolicyTestTable>()
    const first = { provider: 'route-a', model: 'model-a', maxTokens: 128 }
    const second = { provider: 'route-a', model: 'model-b', maxTokens: 256 }
    host.publish({
      status: 'ready', writable: true, revision: 1,
      value: { modelPolicies: [first, second] }, base: {}, user: { modelPolicies: [first, second] },
    })
    host.mutate.mockImplementation(async (_ops) => {
      host.publish({ value: { modelPolicies: [{
        provider: 'route-a', model: 'model-b', maxTokens: 384,
      }] }, base: {}, user: { modelPolicies: [{
        provider: 'route-a', model: 'model-b', maxTokens: 384,
      }] }, revision: 2 })
      return true
    })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    const rows = face.hooks.policies.getSnapshot().rows
    const firstRow = rows.find(row => row.model === 'model-a')!
    face.remove('route-a', firstRow.key)
    face.edit('route-a', face.hooks.policies.getSnapshot().rows.find(row => row.model === 'model-b')!.key, 'maxTokens', '384')
    face.save('route-a')
    await vi.waitFor(() => { expect(host.mutate).toHaveBeenCalledOnce() })
    controller.dispose()
  })

  it('resetting one row leaves sibling drafts untouched', () => {
    const host = stubConfigForm<PolicyTestTable>()
    const source = { provider: 'route-a', model: 'model-a', maxTokens: 128 }
    const sibling = { provider: 'route-a', model: 'model-b', maxTokens: 256 }
    host.publish({
      status: 'ready', writable: true, revision: 1,
      value: { modelPolicies: [source, sibling] }, base: {}, user: { modelPolicies: [source, sibling] },
    })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    const rows = face.hooks.policies.getSnapshot().rows
    const siblingRow = rows.find(row => row.model === 'model-b')!
    face.resetField('route-a', rows.find(row => row.model === 'model-a')!.key, 'maxTokens')
    const after = face.hooks.policies.getSnapshot().rows
    expect(after.find(row => row.key === siblingRow.key)?.maxTokens).toBe('256')
    controller.dispose()
  })

  it('removing a row whose composition entry disappeared mid-draft is a no-op', () => {
    const host = stubConfigForm<PolicyTestTable>()
    const base = { provider: 'route-a', model: 'model-a', maxTokens: 128 }
    host.publish({
      status: 'ready', writable: true, revision: 1,
      value: { modelPolicies: [base] }, base: { modelPolicies: [base] }, user: {},
    })
    const controller = new CompactionModelPoliciesController(host.scope)
    const face = controller.face()
    const key = face.hooks.policies.getSnapshot().rows[0]!.key
    face.edit('route-a', key, 'maxTokens', '256')
    host.publish({ status: 'ready', writable: true, revision: 2, value: { modelPolicies: [] }, base: {}, user: {} })
    expect(() => { face.remove('route-a', key) }).not.toThrow()
    controller.dispose()
  })
})
