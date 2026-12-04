// @vitest-environment jsdom
/** General Settings row: five switches, sound choice, custom file, permission, save failure, and preview. */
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
  'notifications.soundStyle.title': 'Sound style',
  'notifications.soundStyle.description': 'Choose which sound plays',
  'notifications.soundStyle.chime': 'Chime',
  'notifications.soundStyle.bell': 'Bell',
  'notifications.soundStyle.ping': 'Ping',
  'notifications.soundStyle.pulse': 'Pulse',
  'notifications.soundStyle.custom': 'Custom file',
  'notifications.custom.title': 'Custom sound',
  'notifications.custom.missing': 'Choose an audio file up to {size}; the chime plays until then',
  'notifications.custom.choose': 'Choose file',
  'notifications.custom.replace': 'Replace',
  'notifications.custom.remove': 'Remove',
  'notifications.custom.unsupportedType': 'Choose an audio file such as MP3, WAV, OGG, or M4A',
  'notifications.custom.tooLarge': 'That file is larger than {size}',
  'notifications.custom.unreadable': 'The browser could not read that file',
  'notifications.custom.unsaved': 'The browser could not store that sound',
  'notifications.backgroundOnly.title': 'Only in the background',
  'notifications.complete.title': 'When a reply finishes',
  'notifications.attention.title': 'When the agent needs you',
  'notifications.volume.title': 'Sound volume',
  'notifications.volume.percent': '40%',
  'notifications.desktop.allow': 'Allow notifications',
  'notifications.desktop.denied': 'Blocked in site settings',
  'notifications.desktop.unsupported': 'No desktop notifications',
  'notifications.preview': 'Preview',
  'notifications.saveFailed': 'Could not save this preference',
}

