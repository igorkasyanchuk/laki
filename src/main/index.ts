// Electron main: one window, the daemon started (detached, as node) if it isn't running, and a few
// native services for the renderer: daemon address, notifications, folder picker, external links, laki:// links,
// the preview pane's webview (localhost only) and its screenshots.
import { OWN } from './single.ts' // first: a second start ends there, before the rest of main loads
import { app, autoUpdater, BrowserWindow, safeStorage, type BrowserWindowConstructorOptions, clipboard, ClipboardItem, dialog, globalShortcut, ipcMain, Menu, type MenuItemConstructorOptions, nativeImage, nativeTheme, net, Notification, protocol, screen, session, ShareMenu, shell, systemPreferences, Tray, webContents } from 'electron'
import { OSC52_MAX } from '../shared/osc52.ts'
import { type ChildProcess, execFile, spawn, spawnSync } from 'node:child_process'
import { lstatSync, existsSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { homedir, release, userInfo } from 'node:os'
import { createRequire } from 'node:module'
import { basename, dirname, isAbsolute, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { appToken, daemonInfo, dataDir, ensureDaemon, freshDaemon, logLine, NODE_API, otherData, pairRefused, pidRunning, pingStep, rpc, stopDaemon, writeAtomic } from '../shared/conn.ts'
import { leaveTab } from '../shared/env.ts'
import { appOf, helperBin } from '../shared/helper.ts'
import { BOT_TO, DROP_IMG, DROP_NO, DROP_TEXT_MAX, type DropFile, dropPayload, plainText } from '../shared/talk.ts'
import { guestKey, keyFor } from '../shared/keys.ts'
import { veiled, type View } from '../shared/types.ts'
import { quitAsk, stopsWhat } from '../shared/stopsWhat.ts'
import { bulkPick, hotkeyAnswer } from '../shared/ask.ts'
import { CLICK } from '../shared/island.ts'
import { hhmm } from '../shared/tray.ts'
import { CONFIRM, type ConfirmWhat } from '../shared/confirm.ts'
import { afterGone, appDirOk, APP_DIR_SH, type GoneSpell, STOPPED, stoppedPage, otherCopy, textItems, allowFrameNavigate, AGENT_BROWSER, certAsk, APP_ORIGIN, chooseWindow, linkTarget, APP_SCHEME, appFile, appPage as isAppPage, backAsk, BROWSER, confirmAsk, dblClickAction, glassPlan, hapticOf, nativeGlass, dragOk, externalOf, fromApp as senderOk, fromTokenPage, pageIs, PREVIEW, web, webviewOk, showAtLaunch, titleOf } from './guards.ts'
import { signed, updater } from './update.ts'
import { backTidy } from './back.ts'
import { certRefused } from './agentBrowser.ts' // its IPC (browse): registered as it loads
import { browsersFound, cookiesOf, electronCookie } from './cookies.ts'
import { botWins } from './botWindow.ts'
import { fnCut, guardFloat, holdKey, pin, talk, voice } from './floater.ts'
import { annotate, screenshot } from './shots.ts'
import { speechSweep } from './speech.ts'
import { addCard, type Card, cards, cardWin, dropCards, inboxOpen, sendCards } from './cards.ts'
import { appMenu, badgeClear, guestKeysOn, keysNow, quietOn, symbols, tray, trayIcon, trayMenu, trayNow } from './menu.ts'
import { uiSmoke } from './smoke.ts'

// the app's binary doesn't run as node (its runAsNode fuse is off: docs/dev/helper.md), so a start that asks for it
// (an old launcher, `ELECTRON_RUN_AS_NODE=1 Laki x.js`, open --env) is this window process instead: it says so and ends
// here, before a window or a daemon. Laki Node runs what used to run here; never spawned from here for the caller, as its
// child would be Laki's to macOS (the responsible process) and keep Laki's privacy grants
if (process.env.ELECTRON_RUN_AS_NODE) {
  process.stderr.write("Laki: the app doesn't run scripts. Use the laki command (Settings › General › Command line) or Laki Node in its bundle.\n")
  process.exit(1)
}

// a dev build's: the page its windows load and the daemon's extra origin. An installed app takes neither from its
// environment (launchctl setenv reaches every launch), nor passes them on to the daemon and agents
if (app.isPackaged) delete process.env.ELECTRON_RENDERER_URL, delete process.env.LAKI_DEV_ORIGIN, delete process.env.LAKI_DEV
leaveTab(process.env) // opened from a Laki tab: no tab's (with LAKI_TAB it stopped the daemon and could start none, S4); its LAKI_HOME kept
delete process.env.LAKI_TAB_TOKEN_FILE
delete process.env.LAKI_HOOK, delete process.env.LAKI_HOOK_FILE // nor its hooks' key (the daemon drops them too)
delete process.env.LAKI_TAB_TOKEN // S12: opened from a Laki tab (open passes the environment on): the app's own calls are yours, not that tab's agent's
const dev = !!process.env.ELECTRON_RENDERER_URL
// the app's own pages, its windows' (built: app://laki/, nothing else serves one), not a site or a frame inside them
const devOrigin = dev ? new URL(process.env.ELECTRON_RENDERER_URL!).origin : ''
const appPage = (url: string | undefined) => isAppPage(url, devOrigin)
const sender = (e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) => ({ type: e.sender.getType(), main: e.senderFrame === e.sender.mainFrame, url: e.senderFrame?.url })
export const fromApp = (e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) => senderOk(sender(e), devOrigin)
// S9: the built pages on app://laki/ (out/renderer's files, nothing else; dev: the dev server's), a page by its file
// name and its query or hash: what each window loads
protocol.registerSchemesAsPrivileged([{ scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true, stream: true } }])
export const RENDERER = fileURLToPath(new URL('../renderer/', import.meta.url))
export const pageURL = (file: string, more = '') => (dev ? `${new URL(file === 'index.html' ? '' : file, `${process.env.ELECTRON_RENDERER_URL}/`).href}${more}` : `${APP_ORIGIN}/${file}${more}`)
// from the app window, or one of the app's other pages by name: new (the new-workspace window), ai, tab (a floated
// tab: ?window=), voice (the bubbles' Say it); nothing else (a site in a webview, a frame, another window)
type Page = 'new' | 'ai' | 'bot' /* B40: a detached bot's chat */ | 'tab' | 'voice' | 'quick' | 'inbox' | 'panel' // quick: the quick bar (Q1); inbox: the menu bar's Inbox (ask.html); panel: the side panel's window
export const from = (e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent, ...pages: Page[]) =>
  fromApp(e) && ((!!win && e.sender === win.webContents) || isMore(e.sender) || pages.some(p => (p === 'voice' ? !!voice && e.sender === voice.webContents : pageIs(e.senderFrame?.url, p))))
// scripts/pack-smoke.sh's: a screenshot of the window 3s after load, the notifications as posted. Switches, not env:
// none reach a launch from Finder or the Dock
const capture = app.commandLine.getSwitchValue('laki-capture')
export const notifyLog = app.commandLine.getSwitchValue('laki-notify-log')
export const smoke = app.commandLine.getSwitchValue('laki-smoke') // R8: scripts/ui-smoke.ts' folder

let smoked = false // smoke.ts' walk started (once)

// trace once the window was gone. Errors that nothing caught are logged and the app goes on (Electron's default is a
// dialog with the stack); a helper process that died too
const appLog = (...a: unknown[]) => (console.error('laki:', ...a), logLine(join(dataDir(), 'app.log'), ...a))
process.on('uncaughtException', e => appLog('uncaught:', e))
process.on('unhandledRejection', e => appLog('unhandled rejection:', e))
app.on('child-process-gone', (_, d) => d.reason !== 'clean-exit' && appLog(`a ${d.type} process is gone (${d.reason}, ${d.exitCode}${d.name ? `, ${d.name}` : ''})`))

export const mac = process.platform === 'darwin' // elsewhere (Linux): the system's title bar, and closing the window quits (no Dock to bring it back)
export let win: BrowserWindow | null = null
let pendingTab: string | null = null
let quitting = false
let link: string | null = null // a laki:// link that came before the renderer listened
let linkReady = false // the renderer listens for links
let shot: [string, string] | null = null // a screenshot (a PNG, base64, and its note) from the menu bar, before the renderer listened
export let shotReady = false // the renderer listens for screenshots
let folders: string[] = [] // folders dropped on the Dock icon before the renderer listened (a cold launch: before ready)
let foldersReady = false // the renderer listens for them

// Laki.AppImage --headless … (Laki.app/Contents/MacOS/Laki too): laki serve on the bundle's helper (Electron's node,
// docs/dev/helper.md), before any
// window or display: a server's daemon and remote access, no app (docs/headless.md)
const headless = process.argv.indexOf('--headless')
if (headless > 0) {
  const cli = fileURLToPath(new URL('./cli.js', import.meta.url))
  const chromium = /^--(no-sandbox|disable-gpu[\w-]*|in-process-gpu|ozone-platform(-hint)?(=.*)?|enable-features=.*|disable-features=.*|user-data-dir=.*)$/ // a window's switches (the AppImage's --no-sandbox): none here, so not laki serve's
  const r = spawnSync(helperBin(process.execPath, existsSync), [cli, 'serve', ...process.argv.slice(headless + 1).filter(a => !chromium.test(a))], { stdio: 'inherit', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', LAKI_HEADLESS_PARENT: String(process.pid) } })
  process.exit(r.status ?? 1)
}

// S1: Chromium's debugger switches would hand any program the window's JavaScript, the app's token with it (the fuses
// cover node's --inspect only): a start with one ends here
if (['remote-debugging-port', 'remote-debugging-pipe', 'remote-debugging-address'].some(k => app.commandLine.hasSwitch(k))) app.exit(1)
// a second start (single.ts: the lock, and its end): the window forward, or the laki:// link it was started for (Linux's
// xdg-open passes it as an argument; a Mac's comes as open-url)
app.on('second-instance', (_e, argv, _cwd, data) => {
  const url = argv.find(a => a.startsWith('laki:'))
  if (url) return openLink(url)
  show()
  const other = otherCopy(data, OWN)
  if (other) saidOther(other)
})
// R171: another copy of Laki (a build beside the installed one) opened on this profile: it ended, and why is said here. No
// button that switches: with an older daemon that would end every terminal
let saying = false
function saidOther(other: { path: string; api: number }) {
  appLog(`another copy of Laki was opened: ${other.path} (API ${other.api}); this one is ${OWN.path} (API ${OWN.api})`)
  if (saying) return
  saying = true
  const box = { type: 'info' as const, message: 'Another copy of Laki was opened', detail: `Opened: ${other.path} (API ${other.api})\nRunning: ${OWN.path} (API ${OWN.api})\n\nQuit this one to use it.`, buttons: ['OK'] }
  void (win && !win.isDestroyed() ? dialog.showMessageBox(win, box) : dialog.showMessageBox(box)).catch(appLog).finally(() => (saying = false))
}
// laki://… (Info.plist names the scheme): the renderer routes it; it only selects and opens pages, never creates
export const openLink = (url: string) => {
  if (/^laki:\/\/quick\/?$/.test(url) && app.isReady()) return quickWin() // Q1: the quick bar, over the app you're in (it only opens: you type and send)
  const w = win && routed(linkTarget(url)) // a New Window's when it shows that workspace, or was in front last
  if (w && w !== win) return void (front(w), w.webContents.send('deep-link', url))
  if (linkReady && win) win.webContents.send('deep-link', url)
  else link = url
  if (app.isReady()) show()
}
app.on('open-url', (e, url) => {
  e.preventDefault()
  if (url.startsWith('laki:')) openLink(url)
})
// a folder dropped on the Dock icon, or opened with Laki (Info.plist's folder document type): a project, added or
// opened by the renderer (as a drop on the window), the window in front
const sendFolders = () => {
  if (foldersReady && win && folders.length) win.webContents.send('open-folders', folders.splice(0))
  if (app.isReady()) show()
}
app.on('open-file', (e, path) => {
  e.preventDefault()
  folders.push(path)
  sendFolders()
})
ipcMain.on('folders-ready', e => {
  if (!from(e)) return
  foldersReady = true
  sendFolders()
})
// a picture for the window: now, else once it listens (shot-ready)
export const sendShot = (s: [string, string]) => (shotReady && win ? win.webContents.send('shot', ...s) : (shot = s))
ipcMain.on('shot-ready', e => {
  if (!from(e)) return
  shotReady = true
  if (shot) win?.webContents.send('shot', ...shot)
  shot = null
})
ipcMain.on('deep-link-ready', e => {
  if (!from(e) || e.sender !== win?.webContents) return // the first window's (a New Window's is sent to as it is)
  linkReady = true
  if (link) win?.webContents.send('deep-link', link)
  link = null
})
// the preview pane's <webview>: it starts on this Mac's localhost and can go to any website (the address bar, links),
// in its own session, without node or a preload (and, with no allowpopups, without popups)
// (PREVIEW, BROWSER, AGENT_BROWSER, local: guards.ts)
// Google turns away sign-in in an app's web view ("This browser or app may not be secure"): on its sign-in pages a
// Browsers page says it's Firefox (its user agent, without Chrome's client hints), which Google lets in. Turned
// down anyway (its rejected page), the sign-in opens in your own browser. ponytail: navigator.userAgentData still
// says Chromium; Google may look there one day
const GOOGLE_SIGNIN = /^https:\/\/accounts\.google\.com\//
const GOOGLE_NO = /^https:\/\/accounts\.google\.com\/(v\d\/)?signin\/rejected/
const FIREFOX = (v => `Mozilla/5.0 (${process.platform === 'darwin' ? 'Macintosh; Intel Mac OS X 10.15' : 'X11; Linux x86_64'}; rv:${v}.0) Gecko/20100101 Firefox/${v}.0`)(120 + Math.floor((Date.now() - Date.UTC(2023, 10, 21)) / (31 * 864e5))) // a current Firefox: 120 came out Nov 2023, one every 4-5 weeks
let chromeUA = '' // the Browsers session's own (Chrome's, without Laki's and Electron's names)
function googleSignIn(wc: Electron.WebContents) {
  const ua = (url: string) => wc.setUserAgent(GOOGLE_SIGNIN.test(url) ? FIREFOX : chromeUA)
  wc.on('did-start-navigation', d => d.isMainFrame && !d.isSameDocument && ua(d.url))
  wc.on('will-redirect', d => d.isMainFrame && ua(d.url))
  wc.on('did-navigate', (_e, url) => {
    if (!GOOGLE_NO.test(url)) return
    const to = new URL(url).searchParams.get('continue')
    void shell.openExternal(to && /^https:\/\//.test(to) ? `https://accounts.google.com/ServiceLogin?continue=${encodeURIComponent(to)}` : 'https://accounts.google.com/')
    if (wc.getType() === 'window') BrowserWindow.fromWebContents(wc)?.close() // a sign-in popup: the page that opened it says why (BrowserPane)
  })
}
app.on('web-contents-created', (_e, wc) => {
  if (wc.session === session.fromPartition(BROWSER)) googleSignIn(wc)
  // S40: the windows' offline frames stay where the app put them; and no WebRTC past a proxy (Laki's own pages have none):
  // a CSP says nothing of either
  if (wc.getType() === 'window' && ![BROWSER, PREVIEW].some(p => wc.session === session.fromPartition(p))) { // not a page's own popup (a sign-in's): as its page
    wc.on('will-frame-navigate', e => !e.isSameDocument && !allowFrameNavigate(e.frame?.url, e.url) && e.preventDefault())
    wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp')
  }
  wc.on('before-input-event', (_e, i) => holdKey(i)) // Q15: a key with Right Option held for talk is a chord, not talk
  wc.on('will-attach-webview', (e, prefs, params) => {
    delete prefs.preload
    Object.assign(prefs, { nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true, allowRunningInsecureContent: false, experimentalFeatures: false }) // whatever the tag's webpreferences said
    if (!webviewOk(params.partition, params.src)) e.preventDefault()
    else prefs.preload = PAGE_PRELOAD // its prompt() asks in Laki's card (preload/page.ts)
  })
  // a Browsers page's link to a new tab opens in that page; a window.open popup (a sign-in's: Google, GitHub) gets a
  // small window of its own, in the same session with its opener kept, sandboxed, no node (else it can't hand back)
  wc.on('did-attach-webview', (_e, guest) => {
    // #3: HTTP auth (a staging site, a router: Basic or Digest) asks in Laki's card over the page (main's pageAsk),
    // a Browsers page's or the Preview's only; a proxy's keeps Chromium's default (none: cancelled). The password goes
    // to Chromium for this session alone: never kept, logged or sent anywhere else
    guest.on('login', (e, d, info, answer) => {
      if (info.isProxy || (wc !== win?.webContents && !isMore(wc))) return // the card is an app window's (a New Window's too): another's (the panel window's Preview) keeps Chromium's default
      e.preventDefault()
      const k = `${guest.id}|${info.host}|${info.realm}`
      for (const [x, at] of tried) if (Date.now() - at > 60_000) tried.delete(x)
      const again = Date.now() - (tried.get(k) ?? 0) < 60_000 // asked again a moment after an answer: it was wrong
      pageAsk(wc, guest, { kind: 'login', host: info.port && ![80, 443].includes(info.port) ? `${info.host}:${info.port}` : info.host, realm: info.realm.slice(0, 200), again, url: d.url.slice(0, 500) }, v => {
        if (v && typeof v === 'object') tried.set(k, Date.now()), answer(String(v.user ?? ''), String(v.pass ?? ''))
        else tried.delete(k), answer()
      })
    })
    // Leave or Stay: a page whose beforeunload asks to stay (unsaved changes) is kept (Electron's default, a page you
    // touched only: Chromium's rule) and Laki's card asks Leave this page? (a Browsers page's or the Preview's, one card
    // a page). Leave: the app does again what it tried (its Back, Forward, Reload or an address: pageNav.ts), this once
    // past the ask (leaving: 5 s)
    if (guest.session === session.fromPartition(BROWSER) || guest.session === session.fromPartition(PREVIEW))
      guest.on('will-prevent-unload', e => {
        if (Date.now() - (leaving.get(guest.id) ?? 0) < 5000) return void (leaving.delete(guest.id), e.preventDefault())
        if ((wc !== win?.webContents && !isMore(wc)) || [...asks.values()].some(a => a.guest === guest)) return
        pageAsk(wc, guest, { kind: 'leave' }, v => void (v === 'leave' && leaving.set(guest.id, Date.now())))
      })
    // while a page has the focus it gets the keys first: Laki takes its own back here, and the window runs them as if typed
    // there (browser-key). F5: the Preview's Pick; ⌘T and ⌘W on a Browsers page; U301: getting around (guestKey), in an
    // app window, unless Settings › Keys says not. ⌃ let go after ⌃Tab ends its walk back there too
    const kind = guest.session === session.fromPartition(PREVIEW) ? 'preview' : guest.session === session.fromPartition(BROWSER) ? 'browser' : undefined
    let flipping = false
    if (kind)
      guest.on('before-input-event', (e, i) => {
        if (i.type === 'keyUp' && i.key === 'Control' && flipping) return (flipping = false), wc.send('browser-key', 'ctrl-up')
        if (i.type !== 'keyDown' || i.isComposing) return
        const press = { key: i.key, code: i.code, metaKey: i.meta, ctrlKey: i.control, altKey: i.alt, shiftKey: i.shift }
        const id = keyFor(press, keysNow)
        const own = id === 'previewPick' ? kind === 'preview' : (id === 'newTab' || id === 'closeTab') && kind === 'browser'
        const k = own ? id : wc === win?.webContents || isMore(wc) ? guestKey(press, keysNow, kind, guestKeysOn) : undefined
        if (!k) return
        e.preventDefault()
        if (k === 'flipWs') flipping = true
        if (!i.isAutoRepeat || own) wc.send('browser-key', k)
      })
    if (guest.session !== session.fromPartition(BROWSER)) return
    // a page's script can call window.open in a loop (no click needed here): at most 5 new tabs or popups in 10 s
    let opened: number[] = []
    const tooMany = () => ((opened = [...opened.filter(t => Date.now() - t < 10000), Date.now()]), opened.length > 5)
    guest.setWindowOpenHandler(({ url, disposition }) => {
      if ((disposition === 'new-window' || disposition === 'foreground-tab' || disposition === 'background-tab') && tooMany()) return { action: 'deny' }
      if (disposition === 'new-window' && (web(url) || url === 'about:blank'))
        return { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 720, autoHideMenuBar: true, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } } }
      // a new tab (a middle click or ⌘-click: in the background; target=_blank: in front) is a Browsers workspace of its
      // own, which the app makes (browser-tab); anything else loads here (a failed load shows in the page)
      if (web(url))
        disposition === 'background-tab' || disposition === 'foreground-tab' ? wc.send('browser-tab', url, disposition === 'foreground-tab', guest.id) : guest.loadURL(url).catch(() => {})
      return { action: 'deny' }
    })
    // the popup itself opens no more windows: its links to a new one load in it
    guest.on('did-create-window', w => w.webContents.setWindowOpenHandler(({ url }) => (web(url) && w.webContents.loadURL(url).catch(() => {}), { action: 'deny' })))
    guest.on('context-menu', (_e, p) => (p.isEditable && (g.typed = true), pageMenu(guest, p, wc).popup({ window: BrowserWindow.fromWebContents(wc) ?? undefined }))) // a field's menu has Paste
    // what the memory budget mustn't unload (browser-guard), seen from here, not told by the page
    const g: Guest = { typed: false, media: 0, downloads: 0 }
    guests.set(guest, g)
    guest.on('did-navigate', () => ((g.typed = false), (g.media = 0))) // a new document: what was typed in the last one is gone anyway
    guest.on('media-started-playing', () => g.media++) // per player: one pausing leaves the others
    guest.on('media-paused', () => (g.media = Math.max(0, g.media - 1)))
    guest.on('audio-state-changed', e => !wc.isDestroyed() && wc.send('browser-audio', guest.id, e.audible)) // its sidebar row's speaker (browser-mute)
    guest.on('before-input-event', (_e, i) => {
      if (i.type === 'keyDown' && !NOT_TYPING.test(i.key) && (!(i.meta || i.control) || /^[vxz]$/i.test(i.key))) g.typed = true // IME and dead keys too: uncertain counts
    })
  })
})
// #3: what a Browsers page or the Preview asks of you (a sign-in, a prompt(), Leave or Stay), each answered once in the app window's
// card (page-answer: that window's only, a New Window's too; its id), or with nothing as its page goes. tried: the sign-ins just answered
// (a second ask for the same host and realm within a minute says the last one was wrong)
const PAGE_PRELOAD = fileURLToPath(new URL('../preload/page.cjs', import.meta.url))
const tried = new Map<string, number>()
const leaving = new Map<number, number>() // a page's Leave: its webContents id, when (Leave or Stay)
type PageAnswer = null | string | { user?: unknown; pass?: unknown }
const asks = new Map<number, { app: Electron.WebContents; guest: Electron.WebContents; done: (v: PageAnswer) => void }>()
let askN = 0
function pageAsk(app: Electron.WebContents, guest: Electron.WebContents, ask: object, done: (v: PageAnswer) => void) {
  const id = ++askN
  const end = (v: PageAnswer) => {
    if (!asks.delete(id)) return
    guest.off('destroyed', gone)
    guest.off('did-start-navigation', moved)
    if (!app.isDestroyed()) app.send('page-ask-end', id)
    done(v)
  }
  const gone = () => end(null)
  const moved = (d: Electron.Event<Electron.WebContentsDidStartNavigationEventParams>) => d.isMainFrame && !d.isSameDocument && end(null) // a navigation answers nothing
  asks.set(id, { app, guest, done: end })
  guest.once('destroyed', gone)
  guest.on('did-start-navigation', moved)
  if (app.isDestroyed()) return end(null)
  app.send('page-ask', { id, guest: guest.id, origin: (u => (URL.canParse(u) ? new URL(u).origin : ''))(guest.getURL()), ...ask })
}
ipcMain.handle('page-answer', (e, id: unknown, v: unknown) => {
  const a = typeof id === 'number' ? asks.get(id) : undefined
  if (!a || e.sender !== a.app) return false // the window it was asked in
  a.done(v === null || typeof v === 'string' || (v && typeof v === 'object') ? (v as PageAnswer) : null)
  return true
})
// a page's prompt() (preload/page.ts): blocks its page till the card's answer (the page gone or moved on: null)
ipcMain.on('page-prompt', (e, message: unknown, value: unknown) => {
  const guest = e.sender
  const app = guest.hostWebContents
  if (!app || (app !== win?.webContents && !isMore(app)) || (guest.session !== session.fromPartition(BROWSER) && guest.session !== session.fromPartition(PREVIEW))) return void (e.returnValue = null)
  pageAsk(app, guest, { kind: 'prompt', message: String(message ?? '').slice(0, 2000), value: String(value ?? '').slice(0, 2000) }, v => void (e.returnValue = typeof v === 'string' ? v.slice(0, 100_000) : null))
})
// a certificate Chromium refuses (shared/cert.ts certAsk: an IP address's or this Mac's, self-signed, out of its dates or
// another name's): a Browsers page or the Preview waits while a card over it asks you (PageAskCard's cert): Trust this
// time goes on, and what the page loads from that host, port and certificate after it too, until Laki quits (trusted:
// never written down); anything else refuses it, as Chromium does. The agent browser's is refused and told, then asked
// by the daemon (certRefused)
export const trusted = new Set<string>()
app.on('certificate-error', (e, wc, url, error, cert, answer, isMain) => {
  const agent = wc.session === session.fromPartition(AGENT_BROWSER)
  const c = agent || wc.session === session.fromPartition(BROWSER) || wc.session === session.fromPartition(PREVIEW) ? certAsk(url, error, cert) : undefined
  if (!c) return
  e.preventDefault()
  if (trusted.has(c.key)) return answer(true)
  const page = wc.hostWebContents
  if (agent && isMain) certRefused(wc, c) // what its page loads besides: refused, not asked about
  if (agent || !isMain || !page || (page !== win?.webContents && !isMore(page))) return answer(false)
  pageAsk(page, wc, { kind: 'cert', cert: c }, v => {
    if (v === 'trust') return void (trusted.add(c.key), answer(true))
    answer(false)
    if (v !== 'back') return
    const failed = (_e: unknown, _code: number, _why: string, _url: string, main: boolean) => {
      if (!main) return // a frame's, in the page you go back to
      wc.off('did-fail-load', failed)
      setImmediate(() => !wc.isDestroyed() && wc.navigationHistory.canGoBack() && wc.navigationHistory.goBack())
    }
    wc.on('did-fail-load', failed)
  })
})
// the memory budget's guards (Settings › Resources; shared/browserBudget.ts). Anything uncertain holds the page: a typed
// key counts as an edit until it navigates, shortcuts too, and a check that fails or takes too long holds it.
// ponytail: the form check is the main frame's: a box ticked in a cross-origin frame with the mouse alone isn't seen
type Guest = { typed: boolean; media: number; downloads: number }
const NOT_TYPING = /^(Shift|Control|Alt|Meta|CapsLock|Tab|Escape|Arrow\w+|PageUp|PageDown|Home|End|F\d+)$/
const guests = new WeakMap<Electron.WebContents, Guest>()
const FORM_EDITED = `[...document.querySelectorAll('input,textarea,select')].some(e => e.tagName === 'SELECT' ? (e.multiple ? [...e.options].some(o => o.selected !== o.defaultSelected) : [...e.options].some(o => o.defaultSelected) ? !e.options[e.selectedIndex]?.defaultSelected : e.selectedIndex > 0) : e.type === 'checkbox' || e.type === 'radio' ? e.checked !== e.defaultChecked : e.type !== 'hidden' && e.value !== e.defaultValue)`
const ISOLATED = 1999 // a world of its own: the page's scripts can't reach what this reads or say what it returns
const guestOf = (id: unknown) => (wc => (wc && !wc.isDestroyed() && guests.has(wc) ? wc : undefined))(typeof id === 'number' ? webContents.fromId(id) : undefined)
// the guests' memory: each process once (pages can share one)
ipcMain.handle('browser-mem', (e, ids: unknown) => {
  if (e.sender !== win?.webContents || !Array.isArray(ids)) return null
  const pids = new Set(ids.map(guestOf).flatMap(wc => wc?.getOSProcessId() || []))
  return { kb: app.getAppMetrics().reduce((n, m) => n + (pids.has(m.pid) ? m.memory.workingSetSize : 0), 0) }
})
// a Browsers page muted or not (its sidebar row's speaker): whether it's muted now and heard (playing, muted or not)
ipcMain.handle('browser-mute', (e, id: unknown, muted: unknown) => {
  const wc = e.sender === win?.webContents ? guestOf(id) : undefined
  if (!wc) return null
  wc.setAudioMuted(muted === true)
  return { muted: wc.isAudioMuted(), on: wc.isCurrentlyAudible() }
})
ipcMain.handle('browser-guard', async (e, id: unknown) => {
  if (e.sender !== win?.webContents) return 'can’t tell what it’s doing'
  const wc = guestOf(id)
  const g = wc && guests.get(wc)
  if (!wc || !g) return 'can’t tell what it’s doing'
  if (g.media || wc.isCurrentlyAudible()) return 'is playing'
  if (g.downloads) return 'is downloading'
  if (wc.debugger.isAttached() || wc.isDevToolsOpened()) return 'is being inspected or automated'
  if (g.typed) return 'has typing that may be unsaved'
  const edited = await Promise.race([wc.executeJavaScriptInIsolatedWorld(ISOLATED, [{ code: FORM_EDITED }]).catch(() => undefined), new Promise(r => setTimeout(r, 1500))])
  return edited === false ? undefined : edited ? 'has form edits' : 'can’t tell what it’s doing'
})
// a Browsers page's right click: its link, image, selection or field, back, forward, reload, and Inspect Element (the
// page's DevTools). ponytail: no spelling suggestions
function pageMenu(g: Electron.WebContents, p: Electron.ContextMenuParams, app: Electron.WebContents) {
  const items: MenuItemConstructorOptions[] = []
  const add = (...x: MenuItemConstructorOptions[]) => items.push(...x, { type: 'separator' })
  if (web(p.linkURL))
    add(
      { label: 'Open Link in New Tab', click: () => app.send('browser-tab', p.linkURL, false) },
      { label: 'Open Link in Your Browser', click: () => shell.openExternal(p.linkURL) },
      { label: 'Copy Link Address', click: () => clipboard.writeText(p.linkURL) },
    )
  if (p.mediaType === 'image' && p.srcURL) add({ label: 'Copy Image', click: () => g.copyImageAt(p.x, p.y) }, { label: 'Copy Image Address', click: () => clipboard.writeText(p.srcURL) })
  if (p.isEditable)
    add(
      { label: 'Cut', enabled: p.editFlags.canCut, click: () => g.cut() },
      { label: 'Copy', enabled: p.editFlags.canCopy, click: () => g.copy() },
      { label: 'Paste', enabled: p.editFlags.canPaste, click: () => g.paste() },
      { label: 'Select All', click: () => g.selectAll() },
    )
  else if (p.selectionText.trim()) add({ label: 'Copy', click: () => g.copy() })
  const h = g.navigationHistory
  add({ label: 'Back', enabled: h.canGoBack(), click: () => h.goBack() }, { label: 'Forward', enabled: h.canGoForward(), click: () => h.goForward() }, { label: 'Reload', click: () => g.reload() })
  items.push({ label: 'Inspect Element', click: () => g.inspectElement(p.x, p.y) })
  return Menu.buildFromTemplate(symbols(items))
}
// text right-clicked in the app's own windows: guards.ts textItems (U174), a menu of the system's, so macOS adds its Writing
// Tools and Services (popup's frame). Any other right click is the renderer's (its menus prevent it)
const TEXT_AT = `({ term: !!document.activeElement?.classList.contains('xterm-helper-textarea'), covered: document.documentElement.classList.contains('broadcast') })`
function textMenu(wc: Electron.WebContents) {
  wc.on('context-menu', async (_e, p) => {
    if (!textItems(p, mac).length) return
    const at: { term?: boolean; covered?: boolean } = await wc.executeJavaScript(TEXT_AT).catch(() => ({})) // a terminal's own box under the pointer (xterm's); Broadcast mode
    const does = { fix: (w: string) => wc.replaceMisspelling(w), learn: (w: string) => void wc.session.addWordToSpellCheckerDictionary(w), lookUp: () => wc.showDefinitionForSelection() }
    const items = textItems({ ...p, ...at }, mac).map(({ act, word, ...x }): MenuItemConstructorOptions => ({ ...x, ...(act && { click: () => does[act](word ?? '') }) }))
    if (items.length && !wc.isDestroyed()) Menu.buildFromTemplate(items).once('menu-will-show', fnCut).popup({ window: BrowserWindow.fromWebContents(wc) ?? undefined, frame: p.frame ?? undefined })
  })
}
// Electron grants a page every permission by default: the preview (which links can take anywhere) gets none of the
// sensitive ones (camera, microphone, location, clipboard reads, notifications…)
const PREVIEW_OK = new Set(['fullscreen', 'clipboard-sanitized-write', 'pointerLock'])
app.whenReady().then(() => {
  for (const s of [session.fromPartition(PREVIEW), session.fromPartition(BROWSER), session.fromPartition(AGENT_BROWSER)]) {
    s.setPermissionRequestHandler((_wc, perm, cb) => cb(PREVIEW_OK.has(perm)))
    s.setPermissionCheckHandler((_wc, perm) => PREVIEW_OK.has(perm))
  }
  // the app's own session (its windows, and the frames in them: an extension's page, an artifact, the video): the
  // microphone (not the camera) and the fonts' names for its own pages (Settings › Voice's cloud, Appearance's font
  // lists), full screen and a clipboard write for any, nothing else
  const ok = (perm: string, url?: string, video?: boolean) => perm === 'fullscreen' || perm === 'clipboard-sanitized-write' || ((perm === 'media' && !video) || perm === 'local-fonts') && appPage(url) // local-fonts: Settings › Appearance's font lists
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, d) => cb(ok(perm, d.requestingUrl || wc.getURL(), 'mediaTypes' in d && !!d.mediaTypes?.includes('video'))))
  session.defaultSession.setPermissionCheckHandler((wc, perm, _origin, d) => ok(perm, d.requestingUrl || wc?.getURL(), d.mediaType === 'video'))
  // Browsers: Chrome's user agent without Laki's and Electron's names (sites that turn away an app's web view)
  const b = session.fromPartition(BROWSER)
  b.on('will-download', (_e, item, wc) => {
    const g = wc && guests.get(wc)
    if (!g) return
    g.downloads++
    item.once('done', () => g.downloads--)
  })
  b.setUserAgent((chromeUA = b.getUserAgent().replace(/ (laki|Laki|Electron)\/\S+/g, '')))
  // Google's sign-in: Firefox's user agent in the requests too, and none of Chrome's client hints (googleSignIn)
  b.webRequest.onBeforeSendHeaders({ urls: ['https://accounts.google.com/*'] }, (d, cb) =>
    cb({ requestHeaders: { ...Object.fromEntries(Object.entries(d.requestHeaders).filter(([k]) => !/^sec-ch-ua/i.test(k))), 'User-Agent': FIREFOX } }),
  )
  // the sidebar's video: YouTube's embed plays only with a Referer, and an app:// page sends none (its Error 153);
  // the app's id, as YouTube asks of apps
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: ['https://www.youtube-nocookie.com/embed/*'] }, (d, cb) =>
    cb({ requestHeaders: { ...d.requestHeaders, Referer: d.requestHeaders.Referer || 'https://dev.laki.app/' } }),
  )
  // PR authors' pictures (Info.tsx Avatar): GitHub says 5 minutes, then each one is asked again (a failure then hid it);
  // kept a day instead. A picture, not an API call: no rate limit either way
  session.defaultSession.webRequest.onHeadersReceived({ urls: ['https://avatars.githubusercontent.com/*'] }, (d, cb) =>
    cb({ responseHeaders: { ...Object.fromEntries(Object.entries(d.responseHeaders ?? {}).filter(([k]) => k.toLowerCase() !== 'cache-control')), 'Cache-Control': ['public, max-age=86400'] } }),
  )
})

