// The pages and dialogs over the workspace, as App's `dialog` (and the few states of their own: artView, overlapsAt,
// schedulesFor…) says: Pages, in the main area (Settings, Help, the AI page, the board, New workspace…), and Dialogs,
// over everything (Ship, Check overlaps, the timers', renames, a project's notes…). App renders them with what
// appCtx.ts says they read.
import { GateTime } from './GateTime'
import { linkOptions, nodeState, specMentions } from './nodeState'
import { accountSwitched } from './accountMove'
import { BRIEF } from '../../shared/brief'
import type { RaceFrom } from '../../daemon/raceBase'
import type { Call, ParamsOf } from '../../shared/api'
import { reviewFileGo } from './reviewFile'
import { type AppCtx, backWord, botsAt, botsOf, briefOf, type Dialog, extKey, extOf, flowsOf, notesOf, specsOf, wsName } from './appCtx'
import { briefsHere, useBriefs } from './briefs'
import { useDesktopSync } from './desktops'
import type { AccountsApi, SkillInfo } from './Settings'
import { FONT_SIZE } from './settingsBase'
import { allowTap, api, bridge, openExternal } from './api'
import { useBotAsks } from './botAsks'
import type { OwnWork } from '../../shared/types'
import { laterWords, NO_PROJECT, profileOn, type WsTrashed, AGENT_NAMES, type ChatHit, type OmniHit, type OmniKind, type Schedule, type AccountView, type Account, type WorkspaceView, aiOn, botsOn, prAllows, type ProjectConfig, type Doctor, type Resources, type ScriptRun, type LogLine, type CompactLogLine, type DiskTidyWhat, type DiskUsage, type MergedBranch, type KeptArts, type GateHeld, type Project, prIn, type SecretFound, type Sep, rowsOf, type TabView } from '../../shared/types'
import type { AgentUsage, UsageAi, UsageDay } from './Usage'
import type { ScoreDay } from '../../shared/scores'
import { ask, type MenuItem, Icon } from './ui'
import { type PanelTab, type Changes, type FileContent, FileFinder, type FileList, type TextFound, type TextFoundAll } from './SidePanel'
import { DigestCard, NoticeCard, ShownDialog, ShownPops } from './Shown'
import type { ShownHost } from './ShownBody'
import type { Artifact, ArtifactProps, ArtifactsBar as ArtifactsBarOf } from './Artifacts'
import { showAside, showDrop, showNow, showOpen, showPick, showTouched } from '../../shared/showQueue'
import { QR, SharePop } from './Tunnel'
import { ToolsDialog } from './WsTools'
import { phoneOn } from './PanelApis'
import { GitOpStrip, ReplyPop, moreOf, ScriptLogs, Logs, type Meme, NewWorkspace, Prompt, GroupEdit, Modal, TimerDialog, MessageManyDialog, RemindDialog, SendLaterDialog, ProjectNotes } from './panels'
import type * as Rare from './panelsRare'
import { LayoutBar, WidgetDialog, WidgetModal, WidgetPeek } from './Widgets'
import { DeskPage } from './Desk'
import { aiCompleteOf, completeOf, redrawn, withImages } from './PromptInput'
import { specPrompt, planTemplates } from '../../shared/plans'
import { AchievementsPage } from './Achievements'
import { reviewersKeep } from './shipPick'
import { spendGo } from './spendAt'
import { clock, nameOf, said, shipDone, youtubeEmbed, mergeActions, parseDuration, templatesFor } from './text'
import { migrationAsk, migrationWords, spanText, type Collision } from '../../shared/overlap'
import { Palette, paletteItems, settingItem } from './Palette'
import { KeyOverlay } from './KeyOverlay'
import { ShipSheet } from './Ship'
import { ChatSearch } from './ChatSearch'
import { readerJump } from './Reader'
import { giveDraftPic } from './drafts'
import { type ComponentType, lazy, type ReactNode, Suspense, useEffect, useState } from 'react'
import { Page, Boundary, cardMorph } from './ui'
import { hasCap } from '../../shared/caps'
import type { ArtBlocked } from '../../shared/artHosts'
import type { SpendView } from './Spend'
import { sentWords } from '../../shared/queueText'
// D9: Settings › Remote access › Activity's (one function: its effect loads once per open)
const remoteLog = () => api.call<{ at: number; device?: string; line: string }[]>('remoteLog')

const SpecsPage = lazy(() => import('./Specs')) // BlockNote, Mantine and React Flow with it: loaded as it opens, so on by default costs nothing until then
const WorkflowsPage = lazy(() => import('./Workflows').then(m => ({ default: m.WorkflowsPage }))) // loaded as it opens
const NotesPage = lazy(() => import('./Notes')) // BlockNote with it: loaded as it opens
const BriefPage = lazy(() => import('./Brief')) // Labs; BlockNote with it: loaded as it opens
const Conflicts = lazy(() => import('./Conflicts').then(m => ({ default: m.Conflicts }))) // F17: loaded as it opens
const Picker = lazy(() => import('./Picker').then(m => ({ default: m.Picker }))) // F268: the UI kit with it: loaded as it opens
const DraftsSheet = lazy(() => import('./DraftsSheet').then(m => ({ default: m.DraftsSheet }))) // loaded as it opens
const RecentShown = lazy(() => import('./RecentShown').then(m => ({ default: m.RecentShown }))) // U60: loaded as it opens
const Branches = lazy(() => import('./Branches').then(m => ({ default: m.Branches }))) // F279: loaded as it opens
const Archived = lazy(() => import('./Archived').then(m => ({ default: m.Archived }))) // U362: loaded as it opens
const RecentActions = lazy(() => import('./RecentActions').then(m => ({ default: m.RecentActions }))) // loaded as it opens
const ToolbarSheet = lazy(() => import('./ToolbarSheet').then(m => ({ default: m.ToolbarSheet }))) // loaded as it opens
const TodoListPage = lazy(() => import('./TodoList')) // experimental, and BlockNote with it: loaded as it opens
// what a lazy page shows while its code loads (the first open): its frame, not the workspace under it for a moment;
// its code failing to load, or the page throwing, its own message (Boundary), the window kept
const Waiting = ({ title, onClose }: { title: string; onClose: () => void }) => (
  <Page title={title} wide esc={false} onClose={onClose}>
    {null}
  </Page>
)
const Lazy = ({ title, onClose, children, quiet }: { title: string; onClose: () => void; children: ReactNode; quiet?: boolean /* a sheet: nothing meanwhile */ }) => (
  <Boundary title={title} onClose={onClose}>
    <Suspense fallback={quiet ? null : <Waiting title={title} onClose={onClose} />}>{children}</Suspense>
  </Boundary>
)
// E8: the bigger pages too, out of the window's first load: each loads as it opens, or as the pointer comes over its
// rail button (App's preload), in its frame meanwhile
export const PRELOAD = {
  settings: () => import('./Settings'),
  extension: () => import('./Extension'),
  uikit: () => import('./UiKit'),
  help: () => import('./Help'),
  project: () => import('./Project'),
  ai: () => import('./Ai'),
  bots: () => import('./Bots'),
  board: () => import('./Board'),
  bird: () => import('./Bird'),
  compare: () => import('./Compare'),
  schedules: () => import('./Schedules'),
  calendar: () => import('./Calendar'),
  glance: () => import('./Glance'),
  watch: () => import('./Watch'),
  usage: () => import('./UsagePage'),
}
// ponytail: its props as any inside (lazy's own types don't carry a generic page's); the page's are checked where it's used
function lazyPage<P extends object>(load: () => Promise<ComponentType<P>>, title: string) {
  const L = lazy(() => load().then(c => ({ default: c as ComponentType<any> })))
  return (p: P) => (
    <Lazy title={title} onClose={(p as { onClose?: () => void }).onClose ?? (() => {})}>
      <L {...p} />
    </Lazy>
  )
}
// a dialog's that only opens on a click: nothing drawn in the moment it loads
function lazyPart<P extends object>(load: () => Promise<ComponentType<P>>) {
  const L = lazy(() => load().then(c => ({ default: c as ComponentType<any> })))
  return (p: P) => (
    <Suspense fallback={null}>
      <L {...p} />
    </Suspense>
  )
}
const rare = () => import('./panelsRare') // F271: a click away
const About = lazyPart<Parameters<typeof Rare.About>[0]>(() => rare().then(m => m.About))
const Onboarding = lazyPart<Parameters<typeof Rare.Onboarding>[0]>(() => rare().then(m => m.Onboarding))
const Fun = lazyPart<Parameters<typeof Rare.Fun>[0]>(() => rare().then(m => m.Fun))
const AddProject = lazyPart<Parameters<typeof Rare.AddProject>[0]>(() => rare().then(m => m.AddProject))
const ImportChats = lazyPart<Parameters<typeof Rare.ImportChats>[0]>(() => rare().then(m => m.ImportChats))
const ImportWorktrees = lazyPart<Parameters<typeof Rare.ImportWorktrees>[0]>(() => rare().then(m => m.ImportWorktrees))
const ArtifactsBar = lazyPart<Parameters<typeof ArtifactsBarOf>[0]>(() => import('./Artifacts').then(m => m.ArtifactsBar)) // loaded as it opens
const CiLog = lazyPart(() => import('./CiLog').then(m => m.default)) // V109
const ArtifactView = lazyPart<ArtifactProps>(() => import('./Artifacts').then(m => m.ArtifactView))
const SettingsPage = lazyPage(() => PRELOAD.settings().then(m => m.SettingsPage), 'Settings')
const WhatItSees = lazy(() => PRELOAD.settings().then(m => ({ default: m.WhatItSees }))) // F6's, from Info: with Settings' chunk
const ExtensionPage = lazyPage(() => PRELOAD.extension().then(m => m.ExtensionPage), 'Extension')
const UiKitPage = lazyPage(() => PRELOAD.uikit().then(m => m.UiKitPage), 'UI kit')
const HelpPage = lazyPage(() => PRELOAD.help().then(m => m.HelpPage), 'Help')
const ProjectPage = lazyPage(() => PRELOAD.project().then(m => m.ProjectPage), 'Project')
const AiPage = lazyPage(() => PRELOAD.ai().then(m => m.AiPage), 'Laki AI')
const BotsPage = lazyPage(() => PRELOAD.bots().then(m => m.BotsPage), 'Bots')
const BoardPage = lazyPage(() => PRELOAD.board().then(m => m.BoardPage), 'Board')
const ComparePage = lazyPage(() => PRELOAD.compare().then(m => m.ComparePage), 'Compare')
const BirdPage = lazyPage(() => PRELOAD.bird().then(m => m.BirdPage), 'Bird view')
const SchedulesPage = lazyPage(() => PRELOAD.schedules().then(m => m.SchedulesPage), 'Scheduled')
const CalendarPage = lazyPage(() => PRELOAD.calendar().then(m => m.CalendarPage), 'Calendar')
const GlancePage = lazyPage(() => PRELOAD.glance().then(m => m.GlancePage), 'Glance')
const WatchPage = lazyPage(() => PRELOAD.watch().then(m => m.WatchPage), 'Watch')
const UsagePage = lazyPage(() => PRELOAD.usage().then(m => m.UsagePage), 'Usage')
const StarterLazy = lazy(() => PRELOAD.uikit().then(m => ({ default: m.StarterPicker })))
const StarterPicker = (p: Parameters<typeof StarterLazy>[0]) => (
  <Suspense fallback={null}>
    <StarterLazy {...p} />
  </Suspense>
)

