/** Expandable model-policy rows attached to each provider card in Settings → Models. */

import { useCallback } from 'react'
import type { ReactNode } from 'react'
import { IconChevronDownOutlineRegular, IconChevronRightOutlineRegular, IconPlusOutlineRegular, IconTrashOutlineRegular, SettingsValueField, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ProviderPoliciesOwnerProps } from '@deepseek-ai/dsh-client-ui-settings-models/client'
import type { CompactionModelPoliciesFace, CompactionModelPoliciesState, CompactionModelPolicyDraft, CompactionModelPolicyField } from './model-policy-controller.ts'
import type { CompactionSettingsLocaleKey } from './locales.ts'
import styles from './ModelPoliciesCard.module.css'

/** Props supplied by the Models page's provider-card extension slot. */
export type ModelPoliciesCardProps = PropsRuntime<'settings.models.provider-policies'>
  & PropsLocale<'settings.compaction'>
  & ProviderPoliciesOwnerProps
  & InjectFace<CompactionModelPoliciesFace>

type ModelPoliciesLocale = CompactionSettingsLocaleKey

/** The locale key naming one model-policy row's error; no error means the generic field message. */
function errorLabelOf(error: CompactionModelPolicyDraft['error']): CompactionSettingsLocaleKey {
  if (error === 'modelRequired') return 'modelPolicyModelRequired'
  if (error === 'duplicatePolicy') return 'modelPolicyDuplicate'
  if (error === 'invalidPolicy') return 'modelPolicyInvalid'
  return 'invalidNumber'
}

/** Props of the per-model seat rendered inside one expanded model row. */
export interface ModelPolicyFieldsProps {
  /** The model id whose row hosts this seat. */
  model: string
  /** Shared state and actions; the host row already knows its provider. */
  usePolicies: ModelPoliciesCardProps['usePolicies']
  t: ModelPoliciesCardProps['t']
  /** Field-level actions; the provider-scoped save/discard/reset stay on the provider card. */
  actions: Pick<CompactionModelPoliciesFace, 'edit' | 'resetField' | 'add'>
  writable: boolean
  ready: boolean
}

/**
 * One model's compaction-policy fields inside its expanded row: the row owns
 * the model id, so no picker is shown — an absent override stages one whose
 * save writes it, and a reset returns the row to inheritance.
 */
