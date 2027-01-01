// notifications and cards on screen: a notification with its buttons (notify), the cards for what's marked important
// (addCard: ask.html at the bottom right, over every app), the menu bar's Inbox (the same page as a popover), their
// choices (ask-act), Laki AI's words for a command (ask-explain), Open, ×, Close all, a timer's sound; each IPC handler
// checks its sender (the app window, the cards' window, the Inbox's)
import { app, BrowserWindow, ipcMain, nativeImage, nativeTheme, Notification, screen, shell } from 'electron'
import { appendFileSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { floatOpts, floats, guardFloat, talkW } from './floater.ts'
import { rpc } from '../shared/conn.ts'
import { cardPick, type Heard as Written, heardOf } from '../shared/talk.ts'
import { CLICK } from '../shared/island.ts'
import type { Peek } from '../shared/tray.ts'
import { answerCall, changedPath, inboxCards } from '../shared/tray.ts'
import { bulkOk, bulkPick, OPEN_TAB } from '../shared/ask.ts'
import { inboxAt, inboxFed, type NoteAt, type NoteEvent, noteOf, noteStep } from './guards.ts'
import { from, fromApp, isMore, mac, notifyLog, openLink, pageURL, quickWin, show, win } from './index.ts'
import { shareLook, shareOn, tray } from './menu.ts'

// sound: a macOS sound's name (Settings › General), 'none', or unset: the default. actions: buttons (a waiting agent's
// choices, or a permission prompt's Allow and Deny; macOS shows the first with the Alerts style and the rest under
// Options, all under Options with Banners): each answers its menu straight through the daemon (the window may be
// closed by then), by its number and words, or Allow / Deny by first and last. Kept until used or closed: a
// collected Notification's events never come
// B11: the held turns' cards up (Risk Hold), the newest last: what the talk pill's keep or undo answers
export const heldAlerts = new Set<string>()
export const heldTell = () => talkW && !talkW.isDestroyed() && talkW.webContents.send('talk-held', [...heldAlerts].at(-1) ?? '')
type NoteAction = { text: string; scope?: string /* a standing permission's choice in full: the card draws its rule */; reply?: boolean; stop?: boolean; n?: number; label?: string; pick?: 'first' | 'last'; bot?: { chat: string; id: string; n: number } /* B38: a bot's question's option */; flow?: { id: string; n: number; q: string } /* B8: a workflow run's choice */; tool?: { req: string; allow: string }; alert?: { id: string; choice: string } } // tool: an extension's tool call, answered (widgetToolAnswer); alert: laki alert's choice (alertAnswer)
const notes = new Set<Notification>()
// U176: the ones that go by themselves (guards.ts noteStep), each by its number
let noteN = 0
let noted: NoteAt[] = []
const live = new Map<number, Notification>()
function noteDo(e: NoteEvent) {
  const { kept, close } = noteStep(noted, e)
  noted = kept
  for (const id of 'gone' in e ? [e.gone] : close) {
    const n = live.get(id)
    live.delete(id)
    if (!n || 'gone' in e) continue
    notes.delete(n)
    try {
      n.close()
    } catch {} // closed already, or macOS dropped it
  }
}
app.on('will-quit', () => noteDo({ quit: true }))
// macOS showing none of Laki's notifications (turned off in System Settings › Notifications): a notification's
// 'failed', till one shows again; the window hears each change (notify-blocked: Settings › Notifications' line, a toast
// once a run) and asks as it loads. Linux: libnotify says nothing, never set
let notifyBlocked = false
const blockedSay = (on: boolean) => {
  if (notifyBlocked === on) return
  notifyBlocked = on
  if (win && !win.isDestroyed()) win.webContents.send('notify-blocked', on)
}
ipcMain.handle('notify-blocked', e => from(e) && notifyBlocked)
ipcMain.on('notify-settings', e => from(e) && mac && void shell.openExternal('x-apple.systempreferences:com.apple.Notifications-Settings.extension'))
// card: something marked important (a workspace, a timer, a reminder, laki alert) as a card on screen instead (addCard):
// ask, a waiting agent's (its change's diff with it); alert, laki alert's id (its choices answer it, its × too); tone,
// its edge's color
type CardOpts = { image?: unknown /* U57: an alert's picture's name */; progress?: unknown; note?: unknown /* words may come with its pick */; held?: unknown /* B11: a held turn's alert */; diff?: unknown; ask?: unknown; alert?: unknown; tone?: unknown; origin?: unknown; explain?: unknown; secret?: unknown }
ipcMain.on('notify', (e, title: string, body: string, to: string, sound?: string, actions?: NoteAction[], card?: CardOpts, speak?: unknown, what?: unknown) => {
  if (!fromApp(e) || isMore(e.sender)) return // a New Window's: the first window's notifications are the ones
  const click = typeof to === 'string' && to.startsWith(CLICK) ? to : undefined // U138: no tab of its own: what its click does, in the window
  const tab = click ? '' : to
  // Settings › Voice › Speak asks, Speak when done: the renderer's spokenNote, read out by the app window, never over the talk key
  // B11: but a held turn's, urgent: though a pill is open (in a conversation the pill says it itself: talk-note)
  const held = card?.held === true && typeof card.alert === 'string'
  if (held) heldAlerts.add(card!.alert as string), heldTell()
  if (typeof speak === 'string' && speak && (!(talkW && !talkW.isDestroyed()) || (held && !floats.talkConvo)) && win && !win.isDestroyed()) win.webContents.send('speak', speak.slice(0, 400))
  if (notifyLog) appendFileSync(notifyLog, JSON.stringify({ title, body, tab, sound, actions, ...(card && { card: true }) }) + '\n') // smoke tests
  const named = typeof sound === 'string' && /^[A-Za-z]+$/.test(sound) && sound !== 'none'
  const buttons = (Array.isArray(actions) ? actions : []).filter(a => typeof a?.text === 'string' && (a.reply === true || a.stop === true || Number.isInteger(a.n) || a.pick === 'first' || a.pick === 'last' || typeof a.tool?.req === 'string' || (typeof a.alert?.id === 'string' && typeof a.alert.choice === 'string'))).slice(0, 9).map(a => (a.scope === undefined || typeof a.scope === 'string' ? a : { ...a, scope: undefined }))
  if (card && typeof card === 'object') {
    if (sound !== 'none') execFile('afplay', [`/System/Library/Sounds/${named ? sound : 'Glass'}.aiff`], () => {})
    const t = typeof tab === 'string' ? tab : ''
    const ask = card.ask === true && !!t
    const alert = typeof card.alert === 'string' && /^[\w-]{1,40}$/.test(card.alert) ? card.alert : ''
    const actions = alert ? buttons.filter(a => a.alert?.id === alert) : buttons.filter(a => !a.tool && !a.alert && !a.reply)
    // S10: a laki alert has a tone of its own, never an ask's (a permission prompt's), and its origin line from the daemon
    const tone = alert ? 'alert' : ask ? 'ask' : ['ok', 'bad'].includes(card.tone as string) ? (card.tone as Card['tone']) : 'info'
    const origin = alert && typeof card.origin === 'string' ? card.origin.slice(0, 200) : undefined
    const pic = alert && typeof card.image === 'string' ? card.image.slice(0, 200) : undefined
    if (pic) void cardPic(alert)
    return addCard({ ...(pic && { pic }), ...(alert && progressOf(card.progress)), ...(alert && card.note === true && { note: true as const }), key: alert ? `alert:${alert}` : t ? `tab:${t}` : `n:${++cardN}`, tab: t, ...(click && { open: click }), ask, tone, at: Date.now(), title: String(title), body: String(body), ...(typeof card.diff === 'string' && { diff: card.diff }), ...(origin && { origin }), ...(ask && card.explain === true && { explain: true }), ...(ask && typeof card.secret === 'string' && card.secret && { secret: card.secret.slice(0, 600) }), actions })
  }
  // U15: an agent's free-text question (no menu, not Allow/Deny): a Reply field (macOS), its text sent to the tab as one
  // typed in the window would be (the daemon's send: its rules, Recording mode, the policy), then its card on screen goes
  const reply = mac && !!tab && typeof tab === 'string' && buttons.some(a => a.reply)
  const shown = buttons.filter(a => !a.reply)
  const { kind, group } = noteOf(what) // U176
  const id = ++noteN
  const n = new Notification({ title, body, ...(mac && group), silent: sound === 'none', ...(named && { sound }), actions: shown.map(a => ({ type: 'button' as const, text: a.text.slice(0, 60) })), ...(reply && { hasReply: true, replyPlaceholder: 'Your answer' }) })
  const done = () => (notes.delete(n), noteDo({ gone: id }))
  n.on('click', () => (done(), show(click ?? tab)))
  n.on('reply', (_ev, text) => {
    done()
    const t = typeof text === 'string' ? text.trim() : ''
    if (!reply || !t) return // empty: nothing sent
    rpc('send', { target: tab, text: t.slice(0, 20000), whenIdle: true, steer: true, agent: true, words: true }).then( // B31: never keys into a menu that came up since: queued then
      () => dropCards(c => c.key !== `tab:${tab}`),
      (e: Error) => addCard({ key: `reply:${tab}`, tab, ask: false, tone: 'bad', at: Date.now(), title: `Not sent: ${e.message}`, body: t.slice(0, 2000), actions: [] }), // what you wrote stays on it, Open goes there
    )
  })
  n.on('action', (_ev, i) => {
    done()
    const a = shown[i]
    if (a?.tool) rpc('widgetToolAnswer', { req: a.tool.req, allow: a.tool.allow }).catch(() => {})
    else if (a?.stop) rpc('longStop', { tab }).catch(() => show(tab)) // a long turn's Stop: its Esc, if that turn still runs
    else if (a) rpc('answer', { tab, ...(a.n ? { n: a.n, label: typeof a.label === 'string' ? a.label : undefined } : { pick: a.pick }) }).catch(() => show(tab)) // it moved on: look
  })
  n.on('close', done)
  n.on('show', () => blockedSay(false))
  n.on('failed', () => (done(), blockedSay(true))) // macOS refused it: Laki's notifications are off there
  notes.add(n)
  if (kind && tab && typeof tab === 'string') noteDo({ add: { id, tab, kind } }), live.set(id, n)
  if (notes.size > 50) notes.delete(notes.values().next().value!) // ponytail: the oldest go; Notification Center keeps them for days
  n.show()
})

// cards on screen (what's marked important: a workspace's asks and finishes, a timer, a reminder): a card each at the
// bottom right of the screen the pointer was on as the first came, over every app, Space and full-screen app (a panel:
// no focus taken, a click lands at once), stacked, the newest on top. key: one per tab (its ask, its finish: the newer
// replaces it), else its own. An ask stays until it's answered there or anywhere else (asking: the tabs still
// waiting), any card until it's opened or closed (×, Close all)
export type Card = {
  open?: string /* U138: with no tab: what its Open does, in the window (CLICK) */; pic?: string /* U57: an alert's picture, its name */; thumb?: string /* and small, a data URL, once read */; progress?: { at: number; label?: string }; note?: true; to?: string /* B8: a run's page (a laki:// link): its Open */; click?: true /* a run's confirm: no key answers it */; peek?: Peek /* the Inbox's finished one (tray.ts peekOf) */; key: string; tab: string; ask: boolean; tone: 'ask' | 'ok' | 'bad' | 'info' | 'alert'; at: number; title: string; body: string; diff?: string; origin?: string; actions: NoteAction[]; error?: string; explain?: boolean;
  secret?: string /* X1: a secret in the ask, in words (ask.ts secretText) */; said?: Said; askAt?: number /* the Inbox's: which ask (an explanation is its own) */; reply?: boolean /* the Inbox's finished one: a quick reply */; safe?: boolean /* the Inbox's: one Allow N safe may answer (tray.ts inboxOf) */; heard?: Heard } // explain: a command ask's ?; said: what Laki AI made of it (ask-explain)
type Said = 'loading' | { err: string } | { does: string; outside: boolean; undo: string; cut?: boolean }
const CARD_W = 380
// U57: an alert's progress, as the daemon made it (alertProgress), and its picture: read through the daemon (popupFile:
// its path checked again there), shrunk to twice the card's width; one that can't be read leaves the card as it is
const progressOf = (p: unknown): { progress?: { at: number; label?: string } } => (o => (o && typeof o.at === 'number' && Number.isFinite(o.at) ? { progress: { at: Math.min(100, Math.max(0, o.at)), ...(typeof o.label === 'string' && { label: o.label.slice(0, 80) }) } } : {}))(p as { at?: unknown; label?: unknown } | null | undefined)
const THUMB_W = 680
async function cardPic(id: string) {
  const r = (await rpc('popupFile', { id: `${id}-pic`, n: 0 }).catch((e: Error) => console.warn(`alert ${id}: no picture (${e.message})`))) as { image?: string } | undefined
  const img = r?.image ? nativeImage.createFromDataURL(r.image) : undefined
  const c = cards.find(x => x.key === `alert:${id}`)
  if (!c || !img || img.isEmpty()) return
  c.thumb = (img.getSize().width > THUMB_W ? img.resize({ width: THUMB_W, quality: 'good' }) : img).toDataURL()
  sendCards()
}
// its thumbnail clicked: Laki forward with the whole picture in its window (useDaemon's onAlertPic), the card still waiting
ipcMain.on('ask-pic', (e, key: unknown) => {
  const c = cardOf(e, key)
  if (!c?.pic || !win || win.isDestroyed()) return
  app.focus({ steal: true })
  show(c.tab || undefined) // its picture opens there, not what its Open does
  win.webContents.send('alert-pic', c.key.slice(6))
})
export let cards: Card[] = []
let cardN = 0
export let cardWin: BrowserWindow | null = null
export let cardAt: Electron.Rectangle | null = null // the screen's work area it's in, while it shows
export function addCard(c: Card) {
  cards = [c, ...cards.filter(x => x.key !== c.key)].slice(0, 20) // ponytail: the oldest past 20 go
  if (!cardWin || cardWin.isDestroyed()) {
    const w = (cardWin = new BrowserWindow(floatOpts(CARD_W, 120)))
    guardFloat('ask', w)
    w.setAlwaysOnTop(true, 'screen-saver') // over other apps' floating windows too
    w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true })
    w.webContents.on('will-navigate', e => e.preventDefault())
    w.webContents.setWindowOpenHandler(({ url }) => (/^(https?:\/\/|mailto:)/i.test(url) && void shell.openExternal(url), { action: 'deny' })) // a card's link (its Markdown's: target _blank): the browser
    w.webContents.on('did-finish-load', sendCards)
    w.on('closed', () => cardWin === w && ((cardWin = null), (cardAt = null)))
    w.loadURL(pageURL('ask.html'))
  } else sendCards()
}
export const sendCards = () => (cards.length ? cardWin?.webContents.send('ask-cards', cards, floats.colors, floats.bc === true ? { bc: true } : undefined, floats.cycle) : (cardWin?.hide(), (cardAt = null)))
// a screen gone: the cards on one that's there (the bubbles' own listener places them; neither reads the other's)
app.whenReady().then(() => screen.on('display-removed', () => cards.length && ((cardAt = null), sendCards()))) // their page says its height again
export const dropCards = (keep: (c: Card) => boolean) => {
  const still = cards.filter(keep)
  if (still.length !== cards.length) (cards = still), sendCards()
}
const cardSender = (e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) => !!cardWin && !cardWin.isDestroyed() && e.sender === cardWin.webContents
const cardOf = (e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent, key: unknown) => (typeof key === 'string' ? (cardSender(e) ? cards : inboxSender(e) ? inboxList : []).find(x => x.key === key) : undefined)

