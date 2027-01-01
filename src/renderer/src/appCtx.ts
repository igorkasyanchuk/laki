// What App's parts read of App: menus.ts, keydown.ts, Palette.tsx, TabBar.tsx, Sidebar.tsx and Dialogs.tsx. App builds
// it each render, after `if (!view)` (so `view` is there), from its own state and helpers: all state and every hook
// stay in App, and a part destructures what it uses. A new field: its type here, then its name in App's `appBase`.
import type { BriefAt } from './briefs'
import type { Call } from '../../shared/api'
import type { ClosedPage } from './closedPages'
import type { Dispatch, ReactNode, RefObject, SetStateAction } from 'react'
import type { ExtTab } from './Extension'
import type { DeskAsk } from './Desk'
import type { ProjectTab } from './Project'
import type { Places } from '../../shared/queueText'
import type { Account, AchievementsKept, Gate, LaterWhen, MergeMethod, PlanKind, PlanPin, Project, ProjectConfig, RunScript, Sep, Settings, Stat, TabView, View, WidgetCtx, WidgetMenu, WidgetView, WorkspaceView, WsSort } from '../../shared/types'
import type { FlowStartAt, Sel as FlowSel } from './Workflows'
import type { Edit, PanelApi, PanelTab } from './SidePanel'
import { AGENT_COLORS, load, type IconName, type MenuItem, type useRowDrag } from './ui'
import type { Achievement } from '../../shared/achievements'
import type { AppInfo, RowMark, SkillInfo, WidgetsApi } from './Settings'
import type { PeekText } from './peek'
import type { Step, StepId } from '../../shared/nextStep'
import type { Inserted, Inserts } from './PromptInput'
import type { SayModal } from '../../shared/widget'
import type { WorkflowItem } from '../../shared/workflow'
import type { Layout, Role, RoleLayout, RoleTab } from '../../shared/layout'
import type { KeyId, KeyMap } from '../../shared/keys'
import type { NewWsParams, Shot } from './panels'
import type { Collision } from '../../shared/overlap'
import type { Notice } from './Shown'
import type { Shows } from '../../shared/showQueue'
import type { AutoKey, Check, FixAsk, LabelApi, PRAct, WsInfo } from './Info'
import type { WidgetApi } from './Widgets'
import type { menusOf } from './menus'
import type { layoutOf } from './TabBar'
import type { sideOf } from './Sidebar'
import { type bulkRisk, botsPlace, shownStatus, wsShown } from './text'
import type { RmState } from './text'
import type { AskRow } from './ui'
import type { AgentUsage } from './Usage'
import type { ReaderApi } from './Reader'
import type { TunnelApi } from './Tunnel'
import type { TurnApi } from './TurnStrip'
import type { NewLine, UpdateState } from '../../shared/update'
export type News = { lines: NewLine[]; more: number; versions: string[] } // U13's card: shared/update.ts newsSince
import type { ReviewApi } from './FullReview'
import type { SelectionUse } from './SelPill'
import type { Drag } from './Panes'

// the page or dialog over the workspace, App's `dialog`
export type Dialog = null | 'toolbar' | 'drafts' | 'recent' | 'branches' /* F279 */ | 'archived' /* U362 */ | 'shown' | { shown: string /* a tab: what it showed */ } | 'chats' | 'scriptLogs' | { scriptLogs: number /* R366: that run's time, unfolded */ } | 'new' | 'project' | 'clone' | 'newProject' | 'palette' | 'starters' | 'onboard' | 'files' | 'search' | 'ship' |
  'custom' | 'settings' | 'help' | 'about' | 'board' | 'watch' | 'achievements' | 'bird' | 'ai' | 'usage' | 'calendar' | 'desk' | 'todos' | 'glance' | 'schedules' | 'fun' | 'video' |
  'timer' | 'importantTimer' | { timer: string } | { timerNote: string } | { remind: string } | { message: string[] /* Message N workspaces: the sidebar's picked */ } | { sendLater: string; edit?: string; to?: string; text?: string;
  back?: 'ai' } | { conflicts: string /* F17: a paused merge's, by hand: that workspace's */ } | { timerCmd: string } | { schedules: string; make?: true /* opened on a new task's form (a project page's New task) */; edit?: string /* on that task's form (a tab's scheduled tasks' Edit) */ } | { compare: string } | { widget: string; back?: Dialog; turn?: { tab: string; at: number } /* P5:
  a turn chip's: that turn's data */ } | { extension: string; back?: Dialog; tab?: ExtTab; edit?: string; start?: DeskAsk; key?: string } | { uikit: true;
  icons?: boolean; can?: boolean; back?: Dialog } | { sees: 'claude' | 'codex' | 'pi'; in?: string } /* F6: What it sees, from a workspace's Info: in that project */ |
  { settings: string; script?: 'run'; spot?: string } | { section: string; spot?: string } | { rename: string } | { renameWs: string }
  | { phoneAt: string; name: string } /* Continue on phone: the link (pwa.ts continueLink) and what it opens */ | { wsTools: string } | { sep: string;
  id?: string } | { logs: string; title: string; back?: Dialog } | { attachPr: string } | { importWt: string } | { importChats: string } | { ciLog: string;
  job: string; name: string; url?: string } | { notes: string } | { project: string; tab?: ProjectTab } | { specs: string; of?: string; kind?: PlanKind;
  slug?: string; templates?: boolean } | { workflows: string; run?: string; start?: FlowStartAt; wf?: FlowSel; nav?: string; draft?: { id: string; text: string } /* Save as a workflow's: opened unsaved */ } | { note: string } | { brief: BriefAt } | { bots: string /* a bot's id, 'new', '': the first */; thread?: string /* that side thread of its open beside its chat */; tab?: import('./links').BotTab /* U157: its tab, none: the chat */; board?: boolean /* the Board, or not; none: as you left it (botsAt) */ }
