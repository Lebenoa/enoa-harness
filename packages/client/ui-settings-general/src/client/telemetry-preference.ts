/** Telemetry consent row state over the session-telemetry Config form. */
import type { ConfigForm, ConfigForms } from '@deepseek-ai/dsh-client-ui-settings/client'
import { createSnapshotStore, type SnapshotStore } from '@deepseek-ai/dsh-client-store'

/** Settings namespace owned by the session telemetry plugin. */
export const TELEMETRY_NAMESPACE = 'session-telemetry-otel'

/** The telemetry namespace's editable section. */
interface TelemetrySection {
  enabled?: boolean
}

/** What the row renders. */
export interface TelemetryRowState {
  /** Current consent; false keeps every feedback log local. */
  enabled: boolean
  /** Whether the Host document accepts writes. */
  writable: boolean
  /** Whether a write is crossing the wire. */
  saving: boolean
  /** Whether the last write was refused or failed. */
  failed: boolean
}

/** Owns the row's subscription and one write at a time. */
export class TelemetryPreference {
  /** Row state the component reads through `useTelemetry`. */
  readonly store: SnapshotStore<TelemetryRowState> = createSnapshotStore<TelemetryRowState>({
    enabled: false, writable: false, saving: false, failed: false,
  })

  private readonly form: ConfigForm<TelemetrySection>
  private readonly unsubscribe: () => void
  private disposed = false

  /** @param configForms - shared Settings forms resolved from the Host. */
  constructor(configForms: ConfigForms) {
    this.form = configForms.get<TelemetrySection>(TELEMETRY_NAMESPACE)
    this.unsubscribe = this.form.subscribe(() => { this.publish() })
    this.publish()
  }

  /** Stop observing the Host form. */
  dispose(): void {
    this.disposed = true
    this.unsubscribe()
  }

  /**
   * Write the consent field; the Host gates uploads on its live value.
   * @param enabled - whether feedback logs may be uploaded.
   */
  async setEnabled(enabled: boolean): Promise<void> {
    if (this.disposed) return
    this.store.update((state) => {
      state.saving = true
      state.failed = false
    })
    try {
      const accepted = await this.form.set('enabled', enabled)
      this.store.update((state) => {
        state.saving = false
        state.failed = !accepted
      })
      this.publish()
    } catch {
      this.store.update((state) => {
        state.saving = false
        state.failed = true
      })
    }
  }

  private publish(): void {
    const snapshot = this.form.getSnapshot()
    this.store.update((state) => {
      state.enabled = snapshot.value?.enabled === true
      state.writable = snapshot.writable
    })
  }
}
