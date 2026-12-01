import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  getAudioContext,
  pianoNoteOff,
  pianoNoteOn,
  releaseAll,
  scheduleClick,
  schedulePianoNote,
} from '../audio/piano.ts'
import { normalizePitch } from '../audio/pitchMap.ts'
import type { PracticeLevel } from '../levels/generateLevels.ts'
import type { Song } from '../songs/types.ts'
import {
  activeTargetIndexes,
  evaluatePerformance,
  notesToExpected,
  timingWindow,
  type Evaluation,
  type ExpectedEvent,
  type PlayedEvent,
  type TimingWindow,
} from './evaluate.ts'

export type Phase = 'idle' | 'countin' | 'playing' | 'done'
export type InputSource = 'keyboard' | 'mic'

export interface Feedback {
  kind: 'hit' | 'wrong' | 'wait'
  pitch: string
}

interface Frame {
  phase: Phase
  beat: number
  evaluation: Evaluation | null
  targets: string[]
}

const EMPTY: Frame = { phase: 'idle', beat: 0, evaluation: null, targets: [] }

function targetPitches(
  expected: readonly ExpectedEvent[],
  evaluation: Evaluation,
  nowSec: number,
  window: TimingWindow,
): string[] {
  const pitches: string[] = []
  for (const index of activeTargetIndexes(expected, evaluation.notes, nowSec, window)) {
    const pitch = expected[index]?.pitch
    if (pitch && !pitches.includes(pitch)) pitches.push(pitch)
  }
  return pitches
}

