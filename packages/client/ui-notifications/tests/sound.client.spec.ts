/** The sound player: preset scheduling, stored-file playback, and silent failure paths. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSoundPlayer, type ChimeAudioContext } from '../src/client/sound.ts'

const FILE = `data:audio/mpeg;base64,${btoa('ding')}`

interface RecordedTone {
  type: string
  frequency: number
  started: number
  stopped: number
  envelope: number[]
}

interface RecordedGain {
  gain: number[]
  connect: ReturnType<typeof vi.fn<(target: object) => void>>
}

interface RecordedBuffer {
  buffer: object | null
  started: number
  connect: ReturnType<typeof vi.fn<(target: object) => void>>
}

interface FakeContext extends ChimeAudioContext {
  readonly tones: RecordedTone[]
  readonly gains: RecordedGain[]
  readonly buffers: RecordedBuffer[]
  readonly decode: ReturnType<typeof vi.fn<(data: ArrayBuffer) => Promise<object>>>
  readonly resumed: ReturnType<typeof vi.fn>
}

function fakeContext(state = 'running'): FakeContext {
  const tones: RecordedTone[] = []
  const gains: RecordedGain[] = []
  const buffers: RecordedBuffer[] = []
  const decode = vi.fn((_data: ArrayBuffer) => Promise.resolve({ decoded: true }))
  const resumed = vi.fn(() => Promise.resolve())
  const node = () => ({ connect: vi.fn<(target: object) => void>() })
  return {
    currentTime: 10,
    state,
    destination: {},
    resume: resumed,
    decodeAudioData: decode,
    createOscillator: () => {
      const tone: RecordedTone = { type: '', frequency: 0, started: 0, stopped: 0, envelope: [] }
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
    createGain: () => {
      const record: RecordedGain = { gain: [], connect: vi.fn<(target: object) => void>() }
      gains.push(record)
      return {
        connect: record.connect,
        gain: {
          setValueAtTime: (value: number) => { record.gain.push(value) },
          linearRampToValueAtTime: (value: number) => { record.gain.push(value) },
          exponentialRampToValueAtTime: (value: number) => { record.gain.push(value) },
        },
      }
    },
    createBufferSource: () => {
      const record: RecordedBuffer = { buffer: null, started: 0, connect: vi.fn<(target: object) => void>() }
      buffers.push(record)
      return {
        get buffer() { return record.buffer },
        set buffer(next: object | null) { record.buffer = next },
        connect: record.connect,
        start: (when: number) => { record.started = when },
      }
    },
    tones,
    gains,
    buffers,
    decode,
    resumed,
  }
}

/** Let the decode and schedule promise chain run. */
function flush(): Promise<void> {
  return new Promise((resolve) => { setTimeout(resolve, 0) })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('createSoundPlayer presets', () => {
  it('plays the chime at full gain and reuses one context and output stage', () => {
    const audio = fakeContext('suspended')
    const factory = vi.fn(() => audio)
    const player = createSoundPlayer(factory)
    player.play('chime')
    expect(factory).toHaveBeenCalledOnce()
    expect(audio.resumed).toHaveBeenCalledOnce()
    expect(audio.tones.map(tone => tone.frequency)).toEqual([880, 1318.51])
    expect(audio.tones.map(tone => tone.started)).toEqual([10, 10.1])
    expect(audio.tones.every(tone => tone.type === 'sine')).toBe(true)
    expect(audio.tones[0]?.stopped).toBeCloseTo(10.12)
    // The first gain is the shared output stage; the next two are the tone envelopes.
    expect(audio.gains[0]?.gain).toEqual([1])
    expect(audio.gains).toHaveLength(3)
    expect(audio.gains[0]?.connect).toHaveBeenCalledWith({})
    player.play('chime')
    expect(factory).toHaveBeenCalledOnce()
    expect(audio.tones).toHaveLength(4)
    expect(audio.gains).toHaveLength(5)
  })

  it('schedules each preset with its own waveform and tones', () => {
    const audio = fakeContext()
    const player = createSoundPlayer(() => audio)
    player.play('bell')
    expect(audio.tones.map(tone => tone.frequency)).toEqual([1046.5, 1568, 2637])
    expect(audio.tones.every(tone => tone.type === 'sine')).toBe(true)
    audio.tones.length = 0
    player.play('ping')
    expect(audio.tones.map(tone => tone.frequency)).toEqual([1760])
    expect(audio.tones[0]?.stopped).toBeCloseTo(10.07)
    audio.tones.length = 0
    player.play('pulse')
    expect(audio.tones.map(tone => tone.frequency)).toEqual([523.25, 659.25])
    expect(audio.tones.every(tone => tone.type === 'triangle')).toBe(true)
  })

  it('stays silent without a context and never retries a failed one', () => {
    const missing = vi.fn(() => undefined)
    expect(() => { createSoundPlayer(missing).play('chime') }).not.toThrow()
    expect(missing).toHaveBeenCalledOnce()

    const broken = vi.fn(() => { throw new Error('no audio device') })
    const player = createSoundPlayer(broken)
    expect(() => { player.play('bell') }).not.toThrow()
    expect(() => { player.play('bell') }).not.toThrow()
    expect(broken).toHaveBeenCalledOnce()
  })

  it('applies the setting to the output stage, including amplification above full scale', () => {
    const audio = fakeContext()
    const player = createSoundPlayer(() => audio)
    player.play('chime', 0.5)
    // Each tone rises to its preset peak; the output stage carries the setting.
    for (const gain of audio.gains.slice(1)) expect(gain.gain).toContain(0.2)
    expect(audio.gains[0]?.gain).toEqual([0.5])

    player.play('chime', 2)
    expect(audio.gains[0]?.gain).toEqual([0.5, 2])

    player.play('bell', 1)
    for (const gain of audio.gains.slice(5)) expect(gain.gain).toContain(0.12)

    player.play('ping', -1)
    expect(audio.gains[0]?.gain).toEqual([0.5, 2, 1, 0])
  })

  it('resolves the browser audio constructor when no factory is supplied', () => {
    const audio = fakeContext('running')
    function AudioContextStub(): unknown { return audio }
    vi.stubGlobal('AudioContext', AudioContextStub)
    createSoundPlayer().play('ping')
    expect(audio.tones.map(tone => tone.frequency)).toEqual([1760])

    vi.stubGlobal('AudioContext', undefined)
    vi.stubGlobal('webkitAudioContext', AudioContextStub)
    createSoundPlayer().play('ping')
    expect(audio.tones).toHaveLength(2)

    vi.stubGlobal('webkitAudioContext', undefined)
    expect(() => { createSoundPlayer().play('ping') }).not.toThrow()
    expect(audio.tones).toHaveLength(2)
  })

  it('plays anyway when the browser refuses to resume a suspended context', async () => {
    const audio = fakeContext('suspended')
    audio.resume = () => Promise.reject(new Error('blocked by autoplay policy'))
    createSoundPlayer(() => audio).play('chime')
    await flush()
    expect(audio.tones).toHaveLength(2)
  })

  it('stops playing when the browser refuses an oscillator', () => {
    const audio = fakeContext()
    audio.createOscillator = () => { throw new Error('context closed') }
    const player = createSoundPlayer(() => audio)
    expect(() => { player.play('chime') }).not.toThrow()
    expect(audio.gains[0]?.gain).toEqual([1])
    const refused = vi.fn(() => { throw new Error('context closed') })
    audio.createOscillator = refused
    player.play('chime')
    expect(refused).not.toHaveBeenCalled()
  })
})

describe('createSoundPlayer files', () => {
  it('decodes a stored file once and plays it through the output stage', async () => {
    const audio = fakeContext()
    const player = createSoundPlayer(() => audio)
    expect(player.playFile(FILE, 1)).toBe(true)
    await flush()
    expect(audio.decode).toHaveBeenCalledOnce()
    expect(audio.buffers).toHaveLength(1)
    expect(audio.buffers[0]?.buffer).toEqual({ decoded: true })
    expect(audio.buffers[0]?.started).toBe(10)
    expect(audio.buffers[0]?.connect).toHaveBeenCalledOnce()
    expect(audio.gains[0]?.gain).toEqual([1])

    expect(player.playFile(FILE, 0.5)).toBe(true)
    expect(audio.decode).toHaveBeenCalledOnce()
    expect(audio.buffers).toHaveLength(2)
    expect(audio.gains[0]?.gain).toEqual([1, 0.5])
  })

  it('reports a payload with no base64 body and remembers the refusal', () => {
    const audio = fakeContext()
    const player = createSoundPlayer(() => audio)
    expect(player.playFile('data:audio/mpeg', 1)).toBe(false)
    expect(audio.decode).not.toHaveBeenCalled()
    expect(player.playFile('data:audio/mpeg', 1)).toBe(false)
    expect(audio.decode).not.toHaveBeenCalled()
  })

  it('reports a payload whose base64 body is malformed', () => {
    const audio = fakeContext()
    const player = createSoundPlayer(() => audio)
    expect(player.playFile('data:audio/mpeg;base64,%%%', 1)).toBe(false)
    expect(audio.decode).not.toHaveBeenCalled()
  })

  it('reports a file the browser cannot decode and refuses it afterwards', async () => {
    const audio = fakeContext()
    audio.decode.mockImplementation(() => Promise.reject(new Error('bad codec')))
    const player = createSoundPlayer(() => audio)
    expect(player.playFile(FILE, 1)).toBe(true)
    await flush()
    expect(audio.buffers).toHaveLength(0)
    expect(player.playFile(FILE, 1)).toBe(false)
  })

  it('reports a browser whose decoder throws synchronously', async () => {
    const audio = fakeContext()
    audio.decode.mockImplementation(() => { throw new Error('no decoder') })
    const player = createSoundPlayer(() => audio)
    expect(player.playFile(FILE, 1)).toBe(true)
    await flush()
    expect(audio.buffers).toHaveLength(0)
    expect(player.playFile(FILE, 1)).toBe(false)
  })

  it('decodes one file once while its first decode is in flight', async () => {
    const audio = fakeContext()
    let finish: (buffer: object) => void = () => {}
    audio.decode.mockImplementation(() => new Promise<object>((resolve) => { finish = resolve }))
    const player = createSoundPlayer(() => audio)
    expect(player.playFile(FILE, 1)).toBe(true)
    expect(player.playFile(FILE, 1)).toBe(true)
    expect(audio.decode).toHaveBeenCalledOnce()
    finish({ decoded: true })
    await flush()
    expect(audio.buffers).toHaveLength(1)
    expect(audio.buffers[0]?.buffer).toEqual({ decoded: true })
  })

  it('drops a decode that a later request superseded', async () => {
    const other = `data:audio/mpeg;base64,${btoa('other')}`
    const audio = fakeContext()
    audio.decode.mockImplementation((data: ArrayBuffer) => Promise.resolve({ bytes: data.byteLength }))
    const player = createSoundPlayer(() => audio)
    expect(player.playFile(FILE, 1)).toBe(true)
    expect(player.playFile(other, 1)).toBe(true)
    await flush()
    expect(audio.buffers).toHaveLength(1)
    expect(audio.buffers[0]?.buffer).toEqual({ bytes: 'other'.length })
  })

  it('stays silent without a context and never retries a failed one', () => {
    const missing = vi.fn(() => undefined)
    expect(createSoundPlayer(missing).playFile(FILE, 1)).toBe(false)
    expect(missing).toHaveBeenCalledOnce()

    const broken = vi.fn(() => { throw new Error('no audio device') })
    const player = createSoundPlayer(broken)
    expect(player.playFile(FILE, 1)).toBe(false)
    expect(player.playFile(FILE, 1)).toBe(false)
    expect(broken).toHaveBeenCalledOnce()
  })

  it('stops playing when the browser refuses the scheduled buffer', async () => {
    const audio = fakeContext()
    const player = createSoundPlayer(() => audio)
    player.playFile(FILE, 1)
    await flush()
    audio.createBufferSource = () => { throw new Error('context closed') }
    expect(player.playFile(FILE, 1)).toBe(false)
    player.play('chime', 1)
    expect(audio.tones).toHaveLength(0)
  })

  it('stops playing when the buffer cannot be scheduled after decoding', async () => {
    const audio = fakeContext()
    audio.createBufferSource = () => { throw new Error('context closed') }
    const player = createSoundPlayer(() => audio)
    expect(player.playFile(FILE, 1)).toBe(true)
    await flush()
    expect(player.playFile(FILE, 1)).toBe(false)
  })
})
