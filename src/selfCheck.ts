import { readFileSync } from 'node:fs'
import { tuningLabel } from './audio-recognition/tuning.ts'
import { detectPitchYIN } from './audio-recognition/yin.ts'
import { KEYBOARD_MAX_MIDI, KEYBOARD_MIN_MIDI, frequencyToNote, midiToPitch, normalizePitch, pitchToFrequency, pitchToMidi } from './audio/pitchMap.ts'
import { validateSong } from './editor/validateSong.ts'
import { generateLevels } from './levels/generateLevels.ts'
import { evaluatePerformance, timingWindow } from './practice/evaluate.ts'
import { assert, assertEqual } from './test/assert.ts'

export function testPitchMap(): void {
  assertEqual(pitchToMidi('C4'), 60, 'C4')
  assertEqual(pitchToMidi('A4'), 69, 'A4')
  assertEqual(pitchToMidi('C3'), KEYBOARD_MIN_MIDI, 'C3')
  assertEqual(pitchToMidi('C6'), KEYBOARD_MAX_MIDI, 'C6')
  assertEqual(midiToPitch(69), 'A4', 'midi 69')
  assertEqual(pitchToFrequency('A4'), 440, 'A4 freq')
  assertEqual(normalizePitch('Bb4'), 'A#4', 'flat')
  assertEqual(normalizePitch('bb4'), 'A#4', 'lowercase flat')
  assertEqual(pitchToMidi('H4'), null, 'invalid')
  const tuned = frequencyToNote(440)
  assert(tuned !== null, '440 maps')
  assertEqual(tuned.pitch, 'A4', '440 pitch')
  assertEqual(tuned.cents, 0, '440 cents')
  const sharp = frequencyToNote(440 * 2 ** (20 / 1200))
  assert(sharp !== null && sharp.pitch === 'A4' && Math.abs(sharp.cents - 20) <= 1, '20 cents sharp')
  assertEqual(tuningLabel(0), 'Afinado', 'in tune')
  assertEqual(tuningLabel(18), 'Sostenido', 'sharp')
  assertEqual(tuningLabel(-18), 'Bemol', 'flat')
}

export function testValidateSong(): void {
  const ok = validateSong({
    id: 'prueba',
    title: 'Prueba',
    artist: 'Nadie',
    bpm: 100,
    notes: [{ pitch: 'bb4', startBeat: 0, durationBeats: 1 }],
  })
  assert(ok.ok, 'valid song')
  if (ok.ok) assertEqual(ok.song.notes[0]?.pitch, 'A#4', 'normalized')
  assert(!validateSong([]).ok, 'array rejected')
  assert(!validateSong({ id: 'x', title: 'T', artist: 'A', bpm: 20, notes: [{ pitch: 'C4', startBeat: 0, durationBeats: 1 }] }).ok, 'bpm')
  assert(!validateSong({ id: 'x', title: 'T', artist: 'A', bpm: 100, notes: [] }).ok, 'empty notes')
  assert(!validateSong({ id: 'x', title: 'T', artist: 'A', bpm: 100, notes: [{ pitch: 'C4', startBeat: 0, durationBeats: 0 }] }).ok, 'duration')
  assert(!validateSong({ id: 'x', title: 'T', artist: 'A', bpm: 100, notes: [{ pitch: 'B2', startBeat: 0, durationBeats: 1 }] }).ok, 'below keyboard')

  const file = JSON.parse(readFileSync(new URL('../data/songs.json', import.meta.url), 'utf8')) as unknown
  assert(Array.isArray(file), 'songs file')
  if (!Array.isArray(file)) return
  assertEqual(file.length, 3, 'three songs')
  for (const item of file) {
    const result = validateSong(item)
    assert(result.ok, 'bundled song validates')
    if (result.ok) {
      assert(result.song.notes.length >= 8, 'excerpt length')
      assert(result.song.label?.includes('simplificado') === true, 'excerpt label')
    }
  }
}

export function testLevels(): void {
  const file = JSON.parse(readFileSync(new URL('../data/songs.json', import.meta.url), 'utf8')) as unknown[]
  const songs = file.map((item) => {
    const result = validateSong(item)
    if (!result.ok) throw new Error(result.errors.join(' '))
    return result.song
  })
  assertEqual(
    songs.map((song) => song.id).sort().join(','),
    'de-musica-ligera,demoliendo-hoteles,el-amor-despues-del-amor',
    'ids',
  )
  for (const song of songs) {
    const levels = generateLevels(song)
    for (const stage of [1, 2, 3, 4] as const) {
      assert(levels.some((level) => level.stage === stage), `${song.id} stage ${stage}`)
    }
    const singles = levels.filter((level) => level.stage === 1)
    const intervals = levels.filter((level) => level.stage === 2)
    const phrases = levels.filter((level) => level.stage === 3)
    const full = levels.filter((level) => level.stage === 4)
    assertEqual(singles.length, song.notes.length, 'singles')
    assertEqual(intervals.length, song.notes.length - 1, 'intervals')
    assertEqual(full.length, 1, 'full count')
    assertEqual(singles[0]?.notes[0]?.startBeat, 0, 'single starts at 0')
    assertEqual(singles[0]?.notes.length, 1, 'one note')
    const phraseNotes = phrases.reduce((sum, level) => sum + level.notes.length, 0)
    assertEqual(phraseNotes, song.notes.length, 'phrases cover the song')
    assertEqual(full[0]?.notes.map((note) => note.pitch).join(' '), [...song.notes].sort((a, b) => a.startBeat - b.startBeat).map((note) => note.pitch).join(' '), 'full pitches')
  }

  const tiny = validateSong({
    id: 'una',
    title: 'Una',
    artist: 'Nadie',
    bpm: 90,
    notes: [{ pitch: 'E4', startBeat: 1, durationBeats: 1 }],
  })
  assert(tiny.ok, 'tiny')
  if (!tiny.ok) return
  const tinyLevels = generateLevels(tiny.song)
  assertEqual(tinyLevels.filter((level) => level.stage === 2).length, 0, 'no intervals')
  assertEqual(tinyLevels.filter((level) => level.stage === 4)[0]?.notes[0]?.pitch, 'E4', 'full tiny')
}

