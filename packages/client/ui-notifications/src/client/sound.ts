/** Synthesized notification sounds and stored audio files, played through one WebAudio output stage. */

import type { NotificationSoundId } from '../settings.ts'

/** Built-in sound this engine synthesizes; `custom` plays a stored file instead. */
export type BuiltinSoundId = Exclude<NotificationSoundId, 'custom'>

interface Tone {
  readonly frequency: number
  /** Start offset in seconds from the first tone. */
  readonly start: number
  readonly duration: number
}

/** One synthesized sound: its waveform, relative loudness, and scheduled tones. */
interface Preset {
  /** Waveform carrying the tones; both choices stay soft at notification loudness. */
  readonly wave: 'sine' | 'triangle'
  /** Peak-gain factor that keeps presets at a similar perceived loudness. */
  readonly level: number
  readonly tones: readonly Tone[]
}

const PRESETS: Record<BuiltinSoundId, Preset> = {
  chime: {
    wave: 'sine',
    level: 1,
    tones: [
      { frequency: 880, start: 0, duration: 0.12 },
      { frequency: 1318.51, start: 0.1, duration: 0.2 },
    ],
  },
  bell: {
    wave: 'sine',
    level: 0.6,
    tones: [
      { frequency: 1046.5, start: 0, duration: 0.8 },
      { frequency: 1568, start: 0, duration: 0.55 },
      { frequency: 2637, start: 0.02, duration: 0.35 },
    ],
  },
  ping: {
    wave: 'sine',
    level: 0.9,
    tones: [
      { frequency: 1760, start: 0, duration: 0.07 },
    ],
  },
  pulse: {
    wave: 'triangle',
    level: 0.8,
    tones: [
      { frequency: 523.25, start: 0, duration: 0.1 },
      { frequency: 659.25, start: 0.16, duration: 0.12 },
    ],
  },
}

/** Peak of one synthesized tone at full volume, before the preset level and the user's volume. */
const PEAK_GAIN = 0.2

/** Structural slice of WebAudio the presets and stored files play through. */
export interface ChimeAudioNode {
  /**
   * Connect this node to one target.
   * @param target - destination node.
   */
  connect(target: object): void
}

/** Oscillator slice: a wave started and stopped on a timeline. */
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

/** Buffer slice: one decoded file scheduled on the context timeline. */
export interface ChimeBufferSource extends ChimeAudioNode {
  buffer: object | null
  /**
   * Schedule the start.
   * @param when - context time in seconds.
   */
  start(when: number): void
}

/** Gain slice: the per-tone envelope and the shared output stage. */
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
  createBufferSource(): ChimeBufferSource
  /**
   * Decode one encoded audio file.
   * @param data - encoded bytes.
   * @returns the decoded buffer.
   */
  decodeAudioData(data: ArrayBuffer): Promise<object>
}

/** Create the audio context a play call uses, or undefined where the browser has none. */
export type AudioContextFactory = () => ChimeAudioContext | undefined

