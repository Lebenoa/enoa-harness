/**
 * Plugin wiring: dictionaries, the declared Settings item, notification copy
 * resolved from the Session catalog, the status subscription, and the subagent
 * filter. Row writes and browser actions live in their own spec.
 */
import { Context } from '@deepseek-ai/cordis'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { stubConfigForm } from '@deepseek-ai/dsh-client-test-runtime'
import type { SessionId, SessionOrigin } from '@deepseek-ai/dsh-session/types'
import { NOTIFICATION_DEFAULTS, type NotificationSettings } from '../src/settings.ts'
import type { SessionStatusFacts } from '../src/client/events.ts'
import { apply, inject, SETTINGS_NS } from '../src/client/index.ts'
import { NotificationRow } from '../src/client/NotificationRow.tsx'
import type {} from '../src/client/slots.ts'

vi.mock('../src/client/desktop.ts', () => ({
  notificationPermission: () => 'granted',
  requestNotificationPermission: async () => 'granted',
  showNotification: vi.fn(async () => true),
}))

const { showNotification } = await import('../src/client/desktop.ts')

const SLOT = 'settings.notifications.item'
const SECTION = 'settings.section'
const SESSION = 'session-a' as SessionId

/** Oscillator wave recorded by the stubbed browser audio context. */
interface StubbedTone {
  type: string
  frequency: number
}

/** Decoded buffer recorded by the stubbed browser audio context. */
interface StubbedBuffer {
  buffer: object | null
}

/** What the stubbed browser audio context recorded for one notification. */
interface StubbedAudio {
  readonly tones: StubbedTone[]
  readonly buffers: StubbedBuffer[]
}

/**
 * Install a WebAudio stand-in and collect the tones and file buffers it plays.
 * @returns the recorded tones and buffers.
 */
function stubWebAudio(): StubbedAudio {
  const tones: StubbedTone[] = []
  const buffers: StubbedBuffer[] = []
  const context = {
    currentTime: 0,
    state: 'running',
    destination: {},
    resume: () => Promise.resolve(),
    createOscillator: () => {
      const tone: StubbedTone = { type: '', frequency: 0 }
      tones.push(tone)
      return {
        get type() { return tone.type },
        set type(next: string) { tone.type = next },
        frequency: {
          get value() { return tone.frequency },
          set value(next: number) { tone.frequency = next },
        },
        connect: () => {},
        start: () => {},
        stop: () => {},
      }
    },
    createGain: () => ({
      gain: {
        setValueAtTime: () => {},
        linearRampToValueAtTime: () => {},
        exponentialRampToValueAtTime: () => {},
      },
      connect: () => {},
    }),
    createBufferSource: () => {
      const record: StubbedBuffer = { buffer: null }
      buffers.push(record)
      return {
        get buffer() { return record.buffer },
        set buffer(next: object | null) { record.buffer = next },
        connect: () => {},
        start: () => {},
      }
    },
    decodeAudioData: () => Promise.resolve({ decoded: true }),
  }
  function AudioContextStub(): unknown { return context }
  vi.stubGlobal('AudioContext', AudioContextStub)
  return { tones, buffers }
}

/**
 * Install a browser-style storage that already keeps one asset.
 * @param dataUrl - payload the stored asset carries.
 */
function stubStoredSound(dataUrl: string): void {
  vi.stubGlobal('localStorage', {
    getItem: () => JSON.stringify({ name: 'ding.mp3', dataUrl }),
    setItem: () => {},
    removeItem: () => {},
  })
}

const CUSTOM_DATA_URL = 'data:audio/mpeg;base64,AAAA'

