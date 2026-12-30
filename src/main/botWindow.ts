// B40: a bot detached (its ⋯ or right click › Detach, or its row dragged out of Laki): its chat alone (?window=bot,
// NewWindow.tsx BotWindow) in a panel over every app and Space, one per bot. Where each was and whether it was out at quit
// in bot-windows.json (userData); hidden while an app window in front shows that bot's chat (shared/botWindow.ts). Every
// handler checks its sender: an app window's, or that bot window's own (Open in Laki)
import { app, autoUpdater, type BrowserWindow, ipcMain, screen } from 'electron'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { writeAtomic } from '../shared/conn.ts'
import { BOT_WIN, type BotAt, botHides, botPlace } from '../shared/botWindow.ts'
import { appWin, fromApp, isMore, moreWins, openLink, panelWin, win } from './index.ts'

const ID = /^[\w-]{1,64}$/
const wins = new Map<string, BrowserWindow>()
const seen = new Map<number, string>() // an app window's webContents → the bot whose chat it shows
let quitting = false
app.on('before-quit', () => void (quitting = true))
autoUpdater.on('before-quit-for-update', () => void (quitting = true)) // an update closes the windows before app's before-quit (index.ts)
export const botWins = () => [...wins.values()]

const file = () => join(app.getPath('userData'), 'bot-windows.json')
const kept = (): Record<string, BotAt> => {
  try {
    const v = JSON.parse(readFileSync(file(), 'utf8'))
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  } catch {
    return {}
  }
}
function keep(bot: string, open: boolean) {
  const w = wins.get(bot)
  const all = kept()
  all[bot] = { ...(w && !w.isDestroyed() ? w.getNormalBounds() : all[bot]), open }
  try {
    writeAtomic(file(), JSON.stringify(all), 0o600)
  } catch {}
}
const appWins = () => [win, ...moreWins].filter((w): w is BrowserWindow => !!w && !w.isDestroyed())
const tell = () => appWins().forEach(w => w.webContents.send('bot-floating', [...wins.keys()]))
function sync() {
  const now = appWins().map(w => ({ focused: w.isFocused(), bot: seen.get(w.webContents.id) }))
  for (const [bot, w] of wins) {
    if (w.isDestroyed() || !ready.has(w)) continue
    const hide = botHides(bot, now)
    if (hide && w.isVisible()) w.hide()
    else if (!hide && !w.isVisible() && !app.isHidden?.()) w.showInactive() // ⌘H (macOS's alone): away with the rest of Laki
  }
}
const ready = new WeakSet<BrowserWindow>()
function open(bot: string, at?: { x: number; y: number }) {
  const had = wins.get(bot)
  if (had && !had.isDestroyed()) return void (had.show(), had.focus())
  const w = panelWin({ window: 'bot', bot }, BOT_WIN.width, BOT_WIN.height, { minWidth: BOT_WIN.minWidth, minHeight: BOT_WIN.minHeight })
  const place = botPlace(screen.getAllDisplays().map(d => d.workArea), kept()[bot], at)
  if (place) w.setBounds(place)
  wins.set(bot, w)
  let later: ReturnType<typeof setTimeout> | undefined
  for (const ev of ['resize', 'move'] as const) w.on(ev as 'resize', () => (clearTimeout(later), (later = setTimeout(() => wins.get(bot) === w && keep(bot, true), 500))))
  w.on('close', () => (clearTimeout(later), keep(bot, quitting)))
  w.on('closed', () => wins.get(bot) === w && (wins.delete(bot), tell()))
  w.once('show', () => (ready.add(w), setTimeout(sync, 200))) // its focus settled first: detached from that bot's own chat, it stays in front
  keep(bot, true)
  tell()
}
for (const ev of ['browser-window-focus', 'browser-window-blur'] as const) app.on(ev as 'browser-window-focus', () => void (wins.size && setTimeout(sync, 50))) // from one window to another: both events first

ipcMain.on('bot-float', (e, bot: unknown, on: unknown, at: unknown) => {
  if (!fromApp(e) || !appWin(e) || typeof bot !== 'string' || !ID.test(bot)) return
  if (on === false) return void wins.get(bot)?.close()
  const p = at as { x?: unknown; y?: unknown } | undefined
  open(bot, p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: Number(p.x), y: Number(p.y) } : undefined)
})
// an app window as it loads: the bots out now; the first one's opens the ones out at quit again
let again = false
ipcMain.handle('bot-floating', e => {
  if (!fromApp(e) || !appWin(e)) return []
  if (!again && !isMore(e.sender)) for (const [bot, at] of ((again = true), Object.entries(kept()))) if (at?.open === true && ID.test(bot)) open(bot)
  return [...wins.keys()]
})
ipcMain.on('bot-seen', (e, bot: unknown) => {
  if (!fromApp(e) || !appWin(e)) return
  if (typeof bot === 'string' && ID.test(bot)) seen.set(e.sender.id, bot)
  else seen.delete(e.sender.id)
  sync()
})
// its Open in Laki: that bot's page in the app window, this one closed
ipcMain.on('bot-back', (e, tab: unknown) => {
  const it = [...wins].find(([, w]) => !w.isDestroyed() && w.webContents === e.sender)
  if (!it || !fromApp(e)) return
  openLink(`laki://bots/${it[0]}${typeof tab === 'string' && /^[a-z]{1,20}$/.test(tab) ? `?tab=${tab}` : ''}`)
  if (tab === undefined) it[1].close()
})
