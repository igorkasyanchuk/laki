// what App draws around the workspace from the view, once it's in (after the splash): its ports, the next step, the
// rail's pages and pins, the side strip, back and forward, the foot buttons, the phone's bar, the AI button, the status
// bar's words; computed inline in App's render (r: App's values this render), as it was in App
import { ACHIEVEMENTS } from '../../shared/achievements'
import type { BarItem } from './Phone'
import type { Collision } from '../../shared/overlap'
import { byOrder as extOrder, click as extClick, Glyph as ExtGlyph, inWs, type WidgetApi, WidgetButtons } from './Widgets'
import { Glyph } from './Glyph'
import { ask, BotFace, colorVar, Icon, IconButton, type IconName, type MenuItem, Num, ProjectMark, TAB_COLORS } from './ui'
import { PRELOAD } from './Dialogs'
import { type AchievementsKept, aiOn, botsOn, type BotView, type MergeMethod, placesOf, type PlanKind, type PlanPin, type Project, RAIL_PINS, type Settings, type TabView, type View, type WidgetView, type WorkspaceView } from '../../shared/types'
import { RAIL_ITEMS, railSorted, type RowMark, rowMarkOn } from './settingsBase'
import { ciText, type FixWhat, type PRAct, prState, REVIEW } from './Info'
import { type Action, botsOf, type Dialog, extOf, type Find, flowsOf, notesOf, type Place, type RailKind, settingsOf, specsOf, STATE_WORDS, STEP_ICON, tabGlyph, type Timer, type Watch, wsName } from './appCtx'
import type { Dispatch, ReactNode, RefObject, SetStateAction } from 'react'
import { useEffect, useRef, useState } from 'react'
import { botWaits, counted, flowWaits, nextStep, popupWaits, stackAbove, type Step } from '../../shared/nextStep'
import { api, bridge, openExternal, pageNow } from './api'
import { hc, autoColor, initials, type PageKey, pageToggle, railPage, spins } from './text'
import { ICON_WIDTHS, iconLook, isIconName } from '../../shared/icons'
import { isKeyId, type KeyId } from '../../shared/keys'
import { onDesk } from './Desk'
import { portsOf } from './Tunnel'
import { stamp } from '../../shared/stamp'
import { whenOk } from '../../shared/widgetWords'
import { isPlace, schedulesOf } from './AppParts'
import type { Call } from '../../shared/api'
import { workingLine } from '../../shared/botDoing'
import type { PanelTab } from './SidePanel'

// the rail layout (Settings › Appearance › Layout): a kind each, its words, its icon
const RAIL: [RailKind, string, IconName][] = [['projects', 'Projects', 'fork'], ['shells', 'Terminal', 'terminal'], ['browsers', 'Browser', 'globe']]
// the rail with words: past RAIL_FIT buttons above the pins (⋯ More one of them), these go into More, the least used first
const RAIL_FIT = 7
const RAIL_MORE = ['todos', 'calendar', 'workflows', 'specs', 'board']

export type ChromeIn = {
  achKept: AchievementsKept
  allows: (w: WorkspaceView, k: 'approve' | 'close' | 'merge' | 'land' | 'revert') => boolean
  archive: (w: WorkspaceView, asked?: boolean) => Promise<void>
  byId: (id: string) => TabView | undefined
  call: Call
  dialog: Dialog
  dropOn: string | null
  dropProps: (w: WorkspaceView) => { onDragOver: (e: React.DragEvent) => void | false; onDragLeave: (e: React.DragEvent) => void | false; onDrop: (e: React.DragEvent) => void; }
  fail: (e: unknown) => void
  find: Find | null
  flowsOn: boolean
  hist: RefObject<{ at: Place[]; i: number; going?: string; }>
  historyOn: boolean
  kh: (id: KeyId) => string | undefined
  kindOf: (w: WorkspaceView) => RailKind
  kt: (title: string, id: KeyId) => string
  live: WorkspaceView[]
  narrow: boolean
  needing: TabView[]
  needsYou: (t: TabView) => boolean
  openMenu: (e: React.MouseEvent | DOMRect, items: MenuItem[], align?: 'left' | 'right') => void
  order: WorkspaceView[]
  pickKey: string
  picking: boolean
  placeName: (p: Place) => string
  prAct: (w: WorkspaceView, act: PRAct, method?: MergeMethod, check?: string) => Promise<void | false>
  prFix: (w: WorkspaceView, what: FixWhat, job?: string) => Promise<boolean>
  gitOpAct: (w: WorkspaceView, how: 'resolve' | 'continue' | 'abort') => Promise<void>
  gitOpItems: (w: WorkspaceView) => MenuItem[]
  projOf: (w?: { project: string; } | null) => Project | undefined
  projWords: (w: WorkspaceView) => string
  project: Project | undefined
  quickNew: (kind: 'shells' | 'browsers', url?: string, front?: boolean, at?: { project: string; place?: string; }) => Promise<void>
  radarHid: string[]
  rail: boolean
  railKind: RailKind
  railOf: (k?: RailKind) => RailKind
  railTo: (k: RailKind) => void
  railW: number
  railWords: boolean
  rawKind: (w: WorkspaceView) => RailKind
  runsSeen: string
  goTab: (ref: string | { id: string; workspace: string; }) => void
  setDialog: Dispatch<SetStateAction<Dialog>>
  setPicking: Dispatch<SetStateAction<boolean>>
  setSideOpen: (v: boolean | ((o: boolean) => boolean)) => void
  setStrip: (k: RailKind, at?: 'left' | 'right') => void
  setWsId: Dispatch<SetStateAction<string | null>>
  settings: Settings
  showPanel: (t: PanelTab) => void
  sideOpen: boolean
  sideOpens: Partial<Record<RailKind, boolean>>
  specsOn: boolean
  startMenu: () => MenuItem[]
  strips: Partial<Record<RailKind, "left" | "right">>
  tab: TabView
  tabs: TabView[]
  timers: Timer[]
  tint: (w: WorkspaceView) => string | undefined
  toast: (text: string, undo?: () => void, label?: string, ok?: boolean, err?: boolean, ms?: number) => void
  travel: (j: number) => void
  leaveSettings: () => void // U172
  video: { src: string; play?: boolean; at?: number; min?: boolean; } | null
  view: View
  watches: Watch[]
  widgetApi: WidgetApi
  widgetsNow: RefObject<WidgetView[]>
  ws: WorkspaceView | null
  wsActions: Action[]
  wsHere: string | null
  wsMenu: (w: WorkspaceView) => MenuItem[]
  wsTabMenu: (e: React.MouseEvent | DOMRect, items: MenuItem[], align?: 'left' | 'right') => void
}

