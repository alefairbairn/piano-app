import { useEffect, useRef } from 'react'
import { pitchToMidi } from '../audio/pitchMap.ts'
import { Tuner } from '../audio-recognition/Tuner.tsx'
import { useMicrophonePitch } from '../audio-recognition/useMicrophonePitch.ts'
import type { PracticeLevel } from '../levels/generateLevels.ts'
import type { Song } from '../songs/types.ts'
import { PianoKeyboard } from './PianoKeyboard.tsx'
import { useComputerKeyboard } from './useComputerKeyboard.ts'
import { usePracticeSession, type Feedback } from './usePracticeSession.ts'

function keyFeedback(feedback: Feedback | null): { kind: 'hit' | 'wrong'; pitch: string } | null {
  if (feedback?.kind === 'hit' || feedback?.kind === 'wrong') {
    return { kind: feedback.kind, pitch: feedback.pitch }
  }
  return null
}

function resultLine(score: number): string {
  if (score === 100) return 'Redondo.'
  if (score >= 80) return 'Quedó firme.'
  if (score >= 50) return 'Va tomando forma.'
  return 'Otra pasada y entra.'
}

function countLabel(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}

export function PracticeView({
  song,
  level,
  hasNext,
  onScore,
  onNext,
  onShowLevels,
}: {
  song: Song | null
  level: PracticeLevel | null
  hasNext: boolean
  onScore: (levelId: string, score: number) => void
  onNext: () => void
  onShowLevels: () => void
}) {
  const session = usePracticeSession(song, level)
  const mic = useMicrophonePitch((pitch) => session.noteOn(pitch, 'mic'))
  const onNoteOn = (pitch: string) => session.noteOn(pitch, 'keyboard')
  useComputerKeyboard(onNoteOn, session.noteOff)

  useEffect(() => {
    if (session.phase === 'done' && session.evaluation && level) {
      onScore(level.id, session.evaluation.score)
    }
  }, [session.phase, session.evaluation, level, onScore])

  const rollRef = useRef<HTMLDivElement>(null)
  const currentIndex = session.evaluation?.notes.findIndex((note) => note.status === 'pending') ?? -1
  useEffect(() => {
    if (currentIndex < 0) return
    rollRef.current
      ?.querySelector<HTMLElement>(`[data-index="${currentIndex}"]`)
      ?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [currentIndex])

  const looseKeyboard = (
    <PianoKeyboard
      activePitches={session.activePitches}
      targetPitches={[]}
      heardPitch={mic.detected?.pitch ?? null}
      feedback={keyFeedback(session.feedback)}
      followMidi={60}
      rangeKey="free"
      onNoteOn={onNoteOn}
      onNoteOff={session.noteOff}
    />
  )

  if (!song) {
    return (
      <section className="practice">
        <div className="practice-scroll">
          <h2>Práctica</h2>
          <div className="panel">
            <p>Elegí un tema para practicar con el teclado. Mientras tanto podés probar el sonido.</p>
          </div>
        </div>
        {looseKeyboard}
      </section>
    )
  }

  if (!level) {
    return (
      <section className="practice">
        <div className="practice-scroll">
          <h2>Práctica</h2>
          <div className="panel">
            <p>Elegí un nivel. El teclado compara altura y tiempo contra la referencia.</p>
            <button type="button" className="btn primary" onClick={onShowLevels}>
              Ver niveles
            </button>
          </div>
          <Tuner
            status={mic.status}
            message={mic.message}
            detected={mic.detected}
            guideOn={session.guide}
            onToggle={() => {
              if (mic.status === 'listening' || mic.status === 'requesting') mic.stop()
              else mic.start()
            }}
          />
        </div>
        {looseKeyboard}
      </section>
    )
  }

  const playing = session.phase === 'countin' || session.phase === 'playing'
  const count = Math.min(4, Math.max(1, Math.ceil(-session.beat)))
  const homeMidi = pitchToMidi(level.notes[0]?.pitch ?? '')
  const targetMidi = pitchToMidi(session.targets[0] ?? '') ?? homeMidi
  const score = session.evaluation

  return (
    <section className="practice">
      <div className="practice-scroll">
        <p className="eyebrow">
          Paso {level.stage} · {level.stageTitle}
        </p>
        <h2>{level.title}</h2>
        <p className="lede">
          {song.artist} — {song.title}. {song.label ? `${song.label}. ` : ''}
          {level.blurb}
        </p>
        <div className="controls">
          <button type="button" className="btn" onClick={session.preview} disabled={playing}>
            Escuchar
          </button>
          {playing ? (
            <button type="button" className="btn primary" onClick={session.stop}>
              Parar
            </button>
          ) : (
            <button type="button" className="btn primary" onClick={session.start}>
              Practicar
            </button>
          )}
          <button
            type="button"
            className="btn"
            aria-pressed={session.guide}
            disabled={playing}
            onClick={() => session.setGuide((value) => !value)}
          >
            {session.guide ? 'Guía sonora: sí' : 'Guía sonora: no'}
          </button>
        </div>
        {session.audioError ? <p className="warning">{session.audioError}</p> : null}
        {session.phase === 'countin' ? (
          <p className="count-in" aria-hidden="true">
            {count}
          </p>
        ) : null}
        <div className="roll" ref={rollRef}>
          {level.notes.map((note, index) => {
            const status = session.evaluation?.notes[index]?.status ?? 'pending'
            const current = index === currentIndex && playing
            return (
              <div
                key={`${note.pitch}-${note.startBeat}-${index}`}
                data-index={index}
                className={`pill is-${status}${current ? ' is-current' : ''}`}
              >
                <span className="pill-pitch">{note.pitch}</span>
                <span className="pill-beat">t {note.startBeat}</span>
              </div>
            )
          })}
        </div>
        {session.phase === 'done' && score ? (
          <div className="panel result">
            <p className="result-kicker">Listo</p>
            <p className="result-score">{score.score}</p>
            <p>
              {countLabel(score.hits, 'acierto', 'aciertos')} · {countLabel(score.misses, 'fallo', 'fallos')}
              {score.extras > 0 ? ` · ${countLabel(score.extras, 'de más', 'de más')}` : ''}
            </p>
            <p>{resultLine(score.score)}</p>
            <div className="controls">
              <button type="button" className="btn primary" onClick={session.start}>
                De nuevo
              </button>
              {hasNext ? (
                <button type="button" className="btn" onClick={onNext}>
                  Siguiente
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
        <Tuner
          status={mic.status}
          message={mic.message}
          detected={mic.detected}
          guideOn={session.guide}
          onToggle={() => {
            if (mic.status === 'listening' || mic.status === 'requesting') mic.stop()
            else mic.start()
          }}
        />
        <p className="key-hint">
          Teclado de la computadora: A S D F G H J K son las blancas desde C4. W E T Y U son los sostenidos. El dedo en
          pantalla también toca.
        </p>
      </div>
      <p className="feedback" aria-live="polite">
        {session.feedback
          ? session.feedback.kind === 'hit'
            ? `Bien, ${session.feedback.pitch}`
            : session.feedback.kind === 'wait'
              ? 'Todavía no: entrá cuando arranque.'
              : `Otra nota, ${session.feedback.pitch}`
          : session.phase === 'playing' || session.phase === 'done'
            ? score
              ? `${countLabel(score.hits, 'acierto', 'aciertos')} · ${countLabel(score.misses, 'fallo', 'fallos')} · ${score.score}%`
              : ''
            : 'Tocá la tecla marcada cerca del tiempo.'}
      </p>
      <PianoKeyboard
        activePitches={session.activePitches}
        targetPitches={session.targets}
        heardPitch={mic.detected?.pitch ?? null}
        feedback={keyFeedback(session.feedback)}
        followMidi={targetMidi}
        rangeKey={level.id}
        onNoteOn={onNoteOn}
        onNoteOff={session.noteOff}
      />
    </section>
  )
}
