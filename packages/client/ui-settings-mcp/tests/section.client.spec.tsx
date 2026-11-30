// @vitest-environment jsdom
/** The MCP page: server rows, their actions, the entry editor, and its empty and unavailable states. */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bindSnapshotSelector } from '@deepseek-ai/dsh-client-test-runtime'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { McpSettingsSection, type McpSettingsSectionProps } from '../src/client/McpSettingsSection.tsx'
import type { McpServerRow, McpSettingsFace, McpSettingsState } from '../src/client/mcp-settings-controller.ts'
import { en } from '../src/client/locales.ts'

afterEach(cleanup)

const t = (key: keyof typeof en, params?: Record<string, string>): string =>
  en[key].replaceAll(/\{(\w+)\}/g, (match, name: string) => params?.[name] ?? match)

/** One connected server with a remote endpoint, as the page lists it. */
const ROW: McpServerRow = {
  view: { name: 'docs', configured: true, status: { state: 'connected', toolCount: 3, connectedAt: 0 } },
  config: { transport: 'streamable-http', url: 'https://docs.example/mcp', enabled: true },
  enabled: true,
  removable: true,
}

function state(overrides: Partial<McpSettingsState> = {}): McpSettingsState {
  return {
    linked: true,
    servers: [ROW],
    busy: [],
    notices: new Map(),
    editorNotice: undefined,
    available: true,
    writable: true,
    ...overrides,
  }
}

function asProps(value: object): McpSettingsSectionProps { return value as McpSettingsSectionProps }

function renderPage(overrides: Partial<McpSettingsState> = {}) {
  const face = {
    restart: vi.fn(), probe: vi.fn(), toggle: vi.fn(), remove: vi.fn(), save: vi.fn(),
    dismissNotice: vi.fn(), dismissEditorNotice: vi.fn(),
  } satisfies Omit<McpSettingsFace, 'hooks'>
  const hooks = { mcp: createSnapshotStore(state(overrides)) }
  const props = asProps({
    close: vi.fn(), t, ...face, hooks, useMcp: bindSnapshotSelector(hooks.mcp),
  })
  render(<McpSettingsSection {...props} />)
  return face
}

describe('McpSettingsSection', () => {
  it('lists a server with its status, endpoint, and switch', () => {
    renderPage()

    expect(screen.getByText('docs')).toBeTruthy()
    expect(screen.getByText('Connected (3 tools)')).toBeTruthy()
    expect(screen.getByText('https://docs.example/mcp')).toBeTruthy()
    expect(screen.getByRole('switch', { name: 'Disable docs' }).getAttribute('aria-checked')).toBe('true')
  })

  it('restarts, tests, and toggles the named server', () => {
    const face = renderPage()

    fireEvent.click(screen.getByRole('button', { name: en.restart }))
    fireEvent.click(screen.getByRole('button', { name: en.test }))
    fireEvent.click(screen.getByRole('switch', { name: 'Disable docs' }))

    expect(face.restart).toHaveBeenCalledWith('docs')
    expect(face.probe).toHaveBeenCalledWith('docs')
    expect(face.toggle).toHaveBeenCalledWith('docs', false)
  })

  it('confirms a removal before asking the Host to remove the entry', () => {
    const face = renderPage()

    fireEvent.click(screen.getByRole('button', { name: en.remove }))
    expect(face.remove).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: en.confirm }))

    expect(face.remove).toHaveBeenCalledWith('docs')
  })

  it('edits the entry the user opened and saves the draft', () => {
    const face = renderPage()

    fireEvent.click(screen.getByRole('button', { name: en.edit }))
    expect(screen.getByLabelText(en.name)).toHaveProperty('value', 'docs')
    fireEvent.change(screen.getByLabelText(en.targetUrl), { target: { value: 'https://new.example/mcp' } })
    fireEvent.click(screen.getByRole('button', { name: en.save }))

    expect(face.save).toHaveBeenCalledWith({
      original: 'docs', name: 'docs', transport: 'streamable-http', target: 'https://new.example/mcp', args: [], enabled: true,
    })
  })

  it('adds a stdio server through the same editor', () => {
    const face = renderPage({ servers: [] })

    fireEvent.click(screen.getByRole('button', { name: en.add }))
    fireEvent.change(screen.getByLabelText(en.name), { target: { value: 'local' } })
    fireEvent.change(screen.getByLabelText(en.targetCommand), { target: { value: 'node' } })
    fireEvent.click(screen.getByRole('button', { name: en.save }))

    expect(face.save).toHaveBeenCalledWith({ name: 'local', transport: 'stdio', target: 'node', args: [], enabled: true })
  })

  it('edits stdio arguments as separate lines', () => {
    const face = renderPage({ servers: [{ ...ROW, config: { transport: 'stdio', command: 'node', args: ['server.js', '--fast'] } }] })

    fireEvent.click(screen.getByRole('button', { name: en.edit }))
    fireEvent.change(screen.getByLabelText(en.arguments), { target: { value: 'server.js\n--verbose' } })
    fireEvent.click(screen.getByRole('button', { name: en.save }))

    expect(face.save).toHaveBeenCalledWith({
      original: 'docs', name: 'docs', transport: 'stdio', target: 'node', args: ['server.js', '--verbose'], enabled: true,
    })
  })

  it('shows an operation notice and dismisses it', () => {
    const notice = { kind: 'ok' as const, key: 'tested' as const, detail: '2' }
    const face = renderPage({ notices: new Map([['docs', notice]]) })

    expect(screen.getByText('Connected; the server advertised 2 tools.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: en.cancel }))

    expect(face.dismissNotice).toHaveBeenCalledWith('docs')
  })

  it('shows the editor refusal and its empty, unavailable, and disconnected states', () => {
    renderPage({ editorNotice: { kind: 'error', key: 'invalidName' }, servers: [] })
    expect(screen.getByText(en.empty)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: en.add }))
    expect(screen.getByText(en.invalidName)).toBeTruthy()
  })

  it('says the page is unavailable while the manager form is not served', () => {
    renderPage({ available: false, servers: [] })

    expect(screen.getByText(en.unavailable)).toBeTruthy()
    expect(screen.getByRole('button', { name: en.add })).toHaveProperty('disabled', true)
  })

  it('reports a lost Host connection', () => {
    renderPage({ linked: false })

    expect(screen.getByRole('alert').textContent).toBe(en.linkedLost)
  })
})
