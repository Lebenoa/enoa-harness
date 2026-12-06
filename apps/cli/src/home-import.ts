/**
 * `enoa home import`: carry a pre-rename home into the current one.
 *
 * Drives the same plan/apply pair the Web panel uses, so both surfaces report
 * identical work. Nothing here touches the source home: the import is a copy,
 * which is what lets the old harness keep running beside this one.
 * @module @deepseek-ai/dsh/home-import
 */

import {
  applyHomeImport,
  describeHomePath,
  detectHomeInUse,
  dshHomePath,
  HomeImportError,
  legacyDshHome,
  planHomeImport,
  readHomeImportReceipt,
} from '@deepseek-ai/dsh-home-paths'
import type { HomeImportPlan } from '@deepseek-ai/dsh-home-paths'

/** Where the command reports progress. */
export interface HomeImportIo {
  /** One user-facing line on standard output. */
  write(line: string): void
  /** One user-facing line on standard error. */
  writeError(line: string): void
}

/** Nothing to do, or the copy succeeded. */
const OK = 0
/** The copy started but failed partway. */
const FAILED = 1
/** The request was refused before anything was written. */
const REFUSED = 2

/** Naming one home without implying the other; shared with the Web panel. */
const describe = describeHomePath

/**
 * Run the import command.
 * @param options - `dryRun` prints the plan only; `source` and `target` override the defaults.
 * @param io - sink for user-facing output, injected so tests read it instead of the terminal.
 * @returns the process exit code.
 */
export async function runHomeImport(
  options: { dryRun: boolean; force?: boolean; source?: string | undefined; target?: string | undefined },
  io: HomeImportIo,
): Promise<number> {
  const source = options.source ?? legacyDshHome()
  const target = options.target ?? dshHomePath()

  let plan: HomeImportPlan
  try {
    plan = await planHomeImport(source, target)
  } catch (error) {
    // A missing source is not a failure: most machines never ran the old harness.
    if (error instanceof HomeImportError && error.code === 'missing-source') {
      io.write(`No pre-rename home at ${describe(source)}; nothing to import.`)
      return OK
    }
    io.writeError(`enoa home import: ${(error as Error).message}`)
    return REFUSED
  }

  if (plan.alreadyImported) {
    const receipt = await readHomeImportReceipt(target)
    io.write(`${describe(source)} was already imported into ${describe(target)} on ${receipt?.importedAt ?? 'an earlier run'}.`)
    return OK
  }
  if (plan.steps.length === 0) {
    io.write('Nothing to import.')
    return OK
  }

  // Copying a home another harness is writing to can capture a half-written
  // session store, so the caller is told which signals were seen and must opt in.
  const use = await detectHomeInUse(source)
  if (use.inUse) {
    if (options.dryRun) {
      io.write(`Warning: ${describe(source)} looks in use:`)
      for (const reason of use.reasons) io.write(`  ${reason}`)
    } else if (options.force !== true) {
      io.writeError(`enoa home import: ${describe(source)} looks in use, so copying it could capture a half-written store:`)
      for (const reason of use.reasons) io.writeError(`  ${reason}`)
      io.writeError('Close the other harness, or re-run with --force to copy anyway.')
      return REFUSED
    }
  }

  for (const step of plan.steps) {
    const relative = step.target.slice(target.length).replace(/^[\\/]/u, '')
    let message: string
    if (step.action === 'copy') {
      message = `copy   ${step.category} -> ${describe(target)}/${relative}`
    } else if (step.reason === 'absent') {
      message = `skip   ${step.category} (not in the source home)`
    } else {
      message = `skip   ${step.category} (already present)`
    }
    io.write(message)
  }
  if (options.dryRun) {
    io.write(`Dry run: ${plan.copyCount} to copy, ${plan.skipCount} to skip. Re-run without --dry-run to apply.`)
    return OK
  }

  try {
    const applied = await applyHomeImport(plan)
    if (applied.copied.length === 0) {
      io.write('Nothing to import: every category is already present in the target home.')
      return OK
    }
    io.write(`Imported ${applied.copied.join(', ')} into ${describe(target)}.`)
    io.write(`Left ${describe(source)} untouched; delete it whenever you no longer need the old harness.`)
    return OK
  } catch (error) {
    io.writeError(`enoa home import: ${(error as Error).message}`)
    return FAILED
  }
}
