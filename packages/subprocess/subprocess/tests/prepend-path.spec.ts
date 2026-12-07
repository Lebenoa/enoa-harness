/** Unit tests for the shared `PATH` prefix helper shell providers use. */
import { delimiter } from 'node:path'
import { describe, expect, it } from 'vitest'
import { withPrependedPath } from '../src/index.ts'

describe('withPrependedPath', () => {
  it('places directories first and keeps the inherited entries after them', () => {
    const before = { PATH: ['/usr/bin', '/bin'].join(delimiter), HOME: '/home/u' }
    const after = withPrependedPath(before, ['/harness/bin'])
    expect(after.PATH).toBe(['/harness/bin', '/usr/bin', '/bin'].join(delimiter))
    // Everything else survives untouched, and the input map is not mutated.
    expect(after.HOME).toBe('/home/u')
    expect(before.PATH).toBe(['/usr/bin', '/bin'].join(delimiter))
  })

  it('returns a fresh copy when there is nothing to prepend', () => {
    const before = { PATH: '/usr/bin' }
    const after = withPrependedPath(before)
    expect(after).toEqual(before)
    expect(after).not.toBe(before)
    expect(withPrependedPath({ PATH: '/usr/bin' }, [''])).toEqual(before)
  })

  it('keeps the platform spelling of the variable and drops repeated entries', () => {
    // Windows spells it `Path`; rewriting the key would leave both spellings behind.
    const after = withPrependedPath({ Path: ['C:\\Windows', 'C:\\Tools'].join(delimiter) }, ['C:\\Harness', 'C:\\Tools'])
    expect(after).toEqual({ Path: ['C:\\Harness', 'C:\\Tools', 'C:\\Windows'].join(delimiter) })
  })

  it('adds the prefix when the child inherits no PATH at all', () => {
    expect(withPrependedPath({ HOME: '/home/u' }, ['/harness/bin']))
      .toEqual({ HOME: '/home/u', PATH: '/harness/bin' })
  })
})