/** Locale stub with the row's `{size}` placeholder filled like the locale runtime does. */
function copy(key: string, params?: Record<string, unknown>): string {
  const template = COPY[key] ?? key
  if (params === undefined) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) => name in params ? String(params[name]) : match)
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
    customSound: undefined,
    permission: 'granted',
    writable: true,
    saving: undefined,
    failed: false,
    soundError: undefined,
    ...state,
  })
  const setField = vi.fn()
  const setSoundId = vi.fn()
  const chooseSoundFile = vi.fn()
  const clearSoundFile = vi.fn()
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
    t: copy,
    setField, setSoundId, chooseSoundFile, clearSoundFile, preview, requestPermission,
  }
  render(<NotificationRow {...props} />)
  return { store, setField, setSoundId, chooseSoundFile, clearSoundFile, preview, requestPermission }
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
    expect(screen.getByRole('button', { name: 'Chime' })).toHaveProperty('disabled', true)
    cleanup()
    mount({ writable: false })
    expect(screen.getAllByRole('switch').every(button => button.hasAttribute('disabled'))).toBe(true)
  })

  it('shows the selected sound and writes the picked one', () => {
    const b = mount({ settings: { ...NOTIFICATION_DEFAULTS, sound: true } })
    fireEvent.click(screen.getByRole('button', { name: 'Chime' }))
    expect(screen.getAllByRole('menuitem').map(item => item.textContent))
      .toEqual(['Chime', 'Bell', 'Ping', 'Pulse', 'Custom file'])
    fireEvent.click(screen.getByRole('menuitem', { name: 'Bell' }))
    expect(b.setSoundId).toHaveBeenCalledWith('bell')
    expect(screen.queryByRole('menuitem')).toBeNull()
  })

  it('dismisses the sound menu without writing a choice', () => {
    const b = mount({ settings: { ...NOTIFICATION_DEFAULTS, sound: true } })
    fireEvent.click(screen.getByRole('button', { name: 'Chime' }))
    expect(screen.getAllByRole('menuitem')).toHaveLength(5)
    fireEvent.keyDown(document.activeElement ?? document, { key: 'Escape' })
    expect(screen.queryByRole('menuitem')).toBeNull()
    expect(b.setSoundId).not.toHaveBeenCalled()
  })

  it('locks the sound choice and volume while the sound channel is off', () => {
    mount({ settings: { ...NOTIFICATION_DEFAULTS, sound: false, soundId: 'bell' } })
    expect(screen.getByRole('button', { name: 'Bell' })).toHaveProperty('disabled', true)
    expect(screen.getByRole('slider', { name: 'Sound volume' })).toHaveProperty('disabled', true)
  })

  it('edits the sound volume through the range input, only while sound is on', () => {
    const b = mount({ settings: { ...NOTIFICATION_DEFAULTS, sound: true, volume: 40 } })
    const range = screen.getByRole('slider', { name: 'Sound volume' }) as HTMLInputElement
    expect(range.value).toBe('40')
    expect(range.max).toBe('200')
    expect(range.getAttribute('aria-valuetext')).toBe('40%')
    fireEvent.change(range, { target: { value: '70' } })
    expect(b.setField).toHaveBeenCalledWith('volume', 70)
  })

  it('offers the custom file row only while the custom sound is selected', () => {
    mount({ settings: { ...NOTIFICATION_DEFAULTS, sound: true, soundId: 'bell' } })
    expect(screen.queryByRole('button', { name: 'Choose file' })).toBeNull()
    cleanup()
    mount({ settings: { ...NOTIFICATION_DEFAULTS, sound: true, soundId: 'custom' } })
    expect(screen.getByText('Custom sound')).toBeDefined()
    expect(screen.getByText('Choose an audio file up to 512 KB; the chime plays until then')).toBeDefined()
    expect(screen.getByRole('button', { name: 'Choose file' })).toBeDefined()
  })

  it('keeps a picked file and replaces or removes the kept one', () => {
    const b = mount({ settings: { ...NOTIFICATION_DEFAULTS, sound: true, soundId: 'custom' } })
    const picker = document.querySelector<HTMLInputElement>('input[type="file"]')!
    expect(picker.accept).toBe('audio/*')
    const file = new File(['x'], 'ding.mp3', { type: 'audio/mpeg' })
    fireEvent.change(picker, { target: { files: [file] } })
    expect(b.chooseSoundFile).toHaveBeenCalledWith(file)
    expect(picker.value).toBe('')
    fireEvent.change(picker, { target: { files: [] } })
    expect(b.chooseSoundFile).toHaveBeenCalledOnce()

    cleanup()
    const kept = mount({
      settings: { ...NOTIFICATION_DEFAULTS, sound: true, soundId: 'custom' },
      customSound: { name: 'ding.mp3', dataUrl: 'data:audio/mpeg;base64,AAAA' },
    })
    expect(screen.getByText('ding.mp3')).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Replace' }))
    expect(kept.chooseSoundFile).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    expect(kept.clearSoundFile).toHaveBeenCalledOnce()
  })

  it('reports why a picked file was refused', () => {
    mount({
      settings: { ...NOTIFICATION_DEFAULTS, sound: true, soundId: 'custom' },
      soundError: 'too-large',
    })
    expect(screen.getByRole('alert').textContent).toBe('That file is larger than 512 KB')
    cleanup()
    mount({
      settings: { ...NOTIFICATION_DEFAULTS, sound: true, soundId: 'custom' },
      soundError: 'unsaved',
    })
    expect(screen.getByRole('alert').textContent).toBe('The browser could not store that sound')
  })

  it('locks the custom file actions while a write is in flight', () => {
    mount({
      settings: { ...NOTIFICATION_DEFAULTS, sound: true, soundId: 'custom' },
      customSound: { name: 'ding.mp3', dataUrl: 'data:audio/mpeg;base64,AAAA' },
      saving: 'soundId',
    })
    expect(screen.getByRole('button', { name: 'Replace' })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: 'Remove' })).toHaveProperty('disabled', true)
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
        settings: { ...NOTIFICATION_DEFAULTS, desktop: true, sound: true, soundId: 'pulse' },
        customSound: undefined,
        permission: 'granted',
        writable: true,
        saving: undefined,
        failed: false,
        soundError: undefined,
      })
    })
    expect(screen.getByRole('switch', { name: 'Desktop notifications' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('button', { name: 'Pulse' })).toBeDefined()
  })
})
