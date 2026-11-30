/** General Settings consent row for uploading feedback session logs. */
import { Switch } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { TelemetryRowState } from './telemetry-preference.ts'
import css from './TelemetryRow.module.css'

/** Registration-side data and actions for the consent row. */
export interface TelemetryRowInjected {
  hooks: { telemetry: SnapshotStore<TelemetryRowState> }
  setEnabled(enabled: boolean): void
}

/**
 * Render the telemetry consent toggle.
 * @param props - consent state, writer, and localized copy.
 * @returns the General Settings data-group row.
 */
export function TelemetryRow({ useTelemetry, setEnabled, t }:
  PropsRuntime<'settings.general.group.data.item'> & PropsLocale<'settings'> & InjectFace<TelemetryRowInjected>) {
  const state = useTelemetry(snapshot => snapshot)
  return <div className={css.row}>
    <div>
      <div className={css.title}>{t('telemetry.title')}</div>
      <div className={css.description}>{t('telemetry.description')}</div>
      {state.failed && <div role="alert">{t('telemetry.error')}</div>}
    </div>
    <Switch
      checked={state.enabled}
      disabled={!state.writable || state.saving}
      label={t('telemetry.title')}
      onChange={setEnabled}
    />
  </div>
}