// S1: as the app: its token too (the user's), which only its windows get (conn)
const start = () =>
  ensureDaemon(
    {
      ELECTRON_RUN_AS_NODE: '1',
      LAKI_FROM_APP: '1',
      ...(dev ? { LAKI_DEV_ORIGIN: devOrigin, LAKI_DEV: '1' } : {}), // LAKI_DEV: the built daemon honors the origin (wsGuard.ts devOrigins)
    },
    true,
  )
// S9: a daemon from before app://laki (API 167, still running after an update) refuses the window's Origin, so the
// window never sees it's stale (App.tsx staleDaemon) to restart it: main does, once, as the window would (keep: the pty
// host's terminals go on). One the app before the update started refuses that shutdown (who's calling: this app's
// token isn't the one it was given), so it's stopped as the Restart button does (stopDaemon); without that the window
// stayed on the splash and Quit Laki Completely left the daemon running (0.49)
const ORIGIN_API = 167
let checked = false
async function daemon() {
  if (checked) return start()
  checked = true
  // a build with Laki Node: a daemon from before it (on the app's binary, its hooks on Laki Hook) too: conn.ts NODE_API
  return freshDaemon(start, helperBin(process.execPath, existsSync) !== process.execPath ? NODE_API : ORIGIN_API, appLog) // conn.ts: the decision and the stop, tested without the app
}
// S9: the built pages (out/renderer) on app://laki/, a file of that folder or a 404; other sessions (the preview,
// Browsers, the agent browser) have no app: scheme at all
function serveApp() {
  protocol.handle(APP_SCHEME, req => {
    const file = appFile(req.url, RENDERER)
    return file && statSync(file, { throwIfNoEntry: false })?.isFile() ? net.fetch(pathToFileURL(file).href) : new Response('not found', { status: 404 }) // a file: never a folder's listing
  })
}
// S9: localStorage (column widths, pins, review drafts, filters) moved from the file:// origin the window had to
// app://laki, once: read in a hidden window on an empty file:// page, written on one of app://laki's (a picture: no
// script of the app runs). A new install has nothing to move
let moving = false // its hidden window gone before the app's opens: no window-all-closed quit (Linux)
async function moveStorage() {
  const mark = join(app.getPath('userData'), 'storage-moved')
  if (dev || existsSync(mark)) return
  moving = true
  const blank = join(app.getPath('userData'), 'storage-moving.html')
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } })
  try {
    writeFileSync(blank, '<!doctype html>')
    await w.loadFile(blank)
    const items: [string, string][] = await w.webContents.executeJavaScript('Object.entries(localStorage)')
    if (items.length) {
      await w.loadURL(`${APP_ORIGIN}/icon-192.png`)
      const n: number = await w.webContents.executeJavaScript(`(items => { let n = 0; for (const [k, v] of items) if (localStorage.getItem(k) === null) localStorage.setItem(k, v), n++; return n })(${JSON.stringify(items)})`)
      appLog(`localStorage moved to ${APP_ORIGIN}: ${n} of ${items.length} items`)
    }
    writeFileSync(mark, '')
  } catch (e) {
    appLog(`localStorage not moved: ${(e as Error).message}`)
  } finally {
    w.destroy()
    rmSync(blank, { force: true })
    setTimeout(() => (moving = false), 1000)
  }
}

