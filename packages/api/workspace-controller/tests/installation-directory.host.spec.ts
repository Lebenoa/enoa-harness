import { describe, expect, it } from 'vitest'
import { insideInstallationDirectory, validateInstallationDirectory } from '../src/installation-directory.ts'

describe('installation directory', () => {
  it.each([
    ['the directory itself', 'D:\\Enoa Harness', true],
    ['the directory with a trailing separator', 'D:\\Enoa Harness\\', true],
    ['a child', 'D:\\Enoa Harness\\workspace', true],
    ['a nested child spelled in another letter case', 'd:\\deepseek harness\\Projects\\Demo', true],
    ['a child whose name starts with two dots', 'D:\\Enoa Harness\\..cache', true],
    ['a sibling whose name starts with the directory name', 'D:\\Enoa Harness Projects\\demo', false],
    ['the parent', 'D:\\', false],
    ['a path that leaves the directory again', 'D:\\Enoa Harness\\..\\projects', false],
    ['another drive', 'E:\\Enoa Harness\\workspace', false],
    ['a network share', '\\\\server\\share\\Enoa Harness', false],
    ['a path that is not absolute', 'Enoa Harness\\workspace', false],
  ] as const)('judges %s by Windows path rules', (_case, path, inside) => {
    expect(insideInstallationDirectory(path, 'D:\\Enoa Harness')).toBe(inside)
  })

  it('accepts only a fully qualified Windows path as the configured directory', () => {
    expect(() => { validateInstallationDirectory('D:\\Enoa Harness') }).not.toThrow()
    expect(() => { validateInstallationDirectory('\\\\server\\share\\Enoa Harness') }).not.toThrow()
    for (const directory of ['relative', 'C:relative', '\\rooted', '/opt/dsh']) {
      expect(() => { validateInstallationDirectory(directory) }).toThrow('fully qualified Windows path')
    }
  })
})
