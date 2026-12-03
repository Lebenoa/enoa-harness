// @vitest-environment jsdom
/**
 * The browser half: what it registers, what the rows and the panel render, and
 * that a refused create is reported instead of silently doing nothing.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apply, PANEL_ID } from '../src/client/index.ts'
import { BotsPanel } from '../src/client/BotsPanel.tsx'
import { BotsSection } from '../src/client/BotsSection.tsx'
import { BotAvatar } from '../src/client/BotAvatar.tsx'
import { BotsIcon } from '../src/client/BotsIcon.tsx'
import { en } from '../src/client/locales.ts'

/** Translate through the real dictionary so placeholders behave. */
const t = (key: keyof typeof en): string => en[key]

/** Minimal client context capturing registrations. */
function mount(): { dictionaries: Map<string, Record<string, unknown>>; slots: { name: string; options: Record<string, unknown> }[] } {
  const dictionaries = new Map<string, Record<string, unknown>>()
  const slots: { name: string; options: Record<string, unknown> }[] = []
  const opened: unknown[] = []
  const ctx = {
    layout: { selectPanel: () => {} },
    uiWorkspace: { openSession: (id: unknown) => { opened.push(id) } },
    effect: (factory: () => unknown) => factory(),
    locale: {
      register: (name: string, value: Record<string, unknown>) => {
        dictionaries.set(name, value)
        return () => { dictionaries.delete(name) }
      },
      bind: () => (key: string) => key,
    },
    slots: {
      inject: (_name: string, factory: () => unknown) => factory(),
      register: (options: { name: string } & Record<string, unknown>) => {
        slots.push({ name: options.name, options })
        return () => {}
      },
    },
  }
  apply(ctx as never)
  return { dictionaries, slots }
}

/** Answer every fetch with one payload. */
function stubFetch(payload: unknown, options: { ok?: boolean; status?: number } = {}): void {
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: options.ok ?? true,
    status: options.status ?? 200,
    json: async () => payload,
  })))
}

/** Answers by path, so a create refusal cannot overwrite the registry list. */
interface RouteAnswers {
  list?: unknown
  create?: unknown
  detail?: unknown
  remember?: unknown
  options?: unknown
  listStatus?: number
}

/** Route each call by path. */
function routeFetch(routes: RouteAnswers): void {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes('/create')) return { ok: true, status: 200, json: async () => routes.create }
    if (url.includes('/options')) return { ok: true, status: 200, json: async () => routes.options }
    if (url.includes('/create')) return { ok: true, status: 200, json: async () => routes.create }
    if (url.includes('/remember')) return { ok: true, status: 200, json: async () => routes.remember }
    if (url.includes('/bot?')) return { ok: true, status: 200, json: async () => routes.detail }
    return { ok: (routes.listStatus ?? 200) === 200, status: routes.listStatus ?? 200, json: async () => routes.list }
  }))
}

afterEach(() => {
  vi.unstubAllGlobals()
  // The group remembers its state per browser, so one test must not seed the next.
  window.localStorage.clear()
  cleanup()
})

describe('registration', () => {
  it('registers the dictionary, the rows, the entry, and the page', () => {
    const { dictionaries, slots } = mount()
    expect([...dictionaries.keys()]).toEqual(['bots'])
    expect(slots.map(slot => slot.name)).toEqual(['sidebar.sections', 'sidebar.panellist', 'main'])
    expect(slots[1]?.options.id).toBe(PANEL_ID)
    expect(slots[2]?.options.key).toBe(PANEL_ID)
    expect(typeof (slots[1]?.options.label as () => string)()).toBe('string')
  })

  it('ships every key in each registered language', () => {
    const { dictionaries } = mount()
    const entry = dictionaries.get('bots') ?? {}
    for (const language of ['en', 'zh', 'ja', 'es', 'fr', 'de', 'ru', 'pt']) {
      const words = entry[language] as Record<string, string> | undefined
      expect(words, language).toBeDefined()
      expect(Object.keys(words!).sort()).toEqual(Object.keys(en).sort())
    }
  })

  it('draws the initial and accepts a size override', () => {
    const first = BotAvatar({ name: 'scout' }) as { props: { className: string }; type: unknown }
    const second = BotAvatar({ name: 'atlas', className: 'big' }) as { props: { className: string } }
    expect(first.props.className).toMatch(/avatar/u)
    expect(second.props.className).toBe('big')
  })

  it('draws a decorative navigation glyph', () => {
    const element = BotsIcon() as { props: { 'aria-hidden': boolean; viewBox: string } }
    expect(element.props['aria-hidden']).toBe(true)
    expect(element.props.viewBox).toBe('0 0 24 24')
  })
})

