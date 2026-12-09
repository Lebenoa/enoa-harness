// @vitest-environment jsdom
/** The compaction page as the Plugins page renders it: its one-liner and its fields. */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bindSnapshotSelector } from '@deepseek-ai/dsh-client-test-runtime'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { SettingsFieldState, SettingsFormShell } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { CompactionCard, type CompactionCardProps } from '../src/client/CompactionCard.tsx'
import type { CompactionCardState } from '../src/client/compaction-card-controller.ts'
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
