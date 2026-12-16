// #8: an agent's risky browser step asks first (Settings › Security › Agent browser: settings.browserGate,
// off, risky (unset) or forms): main finds it (shared/browserRisk.ts) and refuses it with RISKY; here a card asks
// you: Allow once, Always on this site (that site and kind, settings.browserAllow), Deny. Only your pick on the card
// lets it through (alertAnswer is the user's: an agent can't approve its own); a denial tells the agent to stop and ask
// you. Every decision goes in <data>/browser-gate.json, the newest LOG_MAX, for Settings
import { join } from 'node:path'
import { type GateMode, type Risk, RISKY } from '../shared/browserRisk.ts'
import { CERT, type CertAsk } from '../shared/cert.ts'
import { readJson, writeAtomic } from '../shared/conn.ts'
import { alertShow } from './alerts.ts'
import { browse, type BrowseIn, changed, findWs, log, save, state } from './core.ts'
import { dir } from './dir.ts'

export type GateLog = { at: number; ws: string; site: string; kind: Risk['kind']; what: string; why: string; op: string; decision: 'once' | 'always' | 'denied' | 'allowed' }
const LOG_MAX = 50
const file = () => join(dir, 'browser-gate.json')
export const gateLog = (): GateLog[] => (l => (Array.isArray(l) ? l : []))(readJson(file()))
const note = (e: GateLog) => {
  try {
    writeAtomic(file(), JSON.stringify([e, ...gateLog()].slice(0, LOG_MAX)))
  } catch (err) {
    log(`browser gate log: ${(err as Error).message}`)
  }
}
const modeOf = (): GateMode => (m => (m === 'off' || m === 'forms' ? m : 'risky'))(state.settings?.browserGate)
// the card's wait: inside the callers' (laki browser's and laki_browser's 110 s, claude's Bash tool's 120 s), so a late
// Allow never runs a step its agent was told failed
const GATE_WAIT = Number(process.env.LAKI_GATE_WAIT_MS) || 60_000
const VERB: Record<string, string> = { click: 'Click', check: 'Tick', select: 'Pick an option in', press: 'Press Enter on' }

const CERTS_MAX = 3 // cards for one step, a certificate each: a page that goes on from host to host asks no more
export async function gatedBrowse(p: BrowseIn) {
  const gate = modeOf()
  const { allow: _, trust: __, ...asked } = p // a caller's allow or trust: never theirs to give
  try {
    return await browse({ ...asked, gate })
  } catch (e) {
    const m = (e as Error).message
    if (m.startsWith(CERT)) return certGate(asked, gate, JSON.parse(m.slice(CERT.length)) as CertAsk)
    if (!m.startsWith(RISKY)) throw e
    const r = JSON.parse(m.slice(RISKY.length)) as Risk & { site: string }
    const ws = findWs(p.ws)
    const base = { at: Date.now(), ws: ws.id, site: r.site, kind: r.kind, what: r.what, why: r.why, op: p.op }
    if ((state.settings?.browserAllow ?? []).includes(`${r.site} ${r.kind}`)) return note({ ...base, decision: 'allowed' }), browse({ ...asked, gate, allow: true })
    let late = false
    const a = await alertShow({ title: 'An agent wants to do something risky', text: `${VERB[p.op] ?? p.op} ${r.what} on ${r.site}: ${r.why}. (${ws.name ?? ws.id}'s agent browser)`, choices: ['Deny', 'Allow once', 'Always on this site'], gone: new Promise(r => setTimeout(() => r((late = true)), GATE_WAIT)) }, 'alert', 'the agent browser', `browser:${ws.id}`)
    const pick = 'choice' in a ? a.choice : undefined
    if (pick === 'Allow once' || pick === 'Always on this site') {
      if (pick === 'Always on this site') {
        state.settings = { ...state.settings, browserAllow: [...new Set([...(state.settings?.browserAllow ?? []), `${r.site} ${r.kind}`])].slice(-200) }
        save()
        changed()
      }
      note({ ...base, decision: pick === 'Allow once' ? 'once' : 'always' })
      return browse({ ...asked, gate, allow: true })
    }
    note({ ...base, decision: 'denied' })
    if (!pick) throw new Error(`${late ? `no answer from the user in ${GATE_WAIT / 1000} s` : 'the user closed the card'}: ${VERB[p.op] ?? p.op} ${r.what} on ${r.site} (${r.why}) wasn't done. Don't try it again: ask the user to do it, or to allow it when you try once more`)
    throw new Error(`the user didn't allow it: ${VERB[p.op] ?? p.op} ${r.what} on ${r.site} (${r.why}). Don't try it again or another way round: ask the user to do it, or what to do instead`)
  }
}

// a page whose certificate Chromium refuses (shared/cert.ts: a dev server's own): the agent browser never trusts one by
// itself, you do on a card; that host, port and certificate, until Laki quits (main's trusted)
async function certGate(p: BrowseIn, gate: GateMode, c: CertAsk, nth = 1): Promise<unknown> {
  if (nth > CERTS_MAX) throw new Error(`not opened: after ${CERTS_MAX} certificates the user trusted it went on to ${c.host}'s. Open that address itself, or ask them`)
  const ws = findWs(p.ws)
  const TRUST = 'Trust until Laki quits'
  const a = await alertShow({ title: `Trust ${c.host}'s certificate?`, text: `An agent wants to open it (${ws.name ?? ws.id}'s agent browser). ${c.why} Issued to ${c.subject.slice(0, 60) || 'no name'} by ${c.issuer.slice(0, 60) || 'no one named'}. SHA-256 ${c.fp}`, choices: ['Deny', TRUST], gone: new Promise(r => setTimeout(r, GATE_WAIT).unref()) }, 'alert', 'the agent browser', `browser:${ws.id}`, [TRUST]) // on the Mac only: never remote access at Answer only
  if ('choice' in a && a.choice === TRUST) return browse({ ...p, gate, trust: c.key }).catch((e: Error) => (e.message.startsWith(CERT) ? certGate(p, gate, JSON.parse(e.message.slice(CERT.length)) as CertAsk, nth + 1) : Promise.reject(e))) // it went on to another one's
  throw new Error(`${c.host}'s certificate needs the user's OK, and they didn't give it: ${c.why} Open it over http, or ask them`)
}
