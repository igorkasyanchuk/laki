// Bots (Labs): a bot that comes to ask you something (the view's bots, its state turning asks), or says a task is done
// (a last line that starts with Done:, bots.ts): a notification named for it, its click opens its chat; one a question,
// in the thread it's asked in (A182). What the window finds as it opens is taken as known, not said again
import { useEffect, useRef } from 'react'
import type { View } from '../../shared/types'
import { botRows } from '../../shared/botRows'
import { notify } from './api'

export function useBotAsks(view: View | null, open: (id: string, thread?: string) => void) {
  const was = useRef<Map<string, { asks: Set<string>; last?: string }> | null>(null)
  useEffect(() => {
    if (!view) return
    const now = new Map((view.bots ?? []).map(b => [b.id, { asks: new Set(botRows(b).map(r => r.id)), last: b.last }]))
    for (const b of was.current ? (view.bots ?? []) : []) {
      const before = was.current!.get(b.id)
      if (b.notify === 'off') continue // K6: its Notifications: Off (asks and Done: none), Questions only (no Done)
      for (const r of botRows(b)) if (!before?.asks.has(r.id)) notify(`${b.name}${r.in ? ` in ${r.in}` : ''} asks you`, r.text ?? 'It waits for your answer', '', () => open(b.id, r.thread), view.settings.notifySound)
      if (b.last !== before?.last && /^Done:/i.test(b.last ?? '') && b.state === 'idle' && b.notify !== 'asks' && !b.under /* F12: a helper's goes to its lead */) notify(`${b.name}: done`, b.last!.replace(/^Done:\s*/i, ''), '', () => open(b.id), view.settings.notifySound)
    }
    was.current = now
  }, [view?.bots])
}
