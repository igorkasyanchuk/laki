// the menus: a native popup for the renderer's (menu-popup, Settings › Layout's Menus: macOS), the menu bar's item
// (its icon by state, its menu, drops on it, Quiet, the badge that feeds it and the Inbox, Hand off), the Dock's icon,
// count, progress, menu and recent folders, and the app menu with Settings › Keys' keys (appMenu, keys); each IPC
// handler checks its sender. index.ts calls appMenu() once everything is defined
import { app, BrowserWindow, ipcMain, Menu, type MenuItemConstructorOptions, nativeImage, powerMonitor, screen, Tray } from 'electron'
import { barInbox, inboxHide, inboxOpen, inboxSet, sendCards, sendInbox } from './cards.ts'
import { type DockAgent, dockAgents, dockMenu, handoffUrl, menuModelOk, type MenuState, menuStateOk, menuSymbolsOn, type NativeItem, recentOk, SHARE_IDLE, shareSays, shareStep, sharingIn, withSymbols, wsMenu } from './guards.ts'
import { hhmm, quietChoices, TRAY_PX, TRAY_STATES, trayBitmap, type TrayInfo, type TrayState, trayTip, trayTitle } from '../shared/tray.ts'
import { join } from 'node:path'
import { type KeyId, keyMap } from '../shared/keys.ts'
import { floatHooks, floats, fnCut, protectFloats } from './floater.ts'
import { execFile } from 'node:child_process'
import { rpc } from '../shared/conn.ts'
import { screenItems, screenshot } from './shots.ts'
import { writeFileSync } from 'node:fs'
import { release } from 'node:os'
import { COMBO, accel, from, isMore, keys, mac, moreWin, moreWins, openLink, quickWin, quitCompletely, shotAsk, shotOn, show, tellShot, trayDrops, updates, win } from './index.ts'

// V25: Laki's own items with their SF Symbols (guards.ts), on macOS 26
export const symbols = (items: MenuItemConstructorOptions[]) => withSymbols(items, menuSymbolsOn(process.platform, release()) ? name => nativeImage.createMenuSymbol(name) : undefined, app.name)