// the pages in the main area, over the panes
export function Pages({ app }: { app: AppCtx }) {
  const { editLayout, nextNeed, achAll, achHidden, achKept, achN, achRef, achSet, aiNames, allows, apps, archive, artMenu, rmArts, rmOk, artPage, artView, bgUrl, panelApi,
    artAt, busyWith, byId, call, calOn, cfgSheet, copy, inReader, intoTab, deskOn, dialog, done, earn, extCfg, extInserts, extModal, extWs, fail, flowsOn, fontSize, full, gallery, going,
    held, hereCtx, hist, hotkey, quickKey, tellKey, inBrowser, inViewer, kb, layoutsOn, live, made, needsYou, newFor, newImages, newInit, newWs, notesOn,
    onboardDone, openFile, openIn, openMenu, openProject, order, own, pageZoom, picking, pinPlan, placeName, notices, answerNotice, quickNew, rail, reply, sendPhone,
    replyTo, revealArt, rmWs, samePlan, schedulesFor, selectTab, setAiFloat, setArtsIn, setArtView, setDialog, setExtModal, setGallery, setMaking, setNewFor, goWs,
    setNewImages, setNewInit, setOnboard, setPicking, setReply, setReveal, setRunsSeen, setSeenSecs, setSharing, setShows, settings, settingsKey, setWsId,
    sharing, shotKey, showQ, showNew, shownWidgets, showPanel, specsOn, stale, toast, todosOn, toggleFull, view, whereNow, widgetApi, ws, wsHere, termType,
    talkKey } = app
  // a page's own move that isn't a place of its own (a Settings section, an extension page's tab): the place it's at
  // says it, so Back or Forward to it opens there, not where it was opened
  // (after App's own effect: a page's first report comes from its effects, which run before App's records its place)
  const keepHere = (mine: (d: Dialog) => boolean, d: Dialog) =>
    queueMicrotask(() => {
      const h = hist.current
      if (h.at[h.i] && mine(h.at[h.i].d)) h.at[h.i] = { ...h.at[h.i], d }
    })
  // a new extension's first ask names it: the dialog (and the place in the history) says which, so Back, ⌘K's way back
  // and a reopen go to it and its chat, not a blank page; its key stays, so it isn't drawn again
  const nameExt = (e: { extension: string; back?: Dialog; key?: string }, id: string) => {
    const k = extKey(e)
    const d: Dialog = { extension: id, back: e.back, key: k }
    const it = (x: Dialog) => (e => !!e && extKey(e) === k)(extOf(x)) // that page still, not another extension's opened meanwhile
    const h = hist.current
    if (h.at[h.i] && it(h.at[h.i].d)) h.at[h.i] = { ...h.at[h.i], d }
    h.going = JSON.stringify({ d, ws: ws?.id ?? null })
    setDialog(x => (it(x) ? d : x))
  }
  // Settings › Agents & profiles' accounts: Sign in opens its terminal (Settings closes: the sign-in is there)
  const accountsApi: AccountsApi = {
    load: () => api.call<AccountView[]>('accounts'),
    usage: () => api.call<AgentUsage[]>('usage'),
    add: (agent, name) => call<Account>('accountAdd', { agent, name }),
    rename: (id, name) => call('accountSet', { id, name }),
    mark: (id, o) => call('accountSet', { id, ...o }),
    remove: async a => {
      if (!(await ask(`Remove the account ${a.name}?`, { text: `Its sign-in goes with it (${a.email ?? 'its folder'}, and Claude's Keychain item for it). Its chats stay: they're shared. Tabs on it start on the default next time.`, ok: 'Remove', danger: true }))) throw new Error('kept')
      return call('accountRm', { id: a.id })
    },
    token: (account, token) => call('accountToken', { account, token }), test: hasCap(view, 'account.tokenTest') ? account => api.call<{ ms: number }>('accountTokenTest', { account }) : undefined,
    switched: (agent, was, name) => view && accountSwitched(view, call, toast, agent, was, name, true),
    login: a => call<WorkspaceView>('accountLogin', { id: a.id, agent: a.agent }).then(w => (setDialog(null), showNew(w.id))),
  }
  // the Artifacts in the side panel's Files (the strip's ⋯ › Open in Files)
  const artifactsInFiles = () => (setArtsIn(ws?.id ?? null), showPanel('files'), setGallery(null))
  const onboardGo = (id: string) => {
    setDialog(null)
    if (id === 'project') openProject()
    else if (id === 'workspace') view?.projects.some(p => !p.kind) ? newWs() : openProject()
    else if (id === 'settings') setDialog('settings')
    else if (id === 'answer') nextNeed() // U3: the next tab that waits for you, else says none does
    else if (id === 'changes') (ws ? showPanel('changes') : toast('Pick a workspace first: its changes show in Changes'))
    else if (id === 'ship') (ws?.kind === 'worktree' ? setDialog('ship') : toast('Ship needs a worktree: start a task first'))
    else if (id === 'shell') quickNew('shells')
    else if (id === 'experimental') setDialog({ section: 'general', spot: 'Cloud workspaces' })
    else if (id === 'workflows' && !flowsOn) setDialog({ section: 'general', spot: 'Pages' }) // Workflows off: where it's turned on again
    else if (id === 'schedules') setDialog('schedules')
    else if (id === 'workflows') setDialog({ workflows: '' })
    else setDialog({ section: id })
  }
  const settingsFor = dialog && typeof dialog === 'object' && 'settings' in dialog ? view.projects.find(p => p.id === dialog.settings) : undefined
  const section = dialog && typeof dialog === 'object' && 'section' in dialog ? dialog.section : undefined // a Settings section asked for
  // an achievement's Show me (achievements.ts' go): where it's done; a page that's off, where it's turned on
  const achGo = (go: string) => {
    const [k, arg, spot] = go.split(':')
    const off: Record<string, boolean> = { workflows: !flowsOn, specs: !specsOn, notes: !notesOn, calendar: !calOn, todos: !todosOn, desk: !deskOn, ai: !aiOn(settings), device: !(view.projects.find(p => p.id === ws?.project)?.config?.simulator ?? settings.simulator === true) }
    const at = k === 'panel' ? arg : k // the Simulator tab: off unless Settings › Simulators (or the project's own) turns it on
    setDialog(null)
    if (off[at]) setDialog(at === 'ai' || at === 'device' ? { section: at === 'ai' ? 'ai' : 'simulator' } : { section: 'general', spot: 'Pages' })
    else if (k === 'project') void openProject()
    else if (k === 'new') view.projects.some(p => !p.kind) ? newWs() : void openProject()
    else if (k === 'shells' || k === 'browsers') void quickNew(k)
    else if (k === 'section') setDialog({ section: arg, ...(spot && { spot }) })
    else if (k === 'workflows') setDialog({ workflows: '' })
    else if (k === 'specs') setDialog({ specs: '' })
    else if (k === 'notes') setDialog({ note: '' })
    else if (k === 'panel' || k === 'newtab' || k === 'rename' || k === 'ship') {
      if (!ws || ws.browser !== undefined) toast('Select a workspace first, then try it there')
      else if (k === 'panel') showPanel(arg as PanelTab)
      else if (k === 'rename') setDialog({ renameWs: ws.id })
      else if (k === 'ship') ws.kind === 'worktree' ? setDialog('ship') : toast('Ship needs a worktree: start a workspace first')
      else setTimeout(() => document.querySelector<HTMLElement>('.newtab-btn')?.click(), 50) // its menu, where it is
    } else setDialog(k as Dialog) // a page: help, palette, board, schedules, timer, ai, desk, todos
  }
  const deskWidgets = shownWidgets.filter(w => !(w.on && w.hidden)).map(w => (w.project ? { ...w, name: `${w.name} · ${view.projects.find(p => p.id === w.project)?.name ?? w.project}` } : w)) // the Desk: every one, a repo's named with its project
  // the artifact viewer on a file of a workspace's: the gallery's, a tab's View as page, a popup's page (F35). gone: it
  // leaves (its notes went to the agent, its source opened)
  const artProps = (w: WorkspaceView, v: { path: string; wt?: boolean }, gone: () => void): Omit<ArtifactProps, 'onClose'> => {
    const at = { ws: w.id, path: v.path, storage: !v.wt }
    const toCanvas = async () => {
      const c = await api.call<FileContent>('fileRead', { ...at, all: true })
      const parts = v.path.split('/')
      const own = (/^index\.html?$/i.test(parts.at(-1)!) && parts.length > 1 ? parts.at(-2)! : parts.at(-1)!).replace(/\.html?$/i, '').replace(/[^\w.-]+/g, '-').slice(0, 60) // a folder's index: the folder
      if (!c.text || c.cut) throw new Error('The canvas takes a page up to 2 MB')
      // a copy of its own: a frame of that name already there (an agent's design) stays as it is
      const { frames } = await api.call<{ frames: { name: string }[] }>('canvasRead', { ws: w.id })
      let name = own
      for (let n = 2; frames.some(f => f.name.toLowerCase() === name.toLowerCase()); n++) name = `${own}-${n}`
      await api.call('canvasPut', { ws: w.id, frames: [{ name, html: c.text }] })
      toast(`${name} is on ${w.name ?? w.id}'s canvas`)
    }
    return { ws: w.id,
      path: v.path,
      page: artPage(w, v.path, v.wt),
      read: () => api.call<FileContent>('fileRead', at),
      stamp: () => api.call<{ size: number; at?: number }>('fileRead', { ...at, stat: true }),
      ...(hasCap(view, 'art.hosts') && {
        hosts: () => api.call<{ blocked: ArtBlocked[] }>('artifactHosts', { ws: w.id, path: v.path, wt: !!v.wt }),
        // Always: the setting (every report; Stop allowing in Settings takes it back); else this report's, until Laki restarts
        allow: (hosts: string[], always: boolean) => (always ? call('settingsSet', { artifactHosts: [...new Set([...(settings.artifactHosts ?? []), ...hosts])] }) : api.call('artifactAllow', { ws: w.id, path: v.path, wt: !!v.wt, hosts })),
      }),
      ...(v.wt
        ? { wt: true, onExternal: bridge?.openExternal && (() => bridge!.openExternal!(artPage(w, v.path, true)!)) } // View as page: the worktree's file; the browser for its devtools
        : { onExternal: bridge?.openPath && (() => inBrowser(w, v.path)), onReveal: bridge?.openPath && (() => revealArt(w, v.path)) }),
      onComment: text => panelApi(w).toPrompt(text).then(gone, e => (fail(e), Promise.reject(e))), // #3: its notes into the agent's prompt
      onSource: () => (gone(), openFile({ ws: w.id, path: v.path, ...(!v.wt && { storage: true }) })),
      ...(!w.host && /\.html?$/i.test(v.path) && { onCanvas: () => void toCanvas().catch(fail) }),
    }
  }
  const upKey = showQ.up?.key // the one drawn now: an answer's reply may come once the next is up
  const closeShown = () => setShows(q => (upKey === undefined ? q : showDrop(q, upKey)))
  const shownHost: ShownHost = {
    tab: id => (t => t && { name: t.name, go: () => (setDialog(null), selectTab(t.id)), say: text => call<{ queued?: number }>('send', { target: t.id, text, ...(t.kind === 'agent' && { whenIdle: true, steer: true }) }).then(r => done(sentWords(r, t.name))),
      ...(bridge?.drawOn && t.kind === 'agent' && t.status !== 'exited' && { draw: async (png: string) => {
        const k = await redrawn({ path: '', url: png }, (data, ext) => api.call<string>('imageSave', { data, ext, ws: t.workspace }))
        if (k && inReader(t.id)) giveDraftPic(t.id, k)
        else if (k) await api.call('send', { target: t.id, text: `${k.path} `, enter: false })
        return !!k
      } }) })(view.tabs.find(t => t.id === id)), // any workspace's: byId has the open one's alone
    pane: f => (w => (w && f.path && (f.kind === 'md' || artPage(w, f.path, f.wt)) ? { ...artProps(w, { path: f.path, wt: f.wt }, () => {}), onSource: undefined /* it would open behind this window */ } : undefined))(view.workspaces.find(x => x.id === f.ws)),
    phone: f => (w => (w && f.path && f.kind !== 'folder' && phoneOn(view) ? () => sendPhone(w, `${f.wt ? w.path : w.storage}/${f.path}`) : undefined))(view.workspaces.find(x => x.id === f.ws && !x.host)),
    abs: f => (w => (w && !w.host && bridge && f.path ? `${f.wt ? w.path : w.storage}/${f.path}` : undefined))(view.workspaces.find(x => x.id === f.ws)),
  }
  return (
    <>
      {(dialog === 'settings' || settingsFor || section) && (
        <SettingsPage
          key={settingsKey}
          own={own}
          settings={view.settings}
          presets={view.presets}
          done={done}
          day={view.settings.recording ? undefined : view.day} quiet={{ until: view.dnd?.until, set: o => void call('dndSet', o).catch(() => {}) }}
          apps={apps}
          onClose={app.leaveSettings}
          onSection={id => {
            keepHere(d => d === 'settings' || (!!d && typeof d === 'object' && ('section' in d || 'settings' in d)), { section: id })
            setSeenSecs(l => (l.includes(id) ? l : [...l, id]))
            if (id === 'resources' || id === 'simulator') earn(id === 'resources' ? 'resources' : 'simTab')
          }}
          onSave={({ achievements: _, recording: __, broadcast: ____, modelEfforts: ___, ...s }) => {
            // achievements: App's own (earn), never this page's copy from when it opened (Recording mode and the efforts per
            // model likewise: ⌘K's, the new-workspace page's); a profile: the list longer than the one in use
            if (s.presets && s.presets.length > (settings.presets ?? view.presets).length) earn('profile')
            call('settingsSet', s).catch(() => {})
          }}
          here={ws?.project}
          projects={view.projects.filter(p => !p.kind).map(p => ({ ...p, git: p.git !== false })) /* Terminals and Browsers: not projects, nothing to set */}
          kept={view.secretsKept ?? []}
          pushFails={view.pushFails}
          secrets={{ held: view.secretsHeld, locked: view.secretsLocked, left: view.secretsLeft }}
          archived={view.archivedProjects}
          updateIdle={!!view.updateIdle}
          managed={view.managed}
          ptyHostOff={view.ptyHostOff}
          ptyInDaemon={view.ptyInDaemon}
          backupLast={view.backupLast}
          onUpdateIdle={on => void call('updateIdle', { on })}
          onUnarchive={id => void call('projectArchive', { project: id, on: false }).then(() => done(`${view.archivedProjects?.find(x => x.id === id)?.name ?? 'The project'} is back`), () => {})}
          projectFile={id => api.call<ProjectConfig>('projectFile', { id })}
          onSaveProject={(id, p) => call('projectSet', { id, ...p }).catch(() => {})}
          onAllowProject={view.managed?.allowRules === false ? undefined : (id, allow) => call('projectSet', { id, allow })}
          onPaths={!hasCap(view, 'project.paths') ? undefined : (id, paths) => call('projectSet', { id, paths })}
          onAlwaysAsk={!bridge || !hasCap(view, 'always.ask') ? undefined : (id, alwaysAsk) => call('projectSet', { id, alwaysAsk })}
          onMemory={id => setDialog({ project: id, tab: 'memory' })}
          achievements={{ n: achN, of: achAll.length, hidden: achHidden.length, off: !!achKept.off, setOff: off => void achSet({ off }).catch(fail), unhide: () => void achSet({ hidden: [] }).catch(fail), open: () => setDialog('achievements') }}
          renameProjects
          skill={{ app: 'Laki', load: () => api.call<SkillInfo[]>('skills').then(r => (stale(r), r)), set: (agent, on, skill) => api.call<SkillInfo[]>('skillSet', { agent, on, skill }).then(r => (stale(r), r)), doctor: () => api.call<Doctor>('doctor'), ...(hasCap(view, 'skill.audit') && { audit: () => api.call('skillAudit') }) }}
          accounts={layoutsOn ? accountsApi : undefined}
          health={bridge && hasCap(view, 'health') ? () => api.call('health') : undefined}
          hooks={hasCap(view, 'hooks.seen') ? () => api.call('hooksSeen') : undefined}
          localModels={hasCap(view, 'local.models') ? () => api.call('localModels') : undefined}
          localPull={hasCap(view, 'local.pull')}
          typeIn={(cmd, project) => void termType(cmd, project)}
          newWith={(prompt, project) => newWs(project, { prompt })}
          versions={hasCap(view, 'agent.versions')}
          openTab={tab => (t => t && (setDialog(null), selectTab(t)))(view.tabs.find(x => x.id === tab))}
          clients={{
            // T12: the sidebar's filter on its workspaces, each picked (the picked rows' bar archives them)
            show: label => (setDialog(null), app.setFind({ q: '', client: label }), app.setPicked(view.workspaces.filter(w => w.client === label && !w.archived).map(w => w.id))),
            copy,
            view, // What's open
          }}
          ai={{ state: () => api.call('aiState'), key: key => api.call('aiKey', { key }), endpointKey: key => api.call('aiEndpointKey', { key }), endpointTest: () => api.call('aiEndpointTest'), open: () => setDialog('ai') }}
          bg={{
            url: bgUrl,
            set: async f => {
              if (!f) return api.call('bgSet', {})
              const data = await new Promise<string>((ok, no) => {
                const r = new FileReader()
                r.onload = () => ok(String(r.result).split(',')[1] ?? '')
                r.onerror = () => no(new Error("couldn't read that file"))
                r.readAsDataURL(f)
              })
              return api.call('bgSet', { data, ext: f.name.split('.').pop() })
            },
          }}
          webhookTest={w => api.call('webhookTest', w)}
          telegram={hasCap(view, 'telegram') ? (view.telegram ?? { token: false }) : undefined}
          slack={view.slack} slackTest={hasCap(view, 'slack.test')} servers={view.servers}
          cli={{ state: () => api.call('cliState'), install: () => api.call('cliInstall'), remove: () => api.call('cliRemove') }}
          uninstall={hasCap(view, 'uninstall') ? o => api.call('uninstall', o) : undefined}
          sync={hasCap(view, 'sync')} syncBack={hasCap(view, 'sync.back')}
          backup={bridge && hasCap(view, 'backup') ? { make: (file, artifacts) => api.call('dataBackup', { file, ...(artifacts && { artifacts }) }), size: () => api.call('dataBackup', { dryRun: true }).then(r => ({ artifacts: r.artifacts! })), restore: o => api.call('dataRestore', o) } : undefined}
          storage={() => api.call('storageInfo')}
          uiReset={() => api.call('uiReset')}
          simulator={<T,>(p: ParamsOf<'sim'>) => api.call<T>('sim', p)}
          tunnels={n => api.call('tunnelCheck', n)}
          call={api.call.bind(api) as Call}
          resources={{
            load: () => api.call<Resources>('resources'),
            tabs: view.tabs,
            wsName: id => (w => (w ? wsName(w) : id))(view.workspaces.find(w => w.id === id)),
            sleep: tab => api.call('tabSleep', { tab }),
            ...(hasCap(view, 'sleep.idle') && { sleepIdle: () => api.call('sleepIdle') }), far: t => !!view.workspaces.find(w => w.id === t.workspace)?.host,
            stopOther: key => api.call('resourceStop', { key }),
            open: tab => (setDialog(null), selectTab(tab), view.tabs.find(t => t.id === tab)?.asleep && call('tabWake', { tab }).catch(() => {})),
            procs: bridge?.procs,
            budgetSaid: () => app.budgetSaid.current,
            // main's (the bubbles, an agent browser), else the page's own frames (laki-stop: the video, a widget, the preview)
            stop: what => (what === 'floater' || what.startsWith('browse:') ? bridge?.procStop?.(what) : window.dispatchEvent(new CustomEvent('laki-stop', { detail: what }))),
            widgetName: id => view.widgets?.find(w => w.id === id)?.name ?? id,
            ...(hasCap(view, 'ws.trash') && { trash: { list: () => api.call<WsTrashed[]>('wsTrashList'), restore: id => api.call('wsTrashRestore', { id }), rm: id => api.call('wsTrashRm', id ? { id } : { all: true }), project: id => view.projects.find(p => p.id === id)?.name ?? id } }),
            ...(hasCap(view, 'kept.artifacts') && { kept: { list: () => api.call<KeptArts[]>('keptList'), rm: dir => api.call('keptRm', dir ? { dir } : { all: true }), open: (dir, file) => api.call('keptOpen', { dir, file }), start: (k, file) => (setDialog(null), newWs(view.projects.some(p => p.id === k.project) ? k.project : undefined, { prompt: `${k.path}/${file} ` })), ...(ws && !ws.host && { prompt: (k: KeptArts, file: string) => void panelApi(ws).toPrompt(`${k.path}/${file} `).then(() => setDialog(null), fail) }) } }),
            ...(hasCap(view, 'disk.usage') && { disk: (again?: boolean) => api.call<DiskUsage>('diskUsage', { again }), tidy: (what: DiskTidyWhat, days: number, dry: boolean) => api.call<{ goes: string[] }>('diskTidy', { what, days, dry }) }),
            ...(hasCap(view, 'disk.build') && { build: true }),
            ...(hasCap(view, 'own.work') && { ownWork: () => api.call<OwnWork>('ownWork') }),
            ...(hasCap(view, 'git.tidy') && { gitNow: (project: string) => api.call('gitTidy', { project }) }),
            ...(hasCap(view, 'branch.tidy') && { branches: (only?: { project: string; branch: string }[]) => api.call<{ list: MergedBranch[]; gone?: MergedBranch[]; kept?: (MergedBranch & { why: string })[] }>('branchTidy', only ? { dry: false, only } : { dry: true }) }),
          }}
          remote={{ state: view.remote, devices: view.remoteDevices, check: () => api.call('remoteCheck'), log: remoteLog, pair: () => api.call('remotePair'), revoke: id => api.call('remoteDeviceRm', id ? { id } : { all: true }), level: (id, level) => api.call('remoteDeviceSet', { id, level }), start: (hours, mail, open, pin, via, funnel, host) => api.call('remoteStart', { hours, mail, open, pin, via, funnel, host }), stop: () => api.call('remoteStop'), keep: () => api.call('remoteKeep'), copy, open: openExternal }}
          widgets={extCfg}
          logs={(key, title) => setDialog({ logs: key, title })}
          scriptLogs={view.settings.devMode || view.scriptRuns ? () => setDialog('scriptLogs') : undefined}
          section={settingsFor ? `project:${settingsFor.id}` : section}
          script={typeof dialog === 'object' && dialog && 'script' in dialog ? dialog.script : undefined}
          spot={typeof dialog === 'object' && dialog && 'spot' in dialog ? dialog.spot : undefined}
        />
      )}
      {showQ.up && <ShownDialog s={showQ.up} left={showQ.next.length} host={shownHost} onOpenRun={() => (setDialog({ workflows: '', run: showQ.up!.run }), setShows(showAside))} onTouched={() => showQ.up?.id && setShows(q => showTouched(q, showQ.up!.id!))} onAside={() => setShows(q => showAside(q, true))} onClose={closeShown} />}
      <ShownPops
        shows={showQ}
        notices={[
            ...(view.digest ? [<DigestCard key="digest" d={view.digest} onOpen={r => (setDialog(null), r.tab && view.tabs.some(t => t.id === r.tab) ? selectTab(r.tab) : setWsId(r.ws))} onClose={() => void call('dndSet', { seen: true }).catch(() => {})} />] : []),
            ...notices.map(n => {
            // Open: off any page, to its session (a workspace: as you left it); one without choices goes as you do
            const tab = [n.to ? n.to.tab : n.tab].find(id => id && view.tabs.some(t => t.id === id))
            const w = (!tab && n.to && view.workspaces.find(x => x.id === n.to!.ws && !x.archived)) || undefined
            const open = tab || w ? () => (setDialog(null), tab ? selectTab(tab) : setWsId(w!.id), !n.choices.length && answerNotice(n)) : undefined
            return <NoticeCard key={n.id} n={n} onAnswer={c => answerNotice(n, c)} onOpen={open} />
          }),
        ]}
        onShow={k => setShows(q => showOpen(q, k))} onOpenRun={p => (setDialog({ workflows: '', run: p.run }), setShows(q => showDrop(q, p.key)))} onClose={k => setShows(q => showDrop(q, k))} />
      {(t =>
        t && (
          <SharePop
            name={t.name}
            share={t.share}
            onClose={() => setSharing(null)}
            api={{
              // the link copied as it's made: what you share it for
              start: hours => api.call<{ url: string }>('shareStart', { tab: t.id, hours }).then(r => navigator.clipboard.writeText(r.url).then(() => done('Share link copied'), () => {})),
              stop: () => api.call('shareStop', { tab: t.id }),
              open: openExternal,
              copy,
            }}
          />
        ))(sharing ? byId(sharing) : undefined)}
      {(t =>
        t &&
        reply && (
          <ReplyPop
            key={`${reply.tab}:${reply.x}:${reply.y}`}
            from={t}
            text={reply.text}
            quote={reply.quote}
            at={reply}
            to={replyTo(t.id)}
            onAdd={(to, text) => intoTab(to, text, undefined, 'finish it there').catch(fail)}
            onSend={(to, text) => call<{ queued?: number }>('send', { target: to.id, text, ...(to.kind === 'agent' && { whenIdle: true, steer: true }) }).then(r => done(sentWords(r, to.name)))}
            onClose={() => setReply(null)}
          />
        ))(reply ? byId(reply.tab) : undefined)}
      {(w => w && <WidgetDialog w={w} api={widgetApi} turn={dialog && typeof dialog === 'object' && 'widget' in dialog ? dialog.turn : undefined} onClose={() => setDialog(dialog && typeof dialog === 'object' && 'widget' in dialog ? (dialog.back ?? null) : null)} />)(dialog && typeof dialog === 'object' && 'widget' in dialog ? shownWidgets.find(x => x.id === dialog.widget) : undefined)}
      <LayoutBar onDone={() => editLayout(false)} />
      <WidgetPeek widgets={view.widgets ?? []} api={widgetApi} />
      {(w => w && extModal && <WidgetModal key={extModal.n} w={w} ws={extModal.ws} m={extModal.m} api={widgetApi} onClose={m => setExtModal(x => (!m || x?.m === m ? null : x))} />)(extModal ? view.widgets?.find(x => x.id === extModal.wid) : undefined)}
      {(e => e && (
        <ExtensionPage
          key={extKey(e)}
          id={e.extension}
          tab={e.tab}
          edit={e.edit}
          start={e.start}
          widgets={view.widgets ?? []}
          cfg={extCfg}
          api={widgetApi}
          ai={settings.ai}
          spots={order.filter(w => !w.host && !view.projects.find(p => p.id === w.project)?.kind).map(w => ({ id: w.id, name: wsName(w) }))}
          here={wsHere}
          back={backWord(e.back)}
          onNamed={id => nameExt(e, id)}
          onAiSettings={() => setDialog({ section: 'ai' })}
          onTab={tab => keepHere(d => (x => !!x && extKey(x) === extKey(e))(extOf(d)), { ...e, tab })}
          onClose={() => setDialog(e.back ?? null)}
        />
      ))(extOf(dialog))}
      {dialog && typeof dialog === 'object' && 'uikit' in dialog && <UiKitPage key={`${dialog.icons}${dialog.can}`} icons={dialog.icons} can={dialog.can} back={extOf(dialog.back ?? null) ? placeName({ d: dialog.back!, ws: null }) : backWord(dialog.back)} copy={copy} onClose={() => setDialog(dialog.back ?? { section: 'widgets' })} make={!bridge || !hasCap(view, 'widget.ui') ? undefined : (name, ui, sample) => void call<{ id: string }>('widgetNew', { name, ui, sample }).then(r => setDialog({ extension: r.id, back: dialog }), () => {})} toast={t => toast(t)} start={(kind, name) => void call<{ id: string }>('widgetNew', { kind, name }).then(r => setDialog({ extension: r.id, back: dialog }), e => toast(`Not made: ${e?.message ?? e}`))} />}
      {dialog === 'help' && <HelpPage cli="laki" ship keys={kb} global={{ open: held.open ? hotkey || '' : '', shot: held.shot ? shotKey || '' : '', quick: held.quick ? quickKey || '' : '', tell: held.tell ? tellKey || '' : '', talk: held.talk ? talkKey || '' : '' }} zoom={(fontSize / FONT_SIZE) * pageZoom * own} onClose={() => setDialog(null)} />}
      {dialog === 'about' && <About onClose={() => setDialog(null)} />}
      {dialog && typeof dialog === 'object' && 'sees' in dialog && (
        <Modal title={`What ${AGENT_NAMES[dialog.sees]} sees`} onClose={() => setDialog(null)}>
          <Suspense fallback={<p className="muted small">Reading…</p>}>
            <WhatItSees agent={dialog.sees} project={dialog.in} projects={view.projects.filter(p => !p.kind).map(p => ({ id: p.id, name: p.name }))} onType={(cmd, project) => void termType(cmd, project)} onAsk={(prompt, project) => newWs(project, { prompt })} />
          </Suspense>
        </Modal>
      )}
      {picking && (
        <Suspense fallback={null}>
          <Picker copy={copy} widgets={view?.widgets} onClose={() => setPicking(false)} />
        </Suspense>
      )}
      {dialog === 'desk' && deskOn && (
        <DeskPage
          widgets={deskWidgets}
          wsName={ws && wsHere ? wsName(ws) : undefined}
          tiles={settings.deskTiles}
          tabs={settings.deskTabs}
          api={{
            ...widgetApi,
            place: (id, place, on) => (on ? extCfg.set(id, { place, on }) : call('widgetSet', { id, place, ...(on !== undefined && { on }) })), // on: a repo's sheet first
            build: aiOn(settings) ? start => setDialog({ extension: '', back: 'desk', start }) : undefined, // a new extension's page, its first ask Build with AI's: it writes one placed on the Desk
            save: o => api.call('settingsSet', { ...(o.tiles && { deskTiles: o.tiles }), ...(o.tabs && { deskTabs: o.tabs }) }),
            undo: (text, back) => toast(text, back),
            failed: (e, again) => toast(`My Desk wasn't saved: ${e.message}`, again, 'Try again', false, true),
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {(o =>
        o &&
        notesOn && (
          <Lazy title="Notes" onClose={() => setDialog(null)}>
            <NotesPage id={o.note} api={{ call: api.call.bind(api) as Call, on: api.on.bind(api), ...(hasCap(view, 'note.restore') && { undo: (text: string, undo: () => void) => done(text, undo) }) }} onOpen={note => setDialog({ note })} onClose={() => setDialog(null)} />
          </Lazy>
        ))(notesOf(dialog))}
      {(b =>
        b &&
        briefsHere(view, view.workspaces.find(w => w.id === b.ws)) &&
        (t => (
          <Lazy title={BRIEF} onClose={() => setDialog(null)}>
            <BriefPage key={`${b.ws}/${b.id ?? b.made ?? ''}`} ws={b.ws} id={b.id} agent={t && { id: t.id, name: t.name }} api={{ call, copy, toast, artifacts: () => void (app.gallery !== b.ws && app.toggleArtifacts()), sent: tab => (setDialog(null), selectTab(tab)) }} onClose={() => setDialog(null)} />
          </Lazy>
        ))(view.tabs.find(t => t.id === b.tab && t.kind === 'agent') ?? view.tabs.find(t => t.workspace === b.ws && t.kind === 'agent')))(briefOf(dialog))}
      {dialog === 'todos' && todosOn && (
        <Lazy title="To-dos" onClose={() => setDialog(null)}>
          <TodoListPage api={{ call: api.call.bind(api) as Call, on: api.on.bind(api) }} onClose={() => setDialog(null)} />
        </Lazy>
      )}
      {dialog === 'glance' && view.glance && <GlancePage api={api} at={view.glance.at} projects={view.projects} undo={(text, back) => toast(text, back)} onClose={() => setDialog(null)} />}
      {dialog === 'calendar' && calOn && (
        <CalendarPage
          schedules={view.schedules?.filter(s => !s.archived) ?? []}
          runs={view.runs ?? []}
          reminders={view.reminders ?? []}
          waits={(view.flows ?? []).flatMap(r => (r.status === 'waiting' && r.wait?.kind === 'timer' && r.wait.until - (r.wait.from ?? r.at ?? r.started) > 86400000 ? [{ id: r.id, name: r.task || r.name, until: r.wait.until, ws: r.ws }] : []))}
          workspaces={live.map(w => ({ id: w.id, name: wsName(w) }))}
          api={{
            add: r => call('reminderAdd', r),
            set: r => call('reminderSet', r),
            rm: id => call('reminderRm', { id }),
            openWs: id => (setDialog(null), setWsId(id)),
            openSchedules: () => setDialog('schedules'),
            say: (text, undo) => toast(text, undo),
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'onboard' && (
        <Onboarding
          more={moreOf(settings)}
          done={onboardDone}
          onGo={onboardGo}
          onTick={id => setOnboard(o => (o.done.includes(id) ? o : { ...o, done: [...o.done, id] }))}
          onSkip={() => setDialog(null)}
          onOff={() => (setOnboard(o => ({ ...o, off: true })), setDialog(null))}
          theme={settings.theme ?? 'default'}
          onTheme={theme => call('settingsSet', { theme }).catch(() => {})}
          auto={!!settings.themeAuto}
          onAuto={themeAuto => call('settingsSet', { themeAuto }).catch(() => {})}
        />
      )}
      {(dialog === 'scriptLogs' || (typeof dialog === 'object' && dialog && 'scriptLogs' in dialog)) && <ScriptLogs load={() => api.call<ScriptRun[]>('scriptLogs')} at={dialog === 'scriptLogs' ? undefined : dialog.scriptLogs} copy={copy} onClose={() => setDialog(dialog === 'scriptLogs' ? { section: 'general' } : null)} />}
      {dialog && typeof dialog === 'object' && 'logs' in dialog && <Logs title={dialog.title} load={() => api.call<LogLine[]>('logs', { key: dialog.logs })} copy={copy} onClose={() => setDialog(dialog.back ?? (dialog.logs === 'new' ? { section: 'general' } : null))} />}
      {dialog === 'fun' && <Fun load={() => api.call<Meme>('meme')} onClose={() => setDialog(null)} />}
      {dialog === 'starters' && extCfg.make && <StarterPicker onClose={() => setDialog(null)} onPick={k => (setDialog(null), void extCfg.make!(k))} />}
      {dialog && typeof dialog === 'object' && 'project' in dialog && (p => p && (
        <ProjectPage
          key={p.id}
          project={p}
          schedules={view.schedules?.filter(s => s.project === p.id && !s.archived) ?? []}
          tab={dialog.tab}
          onTab={tab => setDialog({ project: p.id, tab })}
          onClose={() => setDialog(null)}
          api={{
            save: o => call('projectSet', { id: p.id, ...o }),
            saveSettings: o => call('projectSet', { id: p.id, ...o }).catch(() => {}),
            ...(aiOn(settings) && { compact: { run: () => call('memoryCompact', { project: p.id }), log: () => api.call<CompactLogLine[]>('memoryCompactLog', { project: p.id }) } }),
            file: id => api.call<ProjectConfig>('projectFile', { id }),
            global: { actions: settings.actions, templates: settings.templates, simulator: settings.simulator === true, flows: flowsOn, branchPrefix: settings.branchPrefix, doneCheck: settings.doneCheck, costWarn: settings.costWarn, profiles: view.presets.filter(x => profileOn(view.settings, x)).map(x => ({ name: x.name, agent: x.agent })) },
            onGlobal: (sec, spot) => setDialog({ section: sec, ...(spot && { spot }) }),
            onCheckAll: () => call('settingsSet', { doneCheck: true }),
            schedules: () => setDialog({ schedules: p.id }),
            newSchedule: () => setDialog({ schedules: p.id, make: true }),
            setSchedule: (id, on) => call('scheduleSet', { id, on }),
            ...(hasCap(view, 'copied') && (n => n > 0 && { copied: { n, update: () => call('copiedUpdate', { project: p.id }).catch((e: Error) => toast(`Not updated: ${e.message}`)) } })(view.workspaces.filter(w => w.project === p.id && !w.archived).reduce((s, w) => s + (w.copied?.behind.length ?? 0), 0))),
            specs: specsOn ? { list: () => api.call('planList', { project: p.id }), open: at => setDialog({ specs: p.id, ...at }) } : undefined,
          }}
        />
      ))(view.projects.find(x => x.id === dialog.project && !x.kind))}
      {(b => b && botsOn(settings) && <BotsPage undo={(text, back) => toast(text, back)} inserts={project => extInserts({}, project)} at={b.bots} board={!!b.board} thread={b.thread} tab={b.tab} place={dialog} onTab={tab => keepHere(d => botsOf(d)?.bots === b.bots, { bots: b.bots, ...(b.thread && { thread: b.thread }), ...(tab !== 'chat' && { tab }) })} view={view} onClose={() => setDialog(null)} onPick={(id, tab, thread) => setDialog({ bots: id, ...(tab && tab !== 'chat' && { tab }), ...(thread && { thread }) })} onBoard={on => setDialog({ bots: '', board: on })} onSpec={specsOn ? (project, slug, kind) => setDialog({ specs: project, kind: kind ?? 'spec', slug }) : undefined} />)(botsAt(dialog, view))}
      {dialog === 'ai' && <AiPage view={view} settings={settings.ai ?? {}} workspaces={aiNames} onClose={() => setDialog(null)} onSettings={spot => setDialog({ section: 'ai', ...(spot && { spot }) })} onLater={text => setDialog({ sendLater: ws?.id ?? '', to: 'ai', text, back: 'ai' })} inserts={extInserts(hereCtx())} complete={aiCompleteOf(view, extWs(ws)?.project)} />}
      {(o =>
        o &&
        specsOn && (
          <Lazy title="Specs & Brainstorms" onClose={() => setDialog(null)}>
            <SpecsPage
              key={o.specs}
              projects={view.projects.filter(p => !p.kind)}
              at={{ project: o.specs || undefined, of: o.of, kind: o.kind, slug: o.slug, templates: o.templates }}
              onNav={to => setDialog(d => (specsOf(d) ? { specs: specsOf(d)!.specs, ...to } : d))}
              onClose={() => setDialog(null)}
              api={{
                call,
                aiOn: aiOn(settings),
                start: p => (setNewFor(p.project), setNewInit({ prompt: specPrompt(p) }), setDialog('new')),
                aiSettings: () => setDialog({ section: 'ai' }),
                templates: planTemplates(settings),
                saveTemplates: planTemplates => call('settingsSet', { planTemplates }),
                copy,
                reveal: path => void bridge?.openPath?.(path),
                full,
                toggleFull: () => toggleFull(),
                links: steps => ({ stateOf: ref => nodeState(ref, view, steps), open: openExternal, options: linkOptions(view, steps) }),
                mentions: () => specMentions(view, botsOn(settings)),
                ...(hasCap(view, 'plan.promote') && { promote: ({ project, slug }, include) => call('planPromote', { project, slug, ...(include && { include }) }), promoteWith: hasCap(view, 'plan.include') }),
                ...(rail && { pinned: r => (settings.railPlans ?? []).some(x => samePlan(x, r)), pin: pinPlan }),
              }}
            />
          </Lazy>
        ))(specsOf(dialog))}
      {(o =>
        o &&
        flowsOn && (
          <Lazy title="Workflows" onClose={() => setDialog(null)}>
            <WorkflowsPage
              key={o.run ?? (o.start ? JSON.stringify(o.start) : o.wf ? JSON.stringify(o.wf) : o.draft ? `draft:${o.draft.id}` : '')}
              view={view}
              projects={view.projects.filter(p => !p.kind)}
              presets={view.presets.filter(p => profileOn(view.settings, p))}
              actions={settings.actions}
              at={{ run: o.run, start: o.start, wf: o.wf, draft: o.draft }}
              nav={o.nav}
              onNav={nav => setDialog(d => (d && typeof d === 'object' && 'workflows' in d ? { ...d, nav } : d))}
              onClose={() => setDialog(null)}
              api={{
                call,
                openWs: id => (setDialog(null), setWsId(id)),
                openTab: (ws, tab) => (setDialog(null), selectTab({ id: tab, workspace: ws })),
                toast: (text, undo) => toast(text, undo),
                phoneVia: [(!!settings.webhook?.url?.trim() || settings.webhook?.format === 'webpush') && 'Phone pushes', !!view.telegram?.user && !view.telegram.off && 'Telegram', !!view.slack?.token && !!view.slack.users?.length && !view.slack.off && 'Slack'].filter((x): x is string => !!x), // M23: where a workflow's push goes
                settings: section => setDialog({ section }),
                // Laki AI's floating chat over the page (it knows the open workflow); an ask: sent there, as you'd type it
                ai: aiOn(settings) ? ask => (setAiFloat(true), ask && void whereNow().then(context => api.call('aiAsk', { text: ask, context })).catch(fail)) : undefined,
                globals: settings.flowVars,
                setGlobals: flowVars => call('settingsSet', { flowVars }),
                workHours: settings.workHours,
                setWorkHours: workHours => call('settingsSet', { workHours }),
              }}
            />
          </Lazy>
        ))(flowsOf(dialog))}
      {dialog === 'usage' && <UsagePage bots={view.bots} go={({ open, id }) => open === 'bot' ? (botsOn(settings) ? () => (spendGo(`bot:${id}`), setDialog({ bots: id })) : undefined)
        : open === 'ws' ? () => (goWs(id), showPanel('info'), spendGo(`ws:${id}`))
        : api.answerOnly ? undefined : async () => { // U195: an archived one: asked first
            const w = view.workspaces.find(x => x.id === id)
            if (w && (await ask(`Restore ${wsName(w)}?`, { text: 'Its worktree comes back from its branch, with its tabs asleep.', ok: 'Restore' }))) await call('wsRestore', { id }).then(() => (setDialog(null), showNew(id)), () => {/* the app's toast says why */})
          }} load={() => api.call<{ keep: number; rows: UsageDay[]; ai?: UsageAi[]; models?: ScoreDay[] }>('usageDays')} prCosts={(first, last) => api.call('prCosts', { first, last })} names={id => (w => w && { name: wsName(w), project: view.projects.find(x => x.id === w.project)?.name, archived: w.archived })(view.workspaces.find(w => w.id === id))} scan={view.usageScan} all={view.settings.usageAll !== false} onPrice={(model, p) => api.call('settingsSet', { prices: { ...view.settings.prices, [model]: p } })} onClose={() => setDialog(null)} />}
      {dialog === 'bird' && settings.birdView !== false && (
        <BirdPage
          view={view}
          onClose={() => setDialog(null)}
          api={{ screen: tab => api.call<string>('screen', { target: tab, lines: 40 }) /* no toast: a tab closed meanwhile */, open: (ws, tab) => (setDialog(null), selectTab({ id: tab, workspace: ws })), needs: needsYou }}
        />
      )}
      {dialog === 'achievements' && (
        <AchievementsPage
          kept={achKept}
          onClose={() => setDialog(null)}
          api={{
            go: achGo,
            hide: (id, hide) => (h => void achSet({ hidden: hide ? [...h, id] : h }).catch(fail))((achRef.current.hidden ?? []).filter(x => x !== id)),
            off: off => void achSet({ off }).then(() => off && (setDialog(null), toast('Achievements off: Settings › Achievements turns them back on')), fail),
          }}
        />
      )}
      {dialog === 'watch' && <WatchPage view={view} onOpen={tab => (setDialog(null), selectTab(tab), view.tabs.find(t => t.id === tab)?.asleep && call('tabWake', { tab }).catch(() => {}))} onClose={() => setDialog(null)} />}
      {dialog === 'board' && (
        <BoardPage
          view={view}
          timers={settings.timers}
          going={going}
          onClose={() => setDialog(null)}
          api={{
            merge: w => allows(w, 'merge'),
            queue: async ws => {
              if (await ask(`Merge ${ws.length} PR${ws.length === 1 ? '' : 's'} in order?`, { text: "Each once its checks pass, the next after it. One that can't (a conflict, a failing check, a gate) stops the queue.", facts: ws.map((w, i) => ({ label: `${i + 1}. #${w.pr?.number}`, value: wsName(w), pr: 'open' })), ok: 'Merge in order' }))
                await call('mergeQueueStart', { wss: ws.map(w => w.id) })
            },
            queueStop: project => void call('mergeQueueStop', { project }),
            popup: id => setShows(q => showPick(q, id)),
            answer: (tab, n, label) => void (allowTap(label), call('answer', { tab, n, label })).catch(() => (w => toast('It asks something else now: open it', w ? () => (setWsId(w), setDialog(null)) : undefined, 'Open'))(byId(tab)?.workspace)), // #7: the map's Needs you (a label moved on: refused)
            open: (id, from, tab) => cardMorph(from, () => (tab ? selectTab({ id: tab, workspace: id }) : setWsId(id), setDialog(null)), () => document.querySelector<HTMLElement>('.main > .body'), 'board-card'), // the card grows into the workspace
            start: (t, preset) => {
              // a folder's own workspace has its session already: another one beside it, for this prompt
              const plain = view.projects.find(p => p.id === t.project)?.git === false
              const prompt = withImages(t.text, (t.images ?? []).map(path => ({ path })))
              return call('wsNew', { project: t.project, prompt, place: 'top', ...(preset && { preset }), ...(plain && { local: true, another: true, name: nameOf(t.text) }) }).then(() => call('todoRm', { id: t.id }))
            },
            add: (project, text, images, id) => call('todoAdd', { project, text, images, ...(id && { id }) }),
            saveImage: (data, ext) => api.call<string>('imageSave', { data, ext }),
            saveFile: (data, name) => api.call<string>('fileSave', { data, name }),
            rm: id => call('todoRm', { id }),
            set: (id, o) => call('todoSet', { id, ...o }),
            pop: (e, items) => openMenu(e, items),
            toast: (text, undo, label) => toast(text, undo, label),
            menu: (e, w) =>
              openMenu(e, [
                { label: 'Open', icon: 'arrowRight', key: 'o', run: () => (setWsId(w.id), setDialog(null)) },
                null,
                ...(w.kind === 'worktree' ? [{ label: 'Archive workspace', icon: 'archive', key: 'a', run: () => archive(w) } as MenuItem] : []),
                { label: 'Delete workspace', icon: 'trash', key: 'd', danger: true, run: () => rmWs(w) },
              ]),
            archiveAll: (e, merged) => openMenu(e, [{ label: `Archive all ${merged.length}`, icon: 'archive', key: 'a', run: async () => { if (await ask(`Archive all ${merged.length} merged?`, { text: `${merged.map(wsName).join(', ')}: their tabs stop, worktrees are removed (the branches stay).`, ok: 'Archive' })) for (const w of merged) await archive(w, true) } }], 'right'), // asked once, then one by one: one with changes asks again
          }}
        />
      )}
      {typeof dialog === 'object' && dialog && 'compare' in dialog && (
        <ComparePage
          view={view}
          race={dialog.compare}
          timers={settings.timers}
          onClose={() => setDialog(null)}
          api={{
            open: id => (setWsId(id), setDialog(null)),
            changes: id => api.call<Changes>('diff', { ws: id }),
            from: id => api.call<RaceFrom>('raceFrom', { race: id }),
            ...(hasCap(view, 'ws.spend') && { spend: id => api.call<SpendView>('wsSpend', { ws: id }) }), // V110
            ...(!api.answerOnly && { check: id => void call<{ skipped?: string }>('checkAgain', { ws: id }).then(r => r?.skipped && toast(r.skipped), () => {}) /* call's toast says why not */ }),
            keep: async (winner, losers) => {
              if (!(await ask(`Keep ${wsName(winner)}?`, { text: `${losers.map(wsName).join(', ')} ${losers.length === 1 ? 'is' : 'are'} archived: tabs stop and worktrees go (the branches stay).`, ok: 'Archive the others', danger: true }))) return
              const gone: string[] = []
              const held: string[] = []
              await busyWith(losers.map(w => w.id), 'archiving', async () => {
                for (const w of losers) if (await call<{ held?: GateHeld[] } | null>('wsArchive', { id: w.id }).then(r => (r?.held && held.push(`${wsName(w)} (${r.held.map(h => h.why).join('; ')})`), !r?.held), () => false)) gone.push(w.id) // held by a gate: it stays
              })
              setWsId(winner.id)
              setDialog(null)
              toast(`Kept ${wsName(winner)}, archived ${gone.length}${held.length ? `; a gate held ${held.join(', ')}` : ''}`, () => gone.reduce((p, id) => p.then(() => call('wsRestore', { id })), Promise.resolve<unknown>(undefined)).then(() => setWsId(winner.id)))
            },
          }}
        />
      )}
      {schedulesFor !== undefined && (
        <SchedulesPage
          key={`${schedulesFor}/${(dialog && typeof dialog === 'object' && 'schedules' in dialog && dialog.edit) || ''}` /* another project's menu: its filter; a task's Edit: its form */}
          project={schedulesFor}
          make={!!dialog && typeof dialog === 'object' && 'schedules' in dialog && !!dialog.make}
          edit={dialog && typeof dialog === 'object' && 'schedules' in dialog ? dialog.edit : undefined}
          view={view}
          onSeen={id => (setRunsSeen(id), localStorage.setItem('laki.runsSeen', JSON.stringify(id)))}
          onClose={() => setDialog(null)}
          api={{
            set: s => api.call('scheduleSet', s),
            rm: (id, dependents) => api.call('scheduleRm', { id, ...(dependents && { dependents }) }),
            toast: (text, undo) => toast(text, undo),
            run: id => api.call('scheduleRun', { id }),
            ...(flowsOn && { openRun: (id: string) => setDialog({ workflows: '', run: id }) }),
            ...(botsOn(settings) && { openBot: (id: string) => setDialog({ bots: id }) }),
            release: (run, drop) => api.call('scheduleRelease', { run, drop }),
            owed: (run, post) => api.call('replyOwed', { run, post }),
            testOnlyIf: bridge && (s => api.call('scheduleTestOnlyIf', s)),
            ...(bridge && hasCap(view, 'schedule.testCheck') && { testCheck: s => api.call('scheduleTestCheck', s) }),
            ...(bridge && hasCap(view, 'schedule.hooks') && { hooks: s => api.call('scheduleHooks', s) }),
            ...(bridge && hasCap(view, 'schedule.check') && { trust: (id: string, hash?: string) => api.call('scheduleTrust', { id, ...(hash && { hash }) }) }),
            ...(bridge && hasCap(view, 'schedule.copy') && { copy: (id: string) => api.call<Schedule>('scheduleCopy', { id }) }),
            ...(hasCap(view, 'schedule.skip') && { skip: (id: string, off?: boolean) => api.call<Schedule>('scheduleSkip', { id, ...(off && { off: true }) }) }),
            settings: o => api.call('settingsSet', o),
            flows: flowsOn ? () => api.call('flowList', {}) : undefined,
            branches: project => api.call('branches', { project }),
            open: (w, t) => (setDialog(null), t && view.tabs.some(x => x.id === t) ? selectTab(t) : setWsId(w)),
            pick: async () => {
              const path = bridge ? await bridge.pickFolder() : prompt('The folder’s full path') // a browser has no folder picker
              return path?.trim() ? api.call<Project>('projectAdd', { path: path.trim() }) : null
            },
          }}
        />
      )}
      {dialog === 'new' && (
        <NewWorkspace
          key={`${newFor}${JSON.stringify(newInit ?? '')}`} // another project asked for while it's open (＋, a dropped folder, a link)
          view={{ ...view, projects: view.projects.filter(p => !p.kind) } /* Terminals and Browsers make theirs with + */}
          // newFor: a project just added may not be in the view yet (projectAdd answers first): the page starts there
          // anyway, not in the selected workspace's project
          project={(k => (k === 'scratch' ? NO_PROJECT : newFor && !k ? newFor : undefined))(newFor && view.projects.find(p => p.id === newFor)?.kind) ?? [ws?.project].find(id => view.projects.some(p => p.id === id && !p.kind)) ?? (ws && view.projects.find(p => p.id === ws.project)?.kind === 'scratch' ? NO_PROJECT : undefined) /* No project's: its own pick */}
          agent={settings.agent}
          initial={newInit}
          images={newImages}
          inserts={project => extInserts({}, project)}
          onClose={() => {
            setDialog(null)
            setNewFor(undefined)
            setNewInit(undefined)
            setNewImages([])
          }}
          onShow={id => (setWsId(id), setDialog(null), setNewFor(undefined), setNewInit(undefined), setNewImages([]))}
          onCreate={async p => {
            // a row in the sidebar meanwhile (it stays when Esc closes the page: the workspace is still coming)
            const key = ++made.current.key
            const page = made.current.page
            const pr = prIn(p.prompt) // a prompt naming a PR: the workspace is named after it
            const name = p.name?.trim() || p.branch || (pr ? `PR #${pr.replace(/.*\/pull\//, '')}` : nameOf(p.prompt ?? '')) || 'new workspace'
            setMaking(m => [...m, { key, project: p.project, place: p.place, name: p.fan ? `${name} ×${p.fan.length}` : name }])
            const gone = () => setMaking(m => m.filter(x => x.key !== key))
            // a race: a workspace per agent, then Compare
            // a PR whose branch a workspace has already: that one, a click away
            const got = await (p.fan
              ? call<WorkspaceView[]>('wsFan', { ...p, presets: p.fan })
              : api.callKept<WorkspaceView>('wsNew', p as Record<string, unknown>).then(
                  w => ('kept' in w ? [] : [w]), // the remote page offline: in its outbox (outbox.ts), made once the Mac is back
                  e => {
                    const there = (e as Error).message.match(/checked out in workspace (\S+)$/)?.[1]
                    toast((e as Error).message, there ? () => (setWsId(there), setDialog(null)) : undefined, 'Open it', false, true)
                    throw e
                  },
                )
            ).finally(gone)
            if (!got.length) return setDialog(d => (d !== 'new' ? d : null)), setNewInit(undefined), toast('Offline: the new workspace starts when the Mac is back')
            if (newInit?.suggested) void call('suggestAnswer', { ...newInit.suggested, act: 'started', made: got[0].id }).catch(() => {}) // #5: Edit first's: its card goes
            if (page !== made.current.page) {
              // closed meanwhile: you went on with something else, which keeps the focus; the new one is a click away
              setReveal(r => [...r, ...got.map(w => w.id)])
              return toast(`${wsName(got[0])}${got.length > 1 ? ` and ${got.length - 1} more` : ''} ready`, () => showNew(got[0].id, ...got.slice(1).map(w => w.id)), 'Open', true)
            }
            showNew(got[0].id, ...got.slice(1).map(w => w.id))
            ;(pj => pj?.cfgWait && void cfgSheet(pj))(view?.projects.find(x => x.id === got[0].project))
            setDialog(d => (d !== 'new' ? d : p.fan && got[0].race ? { compare: got[0].race } : null))
            setNewFor(undefined)
            setNewInit(undefined)
            setNewImages([])
          }}
        />
      )}
      {ws && gallery === ws.id && ws.storage && (
        <ArtifactsBar
          key={artAt?.path ?? ''}
          start={artAt?.path}
          ws={ws.id}
          n={ws.artifacts ?? 0}
          links={ws.links}
          onClose={() => setGallery(null)}
          api={{
            list: () => api.call<Artifact[]>('artifactList', { ws: ws.id }), ...(hasCap(view, 'art.mark') && { mark: o => call('artMark', { ws: ws.id, ...o }) }),
            read: (path, media) => api.call<FileContent>('fileRead', { ws: ws.id, path, storage: true, media }),
            stat: path => api.call<{ size: number; at?: number }>('fileRead', { ws: ws.id, path, storage: true, stat: true }),
            open: path => openIn('default', { ws: ws.id, file: path, storage: true }),
            editor: path => openIn('editor', { ws: ws.id, file: path, storage: true }),
            reveal: bridge?.openPath && (path => revealArt(ws, path)),
            files: artifactsInFiles,
            menu: path => artMenu(ws, path),
            ...(rmOk(ws) && { remove: paths => rmArts(ws, paths) }),
            copy,
            page: path => (inViewer(path) ? artPage(ws, path) : undefined),
            comment: text => panelApi(ws).toPrompt(text).then(() => setGallery(null), e => (fail(e), Promise.reject(e))), // #3: its notes into the agent's prompt
            shot: png => panelApi(ws).saveImage(png), // #7: a frame with its marks: its path, named in the notes
            unlink: url => api.call('linkRm', { ws: ws.id, url }),
            external: bridge?.openPath && (path => inBrowser(ws, path)), // HTML as its file (file://), as the right click's
            canvas: ws.host ? undefined : path => artProps(ws, { path }, () => {}).onCanvas?.(),
            drag: bridge?.dragOut && !ws.host ? path => bridge!.dragOut!(`${ws.storage}/${path}`, ws.storage!) : undefined,
            quick: bridge?.quickLook && !ws.host ? path => bridge!.quickLook!(`${ws.storage}/${path}`) : undefined, // U14: Space on a card
            // U26: From Laki's rows: the Proof card (on its tab), a brief's page
            proof: (t => t && (() => (setGallery(null), selectTab(t))))(view.tabs.find(t => t.id === ws.proof?.tab)),
            brief: briefsHere(view, ws) ? id => (setGallery(null), setDialog({ brief: { ws: ws.id, id } })) : undefined,
          }}
        />
      )}
      {artView && (w => w && <ArtifactView key={`${w.id}/${artView.path}`} {...artProps(w, artView, () => setArtView(null))} onClose={() => setArtView(null)} />)(view.workspaces.find(x => x.id === artView.ws))}
    </>
  )
}

// the dialogs over everything (and the keys overlay, between them as it always was)
export function Dialogs({ app }: { app: AppCtx }) {
  const { addTimer, byId, call, notesOn, specsOn, reviewGo, checking, copy, dialog, done, earn, extInserts, gated, prAct, setAuto, hereCtx, live, narrow, newTab, newWs, overlapsAt, panelApi, prFix, projOf, radarKey, radarOf, restart, selectTab, setDialog, setOverlapsAt, setRadarHid, setSideOpen, setTimer, settings, setVideo, setShows, setWsId, showNew, tab, timers, toast, touch, view, ws, setRead, restore, updateWs, inBrowser, inViewer, openFile, setArtView, showPanel } = app
  const shipStays = !app.narrow && hasCap(view, 'ship.steps') // V106: the sheet shows its steps
  useBriefs(ws?.id, dialog === 'palette' && briefsHere(view, ws)) // ⌘K's Briefs: <title>, read as it opens
  useDesktopSync(view, ws) // Desktops (Labs): a new project's desktop, the open workspace's followed
  useBotAsks(view, (id, thread) => setDialog({ bots: id, thread })) // Bots (Labs): one that asks you, a notification
  // a chat search's hit: its tab in the Reader at that message; a closed tab's: its workspace, ⇧⌘T to reopen it
  const openHit = (h: ChatHit) => {
    if (!h.tab || !view.tabs.some(t => t.id === h.tab)) return void (setWsId(h.ws), toast(`${h.name} is closed: ⇧⌘T reopens it`))
    readerJump(h.tab, h)
    setRead(h.tab, 'reader')
    selectTab(h.tab)
  }
  useEffect(() => shipDone(view.tabs, undefined, reviewersKeep), [view.tabs]) // U103: the Ship sheet's kept words go with the ship that went well
  const [cloning, setCloning] = useState(false)
  const [cloneLine, setCloneLine] = useState('') // git's own progress, as it clones (the daemon's cloneProgress)
  useEffect(() => (cloning ? api.on(m => m.ev === 'cloneProgress' && setCloneLine(String(m.line))) : setCloneLine('')), [cloning])
  // a sep: name it (a new one goes at the top: groups are made from the project's ⋯ only), or rename it
  // template: the default prompt template of a new workspace under it ('' none)
  // a group's name and defaults (Edit group: template, agent, where, permission mode, model, effort, base; '' none)
  const sepName = async (o: { sep: string; id?: string }, name: string, d: Partial<Sep>) => {
    const p = view!.projects.find(p => p.id === o.sep)
    if (!p) return
    const own = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v || undefined])) as Partial<Sep> // '' drops it
    if (o.id) return void (await call('projectSet', { id: p.id, seps: p.seps?.map(x => (x.id === o.id ? { ...x, name, ...own } : x)) }))
    const id = `sep-${Math.random().toString(36).slice(2, 10)}`
    const ids = [id, ...rowsOf(p, view!.workspaces).map(x => x.id)]
    await call('projectSet', { id: p.id, seps: [...(p.seps ?? []), { id, name, ...own }], rows: ids })
  }
  // inDialog: Check overlaps' (no Hide: that's the radar's marks; Open closes it)
  const radarMenu = (w: WorkspaceView, list = radarOf(w), inDialog = false): MenuItem[] =>
    list.flatMap((c, i): MenuItem[] => {
      const o = c.ws ? view.workspaces.find(x => x.id === c.ws) : undefined
      const where = `${c.file} (${spanText(c.theirs)} there, ${spanText(c.mine)} here)`
      const hide: MenuItem[] = inDialog ? [] : [{ label: 'Hide until it changes', icon: 'eye', tip: 'Shows again when either side changes those lines', run: () => setRadarHid(h => [...h, radarKey(w, c)]) }]
      if (c.migration) {
        const whose = o ? ` in ${wsName(o)}` : ` on ${c.base}`
        return [
          ...(i ? [null] : []),
          { head: migrationWords(c, whose) },
          { label: "Tell this one's agent to renumber", icon: 'send', sub: c.file, tip: 'Both files named; it regenerates the schema too', run: () => void call('send', { target: w.id, whenIdle: true, soon: true, text: migrationAsk(c, whose) }).then(() => done('Told its agent'), () => {}) },
          ...(o ? [{ label: `Open ${wsName(o)}`, icon: 'arrowUpRight', sub: c.migration.theirs, run: () => (setWsId(o.id), inDialog && setOverlapsAt(null)) } as MenuItem] : []),
          ...hide,
        ]
      }
      if (!o)
        return [
          ...(i ? [null] : []),
          { head: `${c.base} changed ${c.file} since this branched` },
          { label: `Ask the agent to merge ${c.base} in`, icon: 'gitMerge', sub: `${spanText(c.theirs)} there, ${spanText(c.mine)} here`, tip: 'Sent at once if the agent takes it, else when its turn ends', run: () => void call('send', { target: w.id, whenIdle: true, soon: true, text: `${c.base} has changed ${where} since this branch started, where you change it too. Merge ${c.base} in now (git merge ${c.base}; no rebase, no force push), resolve any conflicts keeping what both sides meant, run what you can locally, then say what changed.` }).then(() => toast('Sent to the agent'), () => {}) },
          ...hide,
        ]
      const tell = (to: WorkspaceView, other: WorkspaceView, mine: Collision['mine'], theirs: Collision['theirs']) =>
        void call('send', { target: to.id, whenIdle: true, soon: true, text: `Heads up: workspace ${wsName(other)} (branch ${other.branch}) also changes ${c.file}, ${spanText(theirs)}, where you change ${spanText(mine)}. Both will merge into ${to.base}. Read its change with \`laki diff ${other.id}\` and keep yours compatible with it; tell me if you can't.` }).then(() => toast(`Sent to ${wsName(to)}'s agent`), () => {})
      return [
        ...(i ? [null] : []),
        { head: `${wsName(o)} changes ${c.file} too` },
        { label: `Open ${wsName(o)}`, icon: 'arrowUpRight', sub: `${spanText(c.theirs)} there, ${spanText(c.mine)} here`, run: () => (setWsId(o.id), inDialog && setOverlapsAt(null)) },
        { label: "Tell this one's agent", icon: 'send', tip: `Sends it where ${wsName(o)}'s change is, to build on`, run: () => tell(w, o, c.mine, c.theirs) },
        { label: `Tell ${wsName(o)}'s agent`, icon: 'send', run: () => tell(o, w, c.theirs, c.mine) },
        ...hide,
      ]
    })
  return (
    <>
      {dialog === 'project' && (
        <AddProject
          onClose={() => setDialog(null)}
          onAdd={async path => {
            const p = await call<Project>('projectAdd', { path })
            newWs(p.id) // as a picked folder goes
          }}
        />
      )}
      {(dialog === 'files' || dialog === 'search') && ws && <FileFinder key={dialog} text={dialog === 'search'} where={ws.name || ws.id} files={() => api.call<FileList>('files', { ws: ws.id })} search={o => api.call<TextFound>('fileSearch', { ws: ws.id, ...o })} searchAll={o => api.call<TextFoundAll>('fileSearchAll', { project: ws.project, ...o })} onPickIn={(id, path, line) => (w => w && (setWsId(w.id), panelApi(w).preview(path, line)))(view.workspaces.find(x => x.id === id))} onPick={(path, line) => panelApi(ws).preview(path, line)} onClose={() => setDialog(null)}
        chats={q => call('chatSearch', { q })} onChat={openHit} {...(notesOn && { notes: (q: string) => call('noteList', { q }), onNote: (note: string) => setDialog({ note }) })} memory={[...(view.projects.find(x => x.id === ws.project)?.memory ?? []).map(m => ({ text: m.text, project: ws.project })), ...(settings.memory ?? []).map(m => ({ text: m.text }))]} onMemory={proj => setDialog(proj ? { project: proj, tab: 'memory' } : { section: 'memory' })} />}
      {dialog === 'chats' && (
        <ChatSearch
          search={(q, kinds, wait) => call<{ hits: OmniHit[]; more?: OmniKind[]; late?: OmniKind[]; diffs?: { searched: number; of: number } }>('omniSearch', { q, ...(wait && { wait }), kinds: kinds ?? [...(['chat', 'diff', ...(hasCap(view, 'omni.artifact') ? ['artifact'] : [])] as OmniKind[]), ...(notesOn ? (['note'] as OmniKind[]) : []), ...(specsOn ? (['spec'] as OmniKind[]) : [])] })}
          wsName={id => (w => (w ? wsName(w) : id))(view.workspaces.find(w => w.id === id))}
          archived={id => !!view.workspaces.find(w => w.id === id)?.archived}
          onOpen={openHit}
          onNote={notesOn ? note => setDialog({ note }) : undefined}
          onSpec={specsOn ? h => setDialog({ specs: h.project, kind: h.planKind, slug: h.slug }) : undefined}
          onDiff={(id, path) => (w => w && (reviewGo(w), reviewFileGo(id, path)))(view.workspaces.find(w => w.id === id))}
          onArtifact={h => {
            // at its line in the side panel; a page, a Word file and an archived workspace's in the viewer; a deleted one's where they're kept
            const w = h.dir ? undefined : view.workspaces.find(w => w.id === h.ws)
            if (!w) return setDialog({ section: 'resources' })
            if (w.archived || !h.line) return inViewer(h.path) ? setArtView({ ws: w.id, path: h.path }) : inBrowser(w, h.path)
            setWsId(w.id), openFile({ ws: w.id, path: h.path, storage: true, line: h.line }), showPanel('files')
          }}
          onRestore={h => void restore(h.ws).then(() => openHit(h))}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'toolbar' && (
        <Lazy quiet title="Customize toolbar" onClose={() => setDialog(null)}>
          <ToolbarSheet app={app} onClose={() => setDialog(null)} />
        </Lazy>
      )}
      {dialog === 'drafts' && (
        <Lazy quiet title="Drafts" onClose={() => setDialog(null)}>
          <DraftsSheet app={app} onClose={() => setDialog(null)} />
        </Lazy>
      )}
      {(dialog === 'shown' || (typeof dialog === 'object' && dialog && 'shown' in dialog)) && (
        <Lazy quiet title="Recently shown" onClose={() => setDialog(null)}>
          <RecentShown
            tab={dialog === 'shown' ? undefined : (t => t && { id: t.id, name: t.name })(byId(dialog.shown))}
            onShow={w => setShows(q => showNow(q, { ...w, key: Date.now() + Math.random() }))}
            onGone={files => toast(`Not there any more: ${files.join(', ')}`)}
            onClose={() => setDialog(null)}
          />
        </Lazy>
      )}
      {dialog === 'recent' && (
        <Lazy quiet title="Recent actions" onClose={() => setDialog(null)}>
          <RecentActions onClose={() => setDialog(null)} />
        </Lazy>
      )}
      {dialog === 'archived' && (
        <Lazy quiet title="Archived workspaces" onClose={() => setDialog(null)}>
          <Archived app={app} onClose={() => setDialog(null)} />
        </Lazy>
      )}
      {dialog === 'branches' && (
        <Lazy quiet title="Branches" onClose={() => setDialog(null)}>
          <Branches onClose={() => setDialog(null)} />
        </Lazy>
      )}
      {typeof dialog === 'object' && dialog && 'conflicts' in dialog && (
        <Lazy quiet title="Conflicts" onClose={() => setDialog(null)}>
          <Conflicts app={app} ws={dialog.conflicts} onClose={() => setDialog(null)} />
        </Lazy>
      )}
      {dialog === 'palette' && <Palette items={paletteItems(app)} setting={r => settingItem(app, r)} view={view} forName={ws ? wsName(ws) : undefined} here={ws?.id} onClose={() => setDialog(null)} onNew={(project, prompt) => void said(api.call<WorkspaceView>('wsNew', { project, prompt, name: nameOf(prompt) }).then(w => setWsId(w.id)), 'Not made')} />}
      <KeyOverlay on={settings.keyOverlay !== false && !narrow && !touch && !dialog} keys={settings.keys} rowAt={app.wsAt} />
      {dialog === 'ship' && ws && (
        <ShipSheet
          key={ws.id /* V106: a running ship's sheet leaves the sidebar usable: another workspace's is its own */}
          ws={ws}
          onShow={shipStays ? id => (t => t && selectTab(t))(view.tabs.find(x => x.id === id)) : undefined}
          onAgent={view.tabs.some(t => t.workspace === ws.id && t.kind === 'agent' && t.status !== 'exited') ? text => call('send', { target: ws.id, whenIdle: true, soon: true, text }).then(() => (setDialog(null), toast('Sent to its agent: ship again once it is done'))) : undefined}
          title={`Ship ${wsName(ws)}`}
          busy={checking === `ship:${ws.id}` ? <GateTime ws={ws.id} step="ship" gating={ws.gating} /> : undefined}
          land={prAllows(projOf(ws)?.config, 'land')}
          merge={prAllows(projOf(ws)?.config, 'merge')}
          held={view.tabs.filter(t => t.workspace === ws.id && t.riskHeld)}
          paused={ws.gitOp && <GitOpStrip ws={ws} onAct={how => app.gitOpAct(ws, how)} onHand={bridge && hasCap(view, 'conflicts') ? () => setDialog({ conflicts: ws.id }) : undefined} />}
          onLine={t => (reviewGo(ws), reviewFileGo(ws.id, t.riskHeld!.file, t.riskHeld!.n))}
          onMerge={() => void prAct(ws, 'merge')}
          onLand={() => void setAuto(ws, 'autoLand', true)}
          onUpdate={() => updateWs(ws)}
          onPull={() => app.pullWs(ws)}
          onOverlaps={() => setOverlapsAt({ w: ws.id, list: radarOf(ws) })}
          call={call}
          onClose={() => setDialog(null)}
          onShip={async ({ autoLand, autoFix, ...a }) => {
            const t = await gated(ws, 'ship', force => call<TabView | { held: GateHeld[] } | { secrets: SecretFound[] } | { hooks: string[] }>('ship', { ws: ws.id, ...a, force }))
            if (!t || !('id' in t)) return t // the secret check's finds: the sheet shows them
            // the PR's switches as the sheet left them (a PR the ship opens takes them)
            if (a.mode === 'pr') for (const [k, v] of [['autoLand', autoLand], ['autoFix', autoFix]] as const) if (!!ws[k] !== v) call('wsSet', { id: ws.id, [k]: v }).catch(() => {})
            if (!shipStays) setDialog(null), selectTab(t)
            return t
          }}
        />
      )}
      {overlapsAt &&
        (w =>
          w && (
            <Modal title={`Collision radar · ${wsName(w)}`} onClose={() => setOverlapsAt(null)} sheet>
              {overlapsAt.err ? (
                <p className="warn small">{overlapsAt.err}</p>
              ) : !overlapsAt.list ? (
                <p className="muted small">Comparing its changes with {projOf(w)?.name}'s other worktrees and with {w.base ?? 'its base'}…</p>
              ) : !overlapsAt.list.length ? (
                <p className="muted small">None: no other worktree of {projOf(w)?.name} changes the same lines, and {w.base ?? 'its base'} hasn't changed them since it branched.</p>
              ) : (
                <div className="overlaps">
                  {radarMenu(w, overlapsAt.list, true).map((it, i) =>
                    !it ? null : 'head' in it ? (
                      <b key={i} className="overlaps-head">
                        {it.head}
                      </b>
                    ) : 'run' in it && it.run ? (
                      <button key={i} className="overlaps-act" data-tip={it.tip} onClick={it.run}>
                        {it.icon && <Icon name={it.icon} />} {it.label}
                        {it.sub && <span className="muted small">{it.sub}</span>}
                      </button>
                    ) : null,
                  )}
                </div>
              )}
            </Modal>
          ))(view.workspaces.find(x => x.id === overlapsAt.w))}
      {dialog === 'video' && (
        <Prompt
          title="Watch a YouTube video"
          placeholder="https://www.youtube.com/watch?v=…"
          hint="It plays at the bottom of the sidebar, beside your work; × closes it."
          onClose={() => setDialog(null)}
          onSubmit={async link => {
            const src = youtubeEmbed(link)
            if (!src) {
              toast('Not a YouTube link: a video, a short or a playlist')
              throw new Error('not YouTube') // the dialog stays open
            }
            setVideo({ src, play: true, at: Date.now() })
            earn('video')
            setSideOpen(true) // asked for from ⌘K with the sidebar hidden: shown, not just heard
            setDialog(null)
          }}
        />
      )}
      {dialog && typeof dialog === 'object' && 'timerCmd' in dialog && ws && (
        <Prompt
          title="When it ends, run"
          placeholder="say 'time is up' · npm test · open https://…"
          hint={`Runs through your login shell in ${wsName(ws)}, in a tab of its own (it closes when the command succeeds).`}
          initial={timers.find(t => t.id === dialog.timerCmd)?.cmd}
          onClose={() => setDialog(null)}
          onSubmit={async cmd => {
            setTimer(dialog.timerCmd, x => ({ ...x, then: 'command', cmd, ws: ws.id }))
            setDialog(null)
          }}
        />
      )}
      {(dialog === 'timer' || dialog === 'importantTimer') && (
        <TimerDialog
          key={dialog}
          where={ws ? wsName(ws) : undefined}
          important={dialog === 'importantTimer'}
          onClose={() => setDialog(null)}
          onStart={(ms, cmd, note, important) => {
            addTimer(ms, { ...(cmd && ws && { then: 'command' as const, cmd, ws: ws.id }), ...(note && { note }), ...(important && { important }) })
            setDialog(null)
          }}
        />
      )}
      {dialog && typeof dialog === 'object' && 'remind' in dialog && (
        <RemindDialog
          name={wsName(live.find(w => w.id === dialog.remind) ?? { id: dialog.remind })}
          onClose={() => setDialog(null)}
          onPick={ms => {
            addTimer(ms, { then: 'remind', ws: dialog.remind })
            setDialog(null)
            done(`I'll remind you at ${clock(Date.now() + ms)}`)
          }}
        />
      )}
      {dialog && typeof dialog === 'object' && 'message' in dialog && (
        <MessageManyDialog
          to={dialog.message.flatMap(id => (w => (w ? [w] : []))(live.find(x => x.id === id))).map(w => (t => ({ ws: w.id, name: wsName(w), tab: t?.id, status: t?.status }))(view.tabs.find(t => t.workspace === w.id && t.kind === 'agent')))}
          complete={to => (t => completeOf(view, { ws: t?.workspace, agent: t?.preset }))(view.tabs.find(x => x.id === to))}
          onSend={(to, text) => api.call<{ queued?: number; steered?: boolean }>('send', { target: to.tab, text, whenIdle: true, steer: true }) /* no toast: a failure stays in the dialog */}
          onDone={(n, q) => done(`Sent to ${n} workspace${n === 1 ? '' : 's'}${q ? `: ${q} queued until ${q === 1 ? 'its' : 'their'} turn ends` : ''}`)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog && typeof dialog === 'object' && 'sendLater' in dialog && (() => {
        const old = timers.find(t => t.id === dialog.edit)
        const agents = [
          ...(view?.tabs ?? []).filter(t => t.workspace === dialog.sendLater && t.kind === 'agent' && (t.status !== 'exited' || t.id === old?.tab)).map(t => ({ id: t.id, name: t.name })),
          ...(aiOn(settings) || old?.tab === 'ai' ? [{ id: 'ai', name: 'Laki AI' }] : []),
        ]
        const w = live.find(x => x.id === dialog.sendLater)
        const picks = mergeActions(settings.actions, view?.projects.find(p => p.id === w?.project)?.config?.actions).filter(a => a.target !== 'shell') // Run ▾'s agent actions
        return (
          <SendLaterDialog
            agents={agents}
            tab={old?.tab ?? dialog.to ?? (agents.some(t => t.id === tab?.id) ? tab!.id : undefined)}
            text={old?.text ?? dialog.text}
            at={old?.end}
            picks={picks}
            inserts={to => (t => extInserts(to === 'ai' ? hereCtx() : { ws: t?.workspace, tab: t?.id }))(view.tabs.find(x => x.id === to))}
            complete={to => (to === 'ai' ? completeOf(view, { project: w?.project }) : (t => completeOf(view, { ws: t?.workspace, agent: t?.kind === 'agent' ? t.preset : undefined }))(view.tabs.find(x => x.id === to)))}
            onClose={() => setDialog(dialog.back ?? null)}
            on={old?.when?.until}
            pr={w?.pr?.state === 'OPEN' ? w.pr.number : undefined}
            others={live.filter(x => x.id !== w?.id && !x.archived && view.tabs.some(t => t.workspace === x.id && t.kind === 'agent')).map(x => ({ id: x.id, name: wsName(x) }))}
            onPick={o => {
              if (old) setTimer(old.id, x => ({ ...x, tab: o.tab, text: o.text, ...(o.on ? { on: o.on } : { when: undefined, end: Date.now() + o.ms, ms: o.ms }) }))
              else addTimer(o.ms, { then: 'send', ws: dialog.sendLater, tab: o.tab, text: o.text, on: o.on })
              setDialog(dialog.back ?? null) // from the AI page: back there
              done(`It goes to ${agents.find(t => t.id === o.tab)?.name ?? 'the agent'} ${o.on ? `once ${laterWords({ until: o.on, pr: w?.pr?.number }, id => (x => (x ? wsName(x) : id))(live.find(x => x.id === id)))}` : `at ${clock(Date.now() + o.ms)}`}`)
            }}
          />
        )
      })()}
      {typeof dialog === 'object' && dialog && 'timerNote' in dialog && (
        <Prompt
          title="The timer's message"
          initial={timers.find(t => t.id === dialog.timerNote)?.note ?? ''}
          placeholder="Go out · Stretch · Check the oven"
          hint="On its bar, and what it says as it ends."
          onClose={() => setDialog(null)}
          onSubmit={async typed => {
            setTimer(dialog.timerNote, x => ({ ...x, note: typed.trim().slice(0, 120) || undefined }))
            setDialog(null)
          }}
        />
      )}
      {typeof dialog === 'object' && dialog && 'timer' in dialog && (
        <Prompt
          title="Start this timer over with"
          placeholder="25 · 1h 30m · 90s"
          hint="Minutes, or with units (h, m, s); up to a day. It starts at once."
          onClose={() => setDialog(null)}
          onSubmit={async typed => {
            const ms = parseDuration(typed)
            if (!ms) {
              toast('A length like 25, 1h 30m or 90s, up to 24 hours')
              throw new Error('no length') // the dialog stays open
            }
            restart(dialog.timer, ms)
            setDialog(null)
          }}
        />
      )}
      {dialog === 'custom' && ws && (
        <Prompt
          title="New tab: command"
          placeholder="aider --model sonnet"
          hint="Runs through your login shell, in the workspace."
          onClose={() => setDialog(null)}
          onSubmit={async cmd => {
            setDialog(null)
            await newTab('custom', cmd)
          }}
        />
      )}
      {dialog && typeof dialog === 'object' && 'rename' in dialog && byId(dialog.rename) && (
        <Prompt
          title="Rename"
          initial={byId(dialog.rename)!.name}
          onClose={() => setDialog(null)}
          onSubmit={async name => {
            await call('tabSet', { id: dialog.rename, name })
            setDialog(null)
          }}
        />
      )}
      {dialog && typeof dialog === 'object' && 'sep' in dialog && (() => {
        const p = view.projects.find(p => p.id === dialog.sep)
        const s = p?.seps?.find(x => x.id === dialog.id)
        const tpls = templatesFor(settings.templates, p?.config?.templates, p?.repoTemplates)
        return (
        <GroupEdit
          title={dialog.id ? 'Edit group' : 'New group'}
          hint={dialog.id ? undefined : 'A named line between workspaces. Drag it, or them, to sort.'}
          name={s?.name}
          picks={{ template: s?.template, preset: s?.preset, where: s?.where, perm: s?.perm, model: s?.model, effort: s?.effort, base: s?.base }}
          templates={tpls.map(t => t.name)}
          presets={view.presets.filter(x => profileOn(view.settings, x)).map(x => ({ name: x.name, agent: x.agent }))}
          git={p?.git !== false}
          onClose={() => setDialog(null)}
          onSubmit={async (name, picked) => {
            await sepName(dialog, name, Object.fromEntries(Object.entries(picked).map(([k, v]) => [k, v.trim()])) as Partial<Sep>)
            setDialog(null)
          }}
        />
        )
      })()}
      {dialog && typeof dialog === 'object' && 'notes' in dialog && (p => p && <ProjectNotes name={p.name} notes={p.notes ?? ''} onSave={notes => call('projectSet', { id: p.id, notes })} onClose={() => setDialog(null)} />)(view?.projects.find(p => p.id === dialog.notes))}
      {dialog && typeof dialog === 'object' && 'importChats' in dialog && (p =>
        p && (
          <ImportChats
            name={p.name}
            wsName={id => (w => (w ? wsName(w) : "the project's folder"))(view.workspaces.find(w => w.id === id))}
            load={() => call('chatList', { project: p.id })}
            onClose={() => setDialog(null)}
            onImport={async ids => {
              const made = await call<{ id: string; workspace: string }[]>('chatImport', { project: p.id, ids })
              setDialog(null)
              if (made[0]) (showNew(made[0].workspace), selectTab(made[0])) // by ref: the view hasn't the tab yet
              done(`${made.length} chat${made.length === 1 ? '' : 's'} imported`)
            }}
          />
        ))(view.projects.find(p => p.id === dialog.importChats))}
      {dialog && typeof dialog === 'object' && 'importWt' in dialog && (p =>
        p && (
          <ImportWorktrees
            name={p.name}
            load={() => call('worktreeList', { project: p.id })}
            onClose={() => setDialog(null)}
            onImport={async paths => {
              const made = await call<{ id: string }[]>('worktreeImport', { project: p.id, paths })
              setDialog(null)
              done(`${made.length} worktree${made.length === 1 ? '' : 's'} imported`)
            }}
          />
        ))(view.projects.find(p => p.id === dialog.importWt))}
      {dialog === 'clone' && ( // U7: Welcome's and ⌘K's
        <Prompt
          title="Clone a repository"
          placeholder="https://github.com/owner/repo, git@host:owner/repo.git, or owner/repo"
          hint={(cloning && cloneLine) || 'Cloned with your own git (gh for owner/repo, with its sign-in), then added as a project.'}
          picks={[{ label: 'Into', none: '~/code, else beside your last project', options: [], free: true }]}
          busy={cloning ? 'Cloning…' : undefined}
          onClose={() => setDialog(null)}
          onSubmit={async (url, [into]) => {
            setCloning(true)
            const p = await call<{ id: string }>('projectClone', { url, into }).finally(() => setCloning(false)) // a failure: the toast says git's last line
            setDialog(null)
            newWs(p.id)
          }}
        />
      )}
      {dialog === 'newProject' && ( // #10: Welcome's and ⌘K's
        <Prompt
          title="New project"
          placeholder="my-app"
          hint="A folder by that name, git with a first commit, added as a project; then its new-workspace page opens."
          note={(name, [into]) => api.call('projectNewIn', { name, into }).then(r => (r.repo ? `Inside another git repository, ${r.repo}${r.ignored ? ', which ignores this folder' : ': a repository in a repository'}` : ''))}
          picks={[{ label: 'Into', none: '~/code, else beside your last project', options: [], free: true }]}
          onClose={() => setDialog(null)}
          onSubmit={async (name, [into]) => {
            const p = await call<{ id: string }>('projectNew', { name, into })
            setDialog(null)
            newWs(p.id)
          }}
        />
      )}
      {dialog && typeof dialog === 'object' && 'attachPr' in dialog && (w => w && (
        <Prompt
          title="Attach a pull request"
          placeholder="https://github.com/owner/repo/pull/12, or 12"
          hint={`Its URL, or its number in this repo. Its status and checks show here; the PR switches work when its branch is this workspace's (${w.branch}).`}
          onClose={() => setDialog(null)}
          onSubmit={async pr => {
            const r = await call<{ number: number; linked: boolean }>('prAttach', { ws: w.id, pr })
            setDialog(null)
            done(`PR #${r.number} attached${r.linked ? ': only linked, its branch is another one' : ''}`)
          }}
        />
      ))(live.find(w => w.id === dialog.attachPr))}
      {dialog && typeof dialog === 'object' && 'ciLog' in dialog && (w => w && (
        <CiLog
          key={dialog.job}
          name={dialog.name}
          url={dialog.url}
          load={() => api.call<string | { text: string; cut?: string }>('prLog', { ws: w.id, job: dialog.job, whole: true }) /* its failure shows in it, not as a toast */}
          files={() => api.call<{ files: string[] }>('files', { ws: w.id }).then(r => r.files)}
          onFile={(path, line) => (setDialog(null), panelApi(w).preview(path, line))}
          onSend={() => prFix(w, 'ci', dialog.job)}
          onOpen={openExternal}
          copy={copy}
          onClose={() => setDialog(null)}
        />
      ))(live.find(w => w.id === dialog.ciLog))}
      {dialog && typeof dialog === 'object' && 'wsTools' in dialog && (w => w && <ToolsDialog ws={w} project={view?.projects.find(p => p.id === w.project)} all={settings.mcp} profile={(t => t && (t.profile ?? t.preset))(view?.tabs.find(t => t.workspace === w.id && t.kind === 'agent'))} onClose={() => setDialog(null)} />)(live.find(w => w.id === dialog.wsTools))}
      {dialog && typeof dialog === 'object' && 'phoneAt' in dialog && (
        <Modal title="Continue on phone" onClose={() => setDialog(null)} className="phone-at">
          <p className="hint">Scan with a phone that's signed in to remote access: it opens {dialog.name} there.</p>
          <QR text={dialog.phoneAt} label={`${dialog.name} on your phone`} />
          <button type="button" className="small" onClick={() => copy(dialog.phoneAt)}>Copy link</button>
        </Modal>
      )}
      {dialog && typeof dialog === 'object' && 'renameWs' in dialog && live.some(w => w.id === dialog.renameWs) && (
        <Prompt
          title="Rename workspace"
          hint="Only the name shown here: the folder and branch keep the id. Enter the id to go back to it."
          initial={(w => w.name || w.id)(live.find(w => w.id === dialog.renameWs)!)}
          onClose={() => setDialog(null)}
          onSubmit={async name => {
            await call('wsSet', { id: dialog.renameWs, name })
            setDialog(null)
          }}
        />
      )}
    </>
  )
}