/** Let a decode and its schedule promise chain run. */
function flush(): Promise<void> {
  return new Promise((resolve) => { setTimeout(resolve, 0) })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

interface BenchOptions {
  readonly settings?: Partial<NotificationSettings>
  readonly origin?: SessionOrigin
}

async function bench({ settings = {}, origin }: BenchOptions = {}) {
  const ctx = new Context()
  await ctx.plugin(SlotRegistry).await()
  const locale = new LocaleRuntime(ctx)
  ctx.provide('locale', locale)
  const form = stubConfigForm<NotificationSettings>()
  form.publish({
    status: 'ready',
    value: { ...NOTIFICATION_DEFAULTS, ...settings },
    writable: true,
    revision: 0,
  })
  ctx.provide('configForms', { get: () => form.scope })
  const status = createSnapshotStore<ReadonlyMap<SessionId, SessionStatusFacts>>(new Map())
  const sessions = createSnapshotStore({
    ids: [SESSION] as SessionId[],
    byId: {
      [SESSION]: {
        id: SESSION, displayTitle: 'Alpha', running: true,
        ...origin === undefined ? {} : { origin },
        retainedBy: {}, blank: false, updatedAt: 0,
      },
    },
    phase: 'ready' as const,
    projectionsBySession: {},
  })
  ctx.provide('sessions', { list: sessions })
  ctx.provide('uiSession', { sessionStatus: status })
  ctx.provide('uiSession.sessionStatus', status)
  const fiber = ctx.plugin({ inject, apply })
  await fiber.await()
  const slots = ctx.get('slots') as SlotRegistry
  const declare = slots.register(
    // The section declares its own item seat, so the fixture root only
    // declares the section outlet.
    { name: 'root', children: { [SECTION]: { kind: 'list', scope: 'root' } } } as never,
    () => null,
  )
  const publish = (sessionId: SessionId, facts: SessionStatusFacts): void => {
    status.set(new Map([[sessionId, facts]]))
  }
  return { ctx, fiber, locale, form, publish, slots, declare }
}

describe('ui-notifications apply', () => {
  it('registers the settings navigation section and the row, plus its dictionaries', async () => {
    const b = await bench()
    const sections = b.slots.entries(SECTION)
    expect(sections.map(entry => entry.options.id)).toEqual(['notifications'])
    expect(sections[0]?.options.order).toBe(5)
    expect(sections[0]?.options.label).toBeDefined()
    const entries = b.slots.entries(SLOT)
    expect(entries.map(entry => entry.component)).toEqual([NotificationRow])
    expect(entries[0]?.options.id).toBe('browser-notifications')
    expect(b.locale.bind(SETTINGS_NS)('notifications.preview')).toBe('Preview')
    expect(b.form.listenerCount()).toBe(1)
    b.declare()
    await b.fiber.dispose()
  })

  it('announces a finished reply with the Session title and localized copy', async () => {
    const b = await bench({ settings: { desktop: true, backgroundOnly: false } })
    b.publish(SESSION, { running: true, pendingInteraction: undefined, completionFailed: false })
    b.publish(SESSION, { running: false, pendingInteraction: undefined, completionFailed: false })
    expect(showNotification).toHaveBeenCalledExactlyOnceWith({ title: 'Alpha', body: 'Reply ready' })
    await b.fiber.dispose()
  })

  it('announces a pending interaction and a failed reply', async () => {
    const b = await bench({ settings: { desktop: true, backgroundOnly: false } })
    b.publish(SESSION, { running: true, pendingInteraction: undefined, completionFailed: false })
    b.publish(SESSION, { running: true, pendingInteraction: { kind: 'approval' }, completionFailed: false })
    expect(showNotification).toHaveBeenLastCalledWith({ title: 'Alpha', body: 'Your agent needs your answer' })
    b.publish(SESSION, { running: false, pendingInteraction: undefined, completionFailed: true })
    expect(showNotification).toHaveBeenLastCalledWith({ title: 'Alpha', body: 'The reply ended with an error' })
    await b.fiber.dispose()
  })

  it('falls back to the product name without a titled Session and stays silent for subagents', async () => {
    const b = await bench({ settings: { desktop: true, backgroundOnly: false } })
    const orphan = 'session-orphan' as SessionId
    b.publish(orphan, { running: true, pendingInteraction: undefined, completionFailed: false })
    b.publish(orphan, { running: false, pendingInteraction: undefined, completionFailed: false })
    expect(showNotification).toHaveBeenLastCalledWith({ title: 'Enoa Harness', body: 'Reply ready' })
    vi.mocked(showNotification).mockClear()
    const sub = await bench({ settings: { desktop: true, backgroundOnly: false }, origin: 'subagent' })
    sub.publish(SESSION, { running: true, pendingInteraction: undefined, completionFailed: false })
    sub.publish(SESSION, { running: false, pendingInteraction: undefined, completionFailed: false })
    expect(showNotification).not.toHaveBeenCalled()
    await sub.fiber.dispose()
    await b.fiber.dispose()
  })

  it('plays the selected preset through the browser audio context', async () => {
    const { tones } = stubWebAudio()
    const b = await bench({ settings: { sound: true, soundId: 'bell', backgroundOnly: false } })
    b.publish(SESSION, { running: true, pendingInteraction: undefined, completionFailed: false })
    b.publish(SESSION, { running: false, pendingInteraction: undefined, completionFailed: false })
    expect(tones.map(tone => tone.frequency)).toEqual([1046.5, 1568, 2637])
    expect(tones.every(tone => tone.type === 'sine')).toBe(true)
    await b.fiber.dispose()
  })

  it('plays the file this browser keeps when the custom sound is selected', async () => {
    stubStoredSound(CUSTOM_DATA_URL)
    const { tones, buffers } = stubWebAudio()
    const b = await bench({ settings: { sound: true, soundId: 'custom', backgroundOnly: false } })
    b.publish(SESSION, { running: true, pendingInteraction: undefined, completionFailed: false })
    b.publish(SESSION, { running: false, pendingInteraction: undefined, completionFailed: false })
    await flush()
    expect(buffers).toEqual([{ buffer: { decoded: true } }])
    expect(tones).toHaveLength(0)
    await b.fiber.dispose()
  })

  it('falls back to the chime when this browser keeps no custom sound', async () => {
    const { tones, buffers } = stubWebAudio()
    const b = await bench({ settings: { sound: true, soundId: 'custom', backgroundOnly: false } })
    b.publish(SESSION, { running: true, pendingInteraction: undefined, completionFailed: false })
    b.publish(SESSION, { running: false, pendingInteraction: undefined, completionFailed: false })
    expect(buffers).toHaveLength(0)
    expect(tones.map(tone => tone.frequency)).toEqual([880, 1318.51])
    await b.fiber.dispose()
  })

  it('falls back to the chime when the stored custom sound cannot be decoded', async () => {
    stubStoredSound('data:audio/mpeg')
    const { tones, buffers } = stubWebAudio()
    const b = await bench({ settings: { sound: true, soundId: 'custom', backgroundOnly: false } })
    b.publish(SESSION, { running: true, pendingInteraction: undefined, completionFailed: false })
    b.publish(SESSION, { running: false, pendingInteraction: undefined, completionFailed: false })
    expect(buffers).toHaveLength(0)
    expect(tones.map(tone => tone.frequency)).toEqual([880, 1318.51])
    await b.fiber.dispose()
  })
})