let faceCss: Promise<unknown> | undefined
export function chromeOf(r: ChromeIn) {
  const { achKept, allows, archive, byId, call, dialog, dropOn, dropProps, fail, find, flowsOn, hist, historyOn, kh, kindOf, kt, live, narrow, needing, needsYou, openMenu, order, picking, pickKey, placeName, prAct, prFix, gitOpAct, gitOpItems, project, projOf, projWords, quickNew, radarHid, rail, railKind, railOf, railTo, railW, railWords, rawKind, runsSeen, goTab, setDialog, setPicking, setSideOpen, setStrip, settings, setWsId, showPanel, sideOpen, sideOpens, specsOn, startMenu, strips, tab, tabs, timers, tint, toast, travel, video, view, watches, widgetApi, widgetsNow, ws, wsActions, wsHere, wsMenu, wsTabMenu } = r
  const schedulesFor = schedulesOf(dialog)
  const ports = ws ? portsOf(ws.ports, ws.tunnels).filter(p => p !== ws.port || !!project?.kind) : [] // $PORT has its own, always; the rest: the ones exposed, till stopped (F95)
  // ✕ beside a port something of the workspace listens on: stops it, once you say so
  const portStop = (ws: WorkspaceView, port: number) => {
    const p = ws.procs?.[port]
    if (!p) return null
    const stop = async () => {
      if (!(await ask(`Stop ${p.cmd} (pid ${p.pid}) on :${port}?`, { text: 'SIGTERM first, SIGKILL after 3 seconds if it is still running.', ok: 'Stop', danger: true }))) return
      call('portKill', { ws: ws.id, port }).catch(() => {})
    }
    return (
      <button className="port-stop" data-tip={`stop ${p.cmd} (pid ${p.pid})`} aria-label={`stop ${p.cmd} on port ${port}`} onClick={stop}>
        <Icon name="x" size={10} />
      </button>
    )
  }
  const nextTask = (view.schedules ?? []).filter(s => s.on && s.next).sort((a, b) => a.next! - b.next!)[0]
  const runs = view.runs ?? [] // newest first: the ones above the last read
  const seen = runs.findIndex(r => r.id === runsSeen)
  const runFailed = runs.slice(0, seen < 0 ? undefined : seen).some(r => !r.ok) // the clock gets a dot
  const labels = settings.sideLook?.labels !== false // words beside the sidebar's bottom buttons
  const portUp = !!ws?.ports.includes(ws.port)
  const label = (id: string) => {
    const t = byId(id)
    return (
      t && (
        <>
          <Glyph s={tabGlyph(t)} />
          <span>{t.name}</span>
        </>
      )
    )
  }
  // Collision radar: where a workspace's changes meet another live worktree's, or what landed on its base since it
  // branched (the daemon's scanOverlaps); one you hid stays hidden while it reads the same
  const radarKey = (w: WorkspaceView, c: Collision) => [w.id, c.ws ?? c.base, c.file, c.mine, c.theirs, ...(c.migration ? [c.migration.theirs] : [])].join('|')
  const radarOf = (w: WorkspaceView) => (w.overlaps ?? []).filter(c => !radarHid.includes(radarKey(w, c)))
  // One next step (shared/nextStep.ts): the toolbar's button (⌘G) and a row's chip; a click does it
  const stepsOn = settings.nextStep !== false
  // a row's marks (Settings › Layout › Sidebar rows); Show ›, in the sidebar's right clicks, turns each on or off
  const mark = (m: RowMark) => rowMarkOn(settings, m)
  const stepOf = (w: WorkspaceView) => nextStep(w, view!.tabs, { merge: allows(w, 'merge'), git: projOf(w)?.git !== false, above: w.parentMerged ? stackAbove(w, view!.workspaces) : 0 })
  const doStep = (w: WorkspaceView, s: Step) => {
    const at = () => (setWsId(w.id), setDialog(null))
    if (s.tab && ['answer', 'plan', 'check', 'working'].includes(s.id)) return goTab({ id: s.tab, workspace: w.id })
    if (s.id === 'signin') return void api.call('signIn', { tab: s.tab ?? '', act: 'open' }).catch(e => toast((e as Error).message)) // its own login, in a terminal tab (the band's Sign in)
    if (s.id === 'continue') return void call('send', { target: s.tab ?? '', text: 'continue' }).catch(() => {})
    if (s.id === 'opResolve' || s.id === 'opContinue') return void gitOpAct(w, s.id === 'opResolve' ? 'resolve' : 'continue')
    if (s.id === 'setup') return void call<TabView>('run', { ws: w.id, script: 'setup' }).then(goTab, () => {})
    if (s.id === 'conflict' || s.id === 'ci' || s.id === 'review') return void prFix(w, s.id)
    if (s.id === 'merge' || s.id === 'again') return void prAct(w, s.id)
    if (s.id === 'restack' && s.stack) return void moveStack(w)
    if (s.id === 'restack') return void call<{ base?: string; toAgent?: string; held?: string }>('wsRestack', { ws: w.id }).then(r => toast(r?.toAgent ? 'It conflicts: sent to its agent' : `Moved onto ${r?.base?.replace(/^origin\//, '')}${r?.held ? `, ${r.held}` : ''}`), () => {})
    if (s.id === 'archive') return void archive(w)
    if (s.id === 'look') return at(), showPanel('changes')
    if (s.id === 'ship') return at(), setDialog('ship')
    if (s.id === 'wait' && w.pr) return openExternal(w.pr.url)
    at()
  }
  // Move stack (n): it and the ones stacked on it, each onto the one below, to the first conflict (daemon stackMove)
  const moveStack = (w: WorkspaceView) =>
    call<{ moved: { ws: string }[]; stopped?: { ws: string; toAgent?: string; why?: string } }>('stackMove', { ws: w.id }).then(r => {
      const name = (id: string) => view?.workspaces.find(x => x.id === id)?.name ?? id
      const n = `Moved ${r.moved.length} workspace${r.moved.length === 1 ? '' : 's'}`
      toast(r.stopped ? `${n}; ${name(r.stopped.ws)} ${r.stopped.toAgent ? 'conflicts: sent to its agent' : `stopped: ${r.stopped.why}`}` : n)
    }, () => {})
  // the step as the first item of a workspace's ⋯ (the toolbar's, a row's and its right click), a line under it; Move
  // stack's a second: this one only; a paused rebase's Abort after it
  const stepItem = (w: WorkspaceView): MenuItem[] =>
    (st => (it => (it.length ? [...it, null] : []))([...(st ? [{ label: st.label, icon: STEP_ICON[st.id], hint: w.id === ws?.id ? kh('step') : undefined, tip: st.tip, run: () => doStep(w, st) } as MenuItem, ...(st.stack ? [{ label: `Move onto ${(w.parentBase ?? 'its base').replace(/^origin\//, '')} only`, icon: STEP_ICON.restack, tip: 'This one, not the ones stacked on it', run: () => doStep(w, { ...st, stack: undefined }) } as MenuItem] : [])] : []), ...gitOpItems(w)]))(stepsOn && !projOf(w)?.kind && !w.term ? (st => (st?.id === 'archive' && w.kind === 'worktree' ? undefined : st))(stepOf(w)) : undefined)
  // the tabs: in the top bar (the default), or a strip of their own under the terminals or beside them (Settings ›
  // Appearance; a phone keeps them on top)
  const tabsAt = (!narrow && (['bottom', 'left', 'right'] as const).find(x => x === settings.tabsAt)) || 'top' // an unknown value: top
  const ctxLook = settings.contextMeter === false ? undefined : settings.contextMeter === 'ring' || settings.contextMeter === 'status' ? settings.contextMeter : 'line' // Settings › Appearance: the context meter, and how its tab shows it
  const ctxOn = !!ctxLook
  const costsOn = settings.costs !== false // and what agents used
  const schedTip = nextTask ? `Scheduled tasks · next: ${nextTask.name ? stamp(nextTask.name, nextTask.next!) : nextTask.prompt.slice(0, 40)}, ${new Date(nextTask.next!).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit', ...hc() })}` : 'Scheduled tasks'
  const toggle = (k: PageKey) => () => setDialog(d => pageToggle(d, k)) // the foot buttons' and ⌘,'s: no Projects beside them
  const go = (k: PageKey) => () => setDialog(d => railPage(d, k)) // U23: the rail's, its More's and a phone's bar's
  const toSchedules = toggle('schedules')
  const toBoard = toggle('board')
  const toSpecs = toggle('specs')
  const SPECS_TIP = 'Specs & Brainstorms: requirements to implement, ideas to explore with Laki AI'
  const toFlows = toggle('workflows')
  const flowsAsk = (view?.flows ?? []).filter(r => r.status === 'waiting' && r.wait?.kind !== 'timer' && r.wait?.kind !== 'slot').length // W9: a wait for a time asks nothing, nor one for a slot
  const FLOWS_TIP = `Workflows: blocks Laki runs for a task${flowsAsk ? ` · ${flowsAsk} ask${flowsAsk > 1 ? '' : 's'} you` : ''}`
  const calOn = settings.calendar !== false // Settings › General › Pages
  const calSoon = (view?.reminders ?? []).filter(r => !r.done && r.fired).length // rung, not ticked off
  const deskOn = settings.desk !== false // Settings › General › Pages
  const notesOn = settings.notes !== false // Settings › General › Pages
  const todosOn = settings.todoList !== false // Settings › General › Pages
  const toAi = toggle('ai')
  const AI_TIP = 'AI: ask Laki to start, check and steer your agents'
  // Bots (Labs, with Laki AI on): after AI; its dot: one asks you or said something you haven't read
  const botsHere = botsOn(settings)
  const toBots = toggle('bots')
  const botsAsk = (view?.bots ?? []).filter(b => b.state === 'asks').length
  const botsPaused = !!view?.settings?.botsPaused // R15: Pause all
  const botsMark = botsHere && botsPaused ? <span className="rail-dot rail-paused" /> : botsHere && (botsAsk || view?.bots?.some(b => b.unread)) ? <span className={`rail-dot${botsAsk ? ' bad' : ''}`} /> : undefined
  const BOTS_TIP = `Bots: your assistants${botsPaused ? ' · paused' : ''}${botsAsk ? ` · ${botsAsk} ${botsAsk === 1 ? 'asks' : 'ask'} you` : ''}`
  const toSettings = () => (settingsOf(dialog) ? r.leaveSettings() : setDialog('settings'))
  const BOARD_TIP = 'Board: every workspace by where it is, and to-dos'
  const achHidden = achKept.hidden ?? []
  const achAll = ACHIEVEMENTS.filter(a => !achHidden.includes(a.id))
  const achN = achAll.filter(a => achKept.got?.[a.id]).length
  // each kind's tabs that need you (the Dock's rule) and whether one works, for its rail button: not a pinned one's (its
  // own pin on the rail says it: the same news twice otherwise)
  const kinds = rail ? new Map(live.map(w => [w.id, kindOf(w)])) : null
  const railSays = (k: RailKind) => {
    const pinned = new Set(railPins.map(w => w.id))
    const mine = view.tabs.filter(t => kinds?.get(t.workspace) === k && !pinned.has(t.workspace))
    return { n: mine.filter(needsYou).length, busy: mine.some(t => spins(t)) }
  }
  // a rail button's color (its right click's swatches: settings.railColors, by its key); 'none' drops it
  const railColors = settings.railColors ?? {}
  const railColor = (key: string, c: string) => {
    const { [key]: _, ...rest } = railColors
    void call('settingsSet', { railColors: c === 'none' ? rest : { ...rest, [key]: c } }).catch(fail)
  }
  const tinted = (key: string) => (railColors[key] ? { className: 'rail-icon tinted', style: colorVar(railColors[key]) } : { className: 'rail-icon' })
  // Frosted's selected rail icon: Settings › Appearance › Icons' width a step up (the same pack, the same path), the rest as set
  const bolder = settings.design === 'frosted' ? (l => ({ ...l, width: ICON_WIDTHS.find(w => w > l.width) ?? l.width }))(iconLook()) : undefined
  // a rail button: its icon, words (Labels), and a count or a dot on the icon
  const railButton = (key: string, icon: IconName, label: string, on: boolean, tip: string, run: () => void, mark?: ReactNode, menu?: (e: React.MouseEvent) => void) => (
    <button key={key} type="button" data-rail={key} data-key={isKeyId(key) ? key : undefined} className={`rail-kind nodrag ${on ? 'on' : ''}`} aria-pressed={key === 'picker' ? on : undefined} aria-current={on && key !== 'picker' && key !== 'more' ? 'page' : undefined} aria-label={tip} data-tip={tip} aria-haspopup={menu ? 'menu' : undefined} onClick={menu ?? run} onPointerEnter={() => key in PRELOAD && void PRELOAD[key as keyof typeof PRELOAD]().catch(() => {}) /* E8: its page's code, before the click */}>
      <span {...tinted(key)}>
        <Icon name={icon} size={18} look={on ? bolder : undefined} />
        {mark}
      </span>
      {railWords && <span className="rail-label">{label}</span>}
    </button>
  )
  // a kind's button: its count, or a dot while one works
  const kindButton = ([k, label, icon]: (typeof RAIL)[number]) => {
    const { n, busy } = railSays(k)
    const says = `${label}${n ? ` · ${n} need${n === 1 ? 's' : ''} you` : busy ? ' · at work' : ''}`
    return railButton(k, icon, label, railKind === k && !onPage, says, () => railTo(k), n > 0 ? <span className="rail-count"><Num value={n > 99 ? '99+' : n} /></span> : busy && <span className="rail-dot" />)
  }
  // the rail's quick access: workspaces, terminals and browsers pinned there (Pin to the rail), oldest pin first
  const railPins = rail ? live.filter(w => w.railPin).sort((a, b) => a.railPin! - b.railPin!).slice(0, RAIL_PINS) : []
  const pinMarks = initials(railPins.map(wsName))
  const pinButton = (w: WorkspaceView, i: number) => {
    const mine = view.tabs.filter(t => t.workspace === w.id)
    const n = mine.filter(needsYou).length
    const k = rawKind(w)
    const tip = `${wsName(w)}${k === 'projects' ? ` · ${projWords(w)}` : ''}${n ? ` · ${n} need${n === 1 ? 's' : ''} you` : ''} · right click: its menu`
    // never lit as the open one: its kind's button above is, and the list shows the row; a mouse click lets go of the
    // focus (a key pressed later would ring it, :focus-visible), Enter or Space keeps a keyboard user's place
    return (
      <button key={`pin:${w.id}`} type="button" className={`rail-kind rail-pin nodrag ${dropOn === w.id ? 'drop-on' : ''}`} {...dropProps(w)} aria-current={ws?.id === w.id && !pageOn ? 'true' : undefined} aria-label={tip} data-tip={tip} onClick={e => (e.detail && e.currentTarget.blur(), setDialog(null), setWsId(w.id))} onContextMenu={e => (e.preventDefault(), wsTabMenu(e, wsMenu(w)))}>
        <span className="rail-icon" style={colorVar(tint(w))}>
          {w.icon ? isIconName(w.icon) ? <Icon name={w.icon} size={18} /> : <span className="rail-emoji">{w.icon}</span> : k === 'projects' ? <span className="rail-mark">{pinMarks[i]}</span> : <Icon name={k === 'shells' ? 'terminal' : 'globe'} size={18} />}
          {k === 'projects' && <ProjectMark p={projOf(w)} size={11} /> /* its project's, at the corner */}
          {n > 0 ? <span className="rail-count"><Num value={n} /></span> : mine.some(t => spins(t)) && <span className="rail-dot" />}
        </span>
        {railWords && <span className="rail-label">{wsName(w)}</span>}
      </button>
    )
  }
  // specs and brainstorms pinned there (settings.railPlans), after the workspaces: a click opens it on the Specs page
  const planPins = rail && specsOn ? (settings.railPlans ?? []).slice(0, RAIL_PINS - railPins.length) : [] // the same 5 places as the workspaces'
  const samePlan = (a: PlanPin, b: { project: string; kind: PlanKind; slug: string }) => a.project === b.project && a.kind === b.kind && a.slug === b.slug
  const pinPlan = (r: PlanPin, on: boolean) => {
    const was = settings.railPlans ?? []
    const had = was.find(x => samePlan(x, r))
    if (on && had?.title === r.title) return
    if (on && !had && railPins.length + was.length + botPins.length >= RAIL_PINS) return toast(`The rail holds ${RAIL_PINS} pins: unpin one first`)
    void call('settingsSet', { railPlans: on ? (had ? was.map(x => (x === had ? r : x)) : [...was, r]) : was.filter(x => x !== had) }).catch(fail)
  }
  const planButton = (p: PlanPin) => {
    const words = p.kind === 'spec' ? 'Spec' : 'Brainstorm'
    const tip = `${words}: ${p.title || 'Untitled'} · ${view.projects.find(x => x.id === p.project)?.name ?? ''} · right click: unpin, color`
    const key = `plan:${p.project}/${p.kind}/${p.slug}`
    return (
      <button key={`plan:${p.project}/${p.kind}/${p.slug}`} type="button" className="rail-kind rail-pin nodrag" aria-label={tip} data-tip={tip} onClick={e => (e.detail && e.currentTarget.blur(), setDialog({ specs: p.project, kind: p.kind, slug: p.slug }))} onContextMenu={e => (e.preventDefault(), openMenu(e, [{ label: 'Open', icon: (p.kind === 'spec' ? 'spec' : 'bulb'), run: () => setDialog({ specs: p.project, kind: p.kind, slug: p.slug }) }, { label: 'Unpin from the rail', icon: 'pin', run: () => pinPlan(p, false) }, { colors: TAB_COLORS, value: railColors[key], pick: c => railColor(key, c) }]))}>
        <span {...tinted(key)}>
          <Icon name={(p.kind === 'spec' ? 'spec' : 'bulb')} size={18} />
        </span>
        {railWords && <span className="rail-label">{p.title || 'Untitled'}</span>}
      </button>
    )
  }
  // bots pinned there (Bot.railPin, Bots on), after the specs, in the same 5 places: its icon and color, a dot while it
  // works, asks or has news; a click opens it on the Bots page
  const botPins = rail && botsHere ? (view.bots ?? []).filter(b => b.railPin).sort((a, b) => a.railPin! - b.railPin!).slice(0, Math.max(0, RAIL_PINS - railPins.length - planPins.length)) : []
  // the Bots button's dot and count on the rail: the bots not pinned there (a pinned one's own pin says it)
  const offRail = (view.bots ?? []).filter(b => !botPins.some(p => p.id === b.id))
  const botsRailAsk = offRail.filter(b => b.state === 'asks').length
  const botsRailMark = botsHere && botsPaused ? <span className="rail-dot rail-paused" /> : botsHere && (botsRailAsk || offRail.some(b => b.unread)) ? <span className={`rail-dot${botsRailAsk ? ' bad' : ''}`} /> : undefined
  const botButton = (b: BotView) => {
    if (b.face) faceCss ??= import('./bots.css') // V14: its character draws from the Bots page's CSS, loaded once one's pinned
    const says = b.state === 'asks' ? 'asks you' : b.state === 'working' ? (l => (l?.text ?? 'working'))(workingLine(b, view)) : b.unread ? 'news' : b.off ? 'off' : 'idle'
    const tip = `${b.name} · ${says} · right click: unpin, color`
    return (
      <button key={`bot:${b.id}`} type="button" className="rail-kind rail-pin nodrag" aria-current={botsOf(dialog)?.bots === b.id || undefined} aria-label={tip} data-tip={tip} onClick={e => (e.detail && e.currentTarget.blur(), setDialog({ bots: b.id }))} onContextMenu={e => (e.preventDefault(), openMenu(e, [{ label: 'Open', icon: 'robot', run: () => setDialog({ bots: b.id }) }, { label: 'Unpin from the rail', icon: 'pin', run: () => void call('botSet', { id: b.id, railPin: null }).catch(fail) }, { colors: TAB_COLORS, value: b.color, pick: c => void call('botSet', { id: b.id, color: c ?? null }).catch(fail) }]))}>
        <span className="rail-icon" style={colorVar(b.color)}>
          {b.face ? <BotFace b={b} size={18} /> : b.icon && !isIconName(b.icon) ? <span className="rail-emoji">{b.icon}</span> : <Icon name={b.icon && isIconName(b.icon) ? b.icon : 'robot'} size={18} />}
          {b.state !== 'idle' || b.unread ? <span className={`rail-dot${b.state === 'asks' ? ' bad' : ''}`} /> : null}
        </span>
        {railWords && <span className="rail-label">{b.name}</span>}
      </button>
    )
  }
  // the floating chat (Settings › AI's Chat button): Laki AI over any page but its own and those with a chat on them
  const aiFab = aiOn(settings) && settings.ai?.float !== false && !narrow && dialog !== 'ai' && dialog !== 'help' && !specsOf(dialog) && !settingsOf(dialog) && !extOf(dialog) /* its own chat */
  // what it tells the model with each ask: the page open, the workspace and tab, as they are now, and the tab's screen
  const whereNow = async () => {
    const page = dialog === null ? 'the workspace below (no page over it)' : typeof dialog === 'string' ? `the ${dialog} page` : `the ${Object.keys(dialog)[0]} page`
    // the selected workspace's facts, as Info shows them: where it is, its branch and base, its changes, its PR (checks,
    // review, conflicts), what listens there, its other tabs
    const w = ws && [
      `workspace "${wsName(ws)}" (id ${ws.id}) in project ${project?.name ?? ws.project}`,
      `${ws.kind === 'worktree' ? 'a worktree' : 'the folder itself'} at ${ws.host ? `${ws.host}:` : ''}${ws.path}`,
      ws.branch && `branch ${ws.branch}${ws.base ? ` off ${ws.base}` : ''}`,
      ws.stat && `changes: ${ws.stat.files} file${ws.stat.files === 1 ? '' : 's'} +${ws.stat.add} −${ws.stat.del}${ws.stat.dirty ? `, ${ws.stat.dirty} uncommitted` : ''}`,
      ws.pr && `PR #${ws.pr.number} "${ws.pr.title}" ${prState(ws.pr)} ${ws.pr.url}, checks ${ciText(ws.pr)}${ws.pr.review && REVIEW[ws.pr.review] ? `, ${REVIEW[ws.pr.review]}` : ''}${ws.pr.conflict ? ', merge conflicts' : ''}`,
      ws.ports.length && `listening on ${ws.ports.map(n => `localhost:${n}`).join(', ')}`,
      ws.storage && `its storage folder ${ws.storage}`,
      (ts => ts.length > 1 && `its tabs: ${ts.map(x => `"${x.name}" (${x.kind === 'agent' ? (x.preset ?? 'agent') : x.kind}, ${STATE_WORDS[x.status] ?? x.status})`).join(', ')}`)(tabs.filter(x => x.workspace === ws.id && x.status !== 'exited')),
    ].filter(Boolean).join(', ')
    const t = tab && [`tab "${tab.name}" (id ${tab.id}, ${tab.kind === 'agent' ? tab.preset ?? 'agent' : tab.kind}) ${STATE_WORDS[tab.status] ?? tab.status}`, tab.progress && `${tab.progress.pct}% done`, tab.last && `its last answer: ${tab.last.trim().replace(/\s+/g, ' ').slice(0, 400)}`].filter(Boolean).join(', ')
    const flow = flowsOf(dialog) && pageNow.workflow?.() // the Workflows page: the workflow open there, and its file
    if (flow) return `On the Workflows page, with ${flow}`
    const screen = tab && tab.status !== 'exited' ? await api.call<string>('screen', { target: tab.id, lines: 40, by: 'ai' }).catch(() => '') : '' // by: Laki AI looks (its glow)
    // the Desk: its tiles by id, so "change it" finds the one (Laki AI rewrites only ones it made)
    const desk = dialog === 'desk' && (view.widgets ?? []).filter(onDesk).map(x => `"${x.name}" (extension id ${x.id}${x.byAi ? ', made by Laki AI' : ''}${x.on ? '' : ', off'})`)
    return [`On ${page}`, desk && (desk.length ? `its tiles: ${desk.join(', ')}` : 'no tiles yet'), w && `selected: ${w}`, t, screen.trim() && `the tab's screen now (its last 40 lines):\n${screen.replace(/\s+$/gm, '').slice(-5000)}`].filter(Boolean).join('; ')
  }
  // the names Laki AI's answers may write in bold (made links): its own (MCP's state) and the one shown (a PR's title)
  const aiNames = view.workspaces.filter(w => !w.archived).flatMap(w => [...new Set([w.name || w.id, wsName(w)])].map(name => ({ id: w.id, name })))
  const shownWidgets = (view.widgets ?? []).map(w => inWs(w, wsHere)) // a per-workspace one's instance in the workspace on screen
  const whenHere = ws && { projectName: view.projects.find(p => p.id === ws.project)?.name, agents: view.tabs.filter(t => t.workspace === ws.id && t.kind === 'agent').map(t => t.status) } // P2: what a when reads of the selected workspace
  const ownWidgets = shownWidgets.filter(w => (!w.project || w.project === ws?.project) && !(w.on && w.hidden) && whenOk(w.when, ws ?? undefined, whenHere || {}))
  widgetsNow.current = ownWidgets // Edit layout orders the ones that show here (P3): an arrow never swaps with one that isn't // a repo's (.laki/extensions): only while a workspace of its project is selected; hidden: its data says so; when: only while the selected workspace matches
  // the tab bar's ⋯: One next step first; on a phone, the top bar's extensions too (no room for their strip), each as
  // its button's click
  const wsMore = (extra: MenuItem[] = []): MenuItem[] => [...(ws ? stepItem(ws) : []), ...extra, ...(narrow && ws?.kind === 'worktree' && !(stepsOn && stepOf(ws)?.id === 'ship') ? [{ label: 'Ship: commit, push, open a PR', icon: 'ship', run: () => setDialog('ship') } as MenuItem] : []), ...(tops => (narrow && tops.length ? [...wsActions, { head: 'Extensions' }, ...tops.map(w => ({ label: w.name, sub: w.label ?? w.badge, run: () => extClick(w, widgetApi) }))] : wsActions))(ownWidgets.filter(w => w.on && placesOf(w).includes('top')))]
  // a page over the tabs (V102: every one, Usage's, Help's and an extension's too); onPage: the rail's lit button isn't the list's
  // kind then, but over a project's own page (Projects stays lit)
  const pageOn = dialog !== null && isPlace(dialog)
  const onPage = pageOn && !(typeof dialog === 'object' && 'project' in dialog)
  const listOff = rail && sideOpen && (schedulesFor !== undefined || dialog === 'board' || (calOn && dialog === 'calendar') || (deskOn && dialog === 'desk') || (notesOn && !!notesOf(dialog)) || (todosOn && dialog === 'todos') || (!!view?.glance && dialog === 'glance') || dialog === 'ai' || (botsHere && !!botsOf(dialog)) || (specsOn && !!specsOf(dialog)) || (flowsOn && !!flowsOf(dialog))) // the rail's Schedule and Board: a page over all but the rail
  // the list as a strip: a name each, written down it (no filter, a page over it or a phone: the list)
  const strip = rail && sideOpen && !listOff && !find && railKind !== 'projects' ? strips[railKind] : undefined
  const stripMenu = (at: 'left' | 'right'): MenuItem[] => [
    { label: 'Show the list', icon: 'sidebar', run: () => setStrip(railKind) },
    { label: at === 'left' ? 'Move it to the right' : 'Move it to the left', icon: at === 'left' ? 'chevronsRight' : 'chevronsLeft', run: () => setStrip(railKind, at === 'left' ? 'right' : 'left') },
  ]
  const needN = needing.filter(t => counted(t)).length + flowWaits(view).length + popupWaits(view).length + botWaits(view).length // M9: the runs that ask you too; F36: the windows
  const stripNeeds = strip && new Set(needing.map(t => t.workspace)) // the Dock's list: its rows' dots
  const stripBar = strip && (
    <nav className={`side-strip ${strip}`} aria-label={railKind === 'shells' ? 'Terminals' : 'Browsers'} onContextMenu={e => (e.preventDefault(), openMenu(e, stripMenu(strip)))}>
      <span className="strip-drag drag" />
      <IconButton icon={strip === 'left' ? 'chevronsRight' : 'chevronsLeft'} title="Show the list · right click: move the strip to the other side" onClick={() => setStrip(railKind)} />
      {order
        .filter(w => kindOf(w) === railKind)
        .map(w => (
          <button key={w.id} type="button" className={`strip-ws ${w.id === ws?.id && !pageOn ? 'sel' : ''}`} style={colorVar(tint(w))} data-tip={wsName(w)} onClick={() => (setDialog(null), setWsId(w.id))} onContextMenu={e => (e.preventDefault(), e.stopPropagation(), wsTabMenu(e, wsMenu(w)))}>
            <span className="fr-vert">{wsName(w)}</span>
            {stripNeeds && stripNeeds.has(w.id) && <i role="img" aria-label="needs you" />}
          </button>
        ))}
      <IconButton icon="plus" title={railKind === 'shells' ? 'New terminal' : 'New browser'} onClick={() => railKind !== 'projects' && quickNew(railKind)} />
    </nav>
  )
  // back and forward's buttons: the rail's top, else the sidebar's head; a right click lists where each goes
  const histMenu = (e: React.MouseEvent, by: -1 | 1) => {
    e.preventDefault()
    const h = hist.current
    const js = by < 0 ? h.at.slice(0, h.i).map((_, j) => j).reverse() : h.at.slice(h.i + 1).map((_, j) => h.i + 1 + j)
    if (js.length) openMenu(e, [{ head: by < 0 ? 'Back to' : 'Forward to' }, ...js.map(j => ({ label: placeName(h.at[j]), icon: (h.at[j].d === null ? 'terminal' : 'file') as IconName, run: () => travel(j) }))])
  }
  const histAt = hist.current
  const histNav = historyOn && (
    <span className="hist-nav nodrag">
      <IconButton icon="chevronLeft" keyId="back" title={kt(histAt.at[histAt.i - 1] ? `Back to ${placeName(histAt.at[histAt.i - 1])}; right click: more` : 'Back', 'back')} disabled={histAt.i < 1} onClick={() => travel(histAt.i - 1)} onContextMenu={e => histMenu(e, -1)} />
      <IconButton icon="chevronRight" keyId="forward" title={kt(histAt.at[histAt.i + 1] ? `Forward to ${placeName(histAt.at[histAt.i + 1])}` : 'Forward', 'forward')} disabled={histAt.i >= histAt.at.length - 1} onClick={() => travel(histAt.i + 1)} onContextMenu={e => histMenu(e, 1)} />
    </span>
  )
  // the rail's pages after Projects, then the other kinds; with words under the icons and more than RAIL_FIT buttons,
  // the least used ones (RAIL_MORE's order) go into ⋯ More, a menu, its count their counts', lit while one is open
  type RailPage = { key: string; icon: IconName; label: string; on: boolean; tip: string; run: () => void; mark?: ReactNode; n?: number } | { key: string; kind: (typeof RAIL)[number] }
  const railPages: RailPage[] = [
    { key: 'board', icon: 'board', label: 'Board', on: dialog === 'board', tip: BOARD_TIP, run: go('board') },
    { key: 'schedules', icon: 'clock', label: 'Schedule', on: schedulesFor !== undefined, tip: `${schedTip}${runFailed ? ' · a run failed' : ''}`, run: go('schedules'), mark: runFailed && <span className="rail-dot bad" /> },
    ...(specsOn ? [{ key: 'specs', icon: 'spec' as const, label: 'Specs', on: !!specsOf(dialog), tip: SPECS_TIP, run: go('specs') }] : []),
    ...(flowsOn ? [{ key: 'workflows', icon: 'flow' as const, label: 'Workflows', on: !!flowsOf(dialog), tip: FLOWS_TIP, run: go('workflows'), n: flowsAsk }] : []),
    ...(deskOn ? [{ key: 'desk', icon: 'desk' as const, label: 'My Desk', on: dialog === 'desk', tip: 'My Desk: your extensions as tiles', run: go('desk') }] : []),
    ...(notesOn ? [{ key: 'notes', icon: 'note' as const, label: 'Notes', on: !!notesOf(dialog), tip: 'Notes: yours, for any project', run: go('notes') }] : []),
    ...(todosOn ? [{ key: 'todos', icon: 'listChecks' as const, label: 'To-dos', on: dialog === 'todos', tip: 'To-dos: your checklist', run: go('todos') }] : []),
    ...(view?.glance ? [{ key: 'glance', icon: 'grid' as const, label: 'Glance', on: dialog === 'glance', tip: `Glance: what your bots and agents keep for you${view.glance.fresh ? ` · ${view.glance.fresh} new` : ''}`, run: go('glance'), mark: view.glance.fresh > 0 && <span className="rail-dot" /> }] : []),
    ...(calOn ? [{ key: 'calendar', icon: 'calendar' as const, label: 'Calendar', on: dialog === 'calendar', tip: `Calendar: scheduled tasks and reminders${calSoon ? ` · ${calSoon} rang` : ''}`, run: go('calendar'), n: calSoon }] : []),
    ...RAIL.slice(1).filter(([k]) => railOf(k) === k).map(kind => ({ key: kind[0], kind })),
    ...(botsHere ? [{ key: 'bots', icon: 'robot' as const, label: 'Bots', on: !!botsOf(dialog), tip: BOTS_TIP, run: go('bots'), mark: botsRailMark, n: botsRailAsk }] : []),
  ]
  // the user's order and the ones they put into More (Settings › Appearance › Rail), then the ones that don't fit
  const railHide = settings.railHide ?? []
  // D7: a phone at answer only: the pages whose work it may do (the Board's and the Calendar's reminders, Laki AI)
  const railOk = (x: { key: string }) => view.remote?.level !== 'answer' || ['board', 'calendar', 'ai', 'bots'].includes(x.key)
  const railShown = railSorted(railPages.filter(railOk), settings.railOrder).filter(x => !railHide.includes(x.key))
  const over = (o => (o.length > 1 ? o : []))(railWords && railShown.length + 1 > RAIL_FIT ? RAIL_MORE.filter(k => railShown.some(x => x.key === k)).slice(0, railShown.length + 1 - (RAIL_FIT - 1)) : []) // one alone: More would save no room
  const railKept = railShown.filter(x => !over.includes(x.key))
  type RailRun = Extract<RailPage, { run: () => void }>
  const kindPage = ([k, label, icon]: (typeof RAIL)[number]): RailRun => (({ n, busy }) => ({ key: k, icon, label, on: railKind === k && !onPage, tip: `${label}${busy ? ' · at work' : ''}`, run: () => railTo(k), n }))(railSays(k))
  const aiPage: RailRun = { key: 'ai', icon: 'ai', label: 'AI', on: dialog === 'ai', tip: AI_TIP, run: go('ai') }
  const railMore = [...railSorted(railPages.filter(railOk), settings.railOrder).filter(x => railHide.includes(x.key) || over.includes(x.key)), ...(aiOn(settings) && railHide.includes('ai') ? [aiPage] : [])].map(x => ('kind' in x ? kindPage(x.kind) : x))
  // a phone's bottom bar (Phone.tsx): Projects (the drawer; a page over it gives way), the rail's pages in its order
  // (the ones put into More last), AI, Settings; its first four, the rest in More
  const phoneItems: BarItem[] = !narrow
    ? []
    : [
        { key: 'projects', icon: RAIL[0][2], label: RAIL[0][1], on: !dialog, n: needN, run: () => (dialog ? (setDialog(null), setSideOpen(true)) : setSideOpen(o => !o)) },
        ...[...railShown, ...railSorted(railPages.filter(railOk), settings.railOrder).filter(x => railHide.includes(x.key))].flatMap(x => ('kind' in x ? [] : [x])),
        ...(aiOn(settings) ? [aiPage] : []),
        { key: 'settings', icon: 'gear', label: 'Settings', on: settingsOf(dialog), run: go('settings') },
      ]
  // a right click on the rail: put that button into More (or back), or the whole list in Settings
  const railMenu = (e: React.MouseEvent) => {
    const key = (e.target as Element).closest<HTMLElement>('[data-rail]')?.dataset.rail
    const item = RAIL_ITEMS.find(x => x.key === key)
    e.preventDefault()
    openMenu(e, [
      ...(key ? [{ head: 'Color' }, { colors: TAB_COLORS, value: railColors[key], pick: (c: string) => railColor(key, c) }, null] : []),
      ...(item ? [{ label: `Move ${item.label} into ⋯ More`, icon: 'more' as const, run: () => void call('settingsSet', { railHide: [...railHide, item.key] }).catch(() => {}) }] : []),
      settings.railAutoHide === true
        ? ({ label: 'Keep the rail docked', icon: 'pin', sub: 'Its column back beside the page', run: () => void call('settingsSet', { railAutoHide: false }).catch(() => {}) } as MenuItem)
        : ({ label: 'Hide the rail', icon: 'eye', sub: 'Its column to the page; the pointer at the left edge brings it back', run: () => void call('settingsSet', { railAutoHide: true }).catch(() => {}) } as MenuItem),
      { label: 'Customize the rail…', icon: 'gear', sub: 'which buttons show, their order', run: () => setDialog({ section: 'layout', spot: 'Rail' }) },
    ])
  }
  // the rail stays while Projects' sidebar is open: a kind whose list is hidden (Terminals, Browsers) keeps it
  const railUp = rail && (sideOpen || (sideOpens.projects ?? true))
  // the open project's color in the glass (Glass › Tint with the project's color, on unless off): its badge's, the auto one
  // of a letters badge with none picked; a picture or an icon with none picked: no tint
  const projTint = settings.projTint !== false && project && !project.kind ? (project.color && project.color !== 'none' ? project.color : !project.color && !project.icon && !(typeof project.picture === 'string' && project.picture) ? autoColor(project.id, TAB_COLORS) : undefined) : undefined
  const wsTint = settings.wsTint && ws?.color && ws.color !== 'none' ? ws.color : undefined // the open workspace's color in the glass (none on a page: .main[data-pages])
  const railAuto = settings.railAutoHide === true // Hide the rail: over the page as the pointer reaches the left edge
  const railNav = (
    <nav className="rail drag" aria-label="Projects, the board, scheduled tasks, terminals, browsers and settings" data-bare={railWords ? undefined : ''} style={{ width: railW }} onContextMenu={e => !e.defaultPrevented && railMenu(e)}>
      {histNav}
      <div className="rail-list">
        {kindButton(RAIL[0])}
        {railKept.map(x => ('kind' in x ? kindButton(x.kind) : railButton(x.key, x.icon, x.label, x.on, x.tip, x.run, x.n ? <span className="rail-count"><Num value={x.n} /></span> : x.mark)))}
        {railMore.length > 0 &&
          railButton('more', 'more', 'More', railMore.some(x => x.on), `More: ${railMore.map(x => x.label).join(', ')}`, () => {}, (n => (n ? <span className="rail-count"><Num value={n} /></span> : undefined))(railMore.reduce((a, x) => a + (x.n ?? 0), 0)), e =>
            openMenu(e, [
              ...railMore.map(x => ({ label: x.label, icon: x.icon, sub: x.tip, run: x.run, ...(x.on && { hint: 'ON' }), ...(x.n ? { pill: String(x.n), tone: 'warn' as const } : {}) })),
              ...(railHide.length ? [{ label: 'Show them all on the rail', icon: 'eye' as const, foot: true, run: () => void call('settingsSet', { railHide: [] }).catch(() => {}) }] : []),
              { label: 'Customize the rail…', icon: 'gear', foot: true, run: () => setDialog({ section: 'layout', spot: 'Rail' }) },
            ]),
          )}
        {(railPins.length > 0 || planPins.length > 0 || botPins.length > 0) && <span className="rail-sep" />}
        {railPins.map(pinButton)}
        {planPins.map(planButton)}
        {botPins.map(botButton)}
        <WidgetButtons widgets={ownWidgets} api={widgetApi} places={['rail']} look="rail" words={railWords} colors={railColors} />
        <span className="spacer" />
        {settings.devMode === true && railButton('picker', 'target', 'Pick', picking, `Pick an element: what it is, to copy into a prompt (development mode)${pickKey ? ` · ${pickKey}` : ''}`, () => setPicking(p => !p))}
        {aiOn(settings) && !railHide.includes('ai') && railButton('ai', 'ai', 'AI', dialog === 'ai', AI_TIP, go('ai'))}
        {railButton('settings', 'gear', 'Settings', settingsOf(dialog), `${kt('Settings', 'settings')}${view?.agentUpdates?.length ? ` · an update is out: ${view.agentUpdates.join(', ')} (Agents & profiles)` : ''}`, go('settings'), settings.updateDot === true && view?.agentUpdates?.length ? <span className="rail-dot" /> : undefined)}
      </div>
    </nav>
  )
  const railBar = railUp && (railAuto ? <RailAuto n={needN} onPin={() => void call('settingsSet', { railAutoHide: false }).catch(() => {})}>{railNav}</RailAuto> : railNav)
  // the status bar, full width (Zed's way): one bar under the sidebar and the main area, over every page too, the
  // sidebar's foot buttons first (with their words) and AI and Settings at its end; a phone's under the main area.
  // Off (Settings › Appearance › Status bar): none, its foot buttons at the sidebar's foot; a lost connection still
  // says so, as a phone's bar
  const noBar = settings.statusBar === false || (!narrow && !view.workspaces.length) // no workspace ever (a new install, its first project just added): nothing of one to say, the AI button in its corner; all archived keeps it (its usage, extensions, tunnels)
  const wideBar = !narrow && !noBar
  const pageHere = dialog !== null && isPlace(dialog) && view ? placeName({ d: dialog, ws: ws?.id ?? null }) : ''
  const pageBar = wideBar && !!pageHere // a page over the workspace: the bar says only what isn't the workspace's
  // the sidebar's foot buttons (Schedule, Board… without the rail; Video, Meme, Timer, its extensions, Settings), there
  // or first in the wide status bar (bar: without AI and Settings, which go at its end); words: their labels
  const footButtons = (words: boolean, bar = false) => (
    <>
          {!rail && !narrow && ( // the rail layout has them on its rail, a phone on its bottom bar
            <>
              <IconButton icon="clock" title={schedTip} page={schedulesFor !== undefined} className={runFailed ? 'dot' : ''} label={words ? 'Schedule' : undefined} onClick={toSchedules} />
              <IconButton icon="board" title={BOARD_TIP} label={words ? 'Board' : undefined} page={dialog === 'board'} onClick={toBoard} />
              {specsOn && <IconButton icon="spec" title={SPECS_TIP} label={words ? 'Specs' : undefined} page={!!specsOf(dialog)} onClick={toSpecs} />}
              {flowsOn && <IconButton icon="flow" title={FLOWS_TIP} label={words ? 'Workflows' : undefined} page={!!flowsOf(dialog)} className={flowsAsk ? 'dot' : ''} onClick={toFlows} />}
              {aiOn(settings) && !bar && <IconButton icon="ai" title={AI_TIP} label={words ? 'AI' : undefined} page={dialog === 'ai'} onClick={toAi} />}
              {botsHere && <IconButton icon="robot" title={BOTS_TIP} label={words ? 'Bots' : undefined} page={!!botsOf(dialog)} className={botsMark ? 'dot' : ''} onClick={toBots} />}
            </>
          )}
          {/* Video, Meme and Timer under ⋯ (each still off in Settings › Layout); one in use shows as its own button */}
          {!!video && <IconButton icon="youtube" title="The video you're watching" label={words ? 'Video' : undefined} on onClick={() => setDialog('video')} />}
          {timers.length + watches.length > 0 && <IconButton icon="timer" title="Timers: another one, or a stopwatch" label={words ? 'Timer' : undefined} on onClick={e => openMenu(e, startMenu())} />}
          {(extras => extras.length > 0 && <IconButton icon="more" className="foot-more" title={`More: ${extras.map(i => (i && 'label' in i ? i.label : '')).filter(Boolean).join(', ')}`} on={dialog === 'fun'} onClick={e => openMenu(e, extras)} />)([
            ...(settings.videoButton !== false && !video ? [{ label: 'Video', icon: 'youtube', tip: 'Watch a YouTube video while you work (off: Settings › Layout)', run: () => setDialog('video') } as MenuItem] : []),
            ...(settings.fun !== false ? [{ label: 'Meme', icon: 'smile', tip: 'A random meme from Reddit, for a break (off: Settings › Layout)', run: () => setDialog(d => (d === 'fun' ? null : 'fun')) } as MenuItem] : []),
            ...(settings.timerButton !== false && timers.length + watches.length === 0 ? [{ label: 'Timer', icon: 'timer', tip: 'A countdown, then a sound and a dialog or a notification (and the video paused, played or closed, if you like); or a stopwatch (off: Settings › Layout)', items: startMenu() } as MenuItem] : []),
            // place more: an extension's item, its click as its button's (an action, its full view, a fetch)
            ...ownWidgets.filter(w => w.on && placesOf(w).includes('more')).sort(extOrder).map((w): MenuItem => ({ label: w.label ?? w.name, mark: <ExtGlyph w={w} />, hint: w.badge, tip: w.here === null ? 'Per workspace: select one' : w.tip, off: w.here === null, run: () => extClick(w, widgetApi) })),
          ])}
          <WidgetButtons widgets={ownWidgets} api={widgetApi} places={rail ? ['foot'] : ['foot', 'rail'] /* no rail: its widgets here */} look="foot" words={words} />
          {!rail && !bar && !narrow && (
            <>
              <span className="spacer" />
              <IconButton icon="gear" title={kt('Settings', 'settings')} keyId="settings" label={words ? 'Settings' : undefined} page={settingsOf(dialog)} onClick={toSettings} />
            </>
          )}
    </>
  )
  return { AI_TIP, achAll, achHidden, achN, aiFab, aiNames, projTint, calOn, costsOn, ctxLook, ctxOn, deskOn, doStep, footButtons, histNav, label, labels, listOff, mark, noBar, notesOn, ownWidgets, pageBar, phoneItems, pinPlan, portStop, portUp, ports, radarKey, radarOf, railBar, railColor, railUp, samePlan, schedulesFor, shownWidgets, stepItem, stepOf, stepsOn, strip, stripBar, tabsAt, toAi, toSettings, todosOn, whereNow, wideBar, wsMore, wsTint } as const // the literal types App had (tabsAt, ctxLook)
}

