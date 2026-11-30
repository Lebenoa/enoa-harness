/** Session status transitions that deserve one notification. */

import type { SessionId } from '@deepseek-ai/dsh-session/types'

/** Status facts this plugin reads from the Session status table. */
export interface SessionStatusFacts {
  /** Latest known running state; absent until a baseline establishes it. */
  readonly running: boolean | undefined
  /** Highest-precedence domain request awaiting user interaction, when any. */
  readonly pendingInteraction: unknown
  /** Latest unread completion ended with an execution error. */
  readonly completionFailed: boolean
}

/** Kinds of notification this plugin can raise. */
export type NotificationKind = 'complete' | 'failed' | 'attention'

/** One notification-worthy transition for one Session. */
export interface NotificationEvent {
  /** Why the notification fires. */
  readonly kind: NotificationKind
  /** Session the transition belongs to. */
  readonly sessionId: SessionId
}

/**
 * Derive the notification events between two status snapshots. A Session raises
 * at most one event per change: a new pending interaction outranks a finishing
 * turn, because the user must answer before the Session can proceed.
 * @param previous - preceding snapshot; undefined only for the first observation.
 * @param next - snapshot just published.
 * @returns events in Session order; empty for the first observation and for Sessions without a transition.
 */
export function deriveEvents(
  previous: ReadonlyMap<SessionId, SessionStatusFacts> | undefined,
  next: ReadonlyMap<SessionId, SessionStatusFacts>,
): readonly NotificationEvent[] {
  if (previous === undefined) return []
  const events: NotificationEvent[] = []
  for (const [sessionId, current] of next) {
    const before = previous.get(sessionId)
    if (before === undefined) continue
    if (before.pendingInteraction === undefined && current.pendingInteraction !== undefined) {
      events.push({ kind: 'attention', sessionId })
      continue
    }
    if (before.running === true && current.running === false) {
      events.push({ kind: current.completionFailed ? 'failed' : 'complete', sessionId })
    }
  }
  return events
}
