// @vitest-environment jsdom
/** General Settings row: five switches, browser permission, save failure, and preview. */
import { contextMenuHook, responsiveHooks, themeHooks } from '@deepseek-ai/dsh-client-test-runtime'
import type { GlobalStandardProps } from '@deepseek-ai/dsh-client-ui-slots/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { allowAllAccess, bindSnapshotSelector } from '@deepseek-ai/dsh-client-test-runtime'
import { NotificationRow } from '../src/client/NotificationRow.tsx'
import type { NotificationRowProps } from '../src/client/NotificationRow.tsx'
import { createNotificationRowStore, type NotificationRowState } from '../src/client/settings-store.ts'
import { NOTIFICATION_DEFAULTS } from '../src/settings.ts'

afterEach(cleanup)

const useResource = (() => ({ status: 'none' as const, value: undefined, failure: undefined, reload: () => {} })) as GlobalStandardProps['useResource']
const usePanelInfo: GlobalStandardProps['usePanelInfo'] = selector => selector({ activePanelId: null })
const useSessionStatus: NotificationRowProps['useSessionStatus'] = selector => selector(new Map())

const COPY: Record<string, string> = {
  'notifications.desktop.title': 'Desktop notifications',
  'notifications.sound.title': 'Sound',
  'notifications.backgroundOnly.title': 'Only in the background',
  'notifications.complete.title': 'When a reply finishes',
  'notifications.attention.title': 'When the agent needs you',
  'notifications.volume.title': 'Chime volume',
  'notifications.volume.percent': '40%',
  'notifications.desktop.allow': 'Allow notifications',
  'notifications.desktop.denied': 'Blocked in site settings',
  'notifications.desktop.unsupported': 'No desktop notifications',
  'notifications.preview': 'Preview',
  'notifications.saveFailed': 'Could not save this preference',
}

function emptySessions() {
  const store = createSnapshotStore<SessionListState>(
    { ids: [], byId: {}, phase: 'ready', projectionsBySession: {} })
  return bindSnapshotSelector(store)
}

function emptyWorkspaces() {
  const store = createSnapshotStore<WorkspaceSnapshot>({
    items: [], archivedSessionIds: [], pinnedSessionIds: [], state: 'idle', phase: 'ready', error: null,
  })
  return bindSnapshotSelector(store)
}

function mount(state: Partial<NotificationRowState> = {}) {
  const store = createNotificationRowStore().create()
  store.actions.sync({
    settings: { ...NOTIFICATION_DEFAULTS },
    permission: 'granted',
    writable: true,
    saving: undefined,
    failed: false,
    ...state,
  })
  const setField = vi.fn()
  const preview = vi.fn()
  const requestPermission = vi.fn()
  const props: NotificationRowProps = {
    useSessions: emptySessions(),
    useSessionStatus,
    usePanelInfo, useSessionRetainInfo: () => undefined, useResource,
    useWorkspaces: emptyWorkspaces(),
    ...allowAllAccess,
    useContextMenu: contextMenuHook(),
    ...responsiveHooks(), ...themeHooks(),
    useStore: bindSnapshotSelector(store),
    actions: store.actions,
    t: (key: string) => COPY[key] ?? key,
    setField, preview, requestPermission,
  }
  render(<NotificationRow {...props} />)
  return { store, setField, preview, requestPermission }
}

describe('NotificationRow', () => {
  it('renders one switch per channel and event kind, reading the persisted state', () => {
    mount({ settings: { ...NOTIFICATION_DEFAULTS, desktop: true } })
    const switches = screen.getAllByRole('switch')
    expect(switches).toHaveLength(5)
    expect(screen.getByRole('switch', { name: 'Desktop notifications' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('switch', { name: 'Sound' }).getAttribute('aria-checked')).toBe('false')
  })

  it('writes the flipped value through setField', () => {
    const b = mount()
    fireEvent.click(screen.getByRole('switch', { name: 'Sound' }))
    expect(b.setField).toHaveBeenCalledWith('sound', true)
    fireEvent.click(screen.getByRole('switch', { name: 'Only in the background' }))
    expect(b.setField).toHaveBeenCalledWith('backgroundOnly', false)
  })

  it('locks every switch while a write is in flight or the document is read-only', () => {
    mount({ saving: 'desktop' })
    expect(screen.getAllByRole('switch').every(button => button.hasAttribute('disabled'))).toBe(true)
    cleanup()
    mount({ writable: false })
    expect(screen.getAllByRole('switch').every(button => button.hasAttribute('disabled'))).toBe(true)
  })

  it('edits the chime volume through the range input, only while sound is on', () => {
    const b = mount({ settings: { ...NOTIFICATION_DEFAULTS, sound: true, volume: 40 } })
    const range = screen.getByRole('slider', { name: 'Chime volume' }) as HTMLInputElement
    expect(range.value).toBe('40')
    fireEvent.change(range, { target: { value: '70' } })
    expect(b.setField).toHaveBeenCalledWith('volume', 70)
    cleanup()

    // A switched-off chime locks the slider.
    mount({ settings: { ...NOTIFICATION_DEFAULTS, sound: false, volume: 40 } })
    expect(screen.getByRole('slider', { name: 'Chime volume' })).toHaveProperty('disabled', true)
  })

  it('offers the permission request only while the browser has not decided', () => {
    const b = mount({ permission: 'default' })
    fireEvent.click(screen.getByRole('button', { name: 'Allow notifications' }))
    expect(b.requestPermission).toHaveBeenCalledOnce()
    cleanup()
    mount({ permission: 'denied' })
    expect(screen.queryByRole('button', { name: 'Allow notifications' })).toBeNull()
    expect(screen.getByRole('note').textContent).toBe('Blocked in site settings')
  })

  it('explains an unsupported browser, reports save failures, and previews', () => {
    const b = mount({ permission: 'unsupported', failed: true })
    expect(screen.getByRole('note').textContent).toBe('No desktop notifications')
    expect(screen.getByRole('alert').textContent).toBe('Could not save this preference')
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }))
    expect(b.preview).toHaveBeenCalledOnce()
  })

  it('re-renders when the store publishes a Host acceptance', () => {
    const b = mount()
    expect(screen.getByRole('switch', { name: 'Desktop notifications' }).getAttribute('aria-checked')).toBe('false')
    act(() => {
      b.store.actions.sync({
        settings: { ...NOTIFICATION_DEFAULTS, desktop: true },
        permission: 'granted',
        writable: true,
        saving: undefined,
        failed: false,
      })
    })
    expect(screen.getByRole('switch', { name: 'Desktop notifications' }).getAttribute('aria-checked')).toBe('true')
  })
})
