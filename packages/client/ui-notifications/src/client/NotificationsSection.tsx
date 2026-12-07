/** The Notifications settings page: one ordered list of preference rows. */
import type { PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from './slots.ts'

/** Full section props: the settings close action and the owned row seat. */
export type NotificationsSectionProps = PropsRuntime<'settings.section'>
  & PropsRenderSlots<'settings.notifications.item'>

/**
 * Render every registered notification preference row.
 * @param props - composed section props.
 * @returns the row list.
 */
export function NotificationsSection({ renderSlot }: NotificationsSectionProps) {
  return renderSlot('settings.notifications.item', {})
}
