/** Host half: declares the persisted notification fields for the Settings document. */

import type { Context, Volatile } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-settings'
import z from '@deepseek-ai/schemastery'
import { NOTIFICATION_DEFAULTS } from './settings.ts'

/** Runtime preferences projected to the browser. */
export interface Config {
  /** Show a native browser notification for an allowed event. */
  desktop: Volatile<boolean>
  /** Play the chime for an allowed event. */
  sound: Volatile<boolean>
  /** Chime loudness as a percent from 0 to 100. */
  volume: Volatile<number>
  /** Suppress every channel while this window is visible and focused. */
  backgroundOnly: Volatile<boolean>
  /** Notify when a turn finishes. */
  onComplete: Volatile<boolean>
  /** Notify when an approval, question, or plan review waits for the user. */
  onAttention: Volatile<boolean>
}

/** Live notification preferences; `.volatile()` persists each field per user. */
export const Config = z.object({
  desktop: z.boolean().default(NOTIFICATION_DEFAULTS.desktop).volatile(),
  sound: z.boolean().default(NOTIFICATION_DEFAULTS.sound).volatile(),
  volume: z.number().min(0).max(100).step(1).default(NOTIFICATION_DEFAULTS.volume).volatile(),
  backgroundOnly: z.boolean().default(NOTIFICATION_DEFAULTS.backgroundOnly).volatile(),
  onComplete: z.boolean().default(NOTIFICATION_DEFAULTS.onComplete).volatile(),
  onAttention: z.boolean().default(NOTIFICATION_DEFAULTS.onAttention).volatile(),
})

/**
 * Opt out of the schema-generated settings page: the package ships its own
 * General Settings row, so a second generated form would duplicate it.
 * @param ctx - Host plugin context.
 */
export function apply(ctx: Context): void {
  ctx.inject(['settings'], (child) => {
    child.effect(() => child.settings.configure({ auto: false }, ctx.fiber))
  })
}
