/** What the MCP page registers, the status stream it follows, and the writes its actions perform. */

import { Context } from '@deepseek-ai/cordis'
import { describe, expect, it, vi } from 'vitest'
import Schema from '@deepseek-ai/schemastery'
import { resolveSlotLabel } from '@deepseek-ai/dsh-client-ui-slots/client'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { RemoteError, TestRemote } from '@deepseek-ai/dsh-client-test-runtime'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { apply as settingsApply, inject as settingsInject } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { McpManagedServerView } from '@deepseek-ai/dsh-mcp-manager/types'
import { apply, inject, NS } from '../src/client/index.ts'
import type { McpSettingsFace } from '../src/client/index.ts'
import { apply as hostApply } from '../src/index.ts'

/** Host schema the manager namespace describes. */
const MANAGER_SCHEMA = Schema.object({ servers: Schema.dict(Schema.any()).default({}) }).toJSON()

/** One Host view of a served namespace. */
function view(ns: string, value: object, revision = 0) {
  return { ns, schema: ns === 'mcp-manager' ? MANAGER_SCHEMA : {}, value, applies: 'live', secrets: [], revision }
}

/** Servers the scripted manager stream yields. */
const SERVERS: McpManagedServerView[] = [
  { name: 'docs', configured: true, status: { state: 'connected', toolCount: 3, connectedAt: 0 } },
]

/** A stream that yields the scripted servers once and then stays open until cancelled. */
async function* serverStream(signal: AbortSignal, servers: readonly McpManagedServerView[]): AsyncGenerator<McpManagedServerView[]> {
  yield [...servers]
  await new Promise<void>((resolve) => { signal.addEventListener('abort', () => { resolve() }, { once: true }) })
}

/** @param servers - status to script; omitted answers a failed settings read. */
async function bench(servers?: readonly McpManagedServerView[]) {
  const ctx = new Context()
  await ctx.plugin(SlotRegistry).await()
  const locale = new LocaleRuntime(ctx)
  locale.setLocale('en')
  ctx.provide('locale', locale)
  const mutate = vi.fn((ns: string, _ops: readonly object[], revision: number | undefined) => Promise.resolve({
    ok: true, value: {
      ns, autoGenerate: true, schema: MANAGER_SCHEMA,
      value: { servers: { docs: { transport: 'streamable-http', url: 'https://docs.example/mcp', enabled: true } } },
      applies: 'live', secrets: [], revision: (revision ?? 0) + 1,
    },
  }))
  const describeSettings = vi.fn(() => Promise.resolve(servers === undefined
    ? { ok: false, error: new RemoteError('gateway/internal', 'no provider', {}) }
    : {
      ok: true, value: {
        writable: true, hasDocument: true, namespaces: [view('mcp-manager', {
          servers: { docs: { transport: 'streamable-http', url: 'https://docs.example/mcp', enabled: true } },
        })],
      },
    }))
  const restart = vi.fn(() => Promise.resolve({ ok: true as const, value: undefined }))
  const probe = vi.fn(() => Promise.resolve({
    ok: true as const,
    value: { ok: true as const, toolNames: ['a', 'b'], truncated: false, durationMs: 1, closeConfirmed: true },
  }))
  const remote = new TestRemote(ctx, {
    settings: { describe: describeSettings, mutate },
    mcpManager: { watch: (signal: AbortSignal) => serverStream(signal, servers ?? []), restart, probe },
  })
  await ctx.plugin({ inject: [...settingsInject], apply: settingsApply }).await()
  return { ctx, slots: ctx.get('slots') as SlotRegistry, mutate, restart, probe, remote }
}

/** The settings shell's section slot, as its owner declares it. */
function declareRoot(slots: SlotRegistry): () => void {
  return slots.register({
    name: 'root',
    children: { 'settings.section': { kind: 'list', scope: 'root' } },
  } as never, () => null)
}

describe('ui-settings-mcp apply', () => {
  it('keeps the host Loader entry inert', () => {
    expect(hostApply).not.toThrow()
  })

  it('declares the services it uses', () => {
    expect(inject).toEqual(['slots', 'locale', 'configForms', 'remote', 'remote.mcpManager'])
  })

  it('registers one MCP section and follows the server status stream', async () => {
    const { ctx, slots } = await bench(SERVERS)
    declareRoot(slots)

    await ctx.plugin({ inject: [...inject], apply }).await()

    await vi.waitFor(() => { expect(slots.entries('settings.section')).toHaveLength(1) })
    const entry = slots.entries('settings.section')[0]!
    expect(entry.options).toMatchObject({ id: 'mcp', order: 27 })
    expect(resolveSlotLabel(entry.options.label)).toBe('MCP')
    expect(entry.locale).toBe(NS)
    const face = (entry.inject as () => McpSettingsFace & Record<string, unknown>)()
    await vi.waitFor(() => {
      const state = face.hooks.mcp.getSnapshot()
      expect(state.servers.map(row => row.view.name)).toEqual(['docs'])
      expect(state.servers[0]?.enabled).toBe(true)
    })
  })

  it('restarts and probes the named server through the manager', async () => {
    const { ctx, slots, restart, probe } = await bench(SERVERS)
    declareRoot(slots)
    await ctx.plugin({ inject: [...inject], apply }).await()
    await vi.waitFor(() => { expect(slots.entries('settings.section')).toHaveLength(1) })
    const face = (slots.entries('settings.section')[0]!.inject as () => McpSettingsFace & Record<string, unknown>)()

    face.restart('docs')
    await vi.waitFor(() => {
      expect(restart).toHaveBeenCalledWith('docs')
      expect(face.hooks.mcp.getSnapshot().busy).toEqual([])
    })
    face.probe('docs')

    await vi.waitFor(() => {
      expect(probe).toHaveBeenCalled()
      expect(face.hooks.mcp.getSnapshot().notices.get('docs')).toMatchObject({ kind: 'ok', key: 'tested', detail: '2' })
    })
  })

  it('writes a new server entry and toggles an existing one', async () => {
    const { ctx, slots, mutate } = await bench(SERVERS)
    declareRoot(slots)
    await ctx.plugin({ inject: [...inject], apply }).await()
    await vi.waitFor(() => { expect(slots.entries('settings.section')).toHaveLength(1) })
    const face = (slots.entries('settings.section')[0]!.inject as () => McpSettingsFace & Record<string, unknown>)()

    face.save({ name: 'local', transport: 'stdio', target: 'node', args: ['--fast'], enabled: true })
    await vi.waitFor(() => { expect(mutate).toHaveBeenCalledTimes(1) })
    expect(mutate).toHaveBeenLastCalledWith('mcp-manager', [{
      op: 'set',
      path: ['servers', 'local'],
      value: { transport: 'stdio', command: 'node', url: '', headers: {}, args: ['--fast'], enabled: true },
    }], 0)

    mutate.mockClear()
    await vi.waitFor(() => { expect(face.hooks.mcp.getSnapshot().busy).toEqual([]) })
    expect(face.hooks.mcp.getSnapshot().servers[0]?.config).toBeDefined()
    face.toggle('docs', false)
    await vi.waitFor(() => { expect(mutate).toHaveBeenCalledTimes(1) })
    expect(mutate).toHaveBeenLastCalledWith('mcp-manager', [{
      op: 'set',
      path: ['servers', 'docs'],
      value: { transport: 'streamable-http', url: 'https://docs.example/mcp', enabled: false },
    }], 1)
  })
})
