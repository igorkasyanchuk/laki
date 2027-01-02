// The daemon connection: one authenticated WebSocket, requests by id, events to listeners.
// In Electron the preload bridge hands out the address and token; in a plain browser they come in the URL hash:
// http://127.0.0.1:5199/#port=…&token=… (dev), or the link's key alone in the hash (#t=…, S11) on the daemon's own page (remote
// access: Cloudflare's email sign-in sends the browser back with the path and query, without the hash).
import { ITEMS, viewPatch } from '../../shared/viewPatch'
import type { Method, Out, ParamsOf } from '../../shared/api'
import { outCall, outDesk, outFlush, outLoad, type OutMethod, reconnecting } from './outbox'
import type { InboxItem, TrayInfo } from '../../shared/tray'
import type { SpeechLine } from '../../shared/speech'
import type { CertAsk } from '../../shared/cert'
import type { FlowStep } from '../../shared/browserRecord'
import { quietLets } from '../../shared/tray'
import type { UpdateState } from '../../shared/update'
import { oldName, sendAs } from '../../shared/caps'
import { confirmOf } from '../../shared/confirm'
import type { Preset, Settings } from '../../shared/types'
import { baseKey, type Channel, channel, fromB64, keyGet, keyPut } from './e2e'
import { confirmCode } from '../../shared/pins'
import { nextTry, onResume, PROBE_MS } from './reconnect'
import { keepClick } from './noteClicks'

