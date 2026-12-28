// the agent browser (laki browser, MCP's laki_browser): a hidden window per tab, AGENT_TABS per workspace, in the
// preview's session (this Mac's localhost), gone after 10 idle minutes; browse's ops (open, click, type, read, wait,
// screenshot…) through the Chrome DevTools Protocol, each one's errors, blocked loads and the changes it caused, each
// tab's console and requests (#4: console, network); the
// app window only asks (browse), the daemon's call through it
import { AGENT_BROWSER, agentLocal, BROWSER, lendNav, lendStep, sameSite, uploadsOk } from './guards.ts'
import { CERT, type CertAsk } from '../shared/cert.ts'
import { dataDir } from '../shared/conn.ts'
import { join } from 'node:path'
import { type BrowseDid, keyEvent, pageChanges, urlIs } from '../shared/types.ts'
import { FACTS, type GateMode, opLine, RISKY, riskOf } from '../shared/browserRisk.ts'
import { isRef, REF_ATTR, refGone, refSel, SNAP, SNAP_MAX, type Snap, snapText } from '../shared/browserSnap.ts'
import { MEASURE, type Measured, mockOk, MOCKS_MAX, shotClip, SHOWN, tabCommands, waitAll, waitFor } from '../shared/browserOps.ts'
import type { ConsoleLine, NetDetail, NetEntry } from '../shared/pageLog.ts'
import { flowOf, REC, REC_BIND, REC_MAX, type RecEv, secretKind, selCands } from '../shared/browserRecord.ts'
import { BODY_MAX, LOG_MAX, netFailed, redactBody, redactHeaders, redactUrl } from '../shared/pageLog.ts'
import { BrowserWindow, ipcMain, session, webContents } from 'electron'
import { rpc } from '../shared/conn.ts'
import { trusted, win } from './index.ts'

