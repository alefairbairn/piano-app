import { useEffect, useMemo, useState } from 'react'
import { SongEditor } from './editor/SongEditor.tsx'
import { generateLevels } from './levels/generateLevels.ts'
import { LevelsView } from './levels/LevelsView.tsx'
import { PracticeView } from './practice/PracticeView.tsx'
import { useLibrary } from './songs/library.ts'
import { SongList } from './songs/SongList.tsx'

type View = 'songs' | 'levels' | 'practice' | 'editor'

const SELECTED_KEY = 'ensayo.selected.v1'

const TABS: Array<{ id: View; label: string }> = [
  { id: 'songs', label: 'Temas' },
  { id: 'levels', label: 'Niveles' },
  { id: 'practice', label: 'Práctica' },
  { id: 'editor', label: 'Editor' },
]

export default function App() {
  const library = useLibrary()
  const [view, setView] = useState<View>('songs')
  const [songId, setSongId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SELECTED_KEY)
    } catch {
      return null
    }
  })
  const [levelPick, setLevelPick] = useState<{ songId: string; levelId: string } | null>(null)
  const [scores, setScores] = useState<Record<string, number>>({})

  const song = library.songs.find((item) => item.id === songId) ?? library.songs[0] ?? null
  const levels = useMemo(() => (song ? generateLevels(song) : []), [song])
  const level =
    song && levelPick?.songId === song.id ? (levels.find((item) => item.id === levelPick.levelId) ?? null) : null
  const levelIndex = level ? levels.findIndex((item) => item.id === level.id) : -1
  const hasNext = levelIndex >= 0 && levelIndex < levels.length - 1

  useEffect(() => {
    if (!song) return
    try {
      localStorage.setItem(SELECTED_KEY, song.id)
    } catch {
      // The selection still works for this visit.
    }
  }, [song])

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <p className="eyebrow">Sala de ensayo</p>
          <h1 className="wordmark">Ensayo</h1>
        </div>
        <p className="header-song">{song ? song.title : 'Sin tema'}</p>
      </header>
      {library.warning ? (
        <p className="banner" role="status">
          {library.warning}
        </p>
      ) : null}
      <main className={view === 'practice' ? 'main is-practice' : 'main'}>
        {view === 'songs' ? (
          <SongList
            songs={library.songs}
            selectedId={song?.id ?? null}
            onSelect={(id) => {
              setSongId(id)
              setView('levels')
            }}
          />
        ) : null}
        {view === 'levels' ? (
          <LevelsView
            song={song}
            levels={levels}
            scores={scores}
            onPick={(id) => {
              if (!song) return
              setLevelPick({ songId: song.id, levelId: id })
              setView('practice')
            }}
            onEdit={() => setView('editor')}
          />
        ) : null}
        {view === 'practice' ? (
          <PracticeView
            song={song}
            level={level}
            hasNext={hasNext}
            onScore={(id, score) => {
              setScores((prev) => (prev[id] === score ? prev : { ...prev, [id]: score }))
            }}
            onNext={() => {
              const next = levels[levelIndex + 1]
              if (next && song) setLevelPick({ songId: song.id, levelId: next.id })
            }}
            onShowLevels={() => setView('levels')}
          />
        ) : null}
        {view === 'editor' ? (
          <SongEditor
            songs={library.songs}
            selectedId={song?.id ?? null}
            onSelect={setSongId}
            onSave={(next, previousId) => {
              library.save(next, previousId)
              setSongId(next.id)
            }}
            onDelete={(id) => {
              library.remove(id)
              if (songId === id) setSongId(null)
            }}
            onRestore={() => {
              library.restoreExamples()
              setSongId(null)
            }}
          />
        ) : null}
      </main>
      <nav className="tabbar" aria-label="Secciones">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={view === tab.id ? 'tab is-on' : 'tab'}
            aria-current={view === tab.id ? 'page' : undefined}
            onClick={() => setView(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>
    </div>
  )
}