export function ModelPolicyFields(
  { model, provider, providerName, usePolicies, t, actions, writable, ready }: ModelPolicyFieldsProps & ProviderPoliciesOwnerProps,
): ReactNode {
  const state = usePolicies(snapshot => snapshot)
  const row = state.rows.find(candidate => candidate.provider === provider && candidate.model === model)
  const { edit, resetField } = actions
  const saving = state.savingProviders.includes(provider)
  const failed = state.failedProviders.includes(provider)
  const editField = useCallback((key: number, field: CompactionModelPolicyField) => (text: string): void => {
    edit(provider, key, field, text)
  }, [edit, provider])
  const resetRowField = useCallback((key: number, field: CompactionModelPolicyField) => (): void => {
    resetField(provider, key, field)
  }, [provider, resetField])
  if (row === undefined) {
    // No policy exists for this model yet: stage one on first interaction
    // instead of rendering nothing, so the row's seat is always usable.
    return (
      <div className={styles['section']} data-model-policy-fields>
        <button
          type="button"
          className={styles['add']}
          disabled={!ready || !state.writable || saving}
          onClick={() => { actions.add(provider, model) }}
          data-testid="stage-model-policy"
        >
          <IconPlusOutlineRegular size={14} />{t('modelPolicyAdd')}
        </button>
      </div>
    )
  }
  return (
    <div className={styles['section']} data-model-policy-fields>
      <fieldset className={styles['policyFields']}>
        <legend>{`${providerName} · ${model} · ${t('modelPoliciesTitle')}`}</legend>
        {renderNumberField(row, 'thresholdRatio', t, editField, resetRowField, writable, saving, 0, providerName, model)}
        {renderNumberField(row, 'headroomTokens', t, editField, resetRowField, writable, saving, 0, providerName, model)}
        {renderNumberField(row, 'retainRatio', t, editField, resetRowField, writable, saving, 0, providerName, model)}
        {renderNumberField(row, 'retainTokens', t, editField, resetRowField, writable, saving, 0, providerName, model)}
        {renderNumberField(row, 'maxTokens', t, editField, resetRowField, writable, saving, 0, providerName, model)}
        {renderNumberField(row, 'compactionRetries', t, editField, resetRowField, writable, saving, 0, providerName, model)}
        {renderNumberField(row, 'maxOverflowRetries', t, editField, resetRowField, writable, saving, 0, providerName, model)}
        <label className={styles['field']}>
          <span>{t('modelPolicySummaryProvider')}</span>
          {row.fieldOverrides.includes('summarizationProvider')
            ? <button type="button" className={styles['fieldReset']} disabled={!ready || saving}
              onClick={() => { resetField(provider, row.key, 'summarizationProvider') }}>{t('modelPolicyFieldReset')}</button>
            : null}
          <input aria-label={`${providerName} · ${model} · ${t('modelPolicySummaryProvider')}`} value={row.summarizationProvider} disabled={!ready || saving}
            onChange={(event) => { edit(provider, row.key, 'summarizationProvider', event.target.value) }} />
        </label>
        <label className={styles['field']}>
          <span>{t('modelPolicySummaryModel')}</span>
          {row.fieldOverrides.includes('summarizationModel')
            ? <button type="button" className={styles['fieldReset']} disabled={!ready || saving}
              onClick={() => { resetField(provider, row.key, 'summarizationModel') }}>{t('modelPolicyFieldReset')}</button>
            : null}
          <input aria-label={`${providerName} · ${model} · ${t('modelPolicySummaryModel')}`} value={row.summarizationModel} disabled={!ready || saving}
            onChange={(event) => { edit(provider, row.key, 'summarizationModel', event.target.value) }} />
        </label>
      </fieldset>
      {failed ? <p className={styles['error']} role="alert">{t('modelPolicySaveFailed')}</p> : null}
    </div>
  )
}

