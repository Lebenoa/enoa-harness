/** Native notification permission and display, including absent or blocked APIs. */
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
  it('shows nothing without permission', () => {
    expect(showNotification({ title: 'Title', body: 'Body' })).toBe(false)
    useBrowser()
    expect(showNotification({ title: 'Title', body: 'Body' })).toBe(false)
    expect(FakeNotification.instances).toEqual([])
  })

  it('shows the notification and focuses the window on click', () => {
    useBrowser()
    FakeNotification.permission = 'granted'
    const focus = vi.fn()
    vi.stubGlobal('focus', focus)
    expect(showNotification({ title: 'Reply ready', body: 'Session A' })).toBe(true)
    const shown = FakeNotification.instances[0]
    expect(shown?.title).toBe('Reply ready')
    expect(shown?.options.body).toBe('Session A')
    shown?.onclick?.()
    expect(shown?.close).toHaveBeenCalledOnce()
    expect(focus).toHaveBeenCalledOnce()
  })

  it('reports failure when the constructor refuses', () => {
    FakeNotification.permission = 'granted'
    vi.stubGlobal('Notification', class Refusing {
      static permission = 'granted'
      constructor() { throw new Error('refused') }
    })
    expect(showNotification({ title: 'Title', body: 'Body' })).toBe(false)
  })
})
