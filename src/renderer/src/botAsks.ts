// Bots (Labs): a bot that comes to ask you something (the view's bots, its state turning asks): a notification named
// for it, its click opens its chat. The ones asking as the window opens are taken as known, not said again
import { useEffect, useRef } from 'react'
import type { View } from '../../shared/types'
import { notify } from './api'

export function useBotAsks(view: View | null, open: (id: string) => void) {
  const was = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!view) return
    const now = new Set((view.bots ?? []).filter(b => b.state === 'asks').map(b => b.id))
    if (was.current) for (const b of view.bots ?? []) if (now.has(b.id) && !was.current.has(b.id)) notify(`${b.name} asks you`, b.last ?? 'It waits for your answer', '', () => open(b.id), view.settings.notifySound)
    was.current = now
  }, [view?.bots])
}