export function usePracticeSession(song: Song | null, level: PracticeLevel | null) {
  const [frame, setFrame] = useState<Frame>(EMPTY)
  const [guide, setGuide] = useState(true)
  const [activePitches, setActivePitches] = useState<string[]>([])
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [audioError, setAudioError] = useState<string | null>(null)

  const songRef = useRef(song)
  const levelRef = useRef(level)
  const guideRef = useRef(guide)
  const phaseRef = useRef<Phase>('idle')
  useEffect(() => {
    songRef.current = song
    levelRef.current = level
    guideRef.current = guide
  }, [song, level, guide])

  const playedRef = useRef<PlayedEvent[]>([])
  const startAtRef = useRef(0)
  const runRef = useRef(0)
  const cancelsRef = useRef<Array<() => void>>([])
  const rafRef = useRef(0)
  const holdsRef = useRef(new Map<string, number>())
  const feedbackTimer = useRef(0)
  const expectedRef = useRef<ExpectedEvent[]>([])
  const windowRef = useRef<TimingWindow>({ early: 0.2, late: 0.2 })

  const stopAudio = useCallback(() => {
    cancelAnimationFrame(rafRef.current)
    for (const cancel of cancelsRef.current) cancel()
    cancelsRef.current = []
    holdsRef.current.clear()
    releaseAll()
    setActivePitches([])
  }, [])

  const reset = useCallback(() => {
    runRef.current += 1
    phaseRef.current = 'idle'
    stopAudio()
    playedRef.current = []
    window.clearTimeout(feedbackTimer.current)
    setFrame(EMPTY)
    setFeedback(null)
  }, [stopAudio])

  const signature = `${song?.id ?? ''}:${song?.bpm ?? ''}:${level?.id ?? ''}:${JSON.stringify(level?.notes ?? [])}`
  const [seenSignature, setSeenSignature] = useState(signature)
  if (seenSignature !== signature) {
    setSeenSignature(signature)
    setFrame(EMPTY)
    setFeedback(null)
    setActivePitches([])
  }

  useLayoutEffect(() => {
    runRef.current += 1
    phaseRef.current = 'idle'
    cancelAnimationFrame(rafRef.current)
    for (const cancel of cancelsRef.current) cancel()
    cancelsRef.current = []
    holdsRef.current.clear()
    playedRef.current = []
    releaseAll()
    window.clearTimeout(feedbackTimer.current)
  }, [signature])

  useEffect(
    () => () => {
      runRef.current += 1
      cancelAnimationFrame(rafRef.current)
      for (const cancel of cancelsRef.current) cancel()
      releaseAll()
      window.clearTimeout(feedbackTimer.current)
    },
    [],
  )

  const showFeedback = useCallback((next: Feedback) => {
    setFeedback(next)
    window.clearTimeout(feedbackTimer.current)
    feedbackTimer.current = window.setTimeout(() => setFeedback(null), 700)
  }, [])

  const noteOn = useCallback(
    (pitch: string, source: InputSource) => {
      const normalized = normalizePitch(pitch)
      if (!normalized) return
      if (source === 'keyboard') {
        const count = (holdsRef.current.get(normalized) ?? 0) + 1
        holdsRef.current.set(normalized, count)
        if (count === 1) {
          if (!pianoNoteOn(normalized)) setAudioError('No pude usar el audio de este navegador.')
          setActivePitches((current) => (current.includes(normalized) ? current : [...current, normalized]))
        }
      }
      if (phaseRef.current === 'countin') {
        showFeedback({ kind: 'wait', pitch: normalized })
        return
      }
      if (phaseRef.current !== 'playing') return
      const timeSec = getAudioContext().currentTime - startAtRef.current
      const before = evaluatePerformance(expectedRef.current, playedRef.current, timeSec, windowRef.current)
      const event: PlayedEvent = {
        id: `${timeSec}:${normalized}:${playedRef.current.length}`,
        pitch: normalized,
        timeSec,
      }
      playedRef.current = [...playedRef.current, event]
      const after = evaluatePerformance(expectedRef.current, playedRef.current, timeSec, windowRef.current)
      showFeedback({ kind: after.hits > before.hits ? 'hit' : 'wrong', pitch: normalized })
    },
    [showFeedback],
  )

  const noteOff = useCallback((pitch: string) => {
    const normalized = normalizePitch(pitch)
    if (!normalized) return
    const count = holdsRef.current.get(normalized) ?? 0
    if (count <= 1) {
      holdsRef.current.delete(normalized)
      pianoNoteOff(normalized)
      setActivePitches((current) => current.filter((item) => item !== normalized))
    } else {
      holdsRef.current.set(normalized, count - 1)
    }
  }, [])

  const preview = useCallback(() => {
    const currentSong = songRef.current
    const currentLevel = levelRef.current
    if (!currentSong || !currentLevel) return
    reset()
    try {
      const ctx = getAudioContext()
      const beatSec = 60 / currentSong.bpm
      const t0 = ctx.currentTime + 0.06
      for (const note of currentLevel.notes) {
        const pitch = normalizePitch(note.pitch)
        if (!pitch) continue
        cancelsRef.current.push(
          schedulePianoNote(pitch, t0 + note.startBeat * beatSec, note.durationBeats * beatSec, 0.8),
        )
      }
      setAudioError(null)
    } catch (error) {
      setAudioError(error instanceof Error ? error.message : 'No pude iniciar el audio.')
    }
  }, [reset])

  const start = useCallback(() => {
    const currentSong = songRef.current
    const currentLevel = levelRef.current
    if (!currentSong || !currentLevel) return
    const runId = runRef.current + 1
    runRef.current = runId
    phaseRef.current = 'countin'
    stopAudio()
    playedRef.current = []
    window.clearTimeout(feedbackTimer.current)
    setFeedback(null)
    try {
      const ctx = getAudioContext()
      const beatSec = 60 / currentSong.bpm
      const countIn = 4
      const t0 = ctx.currentTime + 0.08 + countIn * beatSec
      startAtRef.current = t0
      const expected = notesToExpected(currentLevel.notes, currentSong.bpm)
      const timing = timingWindow(beatSec)
      expectedRef.current = expected
      windowRef.current = timing
      const pending = evaluatePerformance(expected, [], -999, timing)
      setFrame({
        phase: 'countin',
        beat: -countIn,
        evaluation: pending,
        targets: targetPitches(expected, pending, -999, timing),
      })
      setAudioError(null)

      for (let i = 0; i < countIn; i += 1) {
        cancelsRef.current.push(scheduleClick(t0 - (countIn - i) * beatSec, i === 0))
      }
      const endBeat = currentLevel.notes.reduce((max, note) => Math.max(max, note.startBeat + note.durationBeats), 0)
      for (let beat = 0; beat <= Math.ceil(endBeat); beat += 1) {
        cancelsRef.current.push(scheduleClick(t0 + beat * beatSec, beat % 4 === 0))
      }
      if (guideRef.current) {
        for (const note of currentLevel.notes) {
          const pitch = normalizePitch(note.pitch)
          if (!pitch) continue
          const duration = Math.min(note.durationBeats * beatSec, Math.max(0.18, beatSec * 0.85))
          cancelsRef.current.push(schedulePianoNote(pitch, t0 + note.startBeat * beatSec, duration, 0.62))
        }
      }

      const loop = () => {
        if (runRef.current !== runId) return
        const now = ctx.currentTime - t0
        const evaluation = evaluatePerformance(expected, playedRef.current, now, timing)
        const targets = targetPitches(expected, evaluation, now, timing)
        const lastClose = expected.reduce((max, note) => Math.max(max, note.startSec + timing.late), 0)
        if (now > lastClose + 0.2) {
          phaseRef.current = 'done'
          setFrame({ phase: 'done', beat: now / beatSec, evaluation, targets: [] })
          return
        }
        const phase: Phase = now < 0 ? 'countin' : 'playing'
        phaseRef.current = phase
        setFrame({ phase, beat: now / beatSec, evaluation, targets })
        rafRef.current = requestAnimationFrame(loop)
      }
      rafRef.current = requestAnimationFrame(loop)
    } catch (error) {
      phaseRef.current = 'idle'
      setAudioError(error instanceof Error ? error.message : 'No pude iniciar el audio.')
      setFrame(EMPTY)
    }
  }, [stopAudio])

  return {
    phase: frame.phase,
    beat: frame.beat,
    evaluation: frame.evaluation,
    targets: frame.targets,
    guide,
    setGuide,
    activePitches,
    feedback,
    audioError,
    preview,
    start,
    stop: reset,
    noteOn,
    noteOff,
  }
}
