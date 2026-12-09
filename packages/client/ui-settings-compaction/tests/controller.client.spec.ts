import { describe, expect, it, vi } from 'vitest'
import type { SettingsPathOpView } from '@deepseek-ai/dsh-api-remotes/client'
import { stubConfigForm, type StubConfigForm } from '@deepseek-ai/dsh-client-test-runtime'
import { CompactionCardController, type CompactionSettings } from '../src/client/compaction-card-controller.ts'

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