// the rail layout's kinds (Settings › Appearance › Layout)
export type RailKind = 'projects' | 'shells' | 'browsers'
export const quickKind = (k?: string) => k === 'shells' || k === 'browsers' // Terminals' and Browsers': no tasks, steps or peek (No project's, scratch, has them)
// a place back and forward go to (settings.history): a page (or none: the workspace view) and the workspace selected
export type Place = { d: Dialog; ws: string | null }
// a file open in the app (the preview's tabs): its workspace, path and line; an artifact's is read-only; ext: a file
// opener's full view (an extension's action with view, on this file) in its place
export type Opened = { ws: string; path: string; line?: number; n: number; edit?: Edit; storage?: boolean; ext?: string }
export type Where = { ws?: string; project?: string; widget?: string; file?: string; storage?: boolean } // what Open in opens: a folder (a widget's too), or a file in a workspace

// a tab's color: its own, else its agent's ('none' turns that off)
export const colorOf = (t?: TabView) => t?.color ?? AGENT_COLORS[t?.preset ?? '']
export const WEB = /\.(x?html?|svg|pdf|xml|json|png|jpe?g|gif|webp)$/i // what browsers show
export const wsName = wsShown
// the sidebar's filter (its funnel): words in a workspace's name, branch or PR, and at most one of these
export const ONLY = [
  ['needs', 'Needs you'],
  ['busy', 'Working'],
  ['pr', 'With a PR'],
] as const
export type Find = { q: string; at?: string /* U143: the match ↓↑ are on, its workspace: ⏎ opens it */; only?: (typeof ONLY)[number][0]; projects?: string[]; client?: string } // projects: only these (none: all); client: a trusted client's workspaces (Settings › Security's Show its workspaces)

// the sidebar's timers: what happens as one ends (a notification and a message always)
export const TIMER_THEN = [
  ['notify', 'Just tell me', 'bell'],
  ['pause', 'Pause the video', 'stop'],
  ['play', 'Play the video', 'run'],
  ['close', 'Close the video', 'x'],
  ['command', 'Run a command…', 'terminal'],
] as const
export type Then = (typeof TIMER_THEN)[number][0]
export type Watch = { id: string; ms: number; from?: number } // a stopwatch
export type Timer = { id: string; end: number; ms: number; then: Then | 'remind' | 'send'; cmd?: string; ws?: string; tab?: string; text?: string; left?: number; note?: string; important?: boolean; kept?: true; failed?: string; when?: LaterWhen; now?: string; over?: true /* F106: an event it waits for, what that does now, a day gone by */ } // kept: the daemon's (Send later to an agent tab: view.laters), failed: why it wasn't sent; important: its end a card on screen (main's addCard), not the dialog; cmd: then's command, run in ws; remind: a notification about ws; send: text to the agent tab (Send later); left: paused, the ms it has left (end means nothing then); note: what it's for (Go out), on its bar and as it ends

// an action the ⋯ menus and the palette both show
export type Action = { label: string; icon: IconName; hint?: string; key?: string; danger?: boolean; sub?: string; tip?: string; run: () => void; cmd?: () => void }

export const SCRIPT_ICONS: Record<RunScript, IconName> = { test: 'check', lint: 'search', format: 'code', deploy: 'ship' }

// where a folder opens: editors (one of them is ⌘E's), Finder, terminals
export const EDITOR_IDS = ['cursor', 'zed', 'vscode', 'windsurf', 'antigravity', 'sublime', 'webstorm', 'intellij', 'xcode', 'custom']

export const appIcon = (id: string): IconName => (id === 'finder' ? 'folder' : EDITOR_IDS.includes(id) ? 'code' : 'terminal')

export const tabGlyph = (t: TabView) => (t.limit ? 'limit' : t.done && shownStatus(t) === 'idle' ? 'done' : t.status === 'exited' && t.code === 0 ? 'ok' : shownStatus(t))

