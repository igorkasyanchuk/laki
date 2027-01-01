// A357: a bot takes back its own open card, or puts another in its place (laki_ask withdraw, replace; laki_ship's and the
// like after a withdraw). The old one stays in the chat with its text, its buttons dead (AiAsk.over): aiAnswer refuses its
// id. Only one still open, in the chat whose turn it is; never a tool's permission, a card in the Inbox, nor one Laki put
// up itself (which bot gets it; follow on, a queued task, a cap's raise; a batch held or its answer wanted)
import { askOpen, type AiAsk } from '../shared/types.ts'
import { asking, changed } from './ai.ts'

const lakis = (a: AiAsk['act']) => a?.kind === 'route' || a?.kind === 'follow' || (a?.kind === 'batch' && !!a.text?.includes(':') /* botBatch.ts cardNow: <id>:held */)
const openOf = (t: ReturnType<typeof asking>) => t.chat.findLast(m => askOpen(m) && !m.ask!.perm && !m.ask!.inbox && !m.ask!.cont && !lakis(m.ask!.act))?.ask
const close = (ask: AiAsk, over: NonNullable<AiAsk['over']>) => void ((ask.over = over), (ask.picked = over === 'replaced' ? 'Replaced by a newer card' : 'Taken back'))

export async function swapAsk<P extends { chat?: string; replace?: unknown; withdraw?: unknown }>(p: P, ask: (p: P) => Promise<unknown>) {
  if (p.withdraw !== true && p.replace !== true) return ask(p)
  const t = asking(p.chat)
  const old = openOf(t)
  if (p.withdraw === true) {
    if (!old) throw new Error('no open card of yours here: answered already, or none asked')
    close(old, 'withdrawn')
    t.asked = false
    changed(t)
    return { withdrawn: old.id, note: 'Taken back: nothing is asked now. Go on, or ask again.' }
  }
  if (old) close(old, 'replaced')
  try {
    return await ask(p)
  } catch (e) {
    if (old) delete old.over, delete old.picked, changed(t) // the new one couldn't be asked: the old one still is
    throw e
  }
}
