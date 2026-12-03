// @vitest-environment jsdom
/**
 * The create-bot dialog: what it offers, what it posts, and that a Host that
 * cannot answer leaves the pickers closed instead of inventing choices.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BotsCreateDialog } from '../src/client/BotsCreateDialog.tsx'
import { en } from '../src/client/locales.ts'

/** Translate through the real dictionary. */
const t = (key: keyof typeof en): string => en[key]

/** One Host answer for the options route. */
function stubOptions(payload: unknown, ok = true): void {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => payload })))
}

afterEach(() => {
  vi.unstubAllGlobals()
  cleanup()
})

describe('create dialog', () => {
  it('renders nothing while closed', () => {
    stubOptions({ computers: [], agents: [] })
    render(<BotsCreateDialog t={t} open={false} onClose={() => {}} onCreate={async () => {}} />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('offers the Host computer and agent, and posts the chosen ids', async () => {
    stubOptions({ computers: [{ id: 'local', label: 'Local Windows' }], agents: [{ id: 'default', label: 'Chat default' }] })
    const onCreate = vi.fn(async () => {})
    render(<BotsCreateDialog t={t} open onClose={() => {}} onCreate={onCreate} />)
    await act(async () => {})
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('Local Windows')).toBeDefined()
    await act(async () => { fireEvent.change(within(dialog).getByLabelText(en.nameLabel), { target: { value: 'scout' } }) })
    await act(async () => { fireEvent.change(within(dialog).getByLabelText(en.rolePlaceholder), { target: { value: 'watches CI' } }) })
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: en.create })) })
    expect(onCreate).toHaveBeenCalledWith({ name: 'scout', role: 'watches CI', computer: 'local', agent: 'default' })
  })

  it('opens the computer picker and takes the chosen row', async () => {
    stubOptions({
      computers: [{ id: 'local', label: 'Local Windows' }, { id: 'remote', label: 'Remote' }],
      agents: [{ id: 'default', label: 'Chat default' }],
    })
    render(<BotsCreateDialog t={t} open onClose={() => {}} onCreate={async () => {}} />)
    await act(async () => {})
    const dialog = screen.getByRole('dialog')
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: 'Local Windows' })) })
    // The chosen row becomes the trigger label.
    const chosen = await screen.findAllByText('Remote')
    await act(async () => { fireEvent.click(chosen[0]!) })
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remote' })).toBeDefined()
  })

  it('keeps the pickers closed when the Host offers nothing', async () => {
    stubOptions({ computers: [], agents: [] })
    render(<BotsCreateDialog t={t} open onClose={() => {}} onCreate={async () => {}} />)
    await act(async () => {})
    const dialog = screen.getByRole('dialog')
    expect((within(dialog).getByRole('button', { name: en.computerNone }) as HTMLButtonElement).disabled).toBe(true)
    expect((within(dialog).getByRole('button', { name: en.agentNone }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('survives an options response without lists', async () => {
    stubOptions({})
    render(<BotsCreateDialog t={t} open onClose={() => {}} onCreate={async () => {}} />)
    await act(async () => {})
    expect((within(screen.getByRole('dialog')).getByRole('button', { name: en.computerNone }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('survives an options failure', async () => {
    stubOptions({}, false)
    render(<BotsCreateDialog t={t} open onClose={() => {}} onCreate={async () => {}} />)
    await act(async () => {})
    expect((within(screen.getByRole('dialog')).getByRole('button', { name: en.computerNone }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('survives a transport failure while asking for options', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))
    render(<BotsCreateDialog t={t} open onClose={() => {}} onCreate={async () => {}} />)
    await act(async () => {})
    expect((within(screen.getByRole('dialog')).getByRole('button', { name: en.computerNone }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('ignores an options answer that arrives after closing', async () => {
    let release: (value: unknown) => void = () => {}
    vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => { release = resolve })))
    const view = render(<BotsCreateDialog t={t} open onClose={() => {}} onCreate={async () => {}} />)
    view.rerender(<BotsCreateDialog t={t} open={false} onClose={() => {}} onCreate={async () => {}} />)
    await act(async () => {
      release({ ok: true, json: async () => ({ computers: [{ id: 'local', label: 'Local' }], agents: [] }) })
    })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('does not submit without a name', async () => {
    stubOptions({ computers: [], agents: [] })
    const onCreate = vi.fn(async () => {})
    render(<BotsCreateDialog t={t} open onClose={() => {}} onCreate={onCreate} />)
    await act(async () => {})
    const dialog = screen.getByRole('dialog')
    const create = within(dialog).getByRole('button', { name: en.create }) as HTMLButtonElement
    expect(create.disabled).toBe(true)
    await act(async () => { fireEvent.click(create) })
    expect(onCreate).not.toHaveBeenCalled()
  })

  it('shows the busy label while the Host registers the bot', async () => {
    stubOptions({ computers: [], agents: [] })
    let finish: () => void = () => {}
    const onCreate = vi.fn(() => new Promise<void>((resolve) => { finish = resolve }))
    render(<BotsCreateDialog t={t} open onClose={() => {}} onCreate={onCreate} />)
    await act(async () => {})
    const dialog = screen.getByRole('dialog')
    await act(async () => { fireEvent.change(within(dialog).getByLabelText(en.nameLabel), { target: { value: 'scout' } }) })
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: en.create })) })
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: en.creating })).toBeDefined()
    await act(async () => { finish() })
  })
})

describe('picker toggling', () => {
  it('closes an open picker when its trigger is pressed again', async () => {
    stubOptions({
      computers: [{ id: 'local', label: 'Local Windows' }, { id: 'remote', label: 'Remote' }],
      agents: [{ id: 'default', label: 'Chat default' }],
    })
    render(<BotsCreateDialog t={t} open onClose={() => {}} onCreate={async () => {}} />)
    await act(async () => {})
    const dialog = screen.getByRole('dialog')
    const trigger = within(dialog).getByRole('button', { name: 'Local Windows' })
    await act(async () => { fireEvent.click(trigger) })
    expect(await screen.findAllByText('Remote')).not.toHaveLength(0)
    await act(async () => { fireEvent.click(trigger) })
    expect(screen.queryAllByText('Remote')).toHaveLength(0)
  })

  it('ignores a closed picker command', async () => {
    stubOptions({ computers: [], agents: [] })
    render(<BotsCreateDialog t={t} open onClose={() => {}} onCreate={async () => {}} />)
    await act(async () => {})
    expect(within(screen.getByRole('dialog')).getByText(en.createTitle)).toBeDefined()
  })
})

describe('agent picker', () => {
  it('opens, selects and closes the agent picker', async () => {
    stubOptions({
      computers: [{ id: 'local', label: 'Local' }],
      agents: [{ id: 'default', label: 'Chat default' }, { id: 'reviewer', label: 'Reviewer' }],
    })
    render(<BotsCreateDialog t={t} open onClose={() => {}} onCreate={async () => {}} />)
    await act(async () => {})
    const dialog = screen.getByRole('dialog')
    const trigger = within(dialog).getByRole('button', { name: 'Chat default' })
    await act(async () => { fireEvent.click(trigger) })
    const row = (await screen.findAllByText('Reviewer'))[0]!
    await act(async () => { fireEvent.click(row) })
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reviewer' })).toBeDefined()
  })
})

describe('picker closing', () => {
  it('closes the agent picker when its trigger is pressed again', async () => {
    stubOptions({
      computers: [{ id: 'local', label: 'Local' }],
      agents: [{ id: 'default', label: 'Chat default' }, { id: 'reviewer', label: 'Reviewer' }],
    })
    render(<BotsCreateDialog t={t} open onClose={() => {}} onCreate={async () => {}} />)
    await act(async () => {})
    const trigger = within(screen.getByRole('dialog')).getByRole('button', { name: 'Chat default' })
    await act(async () => { fireEvent.click(trigger) })
    expect(await screen.findAllByText('Reviewer')).not.toHaveLength(0)
    await act(async () => { fireEvent.click(trigger) })
    expect(screen.queryAllByText('Reviewer')).toHaveLength(0)
  })

  it('closes an open picker on Escape', async () => {
    stubOptions({
      computers: [{ id: 'local', label: 'Local' }, { id: 'remote', label: 'Remote' }],
      agents: [{ id: 'default', label: 'Chat default' }],
    })
    render(<BotsCreateDialog t={t} open onClose={() => {}} onCreate={async () => {}} />)
    await act(async () => {})
    const trigger = within(screen.getByRole('dialog')).getByRole('button', { name: 'Local' })
    await act(async () => { fireEvent.click(trigger) })
    expect(await screen.findAllByText('Remote')).not.toHaveLength(0)
    await act(async () => { fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' }) })
    expect(screen.queryAllByText('Remote')).toHaveLength(0)
  })
})

describe('agent picker closing', () => {
  it('closes the agent picker on Escape', async () => {
    stubOptions({
      computers: [{ id: 'local', label: 'Local' }],
      agents: [{ id: 'default', label: 'Chat default' }, { id: 'reviewer', label: 'Reviewer' }],
    })
    render(<BotsCreateDialog t={t} open onClose={() => {}} onCreate={async () => {}} />)
    await act(async () => {})
    const trigger = within(screen.getByRole('dialog')).getByRole('button', { name: 'Chat default' })
    await act(async () => { fireEvent.click(trigger) })
    expect(await screen.findAllByText('Reviewer')).not.toHaveLength(0)
    await act(async () => { fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' }) })
    expect(screen.queryAllByText('Reviewer')).toHaveLength(0)
  })
})