// where the window was left (window.json in userData): its bounds out of maximized and full screen, and whether it
// was either. Only when they're on a screen still there (a monitor unplugged: maximized again, as the first start)
const winFile = () => join(app.getPath('userData'), 'window.json')
// Linux: Laki's own head as the title bar (frame: false: its bars are the drag region, its three buttons: win-btn),
// unless Settings › Appearance's *Use the system's title bar* left this file (system-bar), read as the window is made:
// on the next start
const sysBarFile = () => join(app.getPath('userData'), 'system-title-bar')
const ownHead = () => !mac && !existsSync(sysBarFile())
type WinAt = { x: number; y: number; width: number; height: number; max?: boolean; full?: boolean; float?: boolean; light?: boolean }
let float = false // the Frosted design (glass IPC), kept beside the bounds: the first frame needs it, before the renderer has the settings
// T18: Frosted's traffic lights centered in the title row over the rail's card (LIGHTS_H tall: looks/frosted.css --lights-h,
// whose corner radius follows from it), the panel 8 in from the window's edge; else centered in the 40px sidebar header
const LIGHTS_H = 40
const lights = () => (float ? { x: 8 + 14, y: 8 + LIGHTS_H / 2 - 8 } : { x: 14, y: 13 }) // the buttons 16 tall: y 20
// T16: a window's color before its page draws (and under Reduce transparency): Laki's theme's dark or light (the glass
// IPC's, kept beside the bounds as float is), else the system's: never a dark flash in a light theme, nor a light one in a dark
let lightTheme: boolean | undefined
const winBg = () => ((lightTheme ?? !nativeTheme.shouldUseDarkColors) ? '#f4f4f6' : '#0e1014')
function winAt(): WinAt | null {
  try {
    const w: WinAt = JSON.parse(readFileSync(winFile(), 'utf8'))
    const a = screen.getDisplayMatching(w).workArea
    const over = Math.min(w.x + w.width, a.x + a.width) - Math.max(w.x, a.x) >= 100 && Math.min(w.y + w.height, a.y + a.height) - Math.max(w.y, a.y) >= 50
    return [w.x, w.y, w.width, w.height].every(Number.isFinite) && over ? { ...w, width: Math.min(w.width, a.width), height: Math.min(w.height, a.height) } : null // from a bigger screen: no larger than this one
  } catch {
    return null
  }
}
let winSave: ReturnType<typeof setTimeout> | undefined
const saveWin = () => {
  clearTimeout(winSave)
  if (!win || win.isDestroyed() || win.isMinimized()) return
  try {
    writeAtomic(winFile(), JSON.stringify({ ...win.getNormalBounds(), max: win.isMaximized(), full: focusFull ?? win.isFullScreen(), float, light: lightTheme }), 0o600)
  } catch {}
}
const keepWin = () => (clearTimeout(winSave), (winSave = setTimeout(saveWin, 500))) // a drag's moves: once it rests

// the app window's options (create's, and File › New Window's: moreWin)
const winOpts = (own: boolean): Electron.BrowserWindowConstructorOptions => ({
    width: 1440,
    height: 900,
    minWidth: 700,
    minHeight: 400,
    backgroundColor: winBg(),
    visualEffectState: 'followWindow', // as macOS's own windows: its material goes inactive with the window (the floating panels' stay active)
    // a see-through window from the start (macOS: the `glass` IPC's blur comes later, with a clear background): an opaque
    // one never clears what it drew where the page is see-through, so the sidebar kept copies of its earlier rows and of
    // the page that was over it, a translucent tint redrawn piled up to solid, and a view transition's fade took the
    // desktop behind the sidebar and the rail with it (seen only on the real screen: Chromium's own frames are right)
    ...(mac && { transparent: true }),
    ...(mac ? { titleBarStyle: 'hiddenInset', trafficLightPosition: lights(), tabbingIdentifier: 'laki-main' /* Window › Merge All Windows: its windows as tabs of one */ } : { autoHideMenuBar: true, ...(own && { frame: false }) }), // Alt shows the menu (the system's bar)
    show: false, // shown once ready: where it was left (winAt), else maximized
    webPreferences: {
      preload: fileURLToPath(new URL('../preload/index.cjs', import.meta.url)),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: true, // the preview pane; will-attach-webview locks it down
      additionalArguments: [...(own ? ['--laki-own-head'] : []), ...(glassNative() ? ['--laki-native-glass'] : [])], // the preload's winBtn: the renderer draws the buttons; nativeGlass: html.mac26-glass
    },
  })
