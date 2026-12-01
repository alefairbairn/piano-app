import bundled from '../../data/songs.json' with { type: 'json' }
import { validateSong } from '../editor/validateSong.ts'
import type { Song } from './types.ts'

export function bundledSongs(): Song[] {
  const source: unknown = bundled
  if (!Array.isArray(source)) {
    throw new Error('data/songs.json tiene que ser una lista de temas.')
  }
  const songs = source.flatMap((item) => {
    const result = validateSong(item)
    return result.ok ? [result.song] : []
  })
  if (songs.length === 0) {
    throw new Error('data/songs.json no tiene temas válidos.')
  }
  return songs
}
