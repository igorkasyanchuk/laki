// Electron main's checks, pure (no electron import, so test/main-guards.test.ts runs them on plain node): who sent an
// IPC message (fromApp, from), and the URLs main lets through (open-external, the webviews, the agent browser)
import { isDevUrl } from '../shared/cert.ts'
import { realpathSync, statSync } from 'node:fs'
import { BOT_TO } from '../shared/island.ts'
import { confirmKnown } from '../shared/confirm.ts'
export { titleOf } from '../shared/title.ts' // a window's title, cleaned (the bridge's title)
export { certAsk } from '../shared/cert.ts' // a refused certificate you may trust

// S9: the built pages' origin, a privileged standard scheme main serves out/renderer on (protocol.handle): 'self' in
// their CSP is this origin alone, not every file:// on the disk (an agent's worktree among them)
export const APP_SCHEME = 'app'
export const APP_ORIGIN = `${APP_SCHEME}://laki`
// the app's own pages, its windows' (built: app://laki/, nothing else serves one; dev: the dev server's origin), not a
// site. Node's URL gives a custom scheme's origin as 'null': the built one by its prefix
export const appPage = (url: string | undefined, devOrigin = '') => !!url && URL.canParse(url) && (devOrigin ? new URL(url).origin === devOrigin : url.startsWith(`${APP_ORIGIN}/`))
// S9: a page that gets the daemon's token (conn): index.html's (the app window and its ?window= ones: new, ai, tab, sim,
// quick), not ask.html, floater.html or annotate.html (cards, bubbles, the screenshot editor: no daemon of their own)
export const tokenPage = (url: string | undefined, devOrigin = '') => appPage(url, devOrigin) && /^\/(index\.html)?$/.test(new URL(url!).pathname)
// a file of out/renderer for an app:// request's URL, or undefined: another host, or a path out of it (.., %2e%2e)
export const appFile = (url: string, root: string, sep = '/') => {
  if (!URL.canParse(url)) return
  const u = new URL(url)
  if (u.protocol !== `${APP_SCHEME}:` || u.host !== 'laki') return
  let path: string
  try {
    path = decodeURIComponent(u.pathname)
  } catch {
    return
  }
  const parts = path.split(/[/\\]/).filter(Boolean)
  if (!parts.length || parts.some(p => p === '..' || p === '.' || p.includes('\0'))) return
  return root.replace(/[/\\]+$/, '') + sep + parts.join(sep)
}

// S40, S51: a frame that runs offline (a bot's page, a spec's prototype, an extension, an MCP app, a report and a worktree's page: the daemon's own routes, each
// with a CSP that lets no request out) going somewhere else by itself: location.href is no request to a CSP, so a script in
// one could say what it knows to any server on this Mac the app's frame-src allows (the Preview's). Only an address of its
// own kind on the same daemon (the app's: its theme, another page of it), or none; a data: or blob: page would be one with
// no rules. Every other frame: as it was
const OFFLINE = /^\/(bot-page|plan|widget|mcp-app|artifact|worktree)\//
export function allowFrameNavigate(from: string | undefined, to: string): boolean {
  const f = from && URL.canParse(from) ? new URL(from) : undefined
  const kind = f?.hostname === '127.0.0.1' ? OFFLINE.exec(f.pathname)?.[1] : undefined
  if (!kind || /^about:(blank|srcdoc)$/.test(to)) return true
  const t = URL.canParse(to) ? new URL(to) : undefined
  return !!t && t.origin === f!.origin && OFFLINE.exec(t.pathname)?.[1] === kind
}