// what an app window's page may do: a site or a mail link out to their apps, nothing opened or navigated in it
function pageOnly(w: BrowserWindow) {
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (typeof url === 'string' && /^(https?:\/\/|mailto:)/i.test(url)) shell.openExternal(url) // a site, or a mail to write (widgets' links)
    return { action: 'deny' }
  })
  w.webContents.on('will-navigate', e => e.preventDefault())
  textMenu(w.webContents)
  // a trackpad's swipe (macOS: Swipe between pages, three fingers): left is back, right forward, as ⌘[ and ⌘] (App's)
  if (process.platform === 'darwin') w.on('swipe', (_e, dir: string) => (dir === 'left' || dir === 'right') && w.webContents.send('swipe', dir))
}
// Labs' New Window (settings.newWindow, File › New Window, ⌥⌘N: the newWin IPC from App): another app window, the same
// page, options and preload, its own selection (App's state); closing it only closes it (never hides or quits), and
// what only one window can do stays the first window's: its place (window.json), the Dock's count and the menu bar's
// (badge), floated tabs, the side panel's window and the agent browser (and its page alone makes the notifications, so
// each is made once). A notification's tab and a laki:// link go to the window showing that tab or workspace, else the
// one in front last (routed: guards.ts chooseWindow); Laki forward with neither is the first. ponytail: a tab shown
// in both has one size (the last to fit it), and the glass IPC's traffic lights follow the last window's look
export const moreWins = new Set<BrowserWindow>()
// each app window's selection (its renderer's win-sel) and when it was last in front: show's and openLink's routing
const sels = new Map<BrowserWindow, { tab?: string; ws?: string; focused?: number }>()
const seen = (w: BrowserWindow) => void w.on('focus', () => sels.set(w, { ...sels.get(w), focused: Date.now() })).on('closed', () => sels.delete(w))
ipcMain.on('win-sel', (e, tab: unknown, ws: unknown) => {
  const w = appWin(e) ? BrowserWindow.fromWebContents(e.sender) : null
  if (w) sels.set(w, { ...sels.get(w), tab: typeof tab === 'string' ? tab : undefined, ws: typeof ws === 'string' ? ws : undefined })
})
// the window a tab or a workspace goes to (guards.ts chooseWindow); the first while it's the only one
function routed(to: { tab?: string; ws?: string }): BrowserWindow | null {
  const all = [win, ...moreWins].filter((w): w is BrowserWindow => !!w && !w.isDestroyed())
  const id = chooseWindow(all.map(w => ({ id: w.id, ...sels.get(w) })), to, win?.id ?? -1)
  return all.find(w => w.id === id) ?? win
}
// a window to the front: back from the Dock first
const front = (w: BrowserWindow) => (w.isMinimized() && w.restore(), w.show(), w.focus())
export const isMore = (s: Electron.WebContents) => [...moreWins].some(w => !w.isDestroyed() && w.webContents === s)
// an app window's own call (the first window's or a New Window's), for what acts on that window or the clipboard
export const appWin = (e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) => (!!win && e.sender === win.webContents) || isMore(e.sender)
export function moreWin() {
  const own = ownHead()
  const at = win && !win.isDestroyed() ? win.getBounds() : undefined
  const w = new BrowserWindow({ ...winOpts(own), ...(at && { x: at.x + 28, y: at.y + 28, width: at.width, height: at.height }) })
  moreWins.add(w)
  seen(w)
  if (own) for (const e of ['maximize', 'unmaximize'] as const) w.on(e as 'maximize', () => w.webContents.send('win-maxed', w.isMaximized()))
  w.once('ready-to-show', () => w.show())
  pageOnly(w)
  w.on('closed', () => moreWins.delete(w))
  void w.loadURL(pageURL('index.html'))
  return w
}

function create(hidden = false) {
  const at = winAt()
  const own = ownHead()
  float = !!at?.float
  lightTheme = typeof at?.light === 'boolean' ? at.light : undefined
  win = new BrowserWindow({ ...winOpts(own), ...(at && { x: at.x, y: at.y, width: at.width, height: at.height }) })
  seen(win)
  if (own) for (const e of ['maximize', 'unmaximize'] as const) win.on(e as 'maximize', () => win?.webContents.send('win-maxed', win.isMaximized())) // its middle button's look
  win.once('ready-to-show', () => {
    const place = () => (!at || at.max ? win?.maximize() : undefined, at?.full && win?.setFullScreen(true)) // either shows it
    if (hidden) return void win?.once('show', place) // opened at login: made, not shown (the Dock icon or the menu bar's Open shows it), placed then
    place()
    win?.show()
  })
  for (const e of ['resize', 'move', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen'] as const) win.on(e as 'resize', keepWin)
  pageOnly(win)
  // its renderer crashed or was killed (not a quit): loaded again; one that keeps dying (guards.ts afterGone, R197): a plain
  // page that says so, tried again in a minute, then every 5, told once when nobody sees the window
  let spell: GoneSpell = { n: 0 }
  let loaded = Date.now() // when the app's page was last loaded
  let ours = 0 // the hang below crashed it: loaded again there
  let again: NodeJS.Timeout | undefined
  let why = ''
  const comeBack = () => {
    clearTimeout(again), (again = undefined)
    if (quitting || !win || win.isDestroyed()) return
    loaded = Date.now()
    win.loadURL(pageURL('index.html'))
  }
  win.on('closed', () => clearTimeout(again))
  win.webContents.on('will-navigate', (_e, url) => (url === STOPPED.reload && again ? comeBack() : url === STOPPED.copy && again && clipboard.writeText(why))) // the plain page's links (pageOnly lets none go)
  win.webContents.on('render-process-gone', (_, d) => {
    appLog(`the window's renderer is gone (${d.reason}, ${d.exitCode})`)
    if (quitting || d.reason === 'clean-exit' || !win || win.isDestroyed()) return
    if (Date.now() - ours < 10_000) return void (ours = 0)
    const step = afterGone(spell, Date.now() - loaded, !win.isVisible() && !quietOn()) // in Quiet: not told yet, so told once it's over
    spell = step.spell
    if (!step.page) return (loaded = Date.now()), win.webContents.reload()
    const next = new Date(Date.now() + step.wait).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    why = `${app.name} ${app.getVersion()}, ${process.platform} ${process.getSystemVersion()}: the window's page ended ${spell.n} times (${d.reason}, exit code ${d.exitCode})`
    appLog(`the window keeps dying: ${why}; memory: ${app.getAppMetrics().map(p => `${p.type} ${Math.round(p.memory.workingSetSize / 1024)} MB`).join(', ')}; tried again in ${step.wait / 1000} s`)
    clearTimeout(again)
    again = setTimeout(comeBack, step.wait)
    void win.loadURL(stoppedPage({ why, next })).catch(e => appLog(`its plain page: ${(e as Error).message}`))
    if (!step.tell) return
    const n = new Notification({ title: "Laki's window keeps stopping", body: `Your agents keep running, but nothing tells you about them until it's back. Laki tries again at ${next}.` })
    n.on('click', () => show())
    n.show()
  })
  // R2: a hung renderer (not gone: no event above). After 10 s of it, asked once: wait on, or load the window again.
  // Agents are the daemon's: they keep running either way
  let hung: NodeJS.Timeout | undefined
  win.on('unresponsive', () => {
    appLog("the window isn't responding")
    hung ??= setTimeout(async () => {
      hung = undefined
      if (!win || win.isDestroyed()) return
      const r = await dialog.showMessageBox(win, { type: 'warning', message: "The window isn't responding", detail: 'Your agents keep running in the background. Reload restarts only this window.', buttons: ['Wait', 'Reload'], defaultId: 0, cancelId: 0 })
      if (r.response !== 1 || !win || win.isDestroyed()) return
      appLog('the window reloaded after a hang')
      ours = loaded = Date.now() // not the crash handler's reload as well
      win.webContents.forcefullyCrashRenderer() // a hung page takes no reload
      win.webContents.reload()
    }, 10_000)
  })
  win.on('responsive', () => (clearTimeout(hung), (hung = undefined)))
  // closing hides: the renderer keeps posting notifications for agents while the app runs windowless
  win.on('close', e => {
    saveWin() // a move just before quitting isn't lost to the timer
    if (quitting || !mac) return
    e.preventDefault()
    win?.hide()
  })
  win.on('closed', () => ((win = null), (focusFull = null), (linkReady = shotReady = foldersReady = false), badgeClear())) // the count came from the window
  win.webContents.on('did-start-navigation', e => {
    if (!e.isMainFrame || e.isSameDocument) return
    linkReady = shotReady = foldersReady = false // a reload: links wait for the new page
    if (focusFull !== null) win?.setFullScreen(focusFull) // and comes back out of full-screen mode, as it was before
    focusFull = null
  })
  win.webContents.on('did-finish-load', () => {
    if (pendingTab) win?.webContents.send('focus-tab', pendingTab)
    pendingTab = null
    // --laki-capture=<file.png>: a screenshot of the window 3s after load (checks a build without screen access)
    if (capture) setTimeout(async () => win && writeFileSync(capture, (await win.webContents.capturePage()).toPNG()), 3000)
    if (smoke && !smoked) (smoked = true), setTimeout(() => win && void uiSmoke(win, smoke), 1500) // once: the walk reloads the window itself (whats-new-once), and a second walk beside the first wrote over its result
  })
  win.loadURL(pageURL('index.html'))
}

// an achievement only main sees (shared/achievements.ts): App's earn, as for a call
export const earn = (id: 'hotkey' | 'bubble') => win?.webContents.send('earn', id)

// Laki to the front: the first window; with a tab (a notification's, a bubble's, the menu bar's), the window routed
// shows it (one with it selected, else the one in front last: a New Window's too)
export function show(tab?: string, panel?: 'changes', file?: string /* one of the changes (U44) */) {
  if (tab?.startsWith(BOT_TO)) return openLink(`laki://bots/${encodeURIComponent(tab.slice(BOT_TO.length))}`) // B38: a bot that asks: its chat
  const click = !!tab?.startsWith(CLICK) // U138: the first window keeps those (it alone notifies): gone with it, just Laki
  if (!win) {
    pendingTab = click ? null : (tab ?? null)
    create()
    return
  }
  const w = (tab && !click && routed({ tab })) || win
  front(w)
  if (tab) w.webContents.send('focus-tab', tab, panel, file)
}

// the global hotkey (Settings › General, ui.tsx keyLabel's text: ⌃⌥⌘L; '' none): Laki forward from any app. False:
// another app (or macOS) has those keys
const ACCEL_KEYS: Record<string, string> = { Space: 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Enter: 'Return', '+': 'Plus' }
export const COMBO = /^(⌃?)(⌥?)(⇧?)(⌘?)(.+)$/
export const accel = (m: RegExpExecArray, cmd = mac ? 'Command' : 'Super') => [m[1] && 'Control', m[2] && 'Alt', m[3] && 'Shift', m[4] && cmd, ACCEL_KEYS[m[5]] ?? m[5]].filter(Boolean).join('+')
function accelOf(label: string) {
  const m = COMBO.exec(label)
  const mods = [m?.[1], m?.[2], m?.[4]].filter(Boolean).length
  // a key with one of ⌃ ⌥ ⌘ (⌘K, ⌥A) would be taken from every app: two of them, or one with Space or an F key
  if (!m || !mods || (mods < 2 && !/^(Space|F\d{1,2})$/.test(m[5]))) return ''
  return accel(m)
}
type Key = 'open' | 'shot' | 'quick' | 'inbox' | 'tell' | 'talk' | 'allow' | 'deny' // allow, deny: the newest ask answered (hotAnswer); open: Laki forward; shot: Screenshot to Laki AI (shotAsk); quick: the quick bar (Q1); tell: show and tell (Q7, tellShot); talk: the talk pill (Q2, talk)
export const keys: Record<Key, string> = { open: '', shot: '', quick: '', inbox: '', tell: '', talk: '', allow: '', deny: '' } // what each holds
const wants: Record<Key, [string, () => void]> = { open: ['', show], shot: ['', show], quick: ['', show], inbox: ['', show], tell: ['', show], talk: ['', show], allow: ['', show], deny: ['', show] } // what each asked for
export let shotOn = false // Screenshot to Laki AI is on (Settings › General): the menu bar has it too
function grab(which: Key) {
  const [a, fn] = wants[which]
  if (a === keys[which]) return
  if (keys[which]) globalShortcut.unregister(keys[which])
  keys[which] = ''
  try {
    if (a && !Object.values(keys).includes(a) && globalShortcut.register(a, fn)) keys[which] = a // never both on the same keys
  } catch {} // keys Electron can't name
}
function bindKey(which: Key, label: unknown, fn: () => void) {
  const a = typeof label === 'string' ? accelOf(label) : ''
  wants[which] = [a, fn]
  grab(which)
  for (const k of Object.keys(keys) as Key[]) if (k !== which) grab(k) // the keys another one asked for may be free now
  trayMenu() // its items show the keys
  return a ? keys[which] === a : !label // false: another app (or the other hotkey) has them, or they can't be a global hotkey
}
ipcMain.handle('hotkey', (e, label: unknown) => from(e) && bindKey('open', label, () => (app.focus({ steal: true }), show(), earn('hotkey'))))
// Screenshot to Laki AI's keys ('' none); false: it's off (no menu bar item either)
ipcMain.handle('shot-hotkey', (e, label: unknown) => from(e) && ((shotOn = label !== false), bindKey('shot', shotOn ? label : '', shotAsk)))
// Q1: the quick bar's keys ('' none: off until set, Settings › Keys)
ipcMain.handle('quick-hotkey', (e, label: unknown) => from(e) && bindKey('quick', label, () => quickWin()))
// U192: the menu bar's Inbox's keys ('' none: off until set, Settings › General): again, it closes
ipcMain.handle('inbox-hotkey', (e, label: unknown) => from(e) && mac && bindKey('inbox', label, () => inboxOpen()))
// Q7: show and tell's keys ('' none: off until set, Settings › General)
ipcMain.handle('tell-hotkey', (e, label: unknown) => from(e) && bindKey('tell', label, () => tellShot()))
// Q2: the talk key ('' none: off until set, Settings › Voice): the pill at the pointer, recording; again: it sends
ipcMain.handle('talk-hotkey', (e, label: unknown) => from(e) && bindKey('talk', label, () => talk()))
// Allow / Deny the newest ask from any app ('' none: off until set, Settings › General)
ipcMain.handle('answer-hotkey', (e, which: unknown, label: unknown) => from(e) && (which === 'allow' || which === 'deny') && bindKey(which, label, () => void hotAnswer(which === 'allow')))
// the newest waiting ask (by when it began waiting, as Needs you dates them), as a card on screen for HOT_MS with what
// will be answered; Esc meanwhile (a global Esc while it shows) cancels; then the cards' answer (first option: allow,
// last: deny). shared/ask.ts hotkeyAnswer refuses what only Laki's window answers (a risky or chained command, a
// question, a plan, a secret, a private workspace's in Recording mode): its card says so, nothing sent
const HOT_MS = 600
const HOT = 'hotkey:answer'
let hotGo: { t: NodeJS.Timeout } | null = null
let hotLook = false // a press reading the state: another meanwhile is dropped (both would answer, then cancel each other)
const hotDone = () => (hotGo && clearTimeout(hotGo.t), (hotGo = null), globalShortcut.isRegistered('Escape') && globalShortcut.unregister('Escape'))
async function hotAnswer(allow: boolean) {
  if (hotGo || hotLook) return // one at a time
  hotLook = true
  const v = await rpc<View>('state').catch(() => null)
  hotLook = false // from here to hotGo, nothing waits
  if (!v) return
  const t = v.tabs.filter(x => x.status === 'waiting' && x.ask).sort((a, b) => (b.needAt ?? 0) - (a.needAt ?? 0))[0]
  const at = Date.now()
  const mine = (c: Card) => c.key === HOT && c.at === at // this press's card (a later press's replaces it)
  const card = (c: Partial<Card>, ms: number) => (addCard({ key: HOT, tab: '', ask: false, tone: 'info', at, title: '', body: '', actions: [], ...c }), setTimeout(() => dropCards(x => !mine(x)), ms))
  if (!t) return card({ title: 'Nothing is waiting' }, 1500)
  const hidden = !veiled(v).tabs.some(x => x.id === t.id)
  const r = hotkeyAnswer(t, hidden)
  const w = v.workspaces.find(x => x.id === t.workspace)
  const line = `${t.ask!.tool ?? ''}${t.ask!.what ? `: ${t.ask!.what.split('\n')[0].slice(0, 160)}` : t.ask!.question ? `: ${t.ask!.question.split('\n')[0].slice(0, 160)}` : ''}`
  // S60: a rule for the night holds it: the Allow key answers nothing, its card says why (a click opens it in Laki)
  if (allow && t.ask!.guard && !hidden) return card({ tab: t.id, tone: 'ask', title: `${w?.name ?? t.workspace} · ${t.name}`, body: `Held by your rule until ${hhmm(t.ask!.guard.until)}: answer it in Laki.\n${line}` }, 5000)
  if (r !== 'allow') return card(hidden ? { title: 'An agent is waiting', body: 'Open Laki to answer this one' } : { tab: t.id, tone: 'ask', title: `${w?.name ?? t.workspace} · ${t.name}`, body: `Open Laki to answer this one (${r.slice(7)}).\n${line}` }, 4000)
  const opt = bulkPick(t.ask!, allow)! // hotkeyAnswer's allow: a plain yes … no, never a standing permission
  addCard({ key: HOT, tab: t.id, ask: false, tone: 'ask', at, title: `${allow ? 'Allow' : 'Deny'}: ${w?.name ?? t.workspace} · ${t.name}`, body: `${line}\nEsc: don't`, actions: [] })
  try {
    globalShortcut.register('Escape', () => (hotDone(), dropCards(c => !mine(c))))
  } catch {} // another app holds Esc: the card's own Esc then
  hotGo = {
    t: setTimeout(() => {
      hotDone()
      if (!cards.some(mine)) return // its × meanwhile: not answered
      rpc('answer', { tab: t.id, n: opt.n, label: opt.label }).then(
        () => dropCards(c => !mine(c)),
        (err: Error) => (c => c && ((c.error = `${err.message}: open its tab`), sendCards()))(cards.find(mine)),
      )
    }, HOT_MS),
  }
}
app.on('will-quit', () => (globalShortcut.unregisterAll(), haptics?.stdin?.end()))
// the trackpad's taps (native/laki-haptic.swift, after-pack.cjs beside the app's binary): one helper, started on the
// first tap and kept till Laki quits (no start per tap), a word a line on its stdin. None (Linux, a dev run, a build
// without swiftc): nothing, quietly. Settings › Layout › Haptics is the renderer's (haptic.ts)
const hapticAt = join(dirname(process.execPath), 'laki-haptic')
let haptics: ChildProcess | null = null
ipcMain.on('haptic', (e, kind: unknown) => {
  const k = from(e) ? hapticOf(kind, { mac, bin: existsSync(hapticAt) ? hapticAt : undefined }) : undefined
  if (!k) return
  if (!haptics) {
    const p = (haptics = spawn(hapticAt, [], { stdio: ['pipe', 'ignore', 'ignore'] }))
    const gone = () => haptics === p && (haptics = null) // ended, crashed (a signal) or never started: the next tap starts another
    p.on('error', gone).on('exit', gone)
    p.stdin?.on('error', () => {}) // gone meanwhile: its exit clears it
  }
  haptics.stdin?.write(`${k}\n`)
})

// updates (./update.ts): its state to the app window as it changes. Installing quits for good: quitAndInstall emits
// autoUpdater's before-quit-for-update, not app's before-quit, ahead of closing the windows, whose close would only hide them
export const updates = updater(s => win?.webContents.send('update', s))
autoUpdater.on('before-quit-for-update', () => (quitting = true))
app.on('browser-window-focus', () => updates.replaced()) // #7: a bundle copied over this one
ipcMain.handle('update', (e, op: unknown) =>
  !from(e) ? null : op === 'check' ? updates.check() : op === 'download' ? updates.download() : op === 'install' ? updates.install() : op === 'skip' ? updates.skip() : op === 'pass' ? updates.pass() : op === 'unpass' ? updates.pass(false) : updates.state(),
)
// #2: another browser's sign-ins (cookies.ts) into Laki's Browsers, the Preview, or both; the app window only (Settings ›
// Browsers, a Browser page's ⋯, laki browser import once you said yes). The agent browser keeps none (S12: localhost,
// in memory). The count back, never a cookie
ipcMain.handle('cookie-browsers', e => (from(e) && mac ? browsersFound() : []))
ipcMain.handle('cookie-import', async (e, o: { from?: unknown; profile?: unknown; sites?: unknown; to?: unknown }) => {
  if (!from(e)) return null
  if (!mac) throw new Error('Importing sign-ins is for a Mac')
  if (typeof o?.from !== 'string' || (o.profile !== undefined && typeof o.profile !== 'string') || (o.sites !== undefined && !(Array.isArray(o.sites) && o.sites.every(s => typeof s === 'string')))) throw new Error('Import from which browser?')
  const to = o.to === 'preview' ? [PREVIEW] : o.to === 'both' ? [BROWSER, PREVIEW] : [BROWSER]
  const { cookies, google } = await cookiesOf({ from: o.from, profile: o.profile as string | undefined, sites: o.sites as string[] | undefined })
  const failed = new Set<number>() // a cookie refused in either: once
  const sites = new Set<string>()
  for (const p of to)
    for (const [i, c] of cookies.entries())
      await session.fromPartition(p).cookies.set(electronCookie(c)).then(() => sites.add(c.domain.replace(/^(\.|www\.)/, '')), () => failed.add(i))
  for (const p of to) await session.fromPartition(p).cookies.flushStore()
  return { cookies: cookies.length, sites: sites.size, google, failed: failed.size }
})
// Settings' Check for updates and Update delay (days)
// #G1: Go back to the kept version (back.ts): its checks, the swap, a relaunch; '' when it went, else why not
ipcMain.handle('update-back', async e => (backAsk(sender(e), !!win && e.sender === win.webContents, devOrigin) ? updates.back() : 'Only the app window can do that'))
ipcMain.on('update-auto', (e, on: unknown, days: unknown, proxy: unknown) => from(e) && updates.auto(on === true, typeof days === 'number' && days > 0 && days <= 365 ? days : 0, typeof proxy === 'string' ? proxy.slice(0, 2000) : ''))

// the stale-daemon bar's Restart when the daemon refuses this window's shutdown: one another Laki started (another
// bundle's path: appPair gives the app's token to its own binary only, S1), so it can't tell this app is the user's.
// This app asks it to stop as any of the user's processes can (SIGTERM: its own shutdown), then starts one from this
// bundle. Only daemon.json's pid, and only while that pid is a Laki daemon
const running = pidRunning // conn.ts' stopDaemon: a Laki daemon stopped by SIGTERM (the Restart button's, a daemon from before an update, Quit Laki Completely's)
ipcMain.handle('daemon-restart', async (e, hung?: unknown) => {
  if (!from(e) || quitting) return false
  const pid = daemonInfo()?.pid
  if (!pid || !(await stopDaemon(pid, hung === true))) return false
  await daemon()
  return true
})
// a hung daemon: pinged every 5 s while a window is open (2 s to answer: any answer counts, a refusal too); 3 misses in
// a row tell the window (daemon-hung, again each miss after: a reloaded page hears it), the next answer clears it. No
// restart of its own: the window's Restart is a click. None while no daemon runs (gone isn't hung: the window reconnects)
let pings = { misses: 0, hung: false }
let pinging = false
let hiddenPingAt = 0
setInterval(async () => {
  if (pinging || !win || win.isDestroyed() || quitting) return
  if (!win.isVisible() && !pings.hung && Date.now() - hiddenPingAt < 30_000) return
  pinging = true
  hiddenPingAt = Date.now()
  try {
    const info = daemonInfo()
    const answered = !info || !pidRunning(info.pid) || (await fetch(`http://127.0.0.1:${info.port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${info.token}` }, body: JSON.stringify({ method: 'ping', params: {} }), signal: AbortSignal.timeout(2000) }).then(r => (void r.body?.cancel().catch(() => {}), true), () => false))
    const next = pingStep(pings.misses, answered)
    if (next.hung || pings.hung) win?.webContents.send('daemon-hung', next.hung)
    if (next.hung && !pings.hung) appLog(`the daemon (pid ${info?.pid}) hasn't answered ${next.misses} pings in a row`)
    pings = next
  } finally {
    pinging = false
  }
}, 5000).unref()
ipcMain.handle('conn', async e => {
  if (!fromTokenPage(sender(e), devOrigin)) throw new Error('not the app') // the token: index.html's pages only (S9: not a card's, the bubbles' or the editor's)
  if (quitting) throw new Error('quitting') // after Quit Completely: no new daemon
  const { port, token } = await daemon()
  backTidy() // Go back's old bundle, now that this one's daemon runs (back.ts)
  // another Laki's daemon (appPair: its token only to its own app's binary) won't take this window: the splash's Restart
  const refused = !appToken() && /only Laki's app gets its token/.test(pairRefused()) ? 'it was started by another copy of Laki' : undefined
  return { port, token: appToken() ?? token, ...(refused && { refused }) } // S1: the app's; daemon.json's only when it couldn't be had (its calls that ask who are refused)
})