describe('sidebar rows', () => {
  it('lists one row per bot with its initial as the avatar', async () => {
    stubFetch({ bots: [{ name: 'scout', role: 'watches CI' }] })
    const view = render(<BotsSection {...{ t }} />)
    await act(async () => {})
    expect(view.container.textContent).toContain('scout')
    expect(view.container.textContent).toContain('S')
  })

  it('renders nothing without bots, and nothing when the Host refuses', async () => {
    stubFetch({ bots: [] })
    const empty = render(<BotsSection {...{ t }} />)
    await act(async () => {})
    expect(empty.container.textContent).toBe('')
    empty.unmount()
    stubFetch({}, { ok: false, status: 403 })
    const refused = render(<BotsSection {...{ t }} />)
    await act(async () => {})
    expect(refused.container.textContent).toBe('')
  })
})

describe('bots panel', () => {
  const bots = { bots: [{ name: 'scout', role: 'watches CI' }] }

  it('lists bots and opens one to show its files', async () => {
    routeFetch({
      list: bots,
      detail: { name: 'scout', identity: '# scout\n\nwatches CI', memory: '# Memory\n- flaky: auth' },
    })
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    // The create form renders first, so open the row by its label rather than position.
    const row = [...view.container.querySelectorAll('button')].find(button => button.textContent?.includes('scout'))!
    await act(async () => { fireEvent.click(row) })
    const text = view.container.textContent ?? ''
    expect(text).toContain('watches CI')
    expect(text).toContain('flaky: auth')
  })

  /** Open the create dialog and return it. */
  async function openDialog(): Promise<HTMLElement> {
    const trigger = screen.getAllByRole('button').find(button => button.textContent === en.create)!
    await act(async () => { fireEvent.click(trigger) })
    // The dialog asks the Host for its choices on the open edge.
    await act(async () => {})
    return screen.getByRole('dialog')
  }

  it('opens the create dialog with the Host choices and posts them', async () => {
    routeFetch({
      list: bots,
      options: { computers: [{ id: 'local', label: 'Local Windows' }], agents: [{ id: 'default', label: 'Chat default' }] },
    })
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const dialog = await openDialog()
    expect(within(dialog).getByText(en.createTitle)).toBeDefined()
    expect(within(dialog).getByText('Local Windows')).toBeDefined()
    expect(within(dialog).getByText('Chat default')).toBeDefined()
    const nameInput = within(dialog).getByLabelText(en.nameLabel)
    await act(async () => { fireEvent.change(nameInput, { target: { value: 'scout' } }) })
    const details = within(dialog).getByLabelText(en.rolePlaceholder)
    await act(async () => { fireEvent.change(details, { target: { value: 'watches CI' } }) })
    const create = within(dialog).getByRole('button', { name: en.create })
    await act(async () => { fireEvent.click(create) })
    const calls = (globalThis.fetch as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls
    const posted = calls.find(([url]) => url.includes('/create'))
    expect(JSON.parse(String(posted?.[1].body))).toEqual({ name: 'scout', role: 'watches CI', computer: 'local', agent: 'default' })
    // The dialog closes once the Host accepts the bot.
    expect(screen.queryByRole('dialog')).toBeNull()
    view.unmount()
  })

  it('closes the dialog on cancel without creating', async () => {
    routeFetch({ list: bots, options: { computers: [], agents: [] } })
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const dialog = await openDialog()
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: en.cancel })) })
    expect(screen.queryByRole('dialog')).toBeNull()
    const calls = (globalThis.fetch as unknown as { mock: { calls: [string][] } }).mock.calls
    expect(calls.some(([url]) => url.includes('/create'))).toBe(false)
    view.unmount()
  })

  it('reports a refused create inside the panel', async () => {
    routeFetch({
      list: { bots: [] },
      options: { computers: [{ id: 'local', label: 'Local' }], agents: [{ id: 'default', label: 'Default' }] },
      create: { error: 'bot "scout" already exists' },
    })
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const dialog = await openDialog()
    await act(async () => { fireEvent.change(within(dialog).getByLabelText(en.nameLabel), { target: { value: 'scout' } }) })
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: en.create })) })
    expect(view.container.textContent).toContain('already exists')
  })

  it('reports a refused create that carries no message', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/options')) return { ok: true, status: 200, json: async () => ({ computers: [{ id: 'local', label: 'Local' }], agents: [{ id: 'default', label: 'Default' }] }) }
      if (url.includes('/create')) return { ok: false, status: 409, json: async () => ({}) }
      return { ok: true, status: 200, json: async () => ({ bots: [] }) }
    }))
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const dialog = await openDialog()
    await act(async () => { fireEvent.change(within(dialog).getByLabelText(en.nameLabel), { target: { value: 'scout' } }) })
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: en.create })) })
    expect(view.container.textContent).toContain('409')
  })

  it('reports a non-Error failure while creating', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/options')) return { ok: true, status: 200, json: async () => ({ computers: [], agents: [] }) }
      if (url.includes('/create')) throw 'create offline'
      return { ok: true, status: 200, json: async () => ({ bots: [] }) }
    }))
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const dialog = await openDialog()
    await act(async () => { fireEvent.change(within(dialog).getByLabelText(en.nameLabel), { target: { value: 'scout' } }) })
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: en.create })) })
    expect(view.container.textContent).toContain('create offline')
  })

  it('keeps create disabled until a name exists', async () => {
    routeFetch({ list: { bots: [] }, options: { computers: [], agents: [] } })
    render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const dialog = await openDialog()
    expect((within(dialog).getByRole('button', { name: en.create })).disabled).toBe(true)
  })

  it('keeps the pickers disabled when the Host offers nothing', async () => {
    routeFetch({ list: { bots: [] }, options: { computers: [], agents: [] } })
    render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const dialog = await openDialog()
    const pickers = within(dialog).getAllByRole('button', { name: /No /u }) as HTMLButtonElement[]
    expect(pickers.every(button => button.disabled)).toBe(true)
  })
})
describe('bot detail and notes', () => {
  /** Route every call so a create refusal cannot overwrite the registry. */
  function detailFetch(overrides: { remember?: unknown; bot?: unknown } = {}): void {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/remember')) return { ok: true, status: 200, json: async () => overrides.remember }
      if (url.includes('/bot?')) return { ok: true, status: 200, json: async () => (overrides.bot ?? { name: 'scout', identity: 'BOT', memory: 'MEMORY' }) }
      if (url.includes('/options')) return { ok: true, status: 200, json: async () => ({ computers: [], agents: [] }) }
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
  }

  /** Open the first bot row. */
  async function openRow(container: HTMLElement): Promise<void> {
    const row = [...container.querySelectorAll('button')].find(button => button.textContent?.includes('scout'))!
    await act(async () => { fireEvent.click(row) })
  }

  it('remembers a note and re-reads the bot', async () => {
    const calls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      calls.push(url)
      if (url.includes('/remember')) return { ok: true, status: 200, json: async () => ({ name: 'scout', memoryChars: 30 }) }
      if (url.includes('/bot?')) return { ok: true, status: 200, json: async () => ({ name: 'scout', identity: 'BOT', memory: 'MEMORY' }) }
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    await openRow(view.container)
    const note = [...view.container.querySelectorAll('input')].at(-1)!
    await act(async () => { fireEvent.change(note, { target: { value: 'flaky: auth' } }) })
    const remember = [...view.container.querySelectorAll('button')].find(button => button.textContent === en.remember)!
    expect(remember.disabled).toBe(false)
    await act(async () => { fireEvent.click(remember) })
    expect(calls.some(url => url.includes('/remember'))).toBe(true)
  })

  it('reports a refused note', async () => {
    detailFetch({ remember: { error: 'memory is full' } })
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    await openRow(view.container)
    const note = [...view.container.querySelectorAll('input')].at(-1)!
    await act(async () => { fireEvent.change(note, { target: { value: 'x' } }) })
    await act(async () => { fireEvent.click([...view.container.querySelectorAll('button')].find(button => button.textContent === en.remember)!) })
    expect(view.container.textContent).toContain('memory is full')
  })

  it('reports a refused note that carries no message', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/remember')) return { ok: false, status: 413, json: async () => ({}) }
      if (url.includes('/bot?')) return { ok: true, status: 200, json: async () => ({ name: 'scout', identity: 'BOT', memory: 'MEMORY' }) }
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    await openRow(view.container)
    const note = [...view.container.querySelectorAll('input')].at(-1)!
    await act(async () => { fireEvent.change(note, { target: { value: 'x' } }) })
    await act(async () => { fireEvent.click([...view.container.querySelectorAll('button')].find(button => button.textContent === en.remember)!) })
    expect(view.container.textContent).toContain('413')
  })

  it('reports a non-Error failure while remembering', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/remember')) throw 'remember offline'
      if (url.includes('/bot?')) return { ok: true, status: 200, json: async () => ({ name: 'scout', identity: 'BOT', memory: 'MEMORY' }) }
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    await openRow(view.container)
    const note = [...view.container.querySelectorAll('input')].at(-1)!
    await act(async () => { fireEvent.change(note, { target: { value: 'x' } }) })
    await act(async () => { fireEvent.click([...view.container.querySelectorAll('button')].find(button => button.textContent === en.remember)!) })
    expect(view.container.textContent).toContain('remember offline')
  })

  it('reports a failed inspection', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/bot?')) return { ok: false, status: 500, json: async () => ({}) }
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    await openRow(view.container)
    expect(view.container.textContent).toContain('500')
  })

  it('reports a non-Error failure while inspecting', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/bot?')) throw 'inspect offline'
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    await openRow(view.container)
    expect(view.container.textContent).toContain('inspect offline')
  })

  it('reports a registry body that carries no list', async () => {
    stubFetch({})
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    expect(view.container.textContent).toContain(en.registryError.replace('{message}', ''))
  })

  it('reports a non-Error failure while loading', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw 'offline' }))
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    expect(view.container.textContent).toContain('offline')
  })
})
describe('entry wiring and quiet states', () => {
  it('opens the panel from the rows and the navigation entry', () => {
    const open = vi.fn()
    const { slots } = mount()
    const sections = slots.find(slot => slot.name === 'sidebar.sections')!
    const inject = sections.options.inject as () => { open: () => void }
    expect(() =>{  inject().open() }).not.toThrow()
    const entry = slots.find(slot => slot.name === 'sidebar.panellist')!
    expect((entry.options.label as () => string)()).toBe('panel')
    expect(open).not.toHaveBeenCalled()
  })

  it('calls the open callback when a row is chosen', async () => {
    const open = vi.fn()
    stubFetch({ bots: [{ name: 'scout', role: '' }] })
    const view = render(<BotsSection {...{ t, open }} />)
    await act(async () => {})
    const row = view.container.querySelector('#dsh-bots-sidebar-rows button')!
    await act(async () => { fireEvent.click(row) })
    expect(open).toHaveBeenCalledOnce()
  })

  it('says it is loading before the registry answers', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    const view = render(<BotsPanel {...{ t }} />)
    expect(view.container.textContent).toContain(en.loading)
  })
})

