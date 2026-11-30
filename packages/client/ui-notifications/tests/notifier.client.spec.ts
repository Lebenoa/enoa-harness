/** Channel and event policy over Session status transitions. */
import { describe, expect, it, vi } from 'vitest'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { NOTIFICATION_DEFAULTS, type NotificationSettings } from '../src/settings.ts'
import type { SessionStatusFacts } from '../src/client/events.ts'
import { installNotifier } from '../src/client/notifier.ts'

const USER = 'user-session' as SessionId
const SUBAGENT = 'subagent-session' as SessionId

const RUNNING: SessionStatusFacts = { running: true, pendingInteraction: undefined, completionFailed: false }
const FINISHED: SessionStatusFacts = { running: false, pendingInteraction: undefined, completionFailed: false }
const ASKING: SessionStatusFacts = { running: true, pendingInteraction: { kind: 'question' }, completionFailed: false }

function bench(overrides: Partial<NotificationSettings> = {}, visible = false) {
  const settings: NotificationSettings = { ...NOTIFICATION_DEFAULTS, desktop: true, sound: true, ...overrides }
  const table = new Map<SessionId, SessionStatusFacts>()
  const listeners = new Set<() => void>()
  const desktop = vi.fn()
  const sound = vi.fn()
  const stop = installNotifier({
    settings: () => settings,
    // The real service publishes a fresh immutable map per change; copying keeps
    // the notifier's retained baseline independent from the test's mutable table.
    status: () => new Map(table),
    subscribe: (listener) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    visible: () => visible,
    describe: event => ({ title: String(event.sessionId), body: event.kind }),
    desktop,
    sound,
    subagent: sessionId => sessionId === SUBAGENT,
  })
  const publish = (rows: [SessionId, SessionStatusFacts][]): void => {
    table.clear()
    for (const [id, facts] of rows) table.set(id, facts)
    for (const listener of [...listeners]) listener()
  }
  return { settings, desktop, sound, publish, stop, listeners }
}

describe('installNotifier', () => {
  it('announces a finished reply on both enabled channels', () => {
    const b = bench()
    b.publish([[USER, RUNNING]])
    expect(b.desktop).not.toHaveBeenCalled()
    b.publish([[USER, FINISHED]])
    expect(b.desktop).toHaveBeenCalledExactlyOnceWith({ title: USER, body: 'complete' })
    expect(b.sound).toHaveBeenCalledExactlyOnceWith(1)
  })

  it('stays quiet while this window is focused and background-only is on', () => {
    const b = bench({}, true)
    b.publish([[USER, RUNNING]])
    b.publish([[USER, FINISHED]])
    expect(b.desktop).not.toHaveBeenCalled()
    expect(b.sound).not.toHaveBeenCalled()
  })

  it('announces while the window is focused when background-only is off', () => {
    const b = bench({ backgroundOnly: false }, true)
    b.publish([[USER, RUNNING]])
    b.publish([[USER, FINISHED]])
    expect(b.desktop).toHaveBeenCalledOnce()
  })

  it('honours each event switch and each channel switch', () => {
    const completes = bench({ sound: false, onAttention: false })
    completes.publish([[USER, RUNNING]])
    completes.publish([[USER, FINISHED]])
    expect(completes.desktop).toHaveBeenCalledOnce()
    expect(completes.sound).not.toHaveBeenCalled()

    const attentionOnly = bench({ onComplete: false })
    attentionOnly.publish([[USER, RUNNING]])
    attentionOnly.publish([[USER, ASKING]])
    expect(attentionOnly.desktop).toHaveBeenCalledExactlyOnceWith({ title: USER, body: 'attention' })

    const silent = bench({})
    silent.settings.desktop = false
    silent.settings.sound = false
    silent.publish([[USER, RUNNING]])
    silent.publish([[USER, FINISHED]])
    expect(silent.desktop).not.toHaveBeenCalled()
    expect(silent.sound).not.toHaveBeenCalled()
  })

  it('scales the chime with the configured percent', () => {
    const b = bench({ volume: 40 })
    b.publish([[USER, RUNNING]])
    b.publish([[USER, FINISHED]])
    expect(b.sound).toHaveBeenCalledExactlyOnceWith(0.4)
  })

  it('keeps subagent runs silent and stops observing after disposal', () => {
    const b = bench()
    b.publish([[SUBAGENT, RUNNING]])
    b.publish([[SUBAGENT, FINISHED]])
    expect(b.desktop).not.toHaveBeenCalled()
    b.stop()
    expect(b.listeners.size).toBe(0)
    b.publish([[USER, RUNNING], [USER, FINISHED]])
    expect(b.desktop).not.toHaveBeenCalled()
  })
})
