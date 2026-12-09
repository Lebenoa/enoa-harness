/** The compaction page's staged form over the `compaction-basic` settings namespace. */

import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import {
  SettingsFormModel, settingsNumberField,
  type SettingsFieldState, type SettingsFormActions, type SettingsFormScope, type SettingsFormShell,
} from '@deepseek-ai/dsh-client-ui-primitives/client'

/**
 * Namespace of the compaction backend's user-owned settings. Spelled here
 * rather than imported: a client package must not depend on a Host package.
 */
export const COMPACTION_NS = 'compaction-basic'

/**
 * The compaction fields this page edits. The Host section carries the
 * top-level policy only — the `modelPolicies` table stays a cordis.yml
 * composition concern and is deliberately not part of it.
 */
export interface CompactionSettings {
  /** Window fraction where pressure compaction begins. */
  thresholdRatio?: number
  /** Additional headroom beyond the routed output reservation. */
  headroomTokens?: number
  /** Recent conversation kept verbatim as a fraction of the message budget. */
  retainRatio?: number
  /** Recent conversation kept verbatim as an absolute token budget. */
  retainTokens?: number
  /** Provider generation cap for the auxiliary summary request. */
  maxTokens?: number
  /** Extra condensation attempts while pressure stays above the threshold. */
  compactionRetries?: number
  /** Extra attempts after a confirmed context-window overflow. */
  maxOverflowRetries?: number
}

/** What the compaction page renders. */
export interface CompactionCardState extends SettingsFormShell {
  /** Window fraction where pressure compaction begins. */
  thresholdRatio: SettingsFieldState
  /** Headroom beyond the routed output reservation. */
  headroomTokens: SettingsFieldState
  /** Verbatim-tail fraction; shown while no absolute budget is set. */
  retainRatio: SettingsFieldState
  /** Verbatim-tail token budget; shown while no fraction is set. */
  retainTokens: SettingsFieldState
  /** Summary request generation cap. */
  maxTokens: SettingsFieldState
  /** Post-compaction pressure retries. */
  compactionRetries: SettingsFieldState
  /** Context-overflow recovery retries. */
  maxOverflowRetries: SettingsFieldState
}

/** The registration-side face the compaction page's slot entry injects. */
export interface CompactionCardFace extends SettingsFormActions {
  hooks: {
    /** Page snapshot bound by the renderer as useCompactionCard. */
    compactionCard: SnapshotStore<CompactionCardState>
  }
}

/** Bridges the `compaction-basic` scope onto the page's staged form. */
export class CompactionCardController {
  private readonly form: SettingsFormModel<CompactionSettings>
  private readonly store: SnapshotStore<CompactionCardState>

  /** @param scope - the bound settings scope for the `compaction-basic` namespace. */
  constructor(scope: SettingsFormScope<CompactionSettings>) {
    this.form = new SettingsFormModel(scope, [
      settingsNumberField('thresholdRatio'),
      settingsNumberField('headroomTokens'),
      settingsNumberField('retainRatio'),
      settingsNumberField('retainTokens'),
      settingsNumberField('maxTokens'),
      settingsNumberField('compactionRetries'),
      settingsNumberField('maxOverflowRetries'),
    ])
    this.store = this.form.bind(() => this.projection())
  }

  private projection(): CompactionCardState {
    return {
      ...this.form.shell(),
      thresholdRatio: this.form.field('thresholdRatio'),
      headroomTokens: this.form.field('headroomTokens'),
      retainRatio: this.form.field('retainRatio'),
      retainTokens: this.form.field('retainTokens'),
      maxTokens: this.form.field('maxTokens'),
      compactionRetries: this.form.field('compactionRetries'),
      maxOverflowRetries: this.form.field('maxOverflowRetries'),
    }
  }

  /**
   * Build the face the page's slot registration injects.
   * @returns the page's snapshot and its form actions.
   */
  inject(): CompactionCardFace {
    return { hooks: { compactionCard: this.store }, ...this.form.actions() }
  }
  /** Release accepted-value subscriptions. */
  dispose(): void { this.form.dispose() }

}