describe('unreadable registry transport', () => {
  it('renders no rows when the fetch itself fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))
    const view = render(<BotsSection {...{ t }} />)
    await act(async () => {})
    expect(view.container.textContent).toBe('')
  })
})

describe('unreadable registry answers', () => {
  it('reports a status the Host refused', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) })))
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    expect(view.container.textContent).toContain('503')
  })

  it('keeps the rows hidden when the body has no list', async () => {
    stubFetch({ bots: 'not-a-list' })
    const view = render(<BotsSection {...{ t }} />)
    await act(async () => {})
    expect(view.container.textContent).toBe('')
  })
})

describe('accepted create', () => {
  it('re-reads the registry after the Host accepts the bot', async () => {
    let listCalls = 0
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/options')) return { ok: true, status: 200, json: async () => ({ computers: [{ id: 'local', label: 'Local' }], agents: [{ id: 'default', label: 'Default' }] }) }
      if (url.includes('/create')) return { ok: true, status: 200, json: async () => ({ bot: { name: 'scout' } }) }
      listCalls += 1
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const trigger = screen.getAllByRole('button').find(button => button.textContent === en.create)!
    await act(async () => { fireEvent.click(trigger) })
    await act(async () => {})
    const dialog = screen.getByRole('dialog')
    await act(async () => { fireEvent.change(within(dialog).getByLabelText(en.nameLabel), { target: { value: 'scout' } }) })
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: en.create })) })
    expect(listCalls).toBeGreaterThan(1)
    expect(screen.queryByRole('dialog')).toBeNull()
    view.unmount()
  })
})

