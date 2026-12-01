import { useMemo, useState } from 'react'
import { KEYBOARD_MAX_MIDI, KEYBOARD_MIN_MIDI, pitchToMidi, transposePitch } from '../audio/pitchMap.ts'
import { pianoNoteOff, pianoNoteOn } from '../audio/piano.ts'
import type { Song, SongNote } from '../songs/types.ts'
import { formatSong, validateSong } from './validateSong.ts'

function blankSong(): Song {
  return {
    id: `tema-${Date.now().toString(36)}`,
    title: 'Tema nuevo',
    artist: 'Sin artista',
    bpm: 100,
    label: 'Borrador',
    notes: [{ pitch: 'C4', startBeat: 0, durationBeats: 1 }],
  }
}

function NoteCard({
  note,
  index,
  onChange,
  onRemove,
  onHear,
}: {
  note: SongNote
  index: number
  onChange: (patch: Partial<SongNote>) => void
  onRemove: () => void
  onHear: () => void
}) {
  const midi = pitchToMidi(note.pitch)
  const valid = midi !== null && midi >= KEYBOARD_MIN_MIDI && midi <= KEYBOARD_MAX_MIDI
  return (
    <article className="note-card">
      <div className="pitch-row">
        <button
          type="button"
          className="icon-btn"
          aria-label={`Bajar ${note.pitch || 'la nota'}`}
          disabled={!valid || midi <= KEYBOARD_MIN_MIDI}
          onClick={() => {
            const next = transposePitch(note.pitch, -1)
            if (next) onChange({ pitch: next })
          }}
        >
          −
        </button>
        <label className="field">
          <span className="sr-only">Altura de la nota {index + 1}</span>
          <input
            value={note.pitch}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            onChange={(event) => onChange({ pitch: event.target.value.trim() })}
          />
        </label>
        <button
          type="button"
          className="icon-btn"
          aria-label={`Subir ${note.pitch || 'la nota'}`}
          disabled={!valid || midi >= KEYBOARD_MAX_MIDI}
          onClick={() => {
            const next = transposePitch(note.pitch, 1)
            if (next) onChange({ pitch: next })
          }}
        >
          +
        </button>
        <button type="button" className="icon-btn" disabled={!valid} onClick={onHear}>
          Oír
        </button>
      </div>
      <div className="beat-row">
        <label className="field">
          <span>Inicio</span>
          <input
            inputMode="decimal"
            step="0.5"
            value={Number.isFinite(note.startBeat) ? note.startBeat : ''}
            onChange={(event) => onChange({ startBeat: Number(event.target.value) })}
          />
        </label>
        <label className="field">
          <span>Duración</span>
          <input
            inputMode="decimal"
            step="0.5"
            value={Number.isFinite(note.durationBeats) ? note.durationBeats : ''}
            onChange={(event) => onChange({ durationBeats: Number(event.target.value) })}
          />
        </label>
      </div>
      <button type="button" className="btn quiet" onClick={onRemove}>
        Quitar nota {index + 1}
      </button>
    </article>
  )
}

