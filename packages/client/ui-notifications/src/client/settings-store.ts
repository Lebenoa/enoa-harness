/** Notification row store mirrored from the Host form and the browser permission. */

import { defineStore, type EngineStoreHandle } from '@deepseek-ai/dsh-client-store'
import { NOTIFICATION_DEFAULTS, type NotificationSettings } from '../settings.ts'
import type { CustomSoundAsset, CustomSoundRejection } from './custom-sound.ts'
import type { NotificationPermissionState } from './desktop.ts'

/** What the General Settings row renders. */
export interface NotificationRowState {
  /** Persisted preferences, with Host defaults resolved. */
  settings: NotificationSettings
  /** Custom sound this browser keeps, absent until the user picks a file. */
  customSound: CustomSoundAsset | undefined
  /** Current browser notification permission. */
  permission: NotificationPermissionState
  /** Whether the Host document accepts writes. */
  writable: boolean
  /** Field with a write in flight, when any. */
  saving: keyof NotificationSettings | undefined
  /** Whether the last write was refused or failed. */
  failed: boolean
  /** Why the last picked custom sound was refused, until the next pick or removal. */
  soundError: CustomSoundRejection | undefined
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
      customSound: undefined,
      permission: 'unsupported',
      writable: false,
      saving: undefined,
      failed: false,
      soundError: undefined,
    }),
    actions: {
      sync: (d, next: NotificationRowState) => {
        d.settings = next.settings
        d.customSound = next.customSound
        d.permission = next.permission
        d.writable = next.writable
        d.saving = next.saving
        d.failed = next.failed
        d.soundError = next.soundError
      },
    },
  })
}