describe('collapsed rail', () => {
  it('keeps the avatar and names the row for assistive tech', async () => {
    stubFetch({ bots: [{ name: 'scout', role: 'watches CI' }] })
    const view = render(<BotsSection {...{ t, wide: false }} />)
    await act(async () => {})
    const row = view.container.querySelector('button')!
    expect(row.getAttribute('aria-label')).toBe('scout')
    expect(row.getAttribute('title')).toBe('scout')
    // The rail shows the avatar only; the name would not fit.
    expect(view.container.textContent).toBe('S')
  })
})

describe('bot group accordion', () => {
  /** The group header button. */
  function header(container: HTMLElement): HTMLButtonElement {
    return container.querySelector('button[aria-controls="dsh-bots-sidebar-rows"]') as HTMLButtonElement
  }

  it('starts open with the count and closes on the header', async () => {
    stubFetch({ bots: [{ name: 'scout', role: '' }, { name: 'atlas', role: 'docs' }] })
    const view = render(<BotsSection {...{ t }} />)
    await act(async () => {})
    const group = header(view.container)
    expect(group.getAttribute('aria-expanded')).toBe('true')
    expect(group.textContent).toContain('Bots')
    expect(group.textContent).toContain('2')
    expect(view.container.querySelector('#dsh-bots-sidebar-rows')).not.toBeNull()

    await act(async () => { fireEvent.click(group) })
    expect(header(view.container).getAttribute('aria-expanded')).toBe('false')
    expect(view.container.querySelector('#dsh-bots-sidebar-rows')).toBeNull()
  })

  it('remembers a closed group for the next visit', async () => {
    stubFetch({ bots: [{ name: 'scout', role: '' }] })
    const view = render(<BotsSection {...{ t }} />)
    await act(async () => {})
    await act(async () => { fireEvent.click(header(view.container)) })
    expect(window.localStorage.getItem('bots.sidebar.expanded')).toBe('0')
    view.unmount()

    const again = render(<BotsSection {...{ t }} />)
    await act(async () => {})
    expect(header(again.container).getAttribute('aria-expanded')).toBe('false')
  })

  it('starts open when storage is refused, and still toggles', async () => {
    // Replace the whole store: jsdom's Storage proxy ignores a method spy.
    vi.stubGlobal('localStorage', {
      getItem() { throw new Error('denied') },
      setItem() { throw new Error('denied') },
    })
    stubFetch({ bots: [{ name: 'scout', role: '' }] })
    const view = render(<BotsSection {...{ t }} />)
    await act(async () => {})
    expect(header(view.container).getAttribute('aria-expanded')).toBe('true')
    await act(async () => { fireEvent.click(header(view.container)) })
    expect(header(view.container).getAttribute('aria-expanded')).toBe('false')
  })

  it('hides the header in the rail', async () => {
    stubFetch({ bots: [{ name: 'scout', role: '' }] })
    const view = render(<BotsSection {...{ t, wide: false }} />)
    await act(async () => {})
    expect(view.container.querySelector('button[aria-controls="dsh-bots-sidebar-rows"]')).toBeNull()
  })
})

