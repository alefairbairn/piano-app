import { useCallback, useEffect, useState } from 'react'
import { bundledSongs } from './loadSongs.ts'
import { validateSong } from '../editor/validateSong.ts'
import type { Song } from './types.ts'

const STORAGE_KEY = 'ensayo.library.v1'

interface LibraryState {
  songs: Song[]
  warning: string | null
}

function loadLibrary(): LibraryState {
  const examples = bundledSongs()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { songs: examples, warning: null }
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return { songs: examples, warning: 'Los temas guardados no servían. Volví a los ejemplos.' }
    }
    const songs: Song[] = []
    const seen = new Set<string>()
    for (const item of parsed) {
      const result = validateSong(item)
      if (!result.ok || seen.has(result.song.id)) continue
      seen.add(result.song.id)
      songs.push(result.song)
    }
    if (songs.length === 0 && parsed.length > 0) {
      return { songs: examples, warning: 'Los temas guardados no servían. Volví a los ejemplos.' }
    }
    return { songs, warning: null }
  } catch {
    return { songs: examples, warning: null }
  }
}

export function useLibrary() {
  const [state, setState] = useState<LibraryState>(loadLibrary)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.songs))
    } catch {
      // Private mode or a full disk: the edits stay in this tab.
    }
  }, [state.songs])

  const save = useCallback((song: Song, previousId: string | null) => {
    setState((prev) => {
      const anchor = previousId ?? song.id
      const index = prev.songs.findIndex((item) => item.id === anchor)
      const nextSongs = prev.songs.filter((item) => item.id !== previousId && item.id !== song.id)
      if (index === -1) nextSongs.push(song)
      else nextSongs.splice(Math.min(index, nextSongs.length), 0, song)
      return { songs: nextSongs, warning: null }
    })
  }, [])

  const remove = useCallback((id: string) => {
    setState((prev) => ({ ...prev, songs: prev.songs.filter((song) => song.id !== id) }))
  }, [])

  const restoreExamples = useCallback(() => {
    setState({ songs: bundledSongs(), warning: null })
  }, [])

  return { songs: state.songs, warning: state.warning, save, remove, restoreExamples }
}