// an IPC sender as main sees it: its webContents' type, whether the frame is its main one, the frame's URL
export type Sender = { type: string; main: boolean; url?: string }
export const fromApp = (s: Sender, devOrigin = '') => s.type === 'window' && s.main && appPage(s.url, devOrigin)
export const fromTokenPage = (s: Sender, devOrigin = '') => fromApp(s, devOrigin) && tokenPage(s.url, devOrigin)
// Touch ID's confirm IPC (main's 'confirm', shared/confirm.ts): the app window's own page (isWin: its webContents), never a
// small window, a webview or a frame, and only for one of CONFIRM's actions (main says its words, not the page)
// #G1: Go back's IPC (update-back): the app window's own page (isWin: its webContents), never a small window or a frame
export const backAsk = (s: Sender, isWin: boolean, devOrigin = '') => fromApp(s, devOrigin) && isWin
export const confirmAsk = (s: Sender, isWin: boolean, what: unknown, devOrigin = '') => fromApp(s, devOrigin) && isWin && confirmKnown(what)
// one of the app's other pages by name: its ?window= (new, ai, tab, sim)
// a double click on the title bar's empty room, as macOS's own (System Settings › Desktop & Dock › Double-click a
// window's title bar to): AppleActionOnDoubleClick's Minimize, None, else zoom (Maximize, Fill, unset)
export const dblClickAction = (pref: unknown): 'minimize' | 'none' | 'zoom' => (pref === 'Minimize' ? 'minimize' : pref === 'None' ? 'none' : 'zoom')
// macOS 26's Liquid Glass under a window, in place of the vibrancy material: Darwin 25 (macOS 26) and up, an Electron
// that has it (api) and Reduce transparency off; anything else keeps the vibrancy and the looks' own alpha (Glass ›
// Strength's Clear, Regular, Tinted). The page then marks html.mac26-glass (themes.ts) so Frosted adds no blur of its own
export const nativeGlass = (o: { platform: string; release: string; reduced: boolean; api: boolean }) => o.platform === 'darwin' && (Number.parseInt(o.release, 10) || 0) >= 25 && !o.reduced && o.api
// V1: Laki Glass's style for Glass › Strength (themes.ts glassLevelOf's words; anything else: Regular)
export const glassStyle = (level: unknown): 'clear' | 'regular' | 'tinted' => (level === 'clear' || level === 'tinted' ? level : 'regular')
// V15: a window's glass as it is now (main's applyGlass, again as Reduce transparency, the accent or full screen change):
// off or under Reduce transparency, solid; Laki Glass (native: nativeGlass) in Strength's style, square corners in full
// screen (radius 0: the page's --f-win-r drops too), but not for the sidebar material alone (side); else the vibrancy, a
// panel's own material (panel: the side panel's sidebar, the quick bar's popover), the sidebar's or under-window
export type GlassPlan = { solid: true } | { solid: false; glass?: 'clear' | 'regular' | 'tinted'; radius?: number; vibrancy?: 'sidebar' | 'under-window' | 'popover' }
export const glassPlan = (o: { on: boolean; native: boolean; reduced: boolean; full: boolean; side?: boolean; level?: unknown; panel?: 'sidebar' | 'popover' }): GlassPlan =>
  !o.on || o.reduced
    ? { solid: true }
    : o.native && o.side !== true
      ? { solid: false, glass: glassStyle(o.level), ...(o.full && { radius: 0 }) }
      : { solid: false, vibrancy: o.panel ?? (o.side === true ? 'sidebar' : 'under-window') }
// a haptic IPC's word for laki-haptic (main's haptic): a known one, on a Mac whose build has the helper; else nothing
// (Linux, a dev run, a build without swiftc), quietly
export const HAPTICS = ['alignment', 'levelChange', 'generic'] as const
export type Haptic = (typeof HAPTICS)[number]
export const hapticOf = (kind: unknown, o: { mac: boolean; bin?: string }): Haptic | undefined => (o.mac && !!o.bin && HAPTICS.find(k => k === kind)) || undefined
export const pageIs = (url: string | undefined, page: string) => !!url && URL.canParse(url) && new URL(url).searchParams.get('window') === page

// C10: a file dragged out of the app (main's drag-out): its real path (links followed) inside one of roots (a
// workspace's folder, its storage folder), never a root itself, '/' or home as a root
export const dragOk = (real: string, roots: string[], home: string) =>
  real.startsWith('/') && !real.includes('\0') && roots.some(r => r.startsWith('/') && r !== '/' && r.replace(/\/+$/, '') !== home.replace(/\/+$/, '') && real.startsWith(`${r.replace(/\/+$/, '')}/`))

// the agent browser's upload: each path the daemon handed (files.ts uploadFiles' copies) a regular file whose real path
// is inside root (<data>/uploads), checked again here before Chromium reads it; its real path
export function uploadsOk(files: unknown, root: string): string[] {
  if (!Array.isArray(files) || !files.length) throw new Error('browser upload: which files?')
  const real = (p: string) => {
    try {
      return realpathSync(p)
    } catch {
      return ''
    }
  }
  const top = real(root)
  if (!top || top === '/') throw new Error("browser upload: Laki's uploads folder isn't there")
  return files.map(f => {
    const at = typeof f === 'string' && f.trim() && !f.includes('\0') && f.startsWith('/') ? real(f) : ''
    if (!at || !at.startsWith(`${top}/`)) throw new Error(`browser upload: ${String(f) || '(none)'} isn't one of Laki's upload copies`)
    if (!statSync(at).isFile()) throw new Error(`browser upload: ${f} isn't a file`)
    return at
  })
}

