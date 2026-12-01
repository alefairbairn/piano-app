import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { midiToPitch } from '../audio/pitchMap.ts'

const OCTAVES = [
  { id: 'c3', label: 'C3', start: 48, end: 59 },
  { id: 'c4', label: 'C4', start: 60, end: 71 },
  { id: 'c5', label: 'C5', start: 72, end: 84 },
] as const

type OctaveId = (typeof OCTAVES)[number]['id']

interface WhiteKey {
  midi: number
  pitch: string
  black: { midi: number; pitch: string } | null
}

function isBlack(midi: number): boolean {
  const pitchClass = midi % 12
  return pitchClass === 1 || pitchClass === 3 || pitchClass === 6 || pitchClass === 8 || pitchClass === 10
}

function keysFor(start: number, end: number): WhiteKey[] {
  const keys: WhiteKey[] = []
  for (let midi = start; midi <= end; midi += 1) {
    if (isBlack(midi)) continue
    const blackMidi = midi + 1
    keys.push({
      midi,
      pitch: midiToPitch(midi),
      black: blackMidi <= end && isBlack(blackMidi) ? { midi: blackMidi, pitch: midiToPitch(blackMidi) } : null,
    })
  }
  return keys
}

function octaveFor(midi: number | null): OctaveId {
  if (midi === null) return 'c4'
  return OCTAVES.find((octave) => midi >= octave.start && midi <= octave.end)?.id ?? 'c4'
}

function KeyFace({
  pitch,
  kind,
  pressed,
  target,
  heard,
  feedback,
  onNoteOn,
  onNoteOff,
}: {
  pitch: string
  kind: 'white' | 'black'
  pressed: boolean
  target: boolean
  heard: boolean
  feedback: 'hit' | 'wrong' | null
  onNoteOn: (pitch: string) => void
  onNoteOff: (pitch: string) => void
}) {
  const pointers = useRef(new Set<number>())
  const className = [
    kind === 'white' ? 'white-key' : 'black-key',
    pressed ? 'is-down' : '',
    target ? 'is-target' : '',
    heard && !pressed ? 'is-heard' : '',
    feedback === 'hit' ? 'is-hit' : '',
    feedback === 'wrong' ? 'is-wrong' : '',
  ]
    .filter(Boolean)
    .join(' ')

  function down(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    if (pointers.current.has(event.pointerId)) return
    pointers.current.add(event.pointerId)
    onNoteOn(pitch)
  }

  function up(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!pointers.current.has(event.pointerId)) return
    pointers.current.delete(event.pointerId)
    onNoteOff(pitch)
  }

  const visible = kind === 'white' ? pitch : pitch.replace(/\d/g, '')

  return (
    <button
      type="button"
      className={className}
      data-pitch={pitch}
      aria-label={pitch}
      aria-pressed={pressed}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      onContextMenu={(event) => event.preventDefault()}
    >
      <span>{visible}</span>
    </button>
  )
}

export function PianoKeyboard({
  activePitches,
  targetPitches,
  heardPitch,
  feedback,
  followMidi,
  rangeKey,
  onNoteOn,
  onNoteOff,
}: {
  activePitches: readonly string[]
  targetPitches: readonly string[]
  heardPitch: string | null
  feedback: { kind: 'hit' | 'wrong'; pitch: string } | null
  followMidi: number | null
  rangeKey: string
  onNoteOn: (pitch: string) => void
  onNoteOff: (pitch: string) => void
}) {
  const [manual, setManual] = useState<{ id: OctaveId; follow: number | null; range: string } | null>(null)
  const octaveId: OctaveId =
    manual && manual.range === rangeKey && manual.follow === followMidi ? manual.id : octaveFor(followMidi)
  const octave = OCTAVES.find((item) => item.id === octaveId) ?? OCTAVES[1]
  const whites = keysFor(octave.start, octave.end)

  return (
    <div className="keyboard-dock">
      <div className="octaves" role="group" aria-label="Octava">
        {OCTAVES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={item.id === octave.id ? 'is-on' : ''}
            aria-pressed={item.id === octave.id}
            onClick={() => setManual({ id: item.id, follow: followMidi, range: rangeKey })}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="keyboard" role="group" aria-label="Teclado de piano">
        {whites.map((key) => (
          <div className="white-slot" key={key.pitch}>
            <KeyFace
              pitch={key.pitch}
              kind="white"
              pressed={activePitches.includes(key.pitch)}
              target={targetPitches.includes(key.pitch)}
              heard={heardPitch === key.pitch}
              feedback={feedback?.pitch === key.pitch ? feedback.kind : null}
              onNoteOn={onNoteOn}
              onNoteOff={onNoteOff}
            />
            {key.black ? (
              <KeyFace
                pitch={key.black.pitch}
                kind="black"
                pressed={activePitches.includes(key.black.pitch)}
                target={targetPitches.includes(key.black.pitch)}
                heard={heardPitch === key.black.pitch}
                feedback={feedback?.pitch === key.black.pitch ? feedback.kind : null}
                onNoteOn={onNoteOn}
                onNoteOff={onNoteOff}
              />
            ) : null}
          </div>
        ))}
      </div>
    </div>
  )
}
