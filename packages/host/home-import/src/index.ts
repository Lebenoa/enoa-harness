/**
 * The Web half of the guided home migration.
 *
 * Serves the same plan/apply pair the `enoa home import` command drives, so both
 * surfaces report identical work. Routes require an owner peer: the source home
 * holds credentials, and a non-owner must not be able to copy them.
 * @module @deepseek-ai/dsh-host-home-import
 */

import type { Context } from '@deepseek-ai/cordis'
import {
  applyHomeImport,
  describeHomePath,
  detectHomeInUse,
  dshHomePath,
  legacyDshHome,
  planHomeImport,
  readHomeImportReceipt,
} from '@deepseek-ai/dsh-home-paths'
import z from '@deepseek-ai/schemastery'
// Loads the `ctx.webServer` service declaration this plugin registers routes on.
import type {} from '@deepseek-ai/dsh-host-webserver'
import type { IncomingMessage, ServerResponse } from 'node:http'

/** Base path of the migration API. */
export const HOME_IMPORT_ROUTE = '/home-import/api'

/** Plugin name used by the Loader. */
export const name = 'host-home-import'
/** The routes exist only in a composition that serves the Web client. */
export const inject = ['webServer']

/**
 * Answer one request with JSON.
 * @param res - response to complete.
 * @param status - HTTP status code.
 * @param value - JSON-serializable body.
 * @returns nothing.
 */
function sendJson(res: ServerResponse, status: number, value: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(value))
}

/**
 * Read one JSON object body.
 * @param req - request to drain.
 * @returns the parsed object, or an empty object when the body is absent.
 */
async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  const text = Buffer.concat(chunks).toString('utf8').trim()
  if (text === '') return {}
  const parsed: unknown = JSON.parse(text)
  if (typeof parsed !== 'object' || parsed === null) {
    throw /* plain-error: malformed request body */ new Error('expected a JSON object body')
  }
  return parsed as Record<string, unknown>
}

/** Deployment choices for this host. */
export interface Config {
  /** Home to import from; defaults to the pre-rename home. */
  source?: string
  /** Home to import into; defaults to the current home. */
  target?: string
}

/** Loader validation for the two configurable homes. */
export const Config: z<Config> = z.object({
  source: z.string().description('home to import from; defaults to the pre-rename home'),
  target: z.string().description('home to import into; defaults to the current home'),
})

/**
 * Mount the migration routes.
 * @param ctx - plugin context carrying the Web server.
 * @returns nothing.
 */
export function apply(ctx: Context, config: Config = {}): void {
  const sourceHome = (): string => config.source ?? legacyDshHome()
  const targetHome = (): string => config.target ?? dshHomePath()

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: `${HOME_IMPORT_ROUTE}/status`,
    handler: async (_req, res, peer) => {
      if (peer?.principal.kind !== 'owner') {
        sendJson(res, 403, { code: 'forbidden', message: 'owner access required' })
        return
      }
      const source = sourceHome()
      const target = targetHome()
      const receipt = await readHomeImportReceipt(target).catch(() => undefined)
      const use = await detectHomeInUse(source)
      const plan = await planHomeImport(source, target).catch(() => undefined)
      sendJson(res, 200, {
        source: describeHomePath(source),
        target: describeHomePath(target),
        sourceExists: plan !== undefined,
        alreadyImported: plan?.alreadyImported === true,
        importedAt: receipt?.importedAt ?? null,
        inUse: use.inUse,
        reasons: [...use.reasons],
        copyCount: plan?.copyCount ?? 0,
        steps: (plan?.steps ?? []).map(step => ({
          category: step.category,
          action: step.action,
          reason: step.reason ?? null,
        })),
      })
    },
  }), 'home-import: status')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: `${HOME_IMPORT_ROUTE}/apply`,
    handler: async (req, res, peer) => {
      if (peer?.principal.kind !== 'owner') {
        sendJson(res, 403, { code: 'forbidden', message: 'owner access required' })
        return
      }
      if (req.method !== 'POST') {
        sendJson(res, 405, { code: 'method', message: 'POST required' })
        return
      }
      const body = await readBody(req).catch((): Record<string, unknown> => ({}))
      const force = body.force === true
      const source = sourceHome()
      const target = targetHome()
      const plan = await planHomeImport(source, target).catch((error: unknown) => error as Error)
      if (plan instanceof Error) {
        sendJson(res, 200, { ok: false, code: 'unavailable', message: plan.message })
        return
      }
      const use = await detectHomeInUse(source)
      if (use.inUse && !force) {
        sendJson(res, 200, { ok: false, code: 'in-use', reasons: [...use.reasons] })
        return
      }
      const applied = await applyHomeImport(plan).catch((error: unknown) => error as Error)
      if (applied instanceof Error) {
        sendJson(res, 200, { ok: false, code: 'failed', message: applied.message })
        return
      }
      sendJson(res, 200, { ok: true, copied: [...applied.copied], skipped: [...applied.skipped] })
    },
  }), 'home-import: apply')
}