// its PR as #n (the scan's, else the linked URL's): ⌘K and the sidebar's filter find a workspace by its PR's number
export const prNum = (w: WorkspaceView) => (n => (n ? `#${n}` : undefined))(w.pr?.number ?? /\/pull\/(\d+)/.exec(w.prUrl ?? '')?.[1])

// App's state and helpers its parts read: a field each, sorted
// a workspace's state in words, for the sidebar's Extended and Cards rows
export const STATE_WORDS: Record<string, string> = { waiting: 'needs you', running: 'working', done: 'done', idle: 'idle', exited: 'stopped', ok: 'ended', limit: 'at its usage limit' }
export const clip = (s: string, n = 60) => (t => (t.length > n ? `${t.slice(0, n - 1)}…` : t))(s.replace(/\s+/g, ' ')) // a message on one line
// a timer's quick lengths, minutes
export const MINUTES = [1, 5, 10, 15, 25, 30, 45, 60]
export const span = (ms = 0) => (ms % 3600000 === 0 ? `${ms / 3600000} h` : ms % 60000 === 0 ? `${ms / 60000} min` : [Math.floor(ms / 60000) && `${Math.floor(ms / 60000)} min`, `${Math.round((ms % 60000) / 1000)} s`].filter(Boolean).join(' '))

// the Settings page, in any of its forms: all of it, a project's, or a section asked for
export const settingsOf = (d: Dialog) => d === 'settings' || (typeof d === 'object' && !!d && ('settings' in d || 'section' in d))
// the Specs page: specs is a project's id, '' all; kind and slug, the one to open
export const specsOf = (d: Dialog) => (d && typeof d === 'object' && 'specs' in d ? d : undefined)
// the Notes page: note, the one open ('': the first)
export const briefOf = (d: Dialog) => (d && typeof d === 'object' && 'brief' in d ? d.brief : undefined)
export const notesOf = (d: Dialog) => (d && typeof d === 'object' && 'note' in d ? d : undefined)
export const botsOf = (d: Dialog) => (d && typeof d === 'object' && 'bots' in d ? d : undefined)
// what the Bots page shows for it (text.ts botsPlace; Bots.tsx keeps both as you go)
export const botsAt = (d: Dialog, view: Pick<View, 'bots'> | null) => (b => b && botsPlace(b, view?.bots ?? [], { board: load('laki.botsBoard', false), id: load('laki.botLast', '') }))(botsOf(d))
// the Workflows page: run, the run to open
export const flowsOf = (d: Dialog) => (d && typeof d === 'object' && 'workflows' in d ? d : undefined)
// an extension's page (Extension.tsx): its id ('' a new one), and the page it goes back to
export const extOf = (d: Dialog) => (d && typeof d === 'object' && 'extension' in d ? d : undefined)
// an extension page's key: a new one's its dialog's own, kept as its first ask names it (key), so it isn't drawn again then
const extKeys = new WeakMap<object, string>()
export const extKey = (e: { extension: string; key?: string }) => e.key ?? (e.extension || extKeys.get(e) || (k => (extKeys.set(e, k), k))(`new-${Math.random().toString(36).slice(2)}`))
// the Extension page's way back, in words
export const PAGE_WORDS: Record<string, string> = { ai: 'AI', desk: 'My Desk', todos: 'To-dos', glance: 'Glance', calendar: 'Calendar', board: 'Board', achievements: 'Achievements', bird: 'Bird view', schedules: 'Schedule', help: 'Help', usage: 'Usage' }
export const backWord = (d: Dialog | undefined) => (d && typeof d === 'object' && 'section' in d && d.section === 'widgets' ? 'Extensions' : settingsOf(d ?? null) ? 'Settings' : (typeof d === 'string' && PAGE_WORDS[d]) || 'Back')

