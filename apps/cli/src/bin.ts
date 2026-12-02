#!/usr/bin/env node
/**
 * Command-line entry for enoa.
 * @module @deepseek-ai/dsh/bin
 */

/* v8 ignore file -- built-bin acceptance exercises this self-executing dispatch. */

import { getDshRuntimeVersion, loadLayeredEnv, StartupError } from '@deepseek-ai/dsh-app-boot'
import { adoptLegacyDshHome, resolveDshHome } from '@deepseek-ai/dsh-home-paths'
import { parseDshArgs, takeAdoptLegacyHome } from './args.ts'
import { reportStartupFailure } from './startup-diagnostics.ts'
import type { RunProfileOptions } from './profile-boot.ts'

/** Installation-owned dependencies supplied by a packaged CLI launcher. */
export type RunCliOptions = Pick<RunProfileOptions, 'packageManager'> & {
  /** Permit plugin commands for Desktop's existing profile; reserved for its installed carrier. */
  manageDesktopProfile?: boolean
}

/**
 * Run the public enoa command-line interface.
 * @param options - Package runtime and Desktop profile access supplied by the installation.
 * @returns a promise that settles when the selected command mode finishes.
 */
export async function runCli(options: RunCliOptions = {}): Promise<void> {
  // Resolve the user-data home before any layer reads it. Isolation is the default:
  // `~/.enoa` is used and an existing `~/.dsh` is left alone, so the pre-rename
  // harness keeps working beside this one. Sharing that home is opt-in, because
  // the newer build writes a session format the older one cannot open.
  const { args, adoptLegacyHome } = takeAdoptLegacyHome(process.argv.slice(2))
  if (adoptLegacyHome) adoptLegacyDshHome()
  const version = getDshRuntimeVersion()
  const { manageDesktopProfile, ...profileOptions } = options
  const invocation = parseDshArgs(args, version, manageDesktopProfile)

  switch (invocation.mode) {
    case 'exit':
      process.exitCode = invocation.exitCode
      return
    case 'profile': {
      const { runProfile } = await import('./profile-boot.ts')
      try {
        await runProfile({
          environment: loadLayeredEnv('enoa'),
          profile: invocation.profile,
          fromDefaultProfile: invocation.fromDefaultProfile,
          patchFiles: invocation.patches,
          args: invocation.args,
          ...profileOptions,
        })
      } catch (error) {
        if (!(error instanceof StartupError)) throw error
        await reportStartupFailure(error, { home: resolveDshHome(), version, profile: invocation.profile })
        process.exit(1)
      }
      break
    }
    case 'plugin': {
      const { runPlugin } = await import('./plugin.ts')
      process.exitCode = await runPlugin(invocation.profile, invocation.args, options.packageManager)
      break
    }
    case 'home': {
      const { runHomeImport } = await import('./home-import.ts')
      process.exitCode = await runHomeImport({
        dryRun: invocation.dryRun,
        force: invocation.force,
        source: invocation.source,
      }, {
        write: (line) => { process.stdout.write(`${line}\n`) },
        writeError: (line) => { process.stderr.write(`${line}\n`) },
      })
      break
    }
    case 'dump-config': {
      const { runDumpConfig } = await import('./dump-config.ts')
      runDumpConfig(
        invocation.profile,
        invocation.defaultOnly,
        invocation.patches,
        invocation.fromDefaultProfile,
      )
      break
    }
    case 'dump-config-schema': {
      const { runDumpConfigSchema } = await import('./dump-config-schema.ts')
      await runDumpConfigSchema(invocation.profile, invocation.patches, invocation.fromDefaultProfile)
      break
    }
    default:
      invocation satisfies never
      throw new Error(`enoa: unhandled invocation mode ${JSON.stringify(invocation)}`)
  }
}

if (import.meta.main) {
  await runCli()
}