// a notification's button: a waiting agent's choice (n, and its words: refused if the menu changed), or a pick
export type NotifyAction = { text: string; scope?: string /* a standing permission's choice in full (shared/ask.ts askScope): the on-screen card draws its rule */; reply?: boolean /* U15: a free-text question's Reply field (macOS), not a button */; stop?: boolean; n?: number; label?: string; pick?: 'first' | 'last'; tool?: { req: string; allow: 'once' | 'always' | 'project' | 'deny' }; alert?: { id: string; choice: string } } // tool: an extension's tool call's answer (widgetToolAnswer)
export type AgentFrame = { ws: string; op?: string; failed?: boolean; url?: string; at?: number; jpeg?: string; held?: false; rec?: number; flow?: FlowStep[] } // held: false, its window closed while yours (flow: a recording's, A7); rec: Record's steps so far
type Bridge = {
  title?: (text: string, hide?: string[], doc?: { path?: string; dirty?: boolean }) => void // this window's title (main: win-title, shared/title.ts); doc: winTitle.ts'
  kcWrapOk?: () => Promise<boolean> // keychain.ts: main wraps the Keychain's values (safeStorage, a Developer ID build)
  kcWrap?: (op: 'wrap' | 'unwrap', value: string) => Promise<string | null>
  menuPopup?(model: unknown, x: number, y: number): Promise<string | undefined> // Menus: macOS (main's menu-popup): the picked item's id
  conn(): Promise<{ port: number; token: string; refused?: string }> // refused: another Laki's daemon won't take this window (why)
  restartDaemon?(hung?: boolean): Promise<boolean> // main stops the daemon by its pid and starts one from this bundle (one that refused this app's shutdown; hung: one that doesn't answer)
  onDaemonHung?(cb: (hung: boolean) => void): void // main's pings: the daemon hasn't answered 3 in a row (true), or answered again
  notify(title: string, body: string, tab: string, sound?: string, actions?: NotifyAction[], card?: Card, speak?: string, what?: NoteWhat): void
  onSpeak?(cb: (text: string) => void): void // notify's speak, back from main unless the talk key is down ('': stop)
  asking?(tabs?: string[], seen?: string[]): void // the tabs that wait (cards on screen, U176: notifications); seen: finishes looked at
  cardGone?(key: string): void // a laki alert over: its card goes
  talkNote?(tab: string, kind: 'done' | 'ask', text: string, alert?: string /* B11: a held turn's card */): void // Q14: an agent's finish or ask to the talk pill's conversation (main's: only while one is open)
  talkOpen?(): Promise<boolean> // Q15: a conversation is open now
  sound?(name: string): void
  browse?(r: object): Promise<unknown>
  onFocusTab(cb: (tab: string, panel?: string, file?: string) => void): void // file: one of the changes (U44)
  onEarn?(cb: (id: string) => void): void
  onBrowserTab?(cb: (url: string, front: boolean, from?: number) => void): void // a Browsers page's link to a new tab: front, or in the background; from: that page (its webContents' id)
  onSwipe?(cb: (dir: 'left' | 'right') => void): void // macOS: a trackpad's swipe between pages: left back, right forward
  onBrowserKey?(cb: (key: string) => void): void // a Browsers page's new or close tab (the page gets keys, not the app) or a menu bar item: a shared/keys.ts id, else a ⌘ key
  pickFolder(): Promise<string | null>
  touchId?(): Promise<boolean> // macOS: this Mac can ask for Touch ID (Settings › General's switch shows)
  confirm?(what: string): Promise<string | null> // Touch ID for one of shared/confirm.ts' actions: its ticket, null when it didn't pass
  pathOf?(f: File): string
  openExternal(url: string): void
  openPath?(path: string, root?: string): Promise<{ rel: string } | 'opened' | 'missing'> // a ⌘-clicked file:// link (main's open-path)
  reveal?(path: string): Promise<boolean> // a file shown in Finder (main's reveal): false when it isn't there
  dragOut?(path: string, root: string): void // C10: macOS's file drag of a file inside root, from its row (main's drag-out)
  appDir?(): Promise<string | null> // S91
  uninstalled?(cask: boolean, app?: boolean): void // B3: Laki was uninstalled: main quits the app (to the Trash on a yes)
  share?(url: string): void // U15: macOS's Share menu for a link, at the pointer (main's share-menu)
  bounce?(): void // U15: the Dock icon bounces once (informational), when Laki isn't in front
  quickLook?(path: string): void // U14: macOS's Quick Look of a file (main's quick-look; a regular file only, macOS only)
  onScreenReader?(cb: (on: boolean) => void): void // U147: VoiceOver or another screen reader is on (Term.tsx)
  onFront?(cb: (on: boolean) => void): void // Laki became the front app, or another app did (main's setFront)
  copyText?(text: string): Promise<boolean> // OSC 52: a terminal program's copy to the clipboard (main's copy-text: the app window's, OSC52_MAX at most), the window focused or not
  copyFile?(path: string): Promise<'image' | 'file' | 'missing'> // an artifact to the clipboard: a picture as one, else the file (main's copy-file)
  openFile?(path: string, root: string): Promise<'opened' | 'missing' | 'viewer'> // an HTML artifact inside root as a file:// page in the default browser (main's open-file)
  dictate?(): void
  dictationSettings?(): void
  notifyBlocked?(): Promise<boolean> // macOS shows none of Laki's notifications (main's cards.ts: a notification's 'failed')
  onNotifyBlocked?(cb: (on: boolean) => void): void
  notifySettings?(): void // System Settings › Notifications
  glass?(on: boolean, light?: boolean, float?: boolean, side?: boolean, level?: string): void // side: V5's sidebar material; level: Glass › Strength (V1's Liquid Glass)
  titlebarDblClick?(): void // the title bar's empty room double clicked: main does what macOS's setting says
  winBtn?(act: 'min' | 'max' | 'close'): void // Linux, Laki's own head (no system frame): its three buttons (main's win-btn); only then there
  winMaxed?(): Promise<boolean>
  onWinMaxed?(cb: (on: boolean) => void): void
  systemBar?(on: boolean): void // Linux: Settings' Use the system's title bar, for the next start (main's system-bar)
  fullScreen?(on: boolean): void // ⌘⇧⏎: the window full screen (the tab alone in it), or as it was
  dockMenu?(list: { ws: string; tab: string; name: string }[]): void // the Dock's menu: up to five agents waiting (names only)
  recent?(path: string): void // a project's folder for the Dock's recent items (this Mac's only)
  loginItem?(): Promise<boolean | null> // Settings › General › Start Laki at login (macOS; null: not here)
  setLoginItem?(on: boolean): Promise<boolean | null>
  dockIcon?(png: string): void // Settings' Dock icon, a PNG data URL (main's app.dock.setIcon)
  hotkey?(label: string): Promise<boolean> // the global hotkey, keyLabel's text ('' none): false when another app has it (main's globalShortcut)
  keys?(over: Record<string, string>, guest?: boolean /* U301: settings.guestKeys */): void // Settings › Keys' (settings.keys): the menu bar's items show them, a Browsers page's ⌘T/⌘W follow them
  shotKey?(label: string | false): Promise<boolean> // Screenshot to Laki AI's ('' none; false: off, no menu bar item either)
  quickKey?(label: string): Promise<boolean> // Q1: the quick bar's global keys ('' none)
  answerKey?(which: 'allow' | 'deny', label: string): Promise<boolean> // Allow / Deny the newest ask's global keys ('' none)
  quickMore?(text: string): void // the quick bar's More: the whole new-workspace page with its text
  quickShot?(): Promise<string> // its screenshot button: a part of the screen ('' cancelled)
  inboxKey?(label: string): Promise<boolean> // U192: the menu bar's Inbox's global keys ('' none)
  tellKey?(label: string): Promise<boolean> // Q7: show and tell's global keys ('' none)
  talkKey?(label: string): Promise<boolean> // Q2: the talk key ('' none)
  speechLocales?(): Promise<{ locales?: string[]; none?: true; error?: string }> // the talk key's on-device engine's languages (none: not in this build)
  voiceLiveCan?(): Promise<boolean> // Live transcription: Laki Speech is in this build
  voiceLiveStart?(locale: string, wav: boolean, id: number): Promise<{ none?: true; error?: string }> // it listens for this window; id: which of its recordings, to stop it by; wav: the recording kept for the exact text (none: not in this build)
  voiceLiveStop?(keep: boolean, id: number): Promise<{ text: string; audio?: string; error?: string }> // what it heard, and its recording; keep false: dropped
  onVoiceLive?(cb: (x: SpeechLine | { kind: 'end' }) => void): void // its lines as it listens
  menuState?(s: object): void // U182: the menu bar's Workspace menu
  sidebarState?(shown: boolean): void // View's Hide Sidebar or Show Sidebar (menu.ts)
  selected?(tab: string, ws: string): void // this window's selection: main's show and openLink route to the window showing it
  newWindowOn?(on: boolean): void // Labs' New Window (settings.newWindow): File › New Window shown (menu.ts)
  fnWatch?(on: boolean): void // hold Fn: main watches Fn for this page (voice.ts; Chromium drops Fn's key events on macOS)
  onFn?(cb: (down: boolean | 'cut') => void): void // 'cut': a native menu opened while Fn was down
  onTell?(cb: (t: { png: string; mic?: string; dictation?: boolean; note?: string; edited?: boolean; quiet?: boolean }) => void): void // the quick bar's: show and tell's picture (and the editor's, edited)
  quickAnnotate?(png: string): void // its E: the picture in the editor first, back here
  privacyPane?(which: 'microphone' | 'screen'): void // System Settings › Privacy & Security's pane
  quickHeight?(h: number): void // its window as tall as the page
  update?(op: 'state' | 'check' | 'download' | 'install' | 'skip' | 'pass' | 'unpass'): Promise<UpdateState | null> // main's update.ts
  agentHold?(ws: string, on: boolean): Promise<boolean> // #1: Take over (the agent browser's window yours, its ops refused), Give back
  agentShot?(ws: string): Promise<{ url: string; jpeg: string } | undefined> // U310: the agent browser's page now, full width, masked
  browserLend?(ws: string, id: number | null, browser: string, until?: 'turn' | 'time' | 'none'): Promise<boolean> // Lend to agent: a Browsers page's webview to that workspace's laki browser (null: Take back)
  agentRecord?(ws: string, on: boolean): Promise<{ n?: number; steps?: FlowStep[] } | undefined> // A7: Record in Take over: on, its count; off, its flow
  onAgentFrame?(cb: (f: AgentFrame) => void): () => void // #1: the page after each agent browser op (Live view)
  cookieBrowsers?(): Promise<{ id: string; name: string; profiles: { dir: string; name: string }[] }[]> // #2: the browsers on this Mac, their profiles
  cookieImport?(o: { from: string; profile?: string; sites?: string[]; to?: 'browser' | 'preview' | 'both' }): Promise<{ cookies: number; sites: number; google: number; failed: number } | null> // #2: their sign-ins into Laki's
  updateBack?(): Promise<string> // #G1: Go back to the kept version: '' as the app relaunches, else why not
  updateAuto?(on: boolean, days?: number, proxy?: string): void // Settings' Check for updates (at launch, then every 4 hours), Update delay and Outbound proxy
  onUpdate?(cb: (s: UpdateState) => void): () => void // its state as it changes; the function stops listening
  onAiShot?(cb: (png: string) => void): void // the AI window's: that screenshot (a PNG, base64)
  floatTab?(tab: string, on?: boolean): void // a tab in a window of its own over every app (main's tabWin), or back (on false)
  floatBot?(bot: string, on?: boolean, at?: { x: number; y: number }): void // B40: a bot's chat in a window of its own (main/botWindow.ts), or back
  botsOut?(): Promise<string[]>
  onBotsOut?(cb: (bots: string[]) => void): () => void
  botSeen?(bot: string | null): void
  botBack?(tab?: string): void
  floating?(): Promise<string[]> // the tabs floated out
  floatSim?(device: string, ws?: string, on?: boolean): void // the side panel's simulator in a window of its own over every app (main's simWins), or back (false)
  simFloating?(): Promise<string[]> // the devices in windows of their own
  onSimFloating?(cb: (devices: string[]) => void): void
  onFloating?(cb: (tabs: string[]) => void): void
  floatPanel?(on?: boolean): void // the side panel in a window of its own (main's panelOpen, ?window=panel), or back (on false)
  panelFloating?(): Promise<boolean> // whether it is out, as the app window loads (main opens it again if it was at quit)
  onPanelFloating?(cb: (on: boolean) => void): void
  badge?(n: number, items?: { tab: string; label: string }[], tray?: boolean, recording?: boolean, state?: Partial<TrayInfo>, progress?: number, inbox?: InboxItem[], sum?: { today?: string; quiet?: { until: number; open?: boolean } }): void // the Dock's count; the menu bar's item (its Recording Mode ticked; state: Q8, its picture, title and tooltip); progress: U15's Dock bar (tray.ts dockProgress)
  floats?(items: object[], colors: Record<string, string>, opts?: { style: string; cards: boolean; add: boolean; menu: string; voiceTo: string }): void // the floating bubbles' workspaces (none, no buttons: hidden)
  procs?(): Promise<{ pid: number; name: string; stop?: string }[]>
  procStop?(what: string): void
  browserMem?(ids: number[]): Promise<{ kb: number } | null>
  onPageAsk?(cb: (ask: PageAsk) => void, end: (id: number) => void): void // #3: a Browsers page's or the Preview's sign-in or prompt() (main's pageAsk)
  pageAnswer?(id: number, v: null | string | { user: string; pass: string }): Promise<boolean>
  browserGuard?(id: number): Promise<string | undefined>
  browserMute?(id: number, muted: boolean): Promise<{ muted: boolean; on: boolean } | null>
  onBrowserAudio?(cb: (id: number, on: boolean) => void): void
  handoff?(r: { url?: string; via?: string; host?: string } | null): void // remote access's address for Handoff (none: off or not running)
  onDeepLink?(cb: (url: string) => void): void
  onFolders?(cb: (paths: string[]) => void): () => void // folders dropped on the Dock icon: projects, as a drop on the window
  capture?(webContentsId: number): Promise<string>
  pageShot?(webContentsId: number, whole: boolean, save: boolean): Promise<string> // a Browsers page's screenshot: copied (''), or saved (its path)
  captureRect?(r: { x: number; y: number; width: number; height: number }): Promise<string> // the app window's pixels there, a PNG in base64 (the element picker's)
  drawOn?(png: string): Promise<string | null> // a prompt box's picture in the screenshot editor (base64): the drawn PNG, null: closed without
  shoot?(): Promise<string | null> // a part of the screen picked with macOS's screencapture, a PNG in base64; null: cancelled
  onAlertPic?(cb: (id: string) => void): void // U57: a laki alert's thumbnail clicked: its picture in the window
  onShot?(cb: (png: string, note?: string) => void): void
  onNewPrompt?(cb: (prompt: string, project?: string, add?: boolean) => void): void // the new-workspace window's: a voice prompt while it's open
  fitNew?(height: number): void // the new-workspace window's: its height, as tall as the page
}
export const bridge: Bridge | undefined = (window as unknown as { laki?: Bridge }).laki

