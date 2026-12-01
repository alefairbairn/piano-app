import { useEffect, useRef } from 'react'

const CODE_MAP: Record<string, string> = {
  KeyA: 'C4',
  KeyW: 'C#4',
  KeyS: 'D4',
  KeyE: 'D#4',
  KeyD: 'E4',
  KeyF: 'F4',
  KeyT: 'F#4',
  KeyG: 'G4',
  KeyY: 'G#4',
  KeyH: 'A4',
  KeyU: 'A#4',
  KeyJ: 'B4',
  KeyK: 'C5',
  KeyO: 'C#5',
  KeyL: 'D5',
  KeyP: 'D#5',
  Semicolon: 'E5',
  Quote: 'F5',
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

/** Computer-keyboard fallback. Physical key positions, so a Spanish layout still plays. */
export function useComputerKeyboard(onNoteOn: (pitch: string) => void, onNoteOff: (pitch: string) => void) {
  const down = useRef(new Set<string>())
  const onNoteOnRef = useRef(onNoteOn)
  const onNoteOffRef = useRef(onNoteOff)

  useEffect(() => {
    onNoteOnRef.current = onNoteOn
    onNoteOffRef.current = onNoteOff
  }, [onNoteOn, onNoteOff])

  useEffect(() => {
    function releaseAll() {
      for (const pitch of down.current) onNoteOffRef.current(pitch)
      down.current.clear()
    }
    function onDown(event: KeyboardEvent) {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      if (isTypingTarget(event.target)) return
      const pitch = CODE_MAP[event.code]
      if (!pitch || down.current.has(pitch)) return
      event.preventDefault()
      down.current.add(pitch)
      onNoteOnRef.current(pitch)
    }
    function onUp(event: KeyboardEvent) {
      const pitch = CODE_MAP[event.code]
      if (!pitch || !down.current.has(pitch)) return
      down.current.delete(pitch)
      onNoteOffRef.current(pitch)
    }
    window.addEventListener('keydown', onDown)
    window.addEventListener('keyup', onUp)
    window.addEventListener('blur', releaseAll)
    return () => {
      window.removeEventListener('keydown', onDown)
      window.removeEventListener('keyup', onUp)
      window.removeEventListener('blur', releaseAll)
      releaseAll()
    }
  }, [])
}
