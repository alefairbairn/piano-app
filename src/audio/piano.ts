import { pitchToFrequency } from './pitchMap.ts'

const PARTIALS: ReadonlyArray<readonly [number, number]> = [
  [1, 1],
  [2, 0.48],
  [3, 0.22],
  [4, 0.12],
  [5, 0.06],
  [6, 0.03],
]

let context: AudioContext | null = null
let master: GainNode | null = null
let noiseBuffer: AudioBuffer | null = null
const held = new Map<string, () => void>()

export function getAudioContext(): AudioContext {
  if (typeof AudioContext === 'undefined') {
    throw new Error('Este navegador no tiene Web Audio.')
  }
  if (!context) {
    context = new AudioContext({ latencyHint: 'interactive' })
    const gain = context.createGain()
    gain.gain.value = 0.32
    const filter = context.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 5400
    gain.connect(filter)
    filter.connect(context.destination)
    master = gain
  }
  if (context.state !== 'running') void context.resume()
  return context
}

function output(): GainNode {
  getAudioContext()
  if (!master) throw new Error('Este navegador no tiene Web Audio.')
  return master
}

export async function resumeAudio(): Promise<AudioContext> {
  const ctx = getAudioContext()
  if (ctx.state !== 'running') await ctx.resume()
  return ctx
}

function partialFrequency(fundamental: number, harmonic: number): number {
  return fundamental * harmonic * Math.sqrt(1 + 0.00018 * harmonic * harmonic)
}

function noiseBurst(ctx: AudioContext): AudioBuffer {
  if (!noiseBuffer || noiseBuffer.sampleRate !== ctx.sampleRate) {
    const length = Math.floor(ctx.sampleRate * 0.05)
    noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1
  }
  return noiseBuffer
}

interface VoiceNodes {
  oscillators: OscillatorNode[]
  gains: GainNode[]
}

function startPartials(
  ctx: AudioContext,
  destination: AudioNode,
  frequency: number,
  when: number,
  velocity: number,
  decayAt: number,
): VoiceNodes {
  const oscillators: OscillatorNode[] = []
  const gains: GainNode[] = []
  for (const [harmonic, amount] of PARTIALS) {
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(partialFrequency(frequency, harmonic), when)
    const gain = ctx.createGain()
    const peak = Math.max(0.0002, amount * velocity)
    gain.gain.setValueAtTime(0.0001, when)
    gain.gain.exponentialRampToValueAtTime(peak, when + 0.012)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * 0.38), when + 0.28)
    gain.gain.exponentialRampToValueAtTime(0.0001, decayAt)
    osc.connect(gain)
    gain.connect(destination)
    osc.start(when)
    osc.stop(decayAt + 0.05)
    oscillators.push(osc)
    gains.push(gain)
  }

  const hammer = ctx.createBufferSource()
  hammer.buffer = noiseBurst(ctx)
  const highpass = ctx.createBiquadFilter()
  highpass.type = 'highpass'
  highpass.frequency.value = 1600
  const hammerGain = ctx.createGain()
  hammerGain.gain.setValueAtTime(Math.max(0.0002, velocity * 0.16), when)
  hammerGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.035)
  hammer.connect(highpass)
  highpass.connect(hammerGain)
  hammerGain.connect(destination)
  hammer.start(when)
  hammer.stop(when + 0.05)
  return { oscillators, gains }
}

function releaseNodes(nodes: VoiceNodes): void {
  const ctx = getAudioContext()
  const t = ctx.currentTime
  for (const gain of nodes.gains) {
    const current = Math.max(0.0001, gain.gain.value)
    gain.gain.cancelScheduledValues(t)
    gain.gain.setValueAtTime(current, t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16)
  }
  for (const osc of nodes.oscillators) {
    try {
      osc.stop(t + 0.2)
    } catch {
      // The oscillator may already have been stopped.
    }
  }
}

export function pianoNoteOn(pitch: string, velocity = 0.9): boolean {
  try {
    const frequency = pitchToFrequency(pitch)
    if (frequency === null) return false
    pianoNoteOff(pitch)
    const ctx = getAudioContext()
    const when = ctx.currentTime
    const nodes = startPartials(ctx, output(), frequency, when, velocity, when + 5.5)
    held.set(pitch, () => releaseNodes(nodes))
    return true
  } catch {
    return false
  }
}

export function pianoNoteOff(pitch: string): void {
  const release = held.get(pitch)
  if (!release) return
  held.delete(pitch)
  release()
}

export function releaseAll(): void {
  for (const pitch of [...held.keys()]) pianoNoteOff(pitch)
}

/** Schedule a piano tone. Returns a cancel function for notes that have not finished. */
export function schedulePianoNote(
  pitch: string,
  when: number,
  durationSec: number,
  velocity = 0.75,
): () => void {
  const frequency = pitchToFrequency(pitch)
  if (frequency === null) return () => undefined
  const ctx = getAudioContext()
  const hold = Math.max(0.12, durationSec)
  const nodes = startPartials(ctx, output(), frequency, when, velocity, when + hold + 0.22)
  let stopped = false
  return () => {
    if (stopped) return
    stopped = true
    releaseNodes(nodes)
  }
}

export function scheduleClick(when: number, accent: boolean): () => void {
  const ctx = getAudioContext()
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(accent ? 1320 : 880, when)
  gain.gain.setValueAtTime(0.0001, when)
  gain.gain.exponentialRampToValueAtTime(accent ? 0.09 : 0.05, when + 0.004)
  gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.045)
  osc.connect(gain)
  gain.connect(output())
  osc.start(when)
  osc.stop(when + 0.06)
  let stopped = false
  return () => {
    if (stopped) return
    stopped = true
    try {
      osc.stop(ctx.currentTime)
    } catch {
      // Already finished.
    }
  }
}
