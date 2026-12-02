/**
 * `enoa home import` behaviour: what it prints, what it copies, and the exit
 * codes that let a person or a script tell "nothing to do" from "refused".
 */
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { runHomeImport } from '../src/home-import.ts'
import type { HomeImportIo } from '../src/home-import.ts'

const roots: string[] = []

/** Capture what the command wrote. */
function recorder(): HomeImportIo & { out: string[]; err: string[] } {
  const out: string[] = []
  const err: string[] = []
  return { out, err, write: (line) => { out.push(line) }, writeError: (line) => { err.push(line) } }
}

/** A populated pre-rename home beside an empty current one. */
async function homes(): Promise<{ source: string; target: string; close: () => Promise<void> }> {
  const root = await mkdtemp(join(tmpdir(), 'enoa-home-import-'))
  roots.push(root)
  const source = join(root, '.dsh')
  const target = join(root, '.enoa')
  await mkdir(join(source, 'sessions'), { recursive: true })
  await writeFile(join(source, 'sessions', 'session.v4.jsonl'), '{}\n', 'utf8')
  await writeFile(join(source, '.credentials.yaml'), 'token: secret\n', 'utf8')
  return { source, target, close: async () => { await rm(root, { recursive: true, force: true }) } }
}

afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true })
})

describe('enoa home import', () => {
  it('prints the plan and writes nothing during a dry run', async () => {
    const { source, target, close } = await homes()
    try {
      const io = recorder()
      expect(await runHomeImport({ dryRun: true, source, target }, io)).toBe(0)
      // A fresh fixture looks live, so the dry run reports that before the plan.
      expect(io.out[0]).toMatch(/^Warning: .* looks in use:$/u)
      expect(io.out.some(line => /recent write in sessions|lock file/u.test(line))).toBe(true)
      expect(io.out.filter(line => /^(copy|skip) {3}/u.test(line))).toEqual([
        expect.stringMatching(/^copy {3}sessions -> /u),
        expect.stringMatching(/^copy {3}credentials -> /u),
        expect.stringMatching(/^skip {3}attachments \(not in the source home\)$/u),
        expect.stringMatching(/^skip {3}plugins \(not in the source home\)$/u),
        expect.stringMatching(/^skip {3}profiles \(not in the source home\)$/u),
      ])
      expect(io.out.at(-1)).toMatch(/^Dry run: 2 to copy, 3 to skip\./u)
      await expect(stat(join(target, 'sessions'))).rejects.toThrow(/ENOENT/u)
    } finally { await close() }
  })

  it('copies on apply and says the source was left alone', async () => {
    const { source, target, close } = await homes()
    try {
      // The fixture is freshly written, so it looks live: copy deliberately.
      const io = recorder()
      expect(await runHomeImport({ dryRun: false, force: true, source, target }, io)).toBe(0)
      expect(io.out.at(-2)).toMatch(/^Imported sessions, credentials into /u)
      // The source must be named distinctly from the target, even when the
      // target is the configured home.
      expect(io.out.at(-1)).toContain(`Left ${source} untouched`)
      expect(io.out.at(-2)).toContain(`into ${target}`)
      expect(await readFile(join(target, 'sessions', 'session.v4.jsonl'), 'utf8')).toBe('{}\n')
      expect(await readFile(join(source, 'sessions', 'session.v4.jsonl'), 'utf8')).toBe('{}\n')
    } finally { await close() }
  })

  it('reports an earlier import instead of copying twice', async () => {
    const { source, target, close } = await homes()
    try {
      await runHomeImport({ dryRun: false, force: true, source, target }, recorder())
      const io = recorder()
      expect(await runHomeImport({ dryRun: false, force: true, source, target }, io)).toBe(0)
      expect(io.out).toEqual([expect.stringMatching(/already imported into .+ on \d{4}-\d{2}-\d{2}T/u)])
    } finally { await close() }
  })

  it('treats an absent source as nothing to import rather than a failure', async () => {
    const root = await mkdtemp(join(tmpdir(), 'enoa-home-none-'))
    roots.push(root)
    const io = recorder()
    expect(await runHomeImport({ dryRun: false, source: join(root, 'missing'), target: join(root, 'target') }, io))
      .toBe(0)
    expect(io.out).toEqual([expect.stringMatching(/^No pre-rename home at .+; nothing to import\.$/u)])
    expect(io.err).toEqual([])
  })

  it('refuses to import a home onto itself', async () => {
    const { source, close } = await homes()
    try {
      const io = recorder()
      expect(await runHomeImport({ dryRun: false, source, target: source }, io)).toBe(2)
      expect(io.err[0]).toMatch(/same directory/u)
    } finally { await close() }
  })

  it('refuses a source that looks in use, naming the signals it saw', async () => {
    const { source, target, close } = await homes()
    try {
      const io = recorder()
      expect(await runHomeImport({ dryRun: false, source, target }, io)).toBe(2)
      expect(io.err[0]).toMatch(/looks in use/u)
      expect(io.err.join('\n')).toMatch(/recent write in sessions|lock file/u)
      expect(io.err.at(-1)).toMatch(/--force/u)
      await expect(stat(join(target, 'sessions'))).rejects.toThrow(/ENOENT/u)
    } finally { await close() }
  })

  it('copies an in-use source when the person insists, after saying so', async () => {
    const { source, target, close } = await homes()
    try {
      expect(await runHomeImport({ dryRun: false, force: true, source, target }, recorder())).toBe(0)
      expect(await readFile(join(target, 'sessions', 'session.v4.jsonl'), 'utf8')).toBe('{}\n')
    } finally { await close() }
  })

})