// a page's title for its own window only (the one its webContents is in), cleaned again here (shared/title.ts); the
// hidden title bar stays hidden: it's for Mission Control, the Window menu, Stage Manager, screen-share pickers and
// Linux's system title bar
// macOS: doc's folder as the window's represented file (the title bar is hidden: no proxy icon to click) and its uncommitted changes as the close
// button's dot, only a local folder that's there (a page, a host's workspace: none)
const winTitles = new WeakMap<BrowserWindow, { title: string; path: string; dirty: boolean }>()
ipcMain.on('win-title', (e, text: unknown, hide: unknown, doc: unknown) => {
  if (!fromApp(e)) return
  const w = BrowserWindow.fromWebContents(e.sender)
  if (!w || w.isDestroyed()) return
  const title = titleOf(text, Array.isArray(hide) ? hide.filter((x): x is string => typeof x === 'string').slice(0, 200) : [])
  const prev = winTitles.get(w)
  if (prev?.title !== title) w.setTitle(title)
  if (!mac) return void winTitles.set(w, { title, path: '', dirty: false })
  const d = doc && typeof doc === 'object' ? (doc as { path?: unknown; dirty?: unknown }) : {}
  const dirOk = (p: string) => {
    try {
      return !!statSync(p, { throwIfNoEntry: false })?.isDirectory()
    } catch {
      return false // EACCES, ENOTDIR: none, never the last one's
    }
  }
  const path = typeof d.path === 'string' && d.path.length < 4096 && isAbsolute(d.path) && dirOk(d.path) ? d.path : '' // looked at each time: a folder made or removed since
  const dirty = !!path && d.dirty === true
  if (prev?.path !== path) w.setRepresentedFilename(path)
  if (prev?.dirty !== dirty) w.setDocumentEdited(dirty)
  winTitles.set(w, { title, path, dirty })
})

// the daemon's Keychain values wrapped (keychain.ts, through the app window's socket): Electron's safeStorage, whose key
// is the app's own Keychain item (a program other than Laki reading it is asked about: a plain `security` call from an
// agent's tab gets the wrapped value, not the secret). Only a Developer ID build (update.ts' signed: an ad-hoc one's
// signature changes with each build, and the Keychain would ask every time) and only the app's main window. base64.
// Asked only once the daemon says it keeps values in the Keychain (its default data folder: never a test world's), only
// with HOME the user's own (another has no login keychain: macOS would put up a dialog), and through the async calls,
// so main never waits on the Keychain
let wrapOk: Promise<boolean> | undefined
const canWrap = () => (wrapOk ??= homedir() !== userInfo().homedir ? Promise.resolve(false) : signed().then(s => s && safeStorage.isAsyncEncryptionAvailable(), () => false))
ipcMain.handle('kc-wrap-ok', e => fromApp(e) && !!win && e.sender === win.webContents && canWrap())
ipcMain.handle('kc-wrap', async (e, op: unknown, value: unknown) => {
  if (!fromApp(e) || !win || e.sender !== win.webContents || typeof value !== 'string' || !(await canWrap())) return null
  try {
    return op === 'wrap' ? (await safeStorage.encryptStringAsync(value)).toString('base64') : op === 'unwrap' ? (await safeStorage.decryptStringAsync(Buffer.from(value, 'base64'))).result : null
  } catch {
    return null // not ours (another app's key, a broken value): the daemon keeps it as it is
  }
})

