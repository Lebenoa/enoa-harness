/** The context compaction settings page: when older history is summarized. */

import { useCallback } from 'react'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { SettingsForm, SettingsValueField } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { formLabels } from './locales.ts'
import type { CompactionCardFace } from './compaction-card-controller.ts'

/** Props the renderer binds for the compaction page. */
export type CompactionCardProps =
  PropsRuntime<'plugins.item'>
  & PropsLocale<'settings.compaction'>
  & InjectFace<CompactionCardFace>

/**
 * Render the compaction one-liner or its settings form, as the Plugins page asks.
 * @param props - the view asked for, locale copy, the form snapshot, and its actions.
 * @returns the one-liner, or the form.
 */
export function CompactionCard(props: CompactionCardProps) {
  const { t, edit, resetField } = props
  const state = props.useCompactionCard(snapshot => snapshot)
  const editField = useCallback((field: string) => (text: string) => {
    edit(field, text)
  }, [edit])
  const reset = useCallback((field: string) => () => { resetField(field) }, [resetField])
  if (props.view === 'summary') return t('description')
  return (
    <SettingsForm labels={formLabels(t)} state={state} onSave={props.save} onDiscard={props.discard}>
      <SettingsValueField
        id="plugin-config-compaction-threshold-ratio"
        label={t('thresholdRatio')}
        hint={t('thresholdRatioHint')}
        overriddenLabel={t('overridden')}
        resetLabel={t('reset')}
        invalidLabel={t('invalidNumber')}
        numeric
        disabled={!state.writable}
        {...state.thresholdRatio}
        onEdit={editField('thresholdRatio')}
        onReset={reset('thresholdRatio')}
      />
      <SettingsValueField
        id="plugin-config-compaction-headroom"
        label={t('headroomTokens')}
        hint={t('headroomTokensHint')}
        overriddenLabel={t('overridden')}
        resetLabel={t('reset')}
        invalidLabel={t('invalidNumber')}
        numeric
        disabled={!state.writable}
        {...state.headroomTokens}
        onEdit={editField('headroomTokens')}
        onReset={reset('headroomTokens')}
      />
      <SettingsValueField
        id="plugin-config-compaction-retain-ratio"
        label={t('retainRatio')}
        hint={t('retainRatioHint')}
        overriddenLabel={t('overridden')}
        resetLabel={t('reset')}
        invalidLabel={t('invalidNumber')}
        numeric
        disabled={!state.writable}
        {...state.retainRatio}
        onEdit={editField('retainRatio')}
        onReset={reset('retainRatio')}
      />
      <SettingsValueField
        id="plugin-config-compaction-retain-tokens"
        label={t('retainTokens')}
        hint={t('retainTokensHint')}
        overriddenLabel={t('overridden')}
        resetLabel={t('reset')}
        invalidLabel={t('invalidNumber')}
        numeric
        disabled={!state.writable}
        {...state.retainTokens}
        onEdit={editField('retainTokens')}
        onReset={reset('retainTokens')}
      />
      <SettingsValueField
        id="plugin-config-compaction-max-tokens"
        label={t('maxTokens')}
        hint={t('maxTokensHint')}
        overriddenLabel={t('overridden')}
        resetLabel={t('reset')}
        invalidLabel={t('invalidNumber')}
        numeric
        disabled={!state.writable}
        {...state.maxTokens}
        onEdit={editField('maxTokens')}
        onReset={reset('maxTokens')}
      />
      <SettingsValueField
        id="plugin-config-compaction-compaction-retries"
        label={t('compactionRetries')}
        hint={t('compactionRetriesHint')}
        overriddenLabel={t('overridden')}
        resetLabel={t('reset')}
        invalidLabel={t('invalidNumber')}
        numeric
        disabled={!state.writable}
        {...state.compactionRetries}
        onEdit={editField('compactionRetries')}
        onReset={reset('compactionRetries')}
      />
      <SettingsValueField
        id="plugin-config-compaction-overflow-retries"
        label={t('maxOverflowRetries')}
        hint={t('maxOverflowRetriesHint')}
        overriddenLabel={t('overridden')}
        resetLabel={t('reset')}
        invalidLabel={t('invalidNumber')}
        numeric
        disabled={!state.writable}
        {...state.maxOverflowRetries}
        onEdit={editField('maxOverflowRetries')}
        onReset={reset('maxOverflowRetries')}
      />
    </SettingsForm>
  )
}
