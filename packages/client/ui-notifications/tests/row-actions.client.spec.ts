/** Row writes, preview, and the permission request behind the Settings row. */
import { describe, expect, it, vi } from 'vitest'
import type { NotificationSettings } from '../src/settings.ts'
import { createRowActions } from '../src/client/row-actions.ts'

function bench() {
  const settle: { resolve: (accepted: boolean) => void; reject: (error: Error) => void }[] = []
  const set = vi.fn((_field: keyof NotificationSettings, _value: boolean) => new Promise<boolean>((resolve, reject) => {
    settle.push({ resolve, reject })
  }))
  const sync = vi.fn()
  const chime = vi.fn()
  const notify = vi.fn()
  const requestPermission = vi.fn(() => Promise.resolve('granted' as const))
  const actions = createRowActions({
    form: { set },
    sync,
    chime,
    notify,
    previewCopy: () => ({ title: 'Enoa Harness', body: 'Reply ready' }),
    requestPermission,
  })
  return { actions, set, sync, chime, notify, requestPermission, settle }
}

function flush(): Promise<void> {
  return new Promise((resolve) => { setTimeout(resolve, 0) })
}

describe('createRowActions', () => {
  it('marks one write in flight until the Host accepts it', async () => {
    const b = bench()
    b.actions.setField('desktop', true)
    expect(b.set).toHaveBeenCalledWith('desktop', true)
    expect(b.actions.saving()).toBe('desktop')
    expect(b.sync).toHaveBeenCalledOnce()
    b.settle[0]?.resolve(true)
    await flush()
    expect(b.actions.saving()).toBeUndefined()
    expect(b.actions.failed()).toBe(false)
    expect(b.sync).toHaveBeenCalledTimes(2)
  })

  it('keeps a refusal and a transport failure visible until the next attempt', async () => {
    const b = bench()
    b.actions.setField('sound', true)
    b.settle[0]?.resolve(false)
    await flush()
    expect(b.actions.failed()).toBe(true)

    b.actions.setField('sound', false)
    expect(b.actions.failed()).toBe(false)
    b.settle[1]?.reject(new Error('offline'))
    await flush()
    expect(b.actions.failed()).toBe(true)
    expect(b.actions.saving()).toBeUndefined()
  })

  it('previews both channels with the product copy', () => {
    const b = bench()
    b.actions.preview()
    expect(b.chime).toHaveBeenCalledOnce()
    expect(b.notify).toHaveBeenCalledWith({ title: 'Enoa Harness', body: 'Reply ready' })
  })

  it('republishes row state after the permission decision', async () => {
    const b = bench()
    b.actions.requestPermission()
    expect(b.requestPermission).toHaveBeenCalledOnce()
    await flush()
    expect(b.sync).toHaveBeenCalledOnce()
  })
})
