// #1: claude's Elicitation hook, the daemon's side (the card: shared/elicit.ts, renderer Elicit.tsx). core.ts' hook
// hands it state elicit; main.ts' elicitAnswer is the card's answer
import type { Tab } from '../shared/types.ts'
import { type ElicitAction, elicitContent, elicitOf, elicitOut } from '../shared/elicit.ts'
import { changed, findTab, rt, rtOf, turn } from './core.ts'

// claude's Elicitation hook (an MCP server asks for a form or a link mid tool call): a card in the Reader, under the
// terminal and in Needs you, while laki hook waits (ELICIT_WAIT); the answer goes back as claude's JSON. Not shown
// (a form Laki can't draw), Answer in the terminal, a newer one or no answer in time: nothing, and claude asks in its own dialog
export const ELICIT_WAIT = Number(process.env.LAKI_ELICIT_WAIT) || 10 * 60_000 // hook.ts waits a little longer, claude's timeout longer still
export const ELICIT_HOOK_S = 11 * 60 // claude's timeout on the hook (core.ts hookFiles)
let elicitN = 0
export function elicitWait(tab: Tab, p: { tab: string; payload?: unknown; at?: number }): Promise<object | undefined> | undefined {
  const r = rtOf(tab.id)
  const view = elicitOf(p.payload, `el${Date.now().toString(36)}${++elicitN}`)
  r.elicit?.done() // an older one still up: its hook goes on to claude's own dialog
  if (!view) return
  return new Promise(res => {
    const t = setTimeout(() => done(), ELICIT_WAIT)
    const done = (out?: object) => {
      clearTimeout(t)
      if (r.elicit?.view.id === view.id) (r.elicit = undefined), changed()
      res(out)
    }
    r.elicit = { view, done }
    turn({ tab: tab.id, state: 'waiting', payload: { hook_event_name: 'Elicitation' }, at: p.at })
  })
}
// its turn ended (Esc in the terminal, Stop, the agent gone): the card goes, its hook prints nothing
export const elicitDrop = (tab: string) => rt.get(tab)?.elicit?.done()
// the card's answer: accept (a form's values, checked as its fields say), decline, cancel; terminal: claude's own dialog
export function elicitAnswer(p: { tab: string; id: string; action: ElicitAction | 'terminal'; values?: Record<string, unknown> }) {
  const r = rtOf(findTab(p.tab).id)
  const e = r.elicit
  if (!e || e.view.id !== p.id) throw new Error('that question was answered or is gone')
  if (p.action === 'terminal') return e.done(), {}
  if (!['accept', 'decline', 'cancel'].includes(p.action)) throw new Error('accept, decline, cancel or terminal')
  const c = p.action === 'accept' && e.view.mode === 'form' ? elicitContent(e.view.fields, p.values && typeof p.values === 'object' ? p.values : {}) : {}
  if (c.error) throw new Error(c.error)
  e.done(elicitOut(p.action, c.content))
  turn({ tab: p.tab, state: 'running' })
  return {}
}

