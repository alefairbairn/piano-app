/** How far a detected note sits from equal temperament, for the tuner readout. */
export function tuningLabel(cents: number): 'Afinado' | 'Sostenido' | 'Bemol' {
  if (Math.abs(cents) <= 12) return 'Afinado'
  return cents > 0 ? 'Sostenido' : 'Bemol'
}

export function formatCents(cents: number): string {
  if (cents > 0) return `+${cents} cents`
  if (cents < 0) return `−${Math.abs(cents)} cents`
  return '0 cents'
}