// the agent browser (laki browser, MCP's laki_browser): hidden windows per workspace (its tabs, AGENT_TABS at most) in
// the preview's session, kept to this Mac's localhost as the preview is, gone after 10 idle minutes; ops come from the
// daemon through the renderer
type Browse = { ms?: number /* A71: wait's cap */; gate?: GateMode; allow?: boolean; trust?: string /* a certificate's key you trusted on the card */; ws: string; home: string; op: string; url?: string; selector?: string; ref?: string; text?: string; expect?: string; to?: string; key?: string; px?: number; edge?: string; off?: boolean; act?: string; n?: number; size?: Size; failed?: boolean; keep?: boolean; files?: string[]; leave?: boolean; full?: boolean /* F54: screenshot's */; live?: boolean; lent?: boolean /* S61: the daemon's lend for its workspace (false: ended there) */ } // live: #1's frame after it; expect: --expect-url's; size: viewport's; failed, keep: network's and console's; files: upload's, the copies the daemon made of checked files (files.ts uploadFiles)
type Size = { w: number; h: number }
// errors, blocked: what the page did during an op (its answer's), 20 of each; turn: the op before (one at a time: two
// at once would mix their clicks and their reports); tabs: its windows, at the one ops go to
// size: laki browser viewport's, every tab's (unset: 1280×800)
type AgentWin = { theme?: string /* F54: emulate's: dark or light */; mocks?: Mock[] /* A71: its answers to its own address's requests */; lend?: Electron.WebContents /* a Browsers tab you lent it: ops go there (lentOp) */; held?: boolean /* #1: Take over: the window is yours, ops refused */; signIn?: string /* #3: a host that asked for HTTP auth this op (refused: none is typed here) */; tabs: BrowserWindow[]; at: number; idle?: ReturnType<typeof setTimeout>; errors: string[]; blocked: string[]; turn: Promise<unknown>; size?: Size; rec?: Rec /* A7: Record, while held */ }
const AGENT_TABS = 5 // ponytail: five tabs per workspace; a sixth is refused
export const agentWins = new Map<string, AgentWin>()
export const agentEnd = (a: AgentWin) => (clearTimeout(a.idle), a.tabs.forEach(w => !w.isDestroyed() && w.destroy()))
// #4: a tab's page log (laki browser console | network): its console lines, every level, and its requests through the
// DevTools protocol's Network domain, LOG_MAX of each, each with the page it came on (a navigation starts the next; the one on screen is the last that committed: the
// ops show the page's own unless --keep); headers and bodies redacted as they come (shared/pageLog.ts)
type Net = NetEntry & { rid: string; start: number; reqHeaders: Record<string, string>; resHeaders?: Record<string, string>; reqBody?: string; hasBody?: boolean }
type PageLog = { page: number; cur: number /* the page on screen: the navigation it committed (did-navigate); one blocked or a download never moves it */; n: number; con: ConsoleLine[]; net: Net[]; live: Map<string, Net>; gone: { con: number; net: number } }
const logs = new WeakMap<Electron.WebContents, PageLog>()
const ms = (e: Net, t: number) => Math.max(0, Math.round((t - e.start) * 1000))
// a response: its status, type and headers (a redirect's ends its request: the next is its own line)
const answered = (e: Net, r: Res) => Object.assign(e, { status: r.status, mime: r.mimeType || undefined, resHeaders: redactHeaders(r.headers) })
type Res = { status: number; mimeType?: string; headers?: Record<string, unknown> }
type NetMsg = { requestId: string; timestamp: number; type?: string; request: { url: string; method: string; headers?: Record<string, unknown>; postData?: string; hasPostData?: boolean }; redirectResponse?: Res; response: Res; blockedReason?: string; canceled?: boolean; errorText?: string }
function netEvent(log: PageLog, method: string, p: NetMsg) {
  if (method === 'Network.requestWillBeSent') {
    const was = log.live.get(p.requestId)
    if (was && p.redirectResponse) (answered(was, p.redirectResponse), (was.ms = ms(was, p.timestamp)))
    const q = p.request
    if (/^(data|blob):/.test(q.url)) return
    const type = String(q.headers?.['Content-Type'] ?? q.headers?.['content-type'] ?? '')
    const e: Net = { n: ++log.n, page: log.page, rid: p.requestId, start: p.timestamp, method: q.method, url: redactUrl(q.url), type: p.type, reqHeaders: redactHeaders(q.headers), ...(q.postData ? { reqBody: redactBody(q.postData, type) } : q.hasPostData && { hasBody: true }) }
    log.live.set(p.requestId, e)
    log.net.push(e)
    if (log.net.length > LOG_MAX) (x => (log.gone.net++, log.live.get(x.rid) === x && log.live.delete(x.rid)))(log.net.shift()!)
    return
  }
  const e = log.live.get(p.requestId)
  if (!e) return
  if (method === 'Network.responseReceived') answered(e, p.response)
  else if (method === 'Network.loadingFinished') e.ms = ms(e, p.timestamp)
  else if (method === 'Network.loadingFailed') (e.failed = p.blockedReason ? `blocked (${p.blockedReason})` : p.canceled ? 'canceled' : String(p.errorText || 'failed')), (e.ms = ms(e, p.timestamp))
}
// the tab's debugger, attached as it opens (cdp's too), its Network domain on
async function watch(wc: Electron.WebContents, log: PageLog) {
  try {
    if (!wc.debugger.isAttached()) wc.debugger.attach('1.3')
    wc.debugger.on('message', (_e, method, p) => netEvent(log, method, p))
    await wc.debugger.sendCommand('Network.enable', { maxPostDataSize: BODY_MAX, maxResourceBufferSize: 5e6, maxTotalBufferSize: 20e6 }) // bodies kept for --id: 20 MB a tab at most
  } catch {} // ponytail: a debugger that won't attach (none else does here): its console log only
}
const pageJs = (f: string, ...args: unknown[]) => `(${f})(${args.map(a => JSON.stringify(a)).join(',')})`
// a certificate refused in an agent's window (main's certificate-error): its open says so (load), and you're asked
const refusedCert = new WeakMap<Electron.WebContents, CertAsk>()
export const certRefused = (wc: Electron.WebContents, c: CertAsk) => void refusedCert.set(wc, c)
// a tab: a hidden window (its timers at full speed), its popups and links off localhost refused and told
function agentTab(a: AgentWin) {
  const w = new BrowserWindow({ show: false, width: 1280, height: 800, useContentSize: true, webPreferences: { partition: AGENT_BROWSER, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } })
  const block = (u: string) => a.blocked.length < 20 && a.blocked.push(u.slice(0, 300))
  w.webContents.setWindowOpenHandler(d => (block(d.url), { action: 'deny' }))
  w.webContents.on('will-navigate', (ev, u) => !agentLocal(u) && (ev.preventDefault(), block(u)))
  w.webContents.on('will-redirect', (ev, u) => !agentLocal(u) && (ev.preventDefault(), block(u)))
  w.webContents.on('did-fail-load', (_e, _code, why, u, main) => main && why.startsWith('ERR_CERT_') && a.errors.length < 20 && a.errors.push(`not opened: its certificate needs the user's OK. Open it by its address (${u.slice(0, 300)}) and they're asked`)) // a click's or a script's: open asks (load)
  w.webContents.on('login', (_e, _d, info) => void (!info.isProxy && (a.signIn = info.host))) // not prevented: refused, as no one types here
  const log: PageLog = { page: 1, cur: 1, n: 0, con: [], net: [], live: new Map(), gone: { con: 0, net: 0 } }
  logs.set(w.webContents, log)
  w.webContents.on('did-start-navigation', d => void (d.isMainFrame && !d.isSameDocument && log.page++))
  w.webContents.on('did-navigate', () => void (log.cur = log.page)) // committed: what came since its start is this page's
  w.webContents.on('console-message', ev => {
    if (ev.level === 'error' && a.errors.length < 20) a.errors.push(ev.message.slice(0, 300))
    log.con.push({ page: log.page, level: ev.level, text: ev.message.slice(0, 4000), ...(ev.sourceId && { src: `${ev.sourceId.replace(/^https?:\/\/[^/]+/, '')}:${ev.lineNumber}` }) })
    if (log.con.length > LOG_MAX) (log.con.shift(), log.gone.con++)
  })
  void watch(w.webContents, log)
  if (a.size) w.setContentSize(a.size.w, a.size.h)
  a.tabs.push(w)
  a.at = a.tabs.length - 1
  return w
}
ipcMain.handle('browse', async (e, r: Browse) => {
  if (e.sender !== win?.webContents) throw new Error('not the app window')
  const lend = lent.get(r.ws)
  // S61: the daemon's lend ended (its turn, its time) and said so with this op (lent false): let go here too
  if (lend && r.lent === false) throw (lent.delete(r.ws), letGo(lend.wc), new Error('the lent Browsers tab went back to the user: laki browser opens localhost again'))
  if (lend && !lend.wc.isDestroyed()) return lentOp(lend, r)
  if (agentWins.get(r.ws)?.held) throw new Error('the user has the page (Take over in Laki): try again once they give it back')
  let a = agentWins.get(r.ws)
  if (!a) agentWins.set(r.ws, (a = { tabs: [], at: 0, errors: [], blocked: [], turn: Promise.resolve() }))
  const entry = a
  clearTimeout(entry.idle)
  entry.idle = setTimeout(function end() {
    if (entry.held) return void (entry.idle = setTimeout(end, 10 * 60e3)) // #1: yours (Take over): kept while you have it
    if (agentWins.get(r.ws) === entry) agentWins.delete(r.ws)
    agentEnd(entry)
  }, 10 * 60e3)
  const go = entry.turn.then(() => {
    if (entry.held) throw new Error('the user has the page (Take over in Laki): try again once they give it back') // queued before Take over
    entry.tabs = entry.tabs.filter(w => !w.isDestroyed()) // closed by Stop (Resources) or a crash
    if (!entry.tabs.length) dressed(entry)
    entry.at = Math.min(entry.at, entry.tabs.length - 1)
    return browseOp(entry, r)
  })
  // #1: its frame before the next op (that op's own screenshot never sees the mask); the answer doesn't wait for it
  const framed = (failed = false) => Promise.race([frame(entry, r, failed), new Promise(ok => setTimeout(ok, 3000))]) // a page stuck (an alert): the next op runs anyway
  entry.turn = r.live && !['tabs', 'console', 'network'].includes(r.op) ? go.then(() => framed(), () => framed(true)) : go.catch(() => {})
  return go
})
// #1 Live view: the page after each op, a small JPEG for the app window's card (AgentLive.tsx), passwords and card
// numbers blurred first (a style of its own, gone after); nothing kept here. Take over (agent-hold): the window shown
// for you, ops refused until Give back or you close it
const MASK = 'input[type=password], input[autocomplete^="cc-"], input[name*="card" i], input[name*="cvc" i], input[name*="cvv" i] { filter: blur(8px) !important; }'
async function masked(wc: Electron.WebContents) {
  const key = await wc.insertCSS(MASK)
  await wc.executeJavaScript('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))', true).catch(() => {})
  const img = await wc.capturePage()
  void wc.removeInsertedCSS(key).catch(() => {})
  return img
}
// U310: the page as it is now, at its full width, for the card's picture shown big: the app's window alone, masked too
ipcMain.handle('agent-shot', async (e, ws: unknown) => {
  if (e.sender !== win?.webContents || typeof ws !== 'string') return
  const a = agentWins.get(ws)
  const w = a?.tabs[a.at]
  if (!w || w.isDestroyed()) return
  const img = await masked(w.webContents)
  return img.isEmpty() ? undefined : { url: w.webContents.getURL(), jpeg: img.toJPEG(85).toString('base64') }
})
async function frame(a: AgentWin, r: Browse, failed = false) {
  const w = a.tabs[a.at]
  if (!w || w.isDestroyed() || !win) return
  try {
    const wc = w.webContents
    const img = await masked(wc)
    if (!img.isEmpty()) win.webContents.send('agent-frame', { ws: r.ws, op: opLine(r), failed, url: wc.getURL(), at: Date.now(), jpeg: img.resize({ width: 640 }).toJPEG(70).toString('base64') })
  } catch {} // a page on its way out: no picture of this one
}
const closing = new WeakSet<BrowserWindow>() // a window whose close gives the page back
ipcMain.handle('agent-hold', (e, ws: unknown, on: unknown) => {
  if (e.sender !== win?.webContents || typeof ws !== 'string') return false
  const a = agentWins.get(ws)
  const w = a?.tabs[a.at]
  if (!a || !w || w.isDestroyed()) return false
  a.held = on === true
  if (!a.held) return void recStop(a), w.hide(), true // Give back: a recording stops (the renderer took its flow first)
  if (!closing.has(w)) closing.add(w), w.on('close', ev => void (a.held && (ev.preventDefault(), w.hide(), (a.held = false), void recStop(a).then(flow => win?.webContents.send('agent-frame', { ws, held: false, ...(flow?.length && { flow }) })))))
  // closed: given back, a recording's flow with it
  w.show()
  w.focus()
  return true
})
// A7: Record while you have the page (Take over): REC in it (each new document's too), told through a binding of the
// DevTools protocol's, what it says kept as you go (REC_MAX) and its count to the card; off (or Give back, or its window
// closed) takes REC out and answers the flow (shared/browserRecord.ts flowOf), which the renderer saves
// (browserFlowSave). Never outside Take over. ponytail: the tab on screen as you took it over; another tab's isn't kept
type Rec = { evs: RecEv[]; wc: Electron.WebContents; script?: string }
const recSrc = `(${String(REC)})(${JSON.stringify(REC_BIND)}, ${String(selCands)}, ${String(secretKind)})`
// REC and its binding in a world of their own (each document's, by name): the page's scripts never see the binding, so
// none can add a step of its own to your flow
const REC_WORLD = 'laki-rec'
const recWorld = async (send: (m: string, p?: object) => Promise<unknown>) => ((await send('Page.createIsolatedWorld', { frameId: ((await send('Page.getFrameTree')) as { frameTree: { frame: { id: string } } }).frameTree.frame.id, worldName: REC_WORLD })) as { executionContextId: number }).executionContextId
const heard = new WeakSet<Electron.WebContents>()
ipcMain.handle('agent-record', async (e, ws: unknown, on: unknown) => {
  if (e.sender !== win?.webContents || typeof ws !== 'string') return undefined
  const a = agentWins.get(ws)
  if (on !== true) return a ? { steps: (await recStop(a)) ?? [] } : undefined
  const w = a?.tabs[a.at]
  if (!a?.held || !w || w.isDestroyed()) throw new Error('Record is for Take over: take the page over first')
  if (a.rec) return { n: flowOf(a.rec.evs).length }
  const wc = w.webContents
  const send = await cdp(wc)
  const rec: Rec = { evs: [], wc }
  const u = wc.getURL()
  // where it starts: this Mac's dev server by its path (batch's open /path: the workspace's $PORT, any workspace's), any
  // other site whole (stepOf redacts it)
  if (/^https?:/.test(u)) rec.evs.push({ kind: 'open', url: agentLocal(u) ? (x => x.pathname + x.search + x.hash)(new URL(u)) : u })
  if (!heard.has(wc)) {
    heard.add(wc)
    wc.debugger.on('message', (_e, method, p: { name?: string; payload?: string }) => {
      if (method !== 'Runtime.bindingCalled' || p.name !== REC_BIND) return
      const x = [...agentWins.entries()].find(([, v]) => v.rec?.wc === wc)
      if (!x || x[1].rec!.evs.length >= REC_MAX) return
      try {
        x[1].rec!.evs.push(JSON.parse(String(p.payload)) as RecEv)
      } catch {} // not one of REC's
      win?.webContents.send('agent-frame', { ws: x[0], rec: flowOf(x[1].rec!.evs).length })
    })
  }
  await send('Page.enable')
  await send('Runtime.enable') // the binding in each new document too (without it, the first page's only)
  await send('Runtime.addBinding', { name: REC_BIND, executionContextName: REC_WORLD })
  rec.script = ((await send('Page.addScriptToEvaluateOnNewDocument', { source: recSrc, worldName: REC_WORLD })) as { identifier: string }).identifier
  await send('Runtime.evaluate', { expression: recSrc, contextId: await recWorld(send) })
  a.rec = rec
  return { n: flowOf(rec.evs).length }
})
async function recStop(a: AgentWin) {
  const rec = a.rec
  if (!rec) return undefined
  a.rec = undefined
  if (!rec.wc.isDestroyed()) {
    const d = rec.wc.debugger
    await d.sendCommand('Page.removeScriptToEvaluateOnNewDocument', { identifier: rec.script }).catch(() => {})
    await d.sendCommand('Runtime.removeBinding', { name: REC_BIND }).catch(() => {})
    const send = (m: string, p?: object) => d.sendCommand(m, p)
    await recWorld(send).then(contextId => send('Runtime.evaluate', { expression: 'window.__lakiRecOff?.()', contextId })).catch(() => {})
    for (const m of ['Runtime.disable', 'Page.disable']) await send(m).catch(() => {}) // on only for Record: no console call crosses to main after
  }
  return flowOf(rec.evs)
}
// A71: a tab's mocks through the DevTools protocol's Fetch: a request to a mocked address answered with its status and
// body, any other let through; none left: Fetch off. F54: a tab opened later has them, and the emulated theme, before
// its page loads (dressed; shared/browserOps.ts tabCommands)
type Mock = { url: string; status: number; body: string }
const glob = (p: string) => new RegExp(`^${p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`)
const mocking = new WeakSet<Electron.WebContents>()
async function dress(wc: Electron.WebContents, entry: AgentWin) {
  if (!wc.debugger.isAttached()) wc.debugger.attach('1.3')
  const send = (method: string, params?: object) => wc.debugger.sendCommand(method, params)
  if (entry.mocks?.length && !mocking.has(wc)) {
    mocking.add(wc)
    wc.debugger.on('message', (_e, method, params: { requestId: string; request: { url: string } }) => {
      if (method !== 'Fetch.requestPaused') return
      const m = entry.mocks?.find(x => glob(x.url).test(params.request.url))
      const json = (() => { try { return m && (JSON.parse(m.body), true) } catch { return false } })()
      void (m ? send('Fetch.fulfillRequest', { requestId: params.requestId, responseCode: m.status, responseHeaders: [{ name: 'Content-Type', value: json ? 'application/json' : 'text/plain; charset=utf-8' }], body: Buffer.from(m.body).toString('base64') }) : send('Fetch.continueRequest', { requestId: params.requestId })).catch(() => {})
    })
  }
  const sent = Promise.all(tabCommands(entry).map(([method, params]) => send(method, params)))
  if (wc.getURL()) return void (await sent)
  sent.catch(() => {}) // a tab with no page yet answers once one loads: waited for here, that load would never start
}
function dressed(entry: AgentWin) {
  const w = agentTab(entry)
  if (entry.mocks?.length || entry.theme) void dress(w.webContents, entry).catch(() => {}) // a debugger that won't attach: as watch
  return w
}
// trusted input (hover, press, drag): Chromium's own events through the DevTools protocol, the page told it has the
// focus (a hidden window has none, and keys go to the focused element)
const focused = new WeakSet<Electron.WebContents>()
async function cdp(wc: Electron.WebContents) {
  const d = wc.debugger
  if (!d.isAttached()) d.attach('1.3')
  if (!focused.has(wc)) {
    focused.add(wc)
    await d.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {})
  }
  return (method: string, params?: object) => d.sendCommand(method, params)
}
// a page whose beforeunload asks to stay (unsaved changes): leave (--leave) goes anyway; else the op stops there with
// why, nothing done: Electron keeps the page and its load would never end, so it's stopped (its loadURL settles), and
// the op raced away has its late end caught (R20)
const STAY = 'the page asked to stay (its unsaved changes): nothing done; --leave leaves it anyway'
function guarded<T>(c: Electron.WebContents, leave: boolean | undefined, run: () => Promise<T>): Promise<T> {
  let f!: (e: Electron.Event) => void
  const stayed = new Promise<never>((_, no) => (f = e => (leave ? e.preventDefault() : (c.stop(), no(new Error(STAY))))))
  c.on('will-prevent-unload', f)
  const op = run()
  op.catch(() => {}) // raced away: its end, a stopped load's rejection, goes nowhere (the race has said STAY)
  return Promise.race([op, stayed]).finally(() => c.off('will-prevent-unload', f))
}
async function browseOp(entry: AgentWin, r: Browse) {
  return guarded(entry.tabs[entry.at].webContents, r.leave, () => browseIn(entry, r))
}
async function browseIn(entry: AgentWin, r: Browse) {
  entry.errors.length = entry.blocked.length = 0 // this op's only
  entry.signIn = undefined
  const wc = entry.lend ?? entry.tabs[entry.at].webContents
  // what a click starts gets a moment; a page it loads, until it's loaded (5 s at most)
  const settle = async (c = wc) => {
    await new Promise(ok => setTimeout(ok, 300))
    if (c.isLoading())
      await new Promise<void>(ok => {
        const done = () => (clearTimeout(t), c.off('did-stop-loading', done), ok())
        const t = setTimeout(done, 5000)
        c.once('did-stop-loading', done)
      })
  }
  const load = async (c: Electron.WebContents, u: string) => {
    if (!agentLocal(u) && !(entry.lend && sameSite(u, entry.lend.getURL()))) throw new Error(entry.lend ? `a lent tab stays on its site: ${u}` : `only this Mac's localhost: ${u}`)
    if (r.trust) trusted.add(r.trust)
    refusedCert.delete(c)
    await c.loadURL(u).catch(err => {
      const cert = refusedCert.get(c)
      if (cert) throw new Error(`${CERT}${JSON.stringify(cert)}`)
      throw new Error(/ERR_CONNECTION_REFUSED/.test(String(err)) ? `nothing listens on ${new URL(u).host}: start the dev server (laki run)` : String(err.message ?? err))
    })
  }
  const lines = () => wc.executeJavaScript(`(document.body?.innerText ?? '').slice(0, 200000)`).then((t: string) => t.split('\n').map(l => l.trim()).filter(Boolean), () => [] as string[])
  const caused = () => ({ ...(entry.errors.length > 0 && { errors: [...entry.errors] }), ...(entry.blocked.length > 0 && { blocked: [...entry.blocked] }), ...(entry.signIn && { signIn: `${entry.signIn} asks for a username and password (HTTP auth): the agent browser doesn't sign in, so the page is its 401. Ask the user, or test a page that doesn't need one` }) })
  if (r.op === 'open' || (!wc.getURL() && !['tabs', 'console', 'network', 'mock', 'emulate'].includes(r.op))) await load(wc, r.url ?? r.home) // A71: a mock before the first page
  if (r.op === 'open') await settle() // its scripts' first errors
  const page = { url: wc.getURL(), title: wc.getTitle() }
  if (r.expect && !urlIs(page.url, r.expect)) throw new Error(`the agent browser is on ${page.url}, not ${r.expect}: nothing done`)
  if (r.op === 'open') return { ...page, ...caused() }
  if (r.op === 'console' || r.op === 'network') return pageLog(wc, r, page.url)
  const viewport = () => (entry.lend ? undefined : (([w, h]) => `${w}×${h}`)(entry.tabs[entry.at].getContentSize()))
  if (r.op === 'tabs') {
    // list; new <url> (a blank first tab takes it); select <n>, close <n> (1 is the first)
    const act = r.act ?? 'list'
    const i = (r.n ?? 0) - 1
    if ((act === 'select' || act === 'close') && !entry.tabs[i]) throw new Error(`no tab ${r.n}: ${entry.tabs.length} open`)
    if (act === 'new') {
      if (wc.getURL() && entry.tabs.length >= AGENT_TABS) throw new Error(`${AGENT_TABS} tabs at most: close one first (tabs close <n>)`)
      const c = wc.getURL() ? dressed(entry).webContents : wc
      await load(c, r.url ?? r.home)
      await settle(c)
    } else if (act === 'select') entry.at = i
    else if (act === 'close') {
      entry.tabs.splice(i, 1)[0].destroy()
      entry.at = Math.max(0, Math.min(entry.at > i ? entry.at - 1 : entry.at, entry.tabs.length - 1))
      if (!entry.tabs.length) dressed(entry) // the next op opens the workspace's page in it
    } else if (act !== 'list') throw new Error(`browser tabs ${act}? list, new <url>, select <n> or close <n>`)
    return { tabs: entry.tabs.map((w, n) => ({ n: n + 1, url: w.webContents.getURL(), title: w.webContents.getTitle(), ...(n === entry.at && { current: true }) })), viewport: viewport() /* R160: put back after the canvas's shots */, ...caused() }
  }
  if (r.op === 'viewport' && r.size) {
    // #2: every tab laid out at it (a phone's width: its own breakpoints), and the next ones
    entry.size = r.size
    for (const t of entry.tabs) t.setContentSize(r.size.w, r.size.h)
    await settle()
    return { ...page, viewport: viewport(), ...caused() }
  }
  // F54: the pages in a dark or light system's colors (prefers-color-scheme), every tab, those opened later too
  if (r.op === 'emulate') {
    entry.theme = r.text === 'none' ? undefined : r.text
    for (const t of entry.tabs) await dress(t.webContents, entry)
    if (wc.getURL()) await settle()
    return { ...page, theme: entry.theme ?? 'none', ...caused() }
  }
  // F54: the whole page, or one element of it, past what the window shows (Chromium lays nothing out again)
  if (r.op === 'screenshot' && (r.full || r.ref || r.selector?.trim())) {
    const sel = r.ref ? refSel(r.ref) : r.selector?.trim()
    const at = (await wc.executeJavaScript(pageJs(String((sel: string | null) => {
      const el = sel ? document.querySelector(sel) : null
      const b = el?.getBoundingClientRect()
      const d = document.documentElement
      return { dpr: devicePixelRatio, w: Math.max(d.scrollWidth, d.clientWidth), h: Math.max(d.scrollHeight, d.clientHeight), box: b && { x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height } }
    }), sel ?? null))) as { dpr: number; w: number; h: number; box?: { x: number; y: number; w: number; h: number } }
    if (sel && !at.box) throw new Error(r.ref ? refGone(r.ref) : `no element matches ${sel}`)
    if (at.box && !(at.box.w > 0 && at.box.h > 0)) throw new Error(`${r.ref ?? sel} isn't drawn: it has no size`)
    const { clip, cut } = shotClip(at, at.dpr, at.box)
    const send = await cdp(wc)
    const { data } = (await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip })) as { data: string }
    return { url: page.url, png: data, viewport: viewport(), size: `${clip.width}×${clip.height}`, ...(cut && { cut }) }
  }
  if (r.op === 'screenshot') {
    const img = await wc.capturePage()
    if (img.isEmpty()) throw new Error('nothing painted yet: try again')
    return { url: page.url, png: img.toPNG().toString('base64'), viewport: viewport() }
  }
  if (r.op === 'text') return { ...page, text: await wc.executeJavaScript(`(document.body?.innerText ?? '').slice(0, 20000)`) }
  // A6: the page's interactive elements, each marked with its ref (shared/browserSnap.ts); a ref then is that mark's
  // selector, so every op below (the gate's FACTS too) finds it as by a selector; one the page lost: run snapshot again
  if (r.op === 'snapshot') {
    const s = (await wc.executeJavaScript(pageJs(String(SNAP), REF_ATTR, SNAP_MAX))) as Snap
    return { ...page, snapshot: snapText(s), count: s.els.length, ...(s.total > SNAP_MAX && { omitted: s.total - SNAP_MAX }) }
  }
  // A71: wait for an element, words, an address or a page done loading; WAIT_CAP at most (shared/browserOps.ts)
  if (r.op === 'wait') {
    const sel = r.ref ? refSel(r.ref) : r.selector?.trim()
    const has = (js: string) => wc.executeJavaScript(js).then(Boolean)
    // F49: each one given must hold at once; an element only once it's drawn
    const looks = [
      ...(sel ? [async () => ((await has(pageJs(String(SHOWN), sel))) ? `the element ${r.ref ?? sel}` : '')] : []),
      ...(r.text ? [async () => ((await has(`(document.body?.innerText ?? '').includes(${JSON.stringify(r.text)})`)) ? `the words "${r.text}"` : '')] : []),
      ...(r.url ? [async () => (urlIs(wc.getURL(), r.url!) ? `the page ${wc.getURL()}` : '')] : []),
    ]
    const look = looks.length ? () => waitAll(looks) : async () => (!wc.isLoading() ? 'the page done loading' : '')
    return { ...(await waitFor(look, r.ms)), url: wc.getURL(), ...caused() }
  }
  // A71: answers to the workspace's own address's requests (a test's API), every tab of it; clear: none
  if (r.op === 'mock') {
    if (entry.lend) throw new Error("browser mock: the workspace's own pages only, not a lent tab")
    const status = r.n ?? 200
    const body = r.text ?? ''
    entry.mocks = r.act === 'clear' ? [] : [...(entry.mocks ?? []).filter(m => m.url !== r.url), { url: mockOk(r.url ?? '', Number(new URL(r.home).port)), status, body }].slice(-MOCKS_MAX)
    for (const t of entry.tabs) await dress(t.webContents, entry)
    return { mocks: entry.mocks.map(m => `${m.status} ${m.url}`) }
  }
  // A71: what overflows its box or the viewport, and tap targets under 24 px, each by its ref (snapshot's) or tag#id.class
  if (r.op === 'measure') return { ...page, viewport: viewport(), ...((await wc.executeJavaScript(pageJs(String(MEASURE), REF_ATTR, 30))) as Measured) }
  const refs = [r.ref, isRef(r.to) ? r.to : undefined].filter((x): x is string => !!x)
  for (const ref of refs) if (!(await wc.executeJavaScript(`!!document.querySelector(${JSON.stringify(refSel(ref))})`))) throw new Error(refGone(ref))
  if (refs.length) r = { ...r, ...(r.ref && { selector: refSel(r.ref) }), ...(isRef(r.to) && { to: refSel(r.to) }) }
  // #8: a step that looks consequential waits for your yes (the daemon asks: browserGate.ts); allow: you said yes
  if (r.gate && r.gate !== 'off' && !r.allow && (r.op === 'click' || r.op === 'check' || r.op === 'select' || (r.op === 'press' && (k => k === 'Enter' || k === ' ')((() => { try { return keyEvent(r.key ?? '').key } catch { return '' } })())))) {
    const risk = riskOf(await wc.executeJavaScript(pageJs(String(FACTS), r.op === 'press' ? '' : (r.selector ?? ''))).catch(() => null), r.gate)
    if (risk) throw new Error(`${RISKY}${JSON.stringify({ ...risk, site: new URL(page.url).host })}`)
  }
  const was = await lines()
  let uploaded: string[] | undefined
  if (r.op === 'upload') {
    // files on an <input type=file>, as a picked file is: the DevTools protocol's DOM.setFileInputFiles (Chromium fires
    // input and change, as for a pick); the names it holds after, to say. Only the daemon's copies in <data>/uploads
    const files = uploadsOk(r.files, join(dataDir(), 'uploads'))
    const send = await cdp(wc)
    const fileInput = String((sel: string, n: number) => {
      const el = document.querySelector(sel)
      if (!(el instanceof HTMLInputElement) || el.type !== 'file') return el ? `${sel} isn't an <input type=file> (a drop zone has one inside: its selector)` : `no element matches ${sel}`
      if (el.disabled) return `${sel} is disabled`
      if (n > 1 && !el.multiple) return `${sel} takes one file (no multiple attribute): send one`
      el.scrollIntoView({ block: 'center' })
      return el
    })
    const got = (await send('Runtime.evaluate', { expression: pageJs(fileInput, r.selector ?? '', files.length) })) as { result: { value?: unknown; objectId?: string }; exceptionDetails?: { text?: string } }
    if (typeof got.result.value === 'string') throw new Error(got.result.value)
    if (!got.result.objectId) throw new Error(`browser upload: ${got.exceptionDetails?.text ?? 'the page answered nothing'}`)
    try {
      await send('DOM.setFileInputFiles', { files, objectId: got.result.objectId })
      uploaded = ((await send('Runtime.callFunctionOn', { objectId: got.result.objectId, functionDeclaration: 'function () { return [...this.files].map(f => f.name) }', returnByValue: true })) as { result: { value?: string[] } }).result.value ?? []
    } finally {
      await send('Runtime.releaseObject', { objectId: got.result.objectId }).catch(() => {})
    }
  } else if (r.op === 'back' || r.op === 'forward' || r.op === 'reload') {
    const h = wc.navigationHistory
    if (r.op === 'back' ? !h.canGoBack() : r.op === 'forward' && !h.canGoForward()) throw new Error(`no page ${r.op === 'back' ? 'before' : 'after'} this one`)
    if (entry.lend && r.op !== 'reload') lendStep(h, r.op === 'back' ? -1 : 1, wc.getURL()) // S57: no will-navigate for a history step
    r.op === 'back' ? h.goBack() : r.op === 'forward' ? h.goForward() : wc.reload()
  } else if (r.op === 'hover' || r.op === 'drag') {
    // the element's middle (the target's too), each scrolled into sight; then the mouse, as yours would move
    const at = await wc.executeJavaScript(
      pageJs(
        String((sels: string[]) => {
          const els = sels.map(s => document.querySelector(s) as HTMLElement | null)
          const no = els.findIndex(x => !x)
          if (no >= 0) return `no element matches ${sels[no]}`
          for (const x of els) x!.scrollIntoView({ block: 'nearest', inline: 'nearest' })
          return els.map(x => {
            const b = x!.getBoundingClientRect()
            return { x: b.left + b.width / 2, y: b.top + b.height / 2 }
          })
        }),
        [r.selector ?? '', ...(r.op === 'drag' ? [r.to ?? ''] : [])],
      ),
    )
    if (typeof at === 'string') throw new Error(at)
    const send = await cdp(wc)
    const [a, b] = at as { x: number; y: number }[]
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a.x, y: a.y })
    if (r.op === 'drag') {
      // a draggable element's drag (HTML drag and drop) is caught as it starts and dropped on the target with its data;
      // a list that follows the mouse itself (pointer events) gets the moves and the release
      let data: unknown
      const caught = (_e: unknown, method: string, p: { data?: unknown }) => method === 'Input.dragIntercepted' && (data = p.data)
      wc.debugger.on('message', caught)
      try {
        await send('Input.setInterceptDrags', { enabled: true })
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: a.x, y: a.y, button: 'left', buttons: 1, clickCount: 1 })
        for (let k = 1; k <= 10; k++) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a.x + ((b.x - a.x) * k) / 10, y: a.y + ((b.y - a.y) * k) / 10, button: 'left', buttons: 1 })
        await new Promise(ok => setTimeout(ok, 50))
        if (data) for (const type of ['dragEnter', 'dragOver', 'drop']) await send('Input.dispatchDragEvent', { type, x: b.x, y: b.y, data })
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b.x, y: b.y, button: 'left', buttons: 0, clickCount: 1 })
      } finally {
        wc.debugger.off('message', caught)
        await send('Input.setInterceptDrags', { enabled: false }).catch(() => {})
      }
    }
  } else if (r.op === 'press') {
    const k = keyEvent(r.key ?? '') // throws on a key it doesn't know
    const send = await cdp(wc)
    await send('Input.dispatchKeyEvent', { ...k, type: k.text ? 'keyDown' : 'rawKeyDown' })
    await send('Input.dispatchKeyEvent', { ...k, type: 'keyUp', text: undefined })
  } else {
    // click, fill, select, check, scroll: the first element the selector finds, scrolled into sight; fill and select as
    // a user would (input and change events), check clicks it only when it isn't so already
    const found = await wc.executeJavaScript(
      pageJs(
        String((sel: string, op: string, text: string, off: boolean, px: number | null, edge: string | null) => {
          const el = (sel ? document.querySelector(sel) : op === 'scroll' ? (document.scrollingElement ?? document.documentElement) : null) as HTMLElement | null
          if (!el) return `no element matches ${sel}`
          if (op === 'scroll') {
            el.scrollTo({ top: edge === 'top' ? 0 : edge === 'bottom' ? el.scrollHeight : el.scrollTop + (px ?? el.clientHeight), behavior: 'instant' })
            return { top: Math.round(el.scrollTop), max: Math.max(0, el.scrollHeight - el.clientHeight) }
          }
          el.scrollIntoView({ block: 'center' })
          if (op === 'click') return el.click(), ''
          if (op === 'check') {
            const box: HTMLElement | null = el instanceof HTMLLabelElement ? el.control : el
            const input = box instanceof HTMLInputElement && /^(checkbox|radio)$/.test(box.type) ? box : null
            if (!box || (!input && !/^(checkbox|switch|radio)$/.test(box.getAttribute('role') ?? ''))) return `${sel} isn't a checkbox, a radio button or a switch`
            const on = () => (input ? input.checked : box.getAttribute('aria-checked') === 'true')
            if (on() !== !off) box.click()
            return on() === !off ? '' : `${sel} stayed ${on() ? 'on' : 'off'}`
          }
          const f = el as HTMLInputElement
          let value = text
          if (op === 'select') {
            if (!(el instanceof HTMLSelectElement)) return `${sel} isn't a <select>`
            const opts = [...el.options]
            const o = opts.find(x => x.text.trim() === text || x.value === text) ?? opts.find(x => x.text.trim().toLowerCase().includes(text.toLowerCase()))
            if (!o) return `${sel} has no option ${text}: ${opts.map(x => x.text.trim()).slice(0, 20).join(', ')}`
            value = o.value
          } else if (!('value' in f)) return `${sel} isn't a field`
          f.focus()
          Object.getOwnPropertyDescriptor(Object.getPrototypeOf(f), 'value')?.set?.call(f, value)
          f.dispatchEvent(new Event('input', { bubbles: true }))
          f.dispatchEvent(new Event('change', { bubbles: true }))
          return ''
        }),
        r.selector ?? '',
        r.op,
        r.text ?? '',
        !!r.off,
        typeof r.px === 'number' ? r.px : null,
        r.edge ?? null,
      ),
    )
    if (typeof found === 'string' && found) throw new Error(found)
    if (r.op === 'scroll') {
      await settle()
      return { url: wc.getURL(), title: wc.getTitle(), ...caused(), changed: pageChanges(was, await lines()), scrolled: found } satisfies BrowseDid
    }
  }
  await settle()
  let now = { url: wc.getURL(), title: wc.getTitle() }
  let changed = pageChanges(was, await lines())
  // an op that changed nothing yet, on the same page: a fetch it started may answer a moment later (one more look)
  // ponytail: one second; a slower answer still reads as (no changes)
  if (r.op !== 'fill' && !changed.length && now.url === page.url) {
    await new Promise(ok => setTimeout(ok, 1000))
    now = { url: wc.getURL(), title: wc.getTitle() }
    changed = pageChanges(was, await lines())
  }
  return { ...now, ...(now.url !== page.url && { nav: now }), ...caused(), ...(uploaded && { uploaded }), changed } satisfies BrowseDid
}
// #4: the tab's console lines or its requests, this page's (keep: since the tab opened, LOG_MAX at most, more: how many
// went); network's failed: 4xx, 5xx and failed loads; n: one request whole, its bodies read now and redacted
async function pageLog(wc: Electron.WebContents, r: Browse, url: string) {
  const log = logs.get(wc)
  if (!log) throw new Error("this tab keeps no log: open a page first (laki browser open)")
  const mine = <T extends { page: number }>(x: T[]) => (r.keep ? x : x.filter(e => e.page >= log.cur))
  if (r.op === 'console') return { url, console: mine(log.con), ...(r.keep && log.gone.con > 0 && { more: log.gone.con }) }
  if (r.n === undefined) return { url, network: mine(log.net).filter(e => !r.failed || netFailed(e)).map(({ rid: _r, start: _s, reqHeaders: _q, resHeaders: _h, reqBody: _b, hasBody: _y, ...e }) => e), ...(r.keep && log.gone.net > 0 && { more: log.gone.net }) }
  const e = log.net.find(x => x.n === r.n)
  if (!e) throw new Error(`no request #${r.n}${r.n! <= log.n ? ` any more (${LOG_MAX} are kept)` : ''}: laki browser network lists them`)
  const { rid, start: _s, hasBody, ...d } = e
  const ask = (m: string) => wc.debugger.sendCommand(m, { requestId: rid }) as Promise<{ postData?: string; body?: string; base64Encoded?: boolean }>
  const text = (m?: string) => !m || /^text\/|json|xml|javascript|ecmascript|x-www-form-urlencoded|svg|csv/i.test(m)
  const reqType = d.reqHeaders['Content-Type'] ?? d.reqHeaders['content-type']
  const reqBody = d.reqBody ?? (hasBody ? await ask('Network.getRequestPostData').then(x => redactBody(x.postData, reqType), () => '(its body is gone)') : undefined)
  const resBody =
    e.status === undefined || e.failed ? undefined
    : await ask('Network.getResponseBody').then(
        x => (b => (text(e.mime) && !b.includes(0) ? redactBody(b.toString('utf8'), e.mime) ?? '' : `(${e.mime ?? 'no type'}: ${b.length} bytes)`))(Buffer.from(x.body ?? '', x.base64Encoded ? 'base64' : 'utf8')), // a NUL: bytes, whatever its type says
        () => '(its body is gone: the page moved on, or it had none)',
      )
  return { url, request: { ...d, ...(reqBody !== undefined && { reqBody }), ...(resBody !== undefined && { resBody }) } satisfies NetDetail }
}

