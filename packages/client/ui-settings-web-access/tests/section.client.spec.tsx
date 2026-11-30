// @vitest-environment jsdom
/** The Web access page: both staged cards, their read-only and unavailable states, and their actions. */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bindSnapshotSelector } from '@deepseek-ai/dsh-client-test-runtime'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { SettingsFieldState, SettingsFormShell } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { WebAccessSection, type WebAccessSectionProps } from '../src/client/WebAccessSection.tsx'
import type { AccessSettingsCardState, WebAccessFace } from '../src/client/access-settings.ts'
import { en } from '../src/client/locales.ts'

afterEach(cleanup)

const t = (key: keyof typeof en, params?: Record<string, string>): string =>
  en[key].replaceAll(/\{(\w+)\}/g, (match, name: string) => params?.[name] ?? match)

const settled: SettingsFormShell = { available: true, writable: true, dirty: false, invalid: false, saving: false, failed: false }

function field(text: string, rest: Partial<SettingsFieldState> = {}): SettingsFieldState {
  return { text, overridden: false, invalid: false, ...rest }
}

function card(shell: Partial<SettingsFormShell> = {}, edit: Partial<SettingsFieldState> = {}): AccessSettingsCardState {
  return { shell: { ...settled, ...shell }, field: field('https://app.example/', edit) }
}

function asProps(value: object): WebAccessSectionProps { return value as WebAccessSectionProps }

function renderPage(
  advertised: AccessSettingsCardState = card(),
  trusted: AccessSettingsCardState = { shell: settled, field: field('app.example') },
) {
  const face = {
    editAdvertisedUrl: vi.fn(), resetAdvertisedUrl: vi.fn(), saveAdvertisedUrl: vi.fn(), discardAdvertisedUrl: vi.fn(),
    editTrustedHosts: vi.fn(), resetTrustedHosts: vi.fn(), saveTrustedHosts: vi.fn(), discardTrustedHosts: vi.fn(),
  } satisfies Omit<WebAccessFace, 'hooks'>
  const hooks = {
    advertisedUrl: createSnapshotStore(advertised),
    trustedHosts: createSnapshotStore(trusted),
  }
  const props = asProps({
    close: vi.fn(), t, ...face, hooks,
    useAdvertisedUrl: bindSnapshotSelector(hooks.advertisedUrl),
    useTrustedHosts: bindSnapshotSelector(hooks.trustedHosts),
  })
  render(<WebAccessSection {...props} />)
  return face
}

describe('WebAccessSection', () => {
  it('renders both cards with their effective values and explanation', () => {
    renderPage()

    expect(screen.getByText(en.title)).toBeTruthy()
    expect(screen.getByRole('textbox', { name: en.advertisedUrlLabel })).toHaveProperty('value', 'https://app.example/')
    expect(screen.getByRole('textbox', { name: en.trustedHostsLabel })).toHaveProperty('value', 'app.example')
    expect(screen.getByText(en.appliesNote)).toBeTruthy()
  })

  it('stages an edit instead of writing it, and saves the card the user asked for', () => {
    const face = renderPage(card(settled, { overridden: true }), {
      shell: { ...settled, dirty: true },
      field: field('app.example', { overridden: true }),
    })

    fireEvent.change(screen.getByRole('textbox', { name: en.advertisedUrlLabel }), { target: { value: 'https://new.example/' } })
    expect(face.editAdvertisedUrl).toHaveBeenCalledWith('https://new.example/')

    const saves = screen.getAllByRole('button', { name: en.save })
    fireEvent.click(saves[1]!)
    expect(face.saveTrustedHosts).toHaveBeenCalledOnce()
    expect(face.saveAdvertisedUrl).not.toHaveBeenCalled()
  })

  it('offers a reset for an overridden field only', () => {
    const face = renderPage(card(settled, { overridden: true }))

    expect(screen.getAllByText(en.overridden)).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: en.reset }))
    expect(face.resetAdvertisedUrl).toHaveBeenCalledOnce()
  })

  it('blocks the save for an invalid draft and explains the accepted form', () => {
    renderPage(card({ dirty: true, invalid: true }, { invalid: true }))

    expect(screen.getAllByRole('button', { name: en.save })[0]).toHaveProperty('disabled', true)
    expect(screen.getByText(en.invalidUrl)).toBeTruthy()
  })

  it('says the deployment is read-only and disables both fields', () => {
    renderPage(card({ writable: false }), { shell: { ...settled, writable: false }, field: field('') })

    expect(screen.getAllByRole('status').map(node => node.textContent)).toEqual([en.readOnly, en.readOnly])
    expect(screen.getByRole('textbox', { name: en.advertisedUrlLabel })).toHaveProperty('disabled', true)
  })

  it('says the namespaces are not served in place of each form', () => {
    renderPage(card({ available: false }), { shell: { ...settled, available: false }, field: field('') })

    expect(screen.getAllByRole('status').map(node => node.textContent)).toEqual([en.unavailable, en.unavailable])
    expect(screen.queryByRole('textbox', { name: en.advertisedUrlLabel })).toBeNull()
  })

  it('drops staged edits when it leaves the page', () => {
    const face = renderPage(card({ dirty: true }))

    cleanup()

    expect(face.discardAdvertisedUrl).toHaveBeenCalledOnce()
  })
})
