export interface SongNote {
  pitch: string
  startBeat: number
  durationBeats: number
}

export interface Song {
  id: string
  title: string
  artist: string
  bpm: number
  notes: SongNote[]
  /** Short public label, for example a simplified-excerpt warning. */
  label?: string
}
