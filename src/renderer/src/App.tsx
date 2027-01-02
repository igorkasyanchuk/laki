import type { PortBusy } from '../../shared/portBusy'
import { lockIn } from '../../shared/gitLocked'
import type { Call, Method, ParamsOf } from '../../shared/api'
import { unloadStep } from '../../shared/browserBudget'
import { type CSSProperties, type Dispatch, lazy, type SetStateAction, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { liveOn, profileOn, PUSH_TO, stripHidden, voiceRecords, type AchievementsKept, type Agent, type ArtPick, AGENT_NAMES, aiOn, botsOn, flowsOn as flowsOnIn, HOME_ACCOUNT, isAccountAgent, type Project, recorded, rowsOf, type Sep, specsOn as specsOnIn, type Stat, type StudioChat, type TabView, type TurnKept, veiled, type View, type WidgetView, type WorkspaceView, type WsSort } from '../../shared/types'
import { ruleFrom } from '../../shared/ask'
import { stamp } from '../../shared/stamp'
import { newsSince, type UpdateState } from '../../shared/update'
import { version as appVersion } from '../../../package.json'
import { Outbox } from './OutboxStrip'
import { allowTap, api, bridge, daemonBase, type Msg, notify, openExternal, reportView, setHaptics, setQuiet } from './api'
import { usePanelHost } from './panelWin'
import { setBroadcast } from './broadcast'
import { setSecretHint } from './secretHint'
import { maskSecrets } from '../../shared/secrets'
import { DOCK_ICONS, dockPng } from './dock'
import { ago, showAvatars } from './Info'
import { Loading, type NewWsParams, type Shot, SnapSkeleton, videoCommand, wsTasks } from './panels'
import type { AppInfo, SkillInfo } from './Settings'
import { type PeekText, peekText } from './peek'
import { designTraits, FONT_SIZE, PAGE_ZOOMS } from './settingsBase' // E8: not the Settings page, which loads as it opens
import { lentTo, PICKER_KEY } from './text'
import { ANSWER_KEYS, isKeyId, type KeyId, keyMap, keyShow, setSendKey, unshift } from '../../shared/keys'
import { aiCompleteOf, chatDraftAdd, completeOf, keepFile, VoiceBar } from './PromptInput'
import { ACHIEVEMENTS, earnedBy, pageEarns, upsOf, wentUp } from '../../shared/achievements'
import { hasCap } from '../../shared/caps'
import { opinionAgent } from '../../shared/opinion'
import { imagesVia, picsAlways } from './webPics'
import { ComposerMarks, layoutEditor, setLayoutEdit, TurnChips, type WidgetApi } from './Widgets'
import type { SayModal } from '../../shared/widget'
import type { WorkflowItem } from '../../shared/workflow'
import { Glyph, wsState } from './Glyph'
import { continueLink, shortcutOf } from '../../shared/pwa'
import { takeShare } from './pwa'
import { badgeOf, botWaits, counted, flowWaits, heard, hiddenNow, needsTab, popupWaits, waitsElsewhere } from '../../shared/nextStep'
import { POPUP } from '../../shared/island'
import { bounceOf, dockProgress, inboxOf, NEEDS, plainCards, quietSummary, stateOf } from '../../shared/tray'
import { RunCode, type RunIn } from './MarkdownView'
import { carryDraft, flushDraft, type ReaderApi, readable } from './Reader'
import { draftAppend } from './drafts'
import { menuGo, menuTell } from './menuBar'
import { readersUp } from './StepDots'
import type { Heavy, SpendView } from './Spend'
import { turnNext } from './Diff'
import type { TurnApi } from './TurnStrip'
import type { Collision } from '../../shared/overlap'
import { workspacePulse } from '../../shared/botLive'
import { termScrollback, xterms } from './Term'
import { came, inSight } from './places'
import { changesFileGo } from './reviewFile'
import type { SelectionUse } from './SelPill'
import { PhoneBar, sentToPhone, useDrawerSwipe } from './Phone'
import { groupsOf, type Layout, move, tabsOf, fillRoles, type Role, rolesIn, type RoleLayout, type RoleTab, type SavedLayout } from '../../shared/layout'
import { SideHandle, useTabDrag } from './Panes'
import { edited, type FileList, type PanelTab, PANEL_WIDTH } from './SidePanel'
import { foldedAway, rowStep } from './fold'
import { clock, hdrOn, limitsCrossed, limitText, mentionsOf, needsSorted, settingsBack, nextIn, PAL_RECENT, said, pendingWords, shortPath, spinsUntil, USAGE_AT, waitLine, withPaths, youtubeEmbed } from './text'
import { applyTheme, blurred, glassLevelOf, glassWin, paintTheme, type Paint, paintKey, paintOf, setBgImage, THEMES, transparent, userCss } from './themes'
import type { Cloudflared, TunnelApi } from './Tunnel'
import { useNotices } from './Shown'
import { NO_SHOWS, showAside, showHas, type ShowItem, showNow, showPick, type Shows } from '../../shared/showQueue'
import { type AgentUsage, USAGE_AGENTS } from './Usage'
import { menuModel } from './menuModel'
import { SNAP_KEY, snapOf, snapshotOf } from './snapshot'
import { ask, AskHost, askPick, askText, choose, copyImage, useKept, HOTKEY, Icon, keep as store, setBadges, keyTip, load, type MenuItem, morph, pageMorph, springClose, moveId, moveIds, ON, INBOX_KEY, QUICK_KEY, SHOT_KEY, StaleDaemon, TALK_KEY, TELL_KEY, tipKeys, Tips, Toasts, unchoose, useMenu, useRowDrag } from './ui'
import { away as awayNow } from './motion'
import { emojiOf } from '../../shared/icons'
import { type Places, queueMerge, sentWords } from '../../shared/queueText'
import { type Action, type AppBase, type AppCtx, appIcon, botsAt, botsOf, clip, type Dialog, EDITOR_IDS, type Find, flowsOf, MINUTES, type News, notesOf, type Opened, PAGE_WORDS, type Place, type RailKind, settingsOf, span, specsOf, type Timer, TIMER_THEN, type Watch, type Where, wsName } from './appCtx'
import { menusOf } from './menus'
import { onKey } from './keydown'
import { layoutOf } from './TabBar'
import { sideOf, Sidebar } from './Sidebar'
import { Dialogs } from './Dialogs'
import { AiFloat, AWAY, FabCorner, fileKey, isPlace, LESS, MID, MORE, NARROW, notifyBlocked, overTabs, PageAsks, PinForm, SayRegion, schedulesOf, SMALL, staleDaemon, SYS_DARK, toolOn, toolShow, TOUCH, UnlockForm, useToasts } from './AppParts'
import { useDaemon } from './useDaemon'
import { statusBarOf } from './StatusBar'
import { bleedOf, mainOf } from './MainArea'
import { chromeOf, WinButtons } from './Chrome'
import { wsActionsOf } from './WsActions'
import { wsRemoveOf } from './WsRemove'
import { panelApisOf } from './PanelApis'
import { runMenuOf } from './RunMenu'
import { widgetsOf } from './AppWidgets'
import { extCfgOf } from './ExtCfg'
import { docOf, hiddenNames, useWinTitle, veiledWs } from './winTitle'
import { releaseNotes } from './releaseNotes'
import { clockPrefs } from './clock'
import { pageOf, railPick } from './termLinks'
import { type ClosedPage, closedPop, closedPush, KEPT_KEY, keptLoad } from './closedPages'
import { addProject } from './addProject'
import { linkedWs, routeLink, useBgUrl, useFolderDrop } from './appRoutes'
import { type RunTo, runWhere } from './links'
import { talkBots, useFloats } from './appFloats'
import { usePageZoom } from './pageZoom'

// E8: loaded as it first shows (the floating AI chat): not in the window's first load
const AiPage = lazy(() => import('./Ai').then(m => ({ default: m.AiPage })))
const DOCK_MS = 320 // the AI button's way down into the status bar: styles.css' ai-dock


// Run ▾'s project scripts besides run (RUN_SCRIPTS)
// Q11: the talk key's selection in Laki's window (main's grabSelection runs it): the page's, else the shown terminal's
const selFrom: { tab?: string } = {}
Object.assign(window, { lakiSelection: () => (d => (d.trim() ? d : (selFrom.tab && xterms.get(selFrom.tab)?.getSelection()) || ''))(String(getSelection() ?? '')) })

// back and forward (settings.history, on unless false): a place is a page (or none: the workspace view) and the workspace
// selected; a dialog over them (⌘K, a rename, a timer) isn't one. HISTORY_MAX back, as a browser's
const HISTORY_MAX = 25
const NO_NEWS: News = { lines: [], more: 0, versions: [] }
const ACH_QUIET = 10 * 60_000 // U2: an Unlocked toast at most this often


// a row's +/-: 1234 as 1.2k, 12345 as 12k


const SIDE = 240 // the sidebar's default width
let requests = 0

// the last theme (and glass, font), until the daemon's settings arrive
applyTheme(load<string | Paint>('laki.theme', ''))


let loginOffered = false // this window's: the Start at login notice is up or was answered

export function App() {
  const [view, setView] = useState<View | null>(null)
  const [connected, setConnected] = useState(false)
  const [glow, setGlow] = useState<{ tab?: string; n: number } | null>(null) // Laki AI just looked (Settings › Experimental › Laki AI's glow)
  const [problem, setProblem] = useState<string | undefined>() // the remote page: why it can't connect
  const [pinAsk, setPinAsk] = useState<{ left?: number } | null>(null) // the remote page: Laki's PIN, asked for on the splash
  const [locked, setLocked] = useState<{ pin: boolean; code?: string } | null>(null) // D6: a passkey device's page, until it unlocks; code: a quick tunnel's, till the Mac allows it
  const [keyOffer, setKeyOffer] = useState(false) // D6: just paired: set a passkey up?
  const [going, setGoing] = useState<Record<string, string>>({}) // workspaces being archived or deleted: a spinner on their rows
  const [picked, setPicked] = useState<string[]>([]) // the sidebar's ⌘-click and ⇧-click: workspaces to archive, mute, move or delete at once
  const anchor = useRef<string | null>(null) // ⇧-click's other end
  const [making, setMaking] = useState<{ key: number; project: string; place?: string; name: string }[]>([]) // new ones on their way: a row each
  const made = useRef({ key: 0, page: 0 }) // making's keys; page: the new-workspace page's closes (one closed mid-create isn't the one open now)
  const [wsId, setWsId] = useState<string | null>(() => load('laki.ws', null))
  const [tabByWs, setTabByWs] = useState<Record<string, string>>(() => load('laki.tabs', {})) // the focused pane's session
  const [aiFloat, setAiFloat] = useState(false) // the floating Laki AI chat, open
  // its button minimized into the status bar (laki.aiDock; unset: minimized, false: floated at the bottom right) until
  // put back; fly: on its way down or back up (DOCK_MS)
  const [aiDock, setAiDock] = useState(() => load('laki.aiDock', true))
  const [fly, setFly] = useState<'' | 'down' | 'up' | 'landed'>('')
  const docked = (on: boolean) => {
    const to = on ? 'landed' : 'up' // the status bar's item pops in, or the button rises back
    setAiDock(on)
    store('laki.aiDock', on ? undefined : false)
    setFly(to)
    setTimeout(() => setFly(f => (f === to ? '' : f)), DOCK_MS)
  }
  // no status bar (settings.statusBar false): minimized to a small AI pill in the button's corner instead, no flight
  const dock = (on: boolean) => (on && viewRef.current?.settings.statusBar !== false && !matchMedia('(prefers-reduced-motion: reduce)').matches ? (setFly('down'), setTimeout(() => docked(true), DOCK_MS - 20)) : docked(on))
  const [front, setFront] = useState(true) // the window in use (the edge glow's)
  // another app in front: the window's animations (spinners, lines, a look's effects) stop where they are, so a window
  // in sight but not in use draws only what changes (styles.css' html.away); the bubbles say who's at work meanwhile
  useEffect(() => {
    // main says when another app is in front (a click into a Browsers page or the preview blurs the window, but Laki is
    // still in front); a browser: the page's focus, read once it has moved (into one of its frames: still focused)
    const away = (on: boolean) => (awayNow(on), setFront(!on))
    away(!document.hasFocus())
    // the page's focus is Laki in front, either way: main says so only on a change, so a reload that came up away (no
    // focus yet) stayed away while in use
    const back = () => away(false)
    window.addEventListener('focus', back)
    if (bridge?.onFront) return void bridge.onFront(on => away(!on))
    const f = () => void setTimeout(() => away(!document.hasFocus()))
    window.addEventListener('blur', f)
    return () => (window.removeEventListener('focus', back), window.removeEventListener('blur', f))
  }, [])
  const [dialog, setDialogNow] = useState<Dialog>(null)
  // V13: pages and dialogs change in a view transition (ui.tsx morph): Ship, New workspace and a rename grow from the
  // button that opened them and shrink back as they close
  const grows = (d: Dialog) => d === 'ship' || d === 'new' || (!!d && typeof d === 'object' && ('renameWs' in d || 'rename' in d))
  const dialogNow = useRef<Dialog>(null)
  dialogNow.current = dialog
  const setDialog = useCallback<Dispatch<SetStateAction<Dialog>>>(d => morph(() => setDialogNow(d), typeof d === 'function' ? undefined : grows(d) ? 'open' : grows(dialogNow.current) && !d ? 'close' : undefined), [])
  // the new-workspace page gone any way (Esc, a row's or the rail's click, another page over it): what it was making
  // comes as a toast, never a jump back to it from where you went
  useEffect(() => void (dialog !== 'new' && made.current.page++), [dialog])
  const [picking, setPicking] = useState(false) // development mode's element picker (Picker.tsx)
  const settingsKey = useMemo(() => ++requests, [dialog]) // each request remounts the settings page where it asks
  // #18: a page or dialog opened over an extension's or agent's ask puts it back in line (not a deny: its Esc would have
  // been the page's); it shows again as that closes. One that comes while a page is open shows over it
  useEffect(() => {
    if (dialog && toolOn) unchoose(toolOn, AWAY)
    else if (!dialog) toolShow()
  }, [dialog])
  const [newFor, setNewFor] = useState<string>() // a project just opened: its new-workspace dialog
  const [newInit, setNewInit] = useState<Partial<NewWsParams> & { linked?: boolean; suggested?: { ws: string; id: string } }>() // a laki://new link's prompt and name (linked: the page says so); suggested: a suggested task's Edit first (#5), answered once it's made
  const [newImages, setNewImages] = useState<Shot[]>([]) // the menu bar's screenshots, in the new workspace's prompt
  const [link, setLink] = useState<string>() // a laki:// link, routed once the view is in
  const [panelOpen, setPanelOpenNow] = useState<boolean>(() => load('laki.panel', false)) // the right panel: files, changes, review
  const panelWant = useRef({ on: panelOpen, n: 0 }) // what was asked last (a toggle mid-close builds on it); n: an open cancels a close under way
  // closing, it springs out first (ui.tsx springClose); opening, at once
  const setPanelOpen = useCallback<Dispatch<SetStateAction<boolean>>>(v => {
    const w = panelWant.current
    const next = typeof v === 'function' ? v(w.on) : v
    const n = ++w.n
    w.on = next
    if (next) return document.querySelector('.side-panel[data-closing]')?.removeAttribute('data-closing'), setPanelOpenNow(true)
    springClose(document.querySelector('.app .side-panel:not(.panel-window > .side-panel)'), () => w.n === n && setPanelOpenNow(false))
  }, [])
  const [panelTab, setPanelTab] = useState<PanelTab>(() => load('laki.panelTab', 'files'))
  const [panelW, setPanelW] = useState<number>(() => load('laki.panelW', PANEL_WIDTH))
  // files open in the app, as tabs over the preview (each workspace its own); n: each request reloads it; edit: its
  // unsaved edit; storage: an artifact's (read-only). shownFile: each workspace's tab in front (fileKey)
  const [openFiles, setOpenFiles] = useState<Opened[]>([])
  const [shownFile, setShownFile] = useState<Record<string, string>>({})
  const [previewW, setPreviewW] = useState<number | null>(() => load<number | null>('laki.previewW', null)) // dragged: its width; null: it shares the room
  const [artView, setArtView] = useState<{ ws: string; path: string; wt?: boolean } | null>(null) // an HTML or Markdown artifact in the app's viewer; wt: a worktree's HTML file as a page (View as page)
  const [base, setBase] = useState<string | null>(null) // the daemon's address, for the viewer's frame ('': the page's own, remote access)
  useEffect(() => void daemonBase().then(setBase, () => {}), [connected]) // read again on each connect: a daemon started again since has a port of its own (the viewer's and the strip's frames went blank on the old one)
  const [artsIn, setArtsIn] = useState<string | null>(null) // the workspace whose side panel Files shows its Artifacts (the others: their worktree)
  const [finds, setFinds] = useState<Record<string, number>>({}) // ⌘F presses per session, for its find bar
  const [floated, setFloated] = useState<string[]>([]) // tabs in windows of their own (main's tabWin): their panes say so
  const floatTab = (id: string, on = true) => bridge?.floatTab?.(id, on) // a tab in a window of its own over every app (on false: back)
  useEffect(() => void (bridge?.onFloating?.(setFloated), bridge?.floating?.().then(setFloated)), [])
  const [simFloated, setSimFloated] = useState<string[]>([]) // simulators in windows of their own: the panel shows them no more
  useEffect(() => void (bridge?.onSimFloating?.(setSimFloated), bridge?.simFloating?.().then(setSimFloated)), [])
  useEffect(() => void bridge?.botsOut?.(), []) // B40: main opens the bots' windows that were out at quit, whatever page this is
  // tabs (of panes) per workspace: the daemon's (view.layouts, API 60: every window, the phone, Laki AI see one), kept
  // here too for the first paint and an older daemon
  const [stored, setStored] = useState<Record<string, Layout[]>>(() => load('laki.groups', {}))
  const pushes = useRef<Record<string, ReturnType<typeof setTimeout> | true>>({}) // a change of ours on its way: it wins
  // the sidebar's width per rail kind (projects, terminals, browsers: each its own); one from before, every kind's
  const [sideWs, setSideWs] = useState<Partial<Record<RailKind, number>>>(() => {
    const old = load<unknown>('laki.side', SIDE)
    const one = typeof old === 'number' && old > 0 ? old : SIDE
    const m = load<unknown>('laki.sideW', null)
    const ok = Object.entries(m && typeof m === 'object' ? m : {}).filter(([, w]) => typeof w === 'number' && w >= 160 && w <= 480) // SideHandle's range
    return { projects: one, shells: one, browsers: one, ...Object.fromEntries(ok) }
  })
  const [railKind, setRailKind] = useState<RailKind>(() => load('laki.rail', 'projects')) // the rail layout's list: which kind
  // the sidebar shown or hidden, each kind its own (Projects, Terminals, Browsers); laki.sideOpen was one for all
  const [sideOpens, setSideOpens] = useState<Partial<Record<RailKind, boolean>>>(() => (o => (o && typeof o === 'object' ? o : { projects: o !== false }))(load<unknown>('laki.sideOpen', true)))
  // Terminals' and Browsers' list folded to a strip, left or right of the main area (as Changes' comments): a kind's
  const [strips, setStrips] = useState<Partial<Record<RailKind, 'left' | 'right'>>>(() => load('laki.strips', {}))
  const setStrip = (k: RailKind, at?: 'left' | 'right') => setStrips(m => (({ [k]: _, ...rest }) => (at ? { ...rest, [k]: at } : rest))(m))
  const [folded, setFolded] = useState<string[]>(() => load('laki.folded', [])) // projects and seps whose workspaces are hidden
  const [find, setFind] = useState<Find | null>(null) // the sidebar's filter: null, all of them
  const [runsSeen, setRunsSeen] = useState<string>(() => load('laki.runsSeen', '')) // the newest scheduled run read
  // the sidebar's video (its embed URL); play: just asked for, so it starts (one kept from before waits for a click), at:
  // when, so the same link asked for again starts over; min: only its bar shows (it plays on)
  const [video, setVideo] = useState<{ src: string; play?: boolean; at?: number; min?: boolean } | null>(() => {
    const kept = load<unknown>('laki.video', null)
    const src = typeof kept === 'string' && youtubeEmbed(kept) // checked again: it becomes an iframe's src
    return src ? { src } : null
  })
  const [dropping, setDropping] = useState(false) // a folder dragged over the window
  const [showQ, setShows] = useState<Shows>(NO_SHOWS) // what workflows' Show you blocks and agents' popups show: a window at a time, cards
  const { notices, answer: answerNotice } = useNotices() // laki notice's cards, in the same corner
  const [sharing, setSharing] = useState<string | null>(null) // the tab whose Share popover is open
  const [reply, setReply] = useState<{ tab: string; text: string; x: number; y: number; quote?: true /* the Reader's: words, not output (U39) */ } | null>(null) // Reply on a terminal's selected text
  const { notes, setNotes, note, setNote, toast, done, fail, onHold } = useToasts(setDialog)
  const [menu, showMenu] = useMenu()
  const [gallery, setGalleryOf] = useState<string | null>(null) // the workspace whose Artifacts show over the status bar
  const [artAt, setArtAt] = useState<{ ws: string; path: string } | null>(null) // M17: and the one opened big there (a file sent to this phone)
  const setGallery: typeof setGalleryOf = g => (setArtAt(null), setGalleryOf(g))
  const [branchFull, setBranchFull] = useState(() => load('laki.branchFull', false)) // the status bar's branch: all of it, base too
  // Collision radar's overlaps you hid, until they change (each one's radarKey)
  const [radarHid, setRadarHid] = useState<string[]>(() => load('laki.radarHide', []))
  const [overlapsAt, setOverlapsAt] = useState<{ w: string; list?: Collision[]; err?: string } | null>(null) // Check overlaps' dialog: one workspace's, as asked (list: none yet)
  const [readMode, setReadMode] = useState<Record<string, 'reader' | 'term'>>(() => load('laki.reader', {})) // Reader view: each agent tab's, as you left it
  const [checkHid, setCheckHid] = useState<string[]>([]) // Done means checked: strips hidden (workspace:at)
  const [hookHid, setHookHid] = useState<string[]>([]) // hooks not heard: strips dismissed (tab ids)
  // full screen (⌘⇧⏎, the tab bar's ⤢): the tab's content alone, no rail, sidebar, tab bar, panels or status bar; the
  // window full screen too (main's, so Esc stays the terminal's)
  const [full, setFull] = useState(false)
  const toggleFull = (on = !full) => (setFull(on), bridge?.fullScreen?.(on))
  const uiRef = useRef<(m: { do?: string; tab?: string; link?: string; on?: boolean; panel?: string; ws?: string; path?: string; line?: number }) => void>(undefined) // Q13: laki_ui's moves, with this render's state
  const [apps, setApps] = useState<AppInfo[]>([])
  const viewRef = useRef<View | null>(null)
  viewRef.current = view
  const narrow = useSyncExternalStore(NARROW.on, NARROW.now) // a phone: one pane at a time, the sidebar and panels over it
  const sideKey: RailKind = narrow ? 'projects' : railKind // a phone's drawer: one, whatever a row's kind
  // a phone's drawer: its own state, closed as it starts; between 481 and 640px wide (a phone on its side, a narrow
  // window) as it was left on this device (laki.drawer)
  const small = useSyncExternalStore(SMALL.on, SMALL.now)
  const [drawer, setDrawer] = useState(() => !SMALL.now() && load<boolean>('laki.drawer', false) === true)
  useEffect(() => void (narrow && !small && localStorage.setItem('laki.drawer', JSON.stringify(drawer))), [drawer])
  // no project yet (a new install): no rail and no list, the Welcome page alone, with a strip at the top to move the
  // window by (the rail was its handle); a project, and both are back. Pages still open by their keys (⌘, ⌘K)
  const bare = !narrow && !!view && !view.projects.length && !view.settings?.recording // Recording mode's veiled view drops private projects: not a new install
  const bareNow = useRef(bare)
  bareNow.current = bare // the sidebar key while bare: nothing to show, nothing kept
  // 641 to 960px wide (a desktop window in Split View): the list floats over the main area, closed until you open it,
  // never kept open (the terminals keep their width: no refit); Esc or a click beside it closes it
  const mid = useSyncExternalStore(MID.on, MID.now) && !narrow
  const [floatSide, setFloatSide] = useState(false)
  const sideOpen = !bare && (narrow ? drawer : mid ? floatSide : (sideOpens[sideKey] ?? sideOpens.projects ?? true))
  const [sideMoved, setSideMoved] = useState(false) // opened or closed by you since the start: its slide in (not at launch)
  const keyNow = useRef(sideKey)
  keyNow.current = sideKey // the kind in sight when it's called: a timer's ring is an older render's
  const narrowNow = useRef(narrow)
  narrowNow.current = narrow
  const midNow = useRef(mid)
  midNow.current = mid
  useEffect(() => bridge?.sidebarState?.(sideOpen || bare), [sideOpen, bare]) // View's Hide Sidebar or Show Sidebar (bare: nothing to toggle)
  clockPrefs({ pref: view?.settings.clock }) // Settings › Appearance › Time, before this render's times (clock.ts: the same value is a no-op)
  useEffect(() => bridge?.newWindowOn?.(view?.settings.newWindow === true), [view?.settings.newWindow]) // Labs' File › New Window (main's moreWin)
  const setSideOpen = (v: boolean | ((o: boolean) => boolean)) => bareNow.current || (setSideMoved(true), narrowNow.current ? setDrawer(v) : midNow.current ? setFloatSide(v) : setSideOpens(m => (k => ({ ...m, [k]: typeof v === 'function' ? v(m[k] ?? m.projects ?? true) : v }))(keyNow.current)))
  useDrawerSwipe(narrow, sideOpen, setSideOpen)
  useEffect(() => {
    if (!(narrow || mid) || !sideOpen) return
    const f = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('.menu, .overlay, .phone-sheet') && (e.preventDefault(), e.stopPropagation(), setSideOpen(false)) // a menu's or a sheet's Esc is theirs
    window.addEventListener('keydown', f, true)
    return () => window.removeEventListener('keydown', f, true)
  }, [narrow, mid, sideOpen])

  const touch = useSyncExternalStore(TOUCH.on, TOUCH.now)
  // a workspace's card as the mouse rests on its row (peekCard): its id, where (the row's top, the sidebar's right
  // edge); a moment to move onto it, where its links and buttons take clicks; a wheel, a key or leaving the window hides it
  const [peek, setPeekNow] = useState<{ id: string; top: number; left: number; oy?: number } | null>(null)
  // none to hide: no update at all. setPeekNow(null) on none still runs App (React bails out after the render), and a
  // menu's open, a row's press and leaving a row ask for it: 10 ms each with 40 workspaces
  const peekOn = useRef(false)
  const setPeek = (p: typeof peek) => void ((p || peekOn.current) && ((peekOn.current = !!p), setPeekNow(p)))
  // its diff's size, asked for as the card opens (the scan keeps only the shown workspaces')
  const [peekStat, setPeekStat] = useState<{ id: string; stat: Stat } | null>(null)
  useEffect(() => {
    if (!peek || viewRef.current?.workspaces.find(w => w.id === peek.id)?.stat) return // the scan's already
    let on = true
    api.call<Stat | null>('wsStat', { ws: peek.id }).then(stat => on && stat && setPeekStat({ id: peek.id, stat }), () => {})
    return () => void (on = false)
  }, [peek?.id])
  const peekTimer = useRef(0)
  const peekBox = useRef<HTMLDivElement>(null)
  // a menu (a row's ⋯, a right click, any other) closes the card first
  const openMenu: typeof showMenu = (e, items, align) => (clearTimeout(peekTimer.current), setPeek(null), showMenu(e, items, align))
  // Settings › Layout's Menus: macOS: a workspace's and a tab's menu drawn by macOS (main's menu-popup), else Laki's (a
  // browser, remote access, or a menu with an emoji grid or a filter)
  const wsTabMenu: typeof showMenu = (e, items, align) => {
    const m = viewRef.current?.settings.menus === 'macos' && bridge?.menuPopup ? menuModel(items) : undefined
    if (!m) return openMenu(e, items, align)
    if (!(e instanceof DOMRect)) (e.preventDefault(), e.stopPropagation())
    const at = e instanceof DOMRect ? e : e.type === 'contextmenu' ? new DOMRect(e.clientX, e.clientY, 0, 0) : (e.currentTarget as HTMLElement).getBoundingClientRect()
    clearTimeout(peekTimer.current)
    setPeek(null)
    void bridge!.menuPopup!(m.model, at.left, at.bottom).then(id => id && m.runs.get(id)?.())
  }
  useEffect(() => {
    if (!peek) return
    const hide = (e: Event) => !(e.type === 'wheel' && peekBox.current?.contains(e.target as Node)) && (clearTimeout(peekTimer.current), setPeek(null))
    const on = ['wheel', 'keydown'] as const
    for (const k of on) window.addEventListener(k, hide, true)
    window.addEventListener('blur', hide) // the window's own (not captured: a button on the card taking the focus would hide it before its click)
    return () => (on.forEach(k => window.removeEventListener(k, hide, true)), window.removeEventListener('blur', hide))
  }, [!!peek])
  useLayoutEffect(() => { // kept inside the window, as its text changes too
    const el = peekBox.current
    if (el && peek) el.style.top = `${Math.max(8, Math.min(peek.top - 6, window.innerHeight - el.offsetHeight - 8))}px`
  }, [peek, peekStat, view])
  const mru = useRef<string[]>([]) // sessions, most recently focused first: which pane a tab focuses

  const live = useMemo(() => view?.workspaces.filter(w => !w.archived) ?? [], [view])
  const tabsByWs = useMemo(() => {
    const m = new Map<string, TabView[]>()
    for (const t of view?.tabs ?? []) {
      const a = m.get(t.workspace)
      if (a) a.push(t)
      else m.set(t.workspace, [t])
    }
    return m
  }, [view?.tabs])
  const wsById = useMemo(() => new Map((view?.workspaces ?? []).map(w => [w.id, w])), [view?.workspaces])
  const tabById = useMemo(() => new Map((view?.tabs ?? []).map(t => [t.id, t])), [view?.tabs])
  // files open in a workspace that's gone (archived, deleted) close with it
  useEffect(() => void (view && setOpenFiles(l => (l.every(f => live.some(w => w.id === f.ws)) ? l : l.filter(f => live.some(w => w.id === f.ws))))), [live])
  // a shell's spinner stops SHELL_SPIN after its command started (Glyph's spins): drawn again as one crosses it
  const [, spinTick] = useState(0)
  const spinLeft = view ? spinsUntil(view.tabs) : undefined
  const spinAt = spinLeft === undefined ? -1 : Math.ceil((Date.now() + spinLeft) / 50) // when, not how long: the next shell's is another
  useEffect(() => {
    if (spinLeft === undefined) return
    const t = setTimeout(() => spinTick(n => n + 1), spinLeft + 50)
    return () => clearTimeout(t)
  }, [spinAt])
  // when each agent tab last worked or waited (laki.active, by tab), for the recent ones
  const active = useRef<Record<string, number>>((a => (a && typeof a === 'object' && !Array.isArray(a) ? a : {}))(load<unknown>('laki.active', {})) as Record<string, number>)
  const turnAt = useRef<Record<string, number>>({}) // each tab's last turn start (the island's done in 4m 12s)
  for (const t of view?.tabs ?? []) if (t.kind === 'agent' && (t.status === 'running' || t.status === 'waiting' || (t.done && !active.current[t.id]))) active.current[t.id] = Date.now() // done unseen with no stamp: it ran while the app was closed
  // a project's sidebar rows: rowsOf, each group's workspaces (and the ones above its first group) in its sort, a
  // group's own or the project's (manual: as dragged); last active: its agents' latest turn here, else when it was made
  const lastAts = new Map<string, number>() // this render's, by workspace
  for (const t of view?.tabs ?? []) lastAts.set(t.workspace, Math.max(lastAts.get(t.workspace) ?? 0, active.current[t.id] ?? 0, t.runAt ?? 0, t.needAt ?? 0))
  const lastAt = (w: WorkspaceView) => Math.max(w.created, lastAts.get(w.id) ?? 0)
  const SORT_BY: Record<WsSort, ((a: WorkspaceView, b: WorkspaceView) => number) | null> = { manual: null, created: (a, b) => b.created - a.created, activity: (a, b) => lastAt(b) - lastAt(a), name: (a, b) => wsName(a).localeCompare(wsName(b), undefined, { numeric: true }) }
  // stacked (daemon/stack.ts): a workspace right under the one it's on top of, in the same group (drawn indented: .ws-child)
  const underParent = (rows: WorkspaceView[]) => {
    const ids = new Set(rows.map(w => w.id))
    const kids = (id: string, depth: number): WorkspaceView[] => (depth > 8 ? [] : rows.filter(w => w.parent === id).flatMap(w => [w, ...kids(w.id, depth + 1)]))
    return rows.filter(w => !w.parent || !ids.has(w.parent)).flatMap(w => [w, ...kids(w.id, 0)])
  }
  const sortedRows = (p: Project, ws: WorkspaceView[]) => {
    const out: (WorkspaceView | Sep)[] = []
    let run: WorkspaceView[] = []
    let by = SORT_BY[p.sort ?? 'manual']
    const flush = () => void (out.push(...underParent(by ? run.sort(by) : run)), (run = []))
    for (const x of rowsOf(p, ws))
      if ('path' in x) run.push(x)
      else flush(), out.push(x), (by = SORT_BY[x.sort ?? p.sort ?? 'manual'])
    flush()
    return out
  }
  const byProject = (view?.projects ?? []).flatMap(p => sortedRows(p, live).filter((x): x is WorkspaceView => 'path' in x)) // as the sidebar shows them
  const pinned = byProject.filter(w => w.pinned) // the sidebar's top
  // the sidebar's order: Pinned, then each project's (⌘↑/⌘↓, ⌘J, the palette)
  const order = [...pinned, ...byProject.filter(w => !w.pinned)]
  // what's on screen stays there: a pick that's gone (archived, removed) or not in the view yet falls back to the one
  // shown, not to the first row, which a new workspace (placed on top, or sorted by last active) would take
  const shownWs = useRef<string | null>(null)
  // a kind whose rail button is off (Settings › Appearance › Rail): its projects go in Projects' list
  const railOf = (kk?: string): RailKind => ((k: RailKind) => (k === 'shells' && view?.settings.railShells === false) || (k === 'browsers' && view?.settings.railBrowsers === false) ? 'projects' : k)(kk === 'shells' || kk === 'browsers' ? kk : 'projects') // No project's (scratch): Projects'
  const rawKind = (w: WorkspaceView): RailKind => (k => (k === 'shells' || k === 'browsers' ? k : 'projects'))(view?.projects.find(p => p.id === w.project)?.kind)
  const kindOf = (w: WorkspaceView): RailKind => railOf(rawKind(w))
  // one closed, archived or removed: the next row (else the one before), of its project first, then of its rail kind;
  // none of its kind: none (`gone`), so the rail stays where it was and shows the empty view, not another kind's list
  const lastRows = useRef<WorkspaceView[]>([])
  const nextWs = (id: string | null) =>
    (o => (i => (i < 0 ? undefined : (near => near.find(w => w.project === o[i].project) ?? near.find(w => kindOf(w) === kindOf(o[i])))([...o.slice(i + 1), ...o.slice(0, i).reverse()].map(w => live.find(x => x.id === w.id)).filter((w): w is WorkspaceView => !!w))))(o.findIndex(w => w.id === id)))(lastRows.current)
  const gone = !!shownWs.current && !live.some(w => w.id === shownWs.current) && lastRows.current.some(w => w.id === shownWs.current)
  // wsId '': none on purpose (the last of its kind went), until one is picked
  const ws = live.find(w => w.id === wsId) ?? live.find(w => w.id === shownWs.current) ?? nextWs(shownWs.current) ?? (gone || wsId === '' ? null : order[0]) ?? null
  useEffect(() => void (gone && !ws && setWsId('')), [gone, ws])
  shownWs.current = ws?.id ?? null
  lastRows.current = order
  const wsFiles = ws ? openFiles.filter(f => f.ws === ws.id) : [] // this workspace's open files, its tabs
  const previewed = wsFiles.find(f => fileKey(f) === shownFile[ws?.id ?? '']) ?? wsFiles.at(-1) ?? null // the one in front
  const project = view?.projects.find(p => p.id === ws?.project)
  useEffect(() => void (project && !project.host && bridge?.recent?.(project.path)), [project?.id]) // the Dock's recent items: this Mac's folders
  const git = project?.git !== false
  const tabs = useMemo(() => view?.tabs.filter(t => t.workspace === ws?.id) ?? [], [view, ws])
  const byId = (id: string) => tabs.find(t => t.id === id)
  const placed = groupsOf(stored[ws?.id ?? ''], tabs.map(t => t.id))
  const groups = narrow ? placed.flatMap(g => tabsOf(g).map(tab => ({ tab }))) : placed // too narrow for splits: a tab per pane
  const shownTab = useRef<string | null>(null) // likewise the tab: a new one doesn't take the pane's place
  const shownOrder = useRef<string[]>([]) // the tab bar as last drawn: a closed tab's next one (else the one before) takes its place
  const nextOf = (id: string | null) => (o => (i => (i < 0 ? undefined : [...o.slice(i + 1), ...o.slice(0, i).reverse()].map(byId).find(Boolean)))(o.indexOf(id ?? '')))(shownOrder.current)
  const tab = tabs.find(t => t.id === tabByWs[ws?.id ?? '']) ?? tabs.find(t => t.id === shownTab.current) ?? nextOf(shownTab.current) ?? tabs.find(t => t.kind === 'agent') ?? tabs[0] ?? null
  selFrom.tab = tab?.id
  useEffect(() => setFloatSide(false), [mid, ws?.id, tab?.id]) // the floating list (mid): a pick in it, or the width, closes it
  shownTab.current = tab?.id ?? null
  shownOrder.current = groups.flatMap(tabsOf)
  const group = groups.find(g => tabsOf(g).includes(tab?.id ?? '')) ?? null
  const visible = tabsOf(group)

  useEffect(() => (localStorage.setItem('laki.ws', JSON.stringify(ws?.id ?? null)), (t => () => clearTimeout(t))(ws?.pr ? setTimeout(() => void api.call('prRefresh', { ws: ws.id }).catch(() => {}), 400) : undefined)), [ws?.id]) // its PR asked once you stay on it (pr.ts prScanWs), not each one ⌘J passes
  // the selected workspace's row in sight, however it was picked (a bubble, a notification, ⌘J, a link): a list scrolled
  // away from it comes back to it, once (a folded one as it unfolds); one in sight doesn't move
  // scrollAsk: from outside the window (a bubble, a notification), the one selected already too
  const scrolledTo = useRef<string | null>(null)
  const [scrollAsk, setScrollAsk] = useState(0)
  useEffect(() => {
    const id = ws?.id
    if (!id || scrolledTo.current === id) return
    const f = requestAnimationFrame(() => (el => el && (el.scrollIntoView({ block: 'nearest' }), (scrolledTo.current = id)))(document.querySelector(`.sidebar [data-row="ws:${CSS.escape(id)}"]`)))
    return () => cancelAnimationFrame(f)
  }, [ws?.id, folded, scrollAsk])
  // back and forward: each new place after the one you're at (what was ahead of it goes, as in a
  // browser); a move of travel's own is that place again, not a new one
  const historyOn = !!view && view.settings?.history !== false
  const hist = useRef<{ at: Place[]; i: number; going?: string }>({ at: [], i: -1 })
  const [, histDrawn] = useState(0)
  const hereD = botsAt(dialog, view) ?? dialog // Bots: the bot or the Board on screen
  const unsaid = !!view && !!botsOf(dialog) && JSON.stringify(hereD) !== JSON.stringify(dialog)
  useEffect(() => void (unsaid && setDialogNow(hereD)), [unsaid]) // settled as it opens: what you had last changes under it (another window)
  const hereKey = JSON.stringify({ d: hereD, ws: ws?.id ?? null })
  useEffect(() => {
    const h = hist.current
    if (!historyOn || !isPlace(dialog)) return
    const going = h.going
    h.going = undefined
    came.back = false
    if (going === hereKey || (h.at[h.i] && JSON.stringify(h.at[h.i]) === hereKey)) return
    h.at = [...h.at.slice(0, h.i + 1), { d: hereD, ws: ws?.id ?? null }].slice(-(HISTORY_MAX + 1))
    h.i = h.at.length - 1
    histDrawn(n => n + 1)
  }, [hereKey, historyOn])
  const placeGone = (p: Place) => {
    const s = view?.settings ?? {}
    const off = (d: Dialog) => (d === 'desk' && s.desk === false) || (d === 'calendar' && s.calendar === false) || (d === 'bird' && s.birdView === false) || (d === 'ai' && !aiOn(s)) || (!!notesOf(d) && s.notes === false) || (d === 'todos' && s.todoList === false) || (d === 'glance' && s.glance !== true) || (!!specsOf(d) && !specsOnIn(s)) || (!!flowsOf(d) && !flowsOnIn(s)) || (!!botsOf(d) && !botsOn(s))
    const noBot = (id?: string) => !!id && id !== 'new' && !view?.bots?.some(b => b.id === id)
    return off(p.d) || noBot(botsOf(p.d)?.bots) || (p.d === null && !!p.ws && !live.some(w => w.id === p.ws))
  }
  // to the place at j: its workspace selected again (one gone since: the one you're in; the workspace view of one gone,
  // a deleted bot, or a page turned off since: skipped)
  const travel = (j: number) => {
    const h = hist.current
    const by = j < h.i ? -1 : 1
    while (h.at[j] && placeGone(h.at[j])) j += by
    const p = h.at[j]
    if (!p || j === h.i) return
    const to: Place = { d: p.d, ws: p.ws && live.some(w => w.id === p.ws) ? p.ws : (ws?.id ?? null) }
    h.at[j] = to
    h.i = j
    // V89: both in one transition, sliding that way (setDialog would start a second). going is set as it lands: two quick
    // ones land one after the other
    pageMorph(() => {
      h.going = JSON.stringify(to)
      came.back = true // U159: its page's place too
      if (to.ws) setWsId(to.ws)
      setDialogNow(to.d)
      histDrawn(n => n + 1)
    }, by < 0 ? 'back' : 'forward')
  }
  // U172: out of Settings to where it was opened from, as it was left: a step back in the history; with that off, the last
  // place kept for it
  const beforeSettings = useRef<Place>(undefined)
  useEffect(() => void (isPlace(dialog) && !settingsOf(dialog) && (beforeSettings.current = { d: hereD, ws: ws?.id ?? null })), [hereKey])
  const leaveSettings = () => {
    const j = historyOn ? settingsBack(hist.current.at, hist.current.i, placeGone) : -1
    if (j >= 0) return travel(j)
    const p = historyOn ? undefined : beforeSettings.current
    if (!p || placeGone(p)) return setDialog(null)
    if (p.ws && live.some(w => w.id === p.ws)) setWsId(p.ws)
    setDialog(p.d)
  }
  const projOf = (w?: { project: string } | null) => (w ? view?.projects.find(p => p.id === w.project) : undefined)
  const tint = (w: WorkspaceView) => (w.color && w.color !== 'none' ? w.color : projOf(w)?.color) // its own color, else its project's
  const placeName = (p: Place) => {
    const d = p.d
    const w = live.find(x => x.id === p.ws)
    if (d === null) return w ? wsName(w) : 'the workspace'
    if (typeof d === 'string') return d === 'settings' ? 'Settings' : PAGE_WORDS[d] ?? d
    if ('extension' in d) return d.extension ? (view?.widgets?.find(x => x.id === d.extension)?.name ?? 'an extension') : 'New extension'
    if ('uikit' in d) return 'the UI kit'
    if ('settings' in d || 'section' in d) return 'Settings'
    if ('project' in d) return view?.projects.find(x => x.id === d.project)?.name ?? 'a project'
    if ('schedules' in d) return 'Schedule'
    if ('compare' in d) return 'Compare'
    if ('specs' in d) return d.slug ? (d.kind === 'brainstorm' ? 'A brainstorm' : 'A spec') : d.templates ? 'Spec templates' : 'Specs'
    if ('workflows' in d) return (n => (n.startsWith('run:') ? 'A workflow run' : n ? 'A workflow' : 'Workflows'))(d.nav ?? (d.run ? 'run:' : d.wf ? 'wf:' : ''))
    if ('note' in d) return 'Notes'
    if ('bots' in d) return d.bots === 'new' ? 'New bot' : (view?.bots?.find(b => b.id === d.bots)?.name ?? 'Bots')
    return 'a page'
  }
  // the window's title (a screen share's picker, the Window menu, a browser's tab): the page you're on, else the
  // workspace and its tab; a dialog over a page (⌘K, a rename) keeps the page's
  const titleAt = useRef<Dialog>(null)
  if (isPlace(dialog)) titleAt.current = hereD
  // "<workspace> — <project>" (its emoji first: 🛒 fix-login — web), else the page's name (Board, Settings); none: Laki
  const hereP = projOf(ws)
  const pe = emojiOf(hereP?.icon)
  const here = titleAt.current === null ? (ws ? `${pe ? `${pe} ` : ''}${wsName(ws)}${hereP ? ` — ${hereP.name}` : ''}` : '') : view ? placeName({ d: titleAt.current, ws: ws?.id ?? null }) : ''
  useWinTitle(veiledWs(view, ws) ? 'Laki' : here || 'Laki', hiddenNames(view), titleAt.current === null && !veiledWs(view, ws) ? docOf(ws) : undefined) // Recording mode: a private one's, Laki alone
  useEffect(() => bridge?.selected?.(tab?.id ?? '', ws?.id ?? ''), [tab?.id, ws?.id]) // main routes a notification's tab or a laki:// link to the window showing it
  useEffect(() => void localStorage.setItem('laki.tabs', JSON.stringify(tabByWs)), [tabByWs])
  useEffect(() => void localStorage.setItem('laki.groups', JSON.stringify(stored)), [stored])
  const layoutsOn = hasCap(view, 'layouts')
  const migrated = useRef(false)
  useEffect(() => {
    if (!layoutsOn || !view) return
    const l = view.layouts ?? {}
    // the first time: what this window arranged before the daemon kept layouts
    if (!migrated.current) {
      migrated.current = true
      for (const [id, g] of Object.entries(stored)) if (!l[id] && view.workspaces.some(w => w.id === id) && g.some(x => !('tab' in x))) call('layoutSet', { ws: id, groups: g }).catch(() => {})
    }
    setStored(m => {
      let n = m
      for (const [id, g] of Object.entries(l)) if (!pushes.current[id] && JSON.stringify(g) !== JSON.stringify(m[id])) n = { ...n, [id]: g }
      return n
    })
  }, [view?.layouts, layoutsOn])
  useEffect(() => void localStorage.setItem('laki.sideW', JSON.stringify(sideWs)), [sideWs])
  useEffect(() => void localStorage.setItem('laki.sideOpen', JSON.stringify(sideOpens)), [sideOpens])
  useEffect(() => void localStorage.setItem('laki.rail', JSON.stringify(railKind)), [railKind])
  useEffect(() => void localStorage.setItem('laki.strips', JSON.stringify(strips)), [strips])
  useEffect(() => void localStorage.setItem('laki.folded', JSON.stringify(folded)), [folded])
  useEffect(() => void localStorage.setItem('laki.branchFull', JSON.stringify(branchFull)), [branchFull])
  useEffect(() => store('laki.reader', (o => (Object.keys(o).length ? o : undefined))(Object.fromEntries(Object.entries(readMode).filter(([id]) => !view || view.tabs.some(t => t.id === id))))), [readMode]) // closed tabs' go
  useEffect(() => store('laki.radarHide', radarHid.length ? radarHid.slice(-200) : undefined), [radarHid]) // ponytail: the newest 200, none pruned as they go
  // a new workspace, and the one selected before it, stay in sight: their projects and seps unfold once the view has them
  const [reveal, setReveal] = useState<string[]>([])
  useEffect(() => {
    if (!view || !reveal.length) return
    const here = reveal.filter(id => view.workspaces.some(w => w.id === id))
    if (!here.length) return
    const open = new Set<string>()
    for (const p of view.projects) {
      let sep = ''
      for (const x of rowsOf(p, view.workspaces)) {
        if (!('path' in x)) sep = x.id
        else if (here.includes(x.id)) open.add(p.id).add(sep)
      }
    }
    setFolded(f => (f.some(x => open.has(x)) ? f.filter(x => !open.has(x)) : f))
    setReveal(r => r.filter(id => !here.includes(id)))
  }, [view, reveal])
  useEffect(() => void localStorage.setItem('laki.video', JSON.stringify(video?.src ?? null)), [video?.src])
  // the sidebar's timers, each a bar over its foot: when it ends, how long it was set for, and what happens then (ones
  // that ended while Laki was closed are dropped; a reminder's comes at once)
  const missed = useRef<Timer[]>([]) // messages for later this window kept (from before the daemon kept them; Laki AI's) due while Laki was closed: not sent, said so once it's up
  const moving = useRef<Timer[]>([]) // ones it kept for an agent tab, still due: to the daemon once it's connected (later.ts), once
  const [ownTimers, setTimers] = useState<Timer[]>(() => {
    const kept = load<unknown>('laki.timers', [])
    return (Array.isArray(kept) ? kept : []).flatMap((t: Partial<Timer>): Timer[] => {
      if (t?.then === 'send') {
        const ok = typeof t.id === 'string' && typeof t.end === 'number' && typeof t.ms === 'number' && typeof t.tab === 'string' && typeof t.text === 'string' && typeof t.ws === 'string'
        if (ok && t.end! <= Date.now() && !missed.current.some(x => x.id === t.id)) missed.current.push(t as Timer)
        const due = ok && t.end! > Date.now() ? [{ id: t.id!, end: t.end!, ms: t.ms!, then: 'send' as const, ws: t.ws, tab: t.tab, text: t.text }] : []
        if (due.length && t.tab !== 'ai' && !moving.current.some(x => x.id === t.id)) moving.current.push(...due)
        return t.tab === 'ai' ? due : []
      }
      const remind = t?.then === 'remind' && typeof t.ws === 'string'
      const left = !remind && typeof t?.left === 'number' && t.left > 0 ? t.left : undefined // paused: kept however long it was closed
      return typeof t?.id === 'string' && typeof t.end === 'number' && (t.end > Date.now() || remind || left) && typeof t.ms === 'number' && t.ms > 0
        ? [{ id: t.id, end: t.end, ms: t.ms, then: remind || (TIMER_THEN.some(x => x[0] === t.then) && (t.then !== 'command' || (typeof t.cmd === 'string' && !!t.cmd.trim() && typeof t.ws === 'string'))) ? t.then! : 'notify', cmd: t.cmd, ws: t.ws, left, ...(typeof t.note === 'string' && t.note.trim() && { note: t.note.trim().slice(0, 120) }), ...(t.important === true && { important: true }) }]
        : []
    })
  })
  useEffect(() => void localStorage.setItem('laki.timers', JSON.stringify(ownTimers)), [ownTimers])
  // Send later's for agent tabs: the daemon's (view.laters, later.ts), drawn and listed as timers; kept: theirs.
  // ponytail: Laki AI's (tab 'ai') stay in this window (askLater's retries); move them once aiAsk can queue an ask
  const timers = useMemo(() => [...ownTimers, ...(view?.laters ?? []).map((l): Timer => ({ id: l.id, end: l.at, ms: l.ms ?? 0, then: 'send', ws: l.ws, tab: l.tab, text: l.text, kept: true, ...(l.failed && { failed: l.failed }), ...(l.when && { when: l.when, now: l.now, over: l.over }) }))], [ownTimers, view?.laters])
  const viewIn = !!view
  useEffect(() => {
    if (!viewIn || !moving.current.length) return
    const go = moving.current
    moving.current = []
    for (const t of go) void api.call('laterAdd', { tab: t.tab!, text: t.text!, at: t.end, ms: t.ms }).catch(e => toast(`A message for later wasn't kept: ${(e as Error).message} (${clip(t.text!, 40)})`))
  }, [viewIn])
  // stopwatches (the timer button's Stopwatch): ms counted before, from: running since; kept across a reload
  const [watches, setWatches] = useState<Watch[]>(() => (l => (Array.isArray(l) ? l.filter((w: Watch) => typeof w?.id === 'string' && typeof w.ms === 'number' && (w.from === undefined || typeof w.from === 'number')) : []))(load<unknown>('laki.watches', [])))
  useEffect(() => void localStorage.setItem('laki.watches', JSON.stringify(watches)), [watches])
  const setWatch = (id: string, f: (w: Watch) => Watch | null) => setWatches(l => l.map(w => (w.id === id ? f(w) : w)).filter((w): w is Watch => !!w))
  const watchesRef = useRef(watches)
  watchesRef.current = watches
  // Laki AI's timers (laki_timer, through the daemon): a timer, a reminder about a workspace, a message for later or a
  // stopwatch; what runs; one stopped
  const timerAct = useRef<(m: { act: string; ms: number; note?: string; ws?: string; tab?: string; text?: string; which?: string; important?: boolean }) => unknown>(() => {})
  timerAct.current = m => {
    const id = Math.random().toString(36).slice(2, 10)
    if (m.act === 'stopwatch') return (setWatches(l => [...l, { id, ms: 0, from: Date.now() }]), { id, stopwatch: 'running' })
    if (m.act === 'list')
      return {
        timers: timersRef.current.map(t => ({ id: t.id, kind: t.then === 'remind' ? 'reminder' : t.then === 'send' ? 'send later' : 'timer', secondsLeft: Math.round((t.left ?? t.end - Date.now()) / 1000), paused: t.left !== undefined, note: t.note, ws: t.ws, text: t.text, ...(t.important && { important: true }) })),
        stopwatches: watchesRef.current.map(w => ({ id: w.id, seconds: Math.round((w.ms + (w.from ? Date.now() - w.from : 0)) / 1000), running: !!w.from })),
      }
    if (m.act === 'stop') {
      if (timersRef.current.some(t => t.id === m.which)) return (setTimer(m.which!, () => null), { stopped: m.which })
      if (watchesRef.current.some(w => w.id === m.which)) return (setWatch(m.which!, () => null), { stopped: m.which })
      throw new Error(`no timer or stopwatch ${m.which}`)
    }
    if (m.act === 'send' && m.tab !== 'ai') return api.call('laterAdd', { tab: m.tab ?? '', text: m.text ?? '', at: Date.now() + m.ms, ms: m.ms }).then(l => ({ id: l.id, rings: clock(l.at) }))
    const then: Partial<Timer> = m.act === 'remind' ? { then: 'remind', ws: m.ws } : m.act === 'send' ? { then: 'send', ws: m.ws, tab: m.tab, text: m.text } : {}
    setTimers(l => [...l, { id, end: Date.now() + m.ms, ms: m.ms, then: 'notify', ...then, ...(m.note && { note: m.note }), ...(m.important === true && m.act === 'timer' && { important: true }) }])
    return { id, rings: clock(Date.now() + m.ms) }
  }
  const addTimer = (ms: number, more: Partial<Timer> & { on?: string } = {}) => {
    if (more.then !== 'remind') earn(more.then === 'send' ? 'later' : 'timer')
    if (more.then === 'send' && more.tab !== 'ai') return void call('laterAdd', { tab: more.tab ?? '', text: more.text ?? '', ...(more.on ? { when: more.on } : { at: Date.now() + ms, ms }) }).catch(() => {}) // the daemon's: sent with no window too
    setTimers(l => [...l, { id: Math.random().toString(36).slice(2, 10), end: Date.now() + ms, ms, then: 'notify', ...more }])
  }
  const setTimer = (id: string, f: (t: Timer) => (Timer & { on?: string }) | null) => {
    const kept = timersRef.current.find(t => t.id === id && t.kept) // the daemon's: changed or removed there
    if (!kept) return setTimers(l => l.map(t => (t.id === id ? f(t) : t)).filter((t): t is Timer => !!t)) // null: gone
    const n = f(kept)
    void (n ? call('laterSet', { id, tab: n.tab, text: n.text, ...(n.on ? { when: n.on } : n.when && n.end === kept.end ? {} : { at: n.end, ms: n.ms }) }) : call('laterRm', { id })).catch(() => {})
  }
  const restart = (id: string, ms: number) => setTimer(id, x => ({ ...x, end: Date.now() + ms, ms, left: undefined })) // a new length, running
  // one ends: what was picked, then a notification (it's what you asked for: muting doesn't apply) and a message
  const timersRef = useRef(timers)
  timersRef.current = timers
  const ring = (id: string) => {
    const t = timersRef.current.find(x => x.id === id)
    if (!t) return
    if (t.kept) return void call('laterSet', { id, at: Date.now() }).catch(() => {}) // Send now (a failed one: again), the daemon's later.ts
    if ((t.then === 'send' || t.then === 'remind') && !viewRef.current) return void setTimeout(() => ring(id), 1000) // due as Laki opens: once the tabs are in
    if (t.then === 'send' && t.tab === 'ai') return void (setTimer(id, () => null), askLater(stamp(t.text!, Date.now())))
    if (t.then === 'send') {
      setTimer(id, () => null)
      const tab = viewRef.current?.tabs.find(x => x.id === t.tab)
      const say = (text: string, ok?: boolean) => (notify('Message for later', text, ok ? t.tab! : '', () => tab && (setDialog(null), selectTab(tab.id)), viewRef.current?.settings.notifySound), toast(text, undefined, undefined, ok))
      if (!tab) return say(`Not sent: its agent tab is gone (${clip(t.text!)})`)
      return void api.call<{ queued?: number }>('send', { target: tab.id, text: stamp(t.text!, Date.now()), whenIdle: true, steer: true }).then(
        r => say(`${sentWords(r, tab.name)}: ${clip(t.text!)}`, true),
        e => say(`Not sent to ${tab.name}: ${e.message}`),
      )
    }
    setTimer(id, () => null)
    if (t.then === 'remind') {
      const w = viewRef.current?.workspaces.find(x => x.id === t.ws && !x.archived)
      const say = w ? wsName(w) : 'a workspace that is gone now'
      notify('Reminder', say, (w && viewRef.current?.tabs.find(x => x.workspace === w.id)?.id) ?? '', () => w && (setDialog(null), setWsId(w.id)), viewRef.current?.settings.notifySound) // its click: there
      return toast(`Reminder: ${say}`, w && (() => goWs(w.id)), 'Open')
    }
    // no video now, or the command's workspace gone: only the notice (which says so for the command)
    const gone = t.then === 'command' && !viewRef.current?.workspaces.some(w => w.id === t.ws && !w.archived)
    const then = gone || (t.then !== 'command' && t.then !== 'notify' && !document.querySelector('.video')) ? 'notify' : t.then
    if (then === 'pause') videoCommand('pauseVideo')
    else if (then === 'play') (setVideo(v => v && { ...v, min: false }), setSideOpen(true), videoCommand('playVideo'))
    else if (then === 'close') setVideo(null)
    else if (then === 'command') call('tabNew', { ws: t.ws ?? '', preset: 'custom', cmd: t.cmd }).catch(() => {}) // a tab of its own, not focused: it closes when the command succeeds
    const did = gone ? `: ${t.cmd} didn't run, its workspace is gone` : then === 'notify' ? '' : then === 'command' ? `: ran ${t.cmd}` : `: ${TIMER_THEN.find(x => x[0] === then)![1].toLowerCase()}`
    // Settings › Notifications › A timer ended: a sound and the app's dialog (Again starts the same one over), or a notification
    const s = viewRef.current?.settings
    const sound = s?.timerSound || 'Glass'
    const up = t.note ? `${t.note} (${span(t.ms)} is up${did})` : `${span(t.ms)} is up${did}` // its message first: what it was for
    if (t.important && bridge) return void (notify(t.note || 'Timer', up, '', () => {}, sound, undefined, { tone: 'info' }), toast(`Timer: ${up}`)) // a card on screen until closed
    if (s?.timerAlert === 'notification') return void (notify(t.note || 'Timer', up, '', () => {}, sound), toast(`Timer: ${up}`))
    if (sound !== 'none') bridge?.sound?.(sound)
    const again = () => addTimer(t.ms, { then: t.then, cmd: t.cmd, ws: t.ws, note: t.note, important: t.important })
    if (document.querySelector('.ask-overlay')) return toast(`Timer: ${up}`, again, 'Again') // a dialog would answer the open one with no
    choose(t.note || `${span(t.ms)} timer is up`, [t.note && `${span(t.ms)} timer is up`, did && did.slice(2).replace(/^./, c => c.toUpperCase())].filter(Boolean).join(' · ') || undefined, [{ label: 'Again' }, { label: 'OK', primary: true }]).then(i => i === 0 && again())
  }
  // Send later to Laki AI: asked now, or once it's free (one ask at a time: tried every 15 s for an hour); its answer is
  // a notification that opens the AI page
  // busy or not connected (a daemon restarting): tried again every 15 s for an hour
  // ponytail: the retries live in this window only; a reload meanwhile drops the ask (keep it as a timer if that bites)
  const askLater = (text: string, tries = 0) => {
    const say = (s: string, ok?: boolean) => (notify('Laki AI', s, '', () => setDialog('ai'), viewRef.current?.settings.notifySound), toast(s, () => setDialog('ai'), 'Open', ok))
    if (!tries) toast(`Asked Laki AI: ${clip(text)}`, () => setDialog('ai'), 'Open', true)
    api.call('aiAsk', { text }).then(
      () => say(`Answered: ${clip(text)}`, true),
      e => (/^(the AI is still|the AI is at work|not connected)/.test(e.message) && tries < 240 ? void setTimeout(() => askLater(text, tries + 1), 15000) : say(`${tries >= 240 || /^(Laki AI is off|ask something|no OpenRouter API key|not connected)/.test(e.message) ? 'Not asked' : 'Failed'}: ${e.message} (${clip(text)})`)),
    )
  }
  // M38: pushes that stopped getting to the phone: said once, till they go again
  const failsSaid = useRef<string[]>([])
  useEffect(() => {
    const now = view?.pushFails ?? []
    for (const f of now) if (bridge && !failsSaid.current.includes(f.to)) toast(`${PUSH_TO[f.to]} don't get to your phone: ${f.why}`, () => setDialog({ section: f.to === 'webhook' ? 'webhook' : 'telegram' }), 'Settings')
    failsSaid.current = now.map(f => f.to)
  }, [view?.pushFails])
  useEffect(() => {
    const n = missed.current.length
    if (n) toast(n > 1 ? `${n} messages for later weren't sent: Laki was closed when they were due` : `A message for later wasn't sent: Laki was closed at ${clock(missed.current[0].end)} (${clip(missed.current[0].text!, 40)})`)
    missed.current = []
  }, [])
  const ends = ownTimers.map(t => `${t.id}:${t.end}:${t.left}`).join() // the daemon's go from there
  useEffect(() => {
    const ts = timersRef.current.filter(t => t.left === undefined && !t.kept).map(t => setTimeout(() => ring(t.id), t.end - Date.now()))
    return () => ts.forEach(clearTimeout)
  }, [ends])
  // the Dock's count: agents waiting for you or done while you looked away, muted ones and archived workspaces aside
  const quiet = new Set(view?.workspaces.filter(w => !heard(w) || hiddenNow(w, !!tabsByWs.get(w.id)?.some(t => t.status === 'waiting'), Date.now())).map(w => w.id)) // muted, archived, Waiting on…, hidden (C8)
  const needsYou = (t: TabView) => needsTab(t) && !t.muted && !quiet.has(t.workspace)
  // the Dock's count, and the menu bar's item from the same list: waiting ones first, each with what it asks
  const waits = useRef(new Map<string, string>()) // a tab's last waiting turn's text (turn events)
  const hid = useRef(new Set<string>()) // Recording mode's hidden workspaces (veiled): their events say nothing
  const needing = view?.tabs.filter(needsYou) ?? []
  const countedNow = needing.filter(t => counted(t)) // Probably done ones: listed, counted nowhere
  const askingRuns = view ? flowWaits(view) : [] // M9: the workflow runs that ask you: counted, in the menu after the agents that wait (a click: Laki, where Needs you has them)
  const trayTabs = (ts: TabView[]) => ts.map(t => {
    const w = view?.workspaces.find(w => w.id === t.workspace)
    const asks = t.status === 'waiting' ? waits.current.get(t.id) || t.ask?.options.map(o => o.label).join(' / ') || 'waiting for you' : 'finished'
    return { tab: t.id, label: `${w ? wsName(w) : t.workspace} · ${t.name}: ${asks.replace(/\s+/g, ' ').slice(0, 60)}` }
  })
  const bots = view ? botWaits(view) : [] // B38
  const trayItems = [...(view?.burn ? [{ tab: '', label: `${view.burn.over ? 'Paused: ' : ''}${view.burn.of ? `${view.burn.of}'s` : 'all'} agents spent $${view.burn.usd.toFixed(2)} in 10 minutes, cap $${view.burn.cap}${view.burn.top?.[0] ? ` (most: ${view.burn.top[0].name} $${view.burn.top[0].usd.toFixed(2)})` : ''}${view.burn.flying ? `, $${view.burn.flying.toFixed(2)} of it a running turn's` : ''}` }] : []) /* X48 */, ...trayTabs(countedNow.filter(t => t.status === 'waiting')), ...(view ? popupWaits(view) : []).map(p => ({ tab: `${POPUP}${p.id}`, label: `${p.title.slice(0, 50)} · ${p.name}` })),
    ...askingRuns.map(r => ({ tab: '', label: `Workflow ${r.name}: ${(r.wait && 'question' in r.wait ? r.wait.question : '').replace(/\s+/g, ' ').slice(0, 60)}` })), ...bots.map(b => ({ tab: b.tab, label: `${b.name} asks: ${b.text.replace(/\s+/g, ' ').slice(0, 60) || 'open its chat'}` })), ...trayTabs(countedNow.filter(t => t.status !== 'waiting')), ...(view?.settings.reviewsCount ? view.reviews ?? [] : []).map(r => ({ tab: '', label: `Review #${r.number}: ${r.title.replace(/\s+/g, ' ').slice(0, 60)}` }))]
  // Q8: what the menu bar's icon shows (Settings › General › Menu bar's Show state, on unless off): idle, working,
  // waiting, blocked (the view as drawn: Recording mode's private workspaces out of it, as out of the count)
  const trayInfo = view && view.settings.trayState !== false ? (i => (view.settings.recording ? { ...i, who: undefined } : i))(stateOf(view)) : undefined // B19: Recording mode: no tab's name beside the icon
  const trayQuiet = view?.dnd?.until // U8: quiet: the picture slashed, the menu's End Quiet (with Show state off too)
  // blocked by a plan limit: drawn again as the soonest one resets (nothing else may change the view then)
  const [, trayTick] = useState(0)
  const resetAt = trayInfo?.blocked ? Math.min(...view!.tabs.map(t => t.limit ?? 0).filter(l => l > Date.now())) : Infinity
  useEffect(() => {
    if (!Number.isFinite(resetAt)) return
    const t = setTimeout(() => trayTick(n => n + 1), Math.min(resetAt - Date.now() + 500, 2 ** 31 - 1))
    return () => clearTimeout(t)
  }, [resetAt])
  const dockBar = view ? dockProgress(view) : -1 // U15: a Ship or a workflow run at work: the Dock's progress bar
  const peekHidden = (project: string) => !!view?.settings.recording && !view.projects.some(p => p.id === project && !p.private) // Peek's: none for a private project's in Recording mode (its view drops them already)
  const inboxKeys = !view ? null : view.settings.inboxOn === true ? view.settings.inboxKey ?? INBOX_KEY : '' // U192: the Inbox's global keys ('' none: off until turned on)
  useEffect(() => void (inboxKeys !== null && bridge?.inboxKey?.(inboxKeys)), [inboxKeys])
  const inboxItems = view && (view.settings.menuBarClick === 'inbox' || inboxKeys) ? inboxOf(view, id => waits.current.get(id), aiOn(view.settings) && hasCap(view, 'ask.explain'), peekHidden, plainCards(view.settings)) : undefined // the menu bar's Inbox (tray.ts): a command's ? as the cards' (useDaemon)
  // the Inbox's Today line (costs on, not in Recording mode): its click opens Usage
  const inboxSum = inboxItems && view ? { ...(view.today && view.settings.costs !== false && !view.settings.recording && { today: `Today $${view.today.cost.toFixed(2)}` }), ...(view.dnd && { quiet: view.dnd }), ...(view.settings.menuBarClick !== 'inbox' && { menu: true }) } : undefined // quiet: its Quiet buttons'; menu: a click is the menu's, the list is for its keys (U192)
  const trayKey = JSON.stringify([trayItems, view?.settings.menuBar, view?.settings.recording, view?.settings.broadcast, trayInfo && [trayInfo.state, trayInfo.working, trayInfo.blocked, trayInfo.thinking, trayInfo.who], trayQuiet, dockBar, inboxItems, inboxSum])
  // Handoff: remote access's address while it runs, with Settings' switch on (main offers only a lasting https one)
  const rem = view?.remote
  useEffect(() => bridge?.handoff?.(view?.settings.remoteHandoff && rem?.url ? { url: rem.url, via: rem.via, host: rem.host } : null), [view?.settings.remoteHandoff, rem?.url, rem?.via, rem?.host])
  // the Dock's menu: up to five agents waiting, names only, as the view is drawn (Recording mode's private ones out)
  const dockList = view ? recorded(view).tabs.filter(t => t.status === 'waiting' && needsYou(t)).slice(0, 5).map(t => ({ ws: t.workspace, tab: t.id, name: (w => (w ? wsName(w) : t.name))(view.workspaces.find(w => w.id === t.workspace)) })).concat(bots.map(b => ({ ws: '', tab: b.tab, name: b.name }))).slice(0, 5) : []
  const dockKey = JSON.stringify(dockList)
  useEffect(() => bridge?.dockMenu?.(dockList), [dockKey])
  // Start Laki at login, offered once as a scheduled task is on (its runs need the daemon, which nothing starts after a
  // restart): a notice, Start at login or No, remembered (settings.loginAsked); never while the login item is on
  const schedOn = !!view?.schedules?.some(s => s.on && !s.archived)
  useEffect(() => {
    if (!schedOn || view?.settings.loginAsked || loginOffered || !bridge?.loginItem) return
    loginOffered = true
    void bridge
      .loginItem()
      .then(async on => {
        if (on !== false) return
        const a = await call('noticeShow', { title: 'Start Laki at login?', text: 'Scheduled tasks and reminders run only while Laki does. Start it at login, in the menu bar with no window, and they run after a restart too.', choices: ['Start at login', 'No'] }) as { choice?: string; timedOut?: boolean }
        if (a.timedOut) return void (loginOffered = false)
        if (a.choice === 'Start at login') await bridge?.setLoginItem?.(true)
        await call('settingsSet', { loginAsked: true })
      })
      .catch(() => {})
  }, [schedOn, view?.settings.loginAsked])
  useEffect(() => bridge?.badge?.(trayItems.length, trayItems, view?.settings.menuBar !== false, !!view?.settings.recording, trayInfo || trayQuiet ? { ...trayInfo, quiet: trayQuiet } : undefined, dockBar, inboxItems, inboxSum), [trayKey])
  // the remote page installed as an app: its icon's badge, the same count (its service worker sets it as a push comes)
  const pageBadge = !bridge && view ? badgeOf(view) : 0
  useEffect(() => {
    if (bridge || !('setAppBadge' in navigator)) return
    const set = () => {
      try {
        void (pageBadge ? navigator.setAppBadge(pageBadge) : navigator.clearAppBadge()).catch(() => {})
      } catch {}
    }
    set()
    const shown = () => document.visibilityState === 'visible' && set() // back in sight: a push's count may be stale
    document.addEventListener('visibilitychange', shown)
    return () => document.removeEventListener('visibilitychange', shown)
  }, [pageBadge])
  // U15: a workspace that starts waiting on you while Laki isn't in front: the Dock bounces once (tray.ts bounceOf)
  const waitedWs = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!view || !bridge?.bounce) return
    const b = bounceOf(waitedWs.current, view, document.hasFocus())
    waitedWs.current = b.now
    if (b.bounce) bridge.bounce()
  }, [view])
  useEffect(() => void (narrow && dialog && setSideOpen(false)), [narrow, dialog]) // a page the drawer opened goes on top
  // the phone's tab strip scrolls: the selected tab first in it (scroll-padding clears the sidebar button)
  useEffect(() => void (narrow && document.querySelector('.tab.sel')?.scrollIntoView({ block: 'nearest', inline: 'start' })), [narrow, tab?.id])
  useEffect(() => {
    localStorage.setItem('laki.panel', JSON.stringify(panelOpen))
    localStorage.setItem('laki.panelTab', JSON.stringify(panelTab))
    localStorage.setItem('laki.panelW', JSON.stringify(panelW))
    localStorage.setItem('laki.previewW', JSON.stringify(previewW))
  }, [panelOpen, panelTab, panelW, previewW])

  const bgUrl = useBgUrl(view?.settings.background?.file)
  setBgImage(bgUrl)
  // the theme, painted before the terminals read it (their effects run before ours)
  const paint = paintOf(view?.settings)
  const lessClear = useSyncExternalStore(LESS.on, LESS.now)
  const moreContrast = useSyncExternalStore(MORE.on, MORE.now)
  const sysDark = useSyncExternalStore(SYS_DARK.on, SYS_DARK.now) // B3: a theme that follows the system: painted again, terminals too, as it turns
  const theme = paintKey(paint) + (paint.themeAuto ? ` ${sysDark}` : '') + (lessClear ? ' less' : '') + (moreContrast ? ' more' : '') + (bgUrl ? ` ${bgUrl}` : '') // terminals repaint when it changes
  const painted = useRef<string | null>(null)
  const glassed = useRef('')
  if (view && painted.current !== theme) {
    // the window's own blur, light or dark as the theme is
    const blur = blurred(paint), light = paint.themeAuto ? undefined : !!THEMES.find(t => t.id === paint.theme)?.light // B3: following the system, the blur does too
    const float = paint.design === 'frosted' // the traffic lights inside the floating sidebar
    const side = blur && (!paint.glass || (float && glassWin(paint) === 0)) // V5: macOS's sidebar material, not glass's whole-window one (Frosted's glass too while its main card is opaque)
    if (glassed.current !== `${blur} ${light} ${float} ${side} ${paint.glassLevel}`) (glassed.current = `${blur} ${light} ${float} ${side} ${paint.glassLevel}`), bridge?.glass?.(blur, light, float, side, glassLevelOf(paint.glassLevel)) // V1: Strength, Liquid Glass's style
    painted.current = theme
    paintTheme(paint) // a real change (Settings', the system's) cross-fades: a call while one waits joins it
    localStorage.setItem('laki.theme', JSON.stringify(paint))
  }
  userCss(view?.settings.customCss) // Appearance › Custom CSS
  setSendKey(view?.settings.sendKey) // Settings › Keys › Send with: the chats' boxes read it as they draw
  // L7: no https picture straight from the window: an extension's through the daemon's /img, GitHub's avatars by the switch
  picsAlways(view?.settings.webPics === 'always')
  imagesVia(view?.imgKey && base !== null ? u => `${base}/img?k=${view.imgKey}&u=${encodeURIComponent(u)}` : undefined)
  showAvatars(view?.settings.avatars !== false)
  setSecretHint(view?.settings.secretHint) // a pasted secret's line in the prompt boxes (secretHint.tsx)
  useEffect(() => setBroadcast(view?.settings.broadcast === true), [view?.settings.broadcast]) // Broadcast mode (broadcast.ts)
  ;(setQuiet(!!view?.dnd), setHaptics(view?.settings?.haptics !== false)) // haptic.ts: the trackpad's taps. U8: Quiet: api.ts notify sends nothing but an important ask's card and laki alert's
  // as it ends: one notification of what its digest card holds, a click opens Needs you (not for a card a restart found
  // waiting; the daemon keeps no digest when nothing happened)
  const openNeeds = () => (setSideOpen(true), setFolded(f => f.filter(x => x !== 'needs'))) // the sidebar (a phone's drawer), its Needs you unfolded
  useEffect(() => {
    const d = view?.digest
    const said = d && quietSummary(d.rows)
    if (!d || !said || Date.now() - d.until > 60_000) return
    notify('Quiet is over', said, NEEDS, openNeeds, view?.settings.notifySound)
  }, [view?.digest?.until])
  // Settings' Dock icon (unset: the app's own, nothing to send)
  const dockIcon = view?.settings.dockIcon
  useEffect(() => {
    const d = DOCK_ICONS.find(x => x[0] === dockIcon)
    if (d && bridge?.dockIcon) dockPng(d[2]).then(bridge.dockIcon).catch(() => {})
  }, [dockIcon])
  // Settings › Resources' Stop on the video: closed
  useEffect(() => {
    const f = (e: Event) => (e as CustomEvent).detail === 'video' && setVideo(null)
    window.addEventListener('laki-stop', f)
    return () => window.removeEventListener('laki-stop', f)
  }, [])
  const { projWords, talkOn, staleMin } = useFloats({ view, live, tabsByWs, tabById, projOf, peekHidden, active, waits, turnAt, tint, theme })

  const archived = useRef<string[]>([]) // workspaces archived for a merged PR, while their toast shows
  const archivedTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  // the sidebar's foot, in one row: its words dropped one by one from the right (data-bare: how many) until it fits;
  // measured as the sidebar resizes and the theme (its font) changes
  const footRef = useRef<HTMLDivElement | null>(null)
  const fit = () => {
    const el = footRef.current
    if (!el) return
    const bs = [...el.querySelectorAll<HTMLElement>(':scope > button')]
    delete el.dataset.wrap
    for (let bare = 0; bare <= bs.length; bare++) {
      bs.forEach((b, i) => b.toggleAttribute('data-bare', i >= bs.length - bare))
      if (el.scrollWidth <= el.clientWidth + 1) return
    }
    el.dataset.wrap = '' // icons alone still too wide (a phone's drawer, every page's button): a second row, none cut off
  }
  const fitFoot = useCallback((el: HTMLDivElement | null) => {
    footRef.current = el
    if (!el) return
    const ro = new ResizeObserver(() => fit())
    ro.observe(el)
    fit()
    return () => ro.disconnect()
  }, [])
  // a picture in a viewer (a terminal link's card and its larger view, the file preview, Changes' zoom, the artifacts'
  // and Laki AI's big views): its right click copies it, unless the viewer has a menu of its own
  useEffect(() => {
    const f = (e: MouseEvent) => {
      const img = e.target instanceof HTMLImageElement && e.target.closest('.lp-img, .lp-big, .art-big, .pv-image, .img-zoom') ? e.target : null
      if (!img || e.defaultPrevented || !img.complete || !img.naturalWidth) return
      e.preventDefault()
      openMenu(new DOMRect(e.clientX, e.clientY - 4, 0, 0), [{ label: 'Copy image', icon: 'copy', run: () => void copyImage(img).then(() => done('Copied the image'), (err: Error) => toast(`Couldn't copy the image: ${err.message}`)) }])
    }
    window.addEventListener('contextmenu', f)
    return () => window.removeEventListener('contextmenu', f)
  }, [])
  // F280: failed on a lock git left: asked (GitLock.tsx), then tried again; else its toast
  const call = useCallback(((method: Method, params?: ParamsOf<Method>) => api.call(method, params).catch(async (e: Error) => {
    const p = params as { ws?: unknown; id?: unknown } | undefined
    const again = lockIn(String(e?.message)) ? await import('./GitLock').then(m => m.lockAsk(String(p?.ws ?? p?.id ?? ''), e.message)).catch((x: Error) => (fail(x), false)) : undefined
    if (again) return call(method, params as never)
    if (again === undefined) fail(e)
    throw e
  })) as Call, [])
  // Done means checked, offered once per project (laki.checkOffered) as a turn ends in one with a test or lint script
  // and no check of its own yet. Above the early return (no view yet): the
  // socket's handler is the first render's, where a const further down is never set
  const offerCheck = (wsId?: string) => {
    const v = viewRef.current
    const w = v?.workspaces.find(x => x.id === wsId)
    const p = v?.projects.find(x => x.id === w?.project)
    const steps = (['lint', 'test'] as const).filter(k => w?.scripts?.includes(k))
    if (!w || !p || !steps.length || p.config?.check || v?.settings.doneCheck === false || load<string[]>('laki.checkOffered', []).includes(p.id)) return
    store('laki.checkOffered', [...load<string[]>('laki.checkOffered', []), p.id])
    toast(`Check ${p.name}'s work before you're told it's done? Its ${steps.join(' and ')} run as you, on what the agent changed, as each turn ends; failures go back to the agent`, () => void call('projectSet', { id: p.id, config: { ...p.config, check: { steps } } }).then(() => done(`${p.name}: checked before you're told (Settings › ${p.name})`), () => {}), 'Turn on')
  }

  // a tab's queue (QueueStrip): the whole list again, with what it was (a delivery meanwhile refuses it)
  const queueJoin = (t: TabView, at: number | 'all') => (m => m && void queueSave(t, m.queue, t.queue!, m.places).then(ok => ok && toast(`Merged ${m.places.filter(Array.isArray).flat().length} messages`, () => call('queueSet', { tab: t.id, queue: t.queue!, was: m.queue, places: m.places.flatMap((p, j) => [p].flat().map(() => j)) }))))(queueMerge(t.queue ?? [], at, t.queueMine)) // C49; Undo: refused if the queue moved on
  const queueSave = (t: TabView, queue: string[], was: string[], places?: Places) => call('queueSet', { tab: t.id, queue, was, ...(places && { places }) }).then(() => true, () => false)
  // one removed (i), or all: Undo puts the list back while nothing else changed it
  const queueRemove = (t: TabView, i?: number) => {
    const was = t.queue ?? []
    const left = i === undefined ? [] : was.filter((_, j) => j !== i)
    void queueSave(t, left, was, i === undefined ? [] : [...was.keys()].filter(j => j !== i)).then(ok => ok && toast(i === undefined ? `Cleared ${t.name}'s queue` : `Removed from ${t.name}'s queue`, () => call('queueSet', { tab: t.id, queue: was, was: left })))
  }
  // the Layout menu (the tab bar's; Settings › Keys' layout): a split by role (shared/layout.ts fillRoles) from this
  // workspace's tabs, and the side panel as it says. One that needs a Run tab or a shell starts it first, then
  // layoutWait lays it out once it's in the view (10 s at most)
  const roleOf = (t: TabView): Role | undefined => (t.kind === 'agent' ? 'agent' : t.kind === 'dev' ? 'dev' : t.kind === 'shell' ? 'shell' : undefined)
  const roleTabs = (w: WorkspaceView, gs: Layout[]): RoleTab[] => {
    const mine = viewRef.current?.tabs.filter(t => t.workspace === w.id && t.status !== 'exited') ?? []
    return [...new Set([...gs.flatMap(tabsOf), ...mine.map(t => t.id)])].flatMap(id => (t => (t ? [{ id, role: roleOf(t) }] : []))(mine.find(t => t.id === id)))
  }
  const layoutWait = useRef<{ ws: string; tree: RoleLayout; panel?: SavedLayout['panel']; needs: Role; until: number } | null>(null)
  // a layout waiting for its Run tab or shell; a new workspace whose project has a layout for new ones, once its tabs show
  const layoutSeen = useRef<Set<string> | null>(null) // the workspaces there were: theirs stay as they are
  useEffect(() => {
    const v = view
    if (!v) return
    const p = layoutWait.current
    if (p && (Date.now() > p.until || p.ws !== ws?.id)) layoutWait.current = null
    else if (p && ws && roleTabs(ws, groups).some(t => t.role === p.needs)) (layoutWait.current = null), void applyLayout(p.tree, p.panel)
    if (!layoutSeen.current) return void (layoutSeen.current = new Set(v.workspaces.map(w => w.id)))
    for (const w of v.workspaces) {
      if (layoutSeen.current.has(w.id) || w.archived) continue
      const name = v.projects.find(p => p.id === w.project)?.config?.layout
      const l = name ? v.settings.layouts?.find(x => x.name === name) : undefined
      if (!l || narrow) {
        layoutSeen.current.add(w.id)
        continue
      }
      if (!v.tabs.some(t => t.workspace === w.id && t.kind === 'agent' && t.status !== 'exited')) continue // its agent not up yet
      // the shell and Run tab it has a place for: started once, laid out when they're there (15 s at most)
      const at = (layoutNew.current[w.id] ??= { since: Date.now(), asked: new Set() })
      const has = new Set(roleTabs(w, []).map(t => t.role))
      const want = rolesIn(l.tree).filter(r => !has.has(r) && (r === 'shell' || (r === 'dev' && w.run)))
      for (const r of want.filter(r => !at.asked.has(r))) at.asked.add(r), void (r === 'shell' ? call('tabNew', { ws: w.id, preset: 'shell' }) : call('run', { ws: w.id, anyway: true })).catch(() => {})
      if (want.length && Date.now() - at.since < 15000) continue
      layoutSeen.current.add(w.id)
      delete layoutNew.current[w.id]
      const next = fillRoles(l.tree, roleTabs(w, []))
      if (next) setGroupsOf(w.id, next)
    }
  }, [view])
  const layoutNew = useRef<Record<string, { since: number; asked: Set<Role> }>>({})
  // files, an image or text dropped on a workspace's row (or its rail pin): to its agent, the one focused there, else its
  // first live one, else a new one (its last agent's profile, else the default); queued while it works (Undo takes it
  // back off the queue); with ⌥, a box first to add a line. Terminals', Browsers' and archived rows take none
  const [dropOn, setDropOn] = useState<string | null>(null)
  const dropAgent = (w: WorkspaceView) => (ts => ts.find(t => t.id === tabByWs[w.id]) ?? ts[0])((viewRef.current?.tabs ?? []).filter(t => t.workspace === w.id && t.kind === 'agent' && t.status !== 'exited'))
  const takesDrop = (w: WorkspaceView, e: React.DragEvent) => !w.archived && !isTerm(w) && !projOf(w)?.kind && w.browser === undefined && ['Files', 'text/plain'].some(k => e.dataTransfer.types.includes(k))
  const dropProps = (w: WorkspaceView) => ({
    onDragOver: (e: React.DragEvent) => takesDrop(w, e) && (e.preventDefault(), (e.dataTransfer.dropEffect = 'copy'), dropOn !== w.id && setDropOn(w.id)),
    onDragLeave: (e: React.DragEvent) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setDropOn(d => (d === w.id ? null : d)),
    onDrop: (e: React.DragEvent) => {
      setDropOn(null)
      if (!takesDrop(w, e)) return
      e.preventDefault() // the window's own drop (a folder: a project) leaves it
      void dropTo(w, [...e.dataTransfer.items].flatMap(i => (i.kind === 'file' ? [{ f: i.getAsFile(), dir: !!i.webkitGetAsEntry?.()?.isDirectory }] : [])), e.dataTransfer.files.length ? '' : e.dataTransfer.getData('text/plain'), e.altKey)
    },
  })
  const dropTo = async (w: WorkspaceView, files: { f: File | null; dir: boolean }[], text: string, more: boolean) => {
    // its agent starts later: a new one now would make two
    if (w.pending && !dropAgent(w)) return toast(`${wsName(w)}'s ${w.pending.agent} ${pendingWords(w.pending).replace(/^S/, 's')}: Start now first (its menu), then drop it again`)
    const paths: string[] = []
    for (const { f, dir } of files) {
      if (!f) continue
      if (dir) {
        const p = bridge?.pathOf?.(f) // a folder: its path, never read
        if (p) paths.push(p)
        else toast(`${f.name}: a folder goes in by its path, in the app only`)
        continue
      }
      try {
        paths.push((await keepFile(f, (data, ext) => api.call<string>('imageSave', { data, ext, ws: w.id }), (data, name) => api.call<string>('fileSave', { data, name, ws: w.id }), !w.host)).path) // too big, on this Mac: its own path
      } catch (e) {
        toast(`${f.name}: ${(e as Error).message}, not sent`)
      }
    }
    let msg = withPaths((c => (c.removed && toast(`${c.removed} hidden characters removed from the dropped text`), c.text))(stripHidden(text)), paths) // #6
    if (!msg.trim()) return
    const agent = dropAgent(w)
    const names = files.map(x => x.f?.name).filter(Boolean).join(', ') || clip(text, 40)
    if (more) {
      const t = await askText(`To ${wsName(w)}${agent ? ` · ${agent.name}` : ''}`, { text: 'Add a line if you like: it goes before the paths.', value: msg, multi: true, ok: 'Send' })
      if (!t?.trim()) return
      msg = t
    }
    if (!agent) {
      const last = viewRef.current?.tabs.filter(t => t.workspace === w.id && t.kind === 'agent').at(-1)
      const t = await call<TabView>('tabNew', { ws: w.id, preset: last?.profile ?? last?.preset ?? settings.agent ?? 'claude', prompt: msg }).catch(() => null)
      return t && done(`Started ${t.name} in ${wsName(w)} with ${names}`)
    }
    const r = await call<{ queued?: number }>('send', { target: agent.id, text: msg, whenIdle: true, steer: true }).catch(() => null)
    if (!r) return
    const where = `${wsName(w)} · ${agent.name}`
    if (!r.queued) return done(`Sent ${names} to ${where}`)
    toast(`${names}: ${sentWords(r, where)}`, () => {
      const was = viewRef.current?.tabs.find(t => t.id === agent.id)?.queue ?? []
      const i = was.lastIndexOf(msg)
      if (i < 0) throw new Error('Already sent: it was free')
      return call('queueSet', { tab: agent.id, queue: was.filter((_, j) => j !== i), was, places: [...was.keys()].filter(j => j !== i) })
    })
  }
  // a session by id, or one just created (its view may not have arrived yet)
  const selectTab = useCallback((ref: string | { id: string; workspace: string }) => {
    const t = typeof ref === 'string' ? viewRef.current?.tabs.find(t => t.id === ref) : ref
    if (!t) return
    mru.current = [t.id, ...mru.current.filter(x => x !== t.id)].slice(0, 200)
    setWsId(t.workspace)
    setTabByWs(m => ({ ...m, [t.workspace]: t.id }))
    setReviewing(m => (m[t.workspace] ? { ...m, [t.workspace]: false } : m))
  }, [])
  // U140: a jump you asked for (a click, a key): the page over the terminals closes too. selectTab and setWsId alone move
  // what's under it, for the window's own moves
  const goTab = (ref: string | { id: string; workspace: string }) => (setDialog(null), selectTab(ref))
  const goWs = (id: string) => (setDialog(null), setWsId(id))
  // ⌘K's Recent and ⌃Tab: the workspaces you opened, from anywhere (the sidebar, ⌘J, a notification, a link), newest
  // first (laki.visits). ⌃Tab goes to the one before, Tab again with ⌃ still down one further back; the list holds still
  // till ⌃ comes up, so only where you land is a visit
  const flip = useRef<{ list: string[]; i: number } | null>(null)
  const visited = (id: string) => store('laki.visits', [id, ...load<string[]>('laki.visits', []).filter(x => x !== id)].slice(0, PAL_RECENT))
  const flipAt = useRef<string | undefined>(undefined)
  useEffect(() => void ((flipAt.current = ws?.id), ws && !flip.current && visited(ws.id)), [ws?.id])
  const flipWs = () => {
    const f = (flip.current ??= { list: load<string[]>('laki.visits', []).filter(id => live.some(w => w.id === id)), i: 0 })
    if (f.list.length < 2) return void (flip.current = null)
    f.i = (f.i + 1) % f.list.length
    setWsId(f.list[f.i])
  }
  useEffect(() => {
    const done = () => (f => f && ((flip.current = null), visited(flipAt.current ?? f.list[f.i])))(flip.current) // where you are as ⌃ comes up (a click meanwhile too)
    const up = (e: KeyboardEvent) => e.key === 'Control' && done()
    addEventListener('keyup', up, true)
    addEventListener('blur', done)
    return () => (removeEventListener('keyup', up, true), removeEventListener('blur', done))
  }, [])
  const selectGroup = (g: Layout) => selectTab(mru.current.find(id => tabsOf(g).includes(id)) ?? tabsOf(g)[0])
  // narrow shows them flat: kept as they were. To the daemon a moment later (a divider's drag is many)
  const setGroups = (next: Layout[]) => ws && !narrow && setGroupsOf(ws.id, next)
  const setGroupsOf = (id: string, next: Layout[]) => {
    setStored(m => ({ ...m, [id]: next }))
    if (!layoutsOn) return
    clearTimeout(pushes.current[id] as ReturnType<typeof setTimeout>)
    pushes.current[id] = setTimeout(() => {
      pushes.current[id] = true
      call('layoutSet', { ws: id, groups: next })
        .catch(() => {})
        .finally(() => pushes.current[id] === true && delete pushes.current[id])
    }, 250)
  }

  // the daemon connection
  const widgetSay = useRef<WidgetApi['say']>(undefined) // an extension's event handler's toast or dialog (widget-say)
  const [extModal, setExtModal] = useState<{ wid: string; ws?: string; m: SayModal; n: number } | null>(null) // an extension's own dialog (WidgetModal); n: its key, kept by a say with its id
  const extN = useRef(0)
  const toolAsk = useRef<(m: Msg) => void>(undefined) // an agent wants to run an extension's tool
  const earlyAsks = useRef<Msg[]>([]) // ones that came before the view: asked once it's drawn (widgetAsks, as a window opens)
  useEffect(() => void (toolAsk.current && earlyAsks.current.splice(0).forEach(m => toolAsk.current!(m))))
  const shownTabs = useRef<string[]>([])
  useDaemon({ setLocked, hid, viewRef, setView, setDialog, toast, widgetSay, toolAsk, earlyAsks, setProblem, setPinAsk, setKeyOffer, setConnected, setApps, waits, shownTabs, selectTab, offerCheck, setShows, fail, uiRef, archived, archivedTimer, call, timerAct, setGlow, openNeeds, setReveal, scrolledTo, setScrollAsk, setLink, setNewImages, setWsId, showPanel: (t: PanelTab) => showPanel(t) }) // showPanel: declared below

  // the remote page's icon shortcuts (shared/pwa.ts: #new, #needs, #last): its fragment once the page is unlocked (a
  // view: none while its PIN or passkey is pending, the fragment kept), then off the address, so a reload doesn't again
  const routed = useRef(false)
  useEffect(() => {
    if (bridge || routed.current) return
    const go = shortcutOf(location.hash, { locked: !view, level: view?.remote?.level, workspaces: view?.workspaces, last: load<string | null>('laki.ws', null) })
    if (!go || go.to === 'wait') return
    routed.current = true
    const rest = new URLSearchParams(location.hash.slice(1)) // a pairing link's k stays (api.ts')
    ;['ws', 'tab', 'panel', 'art', 'new', 'needs', 'last'].forEach(k => rest.delete(k))
    history.replaceState(history.state, '', `${location.pathname}${location.search}${rest.toString() ? `#${rest}` : ''}`)
    const shared = takeShare() // a share's text and link: the new task's prompt (pwa.tsx)
    if (go.to === 'new') setLink(`laki://new${shared ? `?prompt=${encodeURIComponent(shared)}` : ''}`)
    else if (shared && go.to === 'needs') toast('This device can only answer: a share starts no task')
    if (go.to === 'ws') setLink(`laki://ws/${encodeURIComponent(go.ws)}${go.tab ? `?tab=${encodeURIComponent(go.tab)}` : ''}`), go.panel && /^(info|files|changes|commits|issue|canvas|review|preview|device|side|ext:.+)$/.test(go.panel) && showPanel(go.panel as PanelTab), go.art && setArtAt({ ws: go.ws, path: go.art })
    else if (go.to === 'needs') setSideOpen(true), setFolded(f => f.filter(x => x !== 'needs')) // the drawer, its Needs you list unfolded
  }, [view])
  // M3: a notification tapped with this page open: the worker focuses it and says where (pwa.tsx' laki-open), no second
  // window: this page's address only; a tab alone (a push with no details) finds its workspace
  useEffect(() => {
    const on = (e: Event) => {
      const u = new URL(String((e as CustomEvent).detail), location.href)
      if (u.origin !== location.origin) return
      const h = new URLSearchParams(u.hash.slice(1))
      const tab = h.get('tab') ?? undefined
      const ws = h.get('ws') ?? (tab ? viewRef.current?.tabs.find(t => t.id === tab)?.workspace : undefined)
      const art = h.get('art')
      if (ws) setLink(`laki://ws/${encodeURIComponent(ws)}${tab ? `?tab=${encodeURIComponent(tab)}` : ''}`), art && setArtAt({ ws, path: art })
    }
    window.addEventListener('laki-open', on)
    return () => window.removeEventListener('laki-open', on)
  }, [])
  useEffect(() => void (artAt && ws?.id === artAt.ws && ws.storage && setGalleryOf(artAt.ws)), [artAt, ws?.id])
  useEffect(() => {
    if (!link || !view) return
    setLink(undefined)
    routeLink(link, view, { toast, setDialog, selectTab, setWsId, setNewFor, setNewInit, setOnboard, desk: settings.desk !== false })
  }, [link, view])

  // tell the daemon what's on screen: it clears ● there and doesn't set it
  const current = useRef<string | null>(null)
  const drawerOver = narrow && small && sideOpen // a phone's drawer over the whole width: no tab in sight
  const pageOver = overTabs(dialog) // a page over the tabs; a dialog (⌘K, a rename) leaves them in sight
  const sight = inSight({ drawer: drawerOver, page: pageOver, tab: tab?.id ?? null, tabs: visible })
  current.current = sight.tab
  shownTabs.current = sight.tabs
  // the workspace whose per-workspace extensions show (scope workspace: Widgets.tsx inWs), and fetch: none under a page
  // over every workspace (Board, Schedule, the AI page…), nor a terminal's, a browser's or one on an SSH host; the Desk's
  // tiles: the one selected last (laki.ws), named on each
  const covered = schedulesOf(dialog) !== undefined || dialog === 'board' || dialog === 'achievements' || dialog === 'calendar' || dialog === 'ai' || !!specsOf(dialog) || !!flowsOf(dialog)
  const wsHere = !covered && ws && !ws.archived && !ws.host && !project?.kind ? ws.id : null
  useEffect(() => reportView(() => ({ tab: current.current, tabs: shownTabs.current, browse: !!bridge?.browse, ws: wsHere })), [tab?.id, visible.join(), wsHere, drawerOver, pageOver])

  useFolderDrop({ call, fail, setDropping, setNewFor, setDialog, setLink, viewRef })

  // panes: a pane (or a whole tab) dropped beside or onto another pane, or into the tab bar; only where that
  // changes something
  const { drag, start } = useTabDrag(
    (id, whole, over) => {
      setGroups(move(groups, id, whole, over))
      selectTab(id)
      requestAnimationFrame(() => xterms.get(id)?.focus()) // the keyboard goes with it
    },
    (id, whole, over) => JSON.stringify(move(groups, id, whole, over)) !== JSON.stringify(groups), // a split where it is too
  )

  // a new shell from a shell: in the folder that one is in now (cwdOf), as a terminal's new tab does
  const cwdOf = (w: WorkspaceView | null, from = tab) => (from?.kind === 'shell' && from.workspace === w?.id ? { cwdOf: from.id } : undefined)
  // own: a tab of its own whatever Settings' splitNew says (⌘ held as the + menu's item was picked)
  const newTab = async (preset: string, cmd?: string, w: WorkspaceView | null = ws, own = false) => w && goTab(await call<TabView>('tabNew', { ws: w.id, preset, cmd, ...(preset === 'shell' && !cmd && cwdOf(w)), ...(own && { beside: null }) }))
  // a new shell next to the focused pane
  const split = async (edge: 'right' | 'bottom', next = tab?.id) => {
    if (!ws || !next) return
    const t = await call<TabView>('tabNew', { ws: ws.id, preset: 'shell', beside: next, edge, ...cwdOf(ws, byId(next)) }) // the daemon puts it there
    if (!layoutsOn) setGroups(move([...groups, { tab: t.id }], t.id, false, { pane: next, edge }))
    selectTab(t)
  }

  const closeTabs = async (ts: TabView[]) => {
    const running = ts.filter(t => t.status !== 'exited')
    if (running.length && !settings.closeNoAsk && !(await ask(`Close ${ts.map(t => t.name).join(', ')}?`, { text: `${running.length > 1 ? 'Their processes' : 'Its process'} will be stopped.`, ok: 'Close', danger: true }))) return
    for (const t of ts) await flushDraft(t.id), await call('tabClose', { id: t.id })
    const w = ts.length === 1 ? wsById.get(ts[0].workspace) : undefined
    const last = !!w && isTerm(w) && hasCap(view, 'term.last') && !(view?.tabs ?? []).some(t => t.workspace === w.id && t.id !== ts[0].id) // a terminal's last: it goes too (the daemon's tabClose)
    if (ts.length === 1 && (ts[0].kind === 'agent' || ts[0].kind === 'shell') && kb.reopenTab && !last) toast(`Closed ${ts[0].name} · ${keyShow(kb.reopenTab)} brings it back`)
  }
  // ⇧⌘T, the + menu's Recently closed: a tab you closed back in its workspace, its chat resumed (the newest, or index's)
  const reopenTab = async (w = ws, index?: number) => {
    if (!w) return
    if (!w.closed?.length) return toast('No closed tab to bring back here')
    const t = await call<TabView & { fresh?: boolean }>('tabReopen', { ws: w.id, ...(index !== undefined && { index }) }).catch(fail)
    if (!t) return
    if (t.fresh) toast(`${t.name}: its chat is gone, so it starts a new one`)
    goTab(t)
  }

  // ⌘↑ ⌘↓: the sidebar's rows as they're drawn, top to bottom, whatever folds, hides or orders them (Recent, Show N more,
  // Hidden, Workers off, a Desktop's, the filter's hits: U155); the open one is among them, where its fold is. The sidebar
  // hidden (⌘B, a phone) draws none: the rows not folded away then, in its order
  const wsAt = (d: number) => {
    const drawn = [...document.querySelectorAll<HTMLElement>('.sidebar [data-row^="ws:"], .sidebar [data-holds]')].flatMap(e => (h => (h === undefined ? [e.dataset.row!.slice(3)] : ws && h.split(' ').includes(ws.id) ? [ws.id] : []))(e.dataset.holds))
    const rows = document.querySelector('.sidebar') ? drawn.filter(id => wsById.has(id)) : order.filter(w => (w.id === ws?.id || !(p => p && foldedAway(w, rowsOf(p, live), x => 'path' in x, folded))(projOf(w))) && (!rail || kindOf(w) === railKind)).map(w => w.id)
    const id = rowStep(rows, order.map(w => w.id), ws?.id, d, !!find)
    return id === undefined ? undefined : wsById.get(id)
  }
  const moveWs = (d: number) => (w => w && (isPlace(dialog) ? goWs : setWsId)(w.id))(wsAt(d)) // over a page: it closes; under a dialog: as before

  // while f runs, the rows of ids say what's happening (archiving, deleting: a worktree takes a moment to go)
  const [checking, setChecking] = useState<string>() // `<step>:<ws>`: its gates run (gated)
  // Delete, Close, Archive and their questions, gates, Stop all, Update (WsRemove.tsx); restore, isTerm: below, called later
  const { archive, archiveLost, behindMenu, busyWith, gated, loseAsk, rmItem, rmRow, rmSome, rmWs, riskRows, several, stopAllAsk, updateWs } = wsRemoveOf({
    call, closePage: w => closePage(w), done, isTerm: w => isTerm(w), restore: id => restore(id), setChecking, setDialog, setGoing, toast, view, viewNow: () => viewRef.current,
  })
  useEffect(() => {
    if (!picked.length) return
    const f = (e: KeyboardEvent) => e.key === 'Escape' && !dialog && !document.querySelector('.menu, .overlay') /* a menu's or an ask's Esc is theirs */ && (e.preventDefault(), e.stopPropagation(), setPicked([]))
    window.addEventListener('keydown', f, true) // before the terminal: Esc here isn't the agent's
    return () => window.removeEventListener('keydown', f, true)
  }, [picked.length > 0, !!dialog])
  useEffect(() => setPicked(p => (p.some(id => !live.some(w => w.id === id)) ? p.filter(id => live.some(w => w.id === id)) : p)), [live]) // archived or deleted meanwhile
  // a Browsers page closes (⌘W) as a browser's tab does: no question, the next one of its project selected if it's the one shown; Undo (or
  // ⇧⌘T on a Browsers page: reopenPage) opens it again, its name, color, group and pin too (closedPages.ts, the last 10)
  const closed = useRef<ClosedPage[]>(null!)
  closed.current ??= keptLoad(load(KEPT_KEY, []))
  const closedSet = (l: ClosedPage[]) => ((closed.current = l), store(KEPT_KEY, l.length ? l : undefined))
  const keptPages = { list: () => [...closed.current].reverse(), forget: (p: ClosedPage) => closedSet(closed.current.filter(x => x !== p)) }
  const closePage = async (w: WorkspaceView) => {
    if (going[w.id]) return // a held ⌘W: it's on its way
    const lent = lentTo(view, w.id) // C63
    if (lent && !(await ask(`${lent.name} is using it`, { text: 'Its agent loses the page as it closes.', ok: 'Close it' }))) return
    const i = order.findIndex(x => x.id === w.id)
    const next = ws?.id !== w.id ? undefined : (order.slice(i + 1).find(x => x.project === w.project) ?? order.slice(0, Math.max(0, i)).reverse().find(x => x.project === w.project))
    const p = view?.projects.find(x => x.id === w.project)
    const ids = p && view ? rowsOf(p, view.workspaces).map(x => x.id) : []
    const group = ids.slice(0, ids.indexOf(w.id)).reverse().find(x => !!p?.seps?.some(s => s.id === x))
    const kept: ClosedPage = { project: w.project, ...(w.browser && { url: w.browser }), ...(w.named && w.name && { name: w.name }), ...(w.color && { color: w.color }), ...(group && { group }), ...(w.pinned && { pinned: true }) }
    if (!(await busyWith([w.id], 'closing', () => call('wsRm', { id: w.id }).then(() => true, () => false)))) return
    closedSet(closedPush(closed.current, kept))
    if (next) setReveal(r => [...r, next.id]), setWsId(next.id) // in a folded group: it opens
    done(`Closed ${wsName(w)}`, () => void reopenPage(kept))
  }
  // that closed page (an Undo's), else the newest: made again, then its name, color and pin (wsSet) and its group (reorder)
  const reopenPage = async (which?: ClosedPage) => {
    const [c, rest] = closedPop(closed.current, which)
    closedSet(rest)
    if (!c) return
    const w = await call<WorkspaceView>('quickNew', { kind: 'browsers', ...(c.url && { url: c.url }) }).catch(() => null) // the toast says why
    if (!w) return closedSet(closedPush(closed.current, c)) // not opened: ⇧⌘T can try it again
    showNew(w.id)
    if (c.name || c.color || c.pinned) await call('wsSet', { id: w.id, ...(c.name && { name: c.name }), ...(c.color && { color: c.color }), ...(c.pinned && { pinned: true }) }).catch(() => {})
    const v = viewRef.current
    const p = v?.projects.find(x => x.id === w.project)
    if (!c.group || !p?.seps?.some(s => s.id === c.group)) return // its group gone meanwhile: under its project
    const ids = (l => (l.includes(w.id) ? l : [...l, w.id]))(rowsOf(p, v!.workspaces).map(x => x.id))
    void call('reorder', { workspaces: moveIds(ids, [w.id], { kind: 'ws', id: w.id, target: c.group, after: true, into: true }) }).catch(() => {})
  }
  const markUnread = (id: string) => call('unread', { tab: id }).catch(() => {})
  // claude's and codex's accounts by name (Settings › Agents & profiles): the agent's own sign-in first
  const accountsOf = (agent?: string) => (isAccountAgent(agent) ? [{ id: HOME_ACCOUNT, name: 'Default sign-in' }, ...(view?.settings.accounts ?? []).filter(a => a.agent === agent)] : [])
  const showNew = (id: string, ...more: string[]) => (setReveal(r => [...r, ...(wsId ? [wsId] : []), id, ...more]), setWsId(id))
  // R232: an agent mid-edit there: its files as they are, or its last commit, asked once
  const forkWs = async (w: WorkspaceView) => {
    const at = !w.host && view?.tabs.some(t => t.workspace === w.id && t.kind === 'agent' && t.status === 'running') ? await choose(`Fork ${wsName(w)}`, 'Its agent is at work, so its files may be half edited.', [{ label: 'Files as they are now', primary: true }, { label: 'Its last commit' }, { label: 'Cancel' }]) : 0
    if (at === 0 || at === 1) await call<WorkspaceView>('wsFork', { id: w.id, ...(at === 1 && { files: 'commit' }) }).then(x => (showNew(x.id), w.host && toast(`Forked from its last commit: uncommitted files on ${w.host} stay there`)), () => {})
  }

  const runDev = async (id: string) => (r => ('busy' in r ? import('./portNotice').then(m => m.portNotice(id, r.busy, call, goTab)) : goTab(r)))(await call<TabView | { busy: PortBusy }>('run', { ws: id })) // F87
  const run = async () => ws && runDev(ws.id)
  // the side panel in a window of its own (panelWin.ts): what it shows there, its asks for what only App does (this
  // window comes forward for their dialogs), and the panel back here once it closes
  const panelHost = usePanelHost(
    () => (ws && view ? { ws: ws.id, info: infoOf(ws), git, sim: project?.config?.simulator ?? settings.simulator === true, turn: view.tabs.some(t => t.workspace === ws.id && t.changes), ...(tab?.kind === 'agent' && tab.workspace === ws.id && { active: tab.id }) } : { ws: null }),
    d => {
      window.focus()
      if (d.op === 'sees') return setDialog({ sees: d.agent, in: d.project })
      if (d.op === 'link') return widgetApi.open(d.url)
      if (d.op === 'ext') return d.page ? widgetApi.settings(d.id, d.key) : widgetApi.full(d.id, d.ws)
      if (d.op === 'extDo') return void (x => x && widgetApi.do(x, d.cmd, d.label))(viewRef.current?.widgets?.find(x => x.id === d.id))
      const w = viewRef.current?.workspaces.find(x => x.id === d.ws)
      if (!w) return
      if (d.op === 'act') void prAct(w, d.act, d.method, d.check)
      else if (d.op === 'fix') void prFix(w, d.what)
      else if (d.op === 'log') ciLog(w, d.check)
      else if (d.op === 'auto') void setAuto(w, d.k, d.v)
      else if (d.op === 'rename') setDialog({ renameWs: w.id })
      else if (d.op === 'attach') setDialog({ attachPr: w.id })
      else if (d.op === 'go') (setReveal(r => [...r, w.id]), d.tab ? goTab({ id: d.tab, workspace: w.id }) : goWs(w.id))
    },
    () => setPanelOpen(true),
  )
  // the panel on the right, on a tab: Info (⌘I), Files, Changes, Review, Preview; in its own window: shown there
  const showPanel = (t: PanelTab, file?: { ws: string; path: string } /* U44: in Changes */) => (panelHost.out ? panelHost.tabTo(t, file) : (file && changesFileGo(file.ws, file.path), setPanelTab(t), setPanelOpen(true), setReviewTight(false))) // asked for: it shows, beside a narrow Review tab too
  uiRef.current = m => {
    if (m.do === 'show' && m.tab) return void (setDialog(null), selectTab(m.tab))
    if (m.do === 'link' && m.link) return void setLink(m.link)
    if (m.do === 'file' && m.ws && m.path) return void openFile({ ws: m.ws, path: m.path, ...(m.line && { line: m.line }) }) // laki open: beside its tabs, the keyboard where it was
    if (m.do === 'full_screen') return void (m.on !== false && setDialog(null), toggleFull(m.on !== false))
    if (m.do === 'panel') return void (m.panel === 'none' ? setPanelOpen(false) : showPanel(m.panel as PanelTab))
    if (m.do === 'close') return void (full ? toggleFull(false) : setDialog(null))
  }
  const panelShown = panelOpen && !panelHost.out
  const togglePanel = (t = panelTab) => (panelShown && !(reviewOn && reviewTight) && t === panelTab ? setPanelOpen(false) : showPanel(t)) // one U6 hid: a click brings it back
  const info = panelOpen && panelTab === 'info'
  const showInfo = (on = !info) => (on ? showPanel('info') : setPanelOpen(false))
  // the run script: its tab, Run ▾
  const devTab = ws ? view?.tabs.find(t => t.workspace === ws.id && t.kind === 'dev') : undefined
  const devRunning = !!devTab && devTab.status !== 'exited'
  const editScripts = () => project && setDialog({ settings: project.id, script: 'run', spot: 'Scripts' }) // opened at its Scripts, lit
  // the file preview goes (closed, or another file shown): an unsaved edit only once you say so
  // a file in a tab of its own (one open already: in front, at the line asked for); its unsaved edit goes only once you say so
  const openFile = (f: Omit<Opened, 'n'>) => {
    const k = fileKey(f)
    setOpenFiles(l => (l.some(x => x.ws === f.ws && fileKey(x) === k) ? l.map(x => (x.ws === f.ws && fileKey(x) === k && f.line !== undefined ? { ...x, line: f.line, n: ++requests } : x)) : [...l, { ...f, n: ++requests }]))
    setShownFile(m => ({ ...m, [f.ws]: k }))
  }
  const closeFile = async (f: Opened) => {
    if (edited(f.edit) && !(await ask(`Discard your changes to ${f.path.split('/').pop()}?`, { text: "They aren't saved.", ok: 'Discard', danger: true }))) return
    const mine = openFiles.filter(x => x.ws === f.ws)
    const i = mine.findIndex(x => fileKey(x) === fileKey(f))
    const next = mine[i + 1] ?? mine[i - 1] // the one in front closed: the one beside it comes forward
    setOpenFiles(l => l.filter(x => !(x.ws === f.ws && fileKey(x) === fileKey(f))))
    if (next && fileKey(mine.find(x => fileKey(x) === shownFile[f.ws]) ?? mine.at(-1)!) === fileKey(f)) setShownFile(m => ({ ...m, [f.ws]: fileKey(next) }))
  }
  // U184: the previews of a renamed file, or of a folder's, on their new path, an unsaved edit with them
  const movedFile = (id: string, a: string, b: string) => {
    const at = (p: string) => (p === a || p.startsWith(`${a}/`) ? b + p.slice(a.length) : p)
    setOpenFiles(l => l.map(f => (f.ws === id && !f.storage && !f.ext ? { ...f, path: at(f.path) } : f)))
    setShownFile(m => (m[id] ? { ...m, [id]: at(m[id]) } : m))
  }
  const closePreview = async () => void (previewed && (await closeFile(previewed)))
  // a terminal's ⌘-clicked file:// link: a file of the tab's workspace in the preview, anything else as Finder would
  // (main's open-path, which follows links: a workspace's file by its real path too); a host's only in the preview,
  // through the daemon; a browser has no Finder
  // C60: Forward: an answer's or a selection's words to another agent's box or a bot's
  const pillAt = () => document.querySelector('.term-reply')?.getBoundingClientRect() ?? new DOMRect(innerWidth / 2, innerHeight / 2, 0, 0)
  const forward = (id: string, text: string, at: DOMRect, held?: boolean) => void import('./forward').then(m => view && showMenu(at, m.forwardItems(view, id, text, { held, call: api.call, reader: inReader, tab: t => (x => x && selectTab({ id: t, workspace: x.workspace }))(byId(t)), bot: b => setDialog({ bots: b }), chat: chatDraftAdd, toast })), fail)
  // Reply's targets for a tab's selected text: the tab when an agent runs in it, else its workspace's live agents
  // ⌥ by Reply: the selection as a new workspace's prompt (the page filled in), a new agent tab's here, or Laki AI's question
  const selectionTo = (id: string) => (text: string, how: SelectionUse) => {
    const w = view?.workspaces.find(x => x.id === byId(id)?.workspace)
    const said = text.trim()
    if (how === 'agent') return forward(id, said, pillAt(), true)
    if (how === 'workspace') return newWs(projOf(w)?.kind ? undefined : w?.project, { prompt: said }) // a terminal's: you pick the project
    if (how === 'tab') return void (w && call<TabView>('tabNew', { ws: w.id, preset: settings.agent ?? 'claude', prompt: said }).then(selectTab, () => {}))
    if (!aiOn(settings)) return toast('Laki AI is off: Settings › AI')
    if (settings.ai?.float === false) setDialog('ai')
    else setAiFloat(true)
    void whereNow().then(context => api.call('aiAsk', { text: said, context })).catch(fail)
  }
  // Reply's agent: the tab's own (an agent tab, or a shell running one); a plain shell's terminal has no Reply
  const replyTo = (id: string) => (t => (t && (t.kind === 'agent' || t.runs) && t.status !== 'exited' ? [t] : []))(byId(id))
  // a picture's path hovered in a terminal: the workspace's file, its storage folder's, a pasted one. One not there (an
  // agent names og.png, it's site/og.png): the workspace's one file of that name or tail; none or several: null, no card
  const fileLists = useRef(new Map<string, { at: number; list: Promise<FileList | null> }>()) // a workspace's files, a minute: one listing for many hovers
  const filesOf = (ws: string, within = 60_000) => {
    const c = fileLists.current.get(ws)
    if (c && Date.now() - c.at < within) return c.list
    const list = api.call<FileList>('files', { ws }).catch(() => null)
    fileLists.current.set(ws, { at: Date.now(), list })
    return list
  }
  // a name not where the terminal's folder says (hover's and ⌘-click's alike): the worktree's one file of that name
  // (a list read a while ago, then again: one the agent just made), else its storage folder's newest ($LAKI_STORAGE_FOLDER,
  // where agents keep their screenshots; artifactList's order). Two in the worktree: neither
  const findNamed = async (w: WorkspaceView, rel: string): Promise<{ path: string; storage?: true } | undefined> => {
    const named = (f: string) => f === rel || f.endsWith(`/${rel}`)
    let hits = (await filesOf(w.id))?.files.filter(named) ?? []
    if (!hits.length) hits = (await filesOf(w.id, 3000))?.files.filter(named) ?? []
    if (hits.length) return hits.length === 1 ? { path: hits[0] } : undefined
    const kept = w.storage ? (await api.call<{ path: string }[]>('artifactList', { ws: w.id }).catch(() => [])).find(f => named(f.path))?.path : undefined
    return kept ? { path: kept, storage: true } : undefined
  }
  // a hovered file of the tab's workspace or its storage folder (one not there: the workspace's file of that name),
  // fileRead's answer's `what` (a picture's data URL, a text's); null: no card; undefined: not one of the workspace's
  const peekFile = (id: string, path: string, what: 'image' | 'text'): Promise<PeekText | undefined | null> | undefined => {
    const w = view?.workspaces.find(x => x.id === byId(id)?.workspace)
    const read = (storage: boolean, p = path) => api.call<{ image?: string; text?: string; size?: number }>('fileRead', { ws: w!.id, path: p, storage }).then(r => (what === 'text' ? peekText(r.text, r.size) : r.image)) // U165: a big text's start
    if (w && path.startsWith(`${w.path}/`))
      return read(false).catch(async e => {
        if (!/ENOENT|no such file/i.test(String(e?.message ?? e))) throw e // a real failure is said, not hidden
        const f = await findNamed(w, path.slice(w.path.length + 1))
        return f ? read(!!f.storage, f.path) : null
      })
    if (w?.storage && path.startsWith(`${w.storage}/`)) return read(true)
  }
  // a Markdown file's card: the workspace's and its storage folder's only (anywhere else on this Mac: no card)
  const peekDoc = (id: string) => (path: string) => peekFile(id, path, 'text') ?? Promise.resolve(null)
  const peekImage = (id: string) => (path: string) => {
    const mine = peekFile(id, path, 'image') as Promise<string | undefined | null> | undefined
    if (mine) return mine
    const w = view?.workspaces.find(x => x.id === byId(id)?.workspace)
    if (w?.host) return Promise.reject(new Error('Not a file of this workspace')) // a full path on its host: not this Mac's
    // anywhere on this Mac: a scratchpad's, /tmp's; refused (remote access, a daemon before API 151): a pasted one's
    return api.call<{ image?: string }>('imageRead', { path }).then(
      r => r.image,
      e => api.call<string>('aiImage', { path }).catch(() => Promise.reject(e)), // neither: imageRead's why
    )
  }
  const openPath = async (tab: string, path: string) => {
    const w = view?.workspaces.find(x => x.id === byId(tab)?.workspace)
    if (!w) return
    const rel = path.startsWith(`${w.path}/`) ? path.slice(w.path.length + 1).replace(/\/+$/, '') : ''
    const how = w.host || !bridge?.openPath ? (rel ? { rel } : 'none') : await bridge.openPath(path, w.path)
    if (typeof how === 'object') panelApi(w).preview(how.rel)
    else if (how === 'missing') {
      const f = rel ? await findNamed(w, rel) : undefined
      if (f) openFile({ ws: w.id, path: f.path, ...(f.storage && { storage: true }) })
      else toast(`Not there: ${path}`)
    }
  }
  // a file path in a terminal's text, clicked: a file of the workspace in Laki's preview at its line, or your editor
  // (Settings › Terminal's fileClick; other: ⌥ held with ⌘, the other one); any other path as a file:// link's
  const openCode = (tab: string) => (path: string, line: number | undefined, other: boolean) => {
    const w = view?.workspaces.find(x => x.id === byId(tab)?.workspace)
    const rel = w && path.startsWith(`${w.path}/`) ? path.slice(w.path.length + 1) : ''
    if (!w || !rel) return void openPath(tab, path)
    if ((settings.fileClick === 'editor') !== other) return void call('openIn', { ws: w.id, app: 'editor', file: rel }).catch(() => {})
    panelApi(w).preview(rel, line)
  }
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => done('Copied'), fail)
  // the agent skills installed with other text than this Laki's (Settings › Agent skill: an update of Laki changed
  // it, an edit, half a folder): a bar with Update, read as it connects and on the window's focus (a minute apart);
  // not one another Laki set up (foreign: Update there would point it here). Not now: until the app starts again
  const [oldSkills, setOldSkills] = useState<SkillInfo[]>([])
  const [hung, setHung] = useState<'no' | 'yes' | 'waited'>('no') // main's pings: the daemon isn't answering; Wait hides the bar until it answers and stops again
  useEffect(() => void (bridge?.onDaemonHung?.(h => setHung(was => (!h ? 'no' : was === 'waited' ? 'waited' : 'yes'))), notifyBlocked(toast)), []) // notifyBlocked: macOS shows none of Laki's notifications
  const [troubleSeen, setTroubleSeen] = useState(0) // R6: the trouble bar's ×: until another error (by its time: a restarted daemon counts from 1 again)
  // the daemon restarted, terminals kept (shutdown keep): the stale bar's and the trouble bar's; the app's own way when it isn't asked as you
  const restartDaemon = () => api.call('shutdown', { keep: true }).catch((e: Error) => (bridge?.restartDaemon && /who's calling/.test(e.message) ? bridge.restartDaemon().then(ok => ok || Promise.reject(e)) : Promise.reject(e)))
  const skillsAt = useRef(0)
  const skillsLater = useRef(false)
  const stale = (rows: SkillInfo[]) => setOldSkills(skillsLater.current ? [] : rows.filter(r => r.state === 'outdated' && !r.foreign))
  useEffect(() => {
    if (!connected) return
    const check = () => {
      if (skillsLater.current || Date.now() - skillsAt.current < 60_000) return
      skillsAt.current = Date.now()
      api.call<SkillInfo[]>('skills').then(stale, () => {})
    }
    check()
    window.addEventListener('focus', check)
    return () => window.removeEventListener('focus', check)
  }, [connected])
  // one after another: each answer is the rows after its write (at once, the last could be read before another's);
  // the bar goes as it starts (a second click does nothing), and comes back with what's left
  const updateSkills = () => {
    const todo = oldSkills
    const names = [...new Set(todo.map(r => r.name))].join(', ')
    setOldSkills([])
    return todo
      .reduce((p, r) => p.then(() => api.call<SkillInfo[]>('skillSet', { agent: r.agent, on: true, skill: r.skill })), Promise.resolve<SkillInfo[]>([]))
      .then(rows => (stale(rows), done(`Updated Laki's skill in ${names}`)), e => (fail(e), api.call<SkillInfo[]>('skills').then(stale, () => {})))
  }
  // a tab's whole terminal as text, the scrollback too (an older daemon's: the bottom of its screen)
  const copyTab = (t: TabView) =>
    void api.call<string>('screen', { target: t.id, all: true }).then(text => {
      if (!text.trim()) return toast(`Nothing in ${t.name} to copy`)
      const n = text.split('\n').length
      return navigator.clipboard.writeText(text).then(() => done(`Copied ${t.name}: ${n} line${n === 1 ? '' : 's'}`), fail)
    }, fail)
  const tunnelApi = (w: WorkspaceView): TunnelApi => ({
    check: () => api.call<Cloudflared>('cloudflared', { ws: w.id }),
    start: (port, mails, hours, host) => api.call('tunnelStart', { ws: w.id, port, mails, hours, host }),
    stop: port => api.call('tunnelStop', { ws: w.id, port }),
    open: openExternal,
    copy,
    name: w.name || w.id,
    settings: () => setDialog({ section: 'tunnels' }),
  })
  const settings = view?.settings ?? {}
  const specsOn = specsOnIn(settings) // Settings › General › Pages: on unless turned off
  const flowsOn = flowsOnIn(settings) // the same
  // Achievements (achievements.ts): each earned once, as you do it, into settings.achievements (got: when). sent: the
  // last one written, shown and built on until the view has it, so an unlock, a ✕ and Turn off in a row keep each
  // other. Off: none earned, no trophy, no toast
  // ponytail: the whole object is written, so two windows earning in the same instant can lose one; a daemon method if it matters.
  // Only this window's calls count: the new-workspace and AI windows (NewWindow.tsx) earn nothing
  const sent = useRef<AchievementsKept | null>(null)
  if (sent.current && JSON.stringify(sent.current) === JSON.stringify(settings.achievements ?? {})) sent.current = null
  const achKept: AchievementsKept = sent.current ?? settings.achievements ?? {}
  const achRef = useRef(achKept)
  achRef.current = achKept
  const [unlocked, setUnlocked] = useState<string[]>([]) // the unlock toast's, newest last
  const unlockTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const unlockAt = useRef(0)
  const toastAt = useRef(0)
  const toasts = useRef(true)
  const [achMore, setAchMore] = useState(0)
  const achSet = (o: AchievementsKept) => {
    const next = (sent.current = achRef.current = { ...achRef.current, ...o })
    return api.call('settingsSet', { achievements: next }).catch(e => {
      if (sent.current === next) sent.current = null // the view's again: a failed unlock can be earned again
      throw e
    })
  }
  const earn = (id: string) => {
    const a = achRef.current
    if (!viewRef.current || a.off || a.got?.[id] || a.hidden?.includes(id)) return // no view yet: its settings unknown, written over; hidden: doesn't unlock
    achSet({ got: { ...a.got, [id]: Date.now() } }).catch(() => {})
    const fresh = Date.now() - unlockAt.current > 1500 // one action's unlocks together, not the last toast's too
    unlockAt.current = Date.now()
    // U2: a toast every ACH_QUIET at most; the ones between count on the trophy (+n) until its page is opened
    if (fresh && (toasts.current = Date.now() - toastAt.current >= ACH_QUIET)) toastAt.current = Date.now()
    if (!toasts.current) return setAchMore(n => n + 1)
    setUnlocked(u => (fresh ? [id] : [...u, id]))
    clearTimeout(unlockTimer.current)
    unlockTimer.current = setTimeout(() => setUnlocked([]), 6000)
  }
  const earnRef = useRef(earn)
  earnRef.current = earn
  useEffect(() => api.onCall((method, params, r) => void (achRef.current.off || earnedBy(method, params, r).forEach(id => earnRef.current(id)))), []) // off (a new install's): no bookkeeping per call
  // the view's numbers and values that moved since the last view (the first, and the first after a reconnect: where
  // they start, nothing earned; a new daemon's view, an update's migrations, isn't something you did)
  const ups = useRef<Record<string, number | string>>(undefined)
  useEffect(() => void (connected || (ups.current = undefined)), [connected])
  useEffect(() => {
    if (!view || achKept.off) return
    const now = upsOf(view)
    if (ups.current) wentUp(ups.current, now).forEach(earn)
    ups.current = now
  }, [view])
  useEffect(() => void (dialog && pageEarns(typeof dialog === 'string' ? dialog : settingsOf(dialog) ? 'settings' : Object.keys(dialog)[0]).forEach(earn)), [dialog])
  useEffect(() => void (find && earn('filter')), [!!find])
  useEffect(() => void (dialog === 'achievements' && setAchMore(0)), [dialog])
  // Changes or the Simulator on screen, once it wasn't: not the panel as it was left when Laki started
  const onTab = panelShown && ws ? panelTab : ''
  const tabWas = useRef<string>(undefined)
  useEffect(() => {
    if (!view) return
    const id = ({ changes: 'changes', device: 'simTab' } as Record<string, string>)[onTab]
    if (id && tabWas.current !== undefined && tabWas.current !== onTab) earn(id)
    tabWas.current = onTab
  }, [onTab, !view])
  useEffect(() => void bridge?.onEarn?.(id => earnRef.current(id)), []) // main's: the global hotkey, a bubble's click
  // Laki AI's extension chats (studioChats, Laki AI on): where you left off, in Settings › Extensions and a new
  // extension's page, again a moment after an ai event
  const [studioChats, setStudioChats] = useState<StudioChat[]>([])
  const studioOn = aiOn(settings)
  useEffect(() => {
    if (!studioOn || !connected) return
    let t: ReturnType<typeof setTimeout> | undefined
    const chats = () => void api.call<StudioChat[]>('studioChats').then(setStudioChats, () => {})
    chats()
    const off = api.on(m => {
      if (m.ev === 'ai' && (m.chat || m.delta)) t ??= setTimeout(() => ((t = undefined), chats()), 1500) // not a streamed partial (A7)
    })
    return () => (off(), clearTimeout(t))
  }, [studioOn, connected])
  const pickKey = unshift(settings.pickerKey ?? PICKER_KEY) // the element picker's hotkey ('' none)
  const kb = keyMap(settings.keys) // Settings › Keys': the keys of App's own actions in use ('' none)
  const kh = (id: KeyId) => keyShow(kb[id]) || undefined // as a menu's hint
  tipKeys.map = kb // keyTip's, for tooltips outside App
  const kt = keyTip // a tooltip with its keys, drawn as keycaps (ui.tsx tipText)
  const hotkey = !view ? null : settings.hotkeyOn !== false ? settings.hotkey ?? HOTKEY : '' // the global hotkey (main's globalShortcut; '' none; null: no settings yet)
  const [held, setHeld] = useState({ open: false, shot: false, quick: false, tell: false, talk: false }) // main took the keys (Help shows only those)
  useEffect(() => void (hotkey !== null && bridge?.hotkey?.(hotkey).then(open => setHeld(h => ({ ...h, open })))), [hotkey])
  const shotKey = !view ? null : settings.shotAsk !== false && aiOn(settings) ? settings.shotKey ?? SHOT_KEY : false // Screenshot to Laki AI's (false: off)
  useEffect(() => void (shotKey !== null && bridge?.shotKey?.(shotKey).then(shot => setHeld(h => ({ ...h, shot })))), [shotKey])
  const quickKey = !view ? null : settings.quickOn === true ? settings.quickKey ?? QUICK_KEY : '' // Q1: the quick bar's ('' none: off until turned on)
  useEffect(() => void (quickKey !== null && bridge?.quickKey?.(quickKey).then(quick => setHeld(h => ({ ...h, quick })))), [quickKey])
  // Allow / Deny the newest ask from any app ('' none: off until turned on, Settings › General)
  const allowKey = !view ? null : settings.allowOn === true ? settings.allowKey ?? ANSWER_KEYS.allow.key : ''
  const denyKey = !view ? null : settings.denyOn === true ? settings.denyKey ?? ANSWER_KEYS.deny.key : ''
  useEffect(() => void (allowKey !== null && bridge?.answerKey?.('allow', allowKey)), [allowKey])
  useEffect(() => void (denyKey !== null && bridge?.answerKey?.('deny', denyKey)), [denyKey])
  const tellKey = !view ? null : settings.tellOn === true ? settings.tellKey ?? TELL_KEY : '' // Q7: show and tell's ('' none: off until turned on)
  useEffect(() => void (tellKey !== null && bridge?.tellKey?.(tellKey).then(tell => setHeld(h => ({ ...h, tell })))), [tellKey])
  const talkKey = !view ? null : talkOn ? settings.talkKey ?? TALK_KEY : '' // Q2: the talk key ('' none: off until turned on, the cloud engine only)
  useEffect(() => void (talkKey !== null && bridge?.talkKey?.(talkKey).then(talk => setHeld(h => ({ ...h, talk })))), [talkKey])
  const updateAuto = !view ? null : settings.updateCheck !== false // Settings' Check for updates (null: no settings yet)
  const updateDelay = settings.updateDelay ?? 0 // and its Update delay, days
  const outProxy = settings.outProxy ?? '' // Settings › General › Outbound proxy: the update check's too
  useEffect(() => void (updateAuto !== null && bridge?.updateAuto?.(updateAuto, updateDelay, outProxy)), [updateAuto, updateDelay, outProxy])
  // main's update.ts: a newer release stays in the status bar until you update (every check says so, a restart too);
  // a version a scheduled check found also toasts, once each (main's update.json). Its notes and Download: Settings
  const [upd, setUpd] = useState<UpdateState | null>(null)
  // U13: What's new, once a version: the notes (loaded only then) since settings' seenVersion when it's another, the
  // versions skipped too (newsSince); none for it (a build between releases): nothing shown
  const [news, setNews] = useState<News>(NO_NEWS)
  const seenV = view?.settings.seenVersion
  useEffect(() => {
    if (seenV === undefined || seenV === appVersion) return setNews(NO_NEWS)
    let on = true
    void releaseNotes().then(t => on && setNews(newsSince(t, seenV, appVersion)))
    return () => void (on = false)
  }, [seenV])
  const newsSeen = () => (setNews(NO_NEWS), void said(api.call('settingsSet', { seenVersion: appVersion })))
  // Update when idle (the daemon's view.updateIdle, so it outlives this window: Settings › Updates, an agent's laki
  // update --when-idle): the release looked for and downloaded, installed once no agent works or asks (the agent that
  // asked aside: its turn goes on, the daemon outlives the app), then, in the new app, the older daemon restarted once
  // none does at all (tabs resume). Nothing to update: it's turned off, saying why
  const idleAsk = view?.updateIdle
  const idleGo = useRef('') // what was done for this ask already (a step each, not again on every view)
  useEffect(() => {
    if (!idleAsk || !upd || !bridge?.update) return
    const busy = (but?: string) => view!.tabs.some(t => t.id !== but && (t.status === 'running' || t.status === 'waiting') && (t.kind === 'agent' || !!t.runs))
    const once = (step: string, go: () => unknown) => idleGo.current !== `${idleAsk.at}:${step}` && ((idleGo.current = `${idleAsk.at}:${step}`), void go())
    const off = (why: string) => once('off', () => (toast(why), api.call('updateIdle', { on: false })))
    if (upd.status === 'checking' || upd.status === 'downloading') return
    if (upd.status === 'ready') return void (!busy(idleAsk.by) && once('install', () => bridge!.update!('install')))
    if (upd.latest && upd.status === 'available') return void (upd.install && upd.latest.feed ? once('download', () => bridge!.update!('download')) : off("Laki can't update itself here: Settings › General › Updates opens the release's page"))
    // an error from before this ask (an earlier check's): looked again first; one from a step of its own stops it
    if (upd.status === 'error') return void (idleGo.current.startsWith(`${idleAsk.at}:`) ? off(`Update when idle stopped: ${upd.error}`) : once('check', () => bridge!.update!('check')))
    if ((upd.checked ?? 0) < idleAsk.at && !upd.latest) return void once('check', () => bridge!.update!('check')) // looked for since it was asked
    if (staleDaemon(view!)) return void (!busy() && once('daemon', () => api.call('shutdown', { keep: true }))) // the new app: main starts the new daemon; keep (R6): the pty host's terminals go on
    off(upd.held ? `Laki ${upd.held.version} waits for your update delay` : 'Laki is up to date')
  }, [idleAsk, upd, view])
  useEffect(() => {
    void bridge?.update?.('state').then(x => setUpd(s => s ?? x)) // an event that came first is newer
    return bridge?.onUpdate?.(s => (setUpd(s), void (s.found && (s.replaced ? toast(`Laki was updated to ${s.replaced}`, () => void bridge!.update!('install'), 'Restart') : s.latest && toast(`Laki ${s.latest.version} is out`, () => setDialog({ section: 'general', spot: 'Updates' }), "See what's new")))))
  }, [])
  // a rail of kinds (Slack's) beside a list of the one picked; a phone keeps the one drawer
  const rail = !narrow && !bare
  const railWords = settings.railLabels === true // its own setting (unset: off): words under its icons, or icons only (narrower)
  const railW = railWords ? 68 : 52
  const railIn = rail && settings.railAutoHide !== true // Hide the rail: over the page, out of the layout (Chrome.tsx RailAuto)
  const sideKind: RailKind = rail ? railKind : 'projects' // a phone's drawer, or no rail: one width
  const sideW = sideWs[sideKind] ?? SIDE
  const setSideW = (w: number) => setSideWs(m => ({ ...m, [sideKind]: w }))
  // the start-up snapshot (snapshot.ts): the app's main window keeps its layout on pagehide and every minute; drawn
  // dimmed in place of the splash as it starts again (5 s at most, then the splash)
  const snapUi = useRef<() => void>(() => {})
  snapUi.current = () => {
    const v = viewRef.current
    if (!bridge || !v) return
    try {
      localStorage.setItem(SNAP_KEY, JSON.stringify(snapshotOf(veiled(v), { sideW, panelW, panelOpen, rail: railKind, railOn: rail, ws: ws?.id, tab: tab?.id })))
    } catch {}
  }
  useEffect(() => {
    if (!bridge) return
    const keep = () => snapUi.current()
    const i = setInterval(keep, 60_000)
    addEventListener('pagehide', keep)
    return () => (clearInterval(i), removeEventListener('pagehide', keep))
  }, [])
  const [snap] = useState(() => {
    try {
      return bridge ? snapOf(localStorage.getItem(SNAP_KEY)) : undefined
    } catch {
      return undefined
    }
  })
  const [snapLate, setSnapLate] = useState(false)
  useEffect(() => void (snap && !view && setTimeout(() => setSnapLate(true), 5000)), [])
  const fromSnap = useRef(false)
  const isTerm = (w: WorkspaceView) => !!w.term || rawKind(w) === 'shells' // a terminal: closed, not deleted
  useEffect(() => void (railOf(railKind) !== railKind && setRailKind('projects')), [railKind, settings.railShells, settings.railBrowsers])
  // the full review (settings.fullReview, FullReview.tsx): the tab bar's first tab while a git workspace has changes
  // (its stat) or an open PR (someone else's under review: no changes of its own, it opens on the PR's; only once its
  // stat is in, so a stopped codespace, never scanned, isn't woken); shown or not per workspace (a session's tab picked
  // leaves it), and the stat and PR head it last showed: its dot, files changed or the PR pushed since
  const [reviewing, setReviewing] = useState<Record<string, boolean>>({})
  const [reviewSeen, setReviewSeen] = useState<Record<string, string>>({})
  const statKey = ws?.stat ? JSON.stringify([ws.stat, (ws.prLinked || !ws.stat.files) && ws.pr?.head]) : '' // FullReview reads again as it moves; the PR's head only where it opens on the PR's diff
  const reviewTab = !!ws && settings.fullReview !== false && git && !!ws.stat && (!!ws.stat.files || ws.pr?.state === 'OPEN') && ws.browser === undefined && !isTerm(ws) && !ws.archived
  const reviewOn = reviewTab && !!reviewing[ws!.id]
  const [reviewTight, setReviewTight] = useState(false) // U6: FullReview's diff had under 480px: the side panel is away until you leave the tab
  useEffect(() => void (reviewOn || setReviewTight(false)), [reviewOn])
  const panelKept = useKept(panelShown && !(reviewOn && reviewTight) && !!ws, 160) // the side panel's close: drawn a moment more as it slides out (styles.css data-leaving)
  const openReview = () => ws && setReviewing(m => ({ ...m, [ws.id]: true }))
  // the Review tab's Next (shared/nextStep.ts reviewQueue): another workspace's Review tab, from its bar (⌘⏎) or ⌘K
  const reviewGo = (w: Pick<WorkspaceView, 'id'>) => (setDialog(null), setReviewing(m => ({ ...m, [w.id]: true })), setWsId(w.id))
  useEffect(() => void (reviewOn && ws && setReviewSeen(m => (m[ws.id] === statKey ? m : { ...m, [ws.id]: statKey }))), [reviewOn, ws?.id, statKey])
  const lastIn = useRef<Partial<Record<RailKind, string>>>({}) // each kind's last workspace: its rail button goes back there
  useEffect(() => {
    if (!ws || !project) return
    const k = railOf(project.kind)
    lastIn.current[k] = ws.id
    setRailKind(k) // picked anywhere (⌘J, the palette, a link, a new one): its kind's list shows it
  }, [ws?.id, project?.id])
  const railTo = (k: RailKind) => pageMorph(() => railGo(k))
  const railGo = (k: RailKind) => {
    setRailKind(k)
    setDialog(null) // a page over the main area gives way, as a row's click does
    const to = railPick(k, live, order, lastIn.current[k], kindOf)
    if (!to) shownWs.current = null // none of its kind: its empty view (Body), not the one shown till now
    setWsId(to ?? '')
    termFocus()
  }
  // U126: a click on a terminal's row, its tab or the rail's Terminal: the keyboard goes to it, shown already or not (Term
  // takes it only as it comes to the front); not with a dialog, a menu or a field open meanwhile, nor on a phone
  const termFocus = () => {
    if (narrow) return
    requestAnimationFrame(() => {
      const t = viewRef.current?.tabs.find(x => x.id === shownTab.current)
      const at = document.activeElement
      if (t?.kind === 'shell' && !document.querySelector('.overlay, .menu, .settings-page') && !(at?.matches('input, textarea, [contenteditable="true"]') && !at.closest('.xterm'))) xterms.get(t.id)?.focus()
    })
  }
  useEffect(() => void requestAnimationFrame(fit), [theme, settings.uiFont, settings.sideLook?.labels, settings.fun, settings.videoButton, settings.timerButton, settings.statusBar, sideOpen, !!view, rail]) // a new font, a button more or less (the rail takes two): measured again
  const tracked = Object.keys(USAGE_AGENTS) // the status bar's plan limits
  // a plan limit past settings.usageAt as Usage.tsx reads them: a toast, and a notification unless you're looking (or
  // notify is off); once per window per reset (laki.limitsTold), told or not as it crosses (seen: each window's last %)
  // ponytail: only while the app is open with the ring on screen; the daemon doesn't watch usage on its own
  const limitsSeen = useRef<Record<string, number>>({})
  const limits = (rows: AgentUsage[]) => {
    const s = viewRef.current?.settings
    const told = load<Record<string, number>>('laki.limitsTold', {})
    const { hits, seen } = limitsCrossed(rows, s?.usageAt ?? USAGE_AT, limitsSeen.current, told)
    limitsSeen.current = seen
    if (!hits.length || s?.notifyOn?.usage === false) return rows
    hits.forEach(h => (told[h.id] = h.w.resets ?? 0))
    store('laki.limitsTold', told)
    const says = hits.map(h => limitText(h, rows))
    if (s?.notify !== false && !document.hasFocus()) says.forEach(t => notify('Plan limit', t, '', () => {}, s?.notifySound))
    toast(says.join('; '))
    return rows
  }
  // ⌘E's: the project's own (Open in's last pick for its folder), else Settings' (the daemon's openIn 'editor' alike)
  const editorOf = (pid?: string) => (pid && settings.editors?.[pid]) || settings.editor || 'cursor'
  const projectOf = (where: Where) => where.project ?? view?.workspaces.find(x => x.id === where.ws)?.project
  const editor = editorOf(project?.id)
  const targets: AppInfo[] = [...apps.filter(a => !a.browser), ...(settings.editorCmd?.trim() ? [{ id: 'custom', name: 'Custom command' }] : [])]
  const editorName = targets.find(a => a.id === editor && a.id !== 'custom')?.name ?? 'editor'
  const openIn = (app: string, where: Where = { ws: ws?.id }) => {
    call('openIn', { ...where, app }).catch(() => {})
    // an editor picked for a project's folder is ⌘E's there from now on (a file's pick is just for it; Settings › Open
    // in keeps the default, and each project's)
    const pid = where.file || where.widget ? undefined : projectOf(where)
    if (pid && EDITOR_IDS.includes(app) && app !== editorOf(pid)) call('settingsSet', { editors: { ...settings.editors, [pid]: app } }).catch(() => {})
  }
  // Open in: every app, ⌘E's first
  const openInItems = (where: Where = { ws: ws?.id }): MenuItem[] =>
    (ed =>
      [...targets]
        .sort((a, b) => Number(b.id === ed) - Number(a.id === ed))
        .map(a => ({ label: a.name, icon: appIcon(a.id), hint: a.id === ed && !where.file ? '⌘E' : undefined, run: () => openIn(a.id, where) })))(editorOf(projectOf(where)))
  // typed into an agent's prompt, unsent: the focused one if it's this workspace's, else its first live one; then its
  // pane gets the keys
  // F14: Always allow in this project (the ask bar's, the Reader's): its command or path as a rule of the project's, as
  // you edit it, then this ask answered Allow
  const alwaysAllow = async (t: TabView) => {
    const p = view?.projects.find(x => x.id === view.workspaces.find(w => w.id === t.workspace)?.project)
    const a = t.ask
    const first = a?.options[0]
    if (!p || !a?.tool || !first) return
    const pattern = await askText(`Always allow ${a.tool} in ${p.name}?`, { text: a.tool === 'Bash' ? 'Any agent here running a command that starts with this (or matches its *) is allowed without asking. Never a risky command (rm -rf, sudo, a force push…), one chained with ; && | or one outside the worktree. Edit or remove it in Settings › the project.' : 'Any agent here doing this to a path that matches it (* and ** as in a glob) is allowed without asking, inside the worktree only. Edit or remove it in Settings › the project.', value: ruleFrom(a), ok: 'Always allow' })
    if (!pattern?.trim()) return
    await call('projectSet', { id: p.id, allow: [...(p.allow ?? []), { tool: a.tool, pattern: pattern.trim(), addedAt: Date.now() }] })
    await (allowTap(first.label), call('answer', { tab: t.id, n: first.n, label: first.label })).catch(() => {}) // allowTap: the trackpad taps (haptic.ts)
  }
  // P3: Edit layout (⌘K, Settings › Extensions): Widgets.tsx' store while it's on, Done or Esc ends it (a resize's Esc
  // its own)
  const [layoutOn, setLayoutOn] = useState(false)
  const widgetsNow = useRef<WidgetView[]>([])
  useEffect(() => {
    if (!layoutOn) return
    setLayoutEdit(layoutEditor(() => widgetsNow.current, (id, o) => call('widgetSet', { id, ...o })))
    const k = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('.ext-resizing') && (e.preventDefault(), e.stopPropagation(), setLayoutOn(false))
    window.addEventListener('keydown', k, true)
    return () => (window.removeEventListener('keydown', k, true), setLayoutEdit(null))
  }, [layoutOn])
  const editLayout = (on: boolean) => (on && setDialog(null), setLayoutOn(on))
  // repoSheet: widgetsOf's, below; called only in handlers
  const {
    extCfg,
  } = extCfgOf({
    call, copy, dialog, done, editLayout, openInItems, openMenu, repoSheet: (...a: Parameters<typeof repoSheet>) =>
    repoSheet(...a), setDialog, setStudioChats, settings, studioChats, studioOn, toast, view,
  })
  const fontSize = settings.fontSize ?? FONT_SIZE // Settings' size: every tab's, less its own zoom
  useEffect(() => termScrollback(settings.scrollback), [settings.scrollback]) // C18
  // ⌘± zoom the tab with the keyboard (laki.zoom: each tab's points over Settings' size; ⌘0 back to it), a page its own
  // size (below)
  const [zooms, setZooms] = useState<Record<string, number>>(() => (z => (z && typeof z === 'object' && !Array.isArray(z) ? z : {}))(load<unknown>('laki.zoom', {})) as Record<string, number>)
  useEffect(() => void localStorage.setItem('laki.zoom', JSON.stringify(zooms)), [zooms])
  const sizeOf = (id: string) => Math.min(32, Math.max(8, fontSize + (Number(zooms[id]) || 0)))
  const zoom = (d: number) => {
    if (pageKey && document.querySelector('.main > .settings-page')) return zoomPage(d) // a page over the terminals
    if (!tab || dialog) return // a page or dialog over the terminals: not the tab you'd see grow
    const size = d ? Math.min(32, Math.max(8, sizeOf(tab.id) + d)) : fontSize
    if (size === sizeOf(tab.id)) return // as big or as small as it goes, or at Settings' size already
    const { [tab.id]: _, ...rest } = zooms
    setZooms(size === fontSize ? rest : { ...rest, [tab.id]: size - fontSize })
    toast(size === fontSize ? `${tab.name}: Settings' size, ${fontSize}` : `${tab.name}: text ${size} (⌘0: back to ${fontSize})`, undefined, undefined, true)
  }
  const tabIds = view?.tabs.map(t => t.id).join() // closed tabs' zooms go
  useEffect(() => void (view && setZooms(z => (Object.keys(z).every(id => view.tabs.some(t => t.id === id)) ? z : Object.fromEntries(Object.entries(z).filter(([id]) => view.tabs.some(t => t.id === id)))))), [tabIds])
  // Appearance's Pages size: Settings, Help and the list pages, over the terminal font's size they follow
  const pageZoom = PAGE_ZOOMS.includes(settings.pageZoom as number) ? settings.pageZoom! : 1
  const { pageKey, own, zoomPage } = usePageZoom(dialog, toast)

  // the sidebar's order: projects, and workspaces and seps within their project, dragged
  const rows = useRowDrag(d => {
    if (d.kind === 'project') return void call('reorder', { projects: moveId(view!.projects.map(p => p.id), d) })
    const p = view!.projects.find(p => p.seps?.some(x => x.id === d.id) || live.some(w => w.id === d.id && w.project === p.id))
    if (!p) return
    const ids = rowsOf(p, view!.workspaces).map(x => x.id) // archived ones too: a restore keeps its place
    // a folded sep takes the workspaces it hides along, up to the next sep
    const at = ids.indexOf(d.id)
    const next = ids.findIndex((x, i) => i > at && !!p.seps?.some(s => s.id === x))
    const many = d.kind === 'ws' && picked.length > 1 && picked.includes(d.id) ? ids.filter(x => picked.includes(x)) : [] // the picked ones of this project, as one
    const moved = many.length > 1 ? moveIds(ids, many, d) : moveId(ids, d, folded.includes(d.id) ? (next < 0 ? ids.length : next) - at : 1)
    call('reorder', { workspaces: moved })
    // a workspace moved within a sorted group: its sort puts it back, so say why it didn't move
    const groupOf = (l: string[]) => l.slice(0, l.indexOf(d.id)).findLast(x => p.seps?.some(s => s.id === x)) ?? ''
    const g = groupOf(ids)
    const sort = p.seps?.find(s => s.id === g)?.sort ?? p.sort ?? 'manual'
    if (!p.seps?.some(s => s.id === d.id) && sort !== 'manual' && g === groupOf(moved)) toast(`Sorted ${SORTS.find(x => x[0] === sort)![1].toLowerCase()}: the ${g ? 'group' : 'project'}'s ⋯ › Sort workspaces › As dragged keeps the order you drag`)
    if (d.into && folded.includes(d.target)) fold(d.target) // dropped into a folded group: it opens, to show it there
  })
  // Sort workspaces: a project's (unset: as dragged), or a group's (unset: the project's, its own way named)
  const SORTS: [WsSort, string][] = [['manual', 'As dragged'], ['created', 'Newest first'], ['activity', 'Last active first'], ['name', 'By name']]
  const sortItems = (cur: WsSort | undefined, pick: (s: WsSort | undefined) => void, inherit?: WsSort): MenuItem[] => [
    {
      label: 'Sort workspaces',
      icon: 'sort',
      hint: cur ? SORTS.find(x => x[0] === cur)![1].toLowerCase() : inherit ? 'like the project' : undefined,
      items: [
        ...(inherit ? [{ label: `Like the project (${SORTS.find(x => x[0] === inherit)![1].toLowerCase()})`, icon: 'sort', hint: cur ? undefined : ON, run: () => pick(undefined) } as MenuItem] : []),
        ...SORTS.map(([k, label]) => ({ label, icon: 'sort', hint: (cur ?? (inherit ? undefined : 'manual')) === k ? ON : undefined, run: () => pick(k) }) as MenuItem),
      ],
    },
  ]

  // the foot's timer button: a new one, for a length
  const startMenu = (): MenuItem[] => [
    { head: 'Start a timer' },
    ...MINUTES.map(m => ({ label: span(m * 60000), icon: 'timer', run: () => addTimer(m * 60000) }) as MenuItem),
    { label: 'Other length, a message or a command…', icon: 'pencil', key: 'o', run: () => setDialog('timer') },
    { label: 'Important timer…', icon: 'alertCircle', key: 'i', tip: 'As it ends, a card at the bottom right over every app, until you close it', run: () => setDialog('importantTimer') },
    null,
    { label: 'Stopwatch', icon: 'clock', key: 's', run: () => setWatches(l => [...l, { id: Math.random().toString(36).slice(2, 10), ms: 0, from: Date.now() }]) },
  ]


  // right click on a tab (or a pane header: one session)
  // Reader view (Reader.tsx): a claude or codex tab as its chat; a phone opens them so, else the terminal
  const readerOn = settings.reader !== false
  const inReader = (id: string) => (t => t?.preset === 'acp' || (readerOn && readable(t) && (readMode[id] ?? (narrow ? 'reader' : 'term')) === 'reader'))(view?.tabs.find(t => t.id === id)) // an ACP agent's tab has no terminal to show
  const setRead = (id: string, m: 'reader' | 'term') => setReadMode(o => ({ ...o, [id]: m }))
  // U79: a step's dot where no Reader of its tab is drawn (the Board, a tab with its terminal shown): to that tab, as its
  // Reader, the words in its box (its draft, after what's there)
  const stepNow = useRef<(d: { tab: string; text: string }) => void>(undefined)
  stepNow.current = d => {
    const t = view?.tabs.find(x => x.id === d.tab)
    if (!t) return
    if (readable(t)) setRead(t.id, 'reader')
    selectTab({ id: t.id, workspace: t.workspace }) // shown, whether its Reader was drawn (a kept pane) or not
    if (!readersUp.has(d.tab)) draftAppend(t.id, d.text, (id, x) => api.call('tabDraft', { tab: id, ...(x !== undefined && { text: x }) })).catch(fail) // a drawn one puts the words in its box itself
  }
  useEffect(() => (f => (addEventListener('laki-step-ask', f), () => removeEventListener('laki-step-ask', f)))((e: Event) => stepNow.current?.((e as CustomEvent<{ tab: string; text: string }>).detail)), [])
  // U2: Terminal | Reader, in the pane's header (split panes) or the tab bar (one pane): never over the terminal's lines
  const readSwitch = (id?: string) =>
    id && readerOn && readable(byId(id)) && byId(id)?.preset !== 'acp' ? (
      <div className="reader-switch capsule nodrag" role="group" aria-label="Show it as">
        <button className={inReader(id) ? '' : 'on'} aria-pressed={!inReader(id)} onClick={() => setRead(id, 'term')}>Terminal</button>
        <button className={inReader(id) ? 'on' : ''} aria-pressed={inReader(id)} onClick={() => setRead(id, 'reader')}>Reader</button>
      </div>
    ) : null
  const onePane = !group || tabsOf(group).length < 2
  // F6: a shell block's command into a new shell tab of the workspace, typed and not run: the tab shows, ⏎ there
  // runs it (several lines: one paste, typeInto waits for the new shell's bracketed paste). same (⌥-click): into its
  // last shell tab at its prompt (one running a program would take it as that program's keys), a new one when none
  // to (U355): the workspace or tab the message links to before the block, never the one open behind the chat
  const runIn = async (workspace: string | undefined, text: string, same?: boolean, to?: RunTo) => {
    const at = runWhere(to ? linkedWs(viewRef.current, to.ws) : viewRef.current?.workspaces.find(w => w.id === workspace), viewRef.current?.tabs ?? [], to?.tab, same)
    if ('gone' in at) return void toast(`${to?.ws ?? 'The workspace'} isn't open any more: nothing was typed`)
    const sh = at.tab ?? (await call<TabView>('tabNew', { ws: at.ws, preset: 'shell' }).catch(() => null))
    if (!sh) return
    await call('send', { target: sh.id, text, enter: false }).catch(() => {})
    selectTab(sh)
    return true
  }
  const runName = (to: RunTo) => (w => (w && !w.archived ? wsName(w) : undefined))(linkedWs(viewRef.current, to.ws))
  // Laki AI's and a bot's chats (a page, the floating chat): the workspace open now, the page closed to show its tab
  const chatRun: RunIn = { run: (text, same, to) => void runIn(ws?.id, text, same, to).then(ok => ok && setDialog(null)), name: runName, here: !!ws }
  const readerApi: ReaderApi = {
    next: sent => nextNeed(sent), // Send and next (nextNeed is made further down)
    nextKey: kh('sendNext'),
    inserts: t => extInserts({ ws: t.workspace, tab: t.id }), // U347
    repo: ws => projOf(view?.workspaces.find(w => w.id === ws))?.ghRepo, // #10: an answer's #812 links to it
    ...(hasCap(view, 'link.pin') && { pinLink: (t: TabView, url: string, title: string) => void call('linkPin', { ws: t.workspace, url, title }).then(() => toast('Pinned to its Links (Info)'), (e: Error) => toast(e.message)) }),
    dismiss: tab => call('failDismiss', { tab }),
    showAgain: (tab, id) =>
      api.call<Omit<ShowItem, 'key' | 'run'> & { gone?: string[] }>('showAgain', { id, tab }).then(({ gone, ...w }) => (setShows(q => showNow(q, { ...w, run: '', key: Date.now() + Math.random() })), gone?.length && toast(`Not there any more: ${gone.join(', ')}`)), fail),
    draft: (tab, text) => api.call('tabDraft', { tab, text: text && maskSecrets(text) }), // a pasted secret kept masked (secretHint)
    setMode: (tab, mode) => call('tabMode', { tab, mode }),
    read: (tab, v, limit) => api.call('chatRead', { tab, v, ...(limit && { limit }), think: true, tail: true }), onChat: (tab, f) => api.on(m => m.ev === 'chat' && m.tab === tab && f()), // A5: told as it grows
    keys: (tab, data) => void said(api.call('input', { tab, data })), // ←/→ between its questions
    bgOutput: (tab, id) => api.call('bgOutput', { tab, id }), step: (tab, id) => api.call('chatStep', { tab, id }),
    appCall: (tab, id, name, args) => api.call('mcpAppCall', { tab, id, name, arguments: args }),
    send: (tab, text, files) => call('send', { target: tab, text, whenIdle: true, steer: true, ...(files?.length && { attached: files }) }), // C12: the pictures it kept, its turn's
    ...(hasCap(view, 'artifact.pick') && { artifacts: (t: TabView) => (view?.workspaces.find(w => w.id === t.workspace)?.host ? Promise.reject(new Error("Its agent runs on another machine: the artifacts on this Mac aren't there")) : api.call<ArtPick[]>('artifactPick', { ws: t.workspace })) }), // its box's Artifacts…: paths in the message, on this Mac
    run: (t, text, same, to) => runIn(t.workspace, text, same, to), runName,
    local: t => !viewRef.current?.workspaces.find(w => w.id === t.workspace)?.host,
    mentions: t => mentionsOf(viewRef.current, t.workspace), // @ in its box: your other workspaces, your projects
    complete: t => ({ ...completeOf(viewRef.current, { ws: t.workspace, files: true, agent: t.preset }), key: t.id, mentions: () => mentionsOf(viewRef.current, t.workspace) }), // U173
    proof: t => (p => (p?.tab === t.id ? p : undefined))(view?.workspaces.find(w => w.id === t.workspace)?.proof), // the Proof card: its last checked turn's
    openProof: (t, path) => openFile({ ws: t.workspace, path, storage: true }),
    prove: hasCap(view, 'test.prove'),
    proofImage: (t, path) => call<{ image?: string }>('fileRead', { ws: t.workspace, path, storage: true }).then(r => r.image),
    files: t => (w => (w ? api.call<FileList>('files', { ws: w.id }).then(r => ({ files: r.files, root: w.path, at: w.paths?.[0] })) : Promise.resolve({ files: [] })))(view?.workspaces.find(x => x.id === t.workspace)), // #8: its answers' paths
    openAt: (t, path, line, editor) => (w => w && (p => (editor ? panelApi(w).openFile(p) : panelApi(w).preview(p, line)))(path.startsWith(`${w.path}/`) ? path.slice(w.path.length + 1) : path))(view?.workspaces.find(x => x.id === t.workspace)), // an absolute one inside it (Glob's): as the panel reads it
    peek: (t, path, kind) => (w => (w ? (kind === 'img' ? peekImage : peekDoc)(t.id)(path.startsWith('/') ? path : `${w.path}/${path}`) : Promise.resolve(null)))(view?.workspaces.find(x => x.id === t.workspace)), // U165: a file's hover card
    drag: bridge?.dragOut && ((t, path) => (w => w?.path && !w.host && bridge!.dragOut!(`${w.path}/${path}`, w.path))(view?.workspaces.find(x => x.id === t.workspace))),
    spend: hasCap(view, 'ws.spend') ? t => call<SpendView>('wsSpend', { ws: t.workspace }) : undefined,
    ...(hasCap(view, 'spend.time') && { turnTime: (t: TabView) => call<SpendView>('wsSpend', { ws: t.workspace, tab: t.id, last: true }).then(r => r.time) }), ...(hasCap(view, 'context.excise') && { coldTrim: (t: TabView) => (t.preset === 'claude' && t.resumeId && !view?.workspaces.find(w => w.id === t.workspace)?.host ? { tabs: [{ id: t.id, name: t.name }], list: tab => call<{ heavy: Heavy[] }>('contextExcise', { tab }), fork: (tab, ids) => call<{ tab: string }>('contextExcise', { tab, ids }).then(r => (carryDraft(tab, r.tab, readerApi.draft), selectTab({ id: r.tab, workspace: t.workspace }))) } : undefined) }), ...(hasCap(view, 'handover.fresh') && { freshSession: (t: TabView) => call<{ tab: string }>('tabHandover', { tab: t.id, fresh: true }).then(r => (carryDraft(t.id, r.tab, readerApi.draft), selectTab({ id: r.tab, workspace: t.workspace }))) }), // a turn card's Time line; C4's Trim and fork, New session
    ...(hasCap(view, 'second.opinion') && { opinionAreas: hasCap(view, 'opinion.areas'), opinion: (t: TabView, rest?: boolean, areas?: string[]) => api.call('secondOpinion', { ws: t.workspace, rest, areas, agent: opinionAgent(view?.presets ?? [], view?.tabs ?? [], t.workspace) }), ...(hasCap(view, 'opinion.kept') && { opinionLast: (t: TabView, sent?: number[]) => api.call('opinionLast', { ws: t.workspace, ...(sent && { sent }) }) }) }), // a turn card's Second opinion (Opinion.tsx), its last one kept
    turnChips: (t, marks) => <TurnChips marks={marks} widgets={view?.widgets ?? []} open={m => setDialog({ widget: m.widget, turn: { tab: t.id, at: m.at }, back: dialog })} />,
    shelf: t => view?.stash?.[t.workspace], // C59
    forward: (t, text, at) => forward(t.id, text, at),
    composer: t => <ComposerMarks widgets={view?.widgets ?? []} ws={t.workspace} api={widgetApi} />, // C13: the extensions over its prompt box
    ...(!view?.managed?.allowRules && { alwaysAllow: t => void alwaysAllow(t).catch(() => {}) }),
    ...(aiOn(view?.settings) && hasCap(view, 'ask.explain') && { explain: tab => call('askExplain', { tab }) }), // a command ask's ?: Laki AI's words for it
    ...(aiOn(view?.settings) && hasCap(view, 'prompt.improve') && { improve: true as const }), // ✨ in its box: Improve my prompt
    answer: (tab, n, label, say, note) => (allowTap(label), call('answer', { tab, n, label, ...(say && { say }), ...(note && { note }) }).then(() => true, () => false)), // note: C48; say: No, and say why; label: a menu changed meanwhile (the next of several questions) isn't answered by it (call's toast says so)
    review: () => ((turnNext.on = true), window.dispatchEvent(new CustomEvent('laki-scope', { detail: 'turn' })), showPanel('changes')), // Changes open already: the event; else turnNext as it mounts
    turnFiles: t => api.call<{ diff?: string }>('turnDiff', { tab: t.id }).then(r => r.diff ?? ''), turnFile: (t, path) => ((turnNext.on = true), window.dispatchEvent(new CustomEvent('laki-scope', { detail: 'turn' })), changesFileGo(t.workspace, path), showPanel('changes')), // U136
    undo: t => void import('./turnAsk').then(m => m.undoTurn(call, done, t)),
  }
  // F1: a kept turn's menu (TurnStrip): its diff in Changes, the files back to before it, a workspace from it
  const turnApi = (ws: string): TurnApi => ({
    list: tab => api.call<TurnKept[]>('turnList', { tab }),
    show: t => ((turnNext.on = true), (turnNext.n = t.n), window.dispatchEvent(new CustomEvent('laki-scope', { detail: 'turn' })), window.dispatchEvent(new CustomEvent('laki-turn', { detail: t.n })), showPanel('changes')),
    rewind: t => import('./turnAsk').then(m => m.rewindTurn(call, done, ws, t)),
    fork: t => void call<WorkspaceView>('turnFork', { ws, n: t.n }).then(w => showNew(w.id), () => {}),
  })
  // a kept pane's (ui.tsx Kept) terminal, Reader and turns call the latest render's, never the one it was kept from
  // C64: a terminal's localhost link: the Browser page that has it already, else a new one
  const inLaki = (uri: string) => (w => void (w ? (showNew(w.id), setDialog(null)) : quickRef.current('browsers', uri)))(pageOf(view?.workspaces.filter(w => !w.archived) ?? [], uri))
  const paneNow = useRef({ inLaki, openPath, openCode, selectionTo, peekImage, peekDoc, readerApi, turnApi })
  paneNow.current = { inLaki, openPath, openCode, selectionTo, peekImage, peekDoc, readerApi, turnApi }
  const readerLive = useMemo(() => new Proxy({} as ReaderApi, { get: (_, k) => (paneNow.current.readerApi as Record<string | symbol, unknown>)[k] }), [])
  const turnLive = (ws: string) => new Proxy({} as TurnApi, { get: (_, k) => (paneNow.current.turnApi(ws) as Record<string | symbol, unknown>)[k] })
  // what a pane's body and foot draw from (Panes' deps): its tab, its workspace, the settings and state they read
  const workerParentIds = useMemo(() => new Set(live.map(w => w.fromTab).filter((x): x is string => !!x)), [live])
  const paneDeps = (id: string) => (t => [t, t ? wsById.get(t.workspace) : undefined, t && view?.stash?.[t.workspace], settings, view?.presets, view?.widgets, view?.managed, view?.caps, view?.api, theme, dialog, reviewOn, readerOn, readMode[id], narrow, finds[id], zooms[id], fontSize, floated.includes(id), id === tab?.id, transparent(), noBar, full, checkHid, hookHid, timers.some(x => x.then === 'send' && x.tab === id) ? timers : null, workerParentIds.has(id) ? JSON.stringify(workerAsks(id)) : '', t?.kind === 'agent' ? JSON.stringify(wsTasks(view?.schedules, wsById.get(t.workspace))) : '',
    t?.kind === 'agent' && t.status === 'idle' ? workspacePulse(view?.tabs ?? [], t.workspace, id).map(x => `${x.id} ${x.status} ${x.name} ${x.last ?? ''}`).join('\n') : '' /* U38: the Reader's line */])(tabById.get(id)) // its scheduled tasks' pill (SchedStrip)
  const restore = (id: string) => call('wsRestore', { id }).then(() => showNew(id))
  const newWs = (projectId?: string, init?: Partial<NewWsParams>) => {
    setNewFor(projectId)
    setNewInit(init) // a sep's place, or none: not the one the page was opened with before
    setDialog('new')
  }

  // the native folder picker, then straight to a workspace in that project (the web dev renderer has
  // no picker: it gets the typed-path dialog)
  const openProject = async () => {
    if (!bridge) return setDialog('project')
    const path = await bridge.pickFolder()
    if (!path) return
    const p = await addProject(call, path).catch(() => null) // the toast says why
    if (p) newWs(p.id)
  }
  // Browsers workspaces opened since the app started: their pages stay loaded (hidden) as you move between them
  const [browsed, setBrowsed] = useState<string[]>([])
  useEffect(() => {
    if (ws?.browser !== undefined && !browsed.includes(ws.id)) setBrowsed(b => [...b, ws.id])
  }, [ws?.id])
  // Settings › Resources' Stop on a browser: the pages you aren't on unloaded (each loads again as you open it)
  const wsNow = useRef(ws?.id)
  wsNow.current = ws?.id
  useEffect(() => {
    const f = (e: Event) => (e as CustomEvent).detail === 'browsers' && setBrowsed(b => b.filter(id => id === wsNow.current))
    window.addEventListener('laki-stop', f)
    return () => window.removeEventListener('laki-stop', f)
  }, [])
  // Settings › Resources' memory budget (shared/browserBudget.ts): over it, the oldest hidden page nothing holds is unloaded,
  // the way Stop does; opening it loads its saved address. budgetSaid: why nothing could be, for that page
  const guests = useRef(new Map<string, number>())
  // a Browsers page's sound (main's browser-audio): its sidebar row's speaker, a click mutes it or not (main's browser-mute).
  // A muted one keeps it till unmuted, heard or not. ponytail: a page unloaded while heard keeps it till a click
  const [sound, setSound] = useState<Record<string, 'on' | 'muted'>>({})
  const soundSet = (ws: string, to?: 'on' | 'muted') => setSound(({ [ws]: _, ...rest }) => (to ? { ...rest, [ws]: to } : rest))
  useEffect(() => {
    bridge?.onBrowserAudio?.((id, on) => {
      const ws = [...guests.current].find(([, g]) => g === id)?.[0]
      if (ws) setSound(({ [ws]: was, ...rest }) => (was === 'muted' ? { ...rest, [ws]: was } : on ? { ...rest, [ws]: 'on' } : rest))
    })
  }, [])
  const muteWs = (ws: string) => {
    const id = guests.current.get(ws)
    if (!id || !bridge?.browserMute) return soundSet(ws)
    bridge.browserMute(id, sound[ws] !== 'muted').then(r => soundSet(ws, r?.muted ? 'muted' : r?.on ? 'on' : undefined), () => {})
  }
  const usedAt = useRef(new Map<string, number>())
  const budgetSaid = useRef('')
  useEffect(() => {
    if (ws?.browser !== undefined) usedAt.current.set(ws.id, Date.now())
  }, [ws?.id])
  const browserBudget = view?.settings.browserBudget ?? 0
  useEffect(() => {
    budgetSaid.current = ''
    if (!browserBudget || !bridge?.browserMem || !bridge.browserGuard) return
    let busy = false
    let on = true
    const step = async () => {
      if (busy) return
      busy = true
      const r = await unloadStep({ budgetMb: browserBudget, guests: guests.current, used: usedAt.current, current: () => wsNow.current, mem: bridge!.browserMem!, guard: bridge!.browserGuard! }).catch(() => null)
      busy = false
      if (!on) return
      if (r?.unload) setBrowsed(b => b.filter(id => id !== r.unload))
      const name = (id: string) => (w => (w ? wsName(w) : id))(viewRef.current?.workspaces.find(w => w.id === id))
      budgetSaid.current = r?.over && !r.unload ? `Over budget, nothing to unload: ${r.held.map(h => `${name(h.ws)} ${h.why}`).join('; ') || 'the pages left are the ones you used last'}` : ''
    }
    const t = setInterval(() => void step(), 15000)
    return () => ((on = false), clearInterval(t))
  }, [browserBudget])
  // a page's address and title: the workspace's (its sidebar name), once it settles
  const pageTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  const pageSeen = (id: string, url: string, title: string) => {
    clearTimeout(pageTimers.current[id])
    pageTimers.current[id] = setTimeout(() => void api.call('wsSet', { id, browser: url, ...(title.trim() && { name: title, auto: true }) }) /* auto: not over a name you gave it */.catch(() => {}), 400)
  }
  // Get started (panels.tsx Onboarding): shown once as Laki opens (seen), its steps done by hand (done) or by
  // themselves (onboardDone, kept as they happen); off: Don't show again, and no bar at the sidebar's foot
  const [onboard, setOnboard] = useState<{ done: string[]; seen?: boolean; off?: boolean }>(() => load('laki.onboard', { done: [] }))
  useEffect(() => store('laki.onboard', onboard), [onboard])
  const [seenSecs, setSeenSecs] = useState<string[]>([]) // Settings' sections opened since the app started
  const onboardDone = new Set([
    ...onboard.done,
    ...(view?.projects.some(p => !p.kind) ? ['project'] : []),
    ...(view?.workspaces.some(w => !w.archived && !view.projects.find(p => p.id === w.project)?.kind) ? ['workspace'] : []),
    ...(seenSecs.length ? ['settings'] : []),
    ...['actions', 'templates', 'presets', 'remote'].filter(x => seenSecs.includes(x)),
    ...(view?.workspaces.some(w => w.codespace !== undefined) ? ['experimental'] : []), // a codespace made; else seen through Go (below)
    ...(view?.widgets?.some(w => w.on) ? ['widgets'] : []), // an extension turned on, not the section only looked at
    ...(view?.projects.some(p => p.kind) ? ['shell'] : []),
    ...(((panelShown && panelTab === 'changes') || reviewOn) && ws?.stat && (ws.stat.files > 0 || ws.stat.dirty > 0) ? ['changes'] : []), // U3: a diff looked at
  ])
  // U3: the loop's steps a call does: an answer, a ship or an archive (achievements off or on)
  useEffect(() => api.onCall(method => (id => id && setOnboard(o => (o.done.includes(id) ? o : { ...o, done: [...o.done, id] })))(method === 'answer' ? 'answer' : method === 'ship' || method === 'wsArchive' ? 'ship' : '')), [])
  const onboardKey = [...onboardDone].sort().join()
  useEffect(() => {
    if (view && onboardDone.size > onboard.done.length) setOnboard(o => ({ ...o, done: [...onboardDone] })) // kept: a project removed later doesn't undo it
  }, [onboardKey])
  // what Get started ticks (a project there, a workspace, Settings seen) its achievement has too, quietly (no toast: it
  // was done before): the two lists agree
  useEffect(() => {
    const a = achRef.current
    if (!view || a.off) return
    const ids = [...onboardDone].filter(id => !a.got?.[id] && !a.hidden?.includes(id) && ACHIEVEMENTS.some(x => x.id === id && x.group === 'Getting started')) // the same step in both: a project, a workspace, Settings
    if (ids.length) achSet({ got: { ...a.got, ...Object.fromEntries(ids.map(id => [id, Date.now()])) } }).catch(() => {})
  }, [onboardKey, !!view])
  // ⌘F: a diff's find bar (Diff.tsx DiffFind) when the pointer was last in one (Changes, the full review), or the full
  // review covers the terminals; else the terminal's
  const lastDown = useRef<Element | null>(null)
  useEffect(() => {
    const f = (e: PointerEvent) => void (lastDown.current = e.target as Element)
    window.addEventListener('pointerdown', f, true)
    return () => window.removeEventListener('pointerdown', f, true)
  }, [])
  // page: only a page's own text last clicked in (keydown.ts pageFind); has: whether there is one
  const findIn = (on?: 'page' | 'has') => {
    const last = lastDown.current?.closest?.<HTMLElement>('[data-find]')
    // C10: else the Reader the current tab shows (its chat's words), when the pointer was in none of them
    const reader = () => (tab && inReader(tab.id) ? (r => (r?.offsetParent ? r : null))(document.querySelector<HTMLElement>(`[data-reader="${CSS.escape(tab.id)}"] .reader-scroll[data-find]`)) : null)
    const host = last?.isConnected && last.offsetParent ? last : reviewOn ? document.querySelector<HTMLElement>('.full-review[data-find]') : reader()
    const to = on ? (host === last && host?.dataset.find === 'page' ? host : null) : host
    if (on !== 'has') to?.dispatchEvent(new Event('laki-find'))
    return !!to
  }
  // U3: Get started never opens by itself: its bar at the sidebar's foot (from the first launch) does, ⌘K, laki://onboard
  // the workflows a workspace's Run workflow › and ⌘K offer: again as a file changes (Workflows on). Once the first view
  // is in (the socket is open: Workflows are on before the settings come), and quietly: a list in the background
  const [flowItems, setFlowItems] = useState<WorkflowItem[]>([])
  useEffect(() => void (flowsOn && view ? api.call<WorkflowItem[]>('flowList', {}).then(l => setFlowItems(l.filter(f => f.source !== 'builtin')), () => {}) : setFlowItems([])), [flowsOn, !view, view?.flowFiles])
  // a page seen ticks its step: Scheduled tasks, Workflows, Settings opened at Experimental
  useEffect(() => {
    const id = schedulesOf(dialog) !== undefined ? 'schedules' : flowsOf(dialog) ? 'workflows' : dialog && typeof dialog === 'object' && 'spot' in dialog && dialog.spot === 'Cloud workspaces' ? 'experimental' : undefined
    if (id) setOnboard(o => (o.done.includes(id) ? o : { ...o, done: [...o.done, id] }))
  }, [dialog])
  // the sidebar's + › Terminal or Browser: a new one in the Terminals or Browsers project (the first makes it), selected
  // a page's link to a new tab (url; front: target=_blank, else a middle click, ⌘-click or its menu): one more, selected or not
  const quickNew = async (kind: 'shells' | 'browsers', url?: string, front = true, at?: { project: string; place?: string }) => {
    const w = await call<WorkspaceView>('quickNew', { kind, ...(url && { url }), ...at }).catch(() => null) // the toast says why
    if (w && front) (showNew(w.id), setDialog(null))
  }
  // U4: Welcome's Install or Sign in: a terminal with the command typed (not run), `; exit` after it, so it ends as the
  // command does; as it exits, it goes and Welcome is back (its checks run again as it shows)
  const [fixTab, setFixTab] = useState<{ tab: string; ws: string; seen?: boolean } | null>(null) // seen: its tab in the view once (the socket's view can lag the state call)
  const welcomeRun = (cmd: string) => termType(`${cmd}; exit`, undefined, (tab, ws) => setFixTab({ tab, ws }))
  // a terminal (a project's, else Terminals') with a command typed, not run (Welcome's; F6's Add a server…, Remove…: the
  // agent's own CLI changes its config, never Laki)
  const termType = async (cmd: string, project?: string, opened?: (tab: string, ws: string) => void) => {
    const w = await call<WorkspaceView>('quickNew', { kind: 'shells', ...(project && { project }) }).catch(() => null)
    if (!w) return
    for (let i = 0; i < 50; i++) {
      const t = (await api.call<View>('state').catch(() => null))?.tabs.find(x => x.workspace === w.id)
      if (t) {
        opened?.(t.id, w.id)
        await call('send', { target: t.id, text: cmd, enter: false }).catch(() => {})
        break
      }
      await new Promise(r => setTimeout(r, 100))
    }
    setDialog(null)
    showNew(w.id)
  }
  useEffect(() => {
    if (!fixTab || !view) return
    const t = view.tabs.find(x => x.id === fixTab.tab)
    if (t && t.status !== 'exited') return void (fixTab.seen || setFixTab({ ...fixTab, seen: true }))
    if (!t && !fixTab.seen) return // not in this view yet
    setFixTab(null)
    if (view.workspaces.some(w => w.id === fixTab.ws)) void call('wsRm', { id: fixTab.ws }).catch(() => {}) // a shell's tab goes as it exits: its terminal's workspace too
    setWsId(null)
    setRailKind('projects')
  }, [view, fixTab])
  const quickRef = useRef(quickNew)
  quickRef.current = quickNew
  useEffect(() => {
    // from: the page it came from: in front only from the one you see (U126: a page hidden behind a terminal opened over it)
    const shown = (from?: number) => from === undefined || [...document.querySelectorAll<HTMLElement & { getWebContentsId?: () => number }>('.browser-pane:not(.hidden) webview')].some(v => { try { return v.getWebContentsId?.() === from } catch { return false } })
    bridge?.onBrowserTab?.((url, front, from) => void quickRef.current('browsers', url, front && shown(from)))
    const browse = (e: Event) => void quickRef.current('browsers', String((e as CustomEvent).detail)) // X10: a server's page (RemoteServers.tsx)
    window.addEventListener('laki-browse', browse)
    return () => window.removeEventListener('laki-browse', browse)
  }, [])
  const newIn = (p: Project) => (p.kind === 'shells' || p.kind === 'browsers' ? quickNew(p.kind) : newWs(p.id)) // No project's: the page on it // a project head's +
  // a project's or group's +: a workspace, or a terminal in the project's own folder (API 107; before: a workspace at once)
  const termsOk = hasCap(view, 'project.terminal')
  const termIn = (p: Project, place?: string) => quickNew('shells', undefined, true, { project: p.id, ...(place && { place }) })
  const termWhere = (p: Project) => `in ${p.host ? `${p.host}:` : ''}${shortPath(p.path)}`
  const newWord = (p: Project) => (p.kind === 'shells' ? 'New terminal' : p.kind === 'browsers' ? 'New browser' : 'New workspace')

  // keys: capture phase, before xterm.js sees them (keydown.ts' onKey, set at the end once there's a view)
  const keys = useRef<(e: KeyboardEvent, force?: KeyId, fixed?: boolean) => void>(() => {})
  const cur = useRef<AppCtx>(null!) // the latest app: what a kept (memo'd) part's handlers call
  useEffect(() => {
    const f = (e: KeyboardEvent) => keys.current(e)
    bridge?.onBrowserKey?.(key => key === 'ctrl-up' ? void dispatchEvent(new KeyboardEvent('keyup', { key: 'Control' })) /* U301: ⌃Tab's walk from inside a page ends */ : key.startsWith('ws:') ? cur.current && menuGo(cur.current, key.slice(3)) : keys.current(new KeyboardEvent('keydown', { key, metaKey: true }), isKeyId(key) ? key : undefined, !isKeyId(key))) // a menu bar item's (an id, or a fixed key) or a Browsers page's, as if here
    // a trackpad's swipe: back or forward, as ⌘[ and ⌘], unless what's under the pointer takes it (a terminal, a page, a
    // box that scrolls sideways)
    bridge?.onSwipe?.(dir => {
      const { hist, historyOn, travel } = cur.current
      const el = [...document.querySelectorAll(':hover')].at(-1) ?? null
      const sideways = (e: Element | null): boolean => !!e && ((e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX)) || sideways(e.parentElement))
      if (historyOn && !el?.closest('.xterm, webview') && !sideways(el)) travel(hist.current.i + (dir === 'left' ? -1 : 1))
    })
    window.addEventListener('keydown', f, true)
    return () => window.removeEventListener('keydown', f, true)
  }, [])
  useEffect(() => void bridge?.keys?.(settings.keys ?? {}, settings.guestKeys !== false), [JSON.stringify(settings.keys ?? {}), settings.guestKeys]) // the menu bar's items show them
  useEffect(() => void bridge?.systemBar?.(settings.systemBar === true), [settings.systemBar]) // Linux: the title bar main makes at the next start

  // the actions, once: the ⋯ menus and the palette show the same ones
  const newTabIn = (w: WorkspaceView | null): Action[] => [
    { label: 'Shell', icon: 'terminal', hint: w?.id === ws?.id ? kh('newTab') : undefined, tip: 'A terminal in the workspace\'s folder', run: () => newTab('shell', undefined, w), cmd: () => newTab('shell', undefined, w, true) }, // cmd: ⌘-click or ⌘⏎, a tab of its own, never a split
    ...(view?.presets ?? []).filter(p => profileOn(settings, p)).map(p => ({ label: p.name, icon: 'agent', sub: p.agent === 'command' ? 'Command' : [AGENT_NAMES[p.agent], p.model].filter(Boolean).join(' · '), tip: `Starts ${p.name} in a new tab here (⌘-click: never in a split)`, run: () => newTab(p.name, undefined, w), cmd: () => newTab(p.name, undefined, w, true) }) as Action),
    { label: 'Command…', icon: 'terminal', tip: 'A tab that runs a command you type', run: () => (w && setWsId(w.id), setDialog('custom')) }, // the dialog is for the selected one
    // Recently closed: the tabs you closed here, newest first (ponytail: listed in the menu itself, no submenu)
    ...(w?.closed ?? []).map((c, i): Action => ({ label: `Reopen ${c.name}`, icon: 'undo', hint: i === 0 && w?.id === ws?.id ? kh('reopenTab') : undefined, sub: [c.kind === 'shell' ? 'Shell' : AGENT_NAMES[c.preset as Agent] ?? c.preset, ago(c.at)].filter(Boolean).join(' · '), tip: c.resumeId ? 'Back in a new tab, its chat resumed' : 'Back in a new tab', run: () => void reopenTab(w, i) })),
  ]
  const newTabActions = newTabIn(ws)
  // ⌘J and the Needs you list walk the same list (needsSorted): waiting first, the oldest first; then done, the newest
  // first, the stale ones last; the one after the tab in front (needNext: the card and row it's marked on)
  // U141: and the windows, bots and workflow runs that ask, after the tabs that wait (text.ts waitLine); a window only if this one has it to bring up, else ⌘J would stop there
  const waitsNow = () => (sorted => ({ sorted, line: waitLine(sorted, view ? popupWaits(view).filter(p => showHas(showQ, p.id)) : [], view && botsOn(settings) ? (view.bots ?? []).filter(b => b.state === 'asks') : [], flowsOn ? askingRuns : []) }))(needsSorted(needing.filter(t => order.some(w => w.id === t.workspace)), staleMin))
  // where you are in it: the window, the bot or the run that's open, else the tab (none in sight under a page: from the first)
  const waitNext = (from?: string) => (w => ({ ...w, next: nextIn(w.line, from ?? [showQ.up?.id, botsAt(dialog, view)?.bots, flowsOf(dialog)?.run, pageOver ? undefined : tab?.id].find(id => w.line.some(x => x.id === id))) }))(waitsNow())
  const needAfter = (from?: string) => (({ sorted, next }) => (next?.kind === 'tab' ? sorted.find(t => t.id === next.id) : undefined))(waitNext(from)) // the next one's tab: the sidebar's ring; none when it's no tab
  // sent: Send and next's, the tab just answered (the view hasn't seen it working yet): never back to it
  const nextNeed = (sent?: string) => {
    earn('jump')
    const n = waitNext(sent).next
    if (!n || n.id === sent) return toast(sent ? 'That was the last one' : 'Nothing needs you')
    if (n.kind === 'popup') return setShows(q => showPick(q, n.id))
    if (showQ.up) setShows(q => showAside(q, true)) // the window that's up waits on as a card, not over where you go (the next ⌘J would start from it again)
    if (n.kind !== 'tab') return setDialog(n.kind === 'bot' ? { bots: n.id } : { workflows: '', run: n.id })
    setDialog(null)
    selectTab(n.id)
  }
  // ⌘⇧A, the status bar's Artifacts › Show here: the strip of what its agents keep, over the status bar, or not
  const toggleArtifacts = () => (ws?.storage ? setGallery(g => (g === ws.id ? null : ws.id)) : toast('No artifacts here: its folder is made with its first agent'))
  // Send later: to one of the workspace's agents, or Laki AI (on); to: who it's for at first
  const canLater = !!ws && (aiOn(settings) || tabs.some(t => t.kind === 'agent' && t.status !== 'exited'))
  const sendLater = (to?: string, text?: string) => setDialog({ sendLater: ws?.id ?? '', ...(to && { to }), ...(text && { text }) })
  // Continue on phone (pwa.ts continueLink): while remote access is up, from this Mac's window only
  const phoneAt = (id: string, panel: string | undefined = panelShown ? panelTab : undefined) => (bridge && view?.remote?.url && !view.remote.down ? continueLink(view.remote.url, { ws: id, tab: tab?.workspace === id ? tab.id : undefined, panel }) : undefined)
  const wsActions: Action[] = !ws
    ? []
    : [
        ...(tab ? [{ label: 'Split right', icon: 'splitRight', tip: 'A new pane beside this one, in the same tab', run: () => split('right') } as Action, { label: 'Split down', icon: 'splitDown', tip: 'A new pane under this one, in the same tab', run: () => split('bottom') } as Action] : []),
        ...(ws.kind === 'worktree'
          ? [{ label: 'Fork workspace', icon: 'fork', key: 'f', tip: 'A new worktree with its files as they are now, uncommitted ones too, and its agent\'s chat forked', run: () => forkWs(ws) } as Action, { label: 'Archive workspace', icon: 'archive', key: 'a', tip: 'Removes its worktree, keeps the branch; restore it from the project\'s menu', run: () => archive(ws) } as Action]
          : []),
        ...(ws.kind === 'worktree' && hasCap(view, 'stack.fold') && view?.workspaces.some(x => x.parent === ws.id && !x.archived) ? [{ label: 'Fold the stack into this workspace…', icon: 'gitMerge', tip: 'The workspaces stacked on it: their commits onto its branch, their PRs closed, they archived; a conflict moves nothing', run: () => void foldStack(ws) } as Action] : []),
        ...(canLater ? [{ label: 'Send a message later…', icon: 'timer', key: 'l', hint: kh('later'), tip: 'Types a message into an agent at a time you pick, or once its turn ends', run: () => sendLater() } as Action] : []),
        // Save as a workflow (flowDraft): once one of its agents finished a turn; the Workflows editor opens on the draft, unsaved
        ...(flowsOn && hasCap(view, 'flow.draft') && (view?.tabs ?? []).some(t => t.workspace === ws.id && t.kind === 'agent' && (t.done || !!t.last))
          ? [{ label: 'Save as a workflow…', icon: 'flow', tip: 'A workflow from what happened here: its task, agent, checks, PR and CI, to change and save', run: () => void call<{ id: string; text: string }>('flowDraft', { ws: ws.id }).then(d => setDialog({ workflows: '', draft: { id: d.id, text: d.text } }), () => {}) } as Action]
          : []),
        ...(phoneAt(ws.id) ? [{ label: 'Continue on phone…', icon: 'phone', tip: 'A QR code that opens this workspace, its tab and panel on your phone, through remote access', run: () => setDialog({ phoneAt: phoneAt(ws.id)!, name: wsName(ws) }) } as Action] : []),
        { label: 'Rename workspace…', icon: 'pencil', key: 'r', tip: 'Its name in Laki; the branch and folder stay', run: () => setDialog({ renameWs: ws.id }) },
        ...(ws.browser === undefined ? [{ label: 'Copy path', icon: 'copy', key: 'c', hint: (ws.host ? `${ws.host}:` : '') + shortPath(ws.path), tip: (ws.host ? `${ws.host}:` : '') + ws.path, run: () => copy((ws.host ? `${ws.host}:` : '') + ws.path) } as Action] : []),
        ...(hasCap(view, 'link.pin') && !ws.host ? [{ label: 'Pin a link…', icon: 'pin', tip: 'A link kept first in its Links (Info): a dashboard, a preview deploy, a design', run: () => void askText('Pin a link', { text: 'An http(s) address: first in its Links, one click to open.', placeholder: 'https://…', ok: 'Pin' }).then(u => void (u?.trim() && call('linkPin', { ws: ws.id, url: u.trim() }).catch((e: Error) => toast(e.message)))) } as Action] : []),
        // a workspace made by hand joins an orchestrator's workers (wsLead), or leaves them: its lead's dock, Created by
        ...(hasCap(view, 'ws.lead') && !ws.archived
          ? ws.fromTab && view?.tabs.some(t => t.id === ws.fromTab)
            ? [{ label: 'Detach from its lead', icon: 'unlink', tip: 'Out of its lead\'s workers: your own workspace again', run: () => void call('wsLead', { ws: ws.id, lead: null }).then(() => toast('Detached from its lead'), (e: Error) => toast(e.message)) } as Action]
            : (leads => (leads.length ? [{ label: 'Make it a worker of…', icon: 'link', tip: "One of an agent tab's workers: in its dock, its asks there, Created by", run: () => void askPick('Make it a worker of…', { text: `${wsName(ws)} joins that agent's workers; its agent is told.`, ok: 'Make it a worker', options: leads }).then(lead => void (lead && call('wsLead', { ws: ws.id, lead }).then(() => toast('A worker now'), (e: Error) => toast(e.message)))) } as Action] : []))(
                (view?.tabs ?? [])
                  .filter(t => t.kind === 'agent' && t.workspace !== ws.id && live.some(w => w.id === t.workspace))
                  .sort((a, b) => +workerParentIds.has(b.id) - +workerParentIds.has(a.id))
                  .map(t => ({ value: t.id, label: `${t.alias ? `@${t.alias}` : t.name} · ${(w => (w ? wsName(w) : t.workspace))(live.find(w => w.id === t.workspace))}${(n => (n ? ` · ${n} worker${n > 1 ? 's' : ''}` : ''))(live.filter(w => w.fromTab === t.id).length)}` })),
              )
          : []),
        { label: ws.pinned ? 'Unpin workspace' : 'Pin workspace to top', icon: 'pin', tip: ws.pinned ? 'Back under its project' : 'In the sidebar\'s Pinned, above every project', run: () => call('wsSet', { id: ws.id, pinned: !ws.pinned }) },
        rmItem(ws) as Action,
      ]
  // fold a project's workspaces away, or back; ids of removed projects go
  const fold = (id: string) => setFolded(f => (f.includes(id) ? f.filter(x => x !== id) : [...f, id]).filter(x => x === 'needs' || view?.projects.some(p => p.id === x || x === `more:${p.id}` || p.seps?.some(s => s.id === x)))) // needs: the Needs you list; more:<project>: its long list shown whole (Show N more)
  // a workspace's actions and its PR's (WsActions.tsx); after fold: only functions, so nothing runs sooner or later
  const {
    allows, attachable, foldStack, ciLog, detachPr, flowMenu, flowsHere, groupMoves, infoOf, labelApi, laterCancel,
    laterChange, laterNow, neverPr, prAct, prFix, prMenu, refreshPR, runFlow, setAuto, shortBranch, workerAsks, gitOpAct, pullWs, gitOpItems, stuckItems,
  } = wsActionsOf({
    call, checking, copy, done, flowItems, flowsOn, fold, folded, gated, rawKind, setDialog, settings, tab, toast, view, viewNow: () => viewRef.current,
  })
  // App's side of extensions (AppWidgets.tsx), after fold as wsActionsOf: railColor and railColors are the rail's (below), read only in handlers
  const {
    cfgSheet, extInserts, extItems, extMenus, extOn, extRun, extWs, hereCtx, intoAgent, intoTab, keyText, openPort,
    repoSheet, widgetApi,
  } = widgetsOf({
    call, copy, dialog, done, extCfg, extN, fail, openFile, openMenu, quickNew, railColor: (...a: Parameters<typeof
    railColor>) => railColor(...a), railColors: settings.railColors ?? {}, goTab, inReader, setAiFloat, setDialog,
    setExtModal, setLink, setNote, settings, setWsId, showNew, tab, termType, toast, toolAsk, view, widgetSay, ws,
  })

  // Run ▾: the run script, the project's scripts and actions (RunMenu.tsx)
  const { runMenu, runScript } = runMenuOf({ ask, call, openPort, goTab, runDev, setDialog, settings, tab, toast, view, ws })
  // what the side panel and the full review call, an artifact's ways out (PanelApis.tsx); fileMenu: app's, below, called later
  const { artMenu, rmArts, rmOk, artPage, asFile, inBrowser, inViewer, panelApi, revealArt, reviewApi, sendPhone } = panelApisOf({
    base, call, copy, done, earn, extItems, fail, fileMenu: (...a: Parameters<typeof fileMenu>) => fileMenu(...a), intoAgent, movedFile, openFile, openMenu, selectTab,
    setArtView, setDialog, settings, simFloated, tabByWs, toast, view,
  })

  const pinning = pinAsk && !connected
  if (!view && snap && !snapLate && !pinning && !locked && !problem) return (fromSnap.current = true), <SnapSkeleton s={snap} railW={railW} />
  if (!view)
    return (
      <div className={`splash ${pinning || locked ? 'pinning' : ''}`}>
        {pinning ? <PinForm left={pinAsk.left} /> : locked && connected ? <UnlockForm pin={locked.pin} code={locked.code} /> : <Loading connected={connected} />}
        {problem && !connected && (bridge?.restartDaemon && /another copy of Laki/.test(problem) ? <StaleDaemon why={problem} restart={() => bridge!.restartDaemon!().then(ok => (ok ? api.retryNow() : Promise.reject(new Error("it didn't stop"))))} /> : <div className="splash-problem">{problem}{api.gaveUp && <button onClick={() => api.retryNow()}>Retry</button>}</div>)}
      </div>
    )

  setBadges(view.projects.filter(p => !p.kind), settings.projectBadges !== false) // #5: each project's badge letters, distinct across them (ui.tsx ProjectMark); Terminals' and Browsers' are icons
  // wsMenu: declared below (app's), called later
  const {
    achAll, achHidden, achN, AI_TIP, aiFab, aiNames, calOn, costsOn, ctxLook, ctxOn, deskOn, doStep, footButtons,
    histNav, label, labels, listOff, mark, noBar, notesOn, ownWidgets, pageBar, phoneItems, pinPlan, ports,
    portStop, portUp, radarKey, radarOf, railBar, railColor, railUp, samePlan, schedulesFor,
    shownWidgets, stepItem, stepOf, stepsOn, strip, stripBar, tabsAt, toAi, todosOn, toSettings, whereNow, wideBar,
    wsMore, wsTint, projTint,
  } = chromeOf({
    achKept, allows, archive, byId, call, dialog, dropOn, dropProps, fail, find, flowsOn, hist, historyOn, kh,
    kindOf, kt, live, narrow, needing, needsYou, openMenu, order, picking, pickKey, placeName, prAct, prFix, gitOpAct, gitOpItems,
    project, projOf, projWords, quickNew, radarHid, rail, railKind, railOf, railTo, railW, railWords, rawKind,
    runsSeen, goTab, setDialog, setPicking, setSideOpen, setStrip, settings, setWsId, showPanel, sideOpen,
    sideOpens, specsOn, startMenu, strips, tab, tabs, timers, tint, toast, travel, leaveSettings, video, view, watches, widgetApi,
    widgetsNow, ws, wsActions, wsHere, wsMenu: (...a: Parameters<typeof wsMenu>) => wsMenu(...a), wsTabMenu,
  })

  // what App's parts read (appCtx.ts), built after everything in it is
  const appBase: AppBase = {
    budgetSaid, pullWs, accountsOf, achAll, achHidden, achKept, achN, achRef, achSet, addTimer, aiDock, aiNames, allows, anchor, apps,
    archive, artMenu, rmArts, rmOk, artPage, artView, asFile, attachable, bgUrl, busyWith, byId, call, calOn, canLater, cfgSheet,
    checking, closePage, reopenPage, keptPages, closePreview, closeTabs, reopenTab, stopAllAsk, copy, copyTab, costsOn, ctxLook, ctxOn, deskOn, devRunning, devTab,
    dialog, dock, done, doStep, dropAgent, dropOn, dropProps, earn, editLayout, editor, editorName, editScripts, extCfg,
    extInserts, extItems, extMenus, extModal, extOn, extRun, extWs, fail, find, findIn, fitFoot, floated, floatTab,
    flowItems, flowMenu, flowsHere, flowsOn, fold, folded, fontSize, footButtons, forkWs, full, artAt, gallery, gated, git,
    going, group, groupMoves, groups, held, hereCtx, hist, histNav, historyOn, hotkey, quickKey, tellKey, talkKey, inBrowser, info, inReader,
    intoTab, inViewer, isTerm, kb, neverPr, keyText, kh, kindOf, kt, labels, laterCancel, laterChange, laterNow, layoutsOn, layoutWait,
    listOff, live, made, making, mark, markUnread, moveWs, narrow, needAfter, needing, needsYou, newFor, newImages,
    newIn, newInit, newTab, newTabActions, newWord, newWs, nextNeed, flipWs, notesOn, onboard, onboardDone, openFile, openIn,
    openInItems, openMenu, wsTabMenu, openPort, openProject, openReview, reviewGo, order, overlapsAt, own, ownWidgets, pageZoom, panelApi,
    panelHost, panelOpen, panelShown, panelKept, panelTab, panelW, peek, peekBox, peekStat, peekTimer, picked, picking, pickKey, pinned,
    pinPlan, placeName, notices, answerNotice, prAct, setAuto, previewed, prFix, gitOpAct, stuckItems, prMenu, project, projOf, quickNew, termType, radarKey, radarOf, rail, updateWs,
    railBar, railKind, railOf, rawKind, readerOn, readSwitch, onePane, refreshPR, reply, replyTo, restart, restore, revealArt, reviewOn,
    reviewSeen, reviewTab, ring, archiveLost, loseAsk, rmItem, rmRow, rmSome, rmWs, riskRows, several, roleTabs, rows, run, runFlow, runMenu, runScript, samePlan,
    schedulesFor, selectGroup, selectTab, goTab, goWs, sendLater, sendPhone, setAiFloat, setArtsIn, setArtView, setDialog, setExtModal,
    setFind, setFinds, setFolded, setGallery, setGroups, setMaking, setNewFor, setNewImages, setNewInit, setOnboard,
    setOverlapsAt, setPanelOpen, setPanelTab, setPanelW, setPeek, setPicked, setPicking, setRadarHid,
    setRead, setReply, setReveal, setRunsSeen, setSeenSecs, setSharing, setShows, setSideOpen, setStrip, setTimer,
    setTimers, settings, settingsKey, setVideo, setWatch, setWsId, sharing, shotKey, showInfo, showQ, showNew,
    shownWidgets, showPanel, sideOpen, sideW, sortedRows, lastAt, sortItems, specsOn, split, stale, staleMin, start, statKey,
    stepItem, stepOf, stepsOn, strip, tab, tabByWs, tabsAt, targets, termIn, termsOk, termWhere, timers, tint, toast,
    todosOn, toggleArtifacts, toggleFull, togglePanel, toSettings, touch, travel, leaveSettings, video, view, waits, watches,
    termFocus, whereNow, wideBar, widgetApi, ws, wsActions, phoneAt, wsAt, wsHere, wsMore, zoom, cur,
    AI_TIP, achMore, aiFab, aiFloat, behindMenu, branchFull, connected, fly, infoOf, limits, noBar, pageBar, portStop, portUp, ports, problem, readerApi, setBranchFull, shortBranch, toAi, tracked, tunnelApi, turnApi, upd,
    artsIn, browsed, checkHid, ciLog, closeFile, detachPr, finds, guests, sound, muteWs, hookHid, label, labelApi, pageSeen, paneDeps, paneNow, previewW, queueRemove, queueJoin, queueSave, readerLive, reviewApi, reviewTight, setCheckHid, setHookHid, setOpenFiles, setPreviewW, setReviewTight, setShownFile, sizeOf, theme, turnLive, welcomeRun, workerAsks, wsFiles,
    drag,
    alwaysAllow, glow, hung, keyOffer, locked, news, newsSeen, oldSkills, restartDaemon, setGlow, setHung, setKeyOffer, setLink, setOldSkills, setTroubleSeen, skillsLater, troubleSeen, updateSkills,
  }
  const parts = { ...appBase, ...menusOf(appBase), ...layoutOf(appBase) }
  const app: AppCtx = { ...parts, ...sideOf(parts) }
  cur.current = app
  const { wsMenu, fileMenu, applyLayout, peekCard } = app
  keys.current = (e, force, fixed) => onKey(app, e, force, fixed)
  menuTell(app)
  const statusBar = statusBarOf(app)
  return (
    <div style={{ ...(rail && { '--rail-w': `${railIn ? railW : 0}px`, '--rail-real': `${railW}px` }), ...(!(aiFab && (!aiDock || noBar)) && { '--fab-room': '0px' }) /* no button in the corner
      (minimized to the status bar, or off): no room kept for it */, '--side-w': `${sideW}px`, '--page-zoom': (fontSize / FONT_SIZE) * pageZoom, '--page-own': own, ...(projTint && { '--proj': `var(--tc-${projTint})` }) } as CSSProperties /* the
      list pages' size (styles.css), as Settings'; the open page's own
      */} className={`app ${sideOpen || railUp ? '' : 'side-closed'} ${rail ? 'rail-on' : ''} ${listOff || (railUp && !sideOpen) ? 'list-off' : ''} ${narrow ? 'narrow phone-bar-on' : ''} ${mid && sideOpen && !listOff && !strip ? 'side-float' : ''} ${sideMoved ? 'side-moved' : ''} ${bare ? 'bare' : ''} \
${bridge && /Mac/.test(navigator.userAgent) && !narrow ? 'electron' : ''} ${settings.dimPanes !== false ? 'dim-panes' : ''} ${full ? 'full' : ''} ${wideBar ? 'wide-status' : ''} ${strip ? `strip-${strip}` : ''} ${fromSnap.current ? 'from-snap' : ''} ${projTint ? 'proj-tint' : ''} ${bridge?.winBtn ? 'own-head' : ''} ${settings.sideRight && !narrow ? 'side-right' : ''}`} data-bleed={bleedOf(app, mid)} data-pad={settings.termPad} data-inset={settings.paneInset ? '' : undefined} data-glow={settings.edgeGlow === true && !narrow && waitsElsewhere(view, tab?.id, front) ? '' : undefined} data-hdr={hdrOn(settings.hdrGlow, matchMedia('(dynamic-range: high)').matches, matchMedia('(prefers-reduced-motion: reduce)').matches, matchMedia('(prefers-reduced-transparency: reduce)').matches) ? '' : undefined} {...(dz => dz && !narrow && !full && { 'data-design': settings.design, 'data-dz': dz })(designTraits(settings.design)) /* Appearance › Design: none on a phone or in full screen */}>
      {bare && <div className="bare-drag drag" aria-hidden="true" />}
      {bridge?.winBtn && <WinButtons /> /* Linux, Laki's own head: the window's buttons */}
      {railBar}
      {(sideOpen || video) && <Sidebar app={app} /> /* hidden, not gone, while a video plays */}
      {strip === 'left' && stripBar}
      {sideOpen && !listOff && !strip && (narrow || mid ? <div role="presentation" className="side-backdrop" onClick={() => setSideOpen(false)} /> : <SideHandle right={!!settings.sideRight} width={sideW} onWidth={setSideW} init={SIDE} at={(railIn ? railW : 0) + (settings.design === 'frosted' ? (railIn && bridge && /Mac/.test(navigator.userAgent) ? 16 : 8) : 0) /* its frame's padding (looks/ --f-gap), the Mac app's gap after the rail's card too */} />)}

      {narrow && !sideOpen && <div className="drawer-edge" aria-hidden="true" /> /* a swipe from the left edge opens the drawer (Phone.tsx) */}
      <main inert={narrow && sideOpen /* a phone's drawer over it */} className={`main ${wsTint ? 'ws-tint' : ''}`} data-ws-state={ws ? wsState(tabs, !!ws.setup) : undefined} style={wsTint ? ({ '--ws': `var(--tc-${wsTint})` } as CSSProperties) : undefined /* Extras › Tint with the workspace's color: styles.css' --ws */}>
        <RunCode.Provider value={dialog === 'ai' || botsOf(dialog) ? chatRun : undefined /* Laki AI's and a bot's pages only (a file's or a PR's Markdown: none); the Reader's own wins inside it */}>{mainOf(app)}</RunCode.Provider>
        {!wideBar && statusBar}
        {aiFab && (
          <>
            {aiFloat && (
              <AiFloat>
                <RunCode.Provider value={chatRun}>
                <Suspense fallback={null}>
                <AiPage compact view={view ?? undefined} settings={settings.ai ?? {}} workspaces={aiNames} onClose={() => setAiFloat(false)} context={whereNow} inserts={extInserts(hereCtx())} complete={aiCompleteOf(view, extWs(ws)?.project)} />
                </Suspense>
                </RunCode.Provider>
              </AiFloat>
            )}
            {!aiDock ? (
              <FabCorner key={ws?.id ?? ''} className={`ai-fab-wrap ${fly}`}>
                <button type="button" className={`ai-fab ${aiFloat ? 'on' : ''}`} aria-expanded={!!aiFloat} aria-label={aiFloat ? 'Close Laki AI' : 'Ask Laki AI'} data-tip={aiFloat ? 'Close (Esc)' : 'Ask Laki AI about what is on screen'} onClick={() => setAiFloat(o => !o)} onContextMenu={e => openMenu(e, [{ label: noBar ? 'Minimize' : 'Minimize to the status bar', icon: 'minimize', run: () => dock(true) }])}>
                  <Icon name={aiFloat ? 'x' : 'ai'} size={17} />
                </button>
                {!aiFloat && (
                  <button type="button" className="ai-fab-min" aria-label={noBar ? 'Minimize' : 'Minimize to the status bar'} data-tip={noBar ? 'Minimize: a small AI pill here' : 'Minimize to the status bar'} onClick={() => dock(true)}>
                    <Icon name="minus" size={10} />
                  </button>
                )}
              </FabCorner>
            ) : (
              noBar && ( // minimized with no status bar to hold it: a small pill in the button's corner, like the Terminal | Reader switch
                <FabCorner key={ws?.id ?? ''} className="ai-mini-wrap">
                  <button type="button" className={`ai-mini ${aiFloat ? 'on' : ''}`} aria-expanded={!!aiFloat} data-tip={`${aiFloat ? 'Close Laki AI (Esc)' : 'Ask Laki AI about what is on screen'} · right click: float the button again`} onClick={() => setAiFloat(o => !o)} onContextMenu={e => openMenu(e, [{ label: 'Float the button again', icon: 'popOut', run: () => dock(false) }])}>
                    <Icon name="ai" size={11} />
                    AI
                  </button>
                </FabCorner>
              )
            )}
          </>
        )}
      </main>
      {strip === 'right' && stripBar}
      {wideBar && statusBar}
      {narrow && (
        <PhoneBar
          items={phoneItems}
          quiet={{ until: view.dnd?.until, set: o => void api.call('dndSet', o).catch(fail) }}
          running={view.tabs.filter(t => t.kind === 'agent' && t.status === 'running').length}
          sent={bridge ? undefined : sentToPhone(live, (w, path) => artPage(w, path)) /* the phone's page: this Mac's window has its Artifacts */}
          onSent={x => (setWsId(x.ws), setArtAt({ ws: x.ws, path: x.path }))}
          // its talk button (Phone.tsx PhoneTalk): each live agent by its workspace's name (its tab's as an alias)
          talk={voiceRecords(settings.voice) ? { popups: (view.popups ?? []).filter(p => !p.hid).sort((a, b) => b.at - a.at), tabs: view.tabs.flatMap(t => (w => (t.kind === 'agent' && t.status !== 'exited' && w && !w.archived ? [{ tab: t.id, name: wsName(w), status: t.status, at: t.needAt, project: w.project, alias: t.name }] : []))(view.workspaces.find(x => x.id === t.workspace))), projects: view.projects.map(p => ({ id: p.id, name: p.name })),
            aiOn: aiOn(settings), bots: talkBots(view), aiWord: settings.voice?.aiWord, note: settings.voice?.routeNote, todo: settings.voice?.routeTodo, voiceNote: settings.voiceNote, speak: settings.voice?.speak === 'short' && !settings.recording && !view.dnd, front: ws ? tabByWs[ws.id] : undefined, flowsOn, runs: (view.flows ?? []).flatMap(r => (r.status === 'waiting' && r.wait && 'options' in r.wait && 'question' in r.wait ? [{ id: r.id, name: r.name, kind: r.wait.kind, ...(r.quick && { quick: true as const }), question: r.wait.question, options: r.wait.options }] : [])), open: openExternal, ...(liveOn(settings.voice, false) && { live: { cap: settings.voice?.maxUtteranceUsd } }) } : undefined}
        />
      )}

      {menu}
      <Tips />
      {peek && (w => w && peekCard(w))(live.find(w => w.id === peek.id))}
      <AskHost />
      <PageAsks />
      <VoiceBar />
      <SayRegion quiet={!!view?.dnd || settings.recording === true} view={settings.sayTools === 'on' && view ? recorded(view) : undefined} />
      {dropping && <div className="drop-overlay">Drop a folder to add it as a project</div>}
      {unlocked.length > 0 && (
        <button className={`ach-toast ${note ? 'up' : ''}` /* over a toast at the same time (an archive's Undo) */} aria-live="polite" onClick={() => (setUnlocked([]), setDialog('achievements'))}>
          <Icon name="trophy" size={14} />
          <span>
            Unlocked: <b>{ACHIEVEMENTS.find(a => a.id === unlocked.at(-1))?.title}</b>
            {unlocked.length > 1 && ` and ${unlocked.length - 1} more`}
          </span>
          <span className="muted small">{achN}/{achAll.length}</span>
        </button>
      )}
      <Outbox name={id => view.tabs.find(t => t.id === id)?.name ?? 'a tab'} inline={id => visible.includes(id) && inReader(id)} />
      <Toasts undoKey={isPlace(dialog)} toasts={notes} onHold={onHold} drop={id => setNotes(l => (id === undefined ? [] : l.filter(x => x.id !== id)))} Busy={<Glyph s="running" />} />
      <Dialogs app={app} />
    </div>
  )
}