/** A playable sound set; calls after the first reuse one audio context and output stage. */
export interface SoundPlayer {
  /**
   * Play one built-in sound; a blocked or unsupported browser stays silent.
   * @param sound - preset to synthesize.
   * @param volume - loudness multiplier where 1 is the setting's 100 percent; values above 1 amplify.
   */
  play(sound: BuiltinSoundId, volume?: number): void
  /**
   * Play one stored audio file, decoding it on first use.
   * @param dataUrl - `data:audio/...` payload the browser keeps.
   * @param volume - loudness multiplier, as for the synthesized sounds.
   * @returns false when this browser cannot use the file, so the caller can fall back.
   */
  playFile(dataUrl: string, volume?: number): boolean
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
 * Turn one volume setting into the output stage's gain.
 * @param volume - multiplier where 1 is 100 percent.
 * @returns the gain, never below silence.
 */
function amplitude(volume: number): number {
  return Math.max(volume, 0)
}

/**
 * Decode one stored payload's base64 body into bytes.
 * @param dataUrl - `data:audio/...` payload.
 * @returns encoded bytes, or undefined when the payload carries no base64 body.
 */
function audioBytes(dataUrl: string): ArrayBuffer | undefined {
  const separator = dataUrl.indexOf(',')
  if (separator < 0) return undefined
  try {
    const binary = atob(dataUrl.slice(separator + 1))
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
    return bytes.buffer
  } catch (_malformedBase64) {
    return undefined
  }
}

/**
 * Decode one file, reporting failure as an absent buffer.
 * @param context - audio context owning the decoder.
 * @param bytes - encoded file bytes.
 * @returns the decoded buffer, or undefined when this browser cannot decode it.
 */
function decodeAudio(context: ChimeAudioContext, bytes: ArrayBuffer): Promise<object | undefined> {
  try {
    return context.decodeAudioData(bytes).catch(() => undefined)
  } catch (_unsupportedAudio) {
    return Promise.resolve(undefined)
  }
}

/**
 * Build the player over a context factory.
 * @param createContext - resolves the audio context; called once, on first play.
 * @returns the player usable from notification and preview paths.
 */
export function createSoundPlayer(createContext: AudioContextFactory = browserAudioContext): SoundPlayer {
  let context: ChimeAudioContext | undefined
  let output: ChimeGain | undefined
  let failed = false
  /** File the last call asked for, so a superseded decode does not play late. */
  let requestedFile: string | undefined
  let decodedFile: string | undefined
  let decodedBuffer: object | undefined
  let decodingFile: string | undefined
  let failedFile: string | undefined

  /**
   * Resolve the context and its shared output stage, creating both on first use.
   * @returns the ready context and output, or undefined when audio is unavailable.
   */
  function ready(): { readonly context: ChimeAudioContext; readonly output: ChimeGain } | undefined {
    if (failed) return undefined
    try {
      context ??= createContext()
      if (context === undefined) {
        failed = true
        return undefined
      }
      if (context.state === 'suspended') void context.resume().catch(() => {})
      if (output === undefined) {
        output = context.createGain()
        output.connect(context.destination)
      }
      return { context, output }
    } catch (_unsupportedAudio) {
      // A refused or unavailable audio device leaves the notification silent.
      failed = true
      return undefined
    }
  }

  /**
   * Schedule one decoded buffer on the shared output stage.
   * @param audio - ready context and output.
   * @param buffer - decoded file.
   */
  function schedule(audio: { readonly context: ChimeAudioContext; readonly output: ChimeGain }, buffer: object): void {
    const source = audio.context.createBufferSource()
    source.buffer = buffer
    source.connect(audio.output)
    source.start(audio.context.currentTime)
  }

  return {
    play(sound, volume = 1) {
      const audio = ready()
      if (audio === undefined) return
      try {
        const preset = PRESETS[sound]
        const start = audio.context.currentTime
        audio.output.gain.setValueAtTime(amplitude(volume), start)
        const peak = PEAK_GAIN * preset.level
        for (const tone of preset.tones) {
          const oscillator = audio.context.createOscillator()
          const gain = audio.context.createGain()
          oscillator.type = preset.wave
          oscillator.frequency.value = tone.frequency
          gain.gain.setValueAtTime(0, start + tone.start)
          gain.gain.linearRampToValueAtTime(peak, start + tone.start + 0.02)
          gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.start + tone.duration)
          oscillator.connect(gain)
          gain.connect(audio.output)
          oscillator.start(start + tone.start)
          oscillator.stop(start + tone.start + tone.duration)
        }
      } catch (_unsupportedAudio) {
        failed = true
      }
    },
    playFile(dataUrl, volume = 1) {
      const audio = ready()
      if (audio === undefined) return false
      if (failedFile === dataUrl) return false
      requestedFile = dataUrl
      audio.output.gain.setValueAtTime(amplitude(volume), audio.context.currentTime)
      if (decodedFile === dataUrl && decodedBuffer !== undefined) {
        try {
          schedule(audio, decodedBuffer)
          return true
        } catch (_unsupportedAudio) {
          failed = true
          return false
        }
      }
      if (decodingFile === dataUrl) return true
      const bytes = audioBytes(dataUrl)
      if (bytes === undefined) {
        failedFile = dataUrl
        return false
      }
      decodingFile = dataUrl
      void decodeAudio(audio.context, bytes).then((buffer) => {
        if (decodingFile === dataUrl) decodingFile = undefined
        if (buffer === undefined) {
          failedFile = dataUrl
          return
        }
        if (requestedFile !== dataUrl) return
        decodedFile = dataUrl
        decodedBuffer = buffer
        try {
          schedule(audio, buffer)
        } catch (_unsupportedAudio) {
          failed = true
        }
      })
      return true
    },
  }
}