// #3: what a Browsers page or the Preview asks of you (main's pageAsk): HTTP auth's sign-in (again: the last one was
// wrong), a prompt() (its message and default text) or Leave or Stay (its beforeunload); guest: its page's webContents id,
// origin: where it is now; cert: a certificate to trust or not
export type PageAsk = { id: number; guest: number; origin: string; kind: 'login' | 'prompt' | 'leave' | 'cert'; cert?: CertAsk /* a certificate it refused (shared/cert.ts) */; go?: () => unknown /* leave's: what Laki tried (pageNav.ts), again */; host?: string; realm?: string; again?: boolean; url?: string; message?: string; value?: string }
export type Msg = { ev: string; [k: string]: any }

// remote access's token, taken out of the address bar (and this page's history entry: Cloudflare's sign-in page, an
// entry before it, keeps the link) once read; the tab keeps it for its reconnects and reloads
let kept = ''
const DEVICE = 'device' // D3: the page of a paired device: its cookie gets it in (sent as its auth: any word does)
const keep = (t: string) => {
  kept = t
  try {
    sessionStorage.setItem('laki.token', t)
  } catch {}
}
// S11: the link's key comes in the hash (#t=…): a browser never sends it, so no proxy or log has it
let linkK = '' // S14: the link's end-to-end secret (#k=), until it's kept in IndexedDB as a key the page can't read back
function pageToken() {
  const h = new URLSearchParams(location.hash.slice(1))
  const t = h.get('t')
  const k = h.get('k')
  if (k) (linkK = k), h.delete('k')
  if (t) {
    keep(t)
    h.delete('t')
    const rest = h.toString()
    history.replaceState(history.state, '', `${location.pathname}${location.search}${rest ? `#${rest}` : ''}`)
  }
  if (!kept)
    try {
      kept = sessionStorage.getItem('laki.token') ?? ''
    } catch {}
  return kept
}

// API 263: the app's token in its first message, never in the URL (a daemon older than the window is restarted by main)
async function wsURL() {
  const { port, token, refused } = bridge ? await bridge.conn() : (h => ({ port: h.get('port'), token: h.get('token') ?? pageToken(), refused: undefined }))(new URLSearchParams(location.hash.slice(1)))
  const at = port ? `ws://127.0.0.1:${port}` : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}` // no port: the page's own daemon
  return { url: `${at}/ws?patch=1&items=${ITEMS.join()}`, token, remote: !port, refused } // S11: remote's in its first message; P2: states as patches (an older daemon sends whole ones)
}

// the daemon's address for a frame (a JS widget's page): its port here, or none: the page's own daemon (remote access)
export async function daemonBase() {
  const port = bridge ? (await bridge.conn()).port : new URLSearchParams(location.hash.slice(1)).get('port')
  return port ? `http://127.0.0.1:${port}` : ''
}

