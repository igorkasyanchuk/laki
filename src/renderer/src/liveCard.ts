// The agent browser's live card (AgentLive.tsx, AgentLiveCard.tsx), its state alone. U310: what a step opened folds by itself, what you
// opened stays till you close it; hidden for a workspace: its steps open nothing. Pure but for the hidden list, this
// window's (localStorage). test/live-card.test.ts
export type LiveState = { open: false | 'auto' | 'you'; gone: boolean /* till its next step */; at: number | null /* the time of a step looked back at; null: the latest */ }
export type LiveEvent = 'frame' | 'quiet' | 'open' | 'fold' | 'hide' | { at: number | null }
export const LIVE0: LiveState = { open: false, gone: false, at: null }
export function liveNext(s: LiveState, e: LiveEvent): LiveState {
  if (e === 'frame') return s.open === 'you' ? s : { open: 'auto', gone: false, at: null }
  if (e === 'quiet') return s.open === 'auto' ? { ...s, open: false } : s
  if (e === 'open') return { open: 'you', gone: false, at: null }
  if (e === 'fold') return { open: false, gone: false, at: null }
  if (e === 'hide') return { open: false, gone: true, at: null }
  return { open: 'you', gone: false, at: e.at }
}
const KEY = 'laki.agentLiveHidden'
const hidden = (): string[] => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []
  } catch {
    return []
  }
}
export const liveHidden = (ws: string) => hidden().includes(ws)
export const liveHide = (ws: string, on: boolean) => localStorage.setItem(KEY, JSON.stringify([...hidden().filter(x => x !== ws), ...(on ? [ws] : [])].slice(-200)))