// Touch ID (shared/confirm.ts, Settings › General): the app window asks for one of CONFIRM's actions; main prompts with
// that action's words and, once it passes, has the daemon mint a ticket for it (main's own call: the daemon checks its
// process, appPeer), which the window's call carries. null: no Touch ID here, cancelled, or failed
const touchCan = () => mac && systemPreferences.canPromptTouchID()
ipcMain.handle('touch-id', async e => fromApp(e) && !!win && e.sender === win.webContents && touchCan() && !!(await rpc<{ caps?: string[] }>('ping', { caps: true }).catch(() => undefined))?.caps?.includes('touch.id')) // and a daemon that holds the calls (API 184)
let touchOpen = false // its prompt is up: a drop on the menu bar's item waits (Q12)
ipcMain.handle('confirm', async (e, what: unknown) => {
  if (!confirmAsk(sender(e), !!win && e.sender === win.webContents, what, devOrigin) || !touchCan()) return null
  try {
    touchOpen = true
    await systemPreferences.promptTouchID(CONFIRM[what as ConfirmWhat])
  } catch {
    return null
  } finally {
    touchOpen = false
  }
  return (await rpc<{ ticket: string }>('ticketMint', { what }).catch(() => null))?.ticket ?? null
})
ipcMain.handle('pick-folder', async e => {
  if (!from(e)) return null
  const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender) ?? win!, { properties: ['openDirectory', 'createDirectory'] }) // createDirectory: macOS's New Folder button
  return r.canceled ? null : r.filePaths[0]
})
// macOS dictation, as Edit › Start Dictation does; its language and microphone are in System Settings
ipcMain.on('dictate', e => from(e, 'new', 'ai', 'bot', 'voice') && Menu.sendActionToFirstResponder('startDictation:'))
ipcMain.on('dictation-settings', e => from(e, 'new', 'ai', 'bot') && shell.openExternal('x-apple.systempreferences:com.apple.Keyboard-Settings.extension'))
// Full screen (⌘⇧⏎, the tab bar's ⤢): the tab's content alone in the window, the window full screen too; off: full
// screen only if it was before. focusFull: that, while it's on (what the window's saved state keeps)
let focusFull: boolean | null = null
ipcMain.on('full-screen', (e, on: boolean) => {
  if (!win || e.sender !== win.webContents) return
  if (on && focusFull === null) focusFull = win.isFullScreen()
  win.setFullScreen(on || !!focusFull)
  if (!on) focusFull = null
})
// macOS 26's Liquid Glass (guards.ts nativeGlass): GLASS_API says the material is there. Electron 45 has none of its own
// (no vibrancy type for it), so V1's addon (native/laki-glass.mm, built by after-pack.cjs into Resources/native) puts an
// NSGlassEffectView under the window: loaded only in the packaged app on Darwin 25+; none (a dev run, a build without a
// macOS 26 SDK, macOS 15 and older, Linux): GLASS_API false, the vibrancy below as before.
// V15: the main window, New Windows, the side panel and panelWin's glassy panels (floater.ts' keep their vibrancy, popGlass)
type GlassAddon = { available: () => boolean; attach: (handle: Buffer, style: string, radius?: number) => { ok: boolean; cornerRadius?: number }; detach: (handle: Buffer) => boolean }
const glassAddon = ((): GlassAddon | undefined => {
  if (!mac || !app.isPackaged || (Number.parseInt(release(), 10) || 0) < 25) return undefined
  try {
    return createRequire(import.meta.url)(join(process.resourcesPath, 'native/laki-glass.node')) as GlassAddon
  } catch (e) {
    return void appLog(`Laki Glass not loaded: ${(e as Error).message}`)
  }
})()
const GLASS_API = !!glassAddon?.available()
const glassNative = () => nativeGlass({ platform: process.platform, release: release(), reduced: nativeTheme.prefersReducedTransparency, api: GLASS_API })
// V15: each window's glass as last asked (the glass IPC's; a panel's own material), applied again as Reduce transparency
// (solid at once), the accent (Tinted's tint) or full screen (square corners) change: guards.ts glassPlan
type GlassOpts = { on: boolean; side?: boolean; panel?: 'sidebar' | 'popover' }
const glassOpts = new WeakMap<BrowserWindow, GlassOpts>()
let glassLevel: unknown // Glass › Strength, the app window's: the panels' too
function applyGlass(w: BrowserWindow) {
  const o = glassOpts.get(w)
  if (!o || w.isDestroyed()) return
  const p = glassPlan({ ...o, level: glassLevel, native: !!glassAddon && glassNative(), reduced: nativeTheme.prefersReducedTransparency, full: w.isFullScreen() })
  const h = w.getNativeWindowHandle()
  const g = !p.solid && p.glass && glassAddon ? glassAddon.attach(h, p.glass, p.radius) : undefined
  if (glassAddon && !g?.ok) glassAddon.detach(h)
  if (!o.panel) w.webContents.send('glass-r', g?.ok ? (g.cornerRadius ?? null) : null) // none: frosted.css' own
  w.setVibrancy(p.solid || g?.ok ? null : (p.vibrancy ?? null))
  w.setBackgroundColor(p.solid ? winBg() : '#00000000')
}
function trackGlass(w: BrowserWindow, o: GlassOpts) {
  if (!glassOpts.has(w)) for (const ev of ['enter-full-screen', 'leave-full-screen'] as const) w.on(ev as 'enter-full-screen', () => applyGlass(w))
  glassOpts.set(w, o)
}
const glassAgain = () => {
  for (const w of BrowserWindow.getAllWindows()) applyGlass(w)
}
// U147: a screen reader on (VoiceOver), for the terminals' Screen reader: Auto
ipcMain.handle('screen-reader', () => app.accessibilitySupportEnabled === true)
app.on('accessibility-support-changed', (_e, on) => BrowserWindow.getAllWindows().forEach(w => w.webContents.send('screen-reader', on)))
let reducedWas = nativeTheme.prefersReducedTransparency
let darkWas = nativeTheme.shouldUseDarkColors // V18: Tinted's tint is lighter in Light: set again as Dark Mode flips (sunset's too)
nativeTheme.on('updated', () => (reducedWas !== nativeTheme.prefersReducedTransparency || darkWas !== nativeTheme.shouldUseDarkColors) && ((reducedWas = nativeTheme.prefersReducedTransparency), (darkWas = nativeTheme.shouldUseDarkColors), glassAgain()))
if (mac) systemPreferences.subscribeWorkspaceNotification('NSWorkspaceAccessibilityDisplayOptionsDidChangeNotification', glassAgain) // Reduce transparency, whichever says it first
// Glass (Settings › Appearance): macOS's blur behind the page, whose backgrounds go see-through; the translucent
// sidebar's (side): the sidebar material under the sidebar and the rail, the main area a card over it
// the title bar's empty room double clicked (the tab bar's, a page's head): what macOS's setting says, as a native title bar does
ipcMain.on('titlebar-dblclick', e => {
  const w = from(e) ? BrowserWindow.fromWebContents(e.sender) : null // its own window (a New Window's too)
  if (!w || w.isDestroyed()) return
  const act = dblClickAction(mac ? systemPreferences.getUserDefault('AppleActionOnDoubleClick', 'string') : undefined)
  if (act === 'minimize') w.minimize()
  else if (act === 'zoom') w.isMaximized() ? w.unmaximize() : w.maximize()
})
// Linux, its own head (ownHead): the three buttons; close as the system's ✕ (quits: window-all-closed)
ipcMain.on('win-btn', (e, act: unknown) => {
  const w = from(e) && !mac ? BrowserWindow.fromWebContents(e.sender) : null // its own window (a New Window's too)
  if (!w || w.isDestroyed()) return
  if (act === 'min') w.minimize()
  else if (act === 'max') w.isMaximized() ? w.unmaximize() : w.maximize()
  else if (act === 'close') w.close()
})
ipcMain.handle('win-maxed', e => !!from(e) && !!BrowserWindow.fromWebContents(e.sender)?.isMaximized())
// Settings › Appearance › Use the system's title bar (Linux): the file the next start reads (ownHead)
ipcMain.on('system-bar', (e, on: unknown) => {
  if (!from(e) || mac) return
  try {
    if (on === true) writeFileSync(sysBarFile(), '')
    else rmSync(sysBarFile(), { force: true })
  } catch {}
})
ipcMain.on('glass', (e, on: boolean, light?: boolean | null, frosted?: boolean, side?: boolean, level?: unknown) => {
  if (!from(e)) return
  const w = BrowserWindow.fromWebContents(e.sender) // the app window, or a New Window's: its own blur
  float = !!frosted
  lightTheme = light ?? undefined // a theme that follows the system: the system's
  if (mac) w?.setWindowButtonPosition(lights())
  // the blur takes the window's appearance: a light theme's over a dark Mac's blur is grey under its dark text and icons.
  // ponytail: app-wide, so pages that follow prefers-color-scheme (an artifact, an extension's) follow the theme meanwhile
  nativeTheme.themeSource = on && light != null ? (light ? 'light' : 'dark') : 'system' // B3: no light given: a theme that follows the system, and so does the blur
  // V1: Glass on (not the sidebar material alone) and Liquid Glass here: the addon's glass in Strength's style instead of
  // the vibrancy, its corner radius to the page (--f-win-r); else, or if it can't, the vibrancy (V5's translucent
  // sidebar: the sidebar material); the panels take the new Strength too (applyGlass)
  glassLevel = level
  if (w) trackGlass(w, { on, side: side === true })
  glassAgain()
})
// V9: macOS's accent color (System Settings › Appearance) for Settings › Appearance › Accent color: System; none off a
// Mac (the option is hidden there). A change goes to the app's own windows ('accent'); themes.ts paints them again
const sysAccent = () => (mac ? `#${systemPreferences.getAccentColor().slice(0, 6)}` : null)
ipcMain.handle('accent', e => (from(e, 'new', 'ai', 'bot', 'tab', 'quick', 'panel') ? sysAccent() : null))
const accentNow = () => {
  const c = sysAccent()
  for (const w of BrowserWindow.getAllWindows()) if (appPage(w.webContents.getURL())) w.webContents.send('accent', c)
  glassAgain() // V15: Tinted's tint is the accent
}
if (mac) systemPreferences.subscribeNotification('AppleColorPreferencesChangedNotification', accentNow) // macOS posts this one; Electron's accent-color-changed is Windows'
systemPreferences.on('accent-color-changed', accentNow)
// macOS's Show scroll bars (System Settings › Appearance): 'overlay' (a thumb only while scrolling, hovered or focused:
// styles.css html[data-scrollbars]) unless Always; off a Mac always. A change goes to the app's windows
const sysScroll = () => (mac && systemPreferences.getUserDefault('AppleShowScrollBars', 'string') !== 'Always' ? 'overlay' : 'always')
ipcMain.handle('scrollbars', e => (from(e, 'new', 'ai', 'bot', 'tab', 'quick', 'panel') ? sysScroll() : 'always')) // the app's pages only, as accent
// the Mac's clock for Settings › Appearance › Time's As the system: System Settings' 24-hour time
// (AppleICUForce24HourTime, or AppleICUForce12HourTime: an hour cycle; neither: the language's) and the week's first day
// (AppleFirstWeekday's gregorian, 1 Sunday … 7 Saturday). Read again as the app becomes active; off a Mac: nothing
const sysClock = () => {
  if (!mac) return {}
  const pick = (k: string) => systemPreferences.getUserDefault(k, 'boolean') === true
  const days = systemPreferences.getUserDefault('AppleFirstWeekday', 'dictionary') as { gregorian?: unknown } | null
  return { cycle: pick('AppleICUForce24HourTime') ? 'h23' : pick('AppleICUForce12HourTime') ? 'h12' : undefined, week: typeof days?.gregorian === 'number' ? days.gregorian : undefined }
}
ipcMain.handle('clock', e => (from(e, 'new', 'ai', 'bot', 'tab', 'quick', 'panel') ? sysClock() : {})) // the app's pages only, as accent
if (mac) app.on('did-become-active', () => { const c = sysClock(); for (const w of BrowserWindow.getAllWindows()) if (appPage(w.webContents.getURL())) w.webContents.send('clock', c) })
if (mac) systemPreferences.subscribeNotification('AppleShowScrollBarsSettingChanged', () => { for (const w of BrowserWindow.getAllWindows()) if (appPage(w.webContents.getURL())) w.webContents.send('scrollbars', sysScroll()) })
// Settings › General › Start Laki at login (macOS): a login item; opened by it, the window is made, not shown
ipcMain.handle('login-item', e => (from(e) && mac ? app.getLoginItemSettings().openAtLogin : null))
ipcMain.handle('login-item-set', (e, on: unknown) => {
  if (!from(e) || !mac || typeof on !== 'boolean') return null
  app.setLoginItemSettings({ openAtLogin: on }) // macOS 13+'s SMAppService: no openAsHidden; wasOpenedAtLogin keeps the window hidden instead
  return app.getLoginItemSettings().openAtLogin
})


