/** Row writes, sound auditioning, custom file intake, preview, and the permission request. */
import { describe, expect, it, vi } from 'vitest'
import { createRowActions, type RowActionsDeps } from '../src/client/row-actions.ts'
import type { CustomSoundPick } from '../src/client/custom-sound.ts'

const PICKED: CustomSoundPick = { ok: true, asset: { name: 'ding.mp3', dataUrl: 'data:audio/mpeg;base64,AAAA' } }

function bench(overrides: Partial<RowActionsDeps> = {}) {
  const settle: { resolve: (accepted: boolean) => void; reject: (error: Error) => void }[] = []
  const set = vi.fn((_field: string, _value: unknown) => new Promise<boolean>((resolve, reject) => {
    settle.push({ resolve, reject })
  }))
  const sync = vi.fn()
  const playSound = vi.fn()
  const notify = vi.fn()
  const requestPermission = vi.fn(() => Promise.resolve('granted' as const))
  const soundFiles = {
    choose: vi.fn((): Promise<CustomSoundPick> => Promise.resolve(PICKED)),
    clear: vi.fn(),
  }
  const actions = createRowActions({
    form: { set },
    sync,
    playSound,
    notify,
    previewCopy: () => ({ title: 'Enoa Harness', body: 'Reply ready' }),
    requestPermission,
    soundFiles,
    ...overrides,
  })
  return { actions, set, sync, playSound, notify, requestPermission, soundFiles, settle }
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
    b.actions.setField('desktop', true)
    b.settle[0]?.resolve(false)
    await flush()
    expect(b.actions.failed()).toBe(true)

    b.actions.setField('desktop', false)
    b.settle[1]?.reject(new Error('transport down'))
    await flush()
    expect(b.actions.failed()).toBe(true)

    b.actions.setField('desktop', true)
    expect(b.actions.failed()).toBe(false)
  })

  it('does not audition a plain preference write', async () => {
    const b = bench()
    b.actions.setField('volume', 40)
    b.settle[0]?.resolve(true)
    await flush()
    expect(b.playSound).not.toHaveBeenCalled()
  })

  it('auditions the chosen sound only once the Host accepts it', async () => {
    const b = bench()
    b.actions.setSoundId('bell')
    expect(b.set).toHaveBeenCalledWith('soundId', 'bell')
    expect(b.playSound).not.toHaveBeenCalled()
    b.settle[0]?.resolve(true)
    await flush()
    expect(b.playSound).toHaveBeenCalledOnce()
  })

  it('keeps a picked file, auditions it, and clears the last refusal', async () => {
    const failed = bench({
      soundFiles: {
        choose: vi.fn((): Promise<CustomSoundPick> => Promise.resolve({ ok: false, reason: 'too-large' })),
        clear: vi.fn(),
      },
    })
    failed.actions.chooseSoundFile(new File(['x'], 'big.mp3', { type: 'audio/mpeg' }))
    await flush()
    expect(failed.actions.soundError()).toBe('too-large')
    expect(failed.playSound).not.toHaveBeenCalled()

    const b = bench()
    const file = new File(['x'], 'ding.mp3', { type: 'audio/mpeg' })
    b.actions.chooseSoundFile(file)
    expect(b.actions.soundError()).toBeUndefined()
    await flush()
    expect(b.soundFiles.choose).toHaveBeenCalledWith(file)
    expect(b.actions.soundError()).toBeUndefined()
    expect(b.playSound).toHaveBeenCalledOnce()
    expect(b.sync).toHaveBeenCalledTimes(2)
  })

  it('clears the kept file and the last refusal', async () => {
    const clear = vi.fn()
    const failed = bench({
      soundFiles: {
        choose: vi.fn((): Promise<CustomSoundPick> => Promise.resolve({ ok: false, reason: 'unsupported-type' })),
        clear,
      },
    })
    failed.actions.chooseSoundFile(new File(['x'], 'notes.txt', { type: 'text/plain' }))
    await flush()
    expect(failed.actions.soundError()).toBe('unsupported-type')
    failed.actions.clearSoundFile()
    expect(failed.actions.soundError()).toBeUndefined()
    expect(clear).toHaveBeenCalledOnce()
  })

  it('previews the selected sound and the system notification', () => {
    const b = bench()
    b.actions.preview()
    expect(b.playSound).toHaveBeenCalledOnce()
    expect(b.notify).toHaveBeenCalledWith({ title: 'Enoa Harness', body: 'Reply ready' })
  })

  it('re-publishes the row after the permission request settles', async () => {
    const b = bench()
    b.actions.requestPermission()
    expect(b.requestPermission).toHaveBeenCalledOnce()
    await flush()
    expect(b.sync).toHaveBeenCalledOnce()
  })
})
