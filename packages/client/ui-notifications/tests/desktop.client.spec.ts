/** Native notification permission and display, including the mobile service-worker fallback. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  notificationPermission, requestNotificationPermission, showNotification,
} from '../src/client/desktop.ts'

class FakeNotification {
  static permission: NotificationPermission | 'default' = 'default'
  static requestPermission = vi.fn((): Promise<NotificationPermission> => Promise.resolve('granted'))
  static instances: FakeNotification[] = []
  onclick: (() => void) | null = null
  close = vi.fn()
  constructor(readonly title: string, readonly options: { body?: string } = {}) {
    FakeNotification.instances.push(this)
  }
}

/** A constructor that refuses every notification, as mobile browsers do. */
class RefusingNotification {
  static permission = 'granted' as const
  constructor() { throw new Error('the constructor is never supported on mobile') }
}

/**
 * Add a service worker stand-in. The browser grants the constructor and the
 * registration the worker shows through.
 * @param options - whether a registration already exists and whether the ready promise fails.
 * @returns the stand-in's call records.
 */
function useServiceWorker(options: { registered?: boolean; failReady?: boolean } = {}) {
  const show = vi.fn((): Promise<void> => Promise.resolve())
  const registration = { showNotification: show }
  const getRegistration = vi.fn(() => Promise.resolve(options.registered === false ? undefined : registration))
  const register = vi.fn(() => Promise.resolve(registration))
  const ready = options.failReady === true
    ? Promise.reject(new Error('worker never activated'))
    : Promise.resolve(registration)
  vi.stubGlobal('navigator', { serviceWorker: { getRegistration, register, ready } })
  vi.stubGlobal('ServiceWorkerRegistration', { prototype: { showNotification: () => {} } })
  return { show, getRegistration, register }
}

afterEach(() => {
  vi.unstubAllGlobals()
  FakeNotification.instances = []
  FakeNotification.permission = 'default'
  FakeNotification.requestPermission.mockClear()
})

function useBrowser(): void {
  vi.stubGlobal('Notification', FakeNotification)
}

describe('notificationPermission', () => {
  it('maps the browser permission and the missing API', () => {
    expect(notificationPermission()).toBe('unsupported')
    useBrowser()
    FakeNotification.permission = 'granted'
    expect(notificationPermission()).toBe('granted')
    FakeNotification.permission = 'denied'
    expect(notificationPermission()).toBe('denied')
    FakeNotification.permission = 'default'
    expect(notificationPermission()).toBe('default')
  })

  it('asks the browser once and reports the outcome', async () => {
    expect(await requestNotificationPermission()).toBe('unsupported')
    useBrowser()
    FakeNotification.requestPermission.mockResolvedValueOnce('granted')
    expect(await requestNotificationPermission()).toBe('granted')
    FakeNotification.requestPermission.mockRejectedValueOnce(new Error('not a gesture'))
    expect(await requestNotificationPermission()).toBe('default')
  })
})

describe('showNotification', () => {
  it('shows nothing without permission, on any path', async () => {
    expect(await showNotification({ title: 'Title', body: 'Body' })).toBe(false)
    useServiceWorker()
    expect(await showNotification({ title: 'Title', body: 'Body' })).toBe(false)
    expect(FakeNotification.instances).toEqual([])
  })

  it('shows the constructor notification and focuses the window on click', async () => {
    useBrowser()
    const sw = useServiceWorker()
    FakeNotification.permission = 'granted'
    const focus = vi.fn()
    vi.stubGlobal('focus', focus)
    expect(await showNotification({ title: 'Reply ready', body: 'Session A' })).toBe(true)
    const shown = FakeNotification.instances[0]
    expect(shown?.title).toBe('Reply ready')
    expect(shown?.options.body).toBe('Session A')
    shown?.onclick?.()
    expect(shown?.close).toHaveBeenCalledOnce()
    expect(focus).toHaveBeenCalledOnce()
    // Desktop browsers never touch the worker.
    expect(sw.getRegistration).not.toHaveBeenCalled()
    expect(sw.register).not.toHaveBeenCalled()
  })

  it('falls back to the service worker when the constructor refuses, as on Android', async () => {
    vi.stubGlobal('Notification', RefusingNotification)
    const sw = useServiceWorker()
    expect(await showNotification({ title: 'Reply ready', body: 'Session A' })).toBe(true)
    expect(sw.show).toHaveBeenCalledExactlyOnceWith('Reply ready', { body: 'Session A' })
    expect(sw.register).not.toHaveBeenCalled()
  })

  it('registers the shipped worker when no registration exists yet', async () => {
    vi.stubGlobal('Notification', RefusingNotification)
    const sw = useServiceWorker({ registered: false })
    expect(await showNotification({ title: 'Reply ready', body: 'Session A' })).toBe(true)
    expect(sw.register).toHaveBeenCalledExactlyOnceWith('/sw.js')
    expect(sw.show).toHaveBeenCalledExactlyOnceWith('Reply ready', { body: 'Session A' })
  })

  it('reports failure when the worker cannot register', async () => {
    vi.stubGlobal('Notification', RefusingNotification)
    const sw = useServiceWorker({ registered: false })
    sw.register.mockRejectedValueOnce(new Error('service workers need a secure context'))
    expect(await showNotification({ title: 'Title', body: 'Body' })).toBe(false)
  })

  it('reports failure when the worker never activates', async () => {
    vi.stubGlobal('Notification', RefusingNotification)
    useServiceWorker({ registered: false, failReady: true })
    expect(await showNotification({ title: 'Title', body: 'Body' })).toBe(false)
  })

  it('reports failure when the worker refuses to show', async () => {
    vi.stubGlobal('Notification', RefusingNotification)
    const sw = useServiceWorker()
    sw.show.mockRejectedValueOnce(new Error('installed apps only'))
    expect(await showNotification({ title: 'Title', body: 'Body' })).toBe(false)
  })

  it('reports failure without a service worker API', async () => {
    vi.stubGlobal('Notification', RefusingNotification)
    expect(await showNotification({ title: 'Title', body: 'Body' })).toBe(false)
  })

  it('reports failure on a host with no navigator', async () => {
    vi.stubGlobal('Notification', RefusingNotification)
    vi.stubGlobal('navigator', undefined)
    expect(await showNotification({ title: 'Title', body: 'Body' })).toBe(false)
  })

  it('reports failure when the browser lacks the persistent-notification method', async () => {
    vi.stubGlobal('Notification', RefusingNotification)
    vi.stubGlobal('navigator', { serviceWorker: {} })
    vi.stubGlobal('ServiceWorkerRegistration', { prototype: {} })
    expect(await showNotification({ title: 'Title', body: 'Body' })).toBe(false)
  })
})
