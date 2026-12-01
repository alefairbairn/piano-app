/** Scientific pitch helpers shared by the keyboard, the editor, and the tuner. */

export const KEYBOARD_MIN_MIDI = 48
export const KEYBOARD_MAX_MIDI = 84

const PITCH_CLASS: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const

export function pitchToMidi(pitch: string): number | null {
  const match = /^([A-Ga-g])(#|b)?([0-8])$/.exec(pitch.trim())
  if (!match) return null
  const token = `${match[1]?.toUpperCase() ?? ''}${match[2] ?? ''}`
  const semitone = PITCH_CLASS[token]
  if (semitone === undefined) return null
  const octave = Number(match[3])
  return (octave + 1) * 12 + semitone
}

export function midiToPitch(midi: number): string {
  const rounded = Math.round(midi)
  const semitone = ((rounded % 12) + 12) % 12
  const octave = Math.floor(rounded / 12) - 1
  return `${NAMES[semitone]}${octave}`
}

export function normalizePitch(pitch: string): string | null {
  const midi = pitchToMidi(pitch)
  if (midi === null || midi < 0 || midi > 127) return null
  return midiToPitch(midi)
}

export function pitchToFrequency(pitch: string): number | null {
  const midi = pitchToMidi(pitch)
  if (midi === null) return null
  return 440 * 2 ** ((midi - 69) / 12)
}

export interface NoteFromFrequency {
  pitch: string
  midi: number
  cents: number
  frequency: number
}

/** Map a frequency to the nearest note and the signed cents offset from it. */
export function frequencyToNote(frequency: number): NoteFromFrequency | null {
  if (!Number.isFinite(frequency) || frequency <= 0) return null
  const midiFloat = 69 + 12 * Math.log2(frequency / 440)
  const midi = Math.round(midiFloat)
  if (midi < 0 || midi > 127) return null
  const cents = Math.round((midiFloat - midi) * 100)
  return { pitch: midiToPitch(midi), midi, cents, frequency }
}

export function transposePitch(pitch: string, semitones: number): string | null {
  const midi = pitchToMidi(pitch)
  if (midi === null) return null
  const next = midi + semitones
  if (next < KEYBOARD_MIN_MIDI || next > KEYBOARD_MAX_MIDI) return null
  return midiToPitch(next)
}

export function isKeyboardPitch(pitch: string): boolean {
  const midi = pitchToMidi(pitch)
  return midi !== null && midi >= KEYBOARD_MIN_MIDI && midi <= KEYBOARD_MAX_MIDI
}
