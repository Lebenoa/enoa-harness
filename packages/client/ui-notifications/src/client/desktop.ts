/** Native browser notification bridge, tolerant of absent or blocked permission. */

/** Browser notification permission, including the no-API case. */
export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported'

/**
 * Read the current permission without prompting.
 * @returns the permission state, or `unsupported` where the browser has no Notification API.
 */
export function notificationPermission(): NotificationPermissionState {
  if (typeof Notification === 'undefined') return 'unsupported'
  switch (Notification.permission) {
    case 'granted':
    case 'denied':
      return Notification.permission
    default:
      return 'default'
  }
}

/**
 * Ask the browser for permission; call only from a user gesture.
 * @returns the resulting permission state.
 */
export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof Notification === 'undefined') return 'unsupported'
  try {
    return await Notification.requestPermission()
  } catch (_refusedRequest) {
    // Some browsers reject the request outside a user gesture.
    return notificationPermission()
  }
}

/**
 * Show one system notification, when the browser allows it. Clicking it focuses
 * this window and closes the notification.
 * @param copy - localized title and body.
 * @returns whether the browser accepted the notification.
 */
export function showNotification(copy: { title: string; body: string }): boolean {
  if (notificationPermission() !== 'granted') return false
  try {
    const notification = new Notification(copy.title, { body: copy.body })
    notification.onclick = () => {
      notification.close()
      try {
        globalThis.focus()
      } catch (_unfocusableWindow) {
        // A browser that refuses focus leaves the notification useful.
      }
    }
    return true
  } catch (_notificationRefused) {
    return false
  }
}