// remote access, when the socket won't open (a browser can't read why): Cloudflare's sign-in ran out (its redirect:
// a reload signs in again, the token stays in the tab), or the link did (remote access stopped or started again)
async function whyNot(token: string): Promise<string | undefined> {
  const page = await fetch(location.pathname, { redirect: 'manual', cache: 'no-store' }).catch(() => null)
  if (!page || page.status >= 500) return 'Laki on your Mac is out of reach: remote access stopped, or the Mac is asleep or offline. Retrying…'
  if (page.type === 'opaqueredirect' || page.status === 401 || page.status === 403) { // the daemon's pages are 200 or 404: Access's
    let last = 0
    try {
      last = Number(sessionStorage.getItem('laki.signin')) || 0
      sessionStorage.setItem('laki.signin', String(Date.now()))
    } catch {}
    if (Date.now() - last > 30000) location.reload() // once in a while: a sign-in that won't stick doesn't loop
    return 'Your Cloudflare sign-in has ended: reload the page to sign in again.'
  }
  const rpc = await fetch('/rpc', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: '{"method":"ping"}' }).catch(() => null)
  if (rpc?.status === 401 || rpc?.status === 403)
    return 'This link has ended: a link opens once (in one tab), or remote access was stopped or started again. Open a new link from Laki on your Mac (Settings › Remote access).'
}

// remote access's first ask (core.remotePin): the link's key, good once, for this tab's own token, or a PIN first.
// null: no answer (asked again next time)
// device: a paired device (D3, a stable address): its cookie (HttpOnly, the daemon's) is its way in, no token here
async function pinNeed(token: string): Promise<{ need: boolean; left?: number; token?: string; device?: boolean } | null> {
  const r = await fetch('/pin', { method: 'POST', body: JSON.stringify({ token }) }).catch(() => null)
  return r?.ok ? r.json().catch(() => null) : null
}

class Api {
  constructor() {
    this.call = this.call.bind(this) as typeof this.call // handed on by itself too: addProject(api.call, …), useAskPop, Forward
  }
  private last: Record<string, unknown> | null = null // P2: the last whole view, a patch's base (a new socket's first state replaces it)
  private ws: WebSocket | null = null
  private seq = 0
  private waiting = new Map<number, { res: (v: any) => void; rej: (e: Error) => void }>()
  private listeners = new Set<(m: Msg) => void>()
  private calls = new Set<(method: string, params: unknown, r: unknown) => void>() // each call that went well, with its result (App's achievements)
  connected = false
  answerOnly = false // D7: a phone at answer only (its view's remote.level): its terminals take no keys
  locked = false // D6: the page waits for its unlock (a passkey device's): its state, once it comes, opens it as a new socket would
  code = '' // a quick tunnel's page: its connection's code (pins.ts confirmCode), the one the Mac's Allow card shows
  private caps: string[] = [] // the daemon's, from its last view
  settingsNow = () => ((this.last?.settings ?? {}) as Partial<Settings>) // U17: the last view's settings (a model menu's Favorites, read as it opens)
  desktop?: string // Desktops (Labs, desktops.tsx): the window's current one, a new project's (projectAdd, -New, -Clone)
  private waits?: { id: string; status?: string; needAt?: number }[] // the last view's tabs: an outbox answer's ask (outbox.ts)
  private touch?: { touchId: true; presets?: Preset[]; agent?: string; telegram?: string; allowHeadless?: string[] } // Touch ID on (the last view's settings.touchId): CONFIRM's calls ask main first

