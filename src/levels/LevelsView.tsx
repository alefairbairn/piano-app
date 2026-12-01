import { STAGE_INFO, STAGE_ORDER, type PracticeLevel } from './generateLevels.ts'
import type { Song } from '../songs/types.ts'

export function LevelsView({
  song,
  levels,
  scores,
  onPick,
  onEdit,
}: {
  song: Song | null
  levels: readonly PracticeLevel[]
  scores: Readonly<Record<string, number>>
  onPick: (id: string) => void
  onEdit: () => void
}) {
  if (!song) {
    return (
      <section className="view">
        <h2>Niveles</h2>
        <div className="panel">
          <p>Elegí un tema para armar los cuatro pasos.</p>
        </div>
      </section>
    )
  }

  return (
    <section className="view">
      <h2>Niveles</h2>
      <p className="lede">
        {song.artist} — {song.title}. {song.label ?? 'Fragmento de práctica.'}
      </p>
      <button type="button" className="btn" onClick={onEdit}>
        Editar este tema
      </button>
      {STAGE_ORDER.map((stage) => {
        const items = levels.filter((level) => level.stage === stage)
        const info = STAGE_INFO[stage]
        return (
          <section key={stage} className="stage">
            <h3>
              {stage} · {info.title}
            </h3>
            <p className="blurb">{info.blurb}</p>
            {items.length === 0 ? (
              <p className="hint">Este fragmento no alcanza para este paso.</p>
            ) : (
              <div className={stage === 1 || stage === 2 ? 'level-grid' : 'level-list'}>
                {items.map((level) => {
                  const score = scores[level.id]
                  return (
                    <button key={level.id} type="button" className="level-button" onClick={() => onPick(level.id)}>
                      <span>{level.title}</span>
                      <span className="level-meta">
                        {level.stage > 1 ? `${level.notes.length} notas` : '1 nota'}
                        {score !== undefined ? ` · ${score}%` : ''}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </section>
        )
      })}
    </section>
  )
}
