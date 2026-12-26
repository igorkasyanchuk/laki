// the agent browser (laki browser, MCP's laki_browser) and the sidebar's timers: both asked of the newest app window
// (view.browse), which answers with browseDone. core.ts re-exports what other modules import

import { randomUUID } from 'node:crypto'
import type { GateMode } from '../shared/browserRisk.ts'
import { isRef } from '../shared/browserSnap.ts'
import { keyEvent, VIEWPORTS, viewportOf } from '../shared/types.ts'
import { broadcast, changed, clients, findWs, q, state, wsLog } from './core.ts'
import { opLine } from '../shared/browserRisk.ts'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { createIn } from './storageIO.ts'
import { flowSteps, REC_OPS, slotOf, slotsIn } from '../shared/browserRecord.ts'
import { secretsIn } from '../shared/secrets.ts'
import { send } from './queue.ts'
import { storageOf } from './storage.ts'
import { imageSave } from './pasted.ts'
import { uploadFiles } from './files.ts'
import { mockOk, THEMES, WAIT_CAP } from '../shared/browserOps.ts'

// the agent browser (laki browser, MCP's laki_browser): a hidden window of the app's per workspace (main's), asked
// through the newest connected app window; a page on this Mac only (main checks too). screenshot: a PNG in images/
export const BROWSE_OPS = ['open', 'screenshot', 'click', 'fill', 'text', 'hover', 'press', 'scroll', 'select', 'check', 'drag', 'back', 'forward', 'reload', 'tabs', 'viewport', 'console', 'network', 'upload', 'snapshot', 'wait', 'mock', 'measure', 'emulate'] // console, network: #4's page log (main's agentBrowser.ts); upload: files on an <input type=file>; snapshot (A6): the page's interactive elements, each with a ref (e13) the element ops take
const browsing = new Map<string, { done: (r: { ok: boolean; result?: unknown; error?: string }) => void }>()
// Laki AI looked at a tab, or used the agent browser (no tab: a window of its own): the app's glow over that tab's pane,
// else its window, with Settings › General › Experimental › Laki AI's glow on (the renderer's)
export const peek = (ws: string, tab?: string) => broadcast({ ev: 'peek', ws, tab })
export type BrowseIn = { full?: boolean /* F54: screenshot: the whole page */; gate?: GateMode; allow?: boolean; trust?: string /* browserGate.ts': a certificate you trusted on its card */; ws: string; op: string; url?: string; selector?: string; ref?: string /* A6: snapshot's e13, instead of selector */; text?: string; expect?: string; by?: string; to?: string; key?: string; px?: number; edge?: string; off?: boolean; act?: string; n?: number; failed?: boolean; keep?: boolean; files?: string[]; leave?: boolean /* a page that asks to stay (beforeunload): left anyway */ }
export async function browse(p: BrowseIn) {
  const ws = findWs(p.ws)
  if (p.by === 'ai') peek(ws.id)
  if (!BROWSE_OPS.includes(p.op)) throw new Error(`browser: ${p.op}? one of ${BROWSE_OPS.join(', ')}`)
  // A6: an element by its ref (snapshot's e13: --ref, or as the selector) or by a CSS selector, not both
  if (p.ref !== undefined && !isRef(p.ref)) throw new Error(`browser --ref: a ref from snapshot (e13), not ${String(p.ref).slice(0, 40)}`)
  if (p.ref !== undefined && p.selector?.trim()) throw new Error(`browser ${p.op}: a CSS selector or --ref, not both`)
  const ref = p.ref?.trim() ?? (isRef(p.selector) ? p.selector.trim() : undefined)
  const selector = ref ? undefined : p.selector
  if (ref && !['click', 'fill', 'hover', 'select', 'check', 'drag', 'scroll', 'wait', 'screenshot'].includes(p.op)) throw new Error(`browser ${p.op}: --ref is for click, fill, hover, select, check, drag, scroll and screenshot`)
  if (['click', 'fill', 'hover', 'select', 'check', 'drag'].includes(p.op) && !ref && !selector?.trim()) throw new Error(`browser ${p.op}: which element? a CSS selector, or --ref e13 from snapshot`)
  if (p.op === 'drag' && !p.to?.trim()) throw new Error('browser drag: onto which element? a second CSS selector, or a ref (e14)')
  if (p.op === 'press' && !p.key?.trim()) throw new Error('browser press: which key? Enter, Escape, Meta+K…')
  if (p.op === 'press') keyEvent(p.key!) // a key it doesn't know: said here, before the app
  if (p.op === 'select' && !p.text?.trim()) throw new Error('browser select: which option? its text')
  if (p.op === 'scroll' && p.px !== undefined && !(typeof p.px === 'number' && Number.isFinite(p.px))) throw new Error('browser scroll --by: a number of pixels (negative goes up)')
  if (p.op === 'scroll' && p.edge !== undefined && !['top', 'bottom'].includes(p.edge)) throw new Error('browser scroll --to: top or bottom')
  if (p.full !== undefined && (typeof p.full !== 'boolean' || (p.full && p.op !== 'screenshot'))) throw new Error('browser --full: for screenshot, the whole page')
  if (p.full && (ref || selector?.trim())) throw new Error('browser screenshot: --full or one element, not both')
  if (p.op === 'emulate' && !THEMES.includes(p.text ?? '')) throw new Error(`browser emulate --theme: ${THEMES.join(', ')}`)
  const size = p.op === 'viewport' ? viewportOf(p.text ?? '') : undefined // #2: its tabs laid out at that size
  if (p.op === 'viewport' && !size) throw new Error(`browser viewport: ${Object.keys(VIEWPORTS).join(', ')}, or a width×height (390x844)`)
  const act = p.op === 'tabs' ? (p.act ?? 'list') : p.op === 'mock' && p.act === 'clear' ? 'clear' : undefined // A71: mock --clear
  if (p.op === 'tabs' && act && !['list', 'new', 'select', 'close'].includes(act)) throw new Error(`browser tabs ${act}? list, new <url>, select <n> or close <n>`)
  if ((act === 'select' || act === 'close' || (p.op === 'network' && p.n !== undefined)) && !(Number.isInteger(p.n) && p.n! >= 1)) throw new Error(act ? `browser tabs ${act}: which tab? its number (tabs list)` : 'browser network --id: a request’s number (#14 is 14)')
  // a path is on the workspace's $PORT, localhost:3000 gets its http://
  const full = (u?: string) => (!u ? undefined : u.startsWith('/') ? `http://localhost:${ws.port}${u}` : /^https?:\/\//.test(u) ? u : `http://${u}`)
  // A71: mock's address is the workspace's own (shared/browserOps.ts mockOk), never another host or port; wait's n: seconds, WAIT_CAP at most
  if (p.op === 'mock' && p.act !== 'clear') p = { ...p, url: mockOk(p.url ?? '', ws.port) }
  if (p.op === 'mock' && p.act !== 'clear' && p.n !== undefined && !(Number.isInteger(p.n) && p.n >= 100 && p.n <= 599)) throw new Error('browser mock --status: an HTTP status, 100 to 599')
  if (p.op === 'mock' && p.text !== undefined && Buffer.byteLength(p.text) > 256 << 10) throw new Error('browser mock --body: 256 KB at most')
  const ms = p.op === 'wait' ? Math.min(WAIT_CAP, Math.max(1, Number(p.n) || WAIT_CAP / 1000) * 1000) : undefined
  const url = full(p.url?.trim())
  lendDue(ws.id)
  const lend = lends.get(ws.id) // a Browsers tab you lent it: that site's pages too
  if (url && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(url) && !(lend && originOf(url) === lend.origin)) throw new Error(lend ? `the lent tab stays on ${lend.origin}, not ${url}` : `the agent browser opens this Mac's localhost only, not ${url}`)
  // --expect-url: the page the op is meant for; main refuses it, nothing done, when the browser is elsewhere
  const expect = full(p.expect?.trim())
  if (expect && p.op === 'open') throw new Error('browser open: --expect-url is for the ops on a page already open (click, fill, text, screenshot…)')
  const host = [...clients].reverse().find(c => c.view?.browse)
  if (!host) throw new Error("the agent browser needs Laki's window: open the app on this Mac")
  const files = p.op === 'upload' ? uploadFiles(ws, p.files, p.selector) : undefined // its copies made last: a refusal leaves none
  const id = randomUUID()
  const r = await new Promise<{ ok: boolean; result?: any; error?: string }>(done => {
    const t = setTimeout(() => (browsing.delete(id), done({ ok: false, error: "the agent browser didn't answer in 30 s" })), 30000)
    browsing.set(id, { done: r => (clearTimeout(t), browsing.delete(id), done(r)) })
    host.send({ ev: 'browse', req: id, ws: ws.id, lent: !!lend, home: `http://localhost:${ws.port}/`, op: p.op, url, ...(ms && { ms }), trust: p.trust, selector, ref, text: p.text, expect, to: p.to, key: p.key, px: p.px, edge: p.edge, off: p.off === true || undefined, act, n: p.n, failed: p.failed === true || undefined, keep: p.keep === true || undefined, leave: p.leave === true || undefined, full: p.full || undefined, files, ...(size && { size: { w: size[0], h: size[1] } }), gate: p.gate, allow: p.allow })
  })
  // S61: an op on a lent tab: a line in the workspace's log (a fill's text never), and a lend for 30 minutes moves on
  if (lend && lends.get(ws.id) === lend) {
    wsLog(ws, `the lent Browsers tab (${lend.origin}): ${opLine({ ...p, selector, ref, url })}${r.ok ? '' : ` failed: ${String(r.error).slice(0, 120)}`}`)
    if (typeof lend.until === 'number') (lend.until = Date.now() + LEND_MS), changed()
  }
  if (!r.ok) throw new Error(r.error || 'the agent browser failed')
  if (p.op !== 'screenshot') return r.result
  return { url: r.result.url, path: imageSave({ data: r.result.png, ext: 'png', ws: ws.id }), ...(r.result.viewport && { viewport: r.result.viewport }), ...(r.result.size && { size: r.result.size }), ...(r.result.cut && { cut: r.result.cut }) }
}
// #2: laki browser import: another browser's sign-ins into Laki's Browsers or the Preview, done by the app (main's
// cookie-import) once you say yes in its window; the counts back, never a cookie
export const IMPORT_FROM = ['chrome', 'arc', 'brave', 'edge', 'chromium', 'safari', 'firefox']
export async function browserImport(p: { browser: string; profile?: string; sites?: string[]; to?: string; by?: string /* an agent's: its workspace (main.ts) */ }) { // browser: not from, the caller's own (whoCalls)
  if (!IMPORT_FROM.includes(p.browser)) throw new Error(`laki browser import --from: ${IMPORT_FROM.join(', ')}`)
  if (p.to !== undefined && !['browser', 'preview', 'both'].includes(p.to)) throw new Error('laki browser import --to: browser, preview or both')
  if ((p.profile !== undefined && typeof p.profile !== 'string') || (p.sites !== undefined && !(Array.isArray(p.sites) && p.sites.every(s => typeof s === 'string')))) throw new Error('laki browser import: --profile <name>, --sites a.com,b.com')
  const host = [...clients].reverse().find(c => c.view?.browse)
  if (!host) throw new Error("importing sign-ins needs Laki's window: open the app on this Mac")
  const id = randomUUID()
  const r = await new Promise<{ ok: boolean; result?: unknown; error?: string }>(done => {
    const t = setTimeout(() => (browsing.delete(id), done({ ok: false, error: 'no answer in Laki’s window in 5 minutes' })), 300_000) // yours to allow, then macOS's Keychain
    browsing.set(id, { done: r => (clearTimeout(t), browsing.delete(id), done(r)) })
    host.send({ ev: 'cookieImport', req: id, from: p.browser, profile: p.profile, sites: p.sites, to: p.to ?? 'both', by: p.by })
  })
  if (!r.ok) throw new Error(r.error || 'the import failed')
  return r.result as { cookies: number; sites: number; google: number; failed: number }
}

// the app's answer to a browse or a timer event, by its req
export function browseDone(p: { id: string; ok: boolean; result?: unknown; error?: string }) {
  browsing.get(p.id)?.done(p)
}

// the sidebar's timers and stopwatches (Laki AI's laki_timer): they live in the app's window (its localStorage), so the
// newest client that is the app (view.browse, as the agent browser) does it and answers with browseDone
export const TIMER_ACTS = ['timer', 'remind', 'send', 'stopwatch', 'list', 'stop'] as const
export async function timer(p: { act: string; minutes?: number; note?: string; ws?: string; tab?: string; text?: string; id?: string; important?: boolean }) {
  if (!(TIMER_ACTS as readonly string[]).includes(p.act)) throw new Error(`timer: ${p.act}? one of ${TIMER_ACTS.join(', ')}`)
  const ms = Math.round(Number(p.minutes) * 60000)
  if (['timer', 'remind', 'send'].includes(p.act) && !(ms >= 1000 && ms <= 7 * 86400000)) throw new Error('for how long? minutes, more than 0, a week at most')
  const ws = p.act === 'remind' ? findWs(p.ws ?? '').id : undefined
  const tab = p.act === 'send' ? state.tabs.find(t => t.id === p.tab) : undefined
  const text = typeof p.text === 'string' ? p.text.trim() : ''
  if (p.act === 'send' && (!tab || tab.kind !== 'agent' || !text)) throw new Error("send: an agent tab's id (laki_state) and the text")
  if (p.act === 'stop' && !p.id) throw new Error('stop: which one? its id (list them first)')
  const host = [...clients].reverse().find(c => c.view?.browse)
  if (!host) throw new Error("timers live in Laki's window: open the app on this Mac")
  const id = randomUUID()
  const r = await new Promise<{ ok: boolean; result?: unknown; error?: string }>(done => {
    const t = setTimeout(() => (browsing.delete(id), done({ ok: false, error: "Laki's window didn't answer" })), 10000)
    browsing.set(id, { done: r => (clearTimeout(t), browsing.delete(id), done(r)) })
    host.send({ ev: 'timer', req: id, act: p.act, ms, note: typeof p.note === 'string' ? p.note.trim().slice(0, 120) || undefined : undefined, ws, ...(tab && { ws: tab.workspace, tab: tab.id, text }), ...(p.important === true && { important: true }), which: p.id }) // which, not id: an event with an id is taken for a reply
  })
  if (!r.ok) throw new Error(r.error || 'the timer failed')
  return r.result
}

// A7: a flow you recorded in Take over (main's agent-record), saved to <storage>/flows/<name>.json, which laki browser
// batch runs (shared/browserRecord.ts flowSteps); its steps checked again here (recorded ops, known keys) and any text
// the secret check flags masked; the workspace's agent told once, as it's idle, where it is and how to run it
export function browserFlowSave(p: { ws: string; steps: unknown; name?: unknown }) {
  const ws = findWs(p.ws)
  const steps = flowSteps(JSON.stringify({ steps: Array.isArray(p.steps) ? p.steps : [] }), REC_OPS, k => slotOf(k)).map(s => (typeof s.text === 'string' && secretsIn(s.text).length ? { ...s, text: slotOf('secret') } : s))
  if (!steps.length) throw new Error('nothing recorded')
  const dir = storageOf(ws)
  if (!dir) throw new Error("this workspace has no storage folder (a host's or a cloud one's)")
  mkdirSync(join(dir, 'flows'), { recursive: true, mode: 0o700 })
  const base = String(p.name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || `flow-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}`
  // S73: a new file ('wx': a name taken, or a link put there, even one to nothing: the next), flows/ inside the folder
  const file = createIn(dir, n => join(dir, 'flows', `${base}${n > 1 ? `-${n}` : ''}.json`), `${JSON.stringify({ laki: 'browser-flow', at: new Date().toISOString(), steps }, null, 2)}\n`)
  const command = `laki browser batch < ${q(file)}`
  const secrets = slotsIn(steps)
  const tab = state.tabs.findLast(t => t.workspace === ws.id && t.kind === 'agent')
  if (tab) send({ target: tab.id, text: `[Laki] The user recorded what they did in the agent browser as a flow, ${steps.length} steps${secrets ? ` (${secrets} with a secret left out: they fill it)` : ''}; run it again with: ${command}`, whenIdle: true, soon: true })
  return { path: file, command, steps: steps.length, secrets, told: !!tab }
}

// Lend to agent (main's browser-lend, a Browsers page's toolbar): which workspace's agent drives which Browsers tab, on
// which site, while the app runs; said in the workspace's log, in the view (View.lends: the page's row, Take back)
// S61: until: 'turn' (the default: its agent's turn ends), a time (LEND_MS on, each op moves it) or 'none' (till Take back)
export type Lend = { origin: string; browser: string; at: number; until: 'turn' | 'none' | number }
export const LEND_MS = Number(process.env.LAKI_LEND_MS) || 30 * 60e3 // tests' shorter
// ponytail: kept while the daemon runs: after the app's relaunch a stale row's Take back clears it (main, which no longer
// has the tab, refuses that site on its own windows anyway)
export const lends = new Map<string, Lend>() // by the agent's workspace
const originOf = (u: string) => { try { return new URL(u).origin } catch { return '' } }
export function browserLend(p: { ws?: unknown; on?: unknown; url?: unknown; browser?: unknown; tried?: unknown; until?: unknown }) {
  const ws = findWs(String(p.ws ?? ''))
  const was = lends.get(ws.id)
  if (p.on !== true) {
    // S57: tried: main ended it, the agent's step went off its site (to that origin)
    const why = p.tried ? `went back: the agent's step went to ${originOf(String(p.tried)) || 'another site'}` : 'was taken back'
    if (was) lends.delete(ws.id), wsLog(ws, `the lent Browsers tab (${was.origin}) ${why}`), changed()
    return { ok: true }
  }
  const origin = originOf(String(p.url ?? ''))
  if (!/^https?:/.test(origin)) throw new Error('a lent tab: a website')
  const until = p.until === 'none' ? 'none' : p.until === 'time' ? Date.now() + LEND_MS : p.until === 'turn' ? 'turn' : (was?.until ?? 'turn') // a lend again names it; you going elsewhere keeps it
  lends.set(ws.id, { origin, browser: typeof p.browser === 'string' ? p.browser : (was?.browser ?? ''), at: was?.at ?? Date.now(), until })
  if (was?.origin !== origin) wsLog(ws, `lent a signed-in Browsers tab: ${origin} (laki browser drives it until it's taken back)`)
  changed()
  return { ok: true }
}
export const lendsView = () => [...lends].map(([ws, l]) => ({ ws, ...l }))
// S61: a lend that ended on its own: gone from the record, said in the log; main lets go at the next op (lent false)
export function lendEnd(ws: string, why: string) {
  const l = lends.get(ws)
  if (!l) return
  lends.delete(ws)
  wsLog({ id: ws }, `the lent Browsers tab (${l.origin}) went back: ${why}`)
  changed()
}
const lendDue = (ws: string, now = Date.now()) => (l => typeof l?.until === 'number' && l.until <= now && lendEnd(ws, 'its 30 minutes passed'))(lends.get(ws))
export const lendTick = () => [...lends.keys()].forEach(ws => lendDue(ws))
export const lendTurnEnd = (tab: { kind: string; workspace: string }) => tab.kind === 'agent' && lends.get(tab.workspace)?.until === 'turn' && lendEnd(tab.workspace, "its agent's turn ended") // main.ts: core's turnEnds
