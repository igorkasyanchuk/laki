// App's daemon connection: each event the daemon sends (api.on) to its state, notification, toast or answer, and the
// bridge's (a notification's tab, laki:// links, the menu bar's screenshot); connected once, with the first render's
// handlers (a: App's setters, refs and the handlers it reads, as before this moved out of App)
// the events that notify or toast about a workspace: none for one Recording mode hides
import { CLICK, plainLine, POPUP } from '../../shared/island'
import { runClick } from './noteClicks'
import type { AppInfo } from './Settings'
import type { Call } from '../../shared/api'
import { type Dialog, wsName } from './appCtx'
import { type Dispatch, type RefObject, type SetStateAction, useEffect, useRef } from 'react'
import { ASK_MS, dueAsks, type HeldAsk } from '../../shared/askHold'
import { api, bridge, type Msg, notify, type NoteWhat, type NotifyAction, onLakiLink, passkeyReady, passkeys } from './api'
import { NEEDS } from '../../shared/tray'
import { aiOn, type NotifyKind, type PopupView, type TabView, veiled, type View, type WorkspaceView } from '../../shared/types'
import type { PanelTab } from './SidePanel'
import { buzz } from './pwa'
import { heard } from './announce'
import type { Shot } from './panels'
import { showAdd, showGone, type ShowItem, showLive, showNow, showBusy, showPatch, showPick, type ShowRef, type Shows } from '../../shared/showQueue'
import type { WidgetApi } from './Widgets'
import { askScope, diffCounts, optLabel, permVerb, secretText, waitKind } from '../../shared/ask'
import { choose, rowsMorph, unchoose } from './ui'
import { hasCap } from '../../shared/caps'
import { hc, argsBody, ghOutWords, noteCut, noteWhole, said } from './text'
import { settle } from './motion'
import { viewShare } from './viewShare'
import type { RiskLine } from '../../shared/walk'
import { convoNote, type Heard, heldSpoken, isLong, personalOutput, readLevel, spokenNote } from '../../shared/speak'
import { outputLabel, sayInit } from './say'
import { toolLine, toolOn } from './AppParts'
const QUIET = new Set(['turn', 'long', 'loop', 'script', 'check', 'reminder', 'started', 'archived', 'tunnel', 'peek', 'flow'])

type St<T> = Dispatch<SetStateAction<T>>
export type DaemonCtx = {
  setLocked: St<{ pin: boolean; code?: string } | null>
  hid: RefObject<Set<string>>
  viewRef: RefObject<View | null>
  setView: St<View | null>
  setDialog: St<Dialog>
  toast: (text: string, undo?: () => void, label?: string, ok?: boolean, err?: boolean, ms?: number) => void
  widgetSay: RefObject<WidgetApi['say'] | undefined>
  toolAsk: RefObject<((m: Msg) => void) | undefined>
  earlyAsks: RefObject<Msg[]>
  setProblem: St<string | undefined>
  setPinAsk: St<{ left?: number } | null>
  setKeyOffer: St<boolean>
  setConnected: St<boolean>
  setApps: St<AppInfo[]>
  waits: RefObject<Map<string, string>>
  shownTabs: RefObject<string[]>
  selectTab: (ref: string | { id: string; workspace: string }) => void
  offerCheck: (wsId?: string) => void
  setShows: St<Shows>
  fail: (e: unknown) => void
  uiRef: RefObject<((m: { do?: string; tab?: string; link?: string; on?: boolean; panel?: string }) => void) | undefined>
  archived: RefObject<string[]>
  archivedTimer: RefObject<ReturnType<typeof setTimeout> | undefined>
  call: Call
  timerAct: RefObject<(m: { act: string; ms: number; note?: string; ws?: string; tab?: string; text?: string; which?: string; important?: boolean }) => unknown>
  setGlow: St<{ tab?: string; n: number } | null>
  openNeeds: () => void
  showPanel: (t: PanelTab, file?: { ws: string; path: string }) => void
  setReveal: St<string[]>
  scrolledTo: RefObject<string | null>
  setScrollAsk: St<number>
  setLink: St<string | undefined>
  setNewImages: St<Shot[]>
  setWsId: St<string | null>
}

