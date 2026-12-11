// @vitest-environment jsdom
/** The compaction page as the Plugins page renders it: its one-liner and its fields. */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bindSnapshotSelector } from '@deepseek-ai/dsh-client-test-runtime'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { SettingsFieldState, SettingsFormShell } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { CompactionCard, type CompactionCardProps } from '../src/client/CompactionCard.tsx'
import type { CompactionCardState } from '../src/client/compaction-card-controller.ts'
import { ModelPoliciesCard, type ModelPoliciesCardProps } from '../src/client/ModelPoliciesCard.tsx'
import type { CompactionModelPoliciesState } from '../src/client/model-policy-controller.ts'
import { en } from '../src/client/locales.ts'

afterEach(cleanup)

const t = (key: keyof typeof en) => en[key]

const settled: SettingsFormShell = { available: true, writable: true, dirty: false, invalid: false, saving: false, failed: false }

function field(text: string, rest: Partial<SettingsFieldState> = {}): SettingsFieldState {
  return { text, overridden: false, invalid: false, ...rest }
}

function renderCard(state: Partial<CompactionCardState> = {}, view: 'summary' | 'page' = 'page') {
  const store = createSnapshotStore<CompactionCardState>({
    ...settled,
    thresholdRatio: field('0.8'),
    headroomTokens: field('65536'),
    retainRatio: field('0.16'),
    retainTokens: field(''),
    maxTokens: field('65536'),
    compactionRetries: field('1'),
    maxOverflowRetries: field('1'),
    ...state,
  })
  const actions = { edit: vi.fn(), resetField: vi.fn(), save: vi.fn(), discard: vi.fn() }
  const props = { ...actions, view, t, useCompactionCard: bindSnapshotSelector(store) } as CompactionCardProps
  render(<CompactionCard {...props} />)
  return actions
}

describe('CompactionCard', () => {
  it('renders its one-liner alone in the summary view', () => {
    renderCard({}, 'summary')

    expect(document.body.textContent).toBe(en.description)
    expect(screen.queryByLabelText(en.headroomTokens)).toBeNull()
  })

  it('stages and saves the fields it owns', () => {
    const actions = renderCard({ dirty: true })

    fireEvent.change(screen.getByLabelText(en.headroomTokens), { target: { value: '16384' } })
    fireEvent.click(screen.getByRole('button', { name: en.save }))

    expect(actions.edit).toHaveBeenCalledWith('headroomTokens', '16384')
    expect(actions.save).toHaveBeenCalledOnce()
  })

  it('stages a reset for an overridden field', () => {
    const actions = renderCard({ headroomTokens: field('16384', { overridden: true }) })

    const resetButton = screen.getByLabelText(en.headroomTokens).closest('div')?.querySelector('button')
    fireEvent.click(resetButton!)

    expect(actions.resetField).toHaveBeenCalledWith('headroomTokens')
  })

  it('says the plugin is not loaded while its namespace is unavailable, and disables the fields while the document is read-only', () => {
    renderCard({ available: false })
    expect(screen.getByRole('status').textContent).toBe(en.unavailable)
    cleanup()

    renderCard({ writable: false })
    expect(screen.getByRole('status').textContent).toBe(en.readOnly)
    expect(screen.getByLabelText(en.thresholdRatio)).toHaveProperty('disabled', true)
    expect(screen.getByLabelText(en.maxOverflowRetries)).toHaveProperty('disabled', true)
  })
})

