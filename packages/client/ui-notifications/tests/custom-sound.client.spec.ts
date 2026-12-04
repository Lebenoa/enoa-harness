// @vitest-environment jsdom
/** Custom notification sound: stored payloads, file intake, and removal. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CUSTOM_SOUND_MAX_BYTES, createCustomSoundStore, type CustomSoundStorage,
} from '../src/client/custom-sound.ts'

/** Storage key the store persists under; read back through the fake below. */
const KEY = 'dsh.notifications.custom-sound.v1'

function storageOf(initial: Record<string, string> = {}) {
  const entries = new Map(Object.entries(initial))
  const get = vi.fn((key: string) => entries.get(key) ?? null)
  const set = vi.fn((key: string, value: string) => { entries.set(key, value) })
  const remove = vi.fn((key: string) => { entries.delete(key) })
  const storage: CustomSoundStorage = { getItem: get, setItem: set, removeItem: remove }
  return { storage, entries, get, set, remove }
}

function audioFile(name = 'ding.mp3', bytes: number[] = [1, 2, 3]): File {
  return new File([new Uint8Array(bytes)], name, { type: 'audio/mpeg' })
}

const ASSET = { name: 'ding.mp3', dataUrl: 'data:audio/mpeg;base64,AAAA' }

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('createCustomSoundStore read', () => {
  it('reads nothing when the browser keeps nothing, and answers once', () => {
    const fake = storageOf()
    const store = createCustomSoundStore(fake.storage)
    expect(store.read()).toBeUndefined()
    expect(store.read()).toBeUndefined()
    expect(fake.get).toHaveBeenCalledOnce()
    expect(fake.remove).not.toHaveBeenCalled()
  })

  it('reads the kept asset', () => {
    expect(createCustomSoundStore(storageOf({ [KEY]: JSON.stringify(ASSET) }).storage).read()).toEqual(ASSET)
  })

  it('drops any stored value it cannot use', () => {
    const unusable = [
      'not json',
      'null',
      '42',
      '[]',
      JSON.stringify({ name: 'ding.mp3' }),
      JSON.stringify({ name: 42, dataUrl: ASSET.dataUrl }),
      JSON.stringify({ name: 'ding.mp3', dataUrl: 'data:text/plain;base64,AAAA' }),
      JSON.stringify({ name: 'ding.mp3', dataUrl: `data:audio/mpeg;base64,${'A'.repeat(800 * 1024)}` }),
    ]
    for (const raw of unusable) {
      const fake = storageOf({ [KEY]: raw })
      expect(createCustomSoundStore(fake.storage).read()).toBeUndefined()
      expect(fake.remove).toHaveBeenCalledWith(KEY)
    }
  })
})

describe('createCustomSoundStore choose', () => {
  it('refuses a file that is not audio and one above the limit, without reading either', async () => {
    const fake = storageOf()
    const store = createCustomSoundStore(fake.storage)
    await expect(store.choose(new File(['x'], 'notes.txt', { type: 'text/plain' })))
      .resolves.toEqual({ ok: false, reason: 'unsupported-type' })
    await expect(store.choose(new File([new Uint8Array(CUSTOM_SOUND_MAX_BYTES + 1)], 'big.mp3', { type: 'audio/mpeg' })))
      .resolves.toEqual({ ok: false, reason: 'too-large' })
    expect(fake.set).not.toHaveBeenCalled()
    expect(store.read()).toBeUndefined()
  })

  it('keeps a chosen file and returns it on later reads', async () => {
    const fake = storageOf()
    const store = createCustomSoundStore(fake.storage)
    const pick = await store.choose(audioFile())
    if (!pick.ok) throw new Error('expected a kept asset')
    expect(pick.asset.name).toBe('ding.mp3')
    expect(pick.asset.dataUrl.startsWith('data:audio/mpeg')).toBe(true)
    expect(JSON.parse(fake.entries.get(KEY) ?? '')).toEqual(pick.asset)
    expect(store.read()).toEqual(pick.asset)
  })

  it('reports a file the browser cannot read', async () => {
    class FailingReader {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      result: string | null = null
      readAsDataURL(): void { this.onerror?.() }
    }
    vi.stubGlobal('FileReader', FailingReader)
    const fake = storageOf()
    const store = createCustomSoundStore(fake.storage)
    await expect(store.choose(audioFile())).resolves.toEqual({ ok: false, reason: 'unreadable' })
    expect(fake.set).not.toHaveBeenCalled()
    expect(store.read()).toBeUndefined()
  })

  it('reports a browser that refuses to keep the sound', async () => {
    const fake = storageOf()
    fake.set.mockImplementation(() => { throw new Error('quota exceeded') })
    const store = createCustomSoundStore(fake.storage)
    await expect(store.choose(audioFile())).resolves.toEqual({ ok: false, reason: 'unsaved' })
    expect(store.read()).toBeUndefined()
  })

  it('keeps the sound for this page when the browser has no storage', async () => {
    vi.stubGlobal('localStorage', undefined)
    const store = createCustomSoundStore()
    expect(store.read()).toBeUndefined()
    const pick = await store.choose(audioFile())
    if (!pick.ok) throw new Error('expected a kept asset')
    expect(store.read()).toEqual(pick.asset)
    store.clear()
    expect(store.read()).toBeUndefined()
  })
})

describe('createCustomSoundStore clear', () => {
  it('drops the kept sound and its stored copy', async () => {
    const fake = storageOf()
    const store = createCustomSoundStore(fake.storage)
    await store.choose(audioFile())
    store.clear()
    expect(fake.remove).toHaveBeenCalledWith(KEY)
    expect(store.read()).toBeUndefined()
  })
})
