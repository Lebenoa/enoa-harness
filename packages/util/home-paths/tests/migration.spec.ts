/**
 * The migration engine: what a plan proposes, what an apply carries, and the one
 * promise that makes coexistence safe — the source home is only ever read.
 */
import { cp, mkdir, mkdtemp, readFile, readdir, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  applyHomeImport,
  detectHomeInUse,
  HOME_IMPORT_CATEGORIES,
  HomeImportError,
  planHomeImport,
  readHomeImportReceipt,
} from '@deepseek-ai/dsh-home-paths'

const roots: string[] = []

/** A disposable directory pair: a populated legacy home and an empty current home. */
async function homes(): Promise<{ legacy: string; current: string; close: () => Promise<void> }> {
  const root = await mkdtemp(join(tmpdir(), 'dsh-home-import-'))
  roots.push(root)
  const legacy = join(root, '.dsh')
  const current = join(root, '.enoa')
  await mkdir(join(legacy, 'sessions', 'one'), { recursive: true })
  await writeFile(join(legacy, 'sessions', 'one', 'session.v4.jsonl'), '{}\n', 'utf8')
  await writeFile(join(legacy, '.credentials.yaml'), 'token: secret\n', 'utf8')
  await mkdir(join(legacy, 'attachments'), { recursive: true })
  await writeFile(join(legacy, 'attachments', 'a.png'), 'png', 'utf8')
  await mkdir(join(legacy, 'plugins', 'local', 'node_modules', 'dep'), { recursive: true })
  await writeFile(join(legacy, 'plugins', 'local', 'index.js'), 'export {}\n', 'utf8')
  await writeFile(join(legacy, 'plugins', 'local', 'node_modules', 'dep', 'index.js'), 'dep', 'utf8')
  await writeFile(join(legacy, 'plugins', 'local', '.writer.lock'), 'lock', 'utf8')
  await mkdir(join(legacy, 'profiles', 'web', 'node_modules'), { recursive: true })
  await writeFile(join(legacy, 'profiles', 'web', 'cordis.patch.yml'), '- id: mine\n', 'utf8')
  await writeFile(join(legacy, 'profiles', 'web', 'node_modules', 'stale.js'), 'x', 'utf8')
  return { legacy, current, close: async () => { await rm(root, { recursive: true, force: true }) } }
}

