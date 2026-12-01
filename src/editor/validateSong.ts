import { isKeyboardPitch, normalizePitch } from '../audio/pitchMap.ts'
import type { Song, SongNote } from '../songs/types.ts'

export type ValidateResult = { ok: true; song: Song } | { ok: false; errors: string[] }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function roundBeat(value: number): number {
  return Math.round(value * 1000) / 1000
}

export function validateSong(input: unknown): ValidateResult {
  if (!isRecord(input)) {
    return { ok: false, errors: ['El tema tiene que ser un objeto JSON.'] }
  }

  const errors: string[] = []
  const id = typeof input.id === 'string' ? input.id.trim() : ''
  const title = typeof input.title === 'string' ? input.title.trim() : ''
  const artist = typeof input.artist === 'string' ? input.artist.trim() : ''
  const bpm = typeof input.bpm === 'number' ? input.bpm : Number.NaN

  if (!id || id.length > 80 || /\s/.test(id)) {
    errors.push('El id es obligatorio, corto y sin espacios.')
  }
  if (!title || title.length > 120) errors.push('Falta el título, o es demasiado largo.')
  if (!artist || artist.length > 120) errors.push('Falta el artista, o es demasiado largo.')
  if (!Number.isFinite(bpm) || bpm < 40 || bpm > 240) {
    errors.push('El tempo tiene que estar entre 40 y 240 negras por minuto.')
  }

  let label: string | undefined
  if (input.label !== undefined) {
    if (typeof input.label !== 'string') {
      errors.push('La etiqueta tiene que ser texto.')
    } else {
      const trimmed = input.label.trim()
      if (trimmed.length > 160) errors.push('La etiqueta es demasiado larga.')
      else if (trimmed) label = trimmed
    }
  }

  const notes: SongNote[] = []
  if (!Array.isArray(input.notes) || input.notes.length === 0) {
    errors.push('El tema necesita al menos una nota.')
  } else if (input.notes.length > 256) {
    errors.push('El editor acepta hasta 256 notas.')
  } else {
    input.notes.forEach((item, index) => {
      const place = `La nota ${index + 1}`
      if (!isRecord(item)) {
        errors.push(`${place} tiene que ser un objeto.`)
        return
      }
      const pitch = typeof item.pitch === 'string' ? item.pitch.trim() : ''
      const startBeat = typeof item.startBeat === 'number' ? item.startBeat : Number.NaN
      const durationBeats = typeof item.durationBeats === 'number' ? item.durationBeats : Number.NaN
      const normalized = normalizePitch(pitch)
      if (!normalized || !isKeyboardPitch(pitch)) {
        errors.push(`${place} usa una altura entre C3 y C6, por ejemplo A4 o Bb3.`)
      }
      if (!Number.isFinite(startBeat) || startBeat < 0 || startBeat > 10000) {
        errors.push(`${place} tiene un inicio inválido.`)
      }
      if (!Number.isFinite(durationBeats) || durationBeats <= 0 || durationBeats > 64) {
        errors.push(`${place} tiene una duración inválida.`)
      }
      if (normalized && isKeyboardPitch(pitch) && Number.isFinite(startBeat) && Number.isFinite(durationBeats)) {
        notes.push({
          pitch: normalized,
          startBeat: roundBeat(Math.max(0, startBeat)),
          durationBeats: roundBeat(durationBeats),
        })
      }
    })
  }

  if (errors.length > 0 || !Number.isFinite(bpm)) return { ok: false, errors }
  const song: Song = { id, title, artist, bpm: roundBeat(bpm), notes }
  if (label) song.label = label
  return { ok: true, song }
}

export function formatSong(song: Song): string {
  const body: Record<string, unknown> = {
    id: song.id,
    title: song.title,
    artist: song.artist,
    bpm: song.bpm,
  }
  if (song.label) body.label = song.label
  body.notes = song.notes.map((note) => ({
    pitch: note.pitch,
    startBeat: note.startBeat,
    durationBeats: note.durationBeats,
  }))
  return JSON.stringify(body, null, 2)
}
