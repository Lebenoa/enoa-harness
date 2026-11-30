/** The synthesized chime: scheduling, reuse, and silent failure paths. */
import { describe, expect, it, vi } from 'vitest'
import { createChime, type ChimeAudioContext } from '../src/client/sound.ts'

interface Recorded {
  type: string
  frequency: number
  started: number
  stopped: number
  envelope: number[]
}

function fakeContext(state = 'running') {
  const tones: Recorded[] = []
  const resumed = vi.fn(() => Promise.resolve())
  const node = () => ({ connect: vi.fn() })
  const context: ChimeAudioContext & { tones: Recorded[]; resumed: typeof resumed } = {
    currentTime: 10,
    state,
    destination: {},
    resume: resumed,
    createOscillator: () => {
      const tone: Recorded = { type: '', frequency: 0, started: 0, stopped: 0, envelope: [] }
      const oscillator = {
        ...node(),
        type: '',
        frequency: {
          get value() { return tone.frequency },
          set value(next: number) { tone.frequency = next },
        },
        start: (when: number) => { tone.started = when },
        stop: (when: number) => { tone.stopped = when },
      }
      Object.defineProperty(oscillator, 'type', {
        get: () => tone.type,
        set: (next: string) => { tone.type = next },
        enumerable: true,
        configurable: true,
      })
      tones.push(tone)
      return oscillator
    },
    createGain: () => ({
      ...node(),
      gain: {
        setValueAtTime: (value: number) => { tones.at(-1)?.envelope.push(value) },
        linearRampToValueAtTime: (value: number) => { tones.at(-1)?.envelope.push(value) },
        exponentialRampToValueAtTime: (value: number) => { tones.at(-1)?.envelope.push(value) },
      },
    }),
    tones,
    resumed,
  }
  return context
}

describe('createChime', () => {
  it('plays two scheduled sine tones and reuses one context', () => {
    const audio = fakeContext('suspended')
    const factory = vi.fn(() => audio)
    const chime = createChime(factory)
    chime.play()
    expect(factory).toHaveBeenCalledOnce()
    expect(audio.resumed).toHaveBeenCalledOnce()
    expect(audio.tones.map(tone => tone.frequency)).toEqual([880, 1318.51])
    expect(audio.tones.map(tone => tone.started)).toEqual([10, 10.1])
    expect(audio.tones.every(tone => tone.type === 'sine')).toBe(true)
    expect(audio.tones[0]?.stopped).toBeCloseTo(10.12)
    chime.play()
    expect(factory).toHaveBeenCalledOnce()
    expect(audio.tones).toHaveLength(4)
  })

  it('stays silent without a context and never retries a failed one', () => {
    const missing = vi.fn(() => undefined)
    expect(() => { createChime(missing).play() }).not.toThrow()
    expect(missing).toHaveBeenCalledOnce()

    const broken = vi.fn(() => { throw new Error('no audio device') })
    const chime = createChime(broken)
    expect(() => { chime.play() }).not.toThrow()
    expect(() => { chime.play() }).not.toThrow()
    expect(broken).toHaveBeenCalledOnce()
  })

  it('scales the envelope peak with the requested volume and clamps it', () => {
    const audio = fakeContext()
    const chime = createChime(() => audio)
    chime.play(0.5)
    // Each tone rises to half the full peak (0.06 * 0.5) after the attack ramp.
    for (const tone of audio.tones) expect(tone.envelope).toContain(0.03)
    chime.play(2)
    expect(audio.tones[2]?.envelope).toContain(0.06)
    chime.play(-1)
    expect(audio.tones[4]?.envelope).toContain(0)
  })
})