/** Every file under a root, as paths relative to it, for byte-identity checks. */
async function tree(root: string, prefix = ''): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true })
  const out: string[] = []
  for (const entry of entries) {
    const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`
    if (entry.isDirectory()) out.push(rel, ...await tree(join(root, entry.name), rel))
    else out.push(rel)
  }
  return out.sort()
}

afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true })
})

describe('planning a migration', () => {
  it('proposes every populated category and nothing else', async () => {
    const { legacy, current, close } = await homes()
    try {
      const plan = await planHomeImport(legacy, current)
      expect(plan.steps.map(step => [step.category, step.action])).toEqual([
        ['sessions', 'copy'],
        ['credentials', 'copy'],
        ['attachments', 'copy'],
        ['plugins', 'copy'],
        ['profiles', 'copy'],
      ])
      expect(plan.copyCount).toBe(5)
      expect(plan.skipCount).toBe(0)
      expect(plan.alreadyImported).toBe(false)
    } finally { await close() }
  })

  it('reports an absent category instead of inventing one', async () => {
    const { legacy, current, close } = await homes()
    try {
      const plan = await planHomeImport(legacy, current, [HOME_IMPORT_CATEGORIES[1]!])
      await rm(join(legacy, '.credentials.yaml'))
      const after = await planHomeImport(legacy, current, [HOME_IMPORT_CATEGORIES[1]!])
      expect(plan.steps[0]?.action).toBe('copy')
      expect(after.steps[0]).toMatchObject({ action: 'skip', reason: 'absent' })
      expect(after.skipCount).toBe(1)
    } finally { await close() }
  })

  it('leaves an existing target alone rather than overwriting the user work there', async () => {
    const { legacy, current, close } = await homes()
    try {
      await mkdir(join(current, 'sessions'), { recursive: true })
      await writeFile(join(current, 'sessions', 'mine.jsonl'), 'mine\n', 'utf8')
      const plan = await planHomeImport(legacy, current)
      expect(plan.steps[0]).toMatchObject({ category: 'sessions', action: 'skip', reason: 'exists' })
      const applied = await applyHomeImport(plan)
      expect(applied.skipped).toContain('sessions')
      expect(await readFile(join(current, 'sessions', 'mine.jsonl'), 'utf8')).toBe('mine\n')
      expect(await tree(join(current, 'sessions'))).toEqual(['mine.jsonl'])
    } finally { await close() }
  })

  it('refuses to migrate a home onto itself', async () => {
    const { legacy, close } = await homes()
    try {
      await expect(planHomeImport(legacy, legacy)).rejects.toBeInstanceOf(HomeImportError)
      await expect(planHomeImport(legacy, legacy)).rejects.toMatchObject({ code: 'same-home' })
    } finally { await close() }
  })

  it('refuses a source that does not exist', async () => {
    const { current, close } = await homes()
    try {
      await expect(planHomeImport(join(current, 'nope'), current)).rejects.toMatchObject({ code: 'missing-source' })
    } finally { await close() }
  })
})

describe('applying a migration', () => {
  it('copies the data, skips installed dependencies and lock files, and leaves the source untouched', async () => {
    const { legacy, current, close } = await homes()
    try {
      const before = await tree(legacy)
      const plan = await planHomeImport(legacy, current)
      const applied = await applyHomeImport(plan)
      expect(applied.copied).toEqual(['sessions', 'credentials', 'attachments', 'plugins', 'profiles'])
      expect(applied.receipt).toMatchObject({ version: 1, source: legacy })
      expect(await tree(current)).toEqual([
        '.credentials.yaml',
        '.home-import.json',
        'attachments',
        'attachments/a.png',
        'plugins',
        'plugins/local',
        'plugins/local/index.js',
        'profiles',
        'profiles/web',
        'profiles/web/cordis.patch.yml',
        'sessions',
        'sessions/one',
        'sessions/one/session.v4.jsonl',
      ])
      expect(await tree(legacy)).toEqual(before)
    } finally { await close() }
  })

  it('records a receipt so a second run against the same source changes nothing', async () => {
    const { legacy, current, close } = await homes()
    try {
      await applyHomeImport(await planHomeImport(legacy, current))
      const repeat = await planHomeImport(legacy, current)
      expect(repeat.alreadyImported).toBe(true)
      expect(repeat.steps).toEqual([])
      const applied = await applyHomeImport(repeat)
      expect(applied).toEqual({ receipt: undefined, copied: [], skipped: [] })
    } finally { await close() }
  })

  it('imports again when the receipt names a different source', async () => {
    const { legacy, current, close } = await homes()
    try {
      const other = `${legacy}-other`
      await cp(join(legacy, 'attachments'), join(other, 'attachments'), { recursive: true })
      await applyHomeImport(await planHomeImport(legacy, current))
      const plan = await planHomeImport(other, current)
      expect(plan.alreadyImported).toBe(false)
      // The second source only holds attachments, and the target already has it.
      expect(plan.steps.map(step => [step.action, step.reason])).toEqual([
        ['skip', 'absent'],
        ['skip', 'absent'],
        ['skip', 'exists'],
        ['skip', 'absent'],
        ['skip', 'absent'],
      ])
    } finally { await close() }
  })

  it('writes no receipt when there is nothing to copy, so a later import is not blocked', async () => {
    const { legacy, current, close } = await homes()
    try {
      await mkdir(current, { recursive: true })
      for (const category of HOME_IMPORT_CATEGORIES) {
        await cp(join(legacy, category.source), join(current, category.target), { recursive: true })
      }
      const applied = await applyHomeImport(await planHomeImport(legacy, current))
      expect(applied.copied).toEqual([])
      expect(await stat(join(current, '.home-import.json')).catch(() => undefined)).toBeUndefined()
    } finally { await close() }
  })

  it('surfaces an unexpected filesystem failure instead of reporting a category as absent', async () => {
    const { legacy, current, close } = await homes()
    try {
      // An uninspectable path must fail loudly: treating it as absent would report a
      // successful migration that copied nothing. Windows reports ENOENT beneath a
      // regular file, so this uses the one trigger both platforms refuse.
      const uninspectable = [{ id: 'broken', source: 'bad\u0000name', target: 'bad', kind: 'directory' as const }]
      await expect(planHomeImport(legacy, current, uninspectable)).rejects.toMatchObject({ code: 'ERR_INVALID_ARG_VALUE' })
    } finally { await close() }
  })
})

describe('reading a receipt', () => {

  it('reports a home with a lock file as in use', async () => {
    const root = await mkdtemp(join(tmpdir(), 'dsh-home-lock-'))
    roots.push(root)
    const legacy = join(root, '.dsh')
    try {
      await mkdir(join(legacy, 'sessions'), { recursive: true })
      await writeFile(join(legacy, 'sessions', '.writer.lock'), 'pid', 'utf8')
      // Age the store so recency cannot also contribute: this case is about the lock.
      const old = new Date('2020-01-01T00:00:00.000Z')
      await utimes(join(legacy, 'sessions'), old, old)
      const report = await detectHomeInUse(legacy, { now: Date.now(), windowMs: 60_000 })
      expect(report.inUse).toBe(true)
      expect(report.reasons.some(reason => reason.includes(join('sessions', '.writer.lock')))).toBe(true)
      expect(report.reasons.every(reason => reason.startsWith('lock file '))).toBe(true)
    } finally { await rm(root, { recursive: true, force: true }) }
  })

  it('probes with its own clock when the caller supplies no options', async () => {
    const { legacy, close } = await homes()
    try {
      // The fixture was written moments ago, so the default window sees it.
      expect((await detectHomeInUse(legacy)).inUse).toBe(true)
    } finally { await close() }
  })

  it('reports a home written moments ago as in use', async () => {
    const { legacy, close } = await homes()
    try {
      const now = Date.now()
      const report = await detectHomeInUse(legacy, { now, windowMs: 60_000 })
      expect(report.inUse).toBe(true)
      expect(report.reasons).toContain('recent write in sessions')
    } finally { await close() }
  })

  it('treats a home left alone for longer than the window as idle', async () => {
    const { legacy, close } = await homes()
    try {
      const old = new Date('2020-01-01T00:00:00.000Z')
      await rm(join(legacy, 'plugins', 'local', '.writer.lock'))
      await utimes(join(legacy, 'sessions'), old, old)
      const report = await detectHomeInUse(legacy, { now: Date.now(), windowMs: 60_000 })
      expect(report).toEqual({ inUse: false, reasons: [] })
    } finally { await close() }
  })

  it('reports nothing for a home with no session store at all', async () => {
    const { legacy, close } = await homes()
    try {
      await rm(join(legacy, 'sessions'), { recursive: true })
      await rm(join(legacy, 'plugins', 'local', '.writer.lock'))
      expect(await detectHomeInUse(legacy, { now: Date.now(), windowMs: 60_000 }))
        .toEqual({ inUse: false, reasons: [] })
    } finally { await close() }
  })

  it('ignores a directory it cannot read instead of claiming the home is live', async () => {
    const root = await mkdtemp(join(tmpdir(), 'dsh-home-probe-'))
    roots.push(root)
    const report = await detectHomeInUse(join(root, 'missing'), { now: Date.now(), windowMs: 0 })
    expect(report).toEqual({ inUse: false, reasons: [] })
  })

  it('reports no import for a home that has never been migrated', async () => {
    const { current, close } = await homes()
    try {
      expect(await readHomeImportReceipt(current)).toBeUndefined()
    } finally { await close() }
  })

  it('rejects a receipt that is not JSON, instead of pretending nothing was imported', async () => {
    const { current, close } = await homes()
    try {
      await mkdir(current, { recursive: true })
      await writeFile(join(current, '.home-import.json'), 'not json', 'utf8')
      await expect(readHomeImportReceipt(current)).rejects.toMatchObject({ code: 'unreadable-receipt' })
    } finally { await close() }
  })

  it('rejects a receipt from a schema it does not know', async () => {
    const { current, close } = await homes()
    try {
      await mkdir(current, { recursive: true })
      await writeFile(join(current, '.home-import.json'), JSON.stringify({ version: 9, source: '/x' }), 'utf8')
      await expect(readHomeImportReceipt(current)).rejects.toMatchObject({ code: 'unreadable-receipt' })
    } finally { await close() }
  })

  it('rejects a receipt path it cannot read as a file', async () => {
    const { current, close } = await homes()
    try {
      await mkdir(join(current, '.home-import.json'), { recursive: true })
      await expect(readHomeImportReceipt(current)).rejects.toMatchObject({ code: 'unreadable-receipt' })
    } finally { await close() }
  })
})