  private fails = 0 // connects in a row that never opened
  private retry: ReturnType<typeof setTimeout> | undefined // the backoff's next connect
  gaveUp = false // R8: the Mac's window stopped trying (nextTry): retry() or its focus starts again
  // the next connect after a miss, or none: the splash says why (refused: another Laki's words, its Restart with them)
  private later(remote: boolean, refused?: string) {
    clearTimeout(this.retry)
    const ms = nextTry(this.fails, remote)
    if (ms !== undefined) return void (this.retry = setTimeout(() => this.connect(), ms))
    this.gaveUp = true
    this.emit({ ev: 'problem', text: refused ?? `Laki's daemon didn't take this window ${this.fails} times in a row, so it stopped trying. Click the window to try again, or quit Laki and open it again.` })
  }
  retryNow() {
    this.gaveUp = false
    this.fails = 0
    clearTimeout(this.retry)
    void this.connect()
  }
  private pinned = false // the remote page: no PIN asked for (or given)

  async connect() {
    try {
      let to = await wsURL()
      if (to.remote && !this.pinned) {
        const p = await pinNeed(to.token)
        if (p?.need) return this.emit({ ev: 'pin', left: p.left }) // the splash asks; pin() connects
        if (p?.token) keep(p.token), (to = await wsURL()) // the link's key, swapped for this tab's: the link is dead now
        else if (p?.device) keep(DEVICE), (to = await wsURL()) // D3: paired (now, or before: a new tab, a restart)
        // S11: no key: Cloudflare's email sign-in sends the browser back without the hash. The link works until it's used
        else if (!to.token) return this.emit({ ev: 'problem', text: "Signed in. Now open the link from Laki on your Mac again: the sign-in doesn't keep its key." })
        this.pinned = !!p
      }
      // another Laki's daemon refused this app (main's pairing): no socket it would only close, the splash says why with
      // its Restart; asked again in a while (restarted there, or by that Restart)
      if (to.refused) return this.emit({ ev: 'problem', text: to.refused }), this.fails++, this.later(false, to.refused)
      const ws = new WebSocket(to.url)
      this.ws = ws
      this.ch = undefined
      ws.binaryType = 'arraybuffer'
      const up = () => ((this.connected = true), (this.fails = 0), this.emit({ ev: 'open' }))
      ws.onopen = () => !to.remote && (ws.send(JSON.stringify({ auth: to.token })), up()) // S14: remote access's opens once it's sealed (its salt first)
      let inQ: Promise<unknown> = Promise.resolve()
      let salted = false
      ws.onmessage = e => {
        if (!to.remote) return handle(JSON.parse(e.data))
        if (typeof e.data === 'string') return void (!salted && ((salted = true), sealUp(e.data))) // its salt, in clear, once: the rest are sealed (a clear one later: ignored)
        const data = e.data as ArrayBuffer
        inQ = inQ.then(() => this.ch?.open(data).then(t => handle(JSON.parse(t)), () => ws.close(4000, 'a frame that does not open')))
      }
      // S14: the daemon's salt; the secret: the link's (just opened, or this tab's), else this device's own; the first
      // frame, sealed, says who it is (S11's auth)
      const sealUp = async (said: string) => {
        const salt = (j => (j?.e2e === 1 && typeof j.salt === 'string' ? fromB64(j.salt) : null))(JSON.parse(said))
        if (!salt) return ws.close()
        if (linkK) {
          const k = await baseKey(fromB64(linkK))
          linkK = ''
          await keyPut('link', k)
          this.linkKey = k
        }
        const base = this.linkKey ?? (await keyGet('device')) ?? (await keyGet('link')) // a stable address's link pairs: its device's key outlives a run's link
        if (!base) return this.emit({ ev: 'problem', text: "This page has no key for Laki on your Mac: open a new link from Laki (Settings › Remote access)." }), ws.close()
        const mine = crypto.getRandomValues(new Uint8Array(16)) // this page's salt too: the key from both
        const both = new Uint8Array(32)
        both.set(salt)
        both.set(mine, 16)
        const ch = await channel(base, both)
        this.code = confirmCode(new Uint8Array(await crypto.subtle.digest('SHA-256', both)))
        const auth = await ch.seal(JSON.stringify({ auth: to.token }))
        const first = new Uint8Array(16 + auth.length)
        first.set(mine)
        first.set(auth, 16)
        if (ws.readyState !== WebSocket.OPEN) return
        ws.send(first) // its salt, then its sealed auth
        this.ch = ch
        up()
      }
      const handle = (m: Msg) => {
        if (m.ev === 'state') {
          // P2: a patch onto the last whole view (a socket's first state is whole); every listener reads a whole one,
          // patched: true says what didn't come kept its objects
          if (m.view) this.last = m.view
          else if (this.last && (m.patch || m.items || m.gone)) m = { ev: 'state', view: (this.last = viewPatch(this.last, m as Parameters<typeof viewPatch>[1])), patched: true }
          else return
        }
        if (m.ev === 'e2e-device' && typeof m.key === 'string') return void baseKey(fromB64(m.key)).then(k => keyPut('device', k)) // D3: its next visits (no link) seal with it
        if (m.ev === 'pins') return void ((pinsLast = m), pinsTo?.(m)) // #P1: this page's files' hashes, sealed: to its service worker (pwa.tsx)
        if (m.ev === 'locked' || m.ev === 'awaitingMacApproval') this.locked = true // D6: a passkey device's page, until its state comes; a quick tunnel's till the Mac allows it
        if (m.ev === undefined && m.id !== undefined) { // a reply; an event may carry an id of its own (a workflow run's)
          const w = this.waiting.get(m.id)
          this.waiting.delete(m.id)
          // unknown method: a daemon older than the app, still running (it outlives updates)
          if (m.error) w?.rej(new Error(/^unknown method /.test(m.error) ? `Laki's daemon is older than the app (no ${m.error.slice(15)}): close this page and restart it from the yellow bar at the top (agents resume)` : m.error))
          else w?.res(m.result)
        } else {
          if (m.ev === 'state') (this.touch = m.view?.settings?.touchId ? { touchId: true, presets: m.view.presets, agent: m.view.settings.agent, telegram: m.view.telegram?.level, allowHeadless: m.view.settings.allowHeadless } : undefined)
          if (m.ev === 'state') (this.caps = m.view?.caps ?? []), (this.answerOnly = m.view?.remote?.level === 'answer'), (this.waits = m.view?.tabs) // the namespaces it takes (caps.ts): call() sends the rest by their old names; D7: this page's access
          const opens = m.ev === 'state' && this.locked
          if (opens) this.locked = false
          this.emit(m)
          if (m.ev === 'state' && !this.locked) void outFlush((k, p) => this.direct(k, p), this.waitingSince) // the outbox, once it has a view (in order: outbox.ts)
          if (opens) this.emit({ ev: 'open' }) // D6: unlocked: as a socket that just opened (what it sent while locked was refused): its terminals attach, its view is told, its lists come
        }
      }
      ws.onclose = e => {
        if (e.code === 4426 || (e.code === 4401 && e.reason === 'bad key')) this.emit({ ev: 'problem', text: e.code === 4426 ? e.reason : 'This page\'s key has ended: open a new link from Laki on your Mac (Settings › Remote access).' }) // S14
        const opened = this.connected
        this.connected = false
        this.locked = false
        this.caps = [] // the next daemon's come with its first view: old names till then
        for (const w of this.waiting.values()) w.rej(new Error('disconnected'))
        this.waiting.clear()
        this.emit({ ev: 'close' })
        // a quick tunnel's page the Mac didn't allow (main.ts quickAsk): not again on its own, or it asks forever; a reload asks again
        if (e.code === 4401 && e.reason === 'not allowed on the Mac') return void this.emit({ ev: 'problem', text: 'Not allowed on your Mac. Reload this page to ask again.' })
        if (!opened) this.fails++
        // the remote page waits longer each time (up to 10 s), not a retry a second, and asks why after a second miss
        // (meanwhile: an answer after a reconnect says nothing)
        this.later(!!to.remote)
        if (to.remote && this.fails >= 2) void whyNot(to.token).then(text => !this.connected && this.emit({ ev: 'problem', text }))
      }
    } catch {
      this.fails++
      this.later(!bridge)
    }
  }

