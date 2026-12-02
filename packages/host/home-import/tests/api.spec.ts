/**
 * The migration API: who may read it, what it reports, and when it refuses.
 *
 * Both homes are supplied through config so these specs never touch the real
 * `~/.dsh` on the machine running them.
 */
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { apply, HOME_IMPORT_ROUTE } from '../src/index.ts'

const roots: string[] = []

/** A populated source home beside an empty target home. */
async function homes(): Promise<{ source: string; target: string; close: () => Promise<void> }> {
  const root = await mkdtemp(join(tmpdir(), 'home-import-api-'))
  roots.push(root)
  const source = join(root, '.dsh')
  const target = join(root, '.enoa')
  await mkdir(join(source, 'sessions'), { recursive: true })
  await writeFile(join(source, 'sessions', 'session.v4.jsonl'), '{}\n', 'utf8')
  await writeFile(join(source, '.credentials.yaml'), 'token: secret\n', 'utf8')
  return { source, target, close: async () => { await rm(root, { recursive: true, force: true }) } }
}

type Handler = (req: unknown, res: unknown, peer?: unknown) => Promise<void>

/** Register the plugin into a stubbed host and return its handlers by path. */
function mount(config: { source: string; target: string }): Map<string, Handler> {
  const routes = new Map<string, Handler>()
  const ctx = {
    webServer: {
      register: ({ path, handler }: { path: string; handler: Handler }) => {
        routes.set(path, handler)
        return () => { routes.delete(path) }
      },
    },
    effect: (factory: () => unknown) => factory(),
  }
  apply(ctx as never, config)
  return routes
}

/** Drive one handler with a request body and peer, capturing the response. */
async function call(
  handler: Handler,
  options: { method?: string; body?: unknown; owner?: boolean } = {},
): Promise<{ status: number; body: Record<string, unknown> }> {
  const payload = options.body === undefined ? [] : [Buffer.from(JSON.stringify(options.body))]
  const request = Object.assign((async function* () { for (const chunk of payload) yield chunk })(), {
    method: options.method ?? 'POST',
  })
  let status = 0
  let text = ''
  const response = {
    writeHead: (code: number) => { status = code },
    end: (value: string) => { text = value },
  }
  await handler(request, response, options.owner === false ? { principal: { kind: 'guest' } } : { principal: { kind: 'owner' } })
  return { status, body: JSON.parse(text) as Record<string, unknown> }
}

afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true })
})

describe('migration API', () => {
  it('registers one status and one apply route', async () => {
    const { source, target, close } = await homes()
    try {
      expect([...mount({ source, target }).keys()]).toEqual([
        `${HOME_IMPORT_ROUTE}/status`,
        `${HOME_IMPORT_ROUTE}/apply`,
      ])
    } finally { await close() }
  })

  it('reports the plan and the homes, naming each separately', async () => {
    const { source, target, close } = await homes()
    try {
      const response = await call(mount({ source, target }).get(`${HOME_IMPORT_ROUTE}/status`)!, { method: 'GET' })
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ source, target, sourceExists: true, alreadyImported: false, copyCount: 2 })
      expect(response.body.steps).toEqual([
        { category: 'sessions', action: 'copy', reason: null },
        { category: 'credentials', action: 'copy', reason: null },
        { category: 'attachments', action: 'skip', reason: 'absent' },
        { category: 'plugins', action: 'skip', reason: 'absent' },
        { category: 'profiles', action: 'skip', reason: 'absent' },
      ])
    } finally { await close() }
  })

  it('refuses to describe or copy a home to a non-owner', async () => {
    const { source, target, close } = await homes()
    try {
      const routes = mount({ source, target })
      for (const path of [`${HOME_IMPORT_ROUTE}/status`, `${HOME_IMPORT_ROUTE}/apply`]) {
        const response = await call(routes.get(path)!, { owner: false })
        expect(response).toMatchObject({ status: 403, body: { code: 'forbidden' } })
      }
    } finally { await close() }
  })

  it('refuses to copy a source that looks live', async () => {
    const { source, target, close } = await homes()
    try {
      const response = await call(mount({ source, target }).get(`${HOME_IMPORT_ROUTE}/apply`)!, { body: {} })
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ ok: false, code: 'in-use' })
      expect(Array.isArray(response.body.reasons)).toBe(true)
      await expect(stat(join(target, 'sessions'))).rejects.toThrow(/ENOENT/u)
    } finally { await close() }
  })

  it('copies when the person forces it, and reports what moved', async () => {
    const { source, target, close } = await homes()
    try {
      const response = await call(mount({ source, target }).get(`${HOME_IMPORT_ROUTE}/apply`)!, { body: { force: true } })
      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ ok: true, copied: ['sessions', 'credentials'] })
      expect(await readFile(join(target, 'sessions', 'session.v4.jsonl'), 'utf8')).toBe('{}\n')
      expect(await readFile(join(source, 'sessions', 'session.v4.jsonl'), 'utf8')).toBe('{}\n')
    } finally { await close() }
  })

  it('answers 405 for a non-POST apply', async () => {
    const { source, target, close } = await homes()
    try {
      const response = await call(mount({ source, target }).get(`${HOME_IMPORT_ROUTE}/apply`)!, { method: 'GET' })
      expect(response).toMatchObject({ status: 405, body: { code: 'method' } })
    } finally { await close() }
  })

  it('reports an absent source rather than failing the page', async () => {
    const root = await mkdtemp(join(tmpdir(), 'home-import-none-'))
    roots.push(root)
    const response = await call(
      mount({ source: join(root, 'missing'), target: join(root, 'target') }).get(`${HOME_IMPORT_ROUTE}/status`)!,
      { method: 'GET' },
    )
    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ sourceExists: false, copyCount: 0, steps: [] })
  })
})