// U56: the last key that writes (a bare ⌘ or ⇧ doesn't), anywhere in the window: before xterm.js keeps it to itself
let typedAt = 0
if (typeof window !== 'undefined') window.addEventListener('keydown', e => !/^(Shift|Control|Alt|Meta|CapsLock|Fn|Escape)$/.test(e.key) && (typedAt = Date.now()), true)
const alertPics = new Map<string, Omit<ShowItem, 'key'>>() // U57: a laki alert's picture, by the alert's id: its card's thumbnail opens it. ponytail: the newest 20
const noticed = new Set<string>() // Laki's own notices told as a notification (alerts.ts' notify)
export function useDaemon(a: DaemonCtx) {
  const held = useRef(new Map<string, HeldAsk & { tell: () => void }>())
  const tellDue = () => dueAsks(held.current, a.viewRef.current?.tabs, Date.now()).forEach(x => x.tell())
  useEffect(() => void (held.current.size && tellDue())) // App drew again: a new state may show one waiting
  useEffect(() => {
    const { setLocked, hid, viewRef, setView, setDialog, toast, widgetSay, toolAsk, earlyAsks, setProblem, setPinAsk, setKeyOffer, setConnected, setApps, waits, shownTabs, selectTab, offerCheck, setShows, fail, uiRef, archived, archivedTimer, call, timerAct, setGlow, openNeeds, setReveal, scrolledTo, setScrollAsk, setLink, setNewImages, setWsId, showPanel } = a
    // a workflow's or an agent's window: up now, after the one that is, or a card while you type or a dialog is open
    const show = (win: Omit<ShowItem, 'key'>, card?: boolean) => {
      const dialog = !!document.querySelector('dialog[open], .overlay')
      setShows(q => showAdd(q, { ...win, key: Date.now() + Math.random() }, { card, typedAt, dialog }))
    }
    let again = false // R65: the first view of a connection: a daemon started again waits for none of the old windows
    const off = api.on(m => {
      if (m.ev === 'state') {
        if (again && Array.isArray(m.view.popups)) (again = false), setShows(q => showLive(q, new Set(m.view.popups.map((p: PopupView) => p.id))))
        setLocked(null) // D6: unlocked (its state comes only then)
        const shown = veiled(m.view) // Recording mode: private workspaces out of everything drawn
        if (shown === m.view) hid.current = new Set()
        else {
          const kept = new Set(shown.workspaces.map((w: WorkspaceView) => w.id))
          hid.current = new Set(m.view.workspaces.filter((w: WorkspaceView) => !kept.has(w.id)).map((w: WorkspaceView) => w.id))
        }
        const v = m.patched && shown === m.view ? shown : viewShare(viewRef.current, shown) // the last view's objects where nothing changed: memo'd rows, tabs and panes draw again only where something did (P2: a patch kept them already, except veiled() makes fresh arrays)
        settle([...m.view.workspaces.map((w: WorkspaceView) => w.id), ...m.view.tabs.map((t: TabView) => t.id)]) // V7: what's here as the window opens doesn't grow in
        // V13: a row pinned or unpinned slides to its new group. ponytail: Pinned only; Needs you's are cards of their own
        const was = viewRef.current
        rowsMorph(was ? v.workspaces.filter((w: WorkspaceView) => (o => !!o && !!o.pinned !== !!w.pinned)(was.workspaces.find(x => x.id === w.id))).map((w: WorkspaceView) => w.id) : [], () => setView(v))
      } else if (QUIET.has(m.ev) && hid.current.has(m.ws)) return // and their notifications and toasts
      else if (m.ev === 'widget-say' && typeof m.notify === 'string') {
        // an extension's notify: its new words, a notification (its click: its full view, else its page) and a toast
        const w = viewRef.current?.widgets?.find(x => x.id === m.widget)
        const open = () => setDialog((x => x?.full && x.on)(viewRef.current?.widgets?.find(x => x.id === m.widget)) ? { widget: m.widget } : { extension: m.widget }) // as it is at the click; off: its page, with Turn on
        if (!m.toastOnly && viewRef.current?.settings.notify !== false && !document.hasFocus()) notify(w?.name ?? m.widget, m.notify, '', open, viewRef.current?.settings.notifySound) // looking at Laki: the toast is enough
        toast(`${w?.name ?? m.widget}: ${m.notify}`, open, 'Open')
      } else if (m.ev === 'widget-say') widgetSay.current?.(m.widget, { toast: m.toast, modal: m.modal, close: m.close }, m.ws)
      else if (m.ev === 'toolAsk' || m.ev === 'termAsk' || m.ev === 'clientAsk' || m.ev === 'remoteQuickAsk') toolAsk.current ? toolAsk.current(m) : earlyAsks.current.push(m)
      else if (m.ev === 'clientQuiet') toast(String(m.text))
      else if (m.ev === 'remoteIdle') toast(String(m.text), () => void said(api.call('remoteKeep'), 'Not kept'), 'Keep') // T10 // T9, T11: a client's token ending soon, a limit it hit
      else if (m.ev === 'toolDone' || m.ev === 'termDone' || m.ev === 'clientDone' || m.ev === 'remoteQuickDone') (earlyAsks.current = earlyAsks.current.filter(x => x.req !== m.req)), toolLine.drop(m.req) && toolOn === m.req && unchoose(m.req) // answered elsewhere: out of line
      else if (m.ev === 'problem') setProblem(m.text)
      else if (m.ev === 'pin') (setPinAsk({ left: m.left }), setProblem(undefined)) // asked: a miss before it (the link's key alone) says nothing
      else if (m.ev === 'locked') setLocked({ pin: !!m.pin })
      else if (m.ev === 'awaitingMacApproval') setLocked({ pin: false, code: api.code || '…' }) // a quick tunnel's page: the Mac allows it
      else if (m.ev === 'passkey' && m.offer && passkeys()) (setKeyOffer(true), passkeyReady('passkeyOptions')) // its challenge before Set up's tap
      else if (m.ev === 'notice' && m.notify === true && !noticed.has(m.id) && viewRef.current?.settings.notify !== false && !document.hasFocus()) {
        noticed.add(m.id) // a window that connects again gets the notices again: one notification each
        const to = (m.to as { tab?: string } | undefined)?.tab
        notify(m.title, m.text, to ?? '', () => to && (setDialog(null), selectTab(to)), viewRef.current?.settings.notifySound)
      } else if (m.ev === 'remote') {
        // remote access stopped by a wrong PIN on its page: said here, and as a notification
        toast(m.text, () => setDialog({ section: 'remote' }), 'Settings')
        notify('Remote access', m.text, '', () => setDialog({ section: 'remote' }), viewRef.current?.settings.notifySound)
      } else if (m.ev === 'open') {
        again = true
        setConnected(true)
        setProblem(undefined)
        setPinAsk(null)
        api.call<AppInfo[]>('apps').then(setApps, () => {})
        if (bridge?.kcWrapOk) void api.call<{ keychain?: boolean }>('kcWrapper', {}).then(r => (r?.keychain ? bridge!.kcWrapOk!() : false)).then(on => void (on && api.call('kcWrapper', { on: true }))).catch(() => {}) // keychain.ts: this window wraps the Keychain's values, once the daemon says it keeps them there (main's safeStorage only then)
      }
      // a Keychain value to wrap or unwrap (keychain.ts): main's safeStorage does it, the answer goes back; never kept here
      else if (m.ev === 'kcWrap') void (bridge?.kcWrap?.(m.op, String(m.value)) ?? Promise.resolve(null)).then(v => api.call('kcWrapped', v === null ? { req: m.req, error: "the app couldn't" } : { req: m.req, value: v }), () => api.call('kcWrapped', { req: m.req, error: "the app couldn't" })).catch(() => {})
      else if (m.ev === 'close') setConnected(false)
      else if (m.ev === 'turn') {
        if (m.kind === 'waiting') waits.current.set(m.tab, m.text ?? '')
        // a wait a moment later, with its menu (often drawn after the hook), unless it's over by then
        const post = () => {
          const t = viewRef.current?.tabs.find(t => t.id === m.tab)
          const shown = document.hasFocus() && shownTabs.current.includes(m.tab)
          const s = viewRef.current?.settings
          const w = viewRef.current?.workspaces.find(w => w.id === t?.workspace)
          // T16: a bell rang (the daemon's ring): told as an important workspace's, notifyOn and mutes aside
          // a wait's own row (Settings › Notifications: a permission, a question, a plain wait), unset: An agent waits for you's
          const row = m.kind === 'waiting' && t ? s?.waitRows?.[waitKind(t, m.text)] : undefined
          if (!t || shown || (!m.bell && (s?.notify === false || (row?.mac ?? s?.notifyOn?.[m.kind as NotifyKind]) === false || t.muted || w?.muted)) || (m.kind === 'waiting' && t.status !== 'waiting')) return
          const perm = m.kind === 'waiting' && t.ask?.tool ? t.ask : undefined // claude's permission ask: what it wants to do
          const body = perm?.args ? argsBody(perm) : perm ? `${perm.what ?? ''}${perm.diff ? (c => ` (+${c.add} −${c.del})`)(diffCounts(perm.diff)) : ''}` : m.kind === 'waiting' ? `needs you${m.text ? `: ${m.text}` : ''}` : m.kind === 'limit' ? 'hit a usage limit' : plainLine(m.text, 500) || 'finished'
          // a button per choice of its menu (its "don't ask again" one as Always: <rule>); a permission prompt whose menu
          // wasn't read: Allow and Deny, its first and last
          // one that doesn't fit is cut with … and gets none, as one with a bidi or invisible character (noteWhole), or a
          // permission ask whose command says nothing: a Yes would approve a command you can't see whole (its click shows
          // it in the tab)
          // a standing permission's choice (askScope): the button stays "Allow always" (a notification's has little room),
          // the body names its rule in full, so the whole body must fit for any button to show
          const scopes = new Map(t.ask?.options.map(o => [o, askScope(optLabel(t.ask!, o), t.preset)] as const).filter(x => x[1]))
          const always = [...scopes.values()][0]
          const secret = m.kind === 'waiting' ? secretText(t.ask) : '' // X1: a card has a strip for it, a notification its first line
          const told = `${secret && !w?.important && !m.bell ? `${secret}\n` : ''}${always ? `${body}\nAllow always: ${always.rule}${always.plain ? ` (${always.plain})` : ''}` : body}`
          const cut = !noteWhole(told) || (!!perm && !perm.what?.trim())
          const actions: NotifyAction[] | undefined =
            m.kind !== 'waiting' || cut ? undefined : t.ask ? t.ask.options.map(o => ({ text: scopes.has(o) ? 'Allow always' : `${o.n}. ${o.label}`, n: o.n, label: o.label, ...(scopes.has(o) && { scope: optLabel(t.ask!, o) }) })) : /permission/i.test(m.text ?? '') ? [{ text: 'Allow', pick: 'first' }, { text: 'Deny', pick: 'last' }] : [{ text: 'Reply', reply: true }] // U15: a free-text question: a Reply field
          const card = !w?.important && !m.bell ? undefined : m.kind === 'waiting' ? { ask: true, ...(secret && { secret }), ...(perm?.diff && { diff: perm.diff }), ...(perm?.tool === 'Bash' && aiOn(s) && hasCap(viewRef.current, 'ask.explain') && { explain: true }) } : { tone: m.kind === 'limit' || m.kind === 'signedout' ? ('bad' as const) : ('ok' as const) } // an important workspace's: a card on screen (main's addCard)
          const speak = (risk?: RiskLine) => (m.kind === 'waiting' || m.kind === 'done' ? spoken(viewRef.current, m.kind === 'waiting' ? 'ask' : 'done', w, (m.kind === 'waiting' && perm?.what) || m.text || '', shown, risk) : undefined)
          const say = (speak?: string) => notify(`${w ? wsName(w) : t.workspace} · ${t.name}${perm ? ` ${permVerb(perm.tool!)}` : ''}`, noteCut(told), t.id, () => (setDialog(null), selectTab(t.id)), (m.kind === 'waiting' && (row?.sound ?? s?.needsSound)) || s?.notifySound, actions, card, speak, noteWhat(viewRef.current, w, m.kind === 'waiting' ? 'ask' : m.kind === 'done' ? 'done' : 'other')) // an ask: its own sound, if set
          if (m.kind === 'done' && speak()) void changesOf(t.id).then(c => say(speak(c.risk))) // B9: read out with its riskiest line
          else say(speak())
        }
        // Q14: to the talk pill's conversation too (main passes it on only while one is open), mutes and notify aside; a
        // turn a usage limit or a sign-out ended is its finish too, said so (the pill waits for it)
        const tell = () => {
          const t = viewRef.current?.tabs.find(t => t.id === m.tab)
          if (t && (m.kind !== 'waiting' || t.status === 'waiting')) convoTell(viewRef.current, m.kind === 'waiting' ? 'ask' : 'done', t, (m.kind === 'waiting' && t.ask?.tool && t.ask.what) || (m.kind === 'limit' ? 'It hit a usage limit.' : m.text) || '')
        }
        // the phone's page on screen: a short buzz for a new ask still open, unless muted (pwa.tsx)
        const buzzed = () => viewRef.current?.settings.notify !== false && (t => t?.status === 'waiting' && !t.muted && !viewRef.current?.workspaces.find(w => w.id === t.workspace)?.muted && buzz())(viewRef.current?.tabs.find(t => t.id === m.tab))
        // screen readers (announce.ts): a new ask still open, a finish, a stop by an error, a limit or a sign-out (C34:
        // not your own Stop, nor an error Laki goes on from); not in Quiet, a hidden window or a muted one (a
        // private workspace in Recording mode never gets here: hid, above)
        const said = (kind: 'ask' | 'done' | 'stopped', why?: string) => {
          const v = viewRef.current
          const t = v?.tabs.find(t => t.id === m.tab)
          const w = v?.workspaces.find(w => w.id === t?.workspace)
          if (!t || !w || v?.dnd || document.visibilityState === 'hidden' || t.muted || w.muted || (kind === 'ask' && t.status !== 'waiting')) return
          heard(kind === 'ask' ? { kind, ws: wsName(w), choices: t.ask?.options.slice(0, 4).map(o => optLabel(t.ask!, o)) } : kind === 'stopped' ? { kind, ws: wsName(w), why } : { kind })
        }
        // kept till a state shows it waiting (R174, askHold.ts): each of the four once, by the view, focus and mutes as they are then
        if (m.kind === 'waiting') held.current.set(m.tab, { at: Date.now(), old: viewRef.current?.tabs.find(t => t.id === m.tab)?.status === 'waiting', tell: () => (post(), tell(), buzzed(), said('ask')) }), setTimeout(tellDue, ASK_MS + 10)
        else held.current.delete(m.tab)
        if (m.kind === 'waiting') return
        if (!m.bell && m.kind !== 'signedout' && viewRef.current?.tabs.find(t => t.id === m.tab)?.delegated) return // A132: its bot's to hear
        if (m.kind === 'limit' || m.kind === 'signedout' || m.failed === 'error') said('stopped', m.kind === 'limit' ? 'usage limit' : m.kind === 'signedout' ? 'signed out' : 'an error')
        else if (m.kind === 'done' && !m.failed) said('done')
        if (m.kind !== 'waiting' && !m.checking) (post(), m.kind === 'done' && offerCheck(m.ws), tell()) // a check follows: its result notifies (the check event)
      } else if (m.ev === 'proof') {
        window.dispatchEvent(new CustomEvent('laki-proof', { detail: m })) // a checked turn: its Preview's screenshot (SidePanel's)
      } else if (m.ev === 'check') {
        // Done means checked: the turn's notification, now that its check is over (skipped: nothing changed; failed: sent
        // back to the agent, which works again, so none)
        const t = viewRef.current?.tabs.find(t => t.id === m.tab)
        const s = viewRef.current?.settings
        const w = viewRef.current?.workspaces.find(w => w.id === m.ws)
        if (t?.delegated && !m.bell && m.status !== 'over') return // A132
        if (t && m.status !== 'failed') convoTell(viewRef.current, 'done', t, m.status === 'skipped' ? t.last || '' : String(m.text ?? ''))
        if (!t || m.status === 'failed' || (!m.bell && (s?.notify === false || t.muted || w?.muted))) return
        if (m.status !== 'over' && ((!m.bell && s?.notifyOn?.done === false) || (document.hasFocus() && shownTabs.current.includes(m.tab)))) return
        const body = m.status === 'skipped' ? t.last || 'finished' : m.status === 'unchecked' ? `finished, not checked: ${m.text}` : m.status === 'red' ? `finished; ${m.text}` : m.status === 'passed' ? `done and checked: ${m.text}` : `over to you: ${m.text}`
        const speak = (risk?: RiskLine) => spoken(viewRef.current, 'done', w, m.status === 'skipped' ? t.last || '' : String(m.text ?? ''), document.hasFocus() && shownTabs.current.includes(m.tab), risk)
        const say = (speak?: string) => notify(`${w ? wsName(w) : t.workspace} · ${t.name}`, noteCut(String(body)), t.id, () => (setDialog(null), selectTab(t.id)), s?.notifySound, undefined, w?.important || m.bell ? { tone: m.status === 'over' ? 'bad' : m.status === 'unchecked' || m.status === 'red' ? 'info' : 'ok' } : undefined, speak, noteWhat(viewRef.current, w, 'done'))
        if (speak()) void changesOf(t.id).then(c => say(speak(c.risk)))
        else say(speak())
      } else if (m.ev === 'setupFailed') {
        // A128: a setup script that failed: as an agent that stopped, not while you look at that workspace
        const s = viewRef.current?.settings
        const w = viewRef.current?.workspaces.find(w => w.id === m.ws)
        const seen = document.hasFocus() && viewRef.current?.tabs.some(t => t.workspace === m.ws && shownTabs.current.includes(t.id))
        if (w && !seen && !w.muted && s?.notify !== false && s?.notifyOn?.done !== false) notify(`${wsName(w)} · setup`, noteCut(String(m.text)), String(m.tab), () => (setDialog(null), selectTab(String(m.tab))), s?.notifySound)
      } else if (m.ev === 'scriptFailed') {
        // R366: a teardown, suspend or resume that failed: its services may still run, or not be up
        toast(`${m.name}: ${m.kind} failed (${m.code === null ? 'stopped' : `exit ${m.code}`})`, bridge ? () => setDialog({ scriptLogs: Number(m.at) }) : undefined, 'Show log', false, true)
      } else if (m.ev === 'prStuck') {
        // #3: a PR that just sits (the daemon's PR scan, once per kind): a notification to its workspace
        const s = viewRef.current?.settings
        const w = viewRef.current?.workspaces.find(w => w.id === m.ws)
        if (w && !w.muted && s?.notify !== false && s?.notifyOn?.prStuck !== false) notify(`${wsName(w)} · PR stuck`, noteCut(String(m.text)), '', () => (setDialog(null), setWsId(w.id)), s?.notifySound)
      } else if (m.ev === 'ghOut') {
        // R136: gh isn't signed in (the daemon's PR scan, once): a notification; the bar has Sign in
        const s = viewRef.current?.settings
        if (s?.notify !== false) notify(ghOutWords(String(m.host ?? '')), 'Sign in from the bar at the top of Laki.', '', () => setDialog(null), s?.notifySound)
      } else if (m.ev === 'later') {
        // Send later's message went, or didn't (the daemon's later.ts): a notification and a toast, as you asked for it (no mute)
        const t = viewRef.current?.tabs.find(x => x.id === m.tab)
        const name = t?.name ?? 'its agent'
        const what = noteCut(String(m.text ?? ''))
        const text = m.failed ? `Not sent to ${name}: ${m.failed} (${what})` : `${m.queued ? `Queued for ${name}, busy now` : `Sent to ${name}`}${m.late ? `, ${Math.round(Number(m.late) / 60_000)} min late` : ''}: ${what}`
        notify('Message for later', text, m.failed ? '' : String(m.tab), () => t && (setDialog(null), selectTab(t.id)), viewRef.current?.settings.notifySound)
        toast(text.slice(0, 160), undefined, undefined, !m.failed)
      } else if (m.ev === 'scheduled') {
        // T1: a scheduled run waits for you, failed, or (Tell me: always) is done: a notification and a toast to it
        const s = viewRef.current?.settings
        const go = () => (m.tab && viewRef.current?.tabs.some(t => t.id === m.tab) ? (setDialog(null), selectTab(m.tab)) : m.ws && viewRef.current?.workspaces.some(w => w.id === m.ws && !w.archived) ? (setDialog(null), setWsId(m.ws)) : setDialog('schedules'))
        if (s?.notify !== false) notify('Scheduled task', noteCut(String(m.text)), m.tab ?? '', go, s?.notifySound)
        toast(String(m.text).slice(0, 160), go, 'Open')
      } else if (m.ev === 'flow') {
        // a workflow run asks you, shows you something (a window, maybe a notification), or ended (a notify end, a failure)
        const s = viewRef.current?.settings
        if (m.kind === 'refused') {
          // a repo's workflow an event or its schedule didn't start (once per file version): Look… opens it, where its
          // sheet shows the file before Allow; never an Allow here
          if (s?.notify === false) return
          const look = () => setDialog({ workflows: '', wf: m.wf })
          const words = `${m.name} didn't start on ${m.on === 'schedule' ? 'its schedule' : m.on}: ${m.changed ? 'it changed in the repo since you allowed it' : "it comes with the repo and isn't allowed yet"}`
          notify(`Workflow · ${m.name}`, noteCut(words), '', look, s?.notifySound)
          toast(words.slice(0, 160), look, 'Look…')
          return
        }
        if (m.kind === 'paused') {
          // 5 failed runs in a row that started by themselves: events and its schedules don't start it now
          const on = () => void api.call('flowPause', { ...m.wf, on: true }).then(() => toast(`${m.name} is on again`), fail)
          if (s?.notify !== false) notify(`Workflow · ${m.name}`, `paused: ${m.text}`, '', () => setDialog({ workflows: '', wf: m.wf }), s?.notifySound)
          toast(`${m.name} is paused: ${m.text}`.slice(0, 160), on, 'Turn on again')
          return
        }
        const open = () => setDialog({ workflows: '', run: m.id })
        // a window (a Show you's unless modal: no; an end's with modal: yes) and a popover, each as the block says
        const win = m.kind === 'show' ? { run: m.id, name: m.name, title: m.text, body: m.body ?? '' } : { run: m.id, name: m.name, title: `${m.name}: ${m.status}`, body: m.text ?? '' }
        if (m.kind === 'show' ? m.modal !== false : m.kind === 'end' && m.modal) show(win)
        if ((m.kind === 'show' || m.kind === 'end') && m.popover) show(win, true)
        if (m.kind === 'show') {
          if (m.notify && s?.notify !== false) notify(`Workflow · ${m.name}`, noteCut(String(m.text)), '', open, s?.notifySound)
          return
        }
        if (s?.notify === false || (m.kind === 'end' && !m.notify)) return
        const body = m.kind === 'waiting' ? `asks you: ${m.text}` : `${m.status}: ${m.text}`
        notify(`Workflow · ${m.name}`, noteCut(body), '', open, s?.notifySound)
        if (m.kind === 'waiting') toast(`${m.name} asks you: ${m.text}`.slice(0, 160), open, 'Open')
      } else if (m.ev === 'alert') {
        // laki alert: what an agent or a script asked to show you as a card on screen, with its choices (each answers
        // it: alertAnswer); notifications off or not, as you asked for it
        const picks: string[] = m.choices ?? []
        // B11: a held turn's: said at once (its done is told only once it's kept), and to the pill's conversation
        const hold = bridge && m.hold && typeof m.hold.file === 'string' ? (m.hold as { tab: string; file: string; reason: string }) : undefined
        const says = (convo = false) => {
          const v = viewRef.current
          const t = v?.tabs.find(t => t.id === hold?.tab)
          const w = v?.workspaces.find(w => w.id === t?.workspace)
          return hold && w ? heldSpoken(hold, { on: v?.settings.voice?.speakAsks && !t?.muted && !w.muted, quiet: !!v?.dnd, recording: !!v?.settings.recording, private: !!w.private || !!v?.projects.find(p => p.id === w.project)?.private, silent: v?.settings.voice?.speakOn === 'headphones' && !personalOutput(outputLabel()) }, convo) : ''
        }
        if (hold) setTimeout(() => bridge!.talkNote?.(hold.tab, 'ask', says(true), m.id), 0) // after its card: main knows its id by then
        const far = m.progress && typeof m.progress.at === 'number' ? (m.progress as { at: number; label?: string }) : undefined
        const pic = m.image as ShowRef | undefined
        if (pic) {
          alertPics.set(m.id, { run: '', id: `${m.id}-pic`, name: String(m.origin ?? '').replace(/^message from /, ''), title: String(m.title), body: '', files: [pic], ...(m.tab && { tab: m.tab }) })
          if (alertPics.size > 20) alertPics.delete(alertPics.keys().next().value!)
        }
        if (bridge) notify(String(m.title), String(m.text), m.tab ?? '', () => {}, viewRef.current?.settings.notifySound, picks.map(c => ({ text: c, alert: { id: m.id, choice: c } })), { alert: m.id, origin: m.origin, ...(hold && { held: true }), ...(pic && { image: pic.name }), ...(far && { progress: far }), ...(m.note === true && { note: true }) }, says() || undefined)
        else void choose(String(m.title), `${m.origin ? `${m.origin}\n\n` : ''}${m.text}${far ? `\n\n${[far.label, `${far.at}%`].filter(Boolean).join(': ')}` : ''}`, picks.length ? picks.map((c, i) => ({ label: c, primary: i === 0 })) : [{ label: 'OK', primary: true }], undefined, `alert:${m.id}`).then(i => void api.call('alertAnswer', { id: m.id, ...(picks[i] !== undefined && { choice: picks[i] }) }).catch(() => {})) // a browser (remote access): the app's own dialog
      } else if (m.ev === 'alertDone') {
        if (bridge) bridge.cardGone?.(`alert:${m.id}`)
        else unchoose(`alert:${m.id}`)
        setShows(q => showGone(q, String(m.id))) // A20: a popup answered elsewhere, or its wait over
      } else if (m.ev === 'popupBusy') {
        setShows(q => showBusy(q, String(m.id))) // A69: a stay window answered: Updating till its agent changes it
      } else if (m.ev === 'popup') {
        // A20: laki_popup, a bot's or an agent's report (Shown.tsx: the same sandboxed window and corner card as a
        // workflow's Show you); its choices answer it (popupAnswer)
        const win = { run: '', id: String(m.id), name: String(m.name ?? ''), title: String(m.title), body: String(m.body ?? ''), ...(m.updating === true && { updating: true as const }) /* R96: answered before this window connected */, ...(Array.isArray(m.choices) && m.choices.length && { choices: m.choices.map(String) }), ...(({ files, compare, ui, form, waits, tab, ws }) => ({ ...(tab && { tab }), ...(ws && { ws }), ...(files && { files }), ...(compare && { compare }), ...(ui && { ui }), ...(form && { form }), ...(waits && { waits }) }))(m as Pick<ShowItem, 'tab' | 'ws' | 'files' | 'compare' | 'ui' | 'form' | 'waits'>) }
        if (m.update) return setShows(q => showPatch(q, win.id, { ...win, updating: undefined })) // A46: in its place, never up again
        show(win, m.mode === 'popover')
        const s = viewRef.current?.settings
        if (m.notify && s?.notify !== false) notify(String(m.title), noteCut(String(m.text ?? '')), m.tab ?? '', () => {}, s?.notifySound)
      } else if (m.ev === 'reminder') {
        // the calendar's reminder, due (the daemon rings each once): a notification and a toast, Open its workspace. One
        // due while the app was closed comes right after the first state, before it's drawn: once there's a view
        const ring = (n = 0): unknown => {
          const v = viewRef.current
          if (!v) return n < 100 && setTimeout(() => ring(n + 1), 50)
          const w = m.ws ? v.workspaces.find(x => x.id === m.ws && !x.archived) : undefined
          const open = () => (w ? (setDialog(null), setWsId(w.id)) : setDialog('calendar'))
          if (v.settings.notify !== false || m.important) notify('Reminder', noteCut(String(m.text)), (w && v.tabs.find(x => x.workspace === w.id)?.id) ?? '', open, v.settings.notifySound, undefined, m.important ? { tone: 'info' } : undefined) // its click: there; an important one: a card on screen, notifications off or not
          toast(`Reminder: ${m.text}`.slice(0, 160), open, w ? 'Open' : 'Calendar')
        }
        ring()
      } else if (m.ev === 'tunnel') {
        // a quick tunnel cloudflared started again (it dropped, or the daemon restarted): its address is new
        const w = viewRef.current?.workspaces.find(x => x.id === m.ws)
        toast(`${w?.name ?? m.ws} :${m.port}'s tunnel is back at a new address: ${m.url}`, () => void navigator.clipboard.writeText(String(m.url)), 'Copy it')
      } else if (m.ev === 'started') {
        // a delayed start's agent (wsNew startAt), started by the daemon: where it is, and late when it was down then
        const open = () => (setDialog(null), selectTab(m.tab))
        const text = `${m.agent} started (scheduled${m.late ? `, late: it was due ${new Date(m.late).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit', ...hc() })}` : ''})`
        if (viewRef.current?.settings.notify !== false) notify(String(m.name), text, m.tab, open, viewRef.current?.settings.notifySound)
        toast(`${m.name}: ${text}`, open, 'Open')
      } else if (m.ev === 'long') {
        // a turn past settings.longTurn (once): Stop is its Esc
        const v = viewRef.current
        const t = v?.tabs.find(x => x.id === m.tab)
        if (t && !t.muted && !v?.workspaces.find(w => w.id === t.workspace)?.muted) {
          const open = () => (setDialog(null), selectTab(m.tab))
          if (v?.settings.notify !== false) notify('Laki', String(m.text), m.tab, open, v?.settings.notifySound, [{ text: 'Stop', stop: true }])
          toast(String(m.text), open, 'Open')
        }
      } else if (m.ev === 'loop') {
        // an agent failing the same command (core's loopCount), once a spell: settings.notifyOn.loop; Quiet: notify's
        const v = viewRef.current
        const t = v?.tabs.find(x => x.id === m.tab)
        const shown = document.hasFocus() && shownTabs.current.includes(m.tab)
        if (t && !shown && !t.muted && !v?.workspaces.find(w => w.id === t.workspace)?.muted && v?.settings.notify !== false && v?.settings.notifyOn?.loop !== false) notify('Laki', String(m.text), m.tab, () => (setDialog(null), selectTab(m.tab)), v?.settings.notifySound)
      } else if (m.ev === 'script') {
        // F117: a script, dev server or long command that ended unseen; bell: asked for, so mutes and the switch aside
        const v = viewRef.current
        const t = v?.tabs.find(x => x.id === m.tab)
        const open = () => (setDialog(null), selectTab(m.tab))
        if (t && !(document.hasFocus() && shownTabs.current.includes(m.tab)) && (m.bell || (!t.muted && !v?.workspaces.find(w => w.id === t.workspace)?.muted && v?.settings.notifyOn?.script !== false))) {
          if (m.bell || v?.settings.notify !== false) notify('Laki', String(m.text), m.tab, open)
          if (document.hasFocus()) toast(String(m.text), open, 'Open')
        }
      } else if (m.ev === 'focus') {
        setDialog(null), selectTab(m.tab) // Laki AI's "show me": that tab, in its workspace
      } else if (m.ev === 'ui') {
        uiRef.current?.(m as unknown as { do?: string }) // Q13: Laki AI's laki_ui; laki open's file
      } else if (m.ev === 'archived') {
        // several at once (the setting just turned on): one message, whose Undo brings them all back
        const all = (archived.current = [...archived.current, m.ws])
        clearTimeout(archivedTimer.current)
        archivedTimer.current = setTimeout(() => (archived.current = []), 8000)
        const said = m.idle ? (all.length > 1 ? `Archived ${all.length} idle workspaces` : `Archived ${m.name}: untouched for ${m.idle} days`) : all.length > 1 ? `Archived ${all.length} workspaces: their PRs merged` : `Archived ${m.name}: PR #${m.pr} merged`
        toast(said, () => {
          archived.current = []
          return Promise.all(all.map(id => call('wsRestore', { id })))
        })
      } else if (m.ev === 'timer') {
        // Laki AI's laki_timer: the sidebar's timers live here; the answer goes back as the agent browser's does
        new Promise(ok => ok(timerAct.current(m as Msg & { act: string; ms: number })))
          .then(
            result => api.call('browseDone', { id: m.req, ok: true, result }),
            e => api.call('browseDone', { id: m.req, ok: false, error: String((e as Error).message) }),
          )
          .catch(() => {})
      } else if (m.ev === 'peek') {
        // Laki AI looked at a tab (lit where it's shown, else the window) or used the agent browser (the window); Laki in
        // the background (away: animations paused): none, not a late one when you're back
        if (viewRef.current?.settings?.aiGlow !== false && !document.documentElement.classList.contains('away')) setGlow({ tab: shownTabs.current.includes(m.tab) ? m.tab : undefined, n: Date.now() })
      } else if (m.ev === 'uninstalled') {
        bridge?.uninstalled?.(!!m.cask, m.app === true) // B3: the app goes with it (main asks: to the Trash)
      } else if (m.ev === 'cookieImport') {
        // #2: laki browser import: yours to allow here first, then main reads and sets them; the counts back to the daemon
        const { req: id, from: browser, profile, sites, to, by } = m
        const from = `${browser}`.replace(/^./, c => c.toUpperCase()) // chrome: Chrome
        if (!bridge?.cookieImport) return void api.call('browseDone', { id, ok: false, error: 'importing sign-ins is for Laki on a Mac' }).catch(e => console.warn('Laki: the import’s answer didn’t reach the daemon', e))
        const where = to === 'preview' ? 'the Preview' : to === 'both' ? "Laki's Browsers and the Preview" : "Laki's Browsers"
        choose(`Import ${from}'s sign-ins?`, `${by ? `The agent in ${by} asks` : 'laki browser import asks'} to copy ${sites?.length ? `the cookies of ${sites.join(', ')}` : 'every site’s cookies'} from ${from}${profile ? ` (${profile})` : ''} into ${where}.`, [{ label: 'Import', primary: true }, { label: 'Not now' }])
          .then(i => (i === 0 ? bridge!.cookieImport!({ from: browser, profile, sites, to }) : Promise.reject(new Error('You said no'))))
          .then(
            result => api.call('browseDone', { id, ok: true, result }),
            e => api.call('browseDone', { id, ok: false, error: String((e as Error).message).replace(/^Error invoking remote method '[^']+': (Error: )?/, '') }),
          ).catch(e => console.warn('Laki: the import’s answer didn’t reach the daemon', e)) // it gave up after 5 minutes, or went
      } else if (m.ev === 'browse' && bridge?.browse) {
        // the agent browser (laki browser): main drives a hidden window; its answer goes back to the daemon
        const { req: id, ev: _, ...r } = m // req: an event with an id would be taken for a reply
        bridge.browse({ ...r, live: viewRef.current?.settings?.agentLive !== false }).then( // #1 Live view's frame after it
          result => api.call('browseDone', { id, ok: true, result }),
          e => api.call('browseDone', { id, ok: false, error: String((e as Error).message).replace(/^Error invoking remote method 'browse': (Error: )?/, '') }),
        ).catch(() => {})
      }
    })
    api.connect()
    // a notification's, a bubble's or the menu bar's: over any page, as ⌘J; its row unfolded into sight (below)
    bridge?.onFocusTab((id, panel, file) => id === NEEDS ? openNeeds() : id.startsWith(CLICK) ? runClick(id) : id.startsWith(POPUP) ? setShows(q => showPick(q, id.slice(POPUP.length))) : (setDialog(null), selectTab(id), (w => (panel === 'changes' && showPanel('changes', w && file ? { ws: w, path: file } : undefined), w && setReveal(r => [...r, w])))(viewRef.current?.tabs.find(t => t.id === id)?.workspace), (scrolledTo.current = null), setScrollAsk(n => n + 1)))
    bridge?.onDeepLink?.(setLink)
    onLakiLink(setLink) // a laki:// link in the app (the AI's to a workspace): routed here, as the Dock's
    bridge?.onAlertPic?.(id => (p => p && setShows(q => showNow(q, { ...p, key: Date.now() + Math.random() })))(alertPics.get(id))) // U57: you clicked its card's thumbnail
    // the menu bar's screenshot: saved where pasted images go, then the new-workspace page with it (another one adds to it)
    bridge?.onShot?.((png, note) =>
      api.call<string>('imageSave', { data: png, ext: 'png' }).then(
        path => (setNewImages(i => [...i, { path, url: `data:image/png;base64,${png}`, ...(note && { note }) }]), setDialog('new')), // its note: the page adds it to the prompt
        e => toast(`The screenshot wasn't saved: ${(e as Error).message}`),
      ),
    )
    return off
  }, [a.selectTab])
}

// Q14: what the talk pill's conversation reads out of a tab's finish or ask (convoNote: never in Quiet or Recording
// mode, never a private workspace's, not on speakers with Only on headphones; '' then: the pill says so without it)
// Q15: by Settings › Voice › What Conversation reads (voice.readOut): an ask's options, its command or its file and
// change, a finish's changed files; a long answer on Summary: Laki AI's sentence (speakSum), asked only while a
// conversation is open, else its two sentences
// B9: the finished turn's changes and riskiest line, once the daemon has read them (1.5 s at most); an older one: none
const changesOf = (tab: string) => api.call('turnTold', { tab }).catch((): NonNullable<Heard['changes']> => ({ n: 0, files: [] }))
const convoTell = (v: View | null | undefined, kind: 'ask' | 'done', t: TabView, text: string) => {
  const w = v?.workspaces.find(w => w.id === t.workspace)
  const r = v?.settings.voice?.readOut
  const a = kind === 'ask' ? t.ask : undefined
  const heard: Heard = {
    kind, ws: w ? wsName(w) : '', text, quiet: !!v?.dnd, recording: !!v?.settings.recording, private: !!w?.private || !!v?.projects.find(p => p.id === w?.project)?.private, silent: v?.settings.voice?.speakOn === 'headphones' && !personalOutput(outputLabel()),
    ...(a?.options.length && { options: a.options.map(o => optLabel(a, o)) }),
    ...(a?.tool === 'Bash' && { command: a.what ?? '' }),
    ...(a?.tool && /^(Edit|Write|MultiEdit|NotebookEdit)$/.test(a.tool) && { file: a.what ?? '', ...(a.diff && { diff: diffCounts(a.diff) }) }),
  }
  const say = (sum?: string) => bridge?.talkNote?.(t.id, kind, convoNote({ ...heard, ...(sum && { sum }) }, r))
  const tell = (sum?: string) => (bridge?.talkNote && kind === 'done' && readLevel(r, 'diff') === 'summary' && convoNote(heard, r) ? void changesOf(t.id).then(c => ((heard.changes = c), say(sum))) : say(sum))
  if (kind !== 'done' || readLevel(r, 'long') !== 'summary' || !isLong(text) || !aiOn(v?.settings) || !convoNote(heard, r) || !bridge?.talkOpen) return void tell()
  void bridge.talkOpen().then(open => (open ? api.call<{ text: string }>('speakSum', { tab: t.id }).then(x => tell(x.text), () => tell()) : undefined), () => tell())
}
// Settings › Voice › Speak asks, Speak when done: what an ask or a finish says out loud (shared/speak.ts spokenNote;
// main reads it out unless the talk key is down), the app window's own speaker (say.ts) listening for it
// U176: Recording mode: a private workspace's id and name (its id is made of it) stay out of Notification Center's groups
const noteWhat = (v: View | null | undefined, w: WorkspaceView | undefined, kind: NoteWhat['kind']): NoteWhat => ({ kind, ...(w && !(v?.settings.recording && (w.private || v.projects.find(p => p.id === w.project)?.private)) && { ws: w.id, name: wsName(w) }) })
const spoken = (v: View | null | undefined, kind: 'ask' | 'done', w: WorkspaceView | undefined, text: string, inView: boolean, risk?: RiskLine) =>
  spokenNote({ kind, risk, ws: w ? wsName(w) : '', text, on: kind === 'ask' ? v?.settings.voice?.speakAsks : v?.settings.voice?.speakDone, quiet: !!v?.dnd, recording: !!v?.settings.recording, private: !!w?.private || !!v?.projects.find(p => p.id === w?.project)?.private, inView, silent: v?.settings.voice?.speakOn === 'headphones' && !personalOutput(outputLabel()) })
if (bridge?.onSpeak) sayInit(bridge.onSpeak)
