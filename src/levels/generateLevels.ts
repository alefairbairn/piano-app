import type { Song, SongNote } from '../songs/types.ts'

export const STAGE_ORDER = [1, 2, 3, 4] as const
export type StageNumber = (typeof STAGE_ORDER)[number]

export const STAGE_INFO: Record<StageNumber, { title: string; blurb: string }> = {
  1: {
    title: 'Notas sueltas',
    blurb: 'Cada altura del fragmento, sola, para ubicarla en el teclado.',
  },
  2: {
    title: 'Intervalos',
    blurb: 'Dos notas seguidas, con la distancia que tienen en el tema.',
  },
  3: {
    title: 'Frases cortas',
    blurb: 'Grupos cortos, de hasta cinco notas, en el orden del fragmento.',
  },
  4: {
    title: 'Canción completa',
    blurb: 'El fragmento entero, con sus tiempos originales.',
  },
}

export interface PracticeLevel {
  id: string
  songId: string
  stage: StageNumber
  stageTitle: string
  title: string
  blurb: string
  notes: SongNote[]
}

function copyNote(note: SongNote): SongNote {
  return { pitch: note.pitch, startBeat: note.startBeat, durationBeats: note.durationBeats }
}

function roundBeat(value: number): number {
  return Math.round(value * 1000) / 1000
}

function orderedNotes(song: Song): SongNote[] {
  return song.notes
    .map((note, index) => ({ note, index }))
    .sort((a, b) => a.note.startBeat - b.note.startBeat || a.index - b.index)
    .map(({ note }) => copyNote(note))
}

/** Keep the musical gap, but cap long silences and separate stacked notes. */
function retime(notes: readonly SongNote[], maxGap: number): SongNote[] {
  if (notes.length === 0) return []
  const out: SongNote[] = []
  for (let i = 0; i < notes.length; i += 1) {
    const note = notes[i]
    if (!note) continue
    if (i === 0) {
      out.push({ pitch: note.pitch, startBeat: 0, durationBeats: note.durationBeats })
      continue
    }
    const previous = notes[i - 1]
    const placed = out[i - 1]
    if (!previous || !placed) continue
    let gap = note.startBeat - previous.startBeat
    if (!Number.isFinite(gap) || gap < 0.25) gap = Math.max(0.5, Math.min(previous.durationBeats, 1))
    if (gap > maxGap) gap = maxGap
    out.push({
      pitch: note.pitch,
      startBeat: roundBeat(placed.startBeat + gap),
      durationBeats: note.durationBeats,
    })
  }
  return out
}

function chunkPhrases(notes: readonly SongNote[], size: number): SongNote[][] {
  if (notes.length === 0) return []
  if (notes.length <= size) return [notes.map(copyNote)]
  const chunks: SongNote[][] = []
  for (let i = 0; i < notes.length; i += size) chunks.push(notes.slice(i, i + size).map(copyNote))
  const last = chunks[chunks.length - 1]
  if (last && last.length === 1 && chunks.length > 1) {
    chunks[chunks.length - 2]?.push(last[0] as SongNote)
    chunks.pop()
  }
  return chunks
}

function makeLevel(
  song: Song,
  stage: StageNumber,
  index: number,
  title: string,
  notes: SongNote[],
): PracticeLevel {
  const info = STAGE_INFO[stage]
  return {
    id: `${song.id}:${stage}:${index}`,
    songId: song.id,
    stage,
    stageTitle: info.title,
    title,
    blurb: info.blurb,
    notes,
  }
}

export function generateLevels(song: Song): PracticeLevel[] {
  const notes = orderedNotes(song)
  const levels: PracticeLevel[] = []

  notes.forEach((note, index) => {
    levels.push(
      makeLevel(song, 1, index, `Nota ${index + 1} · ${note.pitch}`, [
        { pitch: note.pitch, startBeat: 0, durationBeats: 1 },
      ]),
    )
  })

  for (let i = 0; i < notes.length - 1; i += 1) {
    const pair = retime([notes[i] as SongNote, notes[i + 1] as SongNote], 2)
    const title = `Intervalo ${i + 1} · ${pair[0]?.pitch ?? ''}–${pair[1]?.pitch ?? ''}`
    levels.push(makeLevel(song, 2, i, title, pair))
  }

  chunkPhrases(notes, 4).forEach((phrase, index) => {
    levels.push(makeLevel(song, 3, index, `Frase ${index + 1}`, retime(phrase, 4)))
  })

  levels.push(makeLevel(song, 4, 0, 'Fragmento completo', notes))
  return levels
}
