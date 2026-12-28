// U105: the message being typed to an agent in Review's agent pane (FullReview.tsx AgentPane), by workspace: kept as the
// side column shows another tab, sent once however often ⌘⏎ is pressed
// U302: past a window reload too (keptMap.ts); what's on its way isn't
import { keptMap } from './keptMap.ts'

const drafts = keptMap<string>('laki.paneDrafts', { ok: v => typeof v === 'string' })
const going = new Map<string, Promise<void>>()
export const draftOf = (ws: string) => drafts.get(ws) ?? ''
export const draftKeep = (ws: string, text: string) => void (text ? drafts.set(ws, text) : drafts.delete(ws))
export const sendingOf = (ws: string) => going.get(ws) // on its way: a pane opened meanwhile waits for it too
// undefined: nothing to send, or one is on its way. Sent: the draft goes, unless it's not what was sent any more
export function draftSend(ws: string, send: (text: string) => Promise<unknown>) {
  const was = draftOf(ws)
  if (!was.trim() || going.has(ws)) return
  const p = send(was.trim())
    .then(() => void (draftOf(ws) === was && drafts.delete(ws)))
    .finally(() => going.delete(ws))
  going.set(ws, p)
  return p
}
