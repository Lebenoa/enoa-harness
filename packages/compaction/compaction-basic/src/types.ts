/**
 * Configuration vocabulary for the replay-aware basic compaction backend.
 *
 * @module @deepseek-ai/dsh-compaction-basic/types
 */

declare module '@deepseek-ai/dsh-llm/types' {
  interface LlmRequestPurposeMap {
    'compaction': true
  }
}

import type { LlmCallConfig } from '@deepseek-ai/dsh-llm'
import type { Volatile } from '@deepseek-ai/cosmokit'

/**
 * Policy fields shared by the default policy and exact model overrides. Each
 * top-level field is volatile so the Settings page can change it live;
 * per-read validation re-runs on every compaction decision.
 */
export interface CompactionPolicyConfig {
  /** Window fraction for pressure; capped at context window minus reserved output and `headroomTokens`. Defaults to `0.8`. */
  thresholdRatio?: number
  /** Additional pressure headroom beyond the routed output reservation. Non-negative integer; defaults to `65536`. */
  headroomTokens?: number
  /** Recent context retained as a fraction of context window minus reserved output tokens. Defaults to `0.16`. */
  retainRatio?: number
  /** Absolute recent-context budget; mutually exclusive with `retainRatio`. */
  retainTokens?: number
  /** Summary provider; set together with `summarizationModel`, or inherit the conversation target. */
  summarizationProvider?: string
  /** Summary model; set together with `summarizationProvider`, or inherit the conversation target. */
  summarizationModel?: string
  /** Provider generation cap for summarization. Defaults to the resolved `headroomTokens`; an explicit cap must be positive. */
  maxTokens?: number
  /** Extra attempts after the first compaction when pressure remains above threshold. Defaults to `1`. */
  compactionRetries?: number
  /** Maximum retries after canonical context overflow; `0` disables recovery. Defaults to `1`. */
  maxOverflowRetries?: number
}

/** Exact provider/model override merged over the default compaction policy. */
export interface ModelCompactPolicyConfig extends CompactionPolicyConfig {
  /** Registered provider route to match. */
  provider: string
  /** Exact routed model id to match within `provider`. */
  model: string
}

/**
 * The engine's live configuration: the resolved output of the Config schema
 * with every field wrapped in a stable reference the Loader updates in place
 * between steps. The schema materializes every key, including optional ones
 * absent from the raw input; `auto` is an ordinary field, so enabling or
 * disabling automatic listeners reloads the plugin. Direct construction, as in
 * tests, may instead pass a plain `BasicCompactionConfig`; every read resolves
 * whichever form it receives. Field docs live on `CompactionPolicyConfig`,
 * the input vocabulary this mirrors.
 */
export interface LiveBasicCompactionConfig {
  /** Window fraction for pressure; the reference form of `CompactionPolicyConfig.thresholdRatio`. */
  thresholdRatio: Volatile<number>
  /** Additional pressure headroom; the reference form of `CompactionPolicyConfig.headroomTokens`. */
  headroomTokens: Volatile<number>
  /** Retained-tail fraction; the reference form of `CompactionPolicyConfig.retainRatio`. */
  retainRatio: Volatile<number>
  /** Retained-tail token budget; the reference form of `CompactionPolicyConfig.retainTokens`. */
  retainTokens: Volatile<number>
  /** Summary provider; the reference form of `CompactionPolicyConfig.summarizationProvider`. */
  summarizationProvider: Volatile<string>
  /** Summary model; the reference form of `CompactionPolicyConfig.summarizationModel`. */
  summarizationModel: Volatile<string>
  /** Summary generation cap; the reference form of `CompactionPolicyConfig.maxTokens`. */
  maxTokens: Volatile<number>
  /** Post-compaction pressure retries; the reference form of `CompactionPolicyConfig.compactionRetries`. */
  compactionRetries: Volatile<number>
  /** Context-overflow recovery retries; the reference form of `CompactionPolicyConfig.maxOverflowRetries`. */
  maxOverflowRetries: Volatile<number>
  /** Exact provider/model overrides; the reference form of `BasicCompactionConfig.modelPolicies`. */
  modelPolicies: Volatile<ModelCompactPolicyConfig[]>
  /** Whether the automatic listeners run; enabling or disabling reloads the plugin. */
  auto: boolean
}

/** The engine's accepted constructor input: resolved references or a plain config. */
export type EngineCompactionConfig = LiveBasicCompactionConfig | BasicCompactionConfig

/** Basic compaction configuration with an optional exact-target policy table. */
export interface BasicCompactionConfig extends CompactionPolicyConfig {
  /** Exact provider/model overrides; duplicate targets fail plugin load. */
  modelPolicies?: ModelCompactPolicyConfig[]
  /** Enable automatic step-boundary pressure and overflow-recovery listeners. Defaults to `true`. */
  auto?: boolean
}

/** Exactly one validated retention form. */
export type ResolvedRetention =
  | { readonly retainRatio: number; readonly retainTokens?: never }
  | { readonly retainRatio?: never; readonly retainTokens: number }

/** Validated policy fields shared before and after exact-target matching. */
interface ResolvedPolicyFields {
  readonly thresholdRatio: number
  readonly headroomTokens: number
  readonly summarizationProvider: string
  readonly summarizationModel: string
  readonly maxTokens: number
  readonly compactionRetries: number
  readonly maxOverflowRetries: number
}

/** Validated immutable config whose target-specific defaults remain unresolved. */
export type ResolvedConfig = ResolvedPolicyFields & ResolvedRetention & {
  readonly modelPolicies: readonly Readonly<ModelCompactPolicyConfig>[]
  readonly auto: boolean
}

/** Fully merged policy for one routed conversation target, before capacity scaling. */
export type ResolvedTargetPolicy = ResolvedPolicyFields & ResolvedRetention & {
  readonly target: Pick<LlmCallConfig, 'provider' | 'model'>
}

/** One routed model's concrete pressure and retention budget. */
export type ResolvedCompactSpec = Omit<ResolvedTargetPolicy, 'retainRatio' | 'retainTokens' | 'headroomTokens'> & {
  /** Adapter-declared full window; token budgets below exclude reserved output tokens. */
  readonly contextWindow: number
  readonly thresholdTokens: number
  readonly retainTokens: number
}
