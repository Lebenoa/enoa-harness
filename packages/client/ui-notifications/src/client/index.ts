/**
 * Browser half: the General Settings notification row and the engine that
 * turns Session status transitions into desktop and sound notifications.
 * Preferences live in the Host settings document under this plugin's entry id,
 * so every browser of one Host converges on the same choices.
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type { BoundActions } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
// Type-only: the ctx.slots, ctx.locale, ctx.configForms, ctx.sessions, and
// ctx.uiSession merges. Cross-plugin collaboration goes through services.
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-session-status/client'
import { NOTIFICATION_DEFAULTS, NOTIFICATIONS_SETTINGS_NAMESPACE, type NotificationSettings } from '../settings.ts'
import { NotificationRow, type NotificationRowInjected } from './NotificationRow.tsx'
import type { NotificationKey } from './locales.ts'
import { de, en, es, fr, ja, pt, ru, zh } from './locales.ts'
import { createChime } from './sound.ts'
import { notificationPermission, requestNotificationPermission, showNotification } from './desktop.ts'
import type { NotificationEvent } from './events.ts'
import { installNotifier, type NotificationCopy } from './notifier.ts'
import { createRowActions } from './row-actions.ts'
import { createNotificationRowStore, type NotificationRowState } from './settings-store.ts'

/** Namespace owning this feature's Settings row and notification copy. */
export const SETTINGS_NS = 'settings.notifications'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** The Notifications settings row and system-notification copy. */
    'settings.notifications': NotificationKey
  }
}

/**
 * Required services: Settings transport for the persisted fields, Session
 * catalog and status for the triggers, and slots/locale for the row.
 */
export const inject = [
  'slots', 'locale', 'configForms', 'sessions', 'uiSession', 'uiSession.sessionStatus',
]

/** Whether this window is visible and focused; without a document it is not. */
function pageVisible(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'visible' && document.hasFocus()
}

/**
 * Client plugin body: publish the Settings row and subscribe the notification
 * engine to Session status.
 * @param ctx - client cordis context.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(
    () => ctx.locale.register(SETTINGS_NS, { zh, en, ja, es, fr, de, ru, pt }),
    'ui-notifications: dictionaries',
  )
  const t = ctx.locale.bind(SETTINGS_NS)
  const form = ctx.configForms.get<NotificationSettings>(NOTIFICATIONS_SETTINGS_NAMESPACE)
  const chime = createChime()
  const store = createNotificationRowStore()
  let bound: BoundActions<typeof store> | undefined

  const actions = createRowActions({
    form,
    sync: () => { bound?.sync(state()) },
    chime: () => { chime.play() },
    notify: (copy) => { showNotification(copy) },
    previewCopy: () => ({ title: t('notification.appName'), body: t('notification.complete') }),
    requestPermission: requestNotificationPermission,
  })

  function state(): NotificationRowState {
    return {
      settings: { ...NOTIFICATION_DEFAULTS, ...form.getSnapshot().value },
      permission: notificationPermission(),
      writable: form.getSnapshot().writable,
      saving: actions.saving(),
      failed: actions.failed(),
    }
  }
  ctx.effect(() => form.subscribe(() => { bound?.sync(state()) }), 'ui-notifications: settings form')

  const detail = (event: NotificationEvent): NotificationCopy => {
    const title = ctx.sessions.list.getSnapshot().byId[event.sessionId]?.displayTitle
    let body: string
    if (event.kind === 'attention') body = t('notification.attention')
    else if (event.kind === 'failed') body = t('notification.failed')
    else body = t('notification.complete')
    return { title: title ?? t('notification.appName'), body }
  }

  const status = ctx.uiSession.sessionStatus
  ctx.effect(() => installNotifier({
    settings: () => ({ ...NOTIFICATION_DEFAULTS, ...form.getSnapshot().value }),
    status: () => status.getSnapshot(),
    subscribe: listener => status.subscribe(listener),
    visible: pageVisible,
    describe: detail,
    desktop: (copy) => { showNotification(copy) },
    sound: () => { chime.play() },
    subagent: (sessionId: SessionId) => ctx.sessions.list.getSnapshot().byId[sessionId]?.origin === 'subagent',
  }), 'ui-notifications: status subscription')

  ctx.slots.inject('settings.general.group.notifications.item', () => ctx.slots.register({
    name: 'settings.general.group.notifications.item',
    id: 'browser-notifications',
    order: 10,
    store,
    locale: SETTINGS_NS,
    inject: (baked: BoundActions<typeof store>): NotificationRowInjected => {
      bound = baked
      bound.sync(state())
      return {
        setField: actions.setField,
        preview: actions.preview,
        requestPermission: actions.requestPermission,
      }
    },
  }, NotificationRow))
}
