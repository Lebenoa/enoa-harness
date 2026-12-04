/** Applies the user's notification choices to Session status transitions. */

import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { NotificationSettings } from '../settings.ts'
import { deriveEvents, type NotificationEvent, type SessionStatusFacts } from './events.ts'

/** Localized copy for one notification. */
export interface NotificationCopy {
  /** System-notification title, normally the Session title. */
  readonly title: string
  /** One-line reason. */
  readonly body: string
}

/** Everything the notifier needs from the browser and the plugin body. */
export interface NotifierDeps {
  /** Current preferences, read on every transition. */
  readonly settings: () => NotificationSettings
  /** Current Session status table. */
  readonly status: () => ReadonlyMap<SessionId, SessionStatusFacts>
  /**
   * Observe status table changes.
   * @param listener - called after each published change.
   * @returns unsubscribe.
   */
  readonly subscribe: (listener: () => void) => () => void
  /** Whether this window is visible and focused. */
  readonly visible: () => boolean
  /**
   * Resolve notification copy for one event.
   * @param event - transition being announced.
   * @returns localized title and body.
   */
  readonly describe: (event: NotificationEvent) => NotificationCopy
  /**
   * Show a native browser notification.
   * @param copy - localized content.
   */
  readonly desktop: (copy: NotificationCopy) => void
  /** Play the selected sound at the given loudness multiplier. */
  readonly sound: (volume: number) => void
  /**
   * Whether one Session is a subagent run, whose turns the user did not start.
   * @param sessionId - Session to classify.
   * @returns true when the Session must stay silent.
   */
  readonly subagent: (sessionId: SessionId) => boolean
}

/**
 * Subscribe to Session status and raise the allowed notifications. The first
 * observed snapshot only establishes the baseline, so a page load never
 * announces history.
 * @param deps - browser effects, Session catalog reads, and current preferences.
 * @returns unsubscribe, which also drops the retained baseline.
 */
export function installNotifier(deps: NotifierDeps): () => void {
  let previous: ReadonlyMap<SessionId, SessionStatusFacts> | undefined = deps.status()
  const onChange = (): void => {
    const next = deps.status()
    const events = deriveEvents(previous, next)
    previous = next
    if (events.length === 0) return
    const settings = deps.settings()
    if (settings.backgroundOnly && deps.visible()) return
    for (const event of events) {
      if (deps.subagent(event.sessionId)) continue
      const wanted = event.kind === 'attention' ? settings.onAttention : settings.onComplete
      if (!wanted) continue
      if (settings.desktop) deps.desktop(deps.describe(event))
      if (settings.sound) deps.sound(settings.volume / 100)
    }
  }
  const unsubscribe = deps.subscribe(onChange)
  return () => {
    previous = undefined
    unsubscribe()
  }
}