// the menu bar's Inbox (Settings › General › Menu bar click: Inbox): a left click on the tray opens a panel under it
// (ask.html?window=inbox: the cards' page) with what the app window lists (tray.ts inboxOf, sent with the badge: the
// asks with their choices, then the ones at work), New task… (the quick bar), closed as it loses the focus or on Esc; a
// right click pops the tray's menu. The popover's material, solid with Reduce transparency
const INBOX_W = 360
export let inboxWin: BrowserWindow | null = null
let inboxList: Card[] = []
let inboxSum: { today?: string; quiet?: { until: number; open?: true } } = {} // its Today line (the app window's: costs on, not in Recording mode), Quiet's state
let inboxShow = false // opened by a click: shown at its next size (the page's), not on every list update
let inboxHid = 0 // when the blur hid it: the tray's own click (which blurred it) doesn't open it again
export let barInbox = false
const inboxSender = (e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) => !!inboxWin && !inboxWin.isDestroyed() && e.sender === inboxWin.webContents && from(e, 'inbox')
export const inboxHide = () => ((inboxShow = false), inboxWin?.isDestroyed() || inboxWin?.hide())
export const sendInbox = () => inboxWin && !inboxWin.isDestroyed() && inboxWin.webContents.send('ask-cards', inboxList, floats.colors, { ...inboxSum, ...(shareOn() && { share: shareOn() }) /* B32 */, ...(floats.cloudVoice === true && { voice: true }), ...(floats.bc === true && { bc: true }) }, floats.cycle) // voice: as it is now (Settings › Voice changes no badge)
const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '')
export function inboxOpen() {
  if (inboxWin?.isVisible() || Date.now() - inboxHid < 300) return inboxHide() // its second click closes it
  inboxShow = true
  if (inboxWin && !inboxWin.isDestroyed()) return sendInbox()
  const solid = nativeTheme.prefersReducedTransparency
  const w = (inboxWin = new BrowserWindow({ ...floatOpts(INBOX_W, 160), hasShadow: true, roundedCorners: true, ...(solid ? { transparent: false, backgroundColor: nativeTheme.shouldUseDarkColors ? '#1f2128' : '#f4f5f7' } : { vibrancy: 'popover', visualEffectState: 'active' }) }))
  guardFloat('inbox', w)
  w.setAlwaysOnTop(true, 'pop-up-menu')
  w.on('blur', () => (inboxHide(), (inboxHid = Date.now())))
  w.webContents.on('will-navigate', e => e.preventDefault())
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  w.webContents.on('did-finish-load', sendInbox)
  w.on('closed', () => inboxWin === w && (inboxWin = null))
  w.loadURL(pageURL('ask.html', `?window=inbox${solid ? '&solid' : ''}`))
}
// the app window's list for the Inbox, with each badge (inbox: none, an older page or Menu bar click isn't Inbox)
let lastInboxKey = ''
export function inboxSet(inbox: unknown, sum?: unknown) {
  const { fed, click } = inboxFed(mac, inbox, sum)
  barInbox = click // Menu bar click: Inbox (macOS: a tray's left and right clicks are its own)
  const today = sum && typeof sum === 'object' ? str((sum as { today?: unknown }).today, 60) : ''
  const q = sum && typeof sum === 'object' ? (sum as { quiet?: { until?: unknown; open?: unknown } }).quiet : undefined
  const quiet = q && typeof q.until === 'number' && Number.isFinite(q.until) ? { until: q.until, ...(q.open === true && { open: true as const }) } : undefined
  const key = fed ? JSON.stringify([inbox, today, quiet]) : ''
  if (key === lastInboxKey) {
    if (!fed) inboxHide()
    return
  }
  lastInboxKey = key
  inboxList = inboxCards(inbox, inboxList)
  inboxSum = { ...(today && { today }), ...(quiet && { quiet }) }
  if (inboxWin?.isVisible()) sendInbox()
  else if (!fed) inboxHide()
}
// its Today line: the Usage page in Laki's window
ipcMain.on('inbox-usage', e => inboxSender(e) && (inboxHide(), openLink('laki://usage')))
// Quiet: Do not disturb for 30 minutes or an hour, or End (0)
ipcMain.on('inbox-quiet', (e, m: unknown) => inboxSender(e) && (m === 30 || m === 60 || m === 0) && void rpc('dndSet', m ? { minutes: m } : { off: true }).catch(() => {}))
// a finished one's quick reply: to its agent (the daemon's send), from here: Laki's window not brought up
ipcMain.on('inbox-share', e => inboxSender(e) && shareLook(true)) // B32: its Pause once
ipcMain.handle('inbox-reply', async (e, key: unknown, text: unknown) => {
  const c = cardOf(e, key)
  if (!inboxSender(e) || !c?.reply) return { error: 'not one to reply to' }
  const t = str(text, 20001).trim()
  if (!t || t.length > 20000) return { error: t ? 'too long: 20,000 characters at most' : 'nothing to send' }
  return rpc<{ queued?: number; steered?: boolean }>('send', { target: c.tab, text: t, whenIdle: true, steer: true, agent: true }).then(r => ({ ...(r.queued && { queued: r.queued }) }), (err: Error) => ({ error: err.message }))
})
// its mic: what was said, written down by the daemon (voiceText) with the engine Settings › Voice has (floats.cloudVoice:
// Laki records, Cloud or Local Whisper; off, the Mac's dictation, which this window has no field for)
ipcMain.handle('inbox-voice', async (e, audio: unknown, key: unknown) => {
  if (!inboxSender(e) || floats.cloudVoice !== true) return { error: 'Enable Cloud or Local Whisper in Settings › Voice' }
  if (typeof audio !== 'string' || !audio || audio.length > 25_000_000) return { error: 'no recording' }
  const c = cardOf(e, key) // B33: its workspace's names are known first
  return rpc<Written>('voiceText', { audio, ...(c?.tab && { ws: c.tab }) }).then(heardOf).catch((err: Error) => ({ error: err.message }))
})
// Allow N safe: each card marked safe, checked again against the daemon's view now (still waiting on the same ask, bulkOk
// still: never a standing or broad choice, a risky command, a secret or a plan) and answered with its plain yes
// (bulkPick, its words with it: refused if the menu changed); the others left as they are, counted
ipcMain.handle('inbox-allow-safe', async e => {
  if (!inboxSender(e)) return { allowed: 0, left: 0 }
  const want = inboxList.filter(c => c.ask && c.safe && c.askAt !== undefined)
  const tabs = new Map(((await rpc('state').catch(() => undefined))?.tabs ?? []).map(t => [t.id, t]))
  let allowed = 0
  for (const c of want) {
    const t = tabs.get(c.tab)
    const pick = t?.ask && t.ask.at === c.askAt && bulkOk(t, t.sandbox === true && t.perm !== 'bypassPermissions') ? bulkPick(t.ask, true) : undefined
    if (pick) await rpc('answer', { tab: c.tab, n: pick.n, label: pick.label }).then(() => (allowed++, (inboxList = inboxList.filter(x => x !== c))), () => {})
  }
  sendInbox()
  return { allowed, left: want.length - allowed }
})
// New task…: the quick bar with what was typed
ipcMain.on('inbox-new', (e, text: unknown) => inboxSender(e) && (inboxHide(), quickWin(str(text, 20000).trim() || undefined)))
// its height (the page's, every card in it), kept to the screen; bottom right of the work area
ipcMain.on('ask-size', (e, h: unknown) => {
  if (inboxSender(e) && typeof h === 'number' && h > 0) {
    const b = tray?.getBounds()
    const at = b && screen.getDisplayNearestPoint({ x: b.x, y: b.y })
    inboxWin!.setBounds(inboxAt(Math.round(h), INBOX_W, at && { icon: b, ...at }, screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea))
    if (inboxShow && !inboxWin!.isVisible()) inboxWin!.show(), inboxWin!.focus() // its keys: 1-9, Esc
    return
  }
  if (!cardSender(e) || typeof h !== 'number' || !(h > 0) || !cards.length) return
  cardAt ??= screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
  const height = Math.round(Math.min(h, cardAt.height - 24))
  cardWin!.setBounds({ x: cardAt.x + cardAt.width - CARD_W - 12, y: cardAt.y + cardAt.height - height - 12, width: CARD_W, height })
  if (!cardWin!.isVisible()) cardWin!.showInactive()
})
// a choice: its menu answered as the notification's would be; refused (it moved on): said on the card
ipcMain.handle('ask-act', async (e, key: unknown, i: unknown, say: unknown) => { // say: B12: a no's words; U57: an alert's note
  const c = cardOf(e, key)
  const a = c && typeof i === 'number' ? c.actions[i] : undefined
  if (!c || !a) return
  if (c.heard) unheard() // a click: the spoken answer waiting on it doesn't go
  try {
    if (a.alert) {
      await rpc('alertAnswer', { id: a.alert.id, choice: a.alert.choice, ...(c.note && typeof say === 'string' && { note: say }) })
      if (c.tab && a.alert.choice === OPEN_TAB) app.focus({ steal: true }), show(c.tab) // the daemon only selects it: Laki forward too
    }
    else if (a.flow) await rpc('flowAnswer', a.flow)
    else if (a.bot) await Promise.race([rpc('aiAnswer', a.bot), new Promise(r => setTimeout(r, 1500))]) // B38: it ends with the bot's whole turn; a refusal (answered meanwhile) comes at once
    else await rpc('answer', answerCall(c.tab, a, say))
    if (inboxSender(e)) (inboxList = inboxList.filter(x => x !== c)), sendInbox()
    else dropCards(x => x !== c)
  } catch (err) {
    c.error = `${(err as Error).message}: open ${c.tab ? 'its tab' : 'Laki'}`
    if (inboxSender(e)) sendInbox()
    else sendCards()
  }
})
// Settings › Voice › Answer cards (floats.talkCards): the talk pill's words for the newest ask card on screen, one of
// its tab's choices (talk.ts cardPick on floats' ask for it), shown on the card HEARD_MS, then answered as its click
// would (with a no's words as say); the pill's any key (talk-card-stop), a click on the card or its × stops it. A
// refused one (a standing choice, a risky command, a secret, a plan) or no match: the card says so, nothing is sent
type Heard = { said: string; pick?: string; refuse?: string; none?: boolean }
const HEARD_MS = 2000
let heardT: ReturnType<typeof setTimeout> | undefined
const unheard = () => ((heardT = void clearTimeout(heardT)), cards.forEach(c => delete c.heard))
const fromPill = (e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) => !!talkW && !talkW.isDestroyed() && e.sender === talkW.webContents
ipcMain.handle('talk-card', (e, text: unknown) => {
  if (!fromPill(e) || !floats.talkCards || typeof text !== 'string' || !text.trim() || !cardWin?.isVisible()) return {}
  const c = cards.find(x => x.ask && x.tab)
  if (!c) return {}
  const f = [...(floats.talk ?? []), ...floats.items].find(x => x.tab === c.tab)
  const pick = cardPick(text.slice(0, 2000), { status: f?.status, ask: f?.ask, ...(f?.held && { secret: true }) })
  unheard()
  const said = text.trim().replace(/\s+/g, ' ').slice(0, 160)
  c.heard = !pick ? { said, none: true } : 'refuse' in pick ? { said, refuse: pick.refuse } : { said, pick: `${pick.n}. ${pick.label}${pick.say ? ` · “${pick.say.slice(0, 120)}”` : ''}` }
  sendCards()
  if (pick && !('refuse' in pick))
    heardT = setTimeout(async () => {
      heardT = undefined
      if (!cards.includes(c) || !c.heard) return // closed, clicked or stopped meanwhile
      delete c.heard
      try {
        await rpc('answer', { tab: c.tab, n: pick.n, label: pick.label, ...(pick.say && { say: pick.say }) })
        dropCards(x => x !== c)
      } catch (err) {
        c.error = `${(err as Error).message}: open its tab`
        sendCards()
      }
    }, HEARD_MS)
  return { card: c.title, ...c.heard }
})
ipcMain.on('talk-card-stop', e => fromPill(e) && heardT && (unheard(), sendCards()))
// a command ask's ? (or E): Laki AI's words for it, from the daemon (askExplain: kept per command), on the card; it
// answers nothing
ipcMain.handle('ask-explain', async (e, key: unknown) => {
  const c = cardOf(e, key)
  if (!c?.explain || (c.said && !(typeof c.said === 'object' && 'err' in c.said))) return
  const send = () => (inboxSender(e) ? sendInbox() : sendCards())
  const now = () => (x => (x && x.askAt === c.askAt ? x : c))(cardOf(e, key)) // the Inbox's list is made again as the view changes: the card there now, while it's the same ask
  c.said = 'loading'
  send()
  try {
    const r = (await rpc('askExplain', { tab: c.tab })) as { does?: unknown; outside?: unknown; undo?: unknown; cut?: unknown }
    now().said = typeof r?.does === 'string' ? { does: r.does.slice(0, 200), outside: r.outside === true, undo: String(r.undo), cut: r.cut === true } : { err: 'no answer' }
  } catch (err) {
    now().said = { err: (err as Error).message }
  }
  send()
})
// closed: a laki alert that waits hears it (no choice), and that you opened its tab instead
const closed = (c: Card, opened = false) => c.key.startsWith('alert:') && void rpc('alertAnswer', { id: c.key.slice(6), ...(opened && { opened }) }).catch(() => {})
ipcMain.on('ask-close', (e, key: unknown) => (inboxSender(e) ? inboxHide() : (c => c && (closed(c), dropCards(x => x !== c)))(cardOf(e, key))))
ipcMain.on('ask-close-all', e => (inboxSender(e) ? inboxHide() : cardSender(e) && (cards.forEach(c => closed(c)), dropCards(() => false))))
ipcMain.on('ask-open', (e, key: unknown, risk?: unknown) => {
  const c = cardOf(e, key)
  if (!c) return
  const file = risk === true && c.tab ? changedPath(c.peek?.risk?.file) : undefined // U44: its risk line clicked: that file in Changes
  if (file) return inboxSender(e) && inboxHide(), app.focus({ steal: true }), show(c.tab, 'changes', file)
  if (inboxSender(e)) return void (inboxHide(), app.focus({ steal: true }), c.to ? openLink(c.to) : show(c.tab || c.open))
  if (c.tab || !c.actions.length) closed(c, true), dropCards(x => x !== c) // you're where it's about; one with choices and no tab stays: it's answered there only
  app.focus({ steal: true })
  show(c.tab || c.open)
})
// a laki alert answered, timed out or gone (alertDone, the app window's): its card goes
ipcMain.on('card-gone', (e, key: unknown) => {
  if (e.sender !== win?.webContents || typeof key !== 'string') return
  if (heldAlerts.delete(key.replace(/^alert:/, ''))) heldTell()
  dropCards(c => c.key !== key)
})
// the app window's tabs that wait: an agent's ask whose tab no longer does goes
// U176: their notifications too, and the finishes you've seen (seen: tabs)
ipcMain.on('asking', (e, tabs: unknown, seen: unknown) => {
  if (e.sender !== win?.webContents) return
  if (Array.isArray(tabs)) dropCards(c => !c.ask || tabs.includes(c.tab)), noteDo({ waiting: tabs })
  if (Array.isArray(seen) && seen.length) noteDo({ seen })
})

// a timer's end with its dialog (Settings › Notifications › A timer ended): one of macOS's sounds, whatever notifications say
ipcMain.on('sound', (e, name: string) => {
  if (from(e) && typeof name === 'string' && /^[A-Za-z]+$/.test(name)) execFile('afplay', [`/System/Library/Sounds/${name}.aiff`], () => {})
})
