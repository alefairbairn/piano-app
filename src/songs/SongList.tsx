import type { Song } from './types.ts'

export function SongList({
  songs,
  selectedId,
  onSelect,
}: {
  songs: readonly Song[]
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  return (
    <section className="view">
      <h2>Temas</h2>
      <p className="lede">
        Tres fragmentos cortos del rock argentino, escritos para practicar. No son transcripciones y no tienen audio
        original.
      </p>
      {songs.length === 0 ? (
        <div className="panel">
          <p>No hay temas en este navegador. En el editor podés crear uno o restaurar los ejemplos.</p>
        </div>
      ) : (
        <div className="song-list">
          {songs.map((song) => (
            <button
              key={song.id}
              type="button"
              className={song.id === selectedId ? 'song-card is-selected' : 'song-card'}
              onClick={() => onSelect(song.id)}
            >
              <span className="artist">{song.artist}</span>
              <span className="song-title">{song.title}</span>
              {song.label ? <span className="badge">{song.label}</span> : null}
              <span className="meta">
                {song.bpm} negras/min · {song.notes.length} notas
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
