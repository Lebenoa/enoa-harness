import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  AGENTS_HOME_DIR_NAME,
  DEFAULT_AGENTS_HOME_DISPLAY,
  DEFAULT_DSH_HOME_DISPLAY,
  describeHomePath,
  DSH_HOME_DIR_NAME,
  LEGACY_DSH_HOME_DIR_NAME,
  LEGACY_DSH_HOME_DISPLAY,
  adoptLegacyDshHome,
  agentsHomeDisplay,
  canonicalizeWatchPath,
  defaultAgentsHome,
  defaultDshHome,
  dshCachePath,
  dshHomeDisplay,
  dshHomePath,
  dshPath,
  expandHomePath,
  legacyDshHome,
  resolveAgentsHome,
  resolveDshHome,
} from '@deepseek-ai/dsh-home-paths'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('enoa path helpers', () => {
  it('owns the shared default DSH home directory name', () => {
    expect(DSH_HOME_DIR_NAME).toBe('.enoa')
    expect(DEFAULT_DSH_HOME_DISPLAY).toBe('~/.enoa')
    expect(defaultDshHome()).toBe(join(homedir(), '.enoa'))
    expect(LEGACY_DSH_HOME_DIR_NAME).toBe('.dsh')
    expect(LEGACY_DSH_HOME_DISPLAY).toBe('~/.dsh')
    expect(legacyDshHome()).toBe(join(homedir(), '.dsh'))
  })

  it('expands tilde paths without changing non-tilde paths', () => {
    expect(expandHomePath('~')).toBe(homedir())
    expect(expandHomePath('~/.enoa')).toBe(join(homedir(), '.enoa'))
    expect(expandHomePath('~\\.enoa')).toBe(join(homedir(), '.enoa'))
    expect(expandHomePath('/tmp/.enoa')).toBe('/tmp/.enoa')
    expect(expandHomePath('~other/.enoa')).toBe('~other/.enoa')
  })

  it('resolves explicit path before ENOA_HOME and the default', () => {
    const envHome = join(homedir(), 'env-dsh')

    expect(resolveDshHome('/tmp/explicit-dsh', { ENOA_HOME: '~/env-dsh' })).toBe(resolve('/tmp/explicit-dsh'))
    expect(resolveDshHome(undefined, { ENOA_HOME: '~/env-dsh' })).toBe(envHome)
    expect(resolveDshHome(undefined, {})).toBe(defaultDshHome())
  })

  it('treats an empty or whitespace-only ENOA_HOME as unset', () => {
    expect(resolveDshHome(undefined, { ENOA_HOME: '' })).toBe(defaultDshHome())
    expect(resolveDshHome(undefined, { ENOA_HOME: '   ' })).toBe(defaultDshHome())
  })

  it('joins child segments onto the resolved ENOA_HOME', () => {
    vi.stubEnv('ENOA_HOME', '~/env-dsh')
    expect(dshHomePath()).toBe(join(homedir(), 'env-dsh'))
    expect(dshHomePath('storages', 'cache')).toBe(join(homedir(), 'env-dsh', 'storages', 'cache'))
  })

  it('labels the default, adopted, and configured homes', () => {
    expect(dshHomeDisplay(resolve(defaultDshHome()))).toBe('~/.enoa')
    expect(dshHomeDisplay(resolve(legacyDshHome()))).toBe('~/.dsh')
    expect(dshHomeDisplay('/some/other/root')).toBe('$ENOA_HOME')
  })

  it('adopts the pre-rename home only when it is the sole candidate', async () => {
    const root = await mkdtemp(join(tmpdir(), 'dsh-home-adopt-'))
    const current = join(root, '.enoa')
    const legacy = join(root, '.dsh')
    try {
      await mkdir(legacy)
      const adopted = { ENOA_HOME: undefined } as NodeJS.ProcessEnv
      expect(adoptLegacyDshHome(adopted, { current, legacy })).toBe(legacy)
      // The adopted home is exported, so later resolutions and child processes agree.
      expect(adopted.ENOA_HOME).toBe(legacy)

      expect(adoptLegacyDshHome({ ENOA_HOME: '~/elsewhere' }, { current, legacy })).toBeUndefined()

      await mkdir(current)
      expect(adoptLegacyDshHome({}, { current, legacy })).toBeUndefined()
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('leaves the default home when the pre-rename home is absent', async () => {
    const root = await mkdtemp(join(tmpdir(), 'dsh-home-absent-'))
    try {
      const env = {} as NodeJS.ProcessEnv
      expect(adoptLegacyDshHome(env, { current: join(root, '.enoa'), legacy: join(root, '.dsh') })).toBeUndefined()
      expect(env.ENOA_HOME).toBeUndefined()
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('owns the shared default agents home directory name', () => {
    expect(AGENTS_HOME_DIR_NAME).toBe('.agents')
    expect(DEFAULT_AGENTS_HOME_DISPLAY).toBe('~/.agents')
    expect(defaultAgentsHome()).toBe(join(homedir(), '.agents'))
  })

  it('resolves an explicit agents home before DSH_AGENTS_HOME and the default', () => {
    const envHome = join(homedir(), 'env-agents')

    expect(resolveAgentsHome('/tmp/explicit-agents', { DSH_AGENTS_HOME: '~/env-agents' })).toBe(resolve('/tmp/explicit-agents'))
    expect(resolveAgentsHome(undefined, { DSH_AGENTS_HOME: '~/env-agents' })).toBe(envHome)
    expect(resolveAgentsHome(undefined, {})).toBe(defaultAgentsHome())
  })

  it('treats an empty or whitespace-only DSH_AGENTS_HOME as unset', () => {
    expect(resolveAgentsHome(undefined, { DSH_AGENTS_HOME: '' })).toBe(defaultAgentsHome())
    expect(resolveAgentsHome(undefined, { DSH_AGENTS_HOME: '   ' })).toBe(defaultAgentsHome())
  })

  it('labels a resolved agents home by whether it is the default root', () => {
    expect(agentsHomeDisplay(resolve(defaultAgentsHome()))).toBe('~/.agents')
    expect(agentsHomeDisplay('/some/other/root')).toBe('$DSH_AGENTS_HOME')
  })

  it.each([
    [undefined, join(homedir(), '.enoa')],
    ['', join(homedir(), '.enoa')],
    ['   ', join(homedir(), '.enoa')],
    ['~/env-dsh', join(homedir(), 'env-dsh')],
    ['./relative-dsh', resolve('./relative-dsh')],
  ] as const)('resolves cache paths with ENOA_HOME=%j', (home, expectedHome) => {
    vi.stubEnv('ENOA_HOME', home)
    try {
      expect(dshCachePath()).toBe(join(expectedHome, 'cache'))
      expect(dshCachePath('models', 'index.json')).toBe(join(expectedHome, 'cache', 'models', 'index.json'))
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('resolves configured cache homes before the environment', () => {
    vi.stubEnv('ENOA_HOME', '~/env-dsh')
    try {
      expect(dshCachePath({ dshHome: '~/explicit-dsh' })).toBe(join(homedir(), 'explicit-dsh', 'cache'))
      expect(dshCachePath({ dshHome: './explicit-dsh' }, 'attachments', 'request-images'))
        .toBe(resolve('./explicit-dsh/cache/attachments/request-images'))
      expect(dshCachePath({}, 'attachments')).toBe(join(homedir(), 'env-dsh', 'cache', 'attachments'))
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it.each([
    [undefined, join(homedir(), '.enoa')],
    ['', join(homedir(), '.enoa')],
    ['~/env-dsh', join(homedir(), 'env-dsh')],
    ['./relative-dsh', resolve('./relative-dsh')],
  ] as const)('resolves category paths with ENOA_HOME=%j', (home, expectedHome) => {
    vi.stubEnv('ENOA_HOME', home)
    for (const category of ['config', 'data', 'state', 'cache', 'backup'] as const) {
      expect(dshPath(category)).toBe(join(expectedHome, category))
      expect(dshPath(category, 'owner', 'file.json')).toBe(join(expectedHome, category, 'owner', 'file.json'))
    }
  })

  it('resolves a configured category home before the environment', () => {
    vi.stubEnv('ENOA_HOME', '~/env-dsh')
    expect(dshPath({ category: 'state', dshHome: '~/explicit-dsh' }, 'logs')).toBe(join(homedir(), 'explicit-dsh', 'state', 'logs'))
    expect(dshPath({ category: 'data', dshHome: undefined })).toBe(join(homedir(), 'env-dsh', 'data'))
  })

  it('canonicalizes a watcher ancestor while preserving a missing suffix', async () => {
    const root = await mkdtemp(join(tmpdir(), 'dsh-watch-path-'))
    const target = join(root, 'target')
    const alias = join(root, 'alias')
    try {
      await mkdir(target)
      await symlink(target, alias, process.platform === 'win32' ? 'junction' : 'dir')
      await expect(canonicalizeWatchPath(alias)).resolves.toBe(await realpath(target))
      await expect(canonicalizeWatchPath(join(alias, 'later', 'config.yml'))).resolves.toBe(
        join(await realpath(target), 'later', 'config.yml'),
      )
      const file = join(root, 'file')
      await writeFile(file, 'not a directory')
      await expect(canonicalizeWatchPath(join(file, 'child'))).rejects.toMatchObject({ code: 'ENOTDIR' })
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('names each default home distinctly and leaves other paths alone', () => {
    expect(describeHomePath(defaultDshHome())).toBe(DEFAULT_DSH_HOME_DISPLAY)
    expect(describeHomePath(legacyDshHome())).toBe(LEGACY_DSH_HOME_DISPLAY)
    expect(describeHomePath(join(tmpdir(), 'somewhere-else'))).toBe(join(tmpdir(), 'somewhere-else'))
  })
})