/** One provider's expandable per-model compaction policy editor. */
export function ModelPoliciesCard(props: ModelPoliciesCardProps): ReactNode {
  const { provider, models, t, add, edit, resetField, toggle, remove, save, discard, reset } = props
  const state = props.usePolicies(snapshot => snapshot)
  const providerRows = state.rows.filter(row => row.provider === provider)
  const { providerName } = props
  // A model-scoped occurrence renders just that model's fields inside its
  // expanded row; the provider-level card below keeps its own picker.
  if (props.model !== undefined) {
    return (
      <ModelPolicyFields
        {...props}
        model={props.model}
        actions={{ edit, resetField, add }}
        writable={state.writable}
        ready={state.ready}
      />
    )
  }
  const dirty = state.dirtyProviders.includes(provider)
  const invalid = state.invalidProviders.includes(provider)
  const saving = state.savingProviders.includes(provider)
  const failed = state.failedProviders.includes(provider)
  const overridden = state.overriddenProviders.includes(provider)
  const addModel = useCallback((): void => {
    /* v8 ignore next -- the add button never renders while provider is empty */
    if (provider !== '') add(provider)
  }, [add, provider])
  const editRow = useCallback((key: number, field: CompactionModelPolicyField) => (text: string): void => {
    edit(provider, key, field, text)
  }, [edit, provider])
  const resetRowField = useCallback((key: number, field: CompactionModelPolicyField) => (): void => {
    resetField(provider, key, field)
  }, [provider, resetField])
  const resetRoute = useCallback((): void => { reset(provider) }, [reset, provider])
  const saveRoute = useCallback((): void => { save(provider) }, [save, provider])
  const discardRoute = useCallback((): void => { discard(provider) }, [discard, provider])

  if (provider === '') return null
  return (
    <section className={styles['section']} aria-label={t('modelPoliciesTitle')}>
      <div className={styles['header']}>
        <div className={styles['headerCopy']}>
          <h3 className={styles['title']}>{t('modelPoliciesTitle')}</h3>
          <p className={styles['description']}>{t('modelPoliciesHint')}</p>
        </div>
        <button type="button" className={styles['add']} disabled={!state.ready || !state.writable || saving} onClick={addModel}>
          <IconPlusOutlineRegular size={14} />{t('modelPolicyAdd')}
        </button>
      </div>
      {providerRows.length === 0
        ? <p className={styles['empty']}>{t('modelPoliciesEmpty')}</p>
        : (
          <ul className={styles['rows']}>
            {providerRows.map((row, position) => (
              <li className={styles['row']} key={row.key}>
                <div className={styles['rowHeader']}>
                  <button
                    type="button"
                    className={styles['disclosure']}
                    aria-expanded={row.open}
                    aria-label={`${row.open ? t('modelPolicyCollapse') : t('modelPolicyExpand')} ${row.model || t('modelPolicyNew')}`}
                    onClick={() => { toggle(provider, row.key) }}
                  >
                    {row.open ? <IconChevronDownOutlineRegular size={14} /> : <IconChevronRightOutlineRegular size={14} />}
                    <span>{row.model || t('modelPolicyNew')}</span>
                  </button>
                  {row.overridden
                    ? <span className={styles['overridden']}>{t('modelPolicyOverrideCount').replace('{count}', String(row.fieldOverrides.length))}</span>
                    : null}
                  {row.error !== undefined
                    && <span className={styles['rowError']} role="alert">{t(errorLabelOf(row.error))}</span>}
                  <Tooltip label={t('modelPolicyRemove')} portal>
                    <button
                      type="button"
                      className={styles['remove']}
                      disabled={!state.ready || !state.writable || saving || (!row.overridden && row.composition)}
                      aria-label={`${t('modelPolicyRemove')} ${row.model || t('modelPolicyNew')}`}
                      onClick={() => { remove(provider, row.key) }}
                    ><IconTrashOutlineRegular size={14} /></button>
                  </Tooltip>
                </div>
                {row.open && (
                  <div className={styles['fields']}>
                    <fieldset className={styles['policyFields']}>
                      <legend>{`${providerName} · ${row.model || t('modelPolicyNew')}`}</legend>
                      <label className={styles['field']}>
                        <span>{t('modelPolicyModel')}</span>
                        <input
                          list={`${provider}-compaction-models`}
                          aria-label={`${providerName} · ${row.model || t('modelPolicyNew')} · ${t('modelPolicyModel')}`}
                          value={row.model}
                          disabled={!state.ready || !state.writable || saving}
                          onChange={(event) => { edit(provider, row.key, 'model', event.target.value) }}
                        />
                        <datalist id={`${provider}-compaction-models`}>
                          {models.map(model => <option key={model.id} value={model.id}>{model.name}</option>)}
                        </datalist>
                      </label>
                      {renderNumberField(row, 'thresholdRatio', t, editRow, resetRowField, state.writable, saving, position, providerName, row.model)}
                      {renderNumberField(row, 'headroomTokens', t, editRow, resetRowField, state.writable, saving, position, providerName, row.model)}
                      {renderNumberField(row, 'retainRatio', t, editRow, resetRowField, state.writable, saving, position, providerName, row.model)}
                      {renderNumberField(row, 'retainTokens', t, editRow, resetRowField, state.writable, saving, position, providerName, row.model)}
                      {renderNumberField(row, 'maxTokens', t, editRow, resetRowField, state.writable, saving, position, providerName, row.model)}
                      {renderNumberField(row, 'compactionRetries', t, editRow, resetRowField, state.writable, saving, position, providerName, row.model)}
                      {renderNumberField(row, 'maxOverflowRetries', t, editRow, resetRowField, state.writable, saving, position, providerName, row.model)}
                      <label className={styles['field']}>
                        <span>{t('modelPolicySummaryProvider')}</span>
                        {row.fieldOverrides.includes('summarizationProvider')
                          ? <button type="button" className={styles['fieldReset']} disabled={!state.ready || !state.writable || saving}
                            onClick={() => { resetField(provider, row.key, 'summarizationProvider') }}>{t('modelPolicyFieldReset')}</button>
                          : null}
                        <input aria-label={`${providerName} · ${row.model} · ${t('modelPolicySummaryProvider')}`} value={row.summarizationProvider} disabled={!state.ready || !state.writable || saving}
                          onChange={(event) => { edit(provider, row.key, 'summarizationProvider', event.target.value) }} />
                      </label>
                      <label className={styles['field']}>
                        <span>{t('modelPolicySummaryModel')}</span>
                        {row.fieldOverrides.includes('summarizationModel')
                          ? <button type="button" className={styles['fieldReset']} disabled={!state.ready || !state.writable || saving}
                            onClick={() => { resetField(provider, row.key, 'summarizationModel') }}>{t('modelPolicyFieldReset')}</button>
                          : null}
                        <input aria-label={`${providerName} · ${row.model} · ${t('modelPolicySummaryModel')}`} value={row.summarizationModel} disabled={!state.ready || !state.writable || saving}
                          onChange={(event) => { edit(provider, row.key, 'summarizationModel', event.target.value) }} />
                      </label>
                    </fieldset>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      {failed ? <p className={styles['error']} role="alert">{t('modelPolicySaveFailed')}</p> : null}
      {dirty && (
        <div className={styles['actions']}>
          <button type="button" className={styles['reset']} disabled={!state.ready || !state.writable || saving || !overridden} onClick={resetRoute}>{t('modelPolicyReset')}</button>
          <span className={styles['spacer']} />
          <button type="button" className={styles['cancel']} disabled={!state.ready || saving} onClick={discardRoute}>{t('modelPolicyCancel')}</button>
          <button type="button" className={styles['save']} disabled={!state.writable || saving || invalid} onClick={saveRoute}>{saving ? t('modelPolicySaving') : t('modelPolicySave')}</button>
        </div>
      )}
      {!dirty && overridden && (
        <button type="button" className={styles['resetOnly']} disabled={!state.ready || !state.writable || saving} onClick={resetRoute}>{t('modelPolicyReset')}</button>
      )}
    </section>
  )
}

function renderNumberField(
  row: CompactionModelPoliciesState['rows'][number],
  field: 'thresholdRatio' | 'headroomTokens' | 'retainRatio' | 'retainTokens' | 'maxTokens' | 'compactionRetries' | 'maxOverflowRetries',
  t: (key: ModelPoliciesLocale) => string,
  edit: (key: number, field: CompactionModelPolicyField) => (text: string) => void,
  resetField: (key: number, field: CompactionModelPolicyField) => () => void,
  writable: boolean,
  saving: boolean,
  position: number,
  ownerName: string,
  modelName: string,
) {
  const fieldCopy: Record<typeof field, { labelKey: CompactionSettingsLocaleKey; hintKey: CompactionSettingsLocaleKey }> = {
    thresholdRatio: { labelKey: 'modelPolicyThreshold', hintKey: 'thresholdRatioHint' },
    headroomTokens: { labelKey: 'modelPolicyHeadroom', hintKey: 'headroomTokensHint' },
    retainRatio: { labelKey: 'modelPolicyRetainRatio', hintKey: 'retainRatioHint' },
    retainTokens: { labelKey: 'modelPolicyRetainTokens', hintKey: 'retainTokensHint' },
    maxTokens: { labelKey: 'modelPolicyMaxTokens', hintKey: 'maxTokensHint' },
    compactionRetries: { labelKey: 'modelPolicyPressureRetries', hintKey: 'compactionRetriesHint' },
    maxOverflowRetries: { labelKey: 'modelPolicyOverflowRetries', hintKey: 'maxOverflowRetriesHint' },
  }
  const copy = fieldCopy[field]
  const errorKey = errorLabelOf(row.error)
  const invalid = row.error === 'invalidPolicy' || row.error === 'duplicatePolicy'

  return (
    <SettingsValueField
      id={`compaction-policy-${row.provider}-${String(position)}-${field}`}
      label={`${ownerName} · ${modelName || t('modelPolicyNew')} · ${t(copy.labelKey)}`}
      hint={t(copy.hintKey)}
      overriddenLabel={t('modelPolicyOverridden')}
      resetLabel={t('modelPolicyFieldReset')}
      invalidLabel={t(errorKey)}
      numeric
      disabled={!writable || saving}
      text={row[field]}
      overridden={row.fieldOverrides.includes(field)}
      invalid={invalid}
      onEdit={edit(row.key, field)}
      onReset={resetField(row.key, field)}
    />
  )
}
