/**
 * Guided, copy-based migration of a pre-rename home into the current one.
 *
 * The import is deliberately a copy: the source stays byte-identical so a
 * harness still using it keeps working, which is why this is not an alias, a
 * junction, or a move. Applying a plan writes a receipt beside the copied data,
 * and a second run against the same source is a no-op rather than a second copy.
 *
 * @module @deepseek-ai/dsh-home-paths/migration
 */

import { cp, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'

/** Receipt filename written into the target home. */
const RECEIPT_NAME = '.home-import.json'
/** Names never carried across: process locks and installed dependency trees. */
const SKIP_NAMES = new Set(['node_modules'])

/**
 * Whether one entry inside a copied tree is left behind.
 * @param path - absolute path of the entry the copy is visiting.
 * @returns true for installed dependency trees and live process locks.
 */
function skippedEntry(path: string): boolean {
  const name = basename(path)
  return SKIP_NAMES.has(name) || name.endsWith('.lock')
}

/** One thing a migration carries, addressed relative to both homes. */
export interface HomeImportCategory {
  /** Stable identifier reported in the plan and the receipt. */
  id: string
  /** Path relative to the source home. */
  source: string
  /** Path relative to the target home. */
  target: string
  /** Whether the category is one file or a directory tree. */
  kind: 'file' | 'directory'
}

/** What the migration carries by default; profiles are re-derived separately. */
export const HOME_IMPORT_CATEGORIES: readonly HomeImportCategory[] = [
  { id: 'sessions', source: 'sessions', target: 'sessions', kind: 'directory' },
  { id: 'credentials', source: '.credentials.yaml', target: '.credentials.yaml', kind: 'file' },
  { id: 'attachments', source: 'attachments', target: 'attachments', kind: 'directory' },
  { id: 'plugins', source: 'plugins', target: 'plugins', kind: 'directory' },
  // Profiles carry the user's own patch rows. Their installed dependencies are
  // skipped like every other `node_modules`, so a ported profile is reinstalled
  // by the launcher rather than copied as a binary tree.
  { id: 'profiles', source: 'profiles', target: 'profiles', kind: 'directory' },
]

/** Failure raised before anything is written. */
export class HomeImportError extends /* plain-error: a fork-owned migration failure with structured codes, not a Harness seam */ Error {
  /**
   * @param message - actionable description of the refused migration.
   * @param code - stable machine-routable classification.
   */
  constructor(message: string, readonly code: 'same-home' | 'missing-source' | 'unreadable-receipt') {
    super(message)
    this.name = 'HomeImportError'
  }
}

/** Whether a home looks like a harness is using it right now. */
export interface HomeUseReport {
  /** True when a lock or a recent write suggests a live process. */
  inUse: boolean
  /** Why the probe concluded the home is or may be in use. */
  reasons: readonly string[]
}

/**
 * Look for signs that the source home is live.
 *
 * A copy taken while another harness writes can capture a half-written session
 * store, so the caller asks first. The probe is bounded and only reads: it looks
 * for lock siblings and for writes inside the recent window.
 * @param source - absolute home to probe.
 * @param options - `now` and `windowMs` override the clock for tests.
 * @returns the report; an unreadable directory contributes no reason.
 */
export async function detectHomeInUse(
  source: string,
  options: { now?: number; windowMs?: number } = {},
): Promise<HomeUseReport> {
  const now = options.now ?? Date.now()
  const windowMs = options.windowMs ?? 60_000
  const reasons: string[] = []
  // Locks sit beside the home and beside the session store, so one level of
  // reading covers them without walking trees that can be large.
  const walk = async (directory: string, depth: number): Promise<void> => {
    let entries
    try {
      entries = await readdir(directory, { withFileTypes: true })
    } catch {
      // A directory the probe cannot read cannot testify either way.
      return
    }
    for (const entry of entries) {
      const path = join(directory, entry.name)
      if (entry.name.endsWith('.lock')) {
        reasons.push(`lock file ${path}`)
        continue
      }
      if (depth === 0 && entry.isDirectory() && entry.name === 'sessions') await walk(path, 1)
    }
  }
  await walk(source, 0)
  // A session store whose own directory moved recently means a write is in flight.
  const sessions = await stat(join(source, 'sessions')).catch(() => undefined)
  if (sessions !== undefined && sessions.mtimeMs > now - windowMs) reasons.push('recent write in sessions')
  return { inUse: reasons.length > 0, reasons }
}

/** One decision the plan made for a category. */
export interface HomeImportStep {
  /** Category that produced this step. */
  category: string
  /** Absolute source path. */
  source: string
  /** Absolute target path. */
  target: string
  /** Copy carries new data; skip leaves the target alone. */
  action: 'copy' | 'skip'
  /** Why a step is skipped, absent for copies. */
  reason?: 'absent' | 'exists'
}

/** The complete work a migration would do, computed without writing anything. */
export interface HomeImportPlan {
  /** Absolute source home. */
  source: string
  /** Absolute target home. */
  target: string
  /** One entry per category, in declaration order. */
  steps: readonly HomeImportStep[]
  /** Whether this source was already imported into this target. */
  alreadyImported: boolean
  /** Number of categories that would copy, or did. */
  copyCount: number
  /** Number of categories left alone. */
  skipCount: number
}

/** Proof that a source home was imported, so a repeat run changes nothing. */
export interface HomeImportReceipt {
  /** Receipt schema version; unknown versions are unreadable. */
  version: 1
  /** When the import committed, ISO 8601. */
  importedAt: string
  /** Absolute source home that was copied. */
  source: string
  /** Category ids copied by that run. */
  categories: readonly string[]
}

/**
 * Read the receipt of an earlier import.
 * @param target - absolute target home.
 * @returns the receipt, or undefined when this home holds no import.
 * @throws HomeImportError when a receipt exists but is not readable.
 */
export async function readHomeImportReceipt(target: string): Promise<HomeImportReceipt | undefined> {
  const path = join(target, RECEIPT_NAME)
  let text: string
  try {
    text = await readFile(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw new HomeImportError(`cannot read ${path}: ${(error as Error).message}`, 'unreadable-receipt')
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new HomeImportError(`${path} is not valid JSON`, 'unreadable-receipt')
  }
  const receipt = parsed as Partial<HomeImportReceipt>
  if (receipt.version !== 1 || typeof receipt.source !== 'string' || !Array.isArray(receipt.categories)) {
    throw new HomeImportError(`${path} is not a version 1 import receipt`, 'unreadable-receipt')
  }
  return receipt as HomeImportReceipt
}

/** Whether a path exists, without following a broken link into an error. */
async function exists(path: string): Promise<boolean> {
  try {
    await stat(path)
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}

/**
 * Work out what migrating `source` into `target` would do.
 *
 * Reads both trees and writes nothing: an existing target path is left alone, a
 * missing source path is reported as absent, and a receipt naming this source
 * makes the whole plan empty.
 * @param source - absolute pre-rename home.
 * @param target - absolute current home.
 * @param categories - what to carry; defaults to {@link HOME_IMPORT_CATEGORIES}.
 * @returns the plan to show a user or hand to {@link applyHomeImport}.
 * @throws HomeImportError when the homes are the same or the source is missing.
 */
export async function planHomeImport(
  source: string,
  target: string,
  categories: readonly HomeImportCategory[] = HOME_IMPORT_CATEGORIES,
): Promise<HomeImportPlan> {
  if (source === target) throw new HomeImportError('the source and target homes are the same directory', 'same-home')
  if (!await exists(source)) throw new HomeImportError(`no home at ${source}`, 'missing-source')
  const receipt = await readHomeImportReceipt(target)
  if (receipt !== undefined && receipt.source === source) {
    return { source, target, steps: [], alreadyImported: true, copyCount: 0, skipCount: 0 }
  }
  const steps: HomeImportStep[] = []
  for (const category of categories) {
    const from = join(source, category.source)
    const to = join(target, category.target)
    if (!await exists(from)) {
      steps.push({ category: category.id, source: from, target: to, action: 'skip', reason: 'absent' })
      continue
    }
    steps.push(await exists(to)
      ? { category: category.id, source: from, target: to, action: 'skip', reason: 'exists' }
      : { category: category.id, source: from, target: to, action: 'copy' })
  }
  return {
    source,
    target,
    steps,
    alreadyImported: false,
    copyCount: steps.filter(step => step.action === 'copy').length,
    skipCount: steps.filter(step => step.action === 'skip').length,
  }
}

/**
 * Carry out a plan and record it.
 *
 * Each copy step is copied whole with locks and installed dependencies left
 * behind; nothing is overwritten. The receipt is written last, so an interrupted
 * run leaves no claim of success.
 * @param plan - the plan returned by {@link planHomeImport}.
 * @returns the receipt written, plus the category ids copied and skipped.
 */
export async function applyHomeImport(plan: HomeImportPlan): Promise<{
  receipt: HomeImportReceipt | undefined
  copied: readonly string[]
  skipped: readonly string[]
}> {
  const copies = plan.steps.filter(step => step.action === 'copy')
  const copied: string[] = []
  if (copies.length > 0) await mkdir(plan.target, { recursive: true })
  for (const step of copies) {
    await cp(step.source, step.target, {
      recursive: true,
      force: false,
      errorOnExist: false,
      filter: path => !skippedEntry(path),
    })
    copied.push(step.category)
  }
  const skipped = plan.steps.filter(step => step.action === 'skip').map(step => step.category)
  // A run that copied nothing has imported nothing: recording it would claim an
  // import that never happened and stop a later run from doing the work.
  if (plan.alreadyImported || copied.length === 0) return { receipt: undefined, copied, skipped }
  const receipt: HomeImportReceipt = {
    version: 1,
    importedAt: new Date().toISOString(),
    source: plan.source,
    categories: copied,
  }
  await writeFile(join(plan.target, RECEIPT_NAME), `${JSON.stringify(receipt, null, 2)}\n`, 'utf8')
  return { receipt, copied, skipped }
}