// this Mac's localhost over http, no userinfo (http://localhost@evil.example is evil.example's), any port; F5: a name
// under .localhost too (a workspace's address: Chromium sends every *.localhost to this Mac, never to DNS)
export const local = (u: string) => /^http:\/\/((?:[a-z0-9-]+\.)*localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(u)
// the agent browser's: those over https too (a dev server's own certificate: your yes first, agentBrowser.ts certRefused)
export const agentLocal = (u: string) => local(u.replace(/^https:/, 'http:'))
// a website: http(s) only (not file:, javascript:, a custom scheme)
export const web = (u: unknown): u is string => typeof u === 'string' && /^https?:\/\//.test(u)

// S57: a lent Browsers tab keeps to its site (agentBrowser.ts' lent). A history step (back, forward: Electron sends no
// will-navigate for those) only to an entry of its origin; a navigation off it while an agent's op runs or within
// LEND_GRACE of its end was the agent's: the lend ends (`end`); later it's the user's and the site goes with them (`move`)
export const sameSite = (u: string, here: string) => { try { return new URL(u).origin === new URL(here).origin } catch { return false } }
export function lendStep(h: { getActiveIndex(): number; getEntryAtIndex(i: number): { url: string } | null }, step: number, here: string) {
  const to = h.getEntryAtIndex(h.getActiveIndex() + step)?.url ?? ''
  if (!sameSite(to, here)) throw new Error(`a lent tab stays on its site: ${to || 'no page there'}`)
}
export const LEND_GRACE = 5000
export const lendNav = (l: { origin: string; busy: number; opEnd: number }, url: string, now = Date.now()): 'same' | 'end' | 'move' =>
  sameSite(url, l.origin) ? 'same' : l.busy > 0 || now - l.opEnd < LEND_GRACE ? 'end' : 'move'

export const PREVIEW = 'persist:preview' // the preview pane: starts on localhost
export const BROWSER = 'persist:browser' // the sidebar's Browsers: any site, its sign-ins kept between runs
export const AGENT_BROWSER = 'agent-browser' // S12: the agent browser's hidden windows: in memory, never the Preview's cookies
// a <webview> may attach: a Browsers page on a website or about:blank, else only the Preview on localhost
export const webviewOk = (partition: string | undefined, src: string) => (partition === BROWSER ? web(src) || src === 'about:blank' : partition === PREVIEW && isDevUrl(src)) // U52: a dev server's own https, or on the LAN (Compare sizes' frames)
// Handoff (Settings › Remote access › Offer on my nearby devices): the address a nearby Apple device is offered, the
// remote page's own: only at a lasting one (Tailscale's, My domain's; never a quick tunnel's, which changes and whose
// link is its key), https only, no # (the link's token or PIN) and no query. Else none
export function handoffUrl(r: unknown): string | undefined {
  const x = r && typeof r === 'object' ? (r as { url?: unknown; via?: unknown; host?: unknown }) : {}
  if (typeof x.url !== 'string' || (x.via !== 'tailscale' && !(typeof x.host === 'string' && x.host))) return
  try {
    const u = new URL(x.url)
    return u.protocol === 'https:' && !u.username && !u.password ? `${u.origin}${u.pathname}` : undefined
  } catch {
    return undefined
  }
}

// open-external's: a website to the default browser, a laki: link to the app window, nothing else
// SYSTEM_URLS: a system app's own address, exactly (Settings › Notifications' Open Shortcuts): opened as a web one
const SYSTEM_URLS = new Set(['shortcuts://'])
export const externalOf = (u: unknown) => (web(u) || (typeof u === 'string' && SYSTEM_URLS.has(u)) ? 'web' : typeof u === 'string' && u.startsWith('laki:') ? 'laki' : undefined)

// A menu as macOS draws it (Settings › Layout's Menus: macOS; the renderer's menuModel): what main's menu-popup takes
// from the window, checked: an array of items, strings and booleans only, 4 deep and 300 items at most. A copy of
// what passed, or undefined (then nothing pops up)
export type NativeItem = { id?: string; label?: string; sublabel?: string; enabled?: boolean; checked?: boolean; separator?: true; sub?: NativeItem[] }
export const MENU_DEPTH = 4
export const MENU_ITEMS = 300
export function menuModelOk(m: unknown): NativeItem[] | undefined {
  let n = 0
  const str = (v: unknown, max: number) => (v === undefined ? undefined : typeof v === 'string' && v.length <= max ? v : null)
  const bool = (v: unknown) => (v === undefined ? undefined : typeof v === 'boolean' ? v : null)
  const list = (a: unknown, depth: number): NativeItem[] | undefined => {
    if (!Array.isArray(a) || depth > MENU_DEPTH) return
    const out: NativeItem[] = []
    for (const x of a) {
      if (++n > MENU_ITEMS || !x || typeof x !== 'object' || Array.isArray(x)) return
      const o = x as Record<string, unknown>
      if (Object.keys(o).some(k => !['id', 'label', 'sublabel', 'enabled', 'checked', 'separator', 'sub'].includes(k))) return
      if (o.separator !== undefined) {
        if (o.separator !== true) return
        out.push({ separator: true })
        continue
      }
      const it = { id: str(o.id, 40), label: str(o.label, 200), sublabel: str(o.sublabel, 200), enabled: bool(o.enabled), checked: bool(o.checked) }
      if (Object.values(it).includes(null) || !it.label) return
      const sub = o.sub === undefined ? undefined : list(o.sub, depth + 1)
      if (o.sub !== undefined && !sub) return
      out.push(Object.fromEntries(Object.entries({ ...it, sub }).filter(([, v]) => v !== undefined)) as NativeItem)
    }
    return out
  }
  return list(m, 1)
}

// 10c: the windows that float over other apps, kept out of screen recording, sharing and screenshots
// (setContentProtection): the bubbles' bar (the notch island too: the same window), its card, + menu and voice window,
// the cards on screen (ask.html), the menu bar's Inbox, the quick bar and the talk pill. With Settings' Hide bubbles and
// cards from screen recording (hideFloats: true, a new install's), or while Recording mode is on, whatever it says. Never
// the app's window, the annotate editor or a floated tab: you may want to show those
export const FLOAT_KINDS = ['bar', 'card', 'menu', 'voice', 'ask', 'inbox', 'quick', 'talk'] as const
export const protectedKind = (kind: string, s: { hideFloats?: boolean }, recording: boolean) => (FLOAT_KINDS as readonly string[]).includes(kind) && (s.hideFloats === true || recording)

// B2, B32: Recording mode, Broadcast mode (bc) and Quiet while the screen is shared (Settings › Notifications' While
// sharing the screen, macOS): on as a share starts, off as it ends, only what it turned on (one you turned on yourself
// stays on); one of them turned off by you during a share, or the menu bar's Pause Once: none again till the next share.
// sure: what it turned on was seen on (the badge's word comes a moment after its rpc): only then is one off yours
export type ShareAuto = { sharing: boolean; rec: boolean; bc: boolean; quiet: boolean; paused: boolean; sure: boolean }
export type ShareSet = { recording?: boolean; broadcast?: boolean; quiet?: boolean }
export const SHARE_IDLE: ShareAuto = { sharing: false, rec: false, bc: false, quiet: false, paused: false, sure: false }
export function shareStep(s: ShareAuto, o: { on: boolean; sharing: boolean; recording: boolean; broadcast: boolean; quiet: boolean; pause?: boolean }): { s: ShareAuto; set: ShareSet } {
  const set: ShareSet = {}
  const undo = (x: ShareAuto) => (x.rec && (o.recording || !x.sure) && (set.recording = false), x.bc && (o.broadcast || !x.sure) && (set.broadcast = false), x.quiet && (o.quiet || !x.sure) && (set.quiet = false), { ...x, rec: false, bc: false, quiet: false }) // not seen yet (no badge): its own, off anyway
  if (!o.on || !o.sharing) return { s: { ...undo(s), sharing: false, paused: false, sure: false }, set } // the share over, or the setting off
  if (o.pause) return { s: { ...undo(s), paused: true }, set }
  if (!s.sharing) {
    if (!o.recording) set.recording = true
    if (!o.broadcast) set.broadcast = true
    if (!o.quiet) set.quiet = true
    return { s: { sharing: true, rec: !o.recording, bc: !o.broadcast, quiet: !o.quiet, paused: false, sure: false }, set }
  }
  if (s.paused || (!s.rec && !s.bc && !s.quiet)) return { s, set }
  const has = (!s.rec || o.recording) && (!s.bc || o.broadcast) && (!s.quiet || o.quiet)
  if (!s.sure) return { s: has ? { ...s, sure: true } : s, set }
  return has ? { s, set } : { s: { ...undo(s), paused: true }, set } // you turned one off: the others go too, till the next share
}
// what a share holds on, in words (the menu bar's line, the Inbox's tip): '' for none
export const shareSays = (s: ShareAuto) => (!s.sharing || s.paused ? '' : [s.rec && 'Recording mode', s.bc && 'Broadcast mode', s.quiet && 'Quiet'].filter(Boolean).join(', ').replace(/, ([^,]+)$/, ' and $1'))
// the processes a share or a recording runs (ps -axco comm's lines): Zoom's share, someone on Screen Sharing, a
// screencapture (⌘⇧5). ponytail: a browser's share (Meet) and display mirroring aren't seen; add a check when asked
export const SHARE_PROCS = ['CptHost', 'ScreenSharingAgent', 'screencapture']
export const sharingIn = (ps: string) => ps.split('\n').some(l => SHARE_PROCS.includes(l.trim()))

// a launch's window: shown, unless macOS opened Laki at login (Settings › General › Start Laki at login: the daemon and
// the menu bar item then, the window made but hidden: its notifications go on). A smoke run's or a capture's: shown
export const showAtLaunch = (o: { mac: boolean; atLogin: boolean; check?: boolean }) => !(o.mac && o.atLogin && !o.check)

// the Dock's menu (macOS): up to five agents waiting, from the window's list (names only; Recording mode's private
// workspaces never in it, the window leaves them out), each checked here
export type DockAgent = { ws: string; tab: string; name: string }
const idOk = (x: unknown) => (typeof x === 'string' && /^[\w-]{1,64}$/.test(x) ? x : undefined)
export function dockAgents(v: unknown): DockAgent[] {
  if (!Array.isArray(v)) return []
  return v.slice(0, 5).flatMap((a: { ws?: unknown; tab?: unknown; name?: unknown } | null) => {
    const bot = typeof a?.tab === 'string' && a.tab.startsWith(BOT_TO) && idOk(a.tab.slice(BOT_TO.length)) ? a.tab : undefined // B38: a bot that asks: its chat (index.ts show)
    const ws = bot ? '' : idOk(a?.ws)
    const tab = bot ?? idOk(a?.tab)
    const name = typeof a?.name === 'string' ? a.name.replace(/\s+/g, ' ').trim().slice(0, 60) : ''
    return ws !== undefined && tab && name ? [{ ws, tab, name }] : []
  })
}
// its items by id (main gives each its click): New Task…, the agents waiting, Quiet for an Hour or End Quiet
export type DockItem = { type: 'separator' } | { id: string; label: string }
export const dockMenu = (agents: DockAgent[], quiet: boolean): DockItem[] => [
  { id: 'new', label: 'New Task…' },
  ...(agents.length ? [{ type: 'separator' } as const, ...agents.map(a => ({ id: `tab:${a.tab}`, label: `${a.name} — waiting` }))] : []),
  { type: 'separator' },
  quiet ? { id: 'quiet-off', label: 'End Quiet' } : { id: 'quiet', label: 'Quiet for an Hour' },
]
// a project's folder for the Dock's recent items: an absolute path on this Mac (an SSH host's is never sent)
export const recentOk = (p: unknown): p is string => typeof p === 'string' && p.length > 1 && p.length <= 1024 && p.startsWith('/') && !p.includes('\0')
// a working bubble's turn (the renderer's float item): started, when its turn began (ms, not later than a minute from
// now), and usual, its project's and profile's usual turn (ms, up to a day); else neither (floater.ts draws no ring)
export function floatTimes(x: unknown, now = Date.now()): { started?: number; usual?: number } {
  const o = (x && typeof x === 'object' ? x : {}) as { started?: unknown; usual?: unknown }
  const ok = (n: unknown, lo: number, hi: number): n is number => typeof n === 'number' && Number.isFinite(n) && n >= lo && n <= hi
  return ok(o.started, 1, now + 60_000) && ok(o.usual, 1000, 86_400_000) ? { started: o.started, usual: o.usual } : {}
}

// File › New Window's routing (index.ts show with a tab, openLink): which app window takes a notification's tab or a
// laki:// link. The one whose selection is it (the tab, else the workspace); else the one focused last; none focused
// yet: the first (as with one window). wins: each window's id, its selection (the renderer's win-sel) and its last focus
export type WinOf = { id: number; tab?: string; ws?: string; focused?: number }
export function chooseWindow(wins: WinOf[], to: { tab?: string; ws?: string }, first: number): number {
  const on = (to.tab && wins.find(w => w.tab === to.tab)) || (to.ws && wins.find(w => w.ws === to.ws))
  if (on) return on.id
  return wins.reduce<WinOf | undefined>((a, w) => ((w.focused ?? 0) > (a?.focused ?? 0) ? w : a), undefined)?.id ?? first
}
// what a laki:// link names for chooseWindow: laki://ws/<id>[?tab=<tab>]; any other link names none (the window focused last)
export function linkTarget(url: string): { ws?: string; tab?: string } {
  const m = /^laki:\/\/ws\/([^/?#]+)/.exec(url)
  if (!m) return {}
  const tab = URL.canParse(url) ? new URL(url).searchParams.get('tab') : null
  try {
    return { ws: decodeURIComponent(m[1]), ...(tab && { tab }) }
  } catch {
    return {}
  }
}

// V25: macOS 26's menus have a symbol by each item (Darwin 25 on): none before it, nor on Linux
export const menuSymbolsOn = (platform: string, release: string) => platform === 'darwin' && Number(/^\d+/.exec(release)?.[0]) >= 25
// U182: what the window says of the workspace you're in (menu-state), or undefined: anything malformed
export type MenuState = { ws: boolean; review: boolean; ship: boolean; archive: boolean; bots: boolean; flows: boolean; notes: boolean; pr?: number; step?: string }
export function menuStateOk(v: unknown): MenuState | undefined {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const { ws, review, ship, archive, bots, flows, notes, pr, step } = o
  if (typeof ws !== 'boolean' || typeof review !== 'boolean' || typeof ship !== 'boolean' || typeof archive !== 'boolean' || typeof bots !== 'boolean' || typeof flows !== 'boolean' || typeof notes !== 'boolean') return
  if (pr !== undefined && !(Number.isSafeInteger(pr) && (pr as number) > 0)) return
  if (step !== undefined && (typeof step !== 'string' || !step || step.length > 80 || /[\x00-\x1f\x7f]/.test(step))) return
  return { ws, review, ship, archive, bots, flows, notes, ...(pr !== undefined && { pr: pr as number }), ...(step !== undefined && { step: step as string }) }
}
// Go's pages, those that are on (each a laki:// link)
export const goPages = (s: MenuState): [string, string][] => [['Board', 'board'], ['Scheduled Tasks', 'schedules'], ...(s.bots ? [['Bots', 'bots'] as [string, string]] : []), ...(s.flows ? [['Workflows', 'workflows'] as [string, string]] : []), ...(s.notes ? [['Notes', 'notes'] as [string, string]] : []), ['Usage', 'usage']]
// its Workspace menu: what doesn't apply is gray. No workspace's name in it (Recording mode)
export type WsItem = { type: 'separator' } | { id: string; label: string; enabled: boolean }
export const wsMenu = (s: MenuState): WsItem[] => [
  { id: 'step', label: `Next Step${s.ws && s.step ? ` (${s.step})` : ''}`, enabled: s.ws && !!s.step },
  { type: 'separator' },
  { id: 'review', label: 'Review', enabled: s.ws && s.review },
  { id: 'ship', label: 'Ship…', enabled: s.ws && s.ship },
  { id: 'pr', label: `Open Pull Request${s.ws && s.pr ? ` (#${s.pr})` : ''}`, enabled: s.ws && !!s.pr },
  { type: 'separator' },
  { id: 'rename', label: 'Rename…', enabled: s.ws },
  { id: 'archive', label: 'Archive', enabled: s.ws && s.archive },
]
// Laki's own items' SF Symbols, by their words (less … and the app's name). Those macOS names itself (a role) have its own
export const MENU_SYMBOLS: Record<string, string> = {
  'Next Step': 'arrow.right.circle', Review: 'eye', Ship: 'paperplane', 'Open Pull Request': 'arrow.triangle.pull', Rename: 'pencil', Archive: 'archivebox',
  'New Task': 'square.and.pencil', 'New Workspace': 'plus.rectangle.on.folder', 'New Tab': 'plus.square.on.square', 'New Window': 'macwindow.badge.plus', 'Open Project Folder': 'folder',
  'Go to File': 'doc.text.magnifyingglass', 'Search in Files': 'magnifyingglass', 'Open in Editor': 'pencil', 'Close Tab': 'xmark', 'Reopen Closed Tab': 'arrow.uturn.backward', 'Stop All Agents': 'stop.circle',
  Find: 'magnifyingglass', 'Search Chats': 'bubble.left.and.text.bubble.right', 'Hide Sidebar': 'sidebar.left', 'Show Sidebar': 'sidebar.left', 'Filter the Sidebar': 'line.3.horizontal.decrease', 'Workspace Info': 'info.circle',
  Changes: 'plus.forwardslash.minus', 'Command Palette': 'command', 'Customize Toolbar': 'slider.horizontal.3', Watch: 'eye', 'Next That Needs You': 'bell', 'Previous Workspace': 'arrow.up', 'Next Workspace': 'arrow.down',
  Workflows: 'point.3.connected.trianglepath.dotted', Notes: 'note.text', Board: 'rectangle.3.group', 'Scheduled Tasks': 'clock', Settings: 'gearshape', 'Check for Updates': 'arrow.triangle.2.circlepath', About: 'info.circle', Help: 'questionmark.circle', Open: 'macwindow',
  Quiet: 'moon', 'Quiet for an Hour': 'moon', 'End Quiet': 'moon.zzz', 'Screenshot Area': 'camera.viewfinder', 'Screenshot Screen': 'camera', 'Show and Tell': 'rectangle.dashed', 'Screenshot to Laki AI': 'sparkles',
  'Open Link in New Tab': 'plus.square.on.square', 'Open Link in Your Browser': 'safari', 'Copy Link Address': 'link', 'Copy Image': 'photo', 'Copy Image Address': 'link', Copy: 'doc.on.doc', Cut: 'scissors', Paste: 'doc.on.clipboard',
  Back: 'chevron.left', Forward: 'chevron.right', Reload: 'arrow.clockwise', 'Inspect Element': 'hammer',
}
type Symbolled = { label?: string; type?: string; role?: string; icon?: unknown; submenu?: unknown }
// each item of a menu with its symbol (make: Electron's createMenuSymbol, or none), its submenu's too; an item that's
// ticked, a role's, or with an icon already: as it is. A name this macOS doesn't have makes an empty image: none then
export function withSymbols<T extends Symbolled>(items: T[], make: ((name: string) => { isEmpty: () => boolean }) | undefined, app = ''): T[] {
  if (!make) return items
  const icon = (it: T) => {
    if (it.icon || it.role || !it.label || (it.type && it.type !== 'normal' && it.type !== 'submenu')) return
    const words = it.label.replace(/ \(.*\)$/, '').replace('…', '').split(' ').filter(w => w !== app).join(' ').trim()
    const name = Object.hasOwn(MENU_SYMBOLS, words) && MENU_SYMBOLS[words]
    if (!name) return
    try {
      const img = make(name)
      return img.isEmpty() ? undefined : img
    } catch {}
  }
  return items.map(it => ({ ...it, ...(i => i && { icon: i })(icon(it)), ...(Array.isArray(it.submenu) && { submenu: withSymbols(it.submenu as T[], make, app) }) }))
}

// R171: another copy of Laki opened on this one's profile (single.ts' OWN, through the lock): which, or null: this same
// one, an older copy (says nothing), or anything malformed: it's another process's word
export function otherCopy(data: unknown, own: { path: string }): { path: string; api: number } | null {
  const { path, api } = (data && typeof data === 'object' ? data : {}) as { path?: unknown; api?: unknown }
  if (typeof path !== 'string' || !path || path.length > 1024 || /[\x00-\x1f\x7f]/.test(path) || path === own.path) return null
  return typeof api === 'number' && Number.isInteger(api) && api > 0 ? { path, api } : null
}

// U174: a right click on text in Laki's own windows: what macOS users expect of one. A text box's edit items (a misspelled
// word's suggestions first), a selection's Look Up, Copy and Speech; a password box's Paste alone; a terminal's (xterm
// puts its hidden box under the pointer, the selection in it) Copy and Paste; anything else: none
type TextAt = { isEditable: boolean; misspelledWord?: string; dictionarySuggestions?: string[]; selectionText: string; formControlType?: string; editFlags: { canCut: boolean; canCopy: boolean; canPaste: boolean; canSelectAll?: boolean }; term?: boolean; covered?: boolean /* Broadcast mode: no look up, it would show what's covered */ }
type TextRole = 'cut' | 'copy' | 'paste' | 'pasteAndMatchStyle' | 'selectAll' | 'startSpeaking' | 'stopSpeaking'
export type TextItem = { label?: string; type?: 'separator'; role?: TextRole; enabled?: boolean; act?: 'fix' | 'learn' | 'lookUp'; word?: string; submenu?: { label: string; role: TextRole }[] }
export function textItems(p: TextAt, mac: boolean): TextItem[] {
  const f = p.editFlags
  const sep: TextItem = { type: 'separator' }
  const copy: TextItem = { label: 'Copy', role: 'copy', enabled: f.canCopy }
  const paste: TextItem = { label: 'Paste', role: 'paste', enabled: f.canPaste }
  if (p.isEditable) {
    if (p.formControlType === 'input-password') return [paste]
    if (p.term) return [{ ...copy, enabled: !!p.selectionText }, paste]
    const word = p.misspelledWord
    const fix = (p.dictionarySuggestions ?? []).slice(0, 6).map((w): TextItem => ({ label: w, act: 'fix', word: w }))
    return [
      ...(word ? [...(fix.length ? fix : [{ label: 'No suggestions', enabled: false }]), sep, { label: `Learn “${word}”`, act: 'learn' as const, word }, sep] : []),
      { label: 'Cut', role: 'cut', enabled: f.canCut }, copy, paste, { label: 'Paste and Match Style', role: 'pasteAndMatchStyle', enabled: f.canPaste }, sep,
      { label: 'Select All', role: 'selectAll', enabled: f.canSelectAll !== false },
    ]
  }
  const said = p.selectionText.trim().replace(/\s+/g, ' ')
  if (!said) return []
  const short = Array.from(said)
  return [
    ...(mac && !p.covered ? [{ label: `Look Up “${short.slice(0, 24).join('')}${short.length > 24 ? '…' : ''}”`, act: 'lookUp' as const }, sep] : []),
    copy,
    ...(mac ? [sep, { label: 'Speech', submenu: [{ label: 'Start Speaking', role: 'startSpeaking' as const }, { label: 'Stop Speaking', role: 'stopSpeaking' as const }] }] : []),
  ]
}

// U176: what Laki left in Notification Center, by tab: an ask, a finished turn (done), another of its agent's (other); laki
// alert's, a reminder's and a timer's have no kind: they stay till you close them. A step: what's kept after it, and
// whose are closed: a tab's newer one replaces its last, an ask goes once its tab waits no more (answered here, on a
// phone, in the terminal), a finish once you saw it, and as Laki quits its asks (their buttons would do nothing)
export type NoteKind = 'ask' | 'done' | 'other'
export type NoteAt = { id: number; tab: string; kind: NoteKind }
export type NoteEvent = { add: NoteAt } | { waiting: readonly string[] } | { seen: readonly string[] } | { gone: number } | { quit: true }
export function noteStep(kept: readonly NoteAt[], e: NoteEvent): { kept: NoteAt[]; close: number[] } {
  const over = (n: NoteAt) => ('add' in e ? n.tab === e.add.tab : 'waiting' in e ? n.kind === 'ask' && !e.waiting.includes(n.tab) : 'seen' in e ? n.kind === 'done' && e.seen.includes(n.tab) : 'quit' in e ? n.kind === 'ask' : false)
  const left = kept.filter(n => !over(n) && !('gone' in e && n.id === e.gone))
  return { kept: 'add' in e ? [...left, e.add] : left, close: kept.filter(over).map(n => n.id) }
}
// a notification's kind and its workspace's group, from the window: { kind, ws, name }, each checked
export function noteOf(o: unknown): { kind?: NoteKind; group?: { groupId: string; groupTitle: string } } {
  const { kind, ws, name } = (o && typeof o === 'object' ? o : {}) as { kind?: unknown; ws?: unknown; name?: unknown }
  return {
    ...((kind === 'ask' || kind === 'done' || kind === 'other') && { kind }),
    ...(typeof ws === 'string' && /^[\w.-]{1,120}$/.test(ws) && typeof name === 'string' && name.trim() && { group: { groupId: `ws:${ws}`, groupTitle: name.trim().slice(0, 80) } }),
  }
}

// R197: the window's page died (its renderer gone): at once again the first time, as ever; one that dies again soon after:
// a plain page that says so, tried again in a minute, then every 5. n: the deaths of this spell; a page that lived 10
// minutes (a minute, after a single one) ends it. tell: with the window hidden, once a spell: nobody else would say it
export type GoneSpell = { n: number; told?: true }
export function afterGone(was: GoneSpell, livedMs: number, hidden: boolean): { spell: GoneSpell; wait: number; page: boolean; tell: boolean } {
  const over = livedMs >= 10 * 60_000 || (was.n === 1 && livedMs >= 60_000)
  const n = over ? 1 : was.n + 1
  const tell = n > 1 && hidden && (over || !was.told)
  return { spell: { n, ...((tell || (was.told && !over)) && { told: true as const }) }, wait: n === 1 ? 0 : n === 2 ? 60_000 : 300_000, page: n > 1, tell }
}
const text = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)
// its page: no script and nothing loaded; its two links are main's to hear (will-navigate), they go nowhere
export const STOPPED = { reload: `${APP_ORIGIN}/reload`, copy: `${APP_ORIGIN}/copy-details` }
export const stoppedPage = (o: { why: string; next: string }) => `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>Laki</title>
<style>:root{color-scheme:light dark}body{font:14px/1.5 system-ui;margin:0;height:100vh;display:grid;place-content:center;background:Canvas;color:CanvasText;-webkit-app-region:drag}main{max-width:420px;padding:24px;-webkit-app-region:no-drag}h1{font-size:18px;margin:0 0 8px}a{display:inline-block;margin:12px 12px 0 0;padding:6px 14px;border-radius:8px;border:1px solid GrayText;color:inherit;text-decoration:none}small{color:GrayText}</style>
<main><h1>Laki's window keeps stopping</h1><p>Your agents keep running in the background. Laki tries again at ${text(o.next)}.</p><a href="${STOPPED.reload}">Reload</a><a href="${STOPPED.copy}">Copy details</a><p><small>${text(o.why)}</small></p></main>`)}`

// S91: the app's own folder (Electron's userData: the built-in browser's sign-ins, the version before) as Uninstall may take it:
// a real folder right inside this Mac's app data (~/Library/Application Support, ~/.config on Linux), never the data folder's
// parent, nor a link
export const appDirOk = (o: { dir: string; appData: string; home: string; real: string; link: boolean; data: string }) =>
  o.dir.startsWith('/') && o.appData !== '/' && o.appData !== o.home && o.dir.startsWith(`${o.appData}/`) && /^[^/]+$/.test(o.dir.slice(o.appData.length + 1)) && !/^\.*$/.test(o.dir.slice(o.appData.length + 1)) && !o.link && o.real === o.dir && o.data !== o.dir && !o.data.startsWith(`${o.dir}/`)
// what removes it once the app is gone ($1: its pid, $2: the folder), a small process of its own: 5 minutes at most
export const APP_DIR_SH = 'i=0; while kill -0 "$1" 2>/dev/null; do i=$((i+1)); [ "$i" -gt 600 ] && exit 1; sleep 0.5; done; [ -d "$2" ] && [ ! -L "$2" ] && rm -rf -- "$2"'
// U192: the menu bar's Inbox: who has a list (its click, or its global keys: the window sends one for either), and whether
// the icon's click opens it (sum.menu: the click is the menu's)
export const inboxFed = (mac: boolean, inbox: unknown, sum: unknown): { fed: boolean; click: boolean } => (fed => ({ fed, click: fed && (sum as { menu?: unknown } | undefined)?.menu !== true }))(mac && Array.isArray(inbox))
type Box = { x: number; y: number; width: number; height: number }
// under its icon; with none, or one the notch covers (macOS says where it would be: near the middle of a screen whose menu
// bar is a notch's height), at the top right of the pointer's screen
export function inboxAt(h: number, w: number, tray: { icon: Box; bounds: Box; workArea: Box } | undefined, pointer: Box): Box {
  const mid = tray && tray.icon.x + tray.icon.width / 2
  const covered = !tray || tray.icon.width <= 0 || (tray.workArea.y - tray.bounds.y > 30 && Math.abs(mid! - (tray.bounds.x + tray.bounds.width / 2)) < 110)
  const wa = covered ? pointer : tray!.workArea
  const x = covered ? wa.x + wa.width - w - 8 : Math.round(Math.max(wa.x + 8, Math.min(mid! - w / 2, wa.x + wa.width - w - 8)))
  return { x, y: covered ? wa.y + 4 : Math.max(wa.y, tray!.icon.y + tray!.icon.height) + 4, width: w, height: Math.min(h, wa.height - 24) }
}
