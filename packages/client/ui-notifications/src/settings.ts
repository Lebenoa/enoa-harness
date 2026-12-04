/** Notification preferences owned by the `ui-notifications` profile entry. */

import z from '@deepseek-ai/schemastery'

/** Sound played for an allowed notification; `custom` plays a file this browser keeps. */
export type NotificationSoundId = 'chime' | 'bell' | 'ping' | 'pulse' | 'custom'

/** Every selectable sound, in the order the row offers them. */
export const NOTIFICATION_SOUND_IDS: readonly NotificationSoundId[] = ['chime', 'bell', 'ping', 'pulse', 'custom']

/**
 * Profile entry id owning these fields. The Settings document identifies a
 * plugin by its entry id, so the Client form reads the same string.
 */
export const NOTIFICATIONS_SETTINGS_NAMESPACE = 'ui-notifications'

/** Persisted notification preferences. */
export interface NotificationSettings {
  /** Show a native browser notification for an allowed event. */
  desktop: boolean
  /** Play a sound for an allowed event. */
  sound: boolean
  /** Sound the sound channel plays. */
  soundId: NotificationSoundId
  /** Sound loudness as a percent from 0 to 200; values above 100 amplify. */
  volume: number
  /** Suppress every channel while this window is visible and focused. */
  backgroundOnly: boolean
  /** Notify when a turn finishes. */
  onComplete: boolean
  /** Notify when an approval, question, or plan review waits for the user. */
  onAttention: boolean
}

/** Shipped defaults: both channels off until the user turns them on. */
export const NOTIFICATION_DEFAULTS: Readonly<NotificationSettings> = Object.freeze({
  desktop: false,
  sound: false,
  soundId: 'chime',
  volume: 100,
  backgroundOnly: true,
  onComplete: true,
  onAttention: true,
})

/** Durable schema; the Host resolves a default for every unset field. */
export const NotificationSettingsSchema: z<NotificationSettings> = z.object({
  desktop: z.boolean().default(NOTIFICATION_DEFAULTS.desktop),
  sound: z.boolean().default(NOTIFICATION_DEFAULTS.sound),
  soundId: z.union(NOTIFICATION_SOUND_IDS).default(NOTIFICATION_DEFAULTS.soundId),
  volume: z.number().min(0).max(200).step(1).default(NOTIFICATION_DEFAULTS.volume),
  backgroundOnly: z.boolean().default(NOTIFICATION_DEFAULTS.backgroundOnly),
  onComplete: z.boolean().default(NOTIFICATION_DEFAULTS.onComplete),
  onAttention: z.boolean().default(NOTIFICATION_DEFAULTS.onAttention),
})
