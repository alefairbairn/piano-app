import { normalizePitch } from '../audio/pitchMap.ts'

export interface ExpectedEvent {
  pitch: string
  startSec: number
  durationSec: number
}

export interface PlayedEvent {
  id: string
  pitch: string
  timeSec: number
}

export interface NoteJudgement {
  status: 'pending' | 'hit' | 'miss'
  deltaSec: number | null
}

export interface Evaluation {
  notes: NoteJudgement[]
  hits: number
  misses: number
  pending: number
  extras: number
  score: number
}

export interface TimingWindow {
  early: number
  late: number
}

export function timingWindow(beatSec: number): TimingWindow {
  const radius = Math.max(0.12, beatSec * 0.5)
  return { early: radius, late: radius }
}

export function notesToExpected(
  notes: readonly { pitch: string; startBeat: number; durationBeats: number }[],
  bpm: number,
): ExpectedEvent[] {
  const beatSec = 60 / bpm
  return notes.map((note) => ({
    pitch: normalizePitch(note.pitch) ?? note.pitch,
    startSec: note.startBeat * beatSec,
    durationSec: note.durationBeats * beatSec,
  }))
}

/**
 * Match played pitches to expected notes inside a timing window.
 * Overlapping windows go to the closest note, so repeated pitches still count.
 */
export function evaluatePerformance(
  expected: readonly ExpectedEvent[],
  played: readonly PlayedEvent[],
  nowSec: number,
  window: TimingWindow,
): Evaluation {
  const pairs: Array<{ ei: number; pi: number; dist: number }> = []
  expected.forEach((note, ei) => {
    const open = note.startSec - window.early
    const close = note.startSec + window.late
    played.forEach((event, pi) => {
      if (event.pitch !== note.pitch) return
      if (event.timeSec < open || event.timeSec > close) return
      pairs.push({ ei, pi, dist: Math.abs(event.timeSec - note.startSec) })
    })
  })
  pairs.sort((a, b) => a.dist - b.dist || a.ei - b.ei || a.pi - b.pi)

  const usedExpected = new Set<number>()
  const usedPlayed = new Set<number>()
  const delta = new Map<number, number>()
  for (const pair of pairs) {
    if (usedExpected.has(pair.ei) || usedPlayed.has(pair.pi)) continue
    usedExpected.add(pair.ei)
    usedPlayed.add(pair.pi)
    const event = played[pair.pi]
    const note = expected[pair.ei]
    if (event && note) delta.set(pair.ei, event.timeSec - note.startSec)
  }

  const notes: NoteJudgement[] = expected.map((note, index) => {
    if (usedExpected.has(index)) return { status: 'hit', deltaSec: delta.get(index) ?? 0 }
    if (nowSec > note.startSec + window.late) return { status: 'miss', deltaSec: null }
    return { status: 'pending', deltaSec: null }
  })

  const hits = notes.filter((note) => note.status === 'hit').length
  const misses = notes.filter((note) => note.status === 'miss').length
  const score = expected.length === 0 ? 0 : Math.round((hits / expected.length) * 100)
  return {
    notes,
    hits,
    misses,
    pending: notes.length - hits - misses,
    extras: played.length - usedPlayed.size,
    score,
  }
}

export function activeTargetIndexes(
  expected: readonly ExpectedEvent[],
  judgements: readonly NoteJudgement[],
  nowSec: number,
  window: TimingWindow,
): number[] {
  const open: number[] = []
  for (let i = 0; i < expected.length; i += 1) {
    const note = expected[i]
    if (!note || judgements[i]?.status !== 'pending') continue
    if (nowSec >= note.startSec - window.early && nowSec <= note.startSec + window.late) open.push(i)
  }
  if (open.length > 0) return open
  for (let i = 0; i < expected.length; i += 1) {
    if (judgements[i]?.status === 'pending') return [i]
  }
  return []
}
