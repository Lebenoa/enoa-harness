/** Unit tests for the shared `PATH` prefix helper shell providers use. */
import { delimiter } from 'node:path'
import { describe, expect, it } from 'vitest'
import { withPrependedPath } from '../src/index.ts'

describe('withPrependedPath', () => {
  it('places directories first and keeps the inherited value verbatim after them', () => {
    const inherited = ['/usr/bin', '/bin'].join(delimiter)
    const after = withPrependedPath({ PATH: inherited, HOME: '/home/u' }, ['/harness/bin'])
    expect(after.PATH).toBe(['/harness/bin', inherited].join(delimiter))
    // Everything else survives untouched, and the input map is not mutated.
    expect(after.HOME).toBe('/home/u')
  })

  it('returns a fresh copy when there is nothing to prepend', () => {
    const before = { PATH: '/usr/bin' }
    const after = withPrependedPath(before)
    expect(after).toEqual(before)
    expect(after).not.toBe(before)
    expect(withPrependedPath({ PATH: '/usr/bin' }, [''])).toEqual(before)
  })

  it('keeps the platform spelling of the variable and never splits the value', () => {
    // Windows spells it `Path`; rewriting the key would leave both spellings
    // behind. The value passes through verbatim, so a drive-letter colon
    // (`C:`) inside it survives.
    const after = withPrependedPath({ Path: ['C:\\Windows', 'C:\\Tools'].join(delimiter) }, ['C:\\Harness'])
    expect(after.Path).toBe(['C:\\Harness', ['C:\\Windows', 'C:\\Tools'].join(delimiter)].join(delimiter))
  })

  it('falls back to the ambient PATH when the child env names none, so the child can still resolve ordinary commands', () => {
    // The composed map is the child's COMPLETE environment: the prefix alone
    // would strand it. The fallback reads the same name spelling the composed
    // map uses, so a Windows `Path` never picks up the parent's `PATH`.
    const ambient = process.env.PATH ?? ''
    const after = withPrependedPath({ HOME: '/home/u' }, ['/harness/bin'])
    expect(after.PATH).toBe(['/harness/bin', ambient].join(delimiter))
  })

  it('joins multiple directories in the given order ahead of the inherited value', () => {
    const after = withPrependedPath({ PATH: '/usr/bin' }, ['/a', '/b'])
    expect(after.PATH).toBe(['/a', '/b', '/usr/bin'].join(delimiter))
  })
})
