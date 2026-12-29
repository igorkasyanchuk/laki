// U195: a click on what Usage names leads to its spend: a workspace's in Info (Spend.tsx), a bot's Spend & details (Bots.tsx).
// Said here and taken once by the one it's for, drawn already or a moment later: ws:<id>, bot:<id>
import { useEffect } from 'react'

let want = ''
export const spendGo = (at: string) => ((want = at), window.dispatchEvent(new Event('laki-spend')))
export function useSpendAt(at: string | undefined, open: () => void) {
  useEffect(() => {
    const look = () => void (want && want === at && ((want = ''), open()))
    look()
    window.addEventListener('laki-spend', look)
    return () => window.removeEventListener('laki-spend', look)
  }, [at])
}
// what a source of Where it went leads to: a workspace here or archived, a bot; undefined: one deleted (or hidden in
// Recording mode: it isn't in the window's list), Laki AI's others, outside Laki
export type SrcTo = { open: 'ws' | 'archived' | 'bot'; id: string }
export function srcTarget(src: string, names: (id: string) => { archived?: boolean } | undefined, bots: { id: string }[] = []): SrcTo | undefined {
  const [, kind, id] = /^(ai:bots|ws):(.+)$/s.exec(src) ?? []
  if (kind === 'ai:bots') return bots.some(b => b.id === id) ? { open: 'bot', id } : undefined
  const w = kind && names(id)
  return w ? { open: w.archived ? 'archived' : 'ws', id } : undefined
}
