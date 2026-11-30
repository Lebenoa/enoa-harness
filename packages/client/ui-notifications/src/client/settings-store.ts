/** Notification row store mirrored from the Host form and the browser permission. */

import { defineStore, type EngineStoreHandle } from '@deepseek-ai/dsh-client-store'
import { NOTIFICATION_DEFAULTS, type NotificationSettings } from '../settings.ts'
import type { NotificationPermissionState } from './desktop.ts'

/** What the General Settings row renders. */
export interface NotificationRowState {
  /** Persisted preferences, with Host defaults resolved. */
  settings: NotificationSettings
  /** Current browser notification permission. */
  permission: NotificationPermissionState
  /** Whether the Host document accepts writes. */
  writable: boolean
  /** Field with a write in flight, when any. */
  saving: keyof NotificationSettings | undefined
  /** Whether the last write was refused or failed. */
  failed: boolean
}

/** Declared action shape giving the exported factory a stable return type. */
type NotificationRowActions = {
  sync: (draft: NotificationRowState, next: NotificationRowState) => void
}

/**
 * Declares the notification row state and write surface.
 * @returns the store handle.
 */
export function createNotificationRowStore(): EngineStoreHandle<NotificationRowState, NotificationRowActions> {
  return defineStore({
    init: (): NotificationRowState => ({
      settings: { ...NOTIFICATION_DEFAULTS },
      permission: 'unsupported',
      writable: false,
      saving: undefined,
      failed: false,
    }),
    actions: {
      sync: (d, next: NotificationRowState) => {
        d.settings = next.settings
        d.permission = next.permission
        d.writable = next.writable
        d.saving = next.saving
        d.failed = next.failed
      },
    },
  })
}