export function testEvaluate(): void {
  const window = timingWindow(0.5)
  const expected = [
    { pitch: 'G4', startSec: 0, durationSec: 0.25 },
    { pitch: 'G4', startSec: 0.5, durationSec: 0.25 },
    { pitch: 'A4', startSec: 1, durationSec: 0.5 },
  ]
  const hit = evaluatePerformance(
    expected,
    [
      { id: '1', pitch: 'G4', timeSec: 0.02 },
      { id: '2', pitch: 'G4', timeSec: 0.52 },
      { id: '3', pitch: 'A4', timeSec: 1.05 },
    ],
    3,
    window,
  )
  assertEqual(hit.hits, 3, 'all hits')
  assertEqual(hit.score, 100, 'score')

  const wrong = evaluatePerformance(expected, [{ id: 'x', pitch: 'C4', timeSec: 0 }], 3, window)
  assertEqual(wrong.hits, 0, 'wrong pitch')
  assertEqual(wrong.misses, 3, 'all miss')

  const early = evaluatePerformance(expected, [], -1, window)
  assertEqual(early.pending, 3, 'not yet')
  assertEqual(early.misses, 0, 'no miss yet')

  const late = evaluatePerformance(expected, [{ id: 'late', pitch: 'G4', timeSec: 0.6 }], 3, window)
  assertEqual(late.notes[0]?.status, 'miss', 'first missed')
  assertEqual(late.notes[1]?.status, 'hit', 'second caught the later G')
}

function renderTone(
  frequency: number,
  sampleRate: number,
  seconds: number,
  harmonics: Array<[number, number]>,
  normalize = true,
): Float32Array {
  const length = Math.floor(sampleRate * seconds)
  const buffer = new Float32Array(length)
  for (let i = 0; i < length; i += 1) {
    let sample = 0
    for (const [harmonic, amount] of harmonics) {
      sample += amount * Math.sin((2 * Math.PI * frequency * harmonic * i) / sampleRate + 0.35)
    }
    buffer[i] = sample
  }
  if (!normalize) return buffer
  let peak = 0
  for (let i = 0; i < length; i += 1) peak = Math.max(peak, Math.abs(buffer[i] ?? 0))
  if (peak > 0) {
    for (let i = 0; i < length; i += 1) buffer[i] = (buffer[i] ?? 0) / peak
  }
  return buffer
}

function expectFrequency(label: string, frequency: number, harmonics: Array<[number, number]>, tolerance: number): void {
  const heard = detectPitchYIN(renderTone(frequency, 22050, 0.25, harmonics), 22050)
  assert(heard.frequency !== null, `${label}: no frequency`)
  if (heard.frequency === null) return
  const cents = Math.abs(1200 * Math.log2(heard.frequency / frequency))
  assert(cents < tolerance, `${label}: ${heard.frequency.toFixed(2)} Hz is ${cents.toFixed(1)} cents off, confidence ${heard.confidence.toFixed(2)}`)
  assert(heard.confidence > 0.8, `${label}: low confidence ${heard.confidence}`)
}

export function testYin(): void {
  expectFrequency('A4', 440, [[1, 1]], 15)
  expectFrequency('C4', 261.6256, [[1, 1]], 15)
  expectFrequency('E4', 329.6276, [[1, 1]], 15)
  expectFrequency('A4 harmonic', 440, [[1, 1], [2, 0.5], [3, 0.25], [4, 0.12]], 25)
  const silence = detectPitchYIN(new Float32Array(4096), 22050)
  assertEqual(silence.frequency, null, 'silence')
  const quiet = detectPitchYIN(renderTone(440, 22050, 0.25, [[1, 0.0001]], false), 22050, { rmsFloor: 0.01 })
  assertEqual(quiet.frequency, null, 'quiet gate')
}

const tests = [testPitchMap, testValidateSong, testLevels, testEvaluate, testYin]
let failed = 0
for (const test of tests) {
  try {
    test()
    console.log(`ok  ${test.name}`)
  } catch (error) {
    failed += 1
    console.error(`not ok ${test.name}`)
    console.error(error)
  }
}
if (failed > 0) process.exitCode = 1