export function SongEditor({
  songs,
  selectedId,
  onSelect,
  onSave,
  onDelete,
  onRestore,
}: {
  songs: readonly Song[]
  selectedId: string | null
  onSelect: (id: string) => void
  onSave: (song: Song, previousId: string | null) => void
  onDelete: (id: string) => void
  onRestore: () => void
}) {
  const initial = songs.find((song) => song.id === selectedId) ?? songs[0] ?? blankSong()
  const [draft, setDraft] = useState<Song>(initial)
  const [originalId, setOriginalId] = useState<string | null>(songs.some((song) => song.id === initial.id) ? initial.id : null)
  const [seenId, setSeenId] = useState<string | null>(selectedId)
  const [paste, setPaste] = useState('')
  const [pasteErrors, setPasteErrors] = useState<string[]>([])
  const [pasteMessage, setPasteMessage] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmRestore, setConfirmRestore] = useState(false)

  if (seenId !== selectedId) {
    setSeenId(selectedId)
    const found = selectedId ? songs.find((song) => song.id === selectedId) : undefined
    if (found) {
      setOriginalId(found.id)
      setDraft(structuredClone(found))
      setSaved(false)
      setFormError(null)
      setConfirmDelete(false)
    }
  }

  const validation = useMemo(() => validateSong(draft), [draft])
  const json = formatSong(draft)

  function update(patch: Partial<Song>) {
    setSaved(false)
    setFormError(null)
    setDraft((current) => ({ ...current, ...patch }))
  }

  function updateNote(index: number, patch: Partial<SongNote>) {
    setSaved(false)
    setFormError(null)
    setDraft((current) => ({
      ...current,
      notes: current.notes.map((note, noteIndex) => (noteIndex === index ? { ...note, ...patch } : note)),
    }))
  }

  function save() {
    if (!validation.ok) return
    const taken = songs.some((song) => song.id === validation.song.id && song.id !== originalId)
    if (taken) {
      setFormError('Ya hay un tema con ese id.')
      return
    }
    onSave(validation.song, originalId)
    setOriginalId(validation.song.id)
    setDraft(validation.song)
    setSaved(true)
    setFormError(null)
  }

  function applyPaste() {
    try {
      const parsed: unknown = JSON.parse(paste)
      let body = parsed
      if (Array.isArray(parsed)) {
        if (parsed.length !== 1) {
          setPasteErrors(['Pegá un tema. Si es una lista, tiene que tener un solo elemento.'])
          setPasteMessage(null)
          return
        }
        body = parsed[0]
      }
      const result = validateSong(body)
      if (!result.ok) {
        setPasteErrors(result.errors)
        setPasteMessage(null)
        return
      }
      setDraft(result.song)
      setPasteErrors([])
      setPasteMessage('JSON cargado en el editor. Guardá para usarlo en la práctica.')
      setSaved(false)
    } catch {
      setPasteErrors(['Ese texto no es JSON válido.'])
      setPasteMessage(null)
    }
  }

  function hear(pitch: string) {
    pianoNoteOn(pitch, 0.85)
    window.setTimeout(() => pianoNoteOff(pitch), 450)
  }

  return (
    <section className="view">
      <h2>Editor</h2>
      <p className="lede">
        Cada nota tiene altura, inicio en tiempos y duración en tiempos. El tempo está en negras por minuto. Se guarda
        en este navegador.
      </p>
      <div className="chip-row">
        {songs.map((song) => (
          <button
            key={song.id}
            type="button"
            className={song.id === selectedId ? 'chip is-on' : 'chip'}
            onClick={() => onSelect(song.id)}
          >
            {song.title}
          </button>
        ))}
        <button
          type="button"
          className="chip"
          onClick={() => {
            const created = blankSong()
            onSave(created, null)
            onSelect(created.id)
          }}
        >
          Tema nuevo
        </button>
      </div>
      <form
        className="editor-form"
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <label className="field">
          <span>Título</span>
          <input value={draft.title} onChange={(event) => update({ title: event.target.value })} />
        </label>
        <label className="field">
          <span>Artista</span>
          <input value={draft.artist} onChange={(event) => update({ artist: event.target.value })} />
        </label>
        <div className="beat-row">
          <label className="field">
            <span>Id</span>
            <input
              value={draft.id}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              onChange={(event) => update({ id: event.target.value.trim() })}
            />
          </label>
          <label className="field">
            <span>Tempo</span>
            <input
              inputMode="decimal"
              value={Number.isFinite(draft.bpm) ? draft.bpm : ''}
              onChange={(event) => update({ bpm: event.target.value === '' ? Number.NaN : Number(event.target.value) })}
            />
          </label>
        </div>
        <label className="field">
          <span>Etiqueta</span>
          <input
            value={draft.label ?? ''}
            onChange={(event) => update({ label: event.target.value })}
          />
        </label>
        <div className="note-list">
          {draft.notes.map((note, index) => (
            <NoteCard
              key={`${originalId ?? 'nuevo'}-${index}`}
              note={note}
              index={index}
              onChange={(patch) => updateNote(index, patch)}
              onRemove={() => {
                setSaved(false)
                setDraft((current) => ({ ...current, notes: current.notes.filter((_, noteIndex) => noteIndex !== index) }))
              }}
              onHear={() => hear(note.pitch)}
            />
          ))}
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => {
            const last = draft.notes[draft.notes.length - 1]
            const start = last ? Math.round((last.startBeat + last.durationBeats) * 1000) / 1000 : 0
            const pitch = last && pitchToMidi(last.pitch) !== null ? last.pitch : 'C4'
            setSaved(false)
            setDraft((current) => ({
              ...current,
              notes: [...current.notes, { pitch, startBeat: start, durationBeats: 1 }],
            }))
          }}
        >
          Agregar nota
        </button>
        {!validation.ok ? (
          <ul className="errors" role="alert">
            {validation.errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        ) : null}
        {formError ? <p className="warning">{formError}</p> : null}
        {saved ? <p className="ok">Guardado en este navegador.</p> : null}
        <button type="submit" className="btn primary" disabled={!validation.ok}>
          Guardar
        </button>
      </form>
      <details className="fold">
        <summary>Ver JSON</summary>
        <textarea className="json-box" readOnly rows={10} value={json} />
      </details>
      <details className="fold">
        <summary>Pegar JSON</summary>
        <textarea
          className="json-box"
          rows={8}
          value={paste}
          spellCheck={false}
          onChange={(event) => setPaste(event.target.value)}
        />
        <button type="button" className="btn" onClick={applyPaste}>
          Aplicar JSON
        </button>
        {pasteMessage ? <p className="ok">{pasteMessage}</p> : null}
        {pasteErrors.length > 0 ? (
          <ul className="errors" role="alert">
            {pasteErrors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        ) : null}
      </details>
      <div className="danger-row">
        <button
          type="button"
          className="btn quiet"
          onClick={() => {
            if (!confirmDelete) {
              setConfirmDelete(true)
              return
            }
            if (originalId) onDelete(originalId)
            setConfirmDelete(false)
          }}
        >
          {confirmDelete ? 'Confirmar quitar' : 'Quitar de este navegador'}
        </button>
        <button
          type="button"
          className="btn quiet"
          onClick={() => {
            if (!confirmRestore) {
              setConfirmRestore(true)
              return
            }
            onRestore()
            setConfirmRestore(false)
          }}
        >
          {confirmRestore ? 'Confirmar restaurar' : 'Restaurar ejemplos'}
        </button>
      </div>
    </section>
  )
}
