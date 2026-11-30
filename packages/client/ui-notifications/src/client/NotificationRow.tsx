/** General Settings row: notification channels, event kinds, permission, and preview. */

import { Switch } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { NotificationSettings } from '../settings.ts'
import type { NotificationKey } from './locales.ts'
import type { createNotificationRowStore } from './settings-store.ts'
import css from './NotificationRow.module.css'

/** Registration-side writers for the row. */
export interface NotificationRowInjected {
  /**
   * Persist one preference field.
   * @param field - preference to write.
   * @param value - next value.
   */
  setField: (field: keyof NotificationSettings, value: boolean) => void
  /** Play the chime and show a system notification the browser allows. */
  preview: () => void
  /** Ask the browser for notification permission from this user gesture. */
  requestPermission: () => void
}

/** Full component props: runtime share + store share + locale seat + injected face. */
export type NotificationRowProps = PropsRuntime<'settings.general.group.notifications.item'>
  & PropsStore<ReturnType<typeof createNotificationRowStore>>
  & PropsLocale<'settings.notifications'>
  & InjectFace<NotificationRowInjected>

/** One boolean preference rendered as a switch row. */
interface ToggleSpec {
  readonly field: keyof NotificationSettings
  readonly titleKey: NotificationKey
  readonly descriptionKey: NotificationKey
}

const TOGGLES: readonly ToggleSpec[] = [
  { field: 'desktop', titleKey: 'notifications.desktop.title', descriptionKey: 'notifications.desktop.description' },
  { field: 'sound', titleKey: 'notifications.sound.title', descriptionKey: 'notifications.sound.description' },
  { field: 'backgroundOnly', titleKey: 'notifications.backgroundOnly.title', descriptionKey: 'notifications.backgroundOnly.description' },
  { field: 'onComplete', titleKey: 'notifications.complete.title', descriptionKey: 'notifications.complete.description' },
  { field: 'onAttention', titleKey: 'notifications.attention.title', descriptionKey: 'notifications.attention.description' },
]

/**
 * Render the notification preferences.
 * @param props - composed slot props.
 * @returns the General Settings notifications group content.
 */
export function NotificationRow({ t, useStore, setField, preview, requestPermission }: NotificationRowProps) {
  const settings = useStore(s => s.settings)
  const permission = useStore(s => s.permission)
  const writable = useStore(s => s.writable)
  const saving = useStore(s => s.saving)
  const failed = useStore(s => s.failed)
  return (
    <div className={css.group}>
      {TOGGLES.map(({ field, titleKey, descriptionKey }) => (
        <div key={field} className={css.row}>
          <div className={css.copy}>
            <div className={css.title}>{t(titleKey)}</div>
            <div className={css.description}>{t(descriptionKey)}</div>
          </div>
          <Switch
            checked={settings[field]}
            disabled={!writable || saving !== undefined}
            label={t(titleKey)}
            onChange={(next) => { setField(field, next) }}
          />
        </div>
      ))}
      <div className={css.row}>
        <div className={css.copy}>
          {permission === 'default' && (
            <button type="button" className={css.action} onClick={requestPermission}>
              {t('notifications.desktop.allow')}
            </button>
          )}
          {permission === 'denied' && (
            <div className={css.description} role="note">{t('notifications.desktop.denied')}</div>
          )}
          {permission === 'unsupported' && (
            <div className={css.description} role="note">{t('notifications.desktop.unsupported')}</div>
          )}
          {failed && <div className={css.error} role="alert">{t('notifications.saveFailed')}</div>}
        </div>
        <button type="button" className={css.action} onClick={preview}>{t('notifications.preview')}</button>
      </div>
    </div>
  )
}
