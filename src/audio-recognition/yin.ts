/**
 * Experimental monophonic pitch detector.
 *
 * YIN autocorrelation (de Cheveigné & Kawahara, 2002), implemented here
 * without third-party audio code. It estimates one fundamental frequency.
 * Chords, noise, quiet onsets, and missing fundamentals can be wrong.
 */

export interface PitchEstimate {
  frequency: number | null
  confidence: number
}

export interface YinOptions {
  threshold?: number
  minFrequency?: number
  maxFrequency?: number
  rmsFloor?: number
}

export function signalRms(buffer: Float32Array): number {
  let sum = 0
  for (let i = 0; i < buffer.length; i += 1) {
    const sample = buffer[i] ?? 0
    sum += sample * sample
  }
  return Math.sqrt(sum / buffer.length)
}

export function detectPitchYIN(
  buffer: Float32Array,
  sampleRate: number,
  options: YinOptions = {},
): PitchEstimate {
  const none = { frequency: null, confidence: 0 }
  if (buffer.length < 128 || !Number.isFinite(sampleRate) || sampleRate <= 0) return none

  const rms = signalRms(buffer)
  if (rms < 1e-5) return none
  if (options.rmsFloor !== undefined && rms < options.rmsFloor) return none

  const threshold = options.threshold ?? 0.12
  const minFrequency = options.minFrequency ?? 70
  const maxFrequency = options.maxFrequency ?? 1400
  const tauMin = Math.max(2, Math.floor(sampleRate / maxFrequency))
  const tauMax = Math.min(Math.floor(sampleRate / minFrequency), Math.floor(buffer.length / 2) - 1)
  if (tauMax <= tauMin + 2) return none

  const windowSize = buffer.length - tauMax
  const diff = new Float64Array(tauMax + 1)
  for (let tau = 1; tau <= tauMax; tau += 1) {
    let sum = 0
    for (let i = 0; i < windowSize; i += 1) {
      const delta = (buffer[i] ?? 0) - (buffer[i + tau] ?? 0)
      sum += delta * delta
    }
    diff[tau] = sum
  }

  const cmnd = new Float64Array(tauMax + 1)
  cmnd[0] = 1
  let running = 0
  for (let tau = 1; tau <= tauMax; tau += 1) {
    running += diff[tau] ?? 0
    cmnd[tau] = running === 0 ? 1 : ((diff[tau] ?? 0) * tau) / running
  }

  let tau = -1
  for (let t = tauMin; t <= tauMax; t += 1) {
    if ((cmnd[t] ?? 1) < threshold) {
      tau = t
      while (tau + 1 <= tauMax && (cmnd[tau + 1] ?? 1) < (cmnd[tau] ?? 1)) tau += 1
      break
    }
  }

  if (tau === -1) {
    let best = Infinity
    let bestTau = -1
    for (let t = tauMin; t <= tauMax; t += 1) {
      const value = cmnd[t] ?? 1
      if (value < best) {
        best = value
        bestTau = t
      }
    }
    if (bestTau === -1 || best > 0.45) return none
    tau = bestTau
  }

  let period = tau
  if (tau > 1 && tau < tauMax) {
    const s0 = cmnd[tau - 1] ?? 1
    const s1 = cmnd[tau] ?? 1
    const s2 = cmnd[tau + 1] ?? 1
    const denom = 2 * s1 - s2 - s0
    if (denom !== 0) {
      const shift = (s2 - s0) / (2 * denom)
      if (Number.isFinite(shift)) period = tau + shift
    }
  }
  if (period <= 0) return none

  const confidence = Math.max(0, Math.min(1, 1 - (cmnd[tau] ?? 1)))
  return { frequency: sampleRate / period, confidence }
}
