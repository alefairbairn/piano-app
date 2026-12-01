import type { MicStatus, DetectedNote } from './useMicrophonePitch.ts'
import { formatCents, tuningLabel } from './tuning.ts'

export function Tuner({
  status,
  message,
  detected,
  guideOn,
  onToggle,
}: {
  status: MicStatus
  message: string | null
  detected: DetectedNote | null
  guideOn: boolean
  onToggle: () => void
}) {
  const listening = status === 'listening' || status === 'requesting'
  const cents = detected ? Math.max(-50, Math.min(50, detected.cents)) : 0
  const label = detected ? tuningLabel(detected.cents) : null
  const buttonLabel =
    status === 'requesting'
      ? 'Pidiendo permiso…'
      : status === 'listening'
        ? 'Apagar micrófono'
        : status === 'denied' || status === 'error'
          ? 'Reintentar micrófono'
          : 'Activar micrófono'

  return (
    <section className="tuner" aria-label="Afinador experimental">
      <div className="tuner-head">
        <p className="badge">Experimental</p>
        <button
          type="button"
          className={listening ? 'btn primary' : 'btn'}
          aria-pressed={listening}
          disabled={status === 'unsupported'}
          onClick={onToggle}
        >
          {buttonLabel}
        </button>
      </div>
      <p className="tuner-copy">
        Reconocimiento por micrófono, aparte del teclado. Estima una sola nota con el algoritmo YIN y muestra si
        quedó bemol, afinada o sostenida.
      </p>
      <div className="meter" aria-hidden="true">
        <span className="meter-zone" />
        <span className="meter-needle" style={{ left: `calc(50% + ${cents * 0.9}%)` }} />
      </div>
      <div className="meter-labels">
        <span>Bemol</span>
        <span>0</span>
        <span>Sostenido</span>
      </div>
      <p className="tuner-readout" aria-live="polite">
        {detected ? (
          <>
            <strong>{detected.pitch}</strong>
            <span>{formatCents(detected.cents)}</span>
            <span className={label === 'Afinado' ? 'is-good' : ''}>{label}</span>
          </>
        ) : (
          <span>{status === 'listening' ? 'Escuchando…' : 'Micrófono en espera'}</span>
        )}
      </p>
      {message ? <p className="warning">{message}</p> : null}
      {listening && guideOn ? (
        <p className="hint">Si la guía suena por el parlante, el micrófono puede contarla como tuya. Mejor con auriculares.</p>
      ) : null}
      <p className="hint">
        No lee acordes. Le cuesta el ruido, las notas flojas, un fundamental débil y la demora del análisis. En el
        teléfono hace falta HTTPS o localhost.
      </p>
    </section>
  )
}
