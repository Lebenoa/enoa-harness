/** Synthesized two-tone chime: no audio asset to fetch, license, or cache. */

interface Tone {
  readonly frequency: number
  /** Start offset in seconds from the first tone. */
  readonly start: number
  readonly duration: number
}

const TONES: readonly Tone[] = [
  { frequency: 880, start: 0, duration: 0.12 },
  { frequency: 1318.51, start: 0.1, duration: 0.2 },
]
const PEAK_GAIN = 0.06

/** Structural slice of WebAudio the chime plays through. */
export interface ChimeAudioNode {
  /**
   * Connect this node to one target.
   * @param target - destination node.
   */
  connect(target: object): void
}

/** Oscillator slice: a sine wave started and stopped on a timeline. */
export interface ChimeOscillator extends ChimeAudioNode {
  type: string
  readonly frequency: { value: number }
  /**
   * Schedule the start.
   * @param when - context time in seconds.
   */
  start(when: number): void
  /**
   * Schedule the stop.
   * @param when - context time in seconds.
   */
  stop(when: number): void
}

/** Gain slice: the envelope keeping each tone short and quiet. */
export interface ChimeGain extends ChimeAudioNode {
  readonly gain: {
    setValueAtTime(value: number, when: number): void
    linearRampToValueAtTime(value: number, when: number): void
    exponentialRampToValueAtTime(value: number, when: number): void
  }
}

/** Audio context slice, structurally satisfied by `AudioContext`. */
export interface ChimeAudioContext {
  readonly currentTime: number
  readonly state: string
  readonly destination: object
  resume(): Promise<void>
  createOscillator(): ChimeOscillator
  createGain(): ChimeGain
}

/** Create the audio context a play call uses, or undefined where the browser has none. */
export type AudioContextFactory = () => ChimeAudioContext | undefined

/** A playable chime; calls after the first reuse one audio context. */
export interface Chime {
  /**
   * Play the chime; a blocked or unsupported browser stays silent.
   * @param volume - loudness multiplier from 0 (silent) to 1 (full); the default plays at full volume.
   */
  play(volume?: number): void
}

/**
 * Browser default: one AudioContext, created on the first play so the page
 * does not hold an audio device open before the user asks for sound.
 * @returns a factory that resolves the context constructor if the browser exposes one.
 */
function browserAudioContext(): ChimeAudioContext | undefined {
  const global = globalThis as {
    AudioContext?: new () => AudioContext
    webkitAudioContext?: new () => AudioContext
  }
  const Ctor = global.AudioContext ?? global.webkitAudioContext
  return Ctor === undefined ? undefined : new Ctor()
}

/**
 * Build a chime over a context factory.
 * @param createContext - resolves the audio context; called once, on first play.
 * @returns the chime usable from notification and preview paths.
 */
export function createChime(createContext: AudioContextFactory = browserAudioContext): Chime {
  let context: ChimeAudioContext | undefined
  let failed = false
  return {
    play(volume = 1) {
      if (failed) return
      try {
        context ??= createContext()
        if (context === undefined) { failed = true; return }
        if (context.state === 'suspended') void context.resume().catch(() => {})
        const start = context.currentTime
        const peak = PEAK_GAIN * Math.min(Math.max(volume, 0), 1)
        for (const tone of TONES) {
          const oscillator = context.createOscillator()
          const gain = context.createGain()
          oscillator.type = 'sine'
          oscillator.frequency.value = tone.frequency
          gain.gain.setValueAtTime(0, start + tone.start)
          gain.gain.linearRampToValueAtTime(peak, start + tone.start + 0.02)
          gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.start + tone.duration)
          oscillator.connect(gain)
          gain.connect(context.destination)
          oscillator.start(start + tone.start)
          oscillator.stop(start + tone.start + tone.duration)
        }
      } catch (_unsupportedAudio) {
        // A refused or unavailable audio device leaves the notification silent.
        failed = true
      }
    },
  }
}
