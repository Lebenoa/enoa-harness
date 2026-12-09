/** The `compaction-basic` settings section layered over the composition entry. */

import { expect, it, onTestFinished } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import LlmRuntime from '@deepseek-ai/dsh-llm'
import SessionStore from '@deepseek-ai/dsh-session-store'
import PersistedSessionDataService from '@deepseek-ai/dsh-session-data-persisted'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import TokenMeter from '@deepseek-ai/dsh-token-meter'
import { liveConfig } from '../../../settings/settings/tests/live-config.ts'
import BasicCompactionEngine from '@deepseek-ai/dsh-compaction-basic'
import type { BasicCompactionConfig, LiveBasicCompactionConfig } from '@deepseek-ai/dsh-compaction-basic'

async function boot(config: BasicCompactionConfig = {}) {
  const ctx = new Context()
  await ctx.plugin(LlmRuntime)
  await ctx.plugin(SessionStore)
  await ctx.plugin(PersistedSessionDataService)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(TokenMeter)
  onTestFinished(() => ctx.fiber.dispose())
  const live = await liveConfig(ctx, BasicCompactionEngine, { auto: false, ...config })
  return { ctx, live }
}

const resolvedPolicy = (engine: BasicCompactionEngine) => engine.config

it('updates policy fields in place without remounting the engine', async () => {
  const { live } = await boot({ headroomTokens: 4000 })
  const before = live.fiber
  await live.update({ headroomTokens: 1024, thresholdRatio: 0.6 })
  expect(live.entry.fiber === before).toBe(true)
  const config = resolvedPolicy(live.entry.fiber!.ctx.get('compaction') as BasicCompactionEngine)
  expect((config as LiveBasicCompactionConfig).headroomTokens?.get()).toBe(1024)
  expect((config as LiveBasicCompactionConfig).thresholdRatio?.get()).toBe(0.6)
})

it('rejects a stale policy at the next read instead of mispricing pressure', async () => {
  const { live } = await boot({ retainTokens: 500 })
  await expect(live.update({ retainTokens: -1 })).rejects.toThrow()
})