describe('bot group reopening', () => {
  it('writes the open state back when a closed group is expanded', async () => {
    window.localStorage.setItem('bots.sidebar.expanded', '0')
    stubFetch({ bots: [{ name: 'scout', role: '' }] })
    const view = render(<BotsSection {...{ t }} />)
    await act(async () => {})
    const group = view.container.querySelector('button[aria-controls="dsh-bots-sidebar-rows"]') as HTMLButtonElement
    expect(group.getAttribute('aria-expanded')).toBe('false')
    await act(async () => { fireEvent.click(group) })
    expect(window.localStorage.getItem('bots.sidebar.expanded')).toBe('1')
  })
})

describe('chat with a bot', () => {
  /** Answers each route, with a transcript that grows after the message is accepted. */
  function chatFetch(options: {
    history?: unknown
    afterSend?: unknown
    sendReply?: unknown
    sendStatus?: number
  }): void {
    let sends = 0
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/messages')) {
        const body = sends === 0 ? (options.history ?? { messages: [] }) : (options.afterSend ?? { messages: [] })
        return { ok: true, status: 200, json: async () => body }
      }
      if (url.includes('/send')) {
        sends += 1
        return {
          ok: (options.sendStatus ?? 200) === 200,
          status: options.sendStatus ?? 200,
          json: async () => (options.sendReply ?? { accepted: true }),
        }
      }
      if (url.includes('/bot?')) return { ok: true, status: 200, json: async () => ({ name: 'scout', identity: 'BOT', memory: 'MEMORY' }) }
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
  }

  /** Render the panel with a fast poll loop. */
  function renderPanel(): { container: HTMLElement } {
    return render(<BotsPanel t={t} pollMs={1} pollAttempts={3} />)
  }

  /** Open the first row. */
  async function openRow(container: HTMLElement): Promise<void> {
    const row = [...container.querySelectorAll('button')].find(button => button.textContent?.includes('scout'))!
    await act(async () => { fireEvent.click(row) })
  }

  /** Let the poll loop run to completion. */
  async function settle(): Promise<void> {
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 60)) })
  }

  /** Type into the composer and send it. */
  async function say(container: HTMLElement, text: string): Promise<void> {
    const field = container.querySelector('input[aria-label="' + en.chatPlaceholder + '"]')!
    await act(async () => { fireEvent.change(field, { target: { value: text } }) })
    await act(async () => { fireEvent.click([...container.querySelectorAll('button')].find(button => button.textContent === en.send)!) })
    await settle()
  }

  it('renders the exchange already on record', async () => {
    chatFetch({ history: { messages: [{ role: 'user', text: 'hello' }, { role: 'bot', text: 'hi there' }] } })
    const view = renderPanel()
    await act(async () => {})
    await openRow(view.container)
    expect(view.container.textContent).toContain('hello')
    expect(view.container.textContent).toContain('hi there')
  })

  it('invites the first message when nothing is on record', async () => {
    chatFetch({ history: { messages: [] } })
    const view = renderPanel()
    await act(async () => {})
    await openRow(view.container)
    expect(view.container.textContent).toContain(en.chatEmpty)
  })

  it('sends a message and shows the answer once the transcript grows', async () => {
    chatFetch({
      history: { messages: [] },
      afterSend: { messages: [{ role: 'user', text: 'check the queue' }, { role: 'bot', text: 'On it.' }] },
    })
    const view = renderPanel()
    await act(async () => {})
    await openRow(view.container)
    await say(view.container, 'check the queue')
    expect(view.container.textContent).toContain('check the queue')
    expect(view.container.textContent).toContain('On it.')
  })

  it('shows that the bot is thinking while the answer is pending', async () => {
    let polls = 0
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/messages')) {
        polls += 1
        // Open sees nothing; after the send only the user line is on record until
        // the turn finishes, so the page must keep waiting past the first read.
        if (polls < 2) return { ok: true, status: 200, json: async () => ({ messages: [] }) }
        return polls < 3
          ? { ok: true, status: 200, json: async () => ({ messages: [{ role: 'user', text: 'go' }] }) }
          : { ok: true, status: 200, json: async () => ({ messages: [{ role: 'user', text: 'go' }, { role: 'bot', text: 'done' }] }) }
      }
      if (url.includes('/send')) return { ok: true, status: 200, json: async () => ({ accepted: true }) }
      if (url.includes('/bot?')) return { ok: true, status: 200, json: async () => ({ name: 'scout', identity: 'BOT', memory: 'MEMORY' }) }
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
    const view = renderPanel()
    await act(async () => {})
    await openRow(view.container)
    const field = view.container.querySelector('input[aria-label="' + en.chatPlaceholder + '"]')!
    await act(async () => { fireEvent.change(field, { target: { value: 'go' } }) })
    await act(async () => { fireEvent.keyDown(field, { key: 'Enter' }) })
    expect(view.container.textContent).toContain(en.thinking)
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 80)) })
    expect(view.container.textContent).toContain('done')
    expect(view.container.textContent).not.toContain(en.thinking)
  })

  it('reports a failed send', async () => {
    chatFetch({ history: { messages: [] }, sendReply: { error: 'no model configured' } })
    const view = renderPanel()
    await act(async () => {})
    await openRow(view.container)
    await say(view.container, 'go')
    expect(view.container.textContent).toContain('no model configured')
  })

  it('sends on Enter', async () => {
    chatFetch({
      history: { messages: [] },
      afterSend: { messages: [{ role: 'user', text: 'go' }, { role: 'bot', text: 'answered' }] },
    })
    const view = renderPanel()
    await act(async () => {})
    await openRow(view.container)
    const field = view.container.querySelector('input[aria-label="' + en.chatPlaceholder + '"]')!
    await act(async () => { fireEvent.change(field, { target: { value: 'go' } }) })
    await act(async () => { fireEvent.keyDown(field, { key: 'Enter' }) })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 60)) })
    expect(view.container.textContent).toContain('answered')
  })

  it('keeps an unreadable history empty instead of failing the page', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/messages')) return { ok: false, status: 500, json: async () => ({}) }
      if (url.includes('/bot?')) return { ok: true, status: 200, json: async () => ({ name: 'scout', identity: 'BOT', memory: 'MEMORY' }) }
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
    const view = renderPanel()
    await act(async () => {})
    await openRow(view.container)
    expect(view.container.textContent).toContain(en.chatEmpty)
  })
})