// Linux, Laki's own head (main's ownHead, no system frame: bridge.winBtn): minimize, maximize or restore, and close (it
// quits, as the system's did) at the window's top right, over the bars, which keep room for them (styles.css .own-head)
export function WinButtons() {
  const [maxed, setMaxed] = useState(false)
  useEffect(() => (bridge?.winMaxed?.().then(setMaxed), bridge?.onWinMaxed?.(setMaxed)), [])
  return (
    <div className="win-btns" role="group" aria-label="Window">
      <IconButton icon="minus" title="Minimize" tip={false} onClick={() => bridge?.winBtn?.('min')} />
      <IconButton icon={maxed ? 'copy' : 'square'} title={maxed ? 'Restore' : 'Maximize'} tip={false} onClick={() => bridge?.winBtn?.('max')} />
      <IconButton icon="x" title="Close" tip={false} className="win-close" onClick={() => bridge?.winBtn?.('close')} />
    </div>
  )
}

// Hide the rail (settings.railAutoHide): out of the layout, its column the page's. The pointer at the window's left edge
// (a strip a few pixels wide) slides it out over the page; leaving it slides it back a moment later. Keyboard focus in it
// keeps it out. While hidden, the edge counts what needs you; a pin at its foot docks it again
function RailAuto({ n, onPin, children }: { n: number; onPin: () => void; children: ReactNode }) {
  const [out, setOut] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const show = () => (clearTimeout(timer.current), setOut(true))
  const hide = () => (clearTimeout(timer.current), (timer.current = window.setTimeout(() => setOut(false), 400)))
  return (
    <div className={`rail-auto${out ? ' out' : ''}`} onPointerEnter={show} onPointerLeave={hide} onFocus={e => e.target.matches(':focus-visible') && show()} onBlur={e => !e.currentTarget.contains(e.relatedTarget as Node | null) && hide()}>
      {children}
      <button type="button" className="rail-auto-pin nodrag" tabIndex={out ? 0 : -1} aria-label="Keep the rail docked" data-tip="Keep the rail docked" onClick={onPin}>
        <Icon name="pin" size={13} />
      </button>
      <div className="rail-edge" aria-hidden="true">
        {n > 0 && <span className="rail-edge-n">{n > 99 ? '99+' : n}</span>}
      </div>
    </div>
  )
}