  // the page back (visible again, online again: a phone's tab thawed): a closed or half-made socket reconnects now (the
  // backoff's wait dropped); an open one is pinged, and one that doesn't answer in PROBE_MS is dropped as closed (its
  // close's cleanup: the calls waiting fail, the outbox keeps its messages for the next view) and made again. A socket
  // mid-handshake (E2E's salt, a passkey's lock) is left to finish
  private probing = false
  private resumedAt = 0 // visible and online come together as a phone wakes: one resume for both
  async resume() {
    if (Date.now() - this.resumedAt < 1000) return
    this.resumedAt = Date.now()
    const ws = this.ws
    const how = onResume(ws?.readyState, this.connected)
    if (how === 'none' || this.probing || (how === 'connect' && ws?.readyState === WebSocket.CONNECTING && this.fails === 0)) return
    if (how === 'probe') {
      this.probing = true
      const alive = await Promise.race([this.direct('ping', {}).then(() => true, () => true), new Promise<boolean>(r => setTimeout(() => r(false), PROBE_MS))])
      this.probing = false
      if (alive || this.ws !== ws) return
    }
    clearTimeout(this.retry)
    this.fails = 0
    this.gaveUp = false
    if (ws && ws.readyState !== WebSocket.CLOSED) {
      const closed = ws.onclose
      ws.onclose = null
      ws.onmessage = null
      ws.close()
      closed?.call(ws, new CloseEvent('close', { code: 4000, reason: 'frozen' })) // its cleanup, as a close would
      clearTimeout(this.retry) // its backoff: not now, at once below
    }
    void this.connect()
  }

  // the PIN shown in Laki on the Mac, for remote access's page: its token in place of the link's key, then connect
  async pin(code: string) {
    const r = await fetch('/pin', { method: 'POST', body: JSON.stringify({ token: pageToken(), pin: code }) }).then(r => r.json(), () => null).catch(() => null)
    if (!r?.token && !r?.device) throw new Error(r?.error ?? 'Laki on your Mac is out of reach. Try again.')
    keep(r.token ?? DEVICE) // D3: a paired device's way in is its cookie
    this.pinned = true
    void this.connect()
  }