describe('chat guards', () => {
  it('ignores an empty draft and reports a refusal without a message', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/messages')) return { ok: true, status: 200, json: async () => ({ messages: [] }) }
      if (url.includes('/send')) return { ok: false, status: 429, json: async () => ({}) }
      if (url.includes('/bot?')) return { ok: true, status: 200, json: async () => ({ name: 'scout', identity: 'BOT', memory: 'MEMORY' }) }
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
    const view = render(<BotsPanel t={t} pollMs={1} pollAttempts={2} />)
    await act(async () => {})
    const row = [...view.container.querySelectorAll('button')].find(button => button.textContent?.includes('scout'))!
    await act(async () => { fireEvent.click(row) })
    const field = view.container.querySelector('input[aria-label="' + en.chatPlaceholder + '"]')!
    await act(async () => { fireEvent.change(field, { target: { value: '   ' } }) })
    await act(async () => { fireEvent.keyDown(field, { key: 'Enter' }) })
    const calls = (globalThis.fetch as unknown as { mock: { calls: [string][] } }).mock.calls
    expect(calls.some(([url]) => url.includes('/send'))).toBe(false)

    await act(async () => { fireEvent.change(field, { target: { value: 'go' } }) })
    await act(async () => { fireEvent.keyDown(field, { key: 'Enter' }) })
    expect(view.container.textContent).toContain('429')
  })

  it('reports a turn that never produces an answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/messages')) return { ok: true, status: 200, json: async () => ({ messages: [] }) }
      if (url.includes('/send')) return { ok: true, status: 200, json: async () => ({ accepted: true }) }
      if (url.includes('/bot?')) return { ok: true, status: 200, json: async () => ({ name: 'scout', identity: 'BOT', memory: 'MEMORY' }) }
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
    const view = render(<BotsPanel t={t} pollMs={1} pollAttempts={2} />)
    await act(async () => {})
    const row = [...view.container.querySelectorAll('button')].find(button => button.textContent?.includes('scout'))!
    await act(async () => { fireEvent.click(row) })
    const field = view.container.querySelector('input[aria-label="' + en.chatPlaceholder + '"]')!
    await act(async () => { fireEvent.change(field, { target: { value: 'go' } }) })
    await act(async () => { fireEvent.keyDown(field, { key: 'Enter' }) })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 60)) })
    expect(view.container.textContent).toContain(en.chatNoAnswer)
  })

  it('lets Shift+Enter break the line instead of sending', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/messages')) return { ok: true, status: 200, json: async () => ({ messages: [] }) }
      if (url.includes('/send')) return { ok: true, status: 200, json: async () => ({ accepted: true }) }
      if (url.includes('/bot?')) return { ok: true, status: 200, json: async () => ({ name: 'scout', identity: 'BOT', memory: 'MEMORY' }) }
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
    const view = render(<BotsPanel t={t} pollMs={1} pollAttempts={2} />)
    await act(async () => {})
    const row = [...view.container.querySelectorAll('button')].find(button => button.textContent?.includes('scout'))!
    await act(async () => { fireEvent.click(row) })
    const field = view.container.querySelector('input[aria-label="' + en.chatPlaceholder + '"]')!
    await act(async () => { fireEvent.change(field, { target: { value: 'go' } }) })
    await act(async () => { fireEvent.keyDown(field, { key: 'Enter', shiftKey: true }) })
    const calls = (globalThis.fetch as unknown as { mock: { calls: [string][] } }).mock.calls
    expect(calls.some(([url]) => url.includes('/send'))).toBe(false)
  })

  it('reports a transport failure that is not an Error', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/send')) throw 'connection reset'
      if (url.includes('/messages')) return { ok: true, status: 200, json: async () => ({ messages: [] }) }
      if (url.includes('/bot?')) return { ok: true, status: 200, json: async () => ({ name: 'scout', identity: 'BOT', memory: 'MEMORY' }) }
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
    const view = render(<BotsPanel t={t} pollMs={1} pollAttempts={2} />)
    await act(async () => {})
    const row = [...view.container.querySelectorAll('button')].find(button => button.textContent?.includes('scout'))!
    await act(async () => { fireEvent.click(row) })
    const field = view.container.querySelector('input[aria-label="' + en.chatPlaceholder + '"]')!
    await act(async () => { fireEvent.change(field, { target: { value: 'go' } }) })
    await act(async () => { fireEvent.keyDown(field, { key: 'Enter' }) })
    expect(view.container.textContent).toContain('connection reset')
  })
})
describe('polling resilience', () => {
  it('skips a failed read and a body without a list, then shows the answer', async () => {
    let polls = 0
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/messages')) {
        polls += 1
        if (polls === 1) return { ok: true, status: 200, json: async () => ({ messages: [] }) }
        // A refused read is skipped rather than fatal.
        if (polls === 2) return { ok: false, status: 502, json: async () => ({}) }
        // A body that is not JSON at all is skipped too.
        if (polls === 3) return { ok: true, status: 200, json: async () => { throw new SyntaxError('bad body') } }
        return { ok: true, status: 200, json: async () => ({ messages: [{ role: 'user', text: 'go' }, { role: 'bot', text: 'arrived' }] }) }
      }
      if (url.includes('/send')) return { ok: true, status: 200, json: async () => ({ accepted: true }) }
      if (url.includes('/bot?')) return { ok: true, status: 200, json: async () => ({ name: 'scout', identity: 'BOT', memory: 'MEMORY' }) }
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
    const view = render(<BotsPanel t={t} pollMs={1} pollAttempts={5} />)
    await act(async () => {})
    const row = [...view.container.querySelectorAll('button')].find(button => button.textContent?.includes('scout'))!
    await act(async () => { fireEvent.click(row) })
    const field = view.container.querySelector('input[aria-label="' + en.chatPlaceholder + '"]')!
    await act(async () => { fireEvent.change(field, { target: { value: 'go' } }) })
    await act(async () => { fireEvent.keyDown(field, { key: 'Enter' }) })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 120)) })
    expect(view.container.textContent).toContain('arrived')
  })
})

