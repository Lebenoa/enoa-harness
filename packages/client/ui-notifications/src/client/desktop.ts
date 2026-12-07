/** Native browser notification bridge, tolerant of absent or blocked permission. */

/** Browser notification permission, including the no-API case. */
export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported'

/** The shipped service worker that carries notifications on mobile browsers. */
export const NOTIFICATION_SW_PATH = '/sw.js'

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
 * Show a tab notification through the Notification constructor, which mobile
 * browsers refuse. Clicking it focuses this window and closes it.
 * @param copy - localized title and body.
 * @returns whether the constructor accepted the notification.
 */
function constructorNotification(copy: { title: string; body: string }): boolean {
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
    // Mobile browsers (Android Chrome among them) always refuse the
    // constructor; the caller falls back to the service worker path.
    return false
  }
}

/**
 * Show a persistent notification through the shipped service worker, which
 * mobile browsers accept. The worker is inert and is registered only on first
 * use, so pages that never notify carry no worker.
 * @param copy - localized title and body.
 * @returns whether the browser displayed the notification.
 */
async function serviceWorkerNotification(copy: { title: string; body: string }): Promise<boolean> {
  const container = typeof navigator === 'undefined' ? undefined : navigator.serviceWorker
  if (container === undefined) return false
  if (typeof ServiceWorkerRegistration === 'undefined'
    || !('showNotification' in ServiceWorkerRegistration.prototype)) return false
  try {
    let registration = await container.getRegistration()
    if (registration === undefined) {
      await container.register(NOTIFICATION_SW_PATH)
      // `ready` resolves only once the worker is active; `showNotification`
      // without an active worker would reject on the very first call.
      registration = await container.ready
    }
    await registration.showNotification(copy.title, { body: copy.body })
    return true
  } catch (_notificationRefused) {
    // A refused or unsupported service worker leaves the notification silent.
    return false
  }
}

/**
 * Show one system notification, when the browser allows it. Desktop browsers
 * create a tab notification; mobile browsers, which refuse the constructor,
 * fall back to the shipped service worker.
 * @param copy - localized title and body.
 * @returns whether the browser accepted the notification.
 */
export async function showNotification(copy: { title: string; body: string }): Promise<boolean> {
  if (notificationPermission() !== 'granted') return false
  if (constructorNotification(copy)) return true
  return serviceWorkerNotification(copy)
}