export type AppBase = {
  cur: { current: AppCtx } // the latest render's: a kept row's, tab's or pane's handlers call through it (ui.tsx Kept)
  accountsOf: (agent?: string) => (Account | { id: string; name: string })[]
  achAll: Achievement[]
  achHidden: string[]
  achKept: AchievementsKept
  achN: number
  achRef: RefObject<AchievementsKept>
  achSet: (o: AchievementsKept) => Promise<any>
  addTimer: (ms: number, more?: Partial<Timer> & { on?: string }) => void
  aiDock: boolean
  aiNames: { id: string; name: string }[]
  allows: (w: WorkspaceView, k: 'approve' | 'close' | 'merge' | 'land') => boolean
  anchor: RefObject<string | null>
  apps: AppInfo[]
  archive: (w: WorkspaceView, asked?: boolean) => Promise<void>
  artMenu: (w: WorkspaceView, path: string) => MenuItem[]
  rmArts: (w: WorkspaceView, paths: string[]) => Promise<boolean> // U190: true: gone
  rmOk: (w: WorkspaceView) => boolean
  sendPhone: (w: WorkspaceView, path: string) => Promise<unknown>
  artPage: (w: WorkspaceView, path: string, wt?: boolean) => string | undefined
  artView: { ws: string; path: string; wt?: boolean } | null
  asFile: (w: WorkspaceView, path: string) => (() => undefined) | undefined
  attachable: (w: WorkspaceView) => boolean
  bgUrl: string
  busyWith: <T>(ids: string[], what: string, f: () => Promise<T>) => Promise<T>
  byId: (id: string) => TabView | undefined
  call: Call
  calOn: boolean
  canLater: boolean
  cfgSheet: (p: Project) => Promise<void>
  checking: string | undefined
  closePage: (w: WorkspaceView) => Promise<void>
  reopenPage: (which?: ClosedPage) => Promise<void> // ⇧⌘T on a Browsers page: the newest closed one again (closedPages.ts), or the one named
  keptPages: { list: () => ClosedPage[]; forget: (p: ClosedPage) => void } // the closed ones, newest first (the + menu's Kept)
  closePreview: () => Promise<undefined>
  closeTabs: (ts: TabView[]) => Promise<void>
  reopenTab: (w?: WorkspaceView | null, index?: number) => Promise<unknown>
  stopAllAsk: () => Promise<void> // U8: Stop all agents, asked first
  copy: (text: string) => Promise<void>
  copyTab: (t: TabView) => undefined
  costsOn: boolean
  ctxLook: "line" | "ring" | "status" | undefined
  ctxOn: boolean
  deskOn: boolean
  devRunning: boolean
  devTab: TabView | undefined
  dialog: Dialog
  dock: (on: boolean) => void | NodeJS.Timeout
  done: (text: string, undo?: () => void) => void
  doStep: (w: WorkspaceView, s: Step) => void | Window | null
  dropAgent: (w: WorkspaceView) => TabView
  dropOn: string | null
  dropProps: (w: WorkspaceView) => { onDragOver: (e: React.DragEvent) => void | false; onDragLeave: (e: React.DragEvent) => void | false; onDrop: (e: React.DragEvent) => void }
  earn: (id: string) => void
  editor: string
  editorName: string
  editScripts: () => void | undefined
  extCfg: WidgetsApi
  editLayout: (on: boolean) => void // P3: Edit layout mode on or off
  extInserts: (ctx?: WidgetCtx, project?: string) => Inserts
  intoTab: (t: TabView, text: string, files?: undefined, say?: string) => Promise<void> // U347: words in its box, or at its prompt
  extItems: (show: string, x: WorkspaceView | undefined | null, ctx: WidgetCtx, file?: string) => MenuItem[]
  extMenus: (show: string, x?: WorkspaceView | null, file?: string) => { w: WidgetView; m: WidgetMenu }[]
  extModal: { wid: string; ws?: string | undefined; m: SayModal; n: number } | null
  extOn: (x?: WorkspaceView | null) => WidgetView[]
  extRun: (w: WidgetView, m: WidgetMenu, ctx: WidgetCtx, into?: (t: Inserted) => void) => Promise<void>
  extWs: (x?: WorkspaceView | null) => WorkspaceView | undefined
  fail: (e: unknown) => void
  find: Find | null
  findIn: (on?: 'page' | 'has') => boolean
  fitFoot: (el: HTMLDivElement | null) => (() => void) | undefined
  floated: string[]
  floatTab: (id: string, on?: boolean) => void | undefined
  flowItems: WorkflowItem[]
  flowMenu: (w: WorkspaceView) => MenuItem[]
  flowsHere: (w: WorkspaceView) => WorkflowItem[]
  flowsOn: boolean
  fold: (id: string) => void
  folded: string[]
  fontSize: number
  footButtons: (words: boolean, bar?: boolean) => React.JSX.Element
  forkWs: (w: WorkspaceView) => Promise<void>
  full: boolean
  gallery: string | null
  artAt: { ws: string; path: string } | null // M17
  gated: <T>(w: WorkspaceView, step: Gate, f: (force?: boolean) => Promise<T>) => Promise<T | undefined>
  git: boolean
  going: Record<string, string>
  group: Layout | null
  groupMoves: (ws_: WorkspaceView[]) => MenuItem[]
  groups: Layout[]
  held: { open: boolean; shot: boolean; quick: boolean; tell: boolean; talk: boolean }
  hereCtx: () => WidgetCtx
  hist: RefObject<{ at: Place[]; i: number; going?: string | undefined }>
  histNav: false | React.JSX.Element
  historyOn: boolean
  hotkey: string | null
  quickKey: string | null // Q1: the quick bar's ('' off)
  tellKey: string | null // Q7: show and tell's ('' off)
  talkKey: string | null // Q2: the talk key ('' off)
  inBrowser: (w: WorkspaceView, path: string) => undefined
  info: boolean
  inReader: (id: string) => boolean
  inViewer: (path: string) => boolean
  isTerm: (w: WorkspaceView) => boolean
  kb: KeyMap
  keyText: (k: string) => string
  kh: (id: KeyId) => string | undefined
  kindOf: (w: WorkspaceView) => RailKind
  kt: (title: string, id: KeyId) => string
  labels: boolean
  laterCancel: (w: WorkspaceView) => Promise<void>
  laterChange: (w: WorkspaceView) => Promise<void>
  laterNow: (w: WorkspaceView) => undefined
  layoutsOn: boolean
  layoutWait: RefObject<{ ws: string; tree: RoleLayout; panel?: { open: boolean; tab?: string | undefined; w?: number | undefined } | undefined; needs: Role; until: number } | null>
  listOff: boolean
  live: WorkspaceView[]
  made: RefObject<{ key: number; page: number }>
  making: { key: number; project: string; place?: string | undefined; name: string }[]
  mark: (m: RowMark) => boolean
  markUnread: (id: string) => Promise<unknown>
  moveWs: (d: number) => void | undefined
  narrow: boolean
  needAfter: (from?: string) => TabView | undefined
  needing: TabView[]
  needsYou: (t: TabView) => boolean
  newFor: string | undefined
  newImages: Shot[]
  newIn: (p: Project) => void | Promise<void>
  newInit: (Partial<NewWsParams> & { linked?: boolean | undefined; suggested?: { ws: string; id: string } }) | undefined
  newTab: (preset: string, cmd?: string | undefined, w?: WorkspaceView | null, own?: boolean) => Promise<void | null>
  newTabActions: Action[]
  newWord: (p: Project) => "New browser" | "New terminal" | "New workspace"
  newWs: (projectId?: string, init?: Partial<NewWsParams>) => void
  nextNeed: (sent?: string) => void
  flipWs: () => void // ⌃Tab: the workspace before (App's laki.visits)
  notesOn: boolean
  onboard: { done: string[]; seen?: boolean | undefined; off?: boolean | undefined }
  onboardDone: Set<string>
  openFile: (f: Omit<Opened, 'n'>) => void
  openIn: (app: string, where?: Where) => void
  openInItems: (where?: Where) => MenuItem[]
  openMenu: (e: DOMRect | React.MouseEvent<Element, MouseEvent>, items: MenuItem[], align?: "left" | "right" | undefined) => void
  wsTabMenu: AppBase['openMenu'] // a workspace's or a tab's: macOS's with Menus: macOS
  openPort: (port: number, url?: string) => void | Window | null
  openProject: () => Promise<void>
  openReview: () => void | null
  reviewGo: (w: Pick<WorkspaceView, 'id'>) => void // another workspace's Review tab (its Next bar, ⌘K's Review next)
  order: WorkspaceView[]
  overlapsAt: { w: string; list?: Collision[] | undefined; err?: string | undefined } | null
  own: number
  ownWidgets: WidgetView[]
  pageZoom: number
  panelApi: (w: WorkspaceView) => PanelApi
  panelOpen: boolean
  panelShown: boolean
  panelKept: boolean // the side panel is drawn: shown, or leaving (App's useKept)
  panelHost: { out: boolean; float: (on?: boolean) => void } // the side panel in a window of its own (panelWin.ts usePanelHost)
  panelTab: PanelTab
  panelW: number
  peek: { id: string; top: number; left: number; oy?: number } | null
  peekBox: RefObject<HTMLDivElement | null>
  peekStat: { id: string; stat: Stat } | null
  peekTimer: RefObject<number>
  picked: string[]
  picking: boolean
  pickKey: string
  pinned: WorkspaceView[]
  pinPlan: (r: PlanPin, on: boolean) => void
  placeName: (p: Place) => string
  notices: Notice[]
  answerNotice: (n: Notice, choice?: string) => void
  prAct: (w: WorkspaceView, act: PRAct, method?: MergeMethod, check?: string) => Promise<void | false>
  setAuto: (w: WorkspaceView, k: AutoKey, v: boolean) => Promise<void>
  previewed: Opened | null
  prFix: (w: WorkspaceView, what: FixAsk, job?: string) => Promise<boolean>
  pullWs: (w: WorkspaceView) => Promise<unknown> // F100
  gitOpAct: (w: WorkspaceView, how: 'resolve' | 'continue' | 'abort') => Promise<void> // a paused rebase's (WsActions)
  stuckItems: (w: WorkspaceView) => MenuItem[] // #3: a stuck PR's Nudge reviewers or Open the slow check
  prMenu: (w: WorkspaceView) => MenuItem[]
  project: Project | undefined
  projOf: (w?: { project: string } | null) => Project | undefined
  quickNew: (kind: "browsers" | "shells", url?: string | undefined, front?: boolean, at?: { project: string; place?: string | undefined } | undefined) => Promise<void>
  termFocus: () => void // the keyboard to the terminal shown (U126), after the paint; nothing open over it
  termType: (cmd: string, project?: string) => Promise<void>
  radarKey: (w: WorkspaceView, c: Collision) => string
  radarOf: (w: WorkspaceView) => Collision[]
  updateWs: (w: WorkspaceView) => Promise<{ merged?: boolean; told?: boolean }> // F8: wsUpdate, merge (or its agent told), with its toast
  rail: boolean
  railBar: false | React.JSX.Element
  railKind: RailKind
  railOf: (k?: string) => RailKind // a project's kind (scratch: projects)
  rawKind: (w: WorkspaceView) => RailKind
  readerOn: boolean
  readSwitch: (id?: string) => ReactNode // U2: Terminal | Reader for a tab (App)
  onePane: boolean // the selected tab's pane is alone (no split): the tab bar has its switch
  refreshPR: () => Promise<void>
  reply: { tab: string; text: string; x: number; y: number; quote?: true } | null
  replyTo: (id: string) => TabView[]
  restart: (id: string, ms: number) => void
  restore: (id: string) => Promise<void>
  revealArt: (w: WorkspaceView, path: string) => undefined
  reviewOn: boolean
  reviewSeen: Record<string, string>
  reviewTab: boolean
  ring: (id: string) => void
  rmItem: (w: WorkspaceView) => MenuItem
  rmWs: (w: WorkspaceView) => Promise<void>
  archiveLost: (e: Error) => 'lost' | undefined // R109: a wsArchive refused as git couldn't keep its files (WsRemove.tsx)
  loseAsk: (ws: WorkspaceView[]) => Promise<boolean> // R109: archived without them? (WsRemove.tsx)
  rmRow: (w: WorkspaceView, archive: boolean) => Promise<{ row: AskRow; state: RmState }> // U29: a bulk ask's row (WsRemove.tsx)
  rmSome: (ws_: WorkspaceView[], o?: { archive?: (ws_: WorkspaceView[]) => unknown; went?: () => void }) => Promise<unknown> // several deleted at once, asked, Undo after (WsRemove.tsx)
  riskRows: (ws_: WorkspaceView[], archive: boolean) => Promise<{ rows: AskRow[]; risk: ReturnType<typeof bulkRisk> }>
  several: (ws_: WorkspaceView[]) => string
  roleTabs: (w: WorkspaceView, gs: Layout[]) => RoleTab[]
  rows: ReturnType<typeof useRowDrag>
  run: () => Promise<void | null>
  runFlow: (f: WorkflowItem, ws?: string) => void
  runMenu: (w?: WorkspaceView | null) => MenuItem[]
  runScript: (w: WorkspaceView, k: RunScript) => Promise<void>
  samePlan: (a: PlanPin, b: { project: string; kind: PlanKind; slug: string }) => boolean
  schedulesFor: string | undefined
  selectGroup: (g: Layout) => void
  selectTab: (ref: string | { id: string; workspace: string }) => void
  goTab: (ref: string | { id: string; workspace: string }) => void // selectTab and a page over it closed (U140): a click's, a key's
  goWs: (id: string) => void // setWsId, so too
  sendLater: (to?: string, text?: string) => void
  setAiFloat: Dispatch<SetStateAction<boolean>>
  setArtsIn: Dispatch<SetStateAction<string | null>>
  setArtView: Dispatch<SetStateAction<{ ws: string; path: string; wt?: boolean } | null>>
  setDialog: Dispatch<SetStateAction<Dialog>>
  setExtModal: Dispatch<SetStateAction<{ wid: string; ws?: string | undefined; m: SayModal; n: number } | null>>
  setFind: Dispatch<SetStateAction<Find | null>>
  setFinds: Dispatch<SetStateAction<Record<string, number>>>
  setFolded: Dispatch<SetStateAction<string[]>>
  setGallery: Dispatch<SetStateAction<string | null>>
  setGroups: (next: Layout[]) => void | false | null
  setMaking: Dispatch<SetStateAction<{ key: number; project: string; place?: string | undefined; name: string }[]>>
  setNewFor: Dispatch<SetStateAction<string | undefined>>
  setNewImages: Dispatch<SetStateAction<Shot[]>>
  setNewInit: Dispatch<SetStateAction<(Partial<NewWsParams> & { linked?: boolean | undefined; suggested?: { ws: string; id: string } }) | undefined>>
  setOnboard: Dispatch<SetStateAction<{ done: string[]; seen?: boolean | undefined; off?: boolean | undefined }>>
  setOverlapsAt: Dispatch<SetStateAction<{ w: string; list?: Collision[] | undefined; err?: string | undefined } | null>>
  setPanelOpen: Dispatch<SetStateAction<boolean>>
  setPanelTab: Dispatch<SetStateAction<PanelTab>>
  setPanelW: Dispatch<SetStateAction<number>>
  setPeek: (p: { id: string; top: number; left: number; oy?: number } | null) => undefined
  setPicked: Dispatch<SetStateAction<string[]>>
  setPicking: Dispatch<SetStateAction<boolean>>
  setRadarHid: Dispatch<SetStateAction<string[]>>
  setRead: (id: string, m: 'reader' | 'term') => void
  setReply: Dispatch<SetStateAction<{ tab: string; text: string; x: number; y: number; quote?: true } | null>>
  setReveal: Dispatch<SetStateAction<string[]>>
  setRunsSeen: Dispatch<SetStateAction<string>>
  setSeenSecs: Dispatch<SetStateAction<string[]>>
  setSharing: Dispatch<SetStateAction<string | null>>
  setShows: Dispatch<SetStateAction<Shows>>
  setSideOpen: (v: boolean | ((o: boolean) => boolean)) => void
  setStrip: (k: RailKind, at?: 'left' | 'right') => void
  setTimer: (id: string, f: (t: Timer) => (Timer & { on?: string }) | null) => void
  setTimers: Dispatch<SetStateAction<Timer[]>>
  settings: Settings
  settingsKey: number
  setVideo: Dispatch<SetStateAction<{ src: string; play?: boolean | undefined; at?: number | undefined; min?: boolean | undefined } | null>>
  setWatch: (id: string, f: (w: Watch) => Watch | null) => void
  setWsId: Dispatch<SetStateAction<string | null>>
  budgetSaid: { current: string } // the memory budget: why nothing could be unloaded
  sharing: string | null
  shotKey: string | false | null
  showInfo: (on?: boolean) => void
  showQ: Shows
  showNew: (id: string, ...more: string[]) => void
  shownWidgets: WidgetView[]
  showPanel: (t: PanelTab, file?: { ws: string; path: string }) => void
  sideOpen: boolean
  sideW: number
  sortedRows: (p: Project, ws: WorkspaceView[]) => (Sep | WorkspaceView)[]
  lastAt: (w: WorkspaceView) => number // when it last worked: its agents' latest turn or ask (this window's, the view's), else when it was made
  sortItems: (cur: WsSort | undefined, pick: (s: WsSort | undefined) => void, inherit?: WsSort) => MenuItem[]
  specsOn: boolean
  split: (edge: "bottom" | "right", next?: string) => Promise<void>
  stale: (rows: SkillInfo[]) => void
  staleMin: number
  start: (e: React.PointerEvent, tab: string, whole: boolean) => void
  statKey: string
  stepItem: (w: WorkspaceView) => MenuItem[]
  stepOf: (w: WorkspaceView) => Step | undefined
  stepsOn: boolean
  strip: "left" | "right" | undefined
  tab: TabView
  tabByWs: Record<string, string>
  tabsAt: "bottom" | "left" | "right" | "top"
  targets: AppInfo[]
  termIn: (p: Project, place?: string) => Promise<void>
  termsOk: boolean
  termWhere: (p: Project) => string
  timers: Timer[]
  tint: (w: WorkspaceView) => string | undefined
  toast: (text: string, undo?: () => void, label?: string, ok?: boolean, err?: boolean, ms?: number, more?: { label: string; run: (at: DOMRect) => void }[]) => void // err: an error's red edge; ms: how long it stays (unset: 8 s with an Undo, else 6); more: other buttons after it
  todosOn: boolean
  toggleArtifacts: () => void
  toggleFull: (on?: boolean) => void | undefined
  togglePanel: (t?: PanelTab) => void
  toSettings: () => void
  touch: boolean
  travel: (j: number) => void
  leaveSettings: () => void // U172: out of Settings, to where it was opened from
  video: { src: string; play?: boolean | undefined; at?: number | undefined; min?: boolean | undefined } | null
  view: View
  waits: RefObject<Map<string, string>>
  watches: Watch[]
  whereNow: () => Promise<string>
  wideBar: boolean
  widgetApi: WidgetApi
  ws: WorkspaceView | null
  wsActions: Action[]
  phoneAt: (id: string, panel?: string) => string | undefined // Continue on phone's link, while remote access is up
  wsAt: (d: number) => WorkspaceView | undefined
  wsHere: string | null
  wsMore: (extra?: MenuItem[]) => MenuItem[] // extra: after the next step's item (the tab bar's Layout)
  zoom: (d: number) => void
  AI_TIP: string
  achMore: number
  aiFab: boolean
  aiFloat: boolean
  behindMenu: (w: WorkspaceView) => MenuItem[]
  branchFull: boolean
  connected: boolean
  fly: "" | "down" | "landed" | "up"
  infoOf: (w: WorkspaceView, cfg?: ProjectConfig | undefined) => WsInfo
  limits: (rows: AgentUsage[]) => AgentUsage[]
  noBar: boolean
  pageBar: boolean
  portStop: (ws: WorkspaceView, port: number) => ReactNode | null
  portUp: boolean
  ports: number[]
  problem: string | undefined
  readerApi: ReaderApi
  setBranchFull: Dispatch<SetStateAction<boolean>>
  shortBranch: (b: string, project?: string) => string
  toAi: () => void
  tracked: string[]
  tunnelApi: (w: WorkspaceView) => TunnelApi
  turnApi: (ws: string) => TurnApi
  upd: UpdateState | null
  artsIn: string | null
  browsed: string[]
  checkHid: string[]
  ciLog: (w: WorkspaceView, c: Check) => void | "" | Window | null
  closeFile: (f: Opened) => Promise<void>
  detachPr: (w: WorkspaceView) => undefined
  neverPr: (w: WorkspaceView) => MenuItem[]
  finds: Record<string, number>
  guests: RefObject<Map<string, number>>
  sound: Record<string, 'on' | 'muted'> // a Browsers page's sound, by its workspace: heard, or muted (till unmuted); none: quiet
  muteWs: (ws: string) => void
  hookHid: string[]
  label: (id: string) => ReactNode | undefined
  labelApi: (w: WorkspaceView) => LabelApi
  pageSeen: (id: string, url: string, title: string) => void
  paneDeps: (id: string) => unknown[]
  paneNow: RefObject<{ inLaki: (uri: string) => void; openPath: (tab: string, path: string) => Promise<void>; openCode: (tab: string) => (path: string, line: number | undefined, other: boolean) => undefined; selectionTo: (id: string) => (text: string, how: SelectionUse) => void; peekImage: (id: string) => (path: string) => Promise<string | null | undefined>; peekDoc: (id: string) => (path: string) => Promise<PeekText | undefined | null>; readerApi: ReaderApi; turnApi: (ws: string) => TurnApi; }>
  previewW: number | null
  queueRemove: (t: TabView, i?: number) => void
  queueSave: (t: TabView, queue: string[], was: string[], from?: Places) => Promise<boolean>
  queueJoin: (t: TabView, at: number | 'all') => void // C49
  readerLive: ReaderApi
  reviewApi: (w: WorkspaceView) => ReviewApi
  reviewTight: boolean
  setCheckHid: Dispatch<SetStateAction<string[]>>
  setHookHid: Dispatch<SetStateAction<string[]>>
  setOpenFiles: Dispatch<SetStateAction<Opened[]>>
  setPreviewW: Dispatch<SetStateAction<number | null>>
  setReviewTight: Dispatch<SetStateAction<boolean>>
  setShownFile: Dispatch<SetStateAction<Record<string, string>>>
  sizeOf: (id: string) => number
  theme: string
  turnLive: (ws: string) => TurnApi
  welcomeRun: (cmd: string) => Promise<void>
  workerAsks: (tab: string) => { ws: string; name: string; tabs: TabView[]; failed?: string }[] // the workers a tab's agent started (WorkersDock)
  wsFiles: Opened[]
  drag: Drag | null
  alwaysAllow: (t: TabView) => Promise<void>
  glow: { tab?: string; n: number; } | null
  hung: "no" | "waited" | "yes"
  keyOffer: boolean
  locked: { pin: boolean; } | null
  news: News
  newsSeen: () => undefined
  oldSkills: SkillInfo[]
  restartDaemon: () => Promise<unknown>
  setGlow: Dispatch<SetStateAction<{ tab?: string; n: number; } | null>>
  setHung: Dispatch<SetStateAction<"no" | "waited" | "yes">>
  setKeyOffer: Dispatch<SetStateAction<boolean>>
  setLink: Dispatch<SetStateAction<string | undefined>>
  setOldSkills: Dispatch<SetStateAction<SkillInfo[]>>
  setTroubleSeen: Dispatch<SetStateAction<number>>
  skillsLater: RefObject<boolean>
  troubleSeen: number
  updateSkills: () => Promise<void>
}

// and what the parts App builds first give the ones after: the menus (menusOf), the Layout menu (layoutOf)
export type AppCtx = AppBase & ReturnType<typeof menusOf> & ReturnType<typeof layoutOf> & ReturnType<typeof sideOf>

export const STEP_ICON: Record<StepId, IconName> = { again: 'bell', continue: 'run', signin: 'lock', setup: 'terminal', answer: 'bell', plan: 'clipboardCheck', check: 'alertCircle', restack: 'gitBranch', opResolve: 'conflict', opContinue: 'gitBranch', conflict: 'conflict', ci: 'ciFail', review: 'pr', merge: 'gitMerge', archive: 'archive', look: 'changes', ship: 'ship', working: 'pr', wait: 'pr' } // One next step's button
