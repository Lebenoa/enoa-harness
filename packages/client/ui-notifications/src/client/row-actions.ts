/** Preference writes and one-shot browser actions behind the Settings row. */

import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { NotificationSettings, NotificationSoundId } from '../settings.ts'
import type { NotificationRowInjected } from './NotificationRow.tsx'
import type { CustomSoundRejection, CustomSoundStore } from './custom-sound.ts'
import type { NotificationCopy } from './notifier.ts'
import type { NotificationPermissionState } from './desktop.ts'

/** What the row's actions read from the plugin body. */
export interface RowActionsDeps {
  /** Host form owning the persisted fields. */
  readonly form: Pick<ConfigForm<NotificationSettings>, 'set'>
  /** Publish the current row state to the slot store. */
  readonly sync: () => void
  /** Play the sound the current preferences select. */
  readonly playSound: () => void
  /**
   * Show a system notification when the browser allows it.
   * @param copy - localized content.
   */
  readonly notify: (copy: NotificationCopy) => void
  /** Localized preview copy. */
  readonly previewCopy: () => NotificationCopy
  /** Ask the browser for permission. */
  readonly requestPermission: () => Promise<NotificationPermissionState>
  /** The custom sound this browser keeps. */
  readonly soundFiles: Pick<CustomSoundStore, 'choose' | 'clear'>
}

/** Row actions plus the write state the plugin mirrors into the store. */
export interface RowActions extends NotificationRowInjected {
  /** Field with a write in flight, when any. */
  readonly saving: () => keyof NotificationSettings | undefined
  /** Whether the last write was refused or failed. */
  readonly failed: () => boolean
  /** Why the last picked file was refused, until the next pick or removal. */
  readonly soundError: () => CustomSoundRejection | undefined
}

/**
 * Build the row's actions. One preference write is in flight at a time; a
 * refused or failed write stays visible until the next attempt. Auditioning a
 * sound is not a preference write, so it works while the sound channel is off.
 * @param deps - form, row-state publication, and browser effects.
 * @returns setters, sound-file actions, preview, permission request, and the current write state.
 */
export function createRowActions(deps: RowActionsDeps): RowActions {
  let saving: keyof NotificationSettings | undefined
  let failed = false
  let soundError: CustomSoundRejection | undefined
  const write = <K extends keyof NotificationSettings>(
    field: K,
    value: NotificationSettings[K],
    playAfter: boolean,
  ): void => {
    saving = field
    failed = false
    deps.sync()
    deps.form.set(field, value).then((accepted) => {
      failed = !accepted
      if (accepted && playAfter) deps.playSound()
    }, () => {
      failed = true
    }).finally(() => {
      saving = undefined
      deps.sync()
    })
  }
  return {
    saving: () => saving,
    failed: () => failed,
    soundError: () => soundError,
    setField: (field, value) => { write(field, value, false) },
    setSoundId: (soundId: NotificationSoundId) => { write('soundId', soundId, true) },
    chooseSoundFile: (file: File) => {
      soundError = undefined
      deps.sync()
      void deps.soundFiles.choose(file).then((pick) => {
        soundError = pick.ok ? undefined : pick.reason
        deps.sync()
        if (pick.ok) deps.playSound()
      })
    },
    clearSoundFile: () => {
      soundError = undefined
      deps.soundFiles.clear()
      deps.sync()
    },
    preview: () => {
      deps.playSound()
      deps.notify(deps.previewCopy())
    },
    requestPermission: () => {
      void deps.requestPermission().then(() => { deps.sync() })
    },
  }
}
