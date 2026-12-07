/** Replaceable and additive settings content for the Notifications settings page. */
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface SlotMap {
    /**
     * Preference rows of the Notifications settings page. The section
     * declares the seat and renders every registered row in order.
     */
    'settings.notifications.item': {
      kind: 'list'
      scope: 'root'
      owner: SettingsNotificationsItemOwnerProps
    }
  }
}

/** Owner share of a notifications preference row (the section supplies nothing). */
export interface SettingsNotificationsItemOwnerProps {
  /** Marker field: notifications item owner props are intentionally empty. */
  children?: never
}

/** Composed props of one notification preference row. */
export type NotificationsItemProps = PropsRuntime<'settings.notifications.item'>