// Settings › Layout's Menus: macOS: a workspace's or a tab's menu drawn by macOS (the renderer's menuModel, checked by
// guards.ts menuModelOk), popped up at the point; the picked item's id back, or nothing (closed). The app window only
ipcMain.handle('menu-popup', (e, model: unknown, x: unknown, y: unknown) => {
  if (!from(e, 'panel')) return undefined
  const m = menuModelOk(model)
  const w = BrowserWindow.fromWebContents(e.sender)
  if (!m || !w || typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return undefined
  return new Promise<string | undefined>(done => {
    let picked: string | undefined
    const build = (items: NativeItem[]): MenuItemConstructorOptions[] =>
      items.map(it =>
        it.separator
          ? { type: 'separator' }
          : { label: it.label, sublabel: it.sublabel, enabled: it.enabled !== false, ...(it.sub ? { submenu: build(it.sub) } : { type: it.checked ? 'checkbox' : 'normal', checked: !!it.checked, click: () => ((picked = it.id), done(picked)) }) },
      )
    Menu.buildFromTemplate(build(m)).once('menu-will-show', fnCut).popup({ window: w, x: Math.round(x), y: Math.round(y), callback: () => setTimeout(() => done(picked), 50) }) // a click comes before or after the close: whichever is first answers
  })
})

// Settings' Dock icon: the window's renderer draws it (a PNG data URL), kept in userData so the next start (an
// update too) shows it at once, before the window loads. ponytail: the bundle's own still shows in Finder and in a
// pinned Dock tile while Laki isn't running (changing the bundle would break its signature)
const dockFile = () => join(app.getPath('userData'), 'dock-icon.png')
app.whenReady().then(() => {
  const img = nativeImage.createFromPath(dockFile()) // empty when there's none
  if (!img.isEmpty()) app.dock?.setIcon(img)
})
ipcMain.on('dock-icon', (e, png: unknown) => {
  if (e.sender !== win?.webContents || typeof png !== 'string' || !png.startsWith('data:image/png;base64,') || png.length > 8e6) return
  const img = nativeImage.createFromDataURL(png)
  if (img.isEmpty()) return
  app.dock?.setIcon(img)
  try {
    writeFileSync(dockFile(), img.toPNG())
  } catch {}
})
// the Dock icon's count: agents waiting for you or done while you looked away (none: no badge); and the menu bar's
// item, from the same message so the two never disagree: the count, a menu of those tabs (a click shows one, as a
// notification's does), Open (with the global hotkey) and Quit. tray false: Settings › General › Menu bar hid it
export let tray: Tray | null = null
let trayTabs: MenuItemConstructorOptions[] = [] // the last badge's, for a menu made again as screens come and go
let barWas = -1 // U15: the Dock's progress bar as last set
export let recording = false // the last badge's: Recording mode is on (settings.recording), its item ticked
export let trayNow: TrayState | undefined // the last badge's state (its picture), for a drop's highlight and back
let quietUntil = 0 // U8: the last badge's: quiet until (ms), its picture slashed, End Quiet in the menu
export const quietOn = () => quietUntil > Date.now()
let share = SHARE_IDLE // B2: what a screen share turned on (shareLook)
export const shareOn = () => shareSays(share)
app.whenReady().then(() => (floatHooks.bc = () => (trayMenu(), sendCards(), sendInbox()))) // once every module is in: floater.ts and this one import each other
const quietSet = (o: object) => void rpc('dndSet', o).catch(() => {})
let trayBuilt: Menu | null = null // the menu: the tray's own (a click), or a right click's with Inbox
let lastBadgeCount: string | undefined
let lastTrayIcon = ''
let lastTrayTitle: string | undefined
let lastTrayTip: string | undefined
let lastTrayMenuKey = ''
let lastTrayCtx: Menu | null | undefined
// the app window gone: its count goes with it (index.ts), and the next window's first badge sets both again
export function badgeClear() {
  app.dock?.setBadge((lastBadgeCount = ''))
  tray?.setTitle((lastTrayTitle = ''))
}
export function trayMenu() {
  lastTrayMenuKey = '' // direct call (display or hotkey change): next badge checks fresh
  trayBuilt = Menu.buildFromTemplate([

      ...trayTabs,
      ...(trayTabs.length ? [{ type: 'separator' as const }] : []),
      ...symbols([
      { label: 'New Task…', click: () => quickWin() }, // the quick bar (Q1), over the app you're in
      ...(shareOn() ? [{ label: `Screen shared: ${shareOn()} on`, enabled: false }, { label: 'Pause Once', click: () => shareLook(true) }] : []), // B2
      { label: 'Recording Mode', type: 'checkbox', checked: recording, click: () => void rpc('settingsSet', { recording: !recording }).catch(() => {}) }, // private workspaces hidden
      { label: 'Broadcast Mode', type: 'checkbox', checked: floats.bc === true, click: () => void rpc('settingsSet', { broadcast: floats.bc !== true }).catch(() => {}) }, // secrets and private details covered as drawn
      // U8: Quiet (the daemon's dndSet, as the app): no notifications, sounds, cards or pushes but asks and laki alert's
      quietOn() ? { label: `End Quiet (until ${hhmm(quietUntil)})`, click: () => quietSet({ off: true }) } : { label: 'Quiet', submenu: quietChoices().map((c, i) => ({ label: c.label.replace(/\b[a-z]/g, ch => ch.toUpperCase()), click: () => quietSet(quietChoices()[i].o) /* as it's clicked: a menu built at 8:50 and clicked at 9:05 means tomorrow's 9:00 */ })) },
      { label: 'Screenshot Area…', click: () => screenshot(true) }, // to the new-workspace page, for an agent
      { label: 'Screenshot Screen', ...(screen.getAllDisplays().length > 1 ? { submenu: screenItems() } : { click: () => screenshot(false) }) },
      { label: 'Show and Tell…', ...(keys.tell && { accelerator: keys.tell, registerAccelerator: false }), click: () => tellShot() }, // Q7: a part of the screen, then say what to do with it
      ...(shotOn ? [{ label: 'Screenshot to Laki AI…', ...(keys.shot && { accelerator: keys.shot, registerAccelerator: false }), click: shotAsk }] : []),
      { type: 'separator' },
      { label: `Open ${app.name}`, ...(keys.open && { accelerator: keys.open, registerAccelerator: false }), click: () => show() }, // its global hotkey beside it
      { label: 'Quit', click: () => app.quit() },
      ]),
    ])
  const ctx = barInbox ? null : trayBuilt
  if (tray && ctx !== lastTrayCtx) {
    lastTrayCtx = ctx
    tray.setContextMenu(ctx)
  }
}
// B2 (guards.ts shareStep): while the screen is shared, Recording mode, Broadcast mode and Quiet, with Settings' While
// sharing the screen on (floats.autoRec, the window's word): one ps every 5 s, none while the screen is locked; macOS
// only. pause: Pause Once, here and in the Inbox (cards.ts)
export function shareLook(pause = false) {
  if (!floats.autoRec && !share.sharing) return
  execFile('ps', ['-axco', 'comm'], { timeout: 3000 }, (err, out) => {
    const r = shareStep(share, { on: floats.autoRec === true, sharing: !err && sharingIn(out), recording, broadcast: floats.bc === true, quiet: quietOn(), pause })
    const was = share
    share = r.s
    const { recording: rec, broadcast: bc } = r.set
    const each = [...(rec !== undefined ? [{ recording: rec }] : []), ...(bc !== undefined ? [{ broadcast: bc }] : [])]
    // B36: one change, never one on before the other; refused whole (your organization's policy locks one): each alone
    if (each.length) void rpc('settingsSet', Object.assign({}, ...each)).catch(() => each.length > 1 && each.forEach(x => void rpc('settingsSet', x).catch(() => {})))
    if (r.set.quiet !== undefined) quietSet(r.set.quiet ? { on: true } : { off: true })
    if (JSON.stringify(was) !== JSON.stringify(share)) trayMenu(), sendInbox()
  })
}
if (mac) app.whenReady().then(() => setInterval(() => powerMonitor.getSystemIdleState(1) !== 'locked' && shareLook(), 5000).unref())
// Handoff (macOS, Settings › Remote access › Offer on my nearby devices, off unless on): the remote page's lasting
// address (guards.ts handoffUrl, from the window's view) offered to your nearby Apple devices while Laki is in front;
// dropped as remote access stops or moves, in Recording mode, or with Laki in the background
let handoffWant: string | undefined // what the window says remote access runs at
let handoffSet: string | undefined // what's offered now
function handoffNow() {
  if (!mac) return
  const url = handoffWant && !recording && BrowserWindow.getFocusedWindow() ? handoffWant : undefined
  if (url === handoffSet) return
  handoffSet = url
  if (url) app.setUserActivity('NSUserActivityTypeBrowsingWeb', {}, url)
  else app.invalidateCurrentActivity()
}
ipcMain.on('handoff', (e, r: unknown) => {
  if (!from(e)) return
  handoffWant = handoffUrl(r)
  handoffNow()
})
app.on('browser-window-focus', () => handoffNow())
app.on('browser-window-blur', () => setImmediate(handoffNow)) // another of Laki's windows may take the focus
// D9: remote access that follows the Mac's lock (Settings › Remote access › Start it): the lock and the unlock to the
// daemon, as the app (its token); laki serve has no app, so none
// #1: where you are, for holding phone pushes while you're at the Mac (phone.ts atMac): seconds since your last input and
// the lock, every 15 s and as it locks or unlocks
// a wake says when it slept (away and back's scheduled tasks: schedule.ts awayCheck)
const presence = (more: { slept?: number } = {}) => void rpc('presence', { idle: powerMonitor.getSystemIdleTime(), locked: powerMonitor.getSystemIdleState(1) === 'locked', ...more }).catch(() => {})
let slept: number | undefined
app.whenReady().then(() => {
  powerMonitor.on('suspend', () => (slept = Date.now()))
  powerMonitor.on('resume', () => (presence(slept ? { slept } : {}), (slept = undefined)))
  powerMonitor.on('lock-screen', () => (void rpc('screenLock', { locked: true }).catch(() => {}), presence()))
  powerMonitor.on('unlock-screen', () => (void rpc('screenLock', { locked: false }).catch(() => {}), presence()))
  setInterval(() => presence(), 15_000)
  presence()
})
app.whenReady().then(() => (screen.on('display-added', trayMenu), screen.on('display-removed', trayMenu), screen.on('display-metrics-changed', trayMenu))) // its sizes
// st (Q8, Settings › General › Menu bar's Show state): the state its picture shows (stateOf's), its title's ! and its
// tooltip's words; none (off, or an older page): the filled mark and the count, as before
ipcMain.on('badge', (e, n: number, items: { tab: string; label: string }[] = [], on = true, rec: unknown = false, st?: Partial<TrayInfo>, progress?: unknown, inbox?: unknown, sum?: unknown) => {
  if (!from(e) || isMore(e.sender)) return // the first window's count (a New Window's is the same)
  inboxSet(inbox, sum)
  recording = rec === true
  handoffNow() // Recording mode on: offered nowhere
  protectFloats()
  const count = Number.isInteger(n) && n > 0 ? String(n) : ''
  if (count !== lastBadgeCount) {
    lastBadgeCount = count
    app.dock?.setBadge(count)
  }
  // U15: a Ship at work or a workflow run going (shared/tray.ts dockProgress): -1 none, 2 unknown, else 0 to 1
  const p = typeof progress === 'number' && Number.isFinite(progress) && (progress === 2 || (progress >= -1 && progress <= 1)) ? progress : -1
  if (p !== barWas) win?.setProgressBar((barWas = p) < 0 ? -1 : p, p === 2 ? { mode: 'indeterminate' } : undefined)
  if (!on) return void (tray && (tray.destroy(), inboxHide()) /* as the icon goes, not at each badge: its keys open it with no icon (U192) */, (tray = null), (lastTrayIcon = ''), (lastTrayTitle = lastTrayTip = undefined), (lastTrayMenuKey = ''), (lastTrayCtx = undefined))
  const num = (v: unknown) => (Number.isInteger(v) && (v as number) > 0 ? (v as number) : 0)
  quietUntil = num(st?.quiet) // sent with Show state off too (no state then)
  const info = st && TRAY_STATES.includes(st.state as TrayState) ? { state: st.state as TrayState, needs: num(n), working: num(st.working), blocked: num(st.blocked), ...(num(st.thinking) > 0 && { thinking: num(st.thinking) }), ...(typeof st.who === 'string' && st.who && { who: st.who.slice(0, 80) }), quiet: quietUntil } : undefined
  trayNow = info?.state
  const qOn = quietOn()
  if (!tray) {
    tray = new Tray(trayIcon(info?.state, qOn))
    lastTrayIcon = `${info?.state ?? 'waiting'} ${qOn}`
    lastTrayTitle = lastTrayTip = undefined
    lastTrayMenuKey = ''
    lastTrayCtx = undefined
    tray.on('click', () => barInbox && inboxOpen())
    tray.on('right-click', () => barInbox && trayBuilt && tray?.popUpContextMenu(trayBuilt))
    if (mac) trayDrops(tray)
  }
  const iconKey = `${info?.state ?? 'waiting'} ${qOn}`
  if (iconKey !== lastTrayIcon) {
    lastTrayIcon = iconKey
    tray.setImage(trayIcon(info?.state, qOn))
  }
  const title = info ? trayTitle({ ...info, progress: p }) : count // B19: one working, its name (and the Dock bar's percent)
  if (title !== lastTrayTitle) {
    lastTrayTitle = title
    tray.setTitle(title, { fontType: 'monospacedDigit' })
  }
  const tip = info ? trayTip(info, app.name) : trayTip({ needs: num(n), working: 0, blocked: 0, quiet: quietUntil }, app.name)
  if (tip !== lastTrayTip) {
    lastTrayTip = tip
    tray.setToolTip(tip)
  }
  const normItems = (Array.isArray(items) ? items : []).slice(0, 30).map(i => [String(i.tab), String(i.label).slice(0, 90)] as const)
  const menuKey = JSON.stringify([normItems, recording, floats.bc, share, qOn ? quietUntil : quietChoices()[2].label, barInbox, shotOn, keys.tell, keys.shot, keys.open]) // Quiet's until 9:00 or tomorrow's
  if (menuKey !== lastTrayMenuKey) {
    trayTabs = normItems.map(([tab, label]) => ({ label, click: () => show(tab || undefined) }))
    trayMenu()
    lastTrayMenuKey = menuKey
  }
  dockSet() // Quiet's state comes with it
})
// the Dock's menu (macOS): New Task… (the quick bar, as the menu bar's), up to five agents waiting (the window's list, a
// click shows that tab), Quiet for an Hour or End Quiet (the menu bar's dndSet); built again as either changes
let dockList: DockAgent[] = []
let dockWas = ''
const dockClick = (id: string) => (id === 'new' ? quickWin() : id === 'quiet' ? quietSet({ minutes: 60 }) : id === 'quiet-off' ? quietSet({ off: true }) : id.startsWith('tab:') && show(id.slice(4)))
function dockSet() {
  if (!mac || !app.dock) return
  const items = dockMenu(dockList, quietOn())
  const k = JSON.stringify(items)
  if (k === dockWas) return
  dockWas = k
  app.dock.setMenu(Menu.buildFromTemplate(items.map(i => ('type' in i ? i : (it => (i.id.startsWith('tab:') ? it : symbols([it])[0]))({ label: i.label, click: () => dockClick(i.id) })))))
}
ipcMain.on('dock-menu', (e, list: unknown) => {
  if (!from(e)) return
  dockList = dockAgents(list)
  dockSet()
})
// the Dock's recent items: the projects you open, this Mac's folders (opened again: open-file, below)
let recentWas = ''
ipcMain.on('recent', (e, path: unknown) => {
  if (!from(e) || !mac || !recentOk(path) || path === recentWas) return
  recentWas = path
  app.addRecentDocument(path)
})

// the menu bar's icon: Laki's mark (a chevron and a dot) as a 32×32 template image (@2x), one per state (Q8: shared/
// tray.ts' trayBitmap: idle, working, waiting, blocked), made once each: macOS colors it for a light or dark menu bar
// and the highlight from its alpha alone
const trayIcons = new Map<string, Electron.NativeImage>()
export function trayIcon(state: TrayState = 'waiting', quiet = false, drop = false) {
  const key = `${state}${quiet ? ' quiet' : ''}${drop ? ' drop' : ''}`
  let img = trayIcons.get(key)
  if (!img) {
    img = nativeImage.createFromBitmap(trayBitmap(state, { quiet, drop }), { width: TRAY_PX, height: TRAY_PX, scaleFactor: 2 })
    img.setTemplateImage(true)
    trayIcons.set(key, img)
  }
  return img
}

// the renderer owns ⌘W/⌘N/⌘T/⌘K…: the menu shows each key without registering it (the key still goes to App's
// keys), and a click sends it there as browser-key, as a Browsers page does: a fixed one's key, or one of Settings ›
// Keys' by its id (bound: its keys in keysNow, from the app window's keys IPC, which builds the menu again)
export let keysNow = keyMap()
// to the app window in front: a New Window's when it's the one (else the first, shown)
const toFront = (k: string) => (w => (w ? w.webContents.send('browser-key', k) : (show(), win?.webContents.send('browser-key', k))))([...moreWins].find(w => !w.isDestroyed() && w.isFocused()))
const key = (label: string, accelerator: string, k: string): MenuItemConstructorOptions => ({
  label,
  accelerator,
  registerAccelerator: false,
  click: () => toFront(k),
})
const bound = (label: string, id: KeyId): MenuItemConstructorOptions => ({
  label,
  accelerator: (m => (m ? accel(m, 'CmdOrCtrl') : undefined))(COMBO.exec(keysNow[id])), // none: '' (no keys)
  registerAccelerator: false,
  click: () => toFront(id),
})
export let guestKeysOn = true // U301: Settings › Keys' Laki's keys work inside a page (index.ts reads it)
ipcMain.on('keys', (e, over: unknown, guest?: unknown) => from(e) && ((keysNow = keyMap(over)), (guestKeysOn = guest !== false), appMenu()))
// Labs' New Window (settings.newWindow, from App): File › New Window shown or not
let newWinOn = false
ipcMain.on('new-window-on', (e, on: unknown) => from(e) && !isMore(e.sender) && typeof on === 'boolean' && on !== newWinOn && ((newWinOn = on), appMenu()))
// View's Hide Sidebar or Show Sidebar, as the app window's sidebar is (sidebar-state: shown or not)
let sideShown = true
ipcMain.on('sidebar-state', (e, on: unknown) => from(e) && !isMore(e.sender) && typeof on === 'boolean' && on !== sideShown && ((sideShown = on), appMenu()))
// U182: the Workspace menu, as the app window's workspace is (menu-state; a New Window's isn't heard)
let wsState: MenuState = { ws: false, review: false, ship: false, archive: false, bots: false }
ipcMain.on('menu-state', (e, v: unknown) => {
  const s = from(e) && !isMore(e.sender) ? menuStateOk(v) : undefined
  if (s && JSON.stringify(s) !== JSON.stringify(wsState)) (wsState = s), appMenu()
})
const wsItems = (): MenuItemConstructorOptions[] =>
  wsMenu(wsState).map(i => ('type' in i ? i : { ...(i.id === 'step' ? bound(i.label, 'step') : { label: i.label }), enabled: i.enabled, click: () => (win ? (show(), win.webContents.send('browser-key', `ws:${i.id}`)) : toFront(`ws:${i.id}`)) })) // the first window's, whose workspace it says, not a New Window's in front; the first closed (Linux): that one's
// a menu of the bar opened while Fn is down: its hold ends (floater.ts fnCut); macOS says it of each menu, not of the
// bar. ponytail: the top menus only, a submenu opens from one of them
const fnHooked = (m: Menu) => (m.items.forEach(i => i.submenu?.on('menu-will-show', fnCut)), m)
export const appMenu = () => Menu.setApplicationMenu(
  fnHooked(Menu.buildFromTemplate(([
    {
      label: app.name,
      submenu: [
        { label: `About ${app.name}`, click: () => openLink('laki://about') }, // the renderer's: with the website
        { label: 'Check for Updates…', click: () => (openLink('laki://settings/general?spot=Updates'), void updates.check()) },
        { type: 'separator' },
        bound('Settings…', 'settings'),
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
        { label: `Quit ${app.name} Completely`, click: quitCompletely },
      ],
    },
    {
      label: 'File',
      submenu: [
        bound('New Workspace…', 'newWs'),
        bound('New Tab', 'newTab'),
        { label: 'New Window', accelerator: 'Alt+CmdOrCtrl+N', visible: newWinOn, enabled: newWinOn, click: () => void moreWin() },
        key('Open Project Folder…', 'CmdOrCtrl+O', 'o'),
        { type: 'separator' },
        bound('Go to File…', 'files'),
        bound('Search in Files…', 'searchText'),
        key('Open in Editor', 'CmdOrCtrl+E', 'e'),
        { type: 'separator' },
        bound('Close Tab', 'closeTab'),
        bound('Reopen Closed Tab', 'reopenTab'),
        { type: 'separator' },
        bound('Stop All Agents…', 'stopAll'),
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'pasteAndMatchStyle', accelerator: 'Shift+CommandOrControl+V' }, // #10: a long paste as text in a prompt box, not a file
        { role: 'delete' },
        { role: 'selectAll' },
        { type: 'separator' },
        bound('Find…', 'find'),
        bound('Search Chats…', 'chatSearch'),
      ],
    },
    {
      label: 'View',
      submenu: [
        bound(sideShown ? 'Hide Sidebar' : 'Show Sidebar', 'sidebar'),
        bound('Filter the Sidebar', 'filter'),
        bound('Workspace Info', 'info'),
        key('Changes', 'CmdOrCtrl+D', 'd'),
        { type: 'separator' },
        bound('Command Palette…', 'palette'),
        { label: 'Customize Toolbar…', click: () => openLink('laki://toolbar') },
        { label: 'Watch', click: () => openLink('laki://watch') }, // every agent at work, big: a board to read from across the room
        { type: 'separator' },
        key('Bigger Text in This Tab', 'CmdOrCtrl+Plus', '='),
        key('Smaller Text in This Tab', 'CmdOrCtrl+-', '-'),
        key('Default Text Size in This Tab', 'CmdOrCtrl+0', '0'),
        { type: 'separator' },
        { role: 'togglefullscreen' },
        { type: 'separator' },
        { role: 'reload' },
        { role: 'toggleDevTools' },
      ],
    },
    {
      label: 'Go',
      submenu: [
        bound('Back', 'back'),
        bound('Forward', 'forward'),
        { type: 'separator' },
        bound('Next That Needs You', 'next'),
        key('Previous Workspace', 'CmdOrCtrl+Up', 'ArrowUp'),
        key('Next Workspace', 'CmdOrCtrl+Down', 'ArrowDown'),
        { type: 'separator' },
        { label: 'Board', click: () => openLink('laki://board') },
        { label: 'Scheduled Tasks', click: () => openLink('laki://schedules') },
        ...(wsState.bots ? [{ label: 'Bots', click: () => openLink('laki://bots') }] : []),
        { label: 'Usage', click: () => openLink('laki://usage') },
      ],
    },
    { label: 'Workspace', submenu: wsItems() },
    // macOS's own Window menu (its windows listed, Bring All to Front, tiling and Move to a display); elsewhere ours
    { ...(process.platform === 'darwin' ? { role: 'windowMenu' } : { label: 'Window' }), submenu: [{ role: 'minimize' }, { role: 'zoom' }, { type: 'separator' }, bound('Show Next Tab', 'tabNext'), bound('Show Previous Tab', 'tabPrev'), ...(process.platform === 'darwin' ? [{ type: 'separator' }, { role: 'front' }] : [])] },
    {
      role: 'help',
      submenu: [
        bound(`${app.name} Help`, 'help'),
        { label: 'Get Started Again…', click: () => openLink('laki://onboard') }, // the first steps, after Don't show again too
      ],
    },
  ] as MenuItemConstructorOptions[]).map(m => (Array.isArray(m.submenu) ? { ...m, submenu: symbols(m.submenu) } : m)))), // the bar's own names: none
)
