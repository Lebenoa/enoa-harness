/** Transition derivation from the Session status table. */
import { describe, expect, it } from 'vitest'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { deriveEvents, type SessionStatusFacts } from '../src/client/events.ts'

const RUNNING = 'a' as SessionId
const SUBAGENT = 'b' as SessionId

function facts(next: Partial<SessionStatusFacts> = {}): SessionStatusFacts {
  return { running: false, pendingInteraction: undefined, completionFailed: false, ...next }
}

function table(...rows: [SessionId, SessionStatusFacts][]): ReadonlyMap<SessionId, SessionStatusFacts> {
  return new Map(rows)
}

describe('deriveEvents', () => {
  it('never announces the first observation', () => {
    expect(deriveEvents(undefined, table([RUNNING, facts({ running: true })]))).toEqual([])
  })

  it('reports a finished reply, and a failed one when the Host observed an error', () => {
    const before = table([RUNNING, facts({ running: true })])
    expect(deriveEvents(before, table([RUNNING, facts()])))
      .toEqual([{ kind: 'complete', sessionId: RUNNING }])
    expect(deriveEvents(before, table([RUNNING, facts({ completionFailed: true })])))
      .toEqual([{ kind: 'failed', sessionId: RUNNING }])
  })

  it('reports a new pending interaction, including one that arrives as the turn ends', () => {
    const before = table([RUNNING, facts({ running: true })])
    expect(deriveEvents(before, table([RUNNING, facts({ running: true, pendingInteraction: { kind: 'question' } })])))
      .toEqual([{ kind: 'attention', sessionId: RUNNING }])
    // One event per Session: the question outranks the completion it interrupts.
    expect(deriveEvents(before, table([RUNNING, facts({ pendingInteraction: { kind: 'approval' } })])))
      .toEqual([{ kind: 'attention', sessionId: RUNNING }])
  })

  it('stays quiet for unchanged state, cleared interactions, and rows it has never seen', () => {
    const before = table(
      [RUNNING, facts({ pendingInteraction: { kind: 'approval' } })],
      [SUBAGENT, facts({ running: true })],
    )
    expect(deriveEvents(before, table(
      [RUNNING, facts({ pendingInteraction: { kind: 'approval' } })],
      [SUBAGENT, facts({ running: true })],
      ['c' as SessionId, facts()],
    ))).toEqual([])
  })
})
