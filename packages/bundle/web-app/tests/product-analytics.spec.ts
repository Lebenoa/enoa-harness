/** The shipped Web composition mounts no desktop product-analytics collection. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseEntryYaml } from '@deepseek-ai/cordis-plugin-include'

describe('web-app product analytics', () => {
  it('mounts no product-analytics or desktop telemetry row', () => {
    const root = fileURLToPath(new URL('..', import.meta.url))
    const manifest = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>
      dsh?: { bundle?: { patch?: string } }
    }
    const parsed = parseEntryYaml(readFileSync(resolve(root, 'cordis.patch.yml'), 'utf8')) as Array<{
      insert?: Array<{ id?: string }>
    }>
    const rows = parsed.flatMap(patch => patch.insert ?? [])
    expect(rows.filter(row => row.id === 'product-analytics')).toHaveLength(0)
    expect(rows.filter(row => row.id === 'desktop-product-telemetry')).toHaveLength(0)
    expect(manifest.dependencies).not.toHaveProperty('@deepseek-ai/dsh-client-product-analytics')
    expect(manifest.dependencies).not.toHaveProperty('@deepseek-ai/dsh-host-product-telemetry-otel')
  })

  it('ships no DeepSeek account, notification, or web-search client surface', () => {
    const root = fileURLToPath(new URL('..', import.meta.url))
    const parsed = parseEntryYaml(readFileSync(resolve(root, 'cordis.patch.yml'), 'utf8')) as Array<{
      insert?: Array<{ name?: string }>
    }>
    const names = parsed.flatMap(patch => patch.insert ?? []).map(row => row.name)
    for (const name of [
      '@deepseek-ai/dsh-client-ui-settings-account',
      '@deepseek-ai/dsh-client-ui-account-notifications',
      '@deepseek-ai/dsh-client-ui-settings-web-search',
    ]) expect(names).not.toContain(name)
  })
})