  // send and answer keep what the socket couldn't take (outbox.ts): the remote page's, and the Mac's window's while its
  // daemon reconnects (2 minutes); anything else there fails at once with why (never queued: rm, merge, ship…)
  // T14: the name checked (shared/api.ts); callAny for one made at run time
  callAny<T = any>(method: string, params: object = {}): Promise<T> {
    return this.call<T>(method as Method, params as ParamsOf<Method>)
  }
  call<K extends Method>(method: K, params?: ParamsOf<K>): Promise<Out<K>>
  call<T, K extends Method = Method>(method: K, params?: ParamsOf<K>): Promise<T>
  call(method: Method, p: unknown = {}): Promise<any> {
    const params = (this.desktop && /^project(Add|New|Clone)$/.test(method) && !(p as { desktop?: string }).desktop ? { ...(p as object), desktop: this.desktop } : p) as Record<string, unknown>
    // Touch ID (shared/confirm.ts): main asks, the ticket it gets goes with the call; no ticket, no call
    const what = bridge?.confirm && this.touch ? confirmOf(oldName(method), params, this.touch) : undefined
    if (what) return bridge!.confirm!(what).then(t => (t ? this.direct(method, { ...params, touchTicket: t }) : Promise.reject(new Error(`Not done: Touch ID didn't confirm it`)))).then(r => (what === 'headlessAllow' && this.touch && Array.isArray(params.allowHeadless) && (this.touch.allowHeadless = params.allowHeadless.map(String)), r)) // confirmed: Settings' save of the same list right after doesn't ask again
    if (method !== 'send' && method !== 'answer') return bridge ? this.direct(method, params).catch(e => Promise.reject(reconnecting(e))) : this.direct(method, params)
    return outCall((k, q) => this.direct(k, q), method, params, this.waitingSince)
  }
  // a call the remote page keeps in its outbox while the Mac is away (the New workspace page's wsNew): { kept } then
  callKept<T>(method: OutMethod, params: Record<string, unknown>): Promise<T | { kept: string }> {
    return outCall((k, q) => this.direct(k, q), method, params, this.waitingSince) as Promise<T | { kept: string }>
  }
  private waitingSince = (tab: string) => (t => (t?.status === 'waiting' ? t.needAt : undefined))(this.waits?.find(x => x.id === tab))
  private direct<T = any>(method: string, params: object = {}): Promise<T> {
    method = sendAs(method, this.caps) // an older daemon (or no view yet): note.list as noteList
    const id = ++this.seq
    return new Promise((res, rej) => {
      if (this.ws?.readyState !== WebSocket.OPEN || !this.connected) return rej(new Error('not connected'))
      this.waiting.set(id, { res: r => (res(r), this.calls.forEach(f => f(method, params, r))), rej })
      this.out(JSON.stringify({ id, method, params }))
    })
  }

  // fire and forget (keystrokes, resizes)
  send(method: string, params: object) {
    if (this.ws?.readyState === WebSocket.OPEN && this.connected) this.out(JSON.stringify({ method: sendAs(method, this.caps), params }))
  }
  // S14: remote access's frames sealed, one after another (their counters in order); the app's as they are
  private ch: Channel | undefined
  private linkKey: CryptoKey | undefined
  private outQ: Promise<unknown> = Promise.resolve()
  private out(text: string) {
    const ws = this.ws
    const ch = this.ch
    if (!ch) return ws?.send(text)
    this.outQ = this.outQ.then(() => ch.seal(text).then(f => ws?.readyState === WebSocket.OPEN && ws.send(f)))
  }

  on(f: (m: Msg) => void) {
    this.listeners.add(f)
    return () => void this.listeners.delete(f)
  }

  onCall(f: (method: string, params: unknown, r: unknown) => void) {
    this.calls.add(f)
    return () => void this.calls.delete(f)
  }

  private emit(m: Msg) {
    for (const f of this.listeners) f(m)
  }
}

export const api = new Api()
// the Mac's window: its outbox keeps a send, an answer or a new workspace while the daemon reconnects (outbox.ts OUT_DESK)
if (bridge) outDesk(), window.addEventListener('focus', () => api.gaveUp && api.retryNow()) // R8: stopped trying (later): clicked into, it tries again
// a phone's page (no bridge) back from the background, or the network back: the socket checked at once (Api.resume)
if (!bridge && typeof document !== 'undefined') {
  void outLoad() // what a page before this one kept for the Mac (outbox.ts' IndexedDB): shown now, sent once unlocked and back
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void api.resume())
  window.addEventListener('online', () => void api.resume())
}

// D6: a paired device's passkey (remote access at a stable address): set up just after pairing, then the unlock of
// each page. ES256 only, user verification required, attestation none: the key comes from getPublicKey() (the daemon
// reads no CBOR: passkey.ts says why). Each part to the daemon as base64url
const b64u = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
export const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
export const passkeys = () => typeof window !== 'undefined' && !!window.PublicKeyCredential && !bridge
// Safari runs WebAuthn only close to the tap: the daemon's challenge is asked for before it (passkeyReady, as the card
// shows), so the tap goes straight to Face ID; one older than 50 s (the daemon's last a minute) is asked again
const early: Partial<Record<'passkeyOptions' | 'passkeyChallenge', { at: number; p: Promise<any> }>> = {}
export const passkeyReady = (m: 'passkeyOptions' | 'passkeyChallenge') => void (early[m] = { at: Date.now(), p: api.call(m) }).p.catch(() => {})
const challenge = <T,>(m: 'passkeyOptions' | 'passkeyChallenge'): Promise<T> => {
  const e = early[m]
  delete early[m]
  return e && Date.now() - e.at < 50_000 ? e.p : api.call<T>(m)
}
export async function passkeySetUp() {
  const o = await challenge<{ challenge: string; rpId: string; user: { id: string; name: string } }>('passkeyOptions')
  const c = (await navigator.credentials.create({
    publicKey: { rp: { id: o.rpId, name: 'Laki' }, user: { id: unb64u(o.user.id), name: o.user.name, displayName: o.user.name }, challenge: unb64u(o.challenge), pubKeyCredParams: [{ type: 'public-key', alg: -7 }], authenticatorSelection: { userVerification: 'required', residentKey: 'discouraged' }, attestation: 'none', timeout: 60000 },
  })) as PublicKeyCredential | null
  if (!c) throw new Error('cancelled')
  const r = c.response as AuthenticatorAttestationResponse
  const key = r.getPublicKey()
  if (!key) throw new Error("this browser doesn't give the passkey's key: unlock with the PIN")
  return api.call('passkeyRegister', { id: b64u(c.rawId), clientDataJSON: b64u(r.clientDataJSON), authenticatorData: b64u(r.getAuthenticatorData()), publicKey: b64u(key), alg: r.getPublicKeyAlgorithm() })
}
export async function passkeyUnlock() {
  const ch = await challenge<{ challenge: string; rpId: string; id: string }>('passkeyChallenge')
  const c = (await navigator.credentials.get({ publicKey: { challenge: unb64u(ch.challenge), rpId: ch.rpId, allowCredentials: [{ type: 'public-key', id: unb64u(ch.id) }], userVerification: 'required', timeout: 60000 } })) as PublicKeyCredential | null
  if (!c) throw new Error('cancelled')
  const r = c.response as AuthenticatorAssertionResponse
  return api.call('passkeyUnlock', { id: b64u(c.rawId), clientDataJSON: b64u(r.clientDataJSON), authenticatorData: b64u(r.authenticatorData), signature: b64u(r.signature) })
}

