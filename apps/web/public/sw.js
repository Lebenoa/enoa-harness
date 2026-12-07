/* Notification carrier for the enoa Web app: mobile browsers cannot create a
   Notification from a tab, so @deepseek-ai/dsh-client-ui-notifications displays
   through ServiceWorkerRegistration.showNotification instead. This worker
   never intercepts fetch, so it adds no caching or offline behavior. */
self.addEventListener('install', () => { self.skipWaiting() })
self.addEventListener('activate', (event) => { event.waitUntil(self.clients.claim()) })
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window' })
    const window = windows.find((client) => client.focus !== undefined)
    if (window !== undefined) void window.focus()
    else if (self.clients.openWindow !== undefined) await self.clients.openWindow('/')
  })())
})