describe('ModelPoliciesCard', () => {
  function renderPolicies(state: Partial<CompactionModelPoliciesState> = {}) {
    const store = createSnapshotStore<CompactionModelPoliciesState>({
      ready: true,
      writable: true,
      rows: [],
      dirtyProviders: [],
      invalidProviders: [],
      savingProviders: [],
      failedProviders: [],
      overriddenProviders: [],
      ...state,
    })
    const actions = {
      add: vi.fn(), edit: vi.fn(), resetField: vi.fn(), toggle: vi.fn(), remove: vi.fn(), save: vi.fn(), discard: vi.fn(), reset: vi.fn(),
    }
    const provider = 'route-a'
    const models = [{ id: 'model-a', name: 'Model A' }]
    const props = {
      ...actions,
      provider,
      providerName: 'Route A',
      models,
      t,
      usePolicies: bindSnapshotSelector(store),
    } as ModelPoliciesCardProps
    render(<ModelPoliciesCard {...props} />)
    return actions
  }

  function renderModelFields(state: Partial<CompactionModelPoliciesState> = {}, model = 'model-a') {
    const store = createSnapshotStore<CompactionModelPoliciesState>({
      ready: true,
      writable: true,
      rows: [],
      dirtyProviders: [],
      invalidProviders: [],
      savingProviders: [],
      failedProviders: [],
      overriddenProviders: [],
      ...state,
    })
    const actions = { edit: vi.fn(), resetField: vi.fn(), add: vi.fn() }
    const props = {
      ...actions,
      provider: 'route-a',
      providerName: 'Route A',
      model,
      models: [{ id: model, name: 'Model A' }],
      t,
      usePolicies: bindSnapshotSelector(store),
    } as ModelPoliciesCardProps
    render(<ModelPoliciesCard {...props} />)
    return actions
  }

  it('adds a provider row and expands it into policy fields', () => {
    const actions = renderPolicies()
    fireEvent.click(screen.getByRole('button', { name: new RegExp(en.modelPolicyAdd) }))
    expect(actions.add).toHaveBeenCalledWith('route-a')
    cleanup()

    renderPolicies({
      rows: [{
        key: 11, provider: 'route-a', model: 'model-a', thresholdRatio: '', headroomTokens: '', retainRatio: '', retainTokens: '',
        summarizationProvider: '', summarizationModel: '', maxTokens: '', compactionRetries: '', maxOverflowRetries: '',
        overridden: false, fieldOverrides: [], composition: false, open: true,
      }],
    })
    expect(screen.getByLabelText(`Route A · model-a · ${en.modelPolicyModel}`)).toBeTruthy()
    expect(screen.getByLabelText(`Route A · model-a · ${en.modelPolicyThreshold}`)).toBeTruthy()
    expect(screen.getByLabelText(en.modelPolicySummaryProvider)).toBeTruthy()
  })

  it('disables edits for a read-only Host and keeps failed writes visible', () => {
    renderPolicies({
      writable: false,
      rows: [{
        key: 12, provider: 'route-a', model: 'model-a', thresholdRatio: '0.7', headroomTokens: '', retainRatio: '', retainTokens: '',
        summarizationProvider: '', summarizationModel: '', maxTokens: '', compactionRetries: '', maxOverflowRetries: '',
        overridden: true, fieldOverrides: ['thresholdRatio'], composition: false, open: true,
      }],
      dirtyProviders: ['route-a'],
      failedProviders: ['route-a'],
      overriddenProviders: ['route-a'],
    })
    expect(screen.getByLabelText(`Route A · model-a · ${en.modelPolicyModel}`)).toHaveProperty('disabled', true)
    expect(screen.getByRole('alert').textContent).toBe(en.modelPolicySaveFailed)
    expect(screen.getByRole('button', { name: en.modelPolicySave })).toHaveProperty('disabled', true)
  })

  it('renders nothing without a provider id', () => {
    const store = createSnapshotStore<CompactionModelPoliciesState>({
      ready: true, writable: true, rows: [], dirtyProviders: [], invalidProviders: [],
      savingProviders: [], failedProviders: [], overriddenProviders: [],
    })
    const props = {
      add: vi.fn(), edit: vi.fn(), resetField: vi.fn(), toggle: vi.fn(), remove: vi.fn(),
      save: vi.fn(), discard: vi.fn(), reset: vi.fn(),
      provider: '', providerName: '', models: [], t,
      usePolicies: bindSnapshotSelector(store),
    } as ModelPoliciesCardProps
    render(<ModelPoliciesCard {...props} />)
    expect(screen.queryByLabelText(en.modelPoliciesTitle)).toBeNull()
  })

  it('shows folded rows, override badges, and inline row errors', () => {
    const actions = renderPolicies({
      rows: [
        {
          key: 21, provider: 'route-a', model: 'model-a', thresholdRatio: '0.7', headroomTokens: '', retainRatio: '', retainTokens: '',
          summarizationProvider: '', summarizationModel: '', maxTokens: '', compactionRetries: '', maxOverflowRetries: '',
          overridden: true, fieldOverrides: ['thresholdRatio'], composition: true, open: false,
        },
        {
          key: 22, provider: 'route-a', model: '', thresholdRatio: '', headroomTokens: '', retainRatio: '', retainTokens: '',
          summarizationProvider: '', summarizationModel: '', maxTokens: '', compactionRetries: '', maxOverflowRetries: '',
          overridden: false, fieldOverrides: [], composition: false, open: true,
          error: 'duplicatePolicy',
        },
      ],
    })
    expect(screen.getByLabelText(`${en.modelPolicyExpand} model-a`)).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toBe(en.modelPolicyDuplicate)
    expect(screen.getAllByLabelText(new RegExp(en.modelPolicyNew)).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByLabelText(`${en.modelPolicyRemove} ${en.modelPolicyNew}`))
    expect(actions.remove).toHaveBeenCalledWith('route-a', 22)
    fireEvent.click(screen.getByLabelText(`${en.modelPolicyExpand} model-a`))
    expect(actions.toggle).toHaveBeenCalledWith('route-a', 21)
    cleanup()

    renderPolicies({
      overriddenProviders: ['route-a'],
      rows: [{
        key: 21, provider: 'route-a', model: 'model-a', thresholdRatio: '0.7', headroomTokens: '', retainRatio: '', retainTokens: '',
        summarizationProvider: '', summarizationModel: '', maxTokens: '', compactionRetries: '', maxOverflowRetries: '',
        overridden: true, fieldOverrides: ['thresholdRatio'], composition: true, open: true,
      }],
    })
    expect(screen.getByLabelText(`Route A · model-a · ${en.modelPolicyThreshold}`)).toBeTruthy()
    expect(screen.getByLabelText(`${en.modelPolicyRemove} model-a`)).toHaveProperty('disabled', false)
  })

  it('stages summary resets and toggles inline policy fields', () => {
    const actions = renderPolicies({
      overriddenProviders: ['route-a'],
      rows: [{
        key: 31, provider: 'route-a', model: 'model-a', thresholdRatio: '', headroomTokens: '', retainRatio: '', retainTokens: '',
        summarizationProvider: 'maybe', summarizationModel: 'summarizer-a', maxTokens: '', compactionRetries: '', maxOverflowRetries: '',
        overridden: true, fieldOverrides: ['summarizationProvider', 'summarizationModel'], composition: false, open: true,
      }],
    })
    const resetSummary = screen.getAllByText(en.modelPolicyFieldReset, { selector: 'button' })
    expect(resetSummary).toHaveLength(2)
    fireEvent.click(resetSummary[0]!)
    expect(actions.resetField).toHaveBeenCalledWith('route-a', 31, 'summarizationProvider')
    fireEvent.change(screen.getByLabelText(`Route A · model-a · ${en.modelPolicySummaryProvider}`), { target: { value: 'other' } })
    expect(actions.edit).toHaveBeenCalledWith('route-a', 31, 'summarizationProvider', 'other')
    const resetOnly = screen.getByRole('button', { name: en.modelPolicyReset })
    expect(resetOnly).toHaveProperty('disabled', false)
    fireEvent.click(resetOnly)
    expect(actions.reset).toHaveBeenCalledWith('route-a')
  })

  it('reflects invalid drafts, saving state, and per-field inherited values', () => {
    renderPolicies({
      ready: true,
      invalidProviders: ['route-a'],
      savingProviders: ['route-a'],
      dirtyProviders: ['route-a'],
      rows: [{
        key: 41, provider: 'route-a', model: 'model-a', thresholdRatio: '0.8', headroomTokens: '', retainRatio: '', retainTokens: '',
        summarizationProvider: '', summarizationModel: '', maxTokens: '', compactionRetries: '', maxOverflowRetries: '',
        overridden: true, fieldOverrides: ['thresholdRatio'], composition: true, open: true,
        error: 'invalidPolicy',
      }],
    })
    const save = screen.getByRole('button', { name: en.modelPolicySaving })
    expect(save).toHaveProperty('disabled', true)
    const threshold = screen.getByLabelText(`Route A · model-a · ${en.modelPolicyThreshold}`)
    expect(threshold).toHaveProperty('disabled', true)
    expect(screen.getByRole('alert').textContent).toBe(en.modelPolicyInvalid)
    expect(screen.getByLabelText(`Route A · model-a · ${en.modelPolicyMaxTokens}`)).toBeTruthy()
  })

  it('drives the dirty action bar and the remaining inline edits', () => {
    const actions = renderPolicies({
      overriddenProviders: ['route-a'],
      dirtyProviders: ['route-a'],
      rows: [{
        key: 51, provider: 'route-a', model: 'model-a', thresholdRatio: '', headroomTokens: '', retainRatio: '', retainTokens: '',
        summarizationProvider: 'maybe', summarizationModel: 'summarizer-a', maxTokens: '', compactionRetries: '', maxOverflowRetries: '',
        overridden: true, fieldOverrides: ['summarizationProvider', 'summarizationModel'], composition: false, open: true,
        error: 'modelRequired',
      }],
    })
    expect(screen.getByRole('alert').textContent).toBe(en.modelPolicyModelRequired)
    fireEvent.change(screen.getByLabelText(`Route A · model-a · ${en.modelPolicyModel}`), { target: { value: 'model-b' } })
    expect(actions.edit).toHaveBeenCalledWith('route-a', 51, 'model', 'model-b')
    fireEvent.change(screen.getByLabelText(`Route A · model-a · ${en.modelPolicySummaryModel}`), { target: { value: 'other-summarizer' } })
    expect(actions.edit).toHaveBeenCalledWith('route-a', 51, 'summarizationModel', 'other-summarizer')
    const resetButtons = screen.getAllByText(en.modelPolicyFieldReset, { selector: 'button' })
    fireEvent.click(resetButtons[1]!)
    expect(actions.resetField).toHaveBeenCalledWith('route-a', 51, 'summarizationModel')
    fireEvent.click(screen.getByRole('button', { name: en.modelPolicyCancel }))
    expect(actions.discard).toHaveBeenCalledWith('route-a')
    fireEvent.click(screen.getByRole('button', { name: en.modelPolicySave }))
    expect(actions.save).toHaveBeenCalledWith('route-a')
  })

  it('disables the action-bar reset when the provider carries only a staged draft', () => {
    renderPolicies({
      dirtyProviders: ['route-a'],
      rows: [{
        key: 61, provider: 'route-a', model: '', thresholdRatio: '', headroomTokens: '', retainRatio: '', retainTokens: '',
        summarizationProvider: '', summarizationModel: '', maxTokens: '', compactionRetries: '', maxOverflowRetries: '',
        overridden: false, fieldOverrides: [], composition: false, open: true,
      }],
    })
    expect(screen.getByRole('button', { name: en.modelPolicyReset })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: en.modelPolicySave })).toHaveProperty('disabled', false)
  })

  it('stages numeric field edits and resets through the shared value field', () => {
    const actions = renderPolicies({
      overriddenProviders: ['route-a'],
      rows: [{
        key: 71, provider: 'route-a', model: 'model-a', thresholdRatio: '0.7', headroomTokens: '', retainRatio: '', retainTokens: '',
        summarizationProvider: '', summarizationModel: '', maxTokens: '', compactionRetries: '', maxOverflowRetries: '',
        overridden: true, fieldOverrides: ['thresholdRatio'], composition: false, open: true,
      }],
    })
    const threshold = screen.getByLabelText(`Route A · model-a · ${en.modelPolicyThreshold}`)
    fireEvent.change(threshold, { target: { value: '0.75' } })
    expect(actions.edit).toHaveBeenCalledWith('route-a', 71, 'thresholdRatio', '0.75')
    const resetButtons = screen.getAllByText(en.modelPolicyFieldReset, { selector: 'button' })
    fireEvent.click(resetButtons[0]!)
    expect(actions.resetField).toHaveBeenCalledWith('route-a', 71, 'thresholdRatio')
  })

  it('renders one model\'s fields in the model-scoped seat, without a picker', () => {
    renderModelFields({
      rows: [{
        key: 81, provider: 'route-a', model: 'model-a', thresholdRatio: '0.9', headroomTokens: '', retainRatio: '', retainTokens: '',
        summarizationProvider: '', summarizationModel: '', maxTokens: '', compactionRetries: '', maxOverflowRetries: '',
        overridden: true, fieldOverrides: ['thresholdRatio'], composition: false, open: true,
      }],
    })
    expect(screen.getByLabelText(`Route A · model-a · ${en.modelPolicyThreshold}`)).toBeTruthy()
    expect(screen.queryByLabelText(`Route A · model-a · ${en.modelPolicyModel}`)).toBeNull()
    expect(screen.queryByRole('button', { name: new RegExp(en.modelPolicyAdd) })).toBeNull()
    expect(screen.getByText(`Route A · model-a · ${en.modelPoliciesTitle}`)).toBeTruthy()
  })

  it('edits and resets fields through the model-scoped seat', () => {
    const actions = renderModelFields({
      rows: [{
        key: 82, provider: 'route-a', model: 'model-a', thresholdRatio: '0.9', headroomTokens: '', retainRatio: '', retainTokens: '',
        summarizationProvider: 'maybe', summarizationModel: 'summarizer-a', maxTokens: '', compactionRetries: '', maxOverflowRetries: '',
        overridden: true, fieldOverrides: ['thresholdRatio', 'summarizationProvider', 'summarizationModel'], composition: false, open: true,
      }],
    })
    fireEvent.change(screen.getByLabelText(`Route A · model-a · ${en.modelPolicyThreshold}`), { target: { value: '0.85' } })
    expect(actions.edit).toHaveBeenCalledWith('route-a', 82, 'thresholdRatio', '0.85')
    fireEvent.change(screen.getByLabelText(`Route A · model-a · ${en.modelPolicyHeadroom}`), { target: { value: '512' } })
    expect(actions.edit).toHaveBeenCalledWith('route-a', 82, 'headroomTokens', '512')
    fireEvent.change(screen.getByLabelText(`Route A · model-a · ${en.modelPolicySummaryProvider}`), { target: { value: 'other' } })
    expect(actions.edit).toHaveBeenCalledWith('route-a', 82, 'summarizationProvider', 'other')
    fireEvent.change(screen.getByLabelText(`Route A · model-a · ${en.modelPolicySummaryModel}`), { target: { value: 'other-summarizer' } })
    expect(actions.edit).toHaveBeenCalledWith('route-a', 82, 'summarizationModel', 'other-summarizer')
    const thresholdReset = screen.getAllByText(en.modelPolicyFieldReset, { selector: 'button' })
    expect(thresholdReset).toHaveLength(3)
    fireEvent.click(thresholdReset[0]!)
    expect(actions.resetField).toHaveBeenCalledWith('route-a', 82, 'thresholdRatio')
    fireEvent.click(thresholdReset[1]!)
    expect(actions.resetField).toHaveBeenCalledWith('route-a', 82, 'summarizationProvider')
    fireEvent.click(thresholdReset[2]!)
    expect(actions.resetField).toHaveBeenCalledWith('route-a', 82, 'summarizationModel')
  })

  it('offers to stage a policy for a model that has none yet', () => {
    const actions = renderModelFields({})
    const add = screen.getByRole('button', { name: new RegExp(en.modelPolicyAdd) })
    expect(add).toBeTruthy()
    fireEvent.click(add)
    expect(actions.add).toHaveBeenCalledWith('route-a', 'model-a')
  })

  it('shows the failed-write alert in the model-scoped seat', () => {
    renderModelFields({
      failedProviders: ['route-a'],
      rows: [{
        key: 83, provider: 'route-a', model: 'model-a', thresholdRatio: '', headroomTokens: '', retainRatio: '', retainTokens: '',
        summarizationProvider: '', summarizationModel: '', maxTokens: '', compactionRetries: '', maxOverflowRetries: '',
        overridden: false, fieldOverrides: [], composition: false, open: true,
      }],
    })
    expect(screen.getByRole('alert').textContent).toBe(en.modelPolicySaveFailed)
  })
})