// tell the daemon what this window shows (App's panes, a floated tab's window): it clears their ● and sets none while
// you look. focused and shown (the window isn't hidden: closing it only hides it, so widgets fetch only while it's
// open) are added here, again as they change and as the socket opens. The cleanup, for an effect
export function reportView(what: () => { tab: string | null; tabs: string[]; browse?: boolean; ws?: string | null }) {
  const report = () => api.send('view', { ...what(), focused: document.hasFocus(), shown: document.visibilityState === 'visible' })
  report()
  window.addEventListener('focus', report)
  window.addEventListener('blur', report)
  document.addEventListener('visibilitychange', report)
  const off = api.on(m => m.ev === 'open' && report())
  return () => {
    window.removeEventListener('focus', report)
    window.removeEventListener('blur', report)
    document.removeEventListener('visibilitychange', report)
    off()
  }
}

// a laki:// link (the AI's to a workspace or tab) goes to the app's own router (App's onLakiLink); a window without one
// (the AI window) hands it to main, which shows the app window and routes it there
let lakiLink: ((url: string) => void) | undefined
export const onLakiLink = (f: (url: string) => void) => void (lakiLink = f)
// #P1: the daemon's list of this page's files (its sealed socket's pins event), to pwa.tsx's pinsGot; one come first is kept
let pinsLast: Msg | undefined
let pinsTo: ((m: Msg) => void) | undefined
export const onPins = (f: (m: Msg) => void) => void ((pinsTo = f), pinsLast && f(pinsLast))
// a file:/// link's path (a .url file's: a page an agent made on this Mac); '' for anything else
// what the page on screen tells Laki AI's floating chat as you ask (App's whereNow): the open workflow, its file
export const pageNow: { workflow?: () => string } = {}
export const fileOf = (url: string) => {
  try {
    const u = new URL(url)
    return u.protocol === 'file:' && !u.host ? decodeURIComponent(u.pathname) : ''
  } catch {
    return ''
  }
}
export const openExternal = (url: string) => {
  if (url.startsWith('laki:') && lakiLink) return lakiLink(url)
  return bridge ? bridge.openExternal(url) : window.open(url, '_blank', 'noopener')
}
// a storage folder's link (a .url file's, Artifacts' and the info panel's): a file:/// one through main's open-path (a
// document in its app, a web page in the browser; anything that could run only shown in Finder), as no other link does
// (a widget's, a web page's); a browser elsewhere can't reach this Mac's files. Rejects when it can't open it
export const openKeptLink = async (url: string) => {
  const path = fileOf(url)
  if (!url.startsWith('file:')) return void openExternal(url)
  if (!path) throw new Error(`Not a file on this Mac: ${url}`) // a host's, or a broken %
  if (!bridge?.openPath) throw new Error('A file on the Mac: open it in Laki there')
  if ((await bridge.openPath(path)) === 'missing') throw new Error(`Not on this Mac any more: ${path}`)
}

// card: something you marked important (a workspace, a timer, a reminder) or a laki alert, as a card on screen instead
// (main's addCard; the app only): ask, a waiting agent's (its diff with it); alert, laki alert's id; tone, the edge's
// color (ok: a finish, bad: a limit)
// U176: an agent's notification: its kind (one of a tab replaces its last; an answered ask and a seen finish go), and its
// workspace, which Notification Center groups it by
export type NoteWhat = { kind: 'ask' | 'done' | 'other'; ws?: string; name?: string }
type Card = { image?: string; progress?: { at: number; label?: string }; note?: boolean /* U57: an alert's picture (its name), how far it is, words with its pick */; diff?: string; ask?: boolean; alert?: string; tone?: 'ok' | 'bad' | 'info'; origin?: string; explain?: boolean; secret?: string /* X1: ask.ts secretText */ } // explain: a command ask's ? (Laki AI on)
// U8: Quiet (the view's dnd, App sets it): nothing is sent, no sound, but an important workspace's ask and a laki alert
// (their cards: tray.ts quietLets)
let quiet = false
export const setQuiet = (on: boolean) => void (quiet = on)
export { allowTap, setHaptics } from './haptic' // App's, through this import (its lines are counted)
export function notify(title: string, body: string, tab: string, onClick: () => void, sound?: string, actions?: NotifyAction[], card?: Card, speak?: string, what?: NoteWhat) {
  if (quiet && !quietLets(card)) return
  if (bridge) return bridge.notify(title, body, tab || keepClick(onClick), sound, actions, card, quiet ? undefined : speak, what)
  if (!('Notification' in window)) return
  if (Notification.permission === 'default') Notification.requestPermission()
  if (Notification.permission === 'granted') new Notification(title, { body, silent: sound === 'none' }).onclick = onClick
}