// the bubbles' +, the menu bar's New Workspace… and a voice prompt for a new session: the new-workspace page alone (the renderer's ?window=new), in a
// panel over every app, Space and full-screen app, so the app you're in (and Laki's own window) stays where it is. One
// at a time: another + brings it up, a prompt fills it. As tall as the page (new-fit). It closes once the workspace is
// made, or on Esc.
export let newWin: BrowserWindow | null = null
export function newWsWin(prompt?: string, project?: string) {
  if (newWin && !newWin.isDestroyed()) {
    if (prompt) newWin.webContents.send('new-prompt', prompt, project)
    return void newWin.focus()
  }
  const w = (newWin = panelWin({ window: 'new', ...(prompt && { prompt }), ...(project && { project }) }, 640, 340, { minWidth: 480, minHeight: 200 })) // then new-fit: as tall as the page; project: Q5's new task in it
  w.on('closed', () => newWin === w && (newWin = null))
}
// Q1: the quick bar (?window=quick: NewWindow.tsx' QuickWindow), its global hotkey, the menu bar's and the bubbles' New
// task: one line to a new workspace, an agent that waits or is idle, or Laki AI, in a panel near the top of the screen
// with the mouse, over every app; one at a time. Sent, or Esc: it closes, and the app you were in has the keyboard again
// (a panel never brought Laki forward). More: the whole new-workspace page with the text
export let quickW: BrowserWindow | null = null
export function quickWin(prompt?: string, add = false) {
  if (quickW && !quickW.isDestroyed()) {
    if (prompt) quickW.webContents.send('new-prompt', prompt, undefined, add) // add: after what's in its box (a drop), not over it
    return void (quickW.show(), quickW.focus())
  }
  quickReady = false
  const w = (quickW = panelWin({ window: 'quick', ...(prompt && { prompt }) }, 640, 132, { minWidth: 440, minHeight: 112, resizable: false }, 0.16))
  guardFloat('quick', w)
  w.webContents.on('did-navigate', () => quickW === w && (quickReady = false)) // a reload: it listens again as it's up
  w.on('closed', () => quickW === w && ((quickW = null), (quickReady = false), (tellPng = null), (dropPngs = [])))
}
// Q7: show and tell (its global key, the menu bar's and the bubbles' item): a part of the screen (the bubbles out of it,
// as any shot), then the quick bar with the picture in it and the mic on (the page's: cloud voice, or macOS dictation
// when it's on; neither: a box to type in): ⏎ sends both to its target (an agent tab, a new task, Laki AI), E draws on
// it first (annotate, back to the bar), Esc drops both. Screen Recording refused: said, with its pane; never tried again
let quickReady = false // its page listens for show and tell's picture (quick-tell-ready)
let tellPng: string | null = null // the picture until it does
// a picture into the quick bar (show and tell's; test:ui's stub)
export const tellWith = (png: string) => ((tellPng = png), quickWin(), void tellSend())
export function tellShot() {
  if (screenOff()) return privacySay('screen')
  const bar = quickW && !quickW.isDestroyed() && quickW.isVisible() ? quickW : null
  bar?.hide() // out of the picture, as its own screenshot button's
  screenshot(true, undefined, tellWith, () => (bar?.isDestroyed() === false && bar.show(), screenOff(true) && privacySay('screen')))
}
export async function tellSend() {
  const w = quickW
  if (w && !w.isDestroyed() && quickReady) for (const png of dropPngs.splice(0)) w.webContents.send('quick-tell', { png, mic: 'granted', dictation: false, quiet: true }) // Q12's: as if pasted, no mic
  if (!tellPng || !w || w.isDestroyed() || !quickReady) return
  const png = tellPng
  tellPng = null
  w.webContents.send('quick-tell', { png, mic: mac ? systemPreferences.getMediaAccessStatus('microphone') : 'granted', dictation: !smoke && (await dictationOn()) }) // ui-smoke: no real dictation on your Mac
}
// Q12: drops on the menu bar's item (macOS; Linux's tray has no drops): while something's dragged over it, the mark
// framed (tray.ts' drop picture); dropped, the quick bar opens with it (talk.ts dropPayload: text quoted, a file in a
// project as its path there, a plain-text one outside as its text, pictures as pictures), nothing sent until ⏎. A file
// it can't take: a notification says so. None while Touch ID asks or an agent's Allow card is up (no drop lands on a
// prompt by mistake)
const dropBusy = () => touchOpen || (!!cardWin && !cardWin.isDestroyed() && cardWin.isVisible() && cards.some(c => c.ask))
let dropPngs: string[] = [] // pictures for the quick bar, until its page is up
export function trayDrops(t: Tray) {
  const lit = (on: boolean) => t.setImage(trayIcon(trayNow, quietOn(), on && !dropBusy()))
  t.on('drag-enter', () => lit(true))
  t.on('drag-leave', () => lit(false))
  t.on('drag-end', () => lit(false))
  t.on('drop-text', (_e, text) => void dropIn({ text }))
  t.on('drop-files', (_e, files) => void dropIn({ files }))
}
async function dropIn(d: { text?: string; files?: string[] }) {
  tray?.setImage(trayIcon(trayNow, quietOn()))
  if (dropBusy()) return
  const projects = ((await rpc<View>('state').catch(() => null))?.projects ?? []).filter(p => !p.kind && p.path).map(p => p.path)
  const files = (d.files ?? []).slice(0, 20).flatMap((path): DropFile[] => {
    try {
      const st = statSync(path)
      if (st.isDirectory()) return [{ path, size: 0, dir: true }]
      const text = st.size <= DROP_TEXT_MAX && !DROP_IMG.test(path) ? plainText(readFileSync(path)) : undefined // a picture: drawn, not read
      return [{ path, size: st.size, ...(text !== undefined && { text }) }]
    } catch {
      return []
    }
  })
  const r = dropPayload({ text: typeof d.text === 'string' ? d.text : undefined, files, projects })
  const pngs = r.images.flatMap(p => {
    let img = nativeImage.createFromPath(p)
    if (img.isEmpty()) return (r.refused.push(p), [])
    if (img.getSize().width > 2400) img = img.resize({ width: 2400 })
    return [img.toPNG().toString('base64')]
  })
  if (r.refused.length) new Notification({ title: "Laki didn't take it", body: `${DROP_NO[0].toUpperCase()}${DROP_NO.slice(1)}: ${r.refused.map(f => basename(f)).join(', ')}` }).show()
  if (!r.prompt && !pngs.length) return
  dropPngs.push(...pngs)
  quickWin(r.prompt || undefined, true)
  void tellSend()
}
ipcMain.on('quick-tell-ready', e => {
  if (!quickW || e.sender !== quickW.webContents || !from(e, 'quick')) return
  quickReady = true
  void tellSend()
})
// macOS dictation turned on (System Settings › Keyboard › Dictation): what the quick bar's mic starts, else it's a box.
// macOS keeps the switch in either of two places, by version
const defaultOn = (domain: string, key: string) => new Promise<boolean>(r => execFile('defaults', ['read', domain, key], { timeout: 2000 }, (err, out) => r(!err && out.trim() === '1')))
const dictationOn = async () => mac && (await Promise.all([defaultOn('com.apple.HIToolbox', 'AppleDictationAutoEnable'), defaultOn('com.apple.assistant.support', 'Dictation Enabled')])).some(Boolean)
// Screen Recording for Laki: refused (denied, restricted), or after a shot that brought no picture, not granted (asked,
// and turned down; an Esc in screencapture leaves it granted)
export const screenOff = (after = false) => mac && (s => (after ? s !== 'granted' : s === 'denied' || s === 'restricted'))(systemPreferences.getMediaAccessStatus('screen'))
const PANES = { screen: ['Screen Recording', 'Privacy_ScreenCapture'], microphone: ['Microphone', 'Privacy_Microphone'] } as const
const paneOpen = (which: keyof typeof PANES) => void shell.openExternal(`x-apple.systempreferences:com.apple.preference.security?${PANES[which][1]}`)
// which permission is missing, said once per try, a click opens its pane
export function privacySay(which: keyof typeof PANES) {
  const name = PANES[which][0]
  appLog(`show and tell: no ${name} for Laki`)
  const n = new Notification({ title: `Laki needs ${name}`, body: `System Settings › Privacy & Security › ${name}: turn Laki on, then try again. Click to open it.` })
  n.on('click', () => paneOpen(which))
  n.show()
}
ipcMain.on('privacy-pane', (e, which: unknown) => from(e, 'quick', 'new', 'ai', 'bot') && (which === 'microphone' || which === 'screen') && paneOpen(which))
// its E: the picture in the editor (the bar hidden meanwhile), the drawing back to it (annotate's to)
ipcMain.on('quick-annotate', (e, png: unknown) => {
  if (!quickW || e.sender !== quickW.webContents || !from(e, 'quick') || typeof png !== 'string' || png.length > 40e6) return
  quickW.hide()
  annotate(png, 'quick')
})
ipcMain.on('quick-more', (e, text: unknown) => {
  if (!quickW || e.sender !== quickW.webContents || !fromApp(e)) return
  quickW.close()
  newWsWin(typeof text === 'string' ? text.slice(0, 20000) : undefined)
})
// its screenshot button: a part of the screen, the bar out of the picture meanwhile; '' cancelled
ipcMain.handle('quick-shot', e => {
  const w = quickW
  if (!w || e.sender !== w.webContents || !from(e, 'quick')) return ''
  w.hide()
  return new Promise<string>(done =>
    screenshot(
      true,
      undefined,
      png => (w.isDestroyed() || (w.show(), w.focus()), done(png)),
      () => (w.isDestroyed() || (w.show(), w.focus()), done('')),
    ),
  )
})
ipcMain.on('quick-height', (e, h: unknown) => {
  if (!quickW || quickW.isDestroyed() || e.sender !== quickW.webContents || !fromApp(e) || typeof h !== 'number' || !Number.isFinite(h)) return
  quickW.setContentSize(quickW.getContentSize()[0], Math.round(Math.min(Math.max(h, 100), 520)))
})
// the bubbles' Ask Laki AI: the AI page alone (?window=ai), a chat in a panel like the new-workspace one; one at a time
export let aiW: BrowserWindow | null = null
let aiReady = false // its page listens for screenshots (ai-shot-ready)
let aiShots: string[] = [] // Screenshot to Laki AI's pictures (PNGs, base64) until the page listens
export function aiWin() {
  if (aiW && !aiW.isDestroyed()) return void aiW.focus()
  aiReady = false
  const w = (aiW = panelWin({ window: 'ai' }, 560, 680, { minWidth: 420, minHeight: 360 }))
  w.webContents.on('did-navigate', () => aiW === w && (aiReady = false)) // a reload (the page, not a frame in it): it listens again as it's up
  w.on('closed', () => aiW === w && ((aiW = null), (aiShots = [])))
}
// Screenshot to Laki AI (its global hotkey, the menu bar's item): a part of the screen, then the AI window with it in the
// box and the mic on (the page's: it saves the picture and starts dictation once it has the keyboard); Esc: nothing
export function shotAsk() {
  screenshot(true, undefined, png => {
    if (aiW && !aiW.isDestroyed() && aiReady) aiW.webContents.send('ai-shot', png)
    else aiShots.push(png)
    aiWin()
  })
}
ipcMain.on('ai-shot-ready', e => {
  if (!aiW || e.sender !== aiW.webContents) return
  aiReady = true
  for (const png of aiShots.splice(0)) e.sender.send('ai-shot', png)
})
// a tab floated out of the app (a tab's right click › Float in its own window): its terminal alone (?window=tab), in a
// panel over every app, Space and full-screen app, resizable; one per tab. Closing it (its ✕) puts it back: the app's
// pane, which says where it went meanwhile (floating), shows it again
export const tabWins = new Map<string, BrowserWindow>()
const floating = () => win?.webContents.send('floating', [...tabWins.keys()])
ipcMain.handle('floating', e => (from(e) ? [...tabWins.keys()] : []))
ipcMain.on('tab-float', (e, tab: unknown, on: unknown) => {
  if (e.sender !== win?.webContents || typeof tab !== 'string' || !/^[\w-]{1,64}$/.test(tab)) return
  const had = tabWins.get(tab)
  if (on === false) return void had?.close()
  if (had && !had.isDestroyed()) return void had.focus()
  const w = panelWin({ window: 'tab', tab }, 720, 440, { minWidth: 320, minHeight: 160 })
  tabWins.set(tab, w)
  w.on('closed', () => tabWins.get(tab) === w && (tabWins.delete(tab), floating()))
  floating()
})

// the side panel's simulator floated out (its window button): that device alone (?window=sim), one window per device,
// its screenshots to the workspace it was floated from
// meanwhile the panel shows no second copy of it (simFloating): it says where it went, Show it, Bring it back (on false)
export const simWins = new Map<string, BrowserWindow>()
const simFloating = () => win && !win.isDestroyed() && win.webContents.send('sim-floating', [...simWins.keys()]) // quitting: the app's window may be gone first
ipcMain.handle('sim-floating', e => (from(e) ? [...simWins.keys()] : []))
ipcMain.on('sim-float', (e, device: unknown, ws: unknown, on: unknown) => {
  if (e.sender !== win?.webContents || typeof device !== 'string' || !/^(ios|android):\w[\w.:-]{0,199}$/.test(device) || typeof ws !== 'string' || !/^[\w-]{0,64}$/.test(ws)) return
  const had = simWins.get(device)
  if (on === false) return void had?.close()
  if (had && !had.isDestroyed()) return void had.focus()
  const w = panelWin({ window: 'sim', device, ws }, 400, 820, { minWidth: 240, minHeight: 320 })
  simWins.set(device, w)
  w.on('closed', () => simWins.get(device) === w && (simWins.delete(device), simFloating()))
  simFloating()
})

// the side panel in a window of its own (its head's Move to its own window, ⌘K): the app's page in panel mode
// (?window=panel: App.tsx' PANEL_WIN, the side panel alone, following the app window's workspace), a plain window to
// put on another screen. Its bounds and whether it was open at quit in panel.json (userData): the app window asks
// (panel-floating) as it loads and it opens again then. Closed: the panel is back in the app window
export let panelW: BrowserWindow | null = null
const panelFile = () => join(app.getPath('userData'), 'panel.json')
const panelAt = (): Partial<WinAt> & { open?: boolean } => {
  try {
    const p = JSON.parse(readFileSync(panelFile(), 'utf8'))
    return p && typeof p === 'object' ? p : {}
  } catch {
    return {}
  }
}
const panelSave = (open: boolean) => {
  try {
    writeAtomic(panelFile(), JSON.stringify({ ...(panelW && !panelW.isDestroyed() ? panelW.getNormalBounds() : panelAt()), open }), 0o600)
  } catch {}
}
const panelFloating = () => win && !win.isDestroyed() && win.webContents.send('panel-floating', !!panelW)
function panelOpen() {
  if (panelW && !panelW.isDestroyed()) return void panelW.focus()
  const at = panelAt()
  const a = [at.x, at.y, at.width, at.height].every(Number.isFinite) ? screen.getDisplayMatching(at as Electron.Rectangle).workArea : null
  const on = a && Math.min(at.x! + at.width!, a.x + a.width) - Math.max(at.x!, a.x) >= 100 && Math.min(at.y! + at.height!, a.y + a.height) - Math.max(at.y!, a.y) >= 50 // a monitor unplugged: macOS places it
  const w = (panelW = new BrowserWindow({
    width: 760,
    height: 900,
    ...(on && { x: at.x, y: at.y, width: Math.min(at.width!, a.width), height: Math.min(at.height!, a.height) }),
    minWidth: 380,
    minHeight: 320,
    title: 'Side panel — Laki',
    // T16: macOS's sidebar material behind the page (NewWindow.tsx' panel-glass), as the app window's glass (V15: Laki
    // Glass where the app window has it); solid under Reduce transparency and off a Mac (applyGlass, as either changes)
    ...(mac ? { transparent: true, backgroundColor: '#00000000', visualEffectState: 'followWindow' as const } : { backgroundColor: winBg() }),
    ...(!mac && { autoHideMenuBar: true }),
    show: false,
    webPreferences: { preload: fileURLToPath(new URL('../preload/index.cjs', import.meta.url)), contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: true }, // the Preview tab's webview (will-attach-webview's guard)
  }))
  if (mac) (trackGlass(w, { on: true, panel: 'sidebar' }), applyGlass(w))
  w.webContents.setWindowOpenHandler(({ url }) => (typeof url === 'string' && /^(https?:\/\/|mailto:)/i.test(url) && shell.openExternal(url), { action: 'deny' }))
  w.webContents.on('will-navigate', e => e.preventDefault())
  textMenu(w.webContents)
  let keep: ReturnType<typeof setTimeout> | undefined
  for (const ev of ['resize', 'move'] as const) w.on(ev as 'resize', () => (clearTimeout(keep), (keep = setTimeout(() => panelW === w && panelSave(true), 500))))
  w.on('close', () => (clearTimeout(keep), panelSave(quitting))) // at quit: open again at the next start
  w.on('closed', () => panelW === w && ((panelW = null), panelFloating()))
  w.once('ready-to-show', () => w.show())
  w.loadURL(pageURL('index.html', '?window=panel'))
  panelSave(true)
  panelFloating()
}
// the app window as it loads: whether the panel is out (opened again if it was at quit)
ipcMain.handle('panel-floating', e => {
  if (!win || e.sender !== win.webContents) return false
  if (!panelW && panelAt().open === true) panelOpen()
  return !!panelW
})
ipcMain.on('panel-float', (e, on: unknown) => {
  if (!win || e.sender !== win.webContents) return
  if (on === false) return void panelW?.close()
  panelOpen()
})

// a page of the renderer alone in a panel over every app, Space and full-screen app, in the middle of the screen the
// mouse is on, a third down (down: how far, of the room left)
export function panelWin(query: Record<string, string>, width: number, height: number, more: BrowserWindowConstructorOptions, down = 1 / 3) {
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
  ;[width, height] = [Math.min(width, d.width - 40), Math.min(height, d.height - 40)]
  const glassy = mac && ['quick', 'new', 'ai', 'bot', 'tab', 'sim'].includes(query.window)
  const w = new BrowserWindow({
    x: Math.round(d.x + (d.width - width) / 2),
    y: Math.round(d.y + (d.height - height) * down),
    width,
    height,
    ...more,
    type: 'panel', // an NSPanel: it takes the keyboard without bringing Laki forward
    frame: false, // the page's head is its title bar (a drag region)
    // the quick bar, the new-workspace window, a tab's own window and a floated simulator: macOS's popover material behind the page's tint
    // (NewWindow.tsx' panel-glass), as the inbox's (V15: Laki Glass where the app window has it); solid under Reduce
    // transparency and off a Mac (applyGlass, as either changes). A tab's terminal stays solid on it (styles.css'
    // .tab-win-body): nothing blurs or shows through xterm's canvas
    ...(glassy ? { transparent: true, backgroundColor: '#00000000', visualEffectState: 'active', roundedCorners: true } : { backgroundColor: winBg() }), // T16: the AI window too
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hiddenInMissionControl: true,
    acceptFirstMouse: true,
    show: false,
    webPreferences: { preload: fileURLToPath(new URL('../preload/index.cjs', import.meta.url)), contextIsolation: true, nodeIntegration: false, sandbox: true },
  })
  if (glassy) (trackGlass(w, { on: true, panel: 'popover' }), applyGlass(w))
  pin(w)
  textMenu(w.webContents) // the new-workspace and AI windows' prompts
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  w.webContents.on('will-navigate', e => e.preventDefault()) // a dropped file would load in place, bridge and all
  w.once('ready-to-show', () => (w.show(), w.focus()))
  w.loadURL(pageURL('index.html', `?${new URLSearchParams(query)}`))
  return w
}
// the new-workspace window's height, as the page grows or shrinks (More, images, a template's preview); its top stays
ipcMain.on('new-fit', (e, h: unknown) => {
  if (!newWin || newWin.isDestroyed() || e.sender !== newWin.webContents || typeof h !== 'number' || !Number.isFinite(h)) return
  const d = screen.getDisplayMatching(newWin.getBounds()).workArea
  newWin.setContentSize(newWin.getContentSize()[0], Math.round(Math.min(Math.max(h, 200), d.y + d.height - newWin.getBounds().y - 20)))
})


