import { useCallback, useEffect, useRef, useState } from 'react'
import { resumeAudio } from '../audio/piano.ts'
import { frequencyToNote } from '../audio/pitchMap.ts'
import { detectPitchYIN, signalRms } from './yin.ts'

export type MicStatus = 'idle' | 'requesting' | 'listening' | 'denied' | 'unsupported' | 'error'

export interface DetectedNote {
  pitch: string
  cents: number
  frequency: number
  confidence: number
}

function describeMicError(error: unknown): { status: 'denied' | 'unsupported' | 'error'; message: string } {
  const name = error instanceof DOMException || error instanceof Error ? error.name : ''
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return {
      status: 'denied',
      message: 'El navegador bloqueó el micrófono. La práctica con el teclado sigue disponible.',
    }
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      status: 'error',
      message: 'No encontré un micrófono en este dispositivo. Podés seguir con el teclado.',
    }
  }
  if (name === 'SecurityError' || name === 'NotSupportedError') {
    return {
      status: 'unsupported',
      message: 'Este navegador no dejó usar el micrófono. Hace falta HTTPS o localhost. El teclado sigue disponible.',
    }
  }
  return {
    status: 'error',
    message: 'No pude abrir el micrófono. El teclado en pantalla sigue disponible.',
  }
}

/**
 * Experimental microphone pitch listener.
 * The on-screen keyboard does not depend on this. Call start() from a tap.
 */
export function useMicrophonePitch(onOnset: (pitch: string) => void) {
  const onOnsetRef = useRef(onOnset)
  useEffect(() => {
    onOnsetRef.current = onOnset
  }, [onOnset])
  const [status, setStatus] = useState<MicStatus>('idle')
  const [message, setMessage] = useState<string | null>(null)
  const [detected, setDetected] = useState<DetectedNote | null>(null)
  const generation = useRef(0)
  const cleanup = useRef<(() => void) | null>(null)

  const stop = useCallback(() => {
    generation.current += 1
    cleanup.current?.()
    cleanup.current = null
    setStatus('idle')
    setMessage(null)
    setDetected(null)
  }, [])

  const start = useCallback(() => {
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === 'undefined') {
      setStatus('unsupported')
      setMessage('Este navegador no expone el micrófono. La práctica con el teclado sigue disponible.')
      setDetected(null)
      return
    }
    if (!window.isSecureContext) {
      setStatus('error')
      setMessage('El micrófono pide HTTPS o localhost. Por la IP de la red, con http, el teclado igual funciona.')
      setDetected(null)
      return
    }

    generation.current += 1
    cleanup.current?.()
    cleanup.current = null
    const id = generation.current
    setStatus('requesting')
    setMessage('Pidiendo permiso para el micrófono…')
    setDetected(null)

    const pending = navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      video: false,
    })
    void resumeAudio().catch(() => undefined)

    pending.then(
      async (stream) => {
        if (generation.current !== id) {
          for (const track of stream.getTracks()) track.stop()
          return
        }
        try {
          const ctx = await resumeAudio()
          if (generation.current !== id) {
            for (const track of stream.getTracks()) track.stop()
            return
          }
          const source = ctx.createMediaStreamSource(stream)
          const analyser = ctx.createAnalyser()
          analyser.fftSize = 2048
          analyser.smoothingTimeConstant = 0
          source.connect(analyser)
          const buffer = new Float32Array(analyser.fftSize)
          let raf = 0
          let stopped = false
          let lastAnalysis = 0
          let lastUi = 0
          let stablePitch: string | null = null
          let stableCount = 0
          let lastOnsetPitch: string | null = null
          let lastOnsetAt = 0
          let silentFrames = 0

          const loop = (nowMs: number) => {
            if (stopped || generation.current !== id) return
            raf = requestAnimationFrame(loop)
            if (nowMs - lastAnalysis < 40) return
            lastAnalysis = nowMs
            analyser.getFloatTimeDomainData(buffer)
            const rms = signalRms(buffer)
            if (rms < 0.006) {
              silentFrames += 1
              stablePitch = null
              stableCount = 0
              if (silentFrames > 4 && nowMs - lastUi > 80) {
                lastUi = nowMs
                lastOnsetPitch = null
                setDetected(null)
              }
              return
            }
            silentFrames = 0
            const estimate = detectPitchYIN(buffer, ctx.sampleRate, {
              minFrequency: 90,
              maxFrequency: 1500,
              threshold: 0.12,
              rmsFloor: 0.006,
            })
            if (estimate.frequency === null || estimate.confidence < 0.8) {
              stableCount = 0
              return
            }
            const note = frequencyToNote(estimate.frequency)
            if (!note) return
            if (nowMs - lastUi > 80) {
              lastUi = nowMs
              setDetected({
                pitch: note.pitch,
                cents: note.cents,
                frequency: estimate.frequency,
                confidence: estimate.confidence,
              })
            }
            if (note.pitch === stablePitch) stableCount += 1
            else {
              stablePitch = note.pitch
              stableCount = 1
            }
            const nowSec = ctx.currentTime
            if (stableCount >= 3 && note.pitch !== lastOnsetPitch && nowSec - lastOnsetAt > 0.22) {
              lastOnsetPitch = note.pitch
              lastOnsetAt = nowSec
              onOnsetRef.current(note.pitch)
            }
          }

          raf = requestAnimationFrame(loop)
          setStatus('listening')
          setMessage(null)
          cleanup.current = () => {
            if (stopped) return
            stopped = true
            cancelAnimationFrame(raf)
            source.disconnect()
            for (const track of stream.getTracks()) track.stop()
          }
        } catch {
          if (generation.current !== id) return
          for (const track of stream.getTracks()) track.stop()
          setStatus('error')
          setMessage('No pude analizar el micrófono. El teclado sigue disponible.')
        }
      },
      (error: unknown) => {
        if (generation.current !== id) return
        const described = describeMicError(error)
        setStatus(described.status)
        setMessage(described.message)
        setDetected(null)
      },
    )
  }, [])

  useEffect(
    () => () => {
      generation.current += 1
      cleanup.current?.()
      cleanup.current = null
    },
    [],
  )

  return { status, message, detected, start, stop }
}
