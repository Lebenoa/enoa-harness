/** Models page configuration sent to the browser Client. */

import { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type { ModelsConfig } from './types.ts'

/** Host schema for the browser's optional credential-onboarding step. */
export const Config = z.object({
  credentialOnboarding: z.boolean().default(true).volatile(),
}) as z<Partial<ModelsConfig>, ModelsConfig>

/** Apply the Host half; the Client reads this synced setting. */
export function apply(_ctx: Context, _config: ModelsConfig): void {}