// Lend to agent (a Browsers page's toolbar): that page's tab, your sign-ins in it, driven by one workspace's laki browser
// until you take it back or close it: its ops (open on its own site, click, fill, read, snapshot, screenshot…) on it, the
// risky-step check as ever; its tabs, size, logs and uploads stay yours. The daemon keeps the record (browserLend: the
// site its URLs may go to, the workspace's log); a tab lent again goes to the new one
// S57: the site it was lent on (the user's own navigations move it), its agent's op running (busy) and when one last ended
type Lent = { wc: Electron.WebContents; origin: string; busy: number; opEnd: number }
const lent = new Map<string, Lent>() // by the agent's workspace
// taken back: its DevTools protocol session (a snapshot's) let go, so its own DevTools open again
const letGo = (wc: Electron.WebContents) => { try { if (!wc.isDestroyed() && wc.debugger.isAttached()) wc.debugger.detach() } catch {} }
const lendSay = (ws: string, on: boolean, url = '', browser = '', tried = '', until?: unknown) => void rpc('browserLend', { ws, on, url, browser, ...(tried && { tried }), ...(typeof until === 'string' && { until }) }).catch((e: Error) => console.error(`browserLend: ${e.message}`))
ipcMain.handle('browser-lend', (e, ws: unknown, id: unknown, browser: unknown, until: unknown) => {
  if (e.sender !== win?.webContents || typeof ws !== 'string') return false
  for (const [w, l] of lent) if (w === ws || l.wc.id === id) lent.delete(w), letGo(l.wc), w !== ws && lendSay(w, false)
  if (typeof id !== 'number') return lendSay(ws, false), true // taken back
  const wc = webContents.fromId(id)
  if (!wc || wc.getType() !== 'webview' || wc.hostWebContents !== win.webContents || wc.session !== session.fromPartition(BROWSER) || !/^https?:/.test(wc.getURL())) return false // a Browsers page's own tab, on a website
  const l: Lent = { wc, origin: new URL(wc.getURL()).origin, busy: 0, opEnd: 0 }
  lent.set(ws, l)
  const by = typeof browser === 'string' ? browser : ''
  lendSay(ws, true, wc.getURL(), by, '', until) // S61: until its turn ends, 30 minutes (each op moves it) or you take it back
  wc.on('did-navigate', (_e, u) => {
    if (lent.get(ws) !== l) return
    const how = lendNav(l, u)
    // S57: off its site during or right after the agent's op: the agent's doing, so the lend ends
    if (how === 'end') return void (lent.delete(ws), letGo(wc), lendSay(ws, false, '', '', u))
    if (how === 'move') (l.origin = new URL(u).origin), lendSay(ws, true, u, by) // you went elsewhere: its site goes with you
  })
  wc.once('destroyed', () => lent.get(ws) === l && (lent.delete(ws), lendSay(ws, false)))
  return true
})
const NOT_LENT = ['tabs', 'viewport', 'emulate', 'console', 'network', 'upload']
function lentOp(l: Lent, r: Browse) {
  const wc = l.wc
  if (NOT_LENT.includes(r.op)) throw new Error(`${r.op}: not on a tab the user lent (its tabs, size, logs and files are theirs)`)
  if (r.op === 'open' && !r.url) throw new Error('browser open: which page? a lent tab opens pages of its own site only')
  if (!/^https?:/.test(wc.getURL())) throw new Error('the lent tab has no page open: the user opens one first')
  const entry: AgentWin = { lend: wc, tabs: [], at: 0, errors: [], blocked: [], turn: Promise.resolve() }
  // while its op runs, a link or a redirect off its site is stopped (said as blocked); yours, between ops, go anywhere
  const site = wc.getURL()
  const stay = (ev: Electron.Event, u: string) => void (!sameSite(u, site) && (ev.preventDefault(), entry.blocked.length < 20 && entry.blocked.push(u)))
  wc.on('will-navigate', stay).on('will-redirect', stay)
  l.busy++
  return guarded(wc, r.leave, () => browseIn(entry, r)).finally(() => {
    l.busy--
    l.opEnd = Date.now()
    if (!wc.isDestroyed()) wc.off('will-navigate', stay).off('will-redirect', stay)
  })
}
