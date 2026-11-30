/** What the Web access page registers and what its staged forms write. */

import { Context } from '@deepseek-ai/cordis'
import { describe, expect, it, vi } from 'vitest'
import Schema from '@deepseek-ai/schemastery'
import { resolveSlotLabel } from '@deepseek-ai/dsh-client-ui-slots/client'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { RemoteError, TestRemote } from '@deepseek-ai/dsh-client-test-runtime'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { apply as settingsApply, inject as settingsInject } from '@deepseek-ai/dsh-client-ui-settings/client'
import { apply, inject, NS } from '../src/client/index.ts'
import type { WebAccessFace } from '../src/client/index.ts'
import { apply as hostApply } from '../src/index.ts'

/** Host schemas the served namespaces describe. */
const SCHEMAS: Record<string, object> = {
  'web-runtime': Schema.object({ publicUrl: Schema.string() }).toJSON(),
  connection: Schema.object({ trustedHosts: Schema.array(Schema.string()) }).toJSON(),
}

/** One Host view of a served namespace. */
function view(ns: string, value: object, revision = 0) {
  return { ns, schema: SCHEMAS[ns] ?? {}, value, applies: 'live', secrets: [], revision }
}

/** @param namespaces - namespaces the Host describes; omitted answers a failed read. */
async function bench(namespaces?: { ns: string; value: object }[]) {
  const ctx = new Context()
  await ctx.plugin(SlotRegistry).await()
  const locale = new LocaleRuntime(ctx)
  locale.setLocale('en')
  ctx.provide('locale', locale)
  const mutate = vi.fn((ns: string, _ops: readonly object[], revision: number | undefined) => Promise.resolve({
    ok: true, value: {
      ns, autoGenerate: true, schema: SCHEMAS[ns] ?? {}, value: namespaces?.find(entry => entry.ns === ns)?.value ?? {},
      applies: 'live', secrets: [], revision: (revision ?? 0) + 1,
    },
  }))
  const describeSettings = vi.fn(() => Promise.resolve(namespaces === undefined
    ? { ok: false, error: new RemoteError('gateway/internal', 'no provider', {}) }
    : { ok: true, value: { writable: true, hasDocument: true, namespaces: namespaces.map(entry => view(entry.ns, entry.value)) } }))
  const remote = new TestRemote(ctx, { settings: { describe: describeSettings, mutate } })
  await ctx.plugin({ inject: [...settingsInject], apply: settingsApply }).await()
  return { ctx, slots: ctx.get('slots') as SlotRegistry, mutate, remote }
}

/** The settings shell's section slot, as its owner declares it. */
function declareRoot(slots: SlotRegistry): () => void {
  return slots.register({
    name: 'root',
    children: { 'settings.section': { kind: 'list', scope: 'root' } },
  } as never, () => null)
}

describe('ui-settings-web-access apply', () => {
  it('keeps the host Loader entry inert', () => {
    expect(hostApply).not.toThrow()
  })

  it('declares the services it uses', () => {
    expect(inject).toEqual(['slots', 'locale', 'configForms'])
  })

  it('registers one Web access section with both cards', async () => {
    const { ctx, slots } = await bench([
      { ns: 'web-runtime', value: { publicUrl: 'https://app.example/' } },
      { ns: 'connection', value: { trustedHosts: ['app.example'] } },
    ])
    declareRoot(slots)

    await ctx.plugin({ inject: [...inject], apply }).await()

    await vi.waitFor(() => { expect(slots.entries('settings.section')).toHaveLength(1) })
    const entry = slots.entries('settings.section')[0]!
    expect(entry.options).toMatchObject({ id: 'web-access', order: 26 })
    expect(resolveSlotLabel(entry.options.label)).toBe('Web access')
    expect(entry.locale).toBe(NS)
    const face = (entry.inject as () => WebAccessFace & Record<string, unknown>)()
    expect(Object.keys(face.hooks)).toEqual(['advertisedUrl', 'trustedHosts'])
    await vi.waitFor(() => {
      expect(face.hooks.advertisedUrl.getSnapshot().field.text).toBe('https://app.example/')
      expect(face.hooks.trustedHosts.getSnapshot().field.text).toBe('app.example')
    })
  })

  it('writes only the advertised URL the user staged', async () => {
    const { ctx, slots, mutate } = await bench([
      { ns: 'web-runtime', value: { publicUrl: 'https://app.example/' } },
      { ns: 'connection', value: { trustedHosts: ['app.example'] } },
    ])
    declareRoot(slots)
    await ctx.plugin({ inject: [...inject], apply }).await()
    await vi.waitFor(() => { expect(slots.entries('settings.section')).toHaveLength(1) })
    const face = (slots.entries('settings.section')[0]!.inject as () => WebAccessFace & Record<string, unknown>)()

    face.editAdvertisedUrl('https://new.example/')
    face.saveAdvertisedUrl()

    await vi.waitFor(() => { expect(mutate).toHaveBeenCalledTimes(1) })
    expect(mutate).toHaveBeenLastCalledWith('web-runtime', [{ op: 'set', path: ['publicUrl'], value: 'https://new.example/' }], 0)
  })

  it('writes the trusted hosts as one list and refuses an invalid draft', async () => {
    const { ctx, slots, mutate } = await bench([
      { ns: 'web-runtime', value: {} },
      { ns: 'connection', value: { trustedHosts: ['app.example'] } },
    ])
    declareRoot(slots)
    await ctx.plugin({ inject: [...inject], apply }).await()
    await vi.waitFor(() => { expect(slots.entries('settings.section')).toHaveLength(1) })
    const face = (slots.entries('settings.section')[0]!.inject as () => WebAccessFace & Record<string, unknown>)()
    await vi.waitFor(() => { expect(face.hooks.trustedHosts.getSnapshot().shell.available).toBe(true) })

    face.editTrustedHosts('app.example, lab.internal:3080')
    face.saveTrustedHosts()
    await vi.waitFor(() => { expect(mutate).toHaveBeenCalledTimes(1) })
    expect(mutate).toHaveBeenLastCalledWith('connection', [{ op: 'set', path: ['trustedHosts'], value: ['app.example', 'lab.internal:3080'] }], 0)

    mutate.mockClear()
    face.editTrustedHosts('https://bad.example/path')
    expect(face.hooks.trustedHosts.getSnapshot().field.invalid).toBe(true)
    face.saveTrustedHosts()
    await Promise.resolve()
    expect(mutate).not.toHaveBeenCalled()
  })
})