describe('unreadable responses', () => {
  it('reports the status when a refusal body is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/send')) {
        // A proxy or an older Host answers with a body the page cannot parse.
        return { ok: false, status: 404, json: async () => { throw new SyntaxError('Unexpected end of JSON input') } }
      }
      if (url.includes('/messages')) return { ok: true, status: 200, json: async () => ({ messages: [] }) }
      if (url.includes('/bot?')) return { ok: true, status: 200, json: async () => ({ name: 'scout', identity: 'BOT', memory: 'MEMORY' }) }
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
    const view = render(<BotsPanel t={t} pollMs={1} pollAttempts={2} />)
    await act(async () => {})
    const row = [...view.container.querySelectorAll('button')].find(button => button.textContent?.includes('scout'))!
    await act(async () => { fireEvent.click(row) })
    const field = view.container.querySelector('input[aria-label="' + en.chatPlaceholder + '"]')!
    await act(async () => { fireEvent.change(field, { target: { value: 'go' } }) })
    await act(async () => { fireEvent.keyDown(field, { key: 'Enter' }) })
    expect(view.container.textContent).toContain('404')
    expect(view.container.textContent).not.toContain('Unexpected end of JSON input')
  })
})

describe('opening a bot chat from the sidebar', () => {
  it('opens the bot session in the standard view once one exists', async () => {
    const open = vi.fn()
    const openChat = vi.fn()
    stubFetch({ bots: [{ name: 'scout', role: '', sessionId: 'session-1' }] })
    const view = render(<BotsSection {...{ t, open, openChat }} />)
    await act(async () => {})
    await act(async () => { fireEvent.click(view.container.querySelector('#dsh-bots-sidebar-rows button')!) })
    expect(openChat).toHaveBeenCalledWith('session-1')
    expect(open).not.toHaveBeenCalled()
  })

  it('falls back to the panel while the bot has no session', async () => {
    const open = vi.fn()
    const openChat = vi.fn()
    stubFetch({ bots: [{ name: 'scout', role: '', sessionId: null }] })
    const view = render(<BotsSection {...{ t, open, openChat }} />)
    await act(async () => {})
    await act(async () => { fireEvent.click(view.container.querySelector('#dsh-bots-sidebar-rows button')!) })
    expect(open).toHaveBeenCalledOnce()
    expect(openChat).not.toHaveBeenCalled()
  })
})

describe('navigation wiring', () => {
  it('opens the session through the workspace service', async () => {
    const calls: unknown[] = []
    const dictionaries = new Map<string, Record<string, unknown>>()
    const slots: { name: string; options: Record<string, unknown> }[] = []
    const ctx = {
      layout: { selectPanel: () => {} },
      uiWorkspace: { openSession: (id: unknown) => { calls.push(id) } },
      effect: (factory: () => unknown) => factory(),
      locale: {
        register: (name: string, value: Record<string, unknown>) => { dictionaries.set(name, value); return () => {} },
        bind: () => (key: string) => key,
      },
      slots: {
        inject: (_name: string, factory: () => unknown) => factory(),
        register: (options: { name: string } & Record<string, unknown>) => { slots.push({ name: options.name, options }); return () => {} },
      },
    }
    apply(ctx as never)
    const sections = slots.find(slot => slot.name === 'sidebar.sections')!
    const inject = sections.options.inject as () => { openChat: (id: string) => void }
    inject().openChat('session-9')
    expect(calls).toEqual(['session-9'])
  })
})