ipcMain.on('open-external', (e, url: string) => {
  if (!from(e, 'new', 'ai', 'bot', 'tab', 'panel')) return
  const to = externalOf(url)
  if (to === 'web') shell.openExternal(url)
  else if (to === 'laki') openLink(url) // the AI window's link to a tab: the app window, there
})
// a terminal's ⌘-clicked file:// link (claude's paths), the app window's only: { rel } for a file inside root (the
// workspace: the app's preview), a folder in Finder, a document in its app; anything that could run (an app, a script, no
// extension) only shown in Finder. Links followed first: their target's name is what counts
// opened in their app; anything else revealed. Not HTML (L11: a page from a repo runs in the browser as a file: page;
// an artifact's goes through the daemon's sandboxed /artifact/ page instead), nor a bundle that runs or builds
const DOCS = /\.(md|markdown|txt|log|json|jsonl|ya?ml|toml|csv|tsv|xml|pdf|png|jpe?g|gif|webp|svg|heic|mp4|mov|webm|mp3|m4a|wav)$/i
const BUNDLE = /\.(app|bundle|framework|plugin|kext|pkg|mpkg|prefpane|workflow|action|saver|appex|xcodeproj|xcworkspace|playground)\/?$/i
// a file shown in its folder in Finder (a terminal's recent picture's Reveal in Finder): the app's window or a floated
// tab's, an absolute path that's there; it opens nothing
ipcMain.handle('reveal', async (e, path: unknown) => {
  const from = (win && e.sender === win.webContents) || isMore(e.sender) || [...tabWins.values(), ...botWins(), panelW].some(w => !!w && !w.isDestroyed() && w.webContents === e.sender)
  if (!from || typeof path !== 'string' || !path.startsWith('/')) return false
  const real = await realpath(path).catch(() => '')
  if (!real) return false
  shell.showItemInFolder(real)
  return true
})
ipcMain.handle('open-path', async (e, path: unknown, root: unknown) => {
  const from = (win && e.sender === win.webContents) || isMore(e.sender) || [...tabWins.values(), ...botWins(), panelW].some(w => !!w && !w.isDestroyed() && w.webContents === e.sender) // the app's window, or a floated tab's
  if (!from || typeof path !== 'string' || !path.startsWith('/')) return 'missing'
  const real = await realpath(path).catch(() => '')
  const st = real && (await stat(real).catch(() => null))
  if (!st) return 'missing'
  const top = typeof root === 'string' && root.startsWith('/') ? await realpath(root).catch(() => '') : ''
  if (st.isFile() && top && real.startsWith(`${top}/`)) return { rel: real.slice(top.length + 1) }
  if (st.isDirectory() ? !BUNDLE.test(real) : st.isFile() && DOCS.test(real)) await shell.openPath(real)
  else shell.showItemInFolder(real)
  return 'opened'
})

// C10: a file's row dragged out (Changes, Files, Artifacts, a turn's files) to Finder, Slack, a mail or an upload box:
// macOS's own file drag, now (it must start while the mouse is down: sync). The app window's or a floated tab's; a
// regular file inside root (its workspace or storage folder: dragOk), never the data folder's own (daemon.json's token,
// keys; its storage/ is the artifacts'). Its icon: its kind's, once
// app.getFileIcon has it (async), a generic document's meanwhile
const dragIcons = new Map<string, Electron.NativeImage>()
ipcMain.on('drag-out', (e, path: unknown, root: unknown) => {
  if (!from(e, 'tab', 'panel') || typeof path !== 'string' || typeof root !== 'string') return
  const real = (p: string) => {
    try {
      return realpathSync(p)
    } catch {
      return ''
    }
  }
  const file = real(path)
  const data = real(dataDir())
  const own = !!data && dragOk(file, [data], homedir()) && !dragOk(file, [join(data, 'storage')], homedir()) // the data folder's own files; its storage/ is the artifacts'
  if (!file || own || !dragOk(file, [real(root)].filter(Boolean), homedir()) || !statSync(file, { throwIfNoEntry: false })?.isFile()) return
  const kind = /\.([\w-]{1,10})$/.exec(file)?.[1]?.toLowerCase() ?? ''
  const icon = dragIcons.get(kind) ?? dragIcons.get('')
  if (!dragIcons.has(kind)) void app.getFileIcon(file, { size: 'normal' }).then(i => !i.isEmpty() && dragIcons.set(kind, i), () => {})
  try {
    e.sender.startDrag({ file, icon: icon && !icon.isEmpty() ? icon : nativeImage.createFromNamedImage('NSDocument').resize({ width: 32 }) })
  } catch {} // no icon to drag with (off a Mac, before any came): no drag
})
app.whenReady().then(() => void app.getFileIcon(join(app.getAppPath(), 'package.json'), { size: 'normal' }).then(i => dragIcons.set('', i), () => {}))

// U14: Space on a file's row (Changes, the full review, Files, Artifacts), or its menu's Quick Look: macOS's own preview
// panel, from the app window or a floated tab's. A regular file only (links followed), off a Mac nothing
ipcMain.on('quick-look', async (e, path: unknown) => {
  if (!mac || !from(e, 'tab', 'panel') || typeof path !== 'string' || !path.startsWith('/')) return
  const real = await realpath(path).catch(() => '')
  if (!real || !(await stat(real).catch(() => null))?.isFile()) return
  BrowserWindow.fromWebContents(e.sender)?.previewFile(real, basename(path))
})

// U15: Share… (a PR's link, a shared tab's): macOS's Share menu at the pointer (Messages, Mail, AirDrop…), a website's
// link only. Kept while it shows (a collected menu closes)
let shareMenu: ShareMenu | null = null
ipcMain.on('share-menu', (e, url: unknown) => {
  if (!mac || !from(e) || !web(url) || url.length > 4096) return
  shareMenu = new ShareMenu({ urls: [url] })
  shareMenu.popup({ window: BrowserWindow.fromWebContents(e.sender) ?? undefined, callback: () => (shareMenu = null) })
})
// U15: a workspace started waiting on you, Laki not in front (shared/tray.ts bounceOf, Settings' Bounce the Dock icon):
// one bounce, never 'critical' (that one keeps going until Laki is looked at)
ipcMain.on('dock-bounce', e => mac && from(e) && !BrowserWindow.getFocusedWindow() && app.dock?.bounce('informational'))

// an HTML artifact as itself, a file:// page in the default browser (its viewer's and right click's Open file): the app
// window's only, a file inside root (the workspace's storage folder), links followed first. The user's call, asked for
// by name: unlike the daemon's /artifact/ page (L11), its scripts run as a local file and may read others
ipcMain.handle('open-file', async (e, path: unknown, root: unknown) => {
  if (!win || !appWin(e) || typeof path !== 'string' || typeof root !== 'string' || !path.startsWith('/') || !root.startsWith('/')) return 'missing'
  const [real, top] = await Promise.all([realpath(path).catch(() => ''), realpath(root).catch(() => '')])
  if (!real || !top || !real.startsWith(`${top}/`) || !/\.html?$/i.test(real) || !(await stat(real).catch(() => null))?.isFile()) return 'missing'
  // S11: as file:// in your browser its scripts run outside Laki's viewer (its CSP, no network): asked once per file
  if (!fileOk.has(real)) {
    const r = await dialog.showMessageBox(BrowserWindow.fromWebContents(e.sender) ?? win, { type: 'question', message: `Open ${basename(real)} in your browser?`, detail: "An agent may have written this page. Opened as a file, its scripts run in your browser, outside Laki's viewer.", buttons: ['Open in the browser', 'Open in the viewer instead', 'Cancel'], defaultId: 1, cancelId: 2 })
    if (r.response === 2) return 'opened' // nothing to say
    if (r.response === 1) return 'viewer'
    fileOk.add(real)
  }
  await shell.openExternal(pathToFileURL(real).href)
  return 'opened'
})
const fileOk = new Set<string>() // pages you said yes to (until Laki quits)

// an artifact to the clipboard (the app window's, right click › Copy): a picture as a picture, any other file as the file
// itself (Finder, Slack and mail paste it); its text the renderer copies on its own
const PICS = /\.(png|jpe?g|gif|webp|heic|tiff?|bmp)$/i
// OSC 52 (the window's clipCopy, after Settings › Terminal's rule): a program's copy as text, an app window's only, as
// much as the parse lets through (shared/osc52.ts); never a read
ipcMain.handle('copy-text', async (e, text: unknown) => {
  if (!win || !appWin(e) || typeof text !== 'string' || !text || text.length > OSC52_MAX) return false
  await clipboard.writeText(text)
  return true
})
ipcMain.handle('copy-file', async (e, path: unknown) => {
  if (!win || !appWin(e) || typeof path !== 'string' || !path.startsWith('/')) return 'missing'
  const real = await realpath(path).catch(() => '')
  if (!real || !(await stat(real).catch(() => null))?.isFile()) return 'missing'
  const img = PICS.test(real) ? nativeImage.createFromPath(real) : null
  if (img && !img.isEmpty()) return (await clipboard.write([new ClipboardItem({ 'image/png': new Blob([new Uint8Array(img.toPNG())], { type: 'image/png' }) })]), 'image')
  if (mac) await clipboard.write([new ClipboardItem({ 'electron application/osclipboard;format="public.file-url"': pathToFileURL(real).href })]) // what Finder's Copy puts there
  else await clipboard.writeText(real) // ponytail: off macOS, its path
  return 'file'
})

// B3: Laki was uninstalled (Settings' Uninstall Laki or laki uninstall: the daemon's uninstalled event, through the
// window): no daemon again, and the app goes: to the Trash on a yes (a Homebrew install: brew's command to copy)
// S91: with My data picked, the app's own folder goes too: the built-in browser's and the Preview's sign-ins cleared here, the
// folder by a small process (below, as the app quits) once this one is gone. Only the folder that is ours (guards.ts appDirOk), and while this app
// holds its lock: another build open on it keeps it. '' or why not
async function appDirGo(): Promise<string> {
  const at = app.getPath('userData')
  const st = lstatSync(at, { throwIfNoEntry: false })
  if (!st?.isDirectory() || !appDirOk({ dir: at, appData: app.getPath('appData'), home: homedir(), real: realpathSync(at), link: st.isSymbolicLink(), data: dataDir() })) return `${at} isn't a folder of the app's own`
  if (!app.hasSingleInstanceLock()) return 'another Laki is open on it'
  const other = app.commandLine.hasSwitch('user-data-dir') ? undefined : otherData() // the daemon's row says it too
  if (other) return `the Laki with its data in ${other} uses it too`
  for (const p of [PREVIEW, BROWSER]) {
    const s = session.fromPartition(p)
    await Promise.all([s.clearStorageData(), s.clearCache()]).then(() => s.cookies.flushStore(), err => appLog(`uninstall: ${p}: ${err}`))
  }
  return ''
}
ipcMain.handle('app-dir', e => (from(e) ? app.getPath('userData') : null)) // its path, for Uninstall's row
ipcMain.on('uninstalled', async (e, cask: unknown, appToo: unknown) => {
  if (!from(e) || quitting) return
  quitting = true // the window's reconnect starts no daemon now (conn)
  const bundle = mac && app.isPackaged ? appOf(process.execPath) : undefined // a dev run's is node_modules' Electron.app: never
  const goes = appToo === true && app.isPackaged // S91
  const left = goes ? await appDirGo().catch(err => String(err)) : ''
  if (left) appLog(`uninstall: the app's folder kept: ${left}`)
  const r = await dialog.showMessageBox({
    type: 'info',
    message: `${app.name} is uninstalled`,
    detail: (cask ? 'Its pieces are gone. To remove the app: brew uninstall --cask laki' : `Its pieces are gone.${bundle ? ' Move the app to the Trash to finish.' : ''}`) + (left ? ` Kept: ${app.getPath('userData')} (${left}).` : ''),
    buttons: cask ? ['Copy the command and quit', 'Quit'] : bundle ? ['Move to Trash and quit', 'Quit'] : ['Quit'],
    defaultId: 0,
  })
  if (r.response === 0 && cask) clipboard.writeText('brew uninstall --cask laki')
  else if (r.response === 0 && bundle) await shell.trashItem(bundle).catch(err => appLog(`uninstall: the app to the Trash: ${err}`))
  if (goes && !left) spawn('/bin/sh', ['-c', APP_DIR_SH, 'sh', String(process.pid), app.getPath('userData')], { detached: true, stdio: 'ignore', cwd: '/' }).unref() // only now: it waits 5 minutes for the app to be gone, the question above may stay open for longer
  app.quit()
})

// Quit Completely: the daemon too, so every agent stops (they resume when the app opens again)
export async function quitCompletely() {
  const v = await rpc<View>('state', { shells: true }, 3000).catch(() => null)
  const pid = daemonInfo()?.pid
  const { does, ...ask } = (v || (pid && running(pid)) ? quitAsk(app.name, v ? stopsWhat(v) : undefined, !!v?.settings.ptyHost && !v.ptyHostOff) : undefined) ?? { does: [] } // R186; no daemon: nothing to end
  const go = 'message' in ask ? does[(await dialog.showMessageBox({ type: 'question', ...ask, defaultId: 0, cancelId: does.length - 1 })).response] : 'stop'
  if (!go) return
  const keep = go === 'keep' && { keep: true }
  quitting = true
  const asked = await rpc('shutdown', { ...keep }, 10000).then(() => true, () => false) // the daemon first asks who calls (lsof, ps): a busy Mac takes a while, and a call given up is refused
  for (let i = 0; asked && pid && i < 40 && running(pid); i++) await new Promise(r => setTimeout(r, 250))
  if (pid && running(pid)) await stopDaemon(pid, false, !!keep) // refused (another Laki, or the app before an update, started it): as the Restart button stops it
  app.quit()
}

appMenu()

app.whenReady().then(async () => {
  if (app.isPackaged && !app.commandLine.hasSwitch('user-data-dir')) app.setAsDefaultProtocolClient('laki') // a copy tried beside yours (a smoke test's, docs/dev/in-laki.md) leaves your laki:// links alone
  if (!dev) serveApp()
  await Promise.all([daemon().catch(e => dialog.showErrorBox('Laki', `The daemon didn't start: ${e.message}`)), moveStorage()])
  create(!showAtLaunch({ mac, atLogin: mac && app.getLoginItemSettings().wasOpenedAtLogin, check: !!smoke || !!capture }))
  speechSweep()
})
app.on('before-quit', () => (quitting = true))
app.on('activate', () => show())
// macOS: the app (and always the daemon) keeps running without windows
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !moving) app.quit()
})
