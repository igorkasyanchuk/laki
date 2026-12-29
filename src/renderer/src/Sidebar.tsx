// The sidebar: its head, the picked rows' bar, Needs you, Pinned, each project's workspaces (its groups, the ones being
// made), the timers and the foot (Sidebar), and what its rows are made of (sideOf: a workspace's row, a group's head,
// the peek card App shows over everything). App renders them with what appCtx.ts says they read.
import { gateAt, GateTime } from './GateTime'
import { botRows } from '../../shared/botRows'
import { plainLine } from '../../shared/island'
import { ServersSide } from './RemoteServers'
import { ToolGroup } from './TabBar'
import { desktopElsewhere, desktopMenu, useDesktop } from './desktops'
import { PwaBar } from './pwa'
import type { menusOf } from './menus'
import type { DetachedKept, WorkspaceView, GateHeld, Stat, Project, Sep, TabView, PR, View } from '../../shared/types'
import { laterWords, aiOn, capSpent, tallyOf, capText, costWords, FOLD_AFTER, GOAL_SAYS, HOME_ACCOUNT, TRASH_FAILED } from '../../shared/types'
import { Fold, Num, ask, askText, badgesShown, cardMorph, choose, chooseRows, type IconName, type MenuItem, TAB_COLORS, colorVar, Icon, TurnTime, IconButton, Elapsed, ProjectMark, act, ScrollEdge, MidText, useFlip, Kept } from './ui'
import { type AppBase, type AppCtx, clip, type Find, STEP_ICON, MINUTES, ONLY, span, STATE_WORDS, type Timer, TIMER_THEN, wsName , quickKind } from './appCtx'
import { aheadWords, bulkRisk, suggestedIn, detachedSaid, leftSaid, ciBreak, ciShort, hc, clock, leftClock, forgeName, rowFact, prName, prPill, pendingWords, csWord, shortPath, spins, needsSorted, pickProject, said, hiddenBadge } from './text'
import { bulkAnswer, type NeedsApi, NeedsList } from './Needs'
import { reviewFileGo } from './reviewFile'
import { secretLabel } from '../../shared/env'
import { api, bridge, openExternal } from './api'
import { rollup, rowGlyph, Glyph } from './Glyph'
import { type Collision, migrationWords, spanText } from '../../shared/overlap'
import { type CSSProperties, type DragEvent, type KeyboardEvent as ReactKey, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { hiddenNow } from '../../shared/nextStep'
import { short, prStale, prState, Avatar, PrCard, stuckTip } from './Info'
import { RowMarks, rowMarks, TurnChips, WidgetGrid, type WidgetApi } from './Widgets'
import { planCount } from '../../shared/todos'
import { phVars, sideVars, sideAttrs } from './sideLook'
import { Video, TimerBar, StopwatchBar, stepsOf, OnboardBar } from './panels'
import { isPlace } from './AppParts'
import { showPick } from '../../shared/showQueue'
import { flowWaits, opLeft, popupWaits, opWords, type StepId } from '../../shared/nextStep'
import { snoozeTimes, usualText } from '../../shared/nextStep'
import { useRowSwipe } from './swipe'
import type { SpendView } from './Spend'
import { matchWords, sideWhy, sideWords, stepIn } from './listFilter'
import { hasCap } from '../../shared/caps'
import { type Sent, sentWords } from '../../shared/queueText'
import { keptName } from './closedPages'
import { fresh, sweepNow } from './motion'
import { foldRows, recentGroups } from './fold'
import { dockRows, dockSum, workerOf } from './workers'

const STEP_CHIP: Partial<Record<StepId, string>> = { opResolve: 'Resolve', opContinue: 'Continue', answer: 'Answer', plan: 'Plan', check: 'Check', review: 'Changes', look: 'Review', merge: 'Merge' } // a row's: short

// the rows and what they need: a workspace's row, a group's, the ones being made, the peek card; several picked at
// once (⌘-click, ⇧-click), the timers' menus, the + menus
// a project's mark when it has no icon of its own: its kind's, a host's, a plain folder's, a repo's
const markOf = (p: Project): IconName => (p.kind === 'shells' ? 'terminal' : p.kind === 'browsers' ? 'globe' : p.host ? 'server' : p.git === false ? 'folder' : 'fork')

// Finder's spring-loaded folders: one drag's hover at a time, gone as it leaves or drops
const SPRING_MS = 600
let spring: { key: string; t: number } | undefined
const springOver = (key: string, go: () => void) => {
  if (spring?.key === key) return
  clearTimeout(spring?.t)
  spring = { key, t: window.setTimeout(() => ((spring = undefined), go()), SPRING_MS) }
}
const springOff = (key?: string) => void ((!key || spring?.key === key) && (clearTimeout(spring?.t), (spring = undefined)))
// R6: the scheduled tasks waiting for locked secrets (Needs you's rows), their names as Settings says them, never a value
const secretWaits = (view: View) =>
  (view.schedules ?? [])
    .filter(x => x.again?.why === 'secret' && x.on && !x.archived)
    .map(x => ({ ...x, again: { ...x.again!, names: x.again!.names?.map(n => secretLabel(n, id => view.projects.find(p => p.id === id)?.name ?? id)) } }))

// the sidebar's filter: which workspaces it shows (none on: all). only: the projects picked that are still here (one
// archived or removed meanwhile counts as none)
export function sideShows(find: Find | null, view: View, needsYou: (t: TabView) => boolean) {
  if (!find) return () => true
  const names = new Map(view.projects.map(p => [p.id, p.name]))
  const only = (find.projects ?? []).filter(id => names.has(id))
  const q = find.q.trim()
  return (w: WorkspaceView) => {
    if ((only.length && !only.includes(w.project)) || (find.client && w.client !== find.client)) return false
    const wt = view.tabs.filter(t => t.workspace === w.id)
    if (q && !matchWords(q, sideWords(w, wt, names.get(w.project)))) return false
    return find.only === 'needs' ? wt.some(needsYou) : find.only === 'busy' ? !!w.setup || wt.some(t => spins(t)) : find.only === 'pr' ? !!w.pr : true
  }
}


export function sideOf(app: AppBase & ReturnType<typeof menusOf>) {
  const { anchor, archiveLost, rmWs, busyWith, call, done, dropAgent, dropOn, find, flowsOn, fold, folded, going, keptPages, kh, kindOf, live, loseAsk, making, mark, markUnread, narrow, needAfter, needsYou, newWs, openMenu, wsTabMenu, openProject, order, peek, peekBox, peekStat, peekTimer, picked, pinned, quickNew, radarOf, rail, railKind, railOf, rawKind, reopenPage, restart, restore, reviewGo, ring, rmRow, rows, selectTab, goTab, goWs, setShows, setDialog, setPeek, setPicked, setSideOpen, setTimer, settings, setWsId, showPanel, sortedRows, sortItems, stepOf, stepsOn, termIn, termsOk, termWhere, timers, tint, toast, view, waits, widgetApi, ws, wsMenu } = app
  const peekAt = (id?: string, el?: HTMLElement) => {
    clearTimeout(peekTimer.current)
    peekTimer.current = window.setTimeout(() => {
      if (!id || !el?.isConnected) return setPeek(null)
      const r = el.getBoundingClientRect()
      setPeek({ id, top: r.top, left: (el.closest('.sidebar') ?? el).getBoundingClientRect().right + 6, oy: r.height / 2 }) // oy: it grows from its row's middle
    }, !id ? 250 : peek ? 120 : 550)
  }
  const pause = (id: string) => setTimer(id, x => (x.left === undefined ? { ...x, left: Math.max(1000, x.end - Date.now()) } : { ...x, end: Date.now() + x.left, left: undefined })) // or go on
  // several picked in the sidebar (⌘-click, ⇧-click): message, archive, mute, move to a group, delete, drag, all at once
  const pickable = (w: WorkspaceView) => rawKind(w) === 'projects' && !w.term && !w.archived
  const pickedWs = () => order.filter(w => picked.includes(w.id) && pickable(w))
  const pickRow = (w: WorkspaceView, e: { metaKey: boolean; shiftKey: boolean }) => {
    const base = picked.length ? picked : ws && ws.id !== w.id && pickable(ws) ? [ws.id] : [] // the open one starts it
    if (e.shiftKey && (anchor.current ?? ws?.id)) {
      const ids = order.filter(pickable).map(x => x.id)
      const [a, b] = [ids.indexOf(anchor.current ?? ws!.id), ids.indexOf(w.id)].sort((x, y) => x - y)
      if (a >= 0) return setPicked([...new Set([...base, ...ids.slice(a, b + 1)])])
    }
    anchor.current = w.id
    setPicked(base.includes(w.id) ? base.filter(x => x !== w.id) : [...base, w.id])
  }
  // U29: several archived or deleted at once: a row each (WsRemove's rmRow: its peek, 1.5 s at most, all at once),
  // ticked, what they come to over them (bulkRisk) with Untick risky ones; Delete's Archive instead archives the ticked
  const several = (ws_: WorkspaceView[]) => (ws_.length === 1 ? wsName(ws_[0]) : `${ws_.length} workspaces`)
  const rowsOf = async (ws_: WorkspaceView[], archive: boolean) => (rs => ({ rows: rs.map(r => r.row), risk: bulkRisk(rs.map(r => r.state), archive) }))(await Promise.all(ws_.map(w => rmRow(w, archive))))
  const pickedArchive = async () => {
    const ws_ = pickedWs()
    if (!ws_.length) return
    const { rows, risk } = await rowsOf(ws_, true)
    const { i, ids } = await chooseRows(`Archive ${several(ws_)}?`, { text: 'Their tabs stop and the worktrees are removed; the branches stay, and uncommitted files are kept for Restore.', verdict: risk, rows, risky: risk.risky.map(k => ws_[k].id), buttons: [{ label: 'Cancel' }, { label: 'Archive {n}', primary: true }] })
    if (i === 1) await archiveSome(ws_.filter(w => ids.includes(w.id)))
  }
  const archiveSome = async (ws_: WorkspaceView[]) => {
    if (!ws_.length) return
    setPicked([])
    type Archived = { dirty?: number; subs?: string[]; ignored?: string[]; held?: GateHeld[]; detached?: DetachedKept; left?: string } | null
    const kept: DetachedKept[] = [] // R110
    const left: string[] = [] // R121
    const went = (w: WorkspaceView, r: Archived) => (r?.held ? (held.push(w), null) : (r?.detached && kept.push(r.detached), r?.left && left.push(r.left), w))
    const res = await busyWith(ws_.map(w => w.id), 'archiving', () => Promise.all(ws_.map(w => call<Archived>('wsArchive', { id: w.id, ifClean: true }).then(r => ({ w, r }), (e: Error) => ({ w, r: undefined, lost: !!archiveLost(e) })))))
    const lose = res.flatMap(x => ('lost' in x && x.lost ? [x.w] : [])) // R109: git couldn't keep their files: asked about once more, below
    const dirty = res.flatMap(x => (x.r?.dirty ? [{ w: x.w, r: x.r }] : []))
    const held = res.filter(x => x.r?.held).map(x => x.w)
    let gone = res.filter(x => x.r !== undefined && !x.r?.dirty && !x.r?.held).map(x => x.w)
    kept.push(...res.flatMap(x => (x.r?.detached ? [x.r.detached] : [])))
    left.push(...res.flatMap(x => (x.r?.left ? [x.r.left] : [])))
    // R2: wsArchive keeps their uncommitted files for Restore (archiveKeep); what it can't keep is named: a submodule's
    // own changes, ignored files, and a host's whole worktree
    const n = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`
    const lost = dirty.flatMap(({ w, r }) => (r.subs || r.ignored || w.host ? [`${wsName(w)}: ${[r.subs && `${n(r.subs.length, 'submodule')} with changes`, r.ignored && n(r.ignored.length, 'ignored file'), w.host && 'its uncommitted files (on a host)'].filter(Boolean).join(', ')}`] : []))
    const text = `${dirty.length === 1 ? 'Its' : 'Their'} uncommitted files are kept for Restore; the branches stay.${lost.length ? ` Lost with the worktree: ${lost.join('; ')}.` : ''}`
    if (dirty.length && (await ask(`Archive ${dirty.length === 1 ? wsName(dirty[0].w) : `${dirty.length} more`} with uncommitted changes?`, { text, ok: 'Archive', danger: lost.length > 0 }))) {
      const more = await busyWith(dirty.map(x => x.w.id), 'archiving', () => Promise.all(dirty.map(({ w }) => call<Archived>('wsArchive', { id: w.id, ifClean: false }).then(r => went(w, r), (e: Error) => (archiveLost(e) && lose.push(w), null)))))
      gone = [...gone, ...more.filter((w): w is WorkspaceView => !!w)]
    }
    if (lose.length && (await loseAsk(lose))) {
      const more = await busyWith(lose.map(w => w.id), 'archiving', () => Promise.all(lose.map(w => call<Archived>('wsArchive', { id: w.id, ifClean: false, allowLose: true }).then(r => went(w, r), () => null))))
      gone = [...gone, ...more.filter((w): w is WorkspaceView => !!w)]
    }
    if (gone.length) done(`Archived ${several(gone)}${detachedSaid(kept)}${leftSaid(left, 'Restore brings their files back once it is gone')}${held.length ? `; ${held.map(wsName).join(', ')} held by an extension (archive it alone to see why)` : ''}`, () => Promise.all(gone.map(w => restore(w.id))))
    else if (held.length) toast(`${held.map(wsName).join(', ')} held by an extension: archive it alone to see why`)
  }
  // several deleted at once (the bar's trash, or Delete with them picked): their artifacts kept (C5, as one's own
  // delete), unless the box is ticked; kept in Deleted workspaces, Undo brings them back (wsTrashRestore); one git
  // couldn't keep there (TRASH_FAILED) is asked about once more, as rmWs does, and goes only on that Yes
  const pickedRm = async () => {
    const ws_ = pickedWs()
    if (!ws_.length) return
    const arts = ws_.reduce((n, w) => n + (w.artifacts ?? 0), 0)
    const one = ws_.length === 1
    const drop = arts && settings?.keepStorage !== false ? { label: `Also delete ${one ? 'its' : 'their'} ${arts === 1 ? 'artifact' : `${arts} artifacts`}`, on: false } : undefined
    const wts = ws_.some(w => w.kind === 'worktree') // Archive instead: worktrees only
    const { rows, risk } = await rowsOf(ws_, false)
    const { i, ids } = await chooseRows(`Delete ${several(ws_)}?`, { text: `${one ? 'Its' : 'Their'} tabs stop and the worktrees are removed (the branches stay).${drop ? ` ${one ? 'Its' : 'Their'} artifacts are kept unless you tick below.` : ''}`, verdict: risk, rows, risky: risk.risky.map(k => ws_[k].id), check: drop, buttons: [{ label: 'Cancel' }, ...(wts ? [{ label: 'Archive instead' }] : []), { label: 'Delete {n}', primary: true, danger: true }] })
    const go = ws_.filter(w => ids.includes(w.id))
    const plain = go.filter(w => w.kind !== 'worktree') // only a worktree archives: the rest left as they are, and said
    if (wts && i === 1) return (plain.length && toast(`${plain.map(wsName).join(', ')} not archived: only a worktree workspace can be`), archiveSome(go.filter(w => w.kind === 'worktree')))
    if (i !== (wts ? 2 : 1) || !go.length) return
    setPicked([])
    const rm = (w: WorkspaceView, allowLose?: true) => call<{ trashed?: boolean; detached?: DetachedKept; left?: string } | null>('wsRm', { id: w.id, ...(drop?.on && { dropArtifacts: true }), ...(allowLose && { allowLose }) }).then(x => x ?? {}, (e: Error) => (e?.message?.includes(TRASH_FAILED) ? ('trash' as const) : undefined))
    const res = await busyWith(go.map(w => w.id), 'deleting', () => Promise.all(go.map(w => rm(w))))
    const failed = go.filter((_, k) => res[k] === 'trash') // nothing of them deleted yet
    if (failed.length && (await ask(`Delete ${several(failed)} without the trash?`, { text: `${failed.map(wsName).join(', ')} couldn't be kept in Deleted workspaces (the toast says why): deleted now, their uncommitted files and unpushed commits are gone for good.`, ok: 'Delete anyway', danger: true }))) {
      const again = await busyWith(failed.map(w => w.id), 'deleting', () => Promise.all(failed.map(w => rm(w, true))))
      failed.forEach((w, k) => (res[go.indexOf(w)] = again[k]))
    }
    const gone = go.filter((_, k) => res[k] && res[k] !== 'trash') // each failure said by call's toast
    if (!gone.length) return
    const trashed = gone.filter(w => (res[go.indexOf(w)] as { trashed?: boolean }).trashed)
    const k = gone.length
    const wt = gone.some(w => w.kind === 'worktree')
    const undo = () => Promise.allSettled(trashed.map(w => call('wsTrashRestore', { id: w.id }).then(() => w))).then(b => {
      const back = b.flatMap(x => (x.status === 'fulfilled' ? [x.value] : []))
      if (back.length) done(`${several(back)} ${back.length === 1 ? 'is' : 'are'} back`)
      else throw (b[0] as PromiseRejectedResult).reason // none: not undone, it may be tried again
    })
    done(`Deleted ${several(gone)}${drop?.on ? ` and ${k === 1 ? 'its' : 'their'} artifacts` : ''}${wt ? `: ${k === 1 ? 'its branch stays' : 'their branches stay'}` : ''}${detachedSaid(gone.map(w => (res[go.indexOf(w)] as { detached?: DetachedKept }).detached))}${leftSaid(gone.map(w => (res[go.indexOf(w)] as { left?: string }).left), 'files of their own are in Deleted workspaces')}`, trashed.length ? undo : undefined)
  }
  const pickedMute = () => {
    const ws_ = pickedWs()
    const muted = !ws_.every(w => w.muted)
    Promise.all(ws_.map(w => call('wsSet', { id: w.id, muted }))).then(() => done(`${muted ? 'Muted' : 'Unmuted'} ${ws_.length} workspaces`), () => {})
  }
  // 5 files: 1 new, 1 deleted, 3 changed
  const filesText = (st: Stat) => (changed => `${st.files} ${st.files === 1 ? 'file' : 'files'}${st.made || st.gone ? `: ${[st.made && `${st.made} new`, st.gone && `${st.gone} deleted`, changed > 0 && `${changed} changed`].filter(Boolean).join(', ')}` : ''}`)(st.files - (st.made ?? 0) - (st.gone ?? 0))
  const sepMenu = (p: Project, s: Sep): MenuItem[] => [
    { colors: TAB_COLORS, value: s.color, pick: c => call('projectSet', { id: p.id, seps: p.seps?.map(x => (x.id === s.id ? { ...x, color: c } : x)) }) },
    { label: 'New workspace here…', icon: 'plus', key: 'n', run: () => newWs(p.id, { place: s.id }) },
    ...(termsOk ? [{ label: 'New terminal here', icon: 'terminal', key: 't', run: () => termIn(p, s.id) } as MenuItem] : []),
    { label: folded.includes(s.id) ? 'Expand' : 'Collapse', icon: folded.includes(s.id) ? 'chevron' : 'chevronRight', key: 'c', run: () => fold(s.id) },
    { label: 'Edit…', icon: 'pencil', key: 'e', run: () => setDialog({ sep: p.id, id: s.id }) },
    ...sortItems(s.sort, sort => call('projectSet', { id: p.id, seps: p.seps?.map(x => (x.id === s.id ? { ...x, sort } : x)) }), p.sort ?? 'manual'),
    null,
    { label: 'Remove group (keeps its workspaces)', icon: 'trash', key: 'd', danger: true, run: () => call('projectSet', { id: p.id, seps: p.seps?.filter(x => x.id !== s.id), rows: p.rows?.filter(x => x !== s.id) }) },
  ]
  // a timer's own (its bar): more time, a new length, what happens as it ends, or stop it
  const reminder = (t: Timer, w = live.find(x => x.id === t.ws)) => `Remind me about ${w ? wsName(w) : 'a gone workspace'}`
  const sendTo = (t: Timer) => (t.tab === 'ai' ? 'Laki AI' : (view?.tabs.find(x => x.id === t.tab)?.name ?? 'a gone tab'))
  const onceOf = (t: Pick<Timer, 'when'>) => laterWords(t.when!, id => (x => (x ? wsName(x) : id))(live.find(x => x.id === id)))
  const laterAgain = (t: Pick<Timer, 'id' | 'when'>) => void call('laterSet', { id: t.id, when: t.when!.until }).then(() => {}, () => {}) // F106: call says why
  const timerMenu = (t: Timer): MenuItem[] => t.then === 'send' ? [
    { head: `Sends to ${sendTo(t)} ${t.when ? `once ${onceOf(t)}` : `at ${clock(t.end)}`}` },
    ...(t.when && t.failed ? [{ label: t.over ? 'Wait another day' : 'Go on waiting', icon: 'timer', key: 'w', run: () => laterAgain(t) } as MenuItem] : []),
    { label: 'Send now', icon: 'arrowRight', key: 's', run: () => ring(t.id) },
    { label: 'Edit…', icon: 'pencil', key: 'e', run: () => setDialog({ sendLater: t.ws ?? '', edit: t.id }) },
    null,
    { label: 'Cancel it', icon: 'stop', key: 'c', danger: true, run: () => setTimer(t.id, () => null) },
  ] : t.then === 'remind' ? [
    { head: `${reminder(t)} at ${clock(t.end)}` },
    { label: 'Open the workspace', icon: 'arrowRight', key: 'o', run: () => t.ws && goWs(t.ws) },
    { label: 'Add 15 minutes', icon: 'plus', key: 'a', run: () => setTimer(t.id, x => ({ ...x, end: x.end + 900000, ms: x.ms + 900000 })) },
    null,
    { label: 'Cancel the reminder', icon: 'stop', key: 'c', danger: true, run: () => setTimer(t.id, () => null) },
  ] : [
    { head: t.left === undefined ? `Ends at ${clock(t.end, { seconds: true })}` : `Paused, ${leftClock(t.left)} left` },
    { label: t.left === undefined ? 'Pause' : 'Go on', icon: t.left === undefined ? 'pause' : 'run', key: 'p', run: () => pause(t.id) },
    { label: 'Add 5 minutes', icon: 'plus', key: 'a', run: () => setTimer(t.id, x => ({ ...x, end: x.end + 300000, ms: x.ms + 300000, ...(x.left !== undefined && { left: x.left + 300000 }) })) },
    { label: t.note ? 'Change its message…' : 'Add a message…', icon: 'pencil', key: 'm', run: () => setDialog({ timerNote: t.id }) },
    ...(t.note ? [{ label: 'Remove its message', icon: 'x', run: () => setTimer(t.id, x => ({ ...x, note: undefined })) } as MenuItem] : []),
    { label: 'Important: a card on screen', icon: 'alertCircle', key: 'i', hint: t.important ? '✓' : undefined, tip: 'As it ends, a card at the bottom right over every app, until you close it', run: () => setTimer(t.id, x => ({ ...x, important: !x.important || undefined })) },
    null,
    { head: 'Start over with' },
    ...MINUTES.map(m => ({ label: span(m * 60000), icon: 'timer', run: () => restart(t.id, m * 60000) }) as MenuItem),
    { label: 'Other length…', icon: 'pencil', key: 'o', run: () => setDialog({ timer: t.id }) },
    null,
    { head: 'When it ends' },
    ...TIMER_THEN.filter(([id]) => id !== 'command' || ws).map(([id, label, icon]) => ({ label, icon, hint: t.then === id ? '✓' : undefined, run: () => (id === 'command' ? setDialog({ timerCmd: t.id }) : setTimer(t.id, x => ({ ...x, then: id }))) }) as MenuItem), // a command runs in a workspace: none, none offered
    null,
    { label: 'Stop the timer', icon: 'stop', key: 's', danger: true, run: () => setTimer(t.id, () => null) },
  ]
  const addMenu = (): MenuItem[] => [
    { label: 'Project folder…', icon: 'folderPlus', hint: '⌘O', key: 'p', run: openProject },
    { label: 'Terminal', icon: 'terminal', key: 't', hint: 'in your home folder', run: () => quickNew('shells') },
    // F77: the ones deleted, each kept with its address (not in Recording mode; a browser elsewhere has no pages)
    (kept => (kept.length ? {
      label: 'Browser', icon: 'globe' as const, key: 'b', hint: 'any website',
      items: [
        { label: 'New browser', icon: 'plus' as const, key: 'n', run: () => quickNew('browsers') },
        { head: 'Kept' },
        ...kept.map(k => ({ label: keptName(k), icon: 'globe' as const, tip: `Opens ${k.url ?? 'an empty page'} again`, run: () => reopenPage(k), close: { label: 'Forget it. Your sign-ins stay: all browsers share them', run: () => keptPages.forget(k) } })),
      ],
    } : { label: 'Browser', icon: 'globe' as const, key: 'b', hint: 'any website', run: () => quickNew('browsers') }))(bridge && !settings.recording ? keptPages.list() : []),
  ]
  const plusMenu = (p: Project, place?: string): MenuItem[] => [
    { label: 'New workspace', icon: 'plus', key: 'n', hint: place ? undefined : kh('newWs'), run: () => newWs(p.id, place ? { place } : undefined) },
    { label: 'Terminal', icon: 'terminal', key: 't', hint: termWhere(p), run: () => termIn(p, place) },
  ]
  // ⌘J: the next tab that needs you (waiting first, then done unseen; the Dock's count), around
  // the Needs you list's cards: answered as main's notification actions do (answer refuses a menu that changed)
  const needsApi: NeedsApi = {
    toast: (text, undo) => toast(text, undo),
    botOpen: (id, thread) => setDialog({ bots: id, thread }), // Bots (Labs): one that asks you
    botStuck: (id, task, act) => call('botTaskStuck', { id, task, act }), // A196
    botAnswer: (id, ask, n, thread) => api.call('aiAnswer', { id: ask, n, chat: `bot:${id}${thread ? `:${thread}` : ''}` }), // U350
    cold: settings.coldHint !== false,
    left: { open: w => (setDialog(null), setWsId(w.id), narrow && setSideOpen(false)), push: w => void call<{ id?: string }>('ship', { ws: w.id, message: 'push', mode: 'push', files: [] }).then(r => (setWsId(w.id), r.id ? selectTab(r.id) : setDialog('ship')), () => {}) /* F86: held or a question of its hooks: the sheet says it */, ship: w => (setWsId(w.id), setDialog('ship')), rm: w => void rmWs(w) }, // F65
    suggest: api.answerOnly ? undefined : (w, s, act) => call<{ made?: string }>('suggestAnswer', { ws: w.id, id: s.id, act }).then(r => r.made && (setDialog(null), setWsId(r.made), narrow && setSideOpen(false)), () => {}), // F73: call says why
    laterDo: (l, act) => (act === 'again' ? laterAgain(l) : void (act === 'rm' ? call('laterRm', { id: l.id }) : call('laterSet', { id: l.id, at: Date.now() })).then(() => {}, () => {})), // F106: call says why
    laterOnce: onceOf,
    goWs,
    reviewAsk: api.answerOnly ? undefined : (r, act) => (act === 'hide' ? call('reviewHide', { url: r.url }) : call<{ id: string }>('reviewStart', { url: r.url }).then(w => (reviewGo(w), narrow && setSideOpen(false)))).then(() => {}, () => {}), // F103: call says why
    unanswered: (id, o) => call('unanswered', { id, ...o }), // Needs you › Unanswered (unanswered.ts)
    flowOn: f => call('flowPause', { id: f.id, source: f.source, project: f.project, on: true }).catch(e => toast((e as Error).message)), // a paused workflow's card: on again, it leaves
    flowAnswer: flowsOn ? (r, n) => api.call('flowAnswer', { id: r.id, n, ...(r.wait && 'question' in r.wait && { q: r.wait.question }) }).catch(e => toast((e as Error).message)) : undefined, // M9
    flowOpen: r => setDialog({ workflows: '', run: r.id }),
    popupOpen: id => setShows(q => showPick(q, id)),
    popupAnswer: x => void call('popupAnswer', { id: x.id, ...('choice' in x ? { choice: x.choice } : { values: x.values }) }).then(() => done(`Picked: ${x.label}`), () => {}), // M22: call's toast says why
    flowRun: f => setDialog({ workflows: '', ...(f.run ? { run: f.run } : { wf: { id: f.id, source: f.source, ...(f.project && { project: f.project }) } }) }),
    taskRun: s => call('scheduleRun', { id: s.id }).catch(e => toast((e as Error).message)), // R6: a task waiting for locked secrets, run without them
    secretsOpen: () => openExternal(`laki://settings/security?spot=${encodeURIComponent('With Laki closed')}`),
    csKeep: w => call('csKeep', { ws: w.id }).then(() => done(`${wsName(w)}'s codespace kept`), e => toast((e as Error).message)),
    csDelete: async w => (await choose(`Delete ${wsName(w)}?`, 'Its codespace goes now, with its uncommitted and unpushed work. The branch stays.', [{ label: 'Cancel' }, { label: 'Delete', primary: true, danger: true }])) === 1 && call('wsRm', { id: w.id }).then(() => done(`Deleted ${wsName(w)}`), e => toast((e as Error).message)),
    explain: aiOn(view.settings) && hasCap(view, 'ask.explain') ? t => call('askExplain', { tab: t.id }) : undefined, // a command ask's ?: Laki AI's words for it
    keep: t => void call('send', { target: t.id, text: 'continue' }).catch(() => {}),
    signIn: t => (t.signedOut?.step === 'opened' ? needsApi.open(t) : void api.call('signIn', { tab: t.id, act: 'open' }).catch(e => toast((e as Error).message))),
    signInDrop: t => void api.call('signIn', { tab: t.id, act: 'dismiss' }).catch(e => toast((e as Error).message)),
    dismiss: t => void call('failDismiss', { tab: t.id }).catch(() => {}),
    useReset: bridge && (t => void call<{ said: string }>('usageReset', { agent: t.preset, account: t.account ?? HOME_ACCOUNT }).then(r => done(r.said), () => {})), // call says a failure
    capRaise: w => void call('wsCapRaise', { ws: w.id, usd: 5, go: true }).then(r => done(r.over ? `${wsName(w)}: raised by $5, still over` : `${wsName(w)}: raised by $5, its agents continue`), e => toast((e as Error).message)),
    // a loop's Nudge: its message in a box first (yours to change), then into the running turn (steer: claude reads it as it works)
    nudge: t => void askText(`Nudge ${t.name}`, { value: `You've run ${t.loop?.cmd ?? 'that command'} ${t.loop?.n ?? 'several'} times with the same error. Stop and say what you think is wrong.`, multi: true, ok: 'Send' }).then(async text => text?.trim() && call('send', { target: t.id, text, steer: true })).catch(() => {}),
    stop: t => void call('stopAll', { tab: t.id }).catch(() => {}),
    open: (t, from) => cardMorph(from, () => (setDialog(null), selectTab(t), narrow && setSideOpen(false)), () => document.querySelector<HTMLElement>('.ask-bar') ?? document.querySelector<HTMLElement>('.tab-list > .tab.sel')),
    answer: (t, n, label, say, note) => api.call('answer', { tab: t.id, n, label, ...(say && { say }), ...(note && { note }) }).then(() => true, () => (toast('It asks something else now: open it', () => needsApi.open(t), 'Open'), false)),
    answerFor: (t, n, label) => api.call('answer', { tab: t.id, n, label }),
    pick: (t, pick, say) => void api.call('answer', { tab: t.id, pick, ...(say && { say }) }).catch(e => toast((e as Error).message, () => needsApi.open(t), 'Open', false, true)),
    permission: t => /permission/i.test(waits.current.get(t.id) ?? ''),
    guardRm: id => void call('guardRm', { id }).catch((e: Error) => toast(e.message)),
    star: t => void call('tabSet', { id: t.id, starred: !t.starred }).catch((e: Error) => toast(e.message)),
    goOn: t => (pair => (pair ? { pair, run: () => void call<{ tab: string }>('limitGoOn', { tab: t.id }).then(r => (goTab({ id: r.tab, workspace: t.workspace }), toast(`${pair} goes on here: read its draft, then send`)), (e: Error) => toast(e.message)) } : undefined))((other => view.presets.find(p => p.agent === other && !p.off)?.name)(t.preset === 'claude' ? 'codex' : t.preset === 'codex' ? 'claude' : '')),
    review: t => (setDialog(null), setWsId(t.workspace), showPanel('changes'), narrow && setSideOpen(false)),
    heldLine: t => (w => w && (reviewGo(w), reviewFileGo(w.id, t.riskHeld!.file, t.riskHeld!.n), narrow && setSideOpen(false)))(live.find(w => w.id === t.workspace)),
    seen: t => void call('seen', { tab: t.id }).catch(() => {}),
    reply: (t, text) => call<Sent>('send', { target: t.id, text, whenIdle: true, steer: true }).then(r => (needsApi.seen(t), done(sentWords(r, t.name)))), // after its turn if one started meanwhile; where you are stays
    menu: (e, items) => openMenu(e, items),
    // ✕ (until: none: till it asks something new) and Snooze (a time): out of Needs you and the counts, with Undo
    snooze: (t, until) => {
      const name = wsName(live.find(w => w.id === t.workspace) ?? { id: t.workspace })
      void call('tabSnooze', { tab: t.id, ...(until && { until }) }).then(
        () => toast(until ? `${name}: snoozed till ${new Date(until).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit', ...hc() })}` : `${name}: out of Needs you till it asks something new`, () => void call('tabSnooze', { tab: t.id, until: null }).catch(() => {}), 'Undo', true, false, 5000),
        e => toast((e as Error).message),
      )
    },
    seenAll: ts => (ts.forEach(t => needsApi.seen(t)), done(`Marked ${ts.length} as seen`, () => ts.forEach(t => markUnread(t.id)))),
    name: wsName,
    rows: settings.finishedRows !== false && !narrow, // a phone: rows of its own (phone)
    phone: narrow,
    seenUndo: t => (needsApi.seen(t), toast(`${wsName(live.find(w => w.id === t.workspace) ?? { id: t.workspace })}: marked as seen`, () => void markUnread(t.id), 'Undo', true, false, 4000)),
    openProof: (t, path) => (setDialog(null), selectTab(t), app.openFile({ ws: t.workspace, path, storage: true }), narrow && setSideOpen(false)),
    proofImage: (t, path) => call<{ image?: string }>('fileRead', { ws: t.workspace, path, storage: true }).then(r => r.image),
    spend: hasCap(view, 'ws.spend') ? t => api.call<SpendView>('wsSpend', { ws: t.workspace }) : undefined,
    turnChips: t => (last => (last?.length ? <TurnChips marks={last} widgets={view.widgets ?? []} open={m => setDialog({ widget: m.widget, turn: { tab: t.id, at: m.at } })} /> : null))(t.marks?.filter(m => m.at === t.marks!.at(-1)!.at)),
    keys: (t, data) => void said(api.call('input', { tab: t.id, data })),
    // U8: each answered as its card would be (its first option or Allow; its last or Deny), one after another; the
    // daemon refuses a menu that changed since, named in the toast
    bulk: (ts, allow) => bulkAnswer(ts, allow, { view, toast, done }),
    allowKey: kh('allowAll'),
    netAllow: bridge && ((t, host) => void call('projectNetAllow', { project: view.workspaces.find(w => w.id === t.workspace)?.project, host }).then(() => done(`${host} allowed in this project: its sandboxed agents reach it as they start`), e => toast((e as Error).message))),
    boxOnce: bridge && (t => void call('tabBoxOnce', { tab: t.id }).then(() => done(`${t.name}: that command runs once outside its sandbox`), e => toast((e as Error).message))),
    unbox: bridge && (async t => {
      const wrap = !!t.boxed?.wrap // the macOS wrapper sandbox's (shared/wrap.ts)
      if (await ask(`Restart ${t.name} without ${wrap ? 'the wrapper sandbox' : 'its sandbox'}?`, { text: `It starts again with its chat. It can then write anywhere you can${wrap ? ' and read your keys and other agents’ settings' : ' and reach any host'}. Its profile keeps ${wrap ? 'the wrapper' : 'its sandbox'}.`, ok: wrap ? 'Restart without the wrapper' : 'Restart without sandbox' })) void call('tabUnbox', { tab: t.id }).catch(e => toast((e as Error).message))
    }),
  }
  const tabsByWs = new Map<string, TabView[]>()
  for (const t of view.tabs) {
    const a = tabsByWs.get(t.workspace)
    if (a) a.push(t)
    else tabsByWs.set(t.workspace, [t])
  }
  const projById = new Map(view.projects.map(p => [p.id, p]))
  const wsById = new Map(view.workspaces.map(w => [w.id, w]))
  // a folded project's or sep's busiest workspace state (a setup script counts as running, as on its row)
  const busiest = (list: WorkspaceView[]) => rollup([...list.flatMap(w => tabsByWs.get(w.id) ?? []), ...(list.some(w => w.setup) ? [{ status: 'running' } as TabView] : [])])
  // a workspace's row: under its project, or under Pinned (with its project's name; no drag there: pins keep the
  // sidebar's order)
  const sideStyle = settings.sideStyle ?? 'default'
  const more = sideStyle === 'extended' || sideStyle === 'cards' // a second line under each row
  const words = sideStyle === 'words' // a second line in words (text.ts rowFact), one PR pill for the marks
  const pctSide = settings.progressAt === 'sidebar' || settings.progressAt === 'both' // an agent's percent on its row (the second line has its own)
  // where ⌘J goes: the Needs you list's card when it shows, else its workspace's row
  const needNext = needAfter()
  const needsShown = !find && (!rail || railKind === 'projects') && settings.needsList !== false && !folded.includes('needs')
  const needWs = needsShown ? undefined : needNext?.workspace
  const radarWhose = (c: Collision) => (c.ws ? wsName(wsById.get(c.ws) ?? { id: c.ws }) : c.base!)
  // a kept row's handlers: the latest app's (ui.tsx Kept), never the render's it was kept from
  const L = () => app.cur.current
  // a drag held over a row it takes (files, text) SPRING_MS shows that workspace (Finder's spring-loaded folders), so
  // the drop can go to its prompt too
  const dropLive = (w: WorkspaceView) => ({
    onDragOver: (e: DragEvent) => (L().dropProps(w).onDragOver(e), e.defaultPrevented && springOver(`ws:${w.id}`, () => L().setWsId(w.id))),
    onDragLeave: (e: DragEvent) => (!e.currentTarget.contains(e.relatedTarget as Node | null) && springOff(`ws:${w.id}`), L().dropProps(w).onDragLeave(e)),
    onDrop: (e: DragEvent) => (springOff(), L().dropProps(w).onDrop(e)),
  })
  const widgetLive = new Proxy({} as WidgetApi, { get: (_, k) => (L().widgetApi as Record<string | symbol, unknown>)[k] })
  const radarTip = (w: WorkspaceView) => radarOf(w).map(c => c.migration ? migrationWords(c, c.ws ? ` in ${radarWhose(c)}` : ` on ${c.base}`) : `${c.file}: ${c.ws ? `${radarWhose(c)} changes it too` : `${c.base} changed it since this branched`} (${spanText(c.theirs)}; here ${spanText(c.mine)})`).join('\n')
  const wsRow = (w: WorkspaceView, pin = false, hid = false /* U88: in the Hidden group: its badge and Unhide */) => {
    const wt = tabsByWs.get(w.id) ?? []
    const proj = projById.get(w.project)
    // #8: Show › Workers off: the workers its tabs started, counted here as their dock counts them
    const crew = settings.hideWorkers === true ? live.filter(x => x.fromTab && wt.some(t => t.id === x.fromTab)) : []
    const crewSum = crew.length ? dockSum(dockRows(crew.map(x => workerOf(x, wsName(x), tabsByWs.get(x.id) ?? [])), [], rollup).map(r => r.state)) : ''
    const queued = wt.reduce((n, t) => n + (t.queue?.length ?? 0), 0)
    const state = more ? rollup(wt) : 'idle' // the second line's
    const status = sideStyle === 'status' // an edge in its state's color, a line that fills with its agents' progress
    const pct = status ? Math.max(-1, ...wt.map(t => t.progress?.pct ?? -1)) : -1
    const pc = proj?.color // its bar's color where it has none of its own (styles.css' --ws-bar)
    const moves = w.id === needWs ? kh('next') : undefined // the hold-⌘ overlay's (⌘↑ ⌘↓ it finds itself)
    const yes = words ? null : prMarks(w.pr)
    const fact = words ? rowFact(w, wt) : undefined
    const pill = words && w.pr && settings.prIcon !== false ? prPill(w.pr) : undefined
    const last = sideStyle === 'cards' ? plainLine(wt.find(t => t.kind === 'agent' && t.last)?.last, 300) || undefined : undefined // a card's: the agent's last answer, in plain words (U22)
    const simple = settings.simpleRow === true // B4: a name and one next-step chip (or the turn's time); the other marks on hover and in the peek card
    const st = (simple || (stepsOn && mark('step'))) && !quickKind(proj?.kind) && !w.term ? stepOf(w) : undefined
    const isNew = fresh(w.id)
    const sweep = sweepNow(w.id, w.pr?.state)
    const needs = wt.some(needsYou)
    const wsFlow = w.flow && flowsOn ? view.flows?.find(f => f.id === w.flow) : undefined
    const wsWidgets = (view.widgets ?? []).filter(x => (!x.project || x.project === w.project) && !!x.inst?.[w.id])
    // drawn again only when one of these changed (its tabs by each object: viewShare keeps the unchanged ones)
    const heard = w.browser !== undefined ? app.sound[w.id] : undefined // a Browsers page's sound: its speaker
    const at = find?.at === w.id // the filter's pick
    const why = find?.q && sideWhy(find.q, w, wt, proj?.name)
    const here = w.id === ws?.id // the open one; behind: a page is over it (V102), a quiet edge, not what's on screen
    const behind = here && app.dialog !== null && isPlace(app.dialog)
    const deps = [heard, at, why, behind, w, pin, hid, crew.length, crewSum, settings, proj, wsFlow, wsWidgets.length, ...wsWidgets, narrow, app.sideW >= 220, here, picked.includes(w.id), going[w.id], needs, dropOn === w.id && (dropAgent(w)?.name ?? null), isNew, rows.at('ws', w.id), moves, st && JSON.stringify(st), mark('radar') && radarOf(w).length ? radarTip(w) : '', timers.some(t => t.then === 'remind' && t.ws === w.id), wt.length, ...wt]
    return <Kept key={w.id} deps={deps} render={() => (
      <div data-floor
        className={`ws ${w.parent && live.some(x => x.id === w.parent) ? 'ws-child' : ''} ${here && !behind ? 'sel' : ''} ${picked.includes(w.id) ? 'ws-picked' : ''} ${going[w.id] ? 'going' : ''} ${needs ? 'needs' : ''} ${dropOn === w.id ? 'drop-on' : ''} ${simple ? 'ws-simple' : ''} ${isNew ? 'v-new' : ''} ${at ? 'find-at' : ''} ${why ? 'found-by' : ''} ${rows.at('ws', w.id)}`}
        id={L().find ? `side-${w.id}` : undefined /* the filter's aria-activedescendant */}
        style={{ ...colorVar(w.color), ...(pc && ({ '--proj-c': `var(--tc-${pc})` } as CSSProperties)), ...(pct >= 0 && ({ '--p': `${pct}%` } as CSSProperties)) }}
        data-state={status ? (w.setup || going[w.id] ? 'running' : rollup(wt)) : undefined}
        data-run={w.setup || going[w.id] || rollup(wt) === 'running' ? '' : undefined /* an agent at work (Frosted's edge pill), in every sidebar style */}
        data-row={`ws:${w.id}`}
        data-flip={pin ? undefined : w.id}
        role="treeitem"
        aria-level={2}
        data-behind={behind || undefined}
        aria-selected={here && !behind}
        aria-label={wsName(w)}
        tabIndex={-1}
        data-keys={moves}
        data-group={pin ? 'pinned' : w.project}
        data-peek={(!narrow && !quickKind(proj?.kind)) || undefined /* its peek card names it: no native title on its cut name (ui.tsx MidText) */}
        onPointerDown={e => (clearTimeout(peekTimer.current), L().setPeek(null), !pin && !L().find && L().rows.start(e, 'ws', w.id, w.project)) /* filtered: the order isn't all there */}
        onPointerEnter={e => e.pointerType === 'mouse' && !e.buttons && !narrow && !quickKind(proj?.kind) && L().peekAt(w.id, e.currentTarget) /* Terminals and Browsers: no port, PR or agent to tell of */}
        onPointerLeave={() => L().peekAt()}
        onClick={e => ((e.metaKey || e.shiftKey) && !narrow && pickable(w) ? L().pickRow(w, e) : (L().setWsId(w.id), (!pin && !L().find && L().rows.dragged()) || (L().setPicked([]), L().setDialog(null)), narrow && L().setSideOpen(false), (w.term || quickKind(proj?.kind)) && L().termFocus())) /* ⌘ and ⇧: picked; a page over the main area (Settings, the new-workspace page…) gives way to it, and the picks go, not at a drag's end */}
        onDoubleClick={e => !(e.metaKey || e.shiftKey) && L().setDialog({ renameWs: w.id })}
        onContextMenu={e => L().wsTabMenu(e, L().wsMenu(w))}
        {...dropLive(w)}
      >
        {sweep && <i className="ws-sweep" aria-hidden />}
        {w.browser !== undefined ? <Icon name="globe" size={11} /> /* a page: no tabs */ : <Glyph s={w.setup || going[w.id] ? 'running' : w.pending && !wt.length ? 'idle' /* its agent comes later: not ended */ : rowGlyph(wt)} />}
        {marksAt === 'start' && yes}
        <MidText className="ws-name" text={wsName(w)} floor={{ chars: 10, extra: 8 }} />
        {marksAt === 'name' && yes}
        {going[w.id] && <span className="ws-going">{going[w.id] === 'checking' && gateAt('archive', w.gating) ? <GateTime ws={w.id} step="archive" gating={w.gating} /> : `${going[w.id]}…`}</span>}
        {pin && <span className="ws-proj">{proj?.name}</span>}
        {why && <span className="ws-why">{why}</span> /* U143: why it's a match: its ticket, a tab */}
        {hid && (b => b && (
          <span className="ws-hid" data-tip={b === 'asks' ? 'Back when one of its agents asks you something' : `Back in the sidebar at ${b}`}>
            <Icon name={b === 'asks' ? 'bell' : 'clock'} size={11} />
            {b}
          </span>
        ))(hiddenBadge(w.hidden))}
        {crew.length > 0 && (
          <span className="ws-mark ws-crew" data-tip={`${crew.length} worker${crew.length === 1 ? '' : 's'}${crewSum ? `: ${crewSum}` : ''} · their rows are hidden (Show › Workers): its tab's workers dock has them`} aria-label={`${crew.length} workers`}>
            <Icon name="users" size={11} />
            {crew.length}
          </span>
        )}
        {queued > 0 && <span className="badge">+{queued}</span>}
        {heard && <button className={`ws-sound ${heard}`} aria-label={heard === 'muted' ? 'Unmute this page' : 'Mute this page'} data-tip={heard === 'muted' ? 'Muted: click to hear it' : 'Playing sound: click to mute it'} onPointerDown={e => e.stopPropagation()} onClick={e => (e.stopPropagation(), L().muteWs(w.id))}><Icon name={heard === 'muted' ? 'volumeX' : 'volume'} size={12} /></button>}
        {dropOn === w.id && <span className="ws-drop">{(a => (a ? `to ${a.name}` : w.pending ? 'its agent starts later' : 'to a new agent'))(dropAgent(w))}</span>}
        <span className="spacer" />
        {st && !st.busy && (simple || !['conflict', 'ci', 'setup'].includes(st.id)) /* its ⚠ and red mark say those (B4: a simple row has no marks) */ && <span className={`ws-step t-${st.tone ?? 'none'}`} aria-label={STEP_CHIP[st.id] ?? st.label} data-tip={`${st.label}: ${st.tip}`} onPointerDown={e => e.stopPropagation()} {...act(e => (e.stopPropagation(), L().doStep(w, st)))}><Icon name={STEP_ICON[st.id]} size={11} /><span className="ws-step-w">{STEP_CHIP[st.id] ?? st.label}</span></span>}
        {pctSide && !more && !words && settings.progressLook !== 'bar' && (top => top >= 0 && <span className="tab-pct" style={{ '--p': `${top}%` } as CSSProperties} data-tip={wt.filter(t => t.progress).map(t => `${t.name}: ${t.progress!.pct}%${t.progress!.note ? `, ${t.progress!.note}` : ''}`).join(' · ')}>{top}%</span>)(Math.max(-1, ...wt.map(t => t.progress?.pct ?? -1)))}
        {(settings.timers || simple) && (simple ? <span className="ws-keep"><TurnTime tabs={wt} /></span> : <TurnTime tabs={wt} />)}
        {/* while an agent works: how many files it changed (ws.stat: the diff scan's, none of its own), a click opens Changes; not on a narrow sidebar */}
        {!narrow && app.sideW >= 220 && (w.stat?.files ?? 0) > 0 && wt.some(t => t.kind === 'agent' && t.status === 'running') && (
          <button type="button" className="ws-files" data-tip={`${w.stat!.files} changed ${w.stat!.files === 1 ? 'file' : 'files'} so far: open Changes`} onPointerDown={e => e.stopPropagation()} onClick={e => (e.stopPropagation(), L().goWs(w.id), L().showPanel('changes'))}>
            <Num value={w.stat!.files} /> {w.stat!.files === 1 ? 'file' : 'files'}
          </button>
        )}
        {w.stat && (w.stat.add > 0 || w.stat.del > 0) && settings.diffStat === true && (
          <span className="ws-stat">
            <span className="add">+<Num value={short(w.stat.add)} /></span>
            <span className="del">−<Num value={short(w.stat.del)} /></span>
          </span>
        )}
        {w.ticket && mark('ticket') && (
          <span className="ws-ticket" data-tip={[w.ticket.key, w.ticket.title, w.ticket.status && `(${w.ticket.status})`].filter(Boolean).join(' ') + (w.ticket.url ? '\nClick: open it' : '')} onPointerDown={e => e.stopPropagation()} {...act(e => (e.stopPropagation(), w.ticket?.url && openExternal(w.ticket.url)))}>
            {w.ticket.key}
          </span>
        )}
        <RowMarks widgets={(view.widgets ?? []).filter(x => !x.project || x.project === w.project)} ws={w.id} api={widgetLive} />
        {mark('plan') && (t => t?.plan && !t.plan.stale && <span className="ws-plan" data-tip={`${t.name}'s plan: ${t.plan.items.map(i => `${i.state === 'done' ? '✓' : i.state === 'now' ? '›' : '○'} ${i.text}`).join('\n')}`}><Num value={planCount(t.plan)} /></span>)(wt.find(t => t.plan))}
        {mark('radar') && (n => n > 0 && (
          <span className="ws-radar" data-tip={radarTip(w)} onPointerDown={e => e.stopPropagation()} {...act(e => (e.stopPropagation(), L().setOverlapsAt({ w: w.id, list: L().radarOf(w) })))}>
            <Icon name="gitCompare" size={11} />
            {n}
          </span>
        ))(new Set(radarOf(w).map(c => c.ws ?? `base:${c.base}`)).size)}
        {w.remoteAhead && ( // F100: its PR's branch has commits it hasn't
          <span className="ws-mark" data-tip={`${aheadWords(w.remoteAhead)} Click: pull them in`} onPointerDown={e => e.stopPropagation()} {...act(e => (e.stopPropagation(), void L().pullWs(w)))}>
            ↓{w.remoteAhead.n}
          </span>
        )}
        {w.pr?.state === 'OPEN' && w.pr.stuck && ( // #3: its PR just sits
          <span className="ws-mark" data-tip={stuckTip(w.pr.stuck, w.pr.asked)} onPointerDown={e => e.stopPropagation()} {...act(e => (e.stopPropagation(), (it => (it.length ? L().openMenu(e as React.MouseEvent, it) : openExternal(w.pr!.url)))(L().stuckItems(w))))}>
            <Icon name="hourglass" size={11} />
          </span>
        )}
        {w.gitOp && ( // git stopped in the middle of a rebase, merge, cherry-pick or revert there
          <span className={`ws-mark ${w.gitOp.conflicts.length ? 'err' : ''}`} data-tip={`${opWords(w.gitOp)}: ${opLeft(w.gitOp)}`}>
            <Icon name={w.gitOp.conflicts.length ? 'conflict' : 'gitBranch'} size={11} />
          </span>
        )}
        {w.broken && ( // T13: its worktree broke
          <span className="ws-mark err" data-tip={`Broken worktree: ${w.broken.detail}`}>
            <Icon name="alertCircle" size={11} />
          </span>
        )}
        {wt.some(t => t.bell) && ( // T16: a bell on its agents; its click turns it off
          <span className="ws-mark ws-bell" aria-label="Bell off" data-tip="A bell: told once when its agents next finish or ask. Click to turn it off" onPointerDown={e => e.stopPropagation()} {...act(e => (e.stopPropagation(), void call('tabBell', { ws: w.id, on: false }).catch(() => {})))}>
            <Icon name="bell" size={11} />
          </span>
        )}
        {(t => t && ( // A1: an agent's /goal at work: its first words on hover
          <span className={`ws-mark ws-goal ${t.goal!.state}`} data-tip={`Goal · ${GOAL_SAYS[t.goal!.state]}: ${t.goal!.text}`}>
            <Icon name="target" size={11} />
          </span>
        ))(wt.find(t => t.goal && t.goal.state !== 'reached' && t.goal.state !== 'failed'))}
        {w.muted && (
          <span className="ws-mark" data-tip={w.mutedBy === 'bot' ? "Muted: its bot hears its agents. You hear only what it can't answer (a permission, a plan)" : undefined}>
            <Icon name="bellOff" size={11} />
          </span>
        )}
        {w.waitingOn && (
          <span className="ws-mark ws-waiting-on" data-tip={`Waiting on: ${w.waitingOn.text} · out of Needs you till its agent asks or starts again`} aria-label={`Waiting on ${w.waitingOn.text}`} />
        )}
        {w.important && !w.muted && (
          <span className="ws-mark" data-tip="Important: its asks and finishes as cards on screen">
            <Icon name="alertCircle" size={11} />
          </span>
        )}
        {!more && wt.some(t => t.compacting) && (
          <span className="ws-mark ws-compact" data-tip="Claude Code is compacting its chat: summing up a long one takes a few seconds" aria-label="Compacting its chat">
            <Icon name="hourglass" size={11} />
          </span>
        )}
        {(t => t?.loop && <span className="ws-mark ws-loop small" data-tip={`${t.name} ran ${t.loop.cmd} ${t.loop.n} times with the same error: Needs you has Nudge, Stop and Let it work`}>looping ×{t.loop.n}</span>)(wt.find(t => t.loop))}
        {w.capOver && (
          <span className="ws-mark err" data-tip={w.capDay || w.capBurn || w.capBot ? `Over ${w.capDay ? 'your daily spend cap' : w.capBurn ? 'the spend cap for 10 minutes' : "its bot's spend cap"}: its agents are stopped and what you send waits. A stopped tab says how much, with Continue` : `Over its spend cap${w.spend ? ` (${capSpent(w.spend)} of ${capText(w.spend.cap)})` : ''}: its agents are stopped and what you send waits. Its menu's Spend cap… raises it`}>
            <Icon name="alertCircle" size={11} />
          </span>
        )}
        {!!w.suggests?.some(s => !s.answered) && (
          <span className="ws-mark" data-tip={`Suggested by its agent: ${w.suggests.filter(s => !s.answered).map(s => s.title).join(' · ')} · open it to start or dismiss`} aria-label="A suggested task">
            <Icon name="bulb" size={11} />
          </span>
        )}
        {w.cost?.level && !w.capOver && (
          <span className={`ws-mark ws-cost ${w.cost.level}`} data-tip={costWords(w.cost)} aria-label={`Cost past your ${w.cost.level} amount`}>
            <Icon name="dollar" size={11} />
          </span>
        )}
        {w.pending && (
          <span className={`ws-mark ${w.pending.failed ? 'err' : ''}`} data-tip={`${w.pending.agent}: ${pendingWords(w.pending, true).replace(/^S/, 's')}`}>
            <Icon name="clock" size={11} />
          </span>
        )}
        {timers.some(t => t.then === 'remind' && t.ws === w.id) && (
          <span className="ws-mark">
            <Icon name="timer" size={11} />
          </span>
        )}
        {w.race && (
          <span className="ws-sched">
            <Icon name="race" size={11} />
          </span>
        )}
        {w.codespace !== undefined && ( // a cloud workspace: its codespace's state, unless it's on
          <span className={`ws-sched ws-cs ${w.csState === 'Failed' ? 'bad' : ''}`} data-tip={`Codespace ${w.codespace || '(being made)'}: ${csWord(w.csState)}${w.csError ? ` · ${w.csError}` : ''}`}>
            <Icon name="cloud" size={11} />
            {w.csState !== 'Available' && csWord(w.csState)}
          </span>
        )}
        {w.schedule && (
          <span className="ws-sched">
            <Icon name="clock" size={11} />
          </span>
        )}
        {w.flow && flowsOn && (
          <span className="ws-sched" data-tip={(f => (f ? `Workflow ${f.name}: ${f.status}${f.block ? ` · ${f.block}` : ''}` : 'From a workflow run'))(view.flows?.find(f => f.id === w.flow))}>
            <Icon name="flow" size={11} />
          </span>
        )}
        {pill && (
          <span className={`ws-pill t-${pill.tone}`} data-tip={`PR #${w.pr!.number}${w.pr!.title ? `: ${w.pr!.title}` : ''}`}>
            {pill.text}
          </span>
        )}
        {!words && w.setupFail && !w.setup && (
          <span className="ws-pr ci" data-tip={`Its setup script ended with code ${w.setupFail.code}`}>
            <Icon name="terminal" size={11} />
          </span>
        )}
        {!words && w.pr?.conflict && w.pr.state === 'OPEN' && mark('conflict') && (
          <span className="ws-pr conflict" data-tip={`PR #${w.pr.number} has merge conflicts`}>
            <Icon name="conflict" size={11} />
          </span>
        )}
        {!words && w.pr?.checks === 'fail' && w.pr.state === 'OPEN' && mark('ci') && (
          <span className={`ws-pr ci${w.pr.failedOptional ? ' opt' : ''}`} data-tip={(t => `PR #${w.pr!.number}: ${w.pr!.failedOptional ? 'optional failed (the base requires none of them)' : ciShort(t) || 'CI is failing'}${ciBreak(t) ? ` (${ciBreak(t)})` : ''}`)(tallyOf(w.pr.list))}>
            <Icon name="ciFail" size={11} />
          </span>
        )}
        {settings.archiveMerged && w.kind === 'worktree' && w.pr?.state === 'MERGED' && (
          <span className="ws-merged" data-tip={`PR #${w.pr.number} merged; not archived: changes, an agent at work, or an Undo`}>
            merged
          </span>
        )}
        {marksAt === 'end' && yes}
        {!words && w.pr && mark('pr') && (
          <span className={`ws-pr ${prState(w.pr)}${w.pr.asOf ? ' stale' : ''}`} role="img" aria-label={`PR #${w.pr.number}: ${prState(w.pr)}${w.pr.queued ? ", in GitHub's queue" : ''}${w.pr.asOf ? `, ${prStale(w.pr)}` : ''}`} data-tip={prStale(w.pr) || (w.pr.queued && "In GitHub's queue") || undefined} /* failing checks: their own mark, before it; red here is a closed PR. U11: its shape says the state too: merged a merge, closed an ×, a draft dashed */>
            {mark('author') && (!w.pr.mine || settings.ownAvatar !== false) && <Avatar login={w.pr.author} size={16} />}
            <Icon name={w.pr.state === 'MERGED' ? 'gitMerge' : w.pr.state === 'CLOSED' ? 'xCircle' : 'github'} size={11} />
          </span>
        )}
        {/* on hover, after the marks (they slide left): its menu */}
        <span className={hid ? 'ws-acts two' : 'ws-acts'} onPointerDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}>
          {hid && <IconButton icon="eye" title="Unhide" className="ws-unhide" onClick={() => void call('wsShow', { ws: w.id }).then(() => done(`${wsName(w)} is back`), () => {}) /* call's toast says why */} />}
          <IconButton icon="more" title="Workspace" className="grow-menu" onClick={e => L().wsTabMenu(e, L().wsMenu(w))} />
        </span>
        {more && (
          <div className="ws-sub">
            {(w.branch || w.kind !== 'worktree') && <span className="ws-branch">{w.branch || 'folder'}</span>}
            <span className={`ws-state g-${state}`}>{w.setup ? 'setting up' : wt.some(t => t.compacting) ? 'compacting…' : (tm => (tm ? `team ${tm.n}/${tm.m} working` : (STATE_WORDS[state] ?? state)))(state === 'running' ? wt.find(t => t.team)?.team : undefined)}</span>
            {wt.map(t => t.progress && <span key={t.id}>{t.progress.pct}%</span>)}
            {w.pr && <span className="ws-sub-pr">#{w.pr.number} {w.pr.title}</span>}
            {w.stat && (w.stat.add > 0 || w.stat.del > 0) && (
              <span className="ws-stat">
                <span className="add">+{short(w.stat.add)}</span>
                <span className="del">−{short(w.stat.del)}</span>
              </span>
            )}
          </div>
        )}
        {w.broken ? (
          <div className="ws-sub ws-fact t-error" data-tip={w.broken.detail}>
            <span>{w.broken.kind === 'gone' ? 'Worktree folder gone' : w.broken.kind === 'moved' ? 'Repo moved: worktree unlinked' : 'Worktree unlinked from the repo'}</span>
          </div>
        ) : fact && (
          <div className={`ws-sub ws-fact t-${fact.tone}`} data-tip={fact.text.length > 40 ? fact.text : undefined}>
            <span>{w.setup ? 'Setting up' : fact.text}</span>
            {!w.setup && fact.since && <Elapsed since={fact.since} />}
            {!w.setup && fact.note && <span className="ws-fact-note">· {fact.note}</span>}
          </div>
        )}
        {sideStyle === 'cards' && last && <div className="ws-last">{last}</div>}
        {status && <span className={`ws-line ${pct >= 0 ? 'pct' : ''}`} />}
        {!status && pctSide && settings.progressLook && settings.progressLook !== 'pct' && (top => top >= 0 && <span className="ws-line pct" style={{ '--p': `${top}%` } as CSSProperties} />)(Math.max(-1, ...wt.map(t => t.progress?.pct ?? -1))) /* the status style's line, filling as it goes */}
      </div>
    )} />
  }
  // an open PR's marks (settings.prMarks, each unset on): ✓ approved, ✓✓ approved by you too, 👀 you commented
  const marksAt = settings.prMarks?.at ?? 'end'
  const prMarks = (pr?: PR) => {
    const m = settings.prMarks ?? {}
    if (!pr || pr.state !== 'OPEN') return null
    const ok = pr.review === 'APPROVED' || (!pr.review && !!pr.approved?.length) // GitHub's decision; none required: any approval
    const two = ok && pr.approvedByMe && m.mine !== false
    const one = ok && !two && m.approved !== false
    const eyes = pr.commentedByMe && m.commented !== false
    if (!one && !two && !eyes) return null
    return (
      <span className="ws-yes">
        {(one || two) && (
          <span data-tip={`${prName(pr)} approved${pr.approved?.length ? ` by ${pr.approved.join(', ')}` : ''}${two ? ' (you too)' : ''}`}>
            <Icon name={two ? 'checks' : 'check'} size={11} />
          </span>
        )}
        {eyes && (
          <span className="ws-eyes" role="img" aria-label="You commented" data-tip={`You commented on ${prName(pr)}`}>
            👀
          </span>
        )}
      </span>
    )
  }
  // the card over a row (peek): its state and agents, the agent's last answer, its PR (author, checks, review, lines),
  // its changes, ports and marks; Open, the PR on GitHub, its menu
  const peekCard = (w: WorkspaceView) => {
    const wt = view.tabs.filter(t => t.workspace === w.id)
    const agents = wt.filter(t => t.kind === 'agent')
    const st = w.setup || going[w.id] ? 'running' : rowGlyph(wt)
    const last = agents.find(t => t.status === 'waiting' && t.ask)?.ask?.options.map(o => o.label).join(' / ') || plainLine(agents.find(t => t.last)?.last, 400)
    const pr = w.pr
    const marks = [
      w.schedule && `from the scheduled task ${view.schedules?.find(s => s.id === w.schedule)?.name ?? ''}`.trimEnd(),
      w.race && 'in a race: ⋯ › Compare the race',
      wt.some(t => t.bell) && 'a bell: told once when it next finishes or asks',
      w.waitingOn && `waiting on ${w.waitingOn.text}`,
      w.muted && 'notifications muted',
      w.important && !w.muted && 'important: cards on screen',
      w.pending && `${w.pending.agent}: ${pendingWords(w.pending, true).replace(/^S/, 's')}`,
      ...wt.filter(t => t.queue?.length).map(t => `${t.queue!.length} queued for ${t.name}`),
      ...timers.filter(t => t.then === 'remind' && t.ws === w.id).map(t => `a reminder at ${clock(t.end)}`),
      w.ports.length > 0 && `listening on ${w.ports.map(p => `:${p}`).join(' ')}`,
    ].filter(Boolean)
    return (
      <div className="ws-peek" ref={peekBox} style={{ top: peek!.top, left: peek!.left, '--oy': `${peek!.oy ?? 0}px`, ...colorVar(tint(w)) } as CSSProperties} onPointerEnter={() => clearTimeout(peekTimer.current)} onPointerLeave={() => peekAt()}>
        <div className="wp-head">
          <Glyph s={st} />
          <b>{wsName(w)}</b>
          <span className="muted">{view.projects.find(p => p.id === w.project)?.name}</span>
        </div>
        <div className="wp-branch">
          {w.branch || shortPath(w.path)} · $PORT {w.port}
        </div>
        <div className="wp-agents">
          <span className={`g-${st}`}>{w.setup ? 'setting up' : (STATE_WORDS[st] ?? st)}</span>
          {agents.map(t => (
            <span key={t.id} className="muted">
              {t.name}
              {t.progress ? ` ${t.progress.pct}%` : ''}
              {t.usual && t.runAt ? ` ${usualText((Date.now() - t.runAt) / 1000, t.usual)}` : settings.timers && <TurnTime tabs={[t]} />}
            </span>
          ))}
        </div>
        {last && <div className="wp-last">{last}</div>}
        {pr && <PrCard pr={pr} linked={w.prLinked} face={!pr.mine || settings.ownAvatar !== false} onOpen={openExternal} />}
        {w.ticket && <div className="wp-line">{w.ticket.key}{w.ticket.title ? ` ${w.ticket.title}` : ''}{w.ticket.status ? ` · ${w.ticket.status}` : ''}</div>}
        {(st => st && (st.add > 0 || st.del > 0 || st.dirty > 0) && <div className="wp-line wp-files">{filesText(st)} <span className="ws-stat"><span className="add">+{short(st.add)}</span> <span className="del">−{short(st.del)}</span></span>{st.dirty ? ` · ${st.dirty} not committed` : ''}</div>)(w.stat ?? (peekStat?.id === w.id ? peekStat.stat : undefined))}
        {marks.map(m => (
          <div key={String(m)} className="wp-line">
            {m}
          </div>
        ))}
        {(xs => xs.length > 0 && <div className="wp-line wp-ext"><RowMarks widgets={xs} ws={w.id} api={{ ...widgetApi, full: (id, at) => (setPeek(null), widgetApi.full(id, at)) }} /></div>)(rowMarks((view.widgets ?? []).filter(x => !x.project || x.project === w.project), w.id))}
        <div className="wp-acts">
          <button onClick={() => (setPeek(null), setWsId(w.id), setDialog(null))}>Open</button>
          {pr && <button onClick={() => openExternal(pr.url)}>{prName(pr)} on {forgeName(pr)}</button>}
          <span className="spacer" />
          <IconButton icon="more" title="Workspace" className="grow-menu" onClick={e => wsTabMenu(e, wsMenu(w))} />
        </div>
      </div>
    )
  }
  // a sep (a group, as the app calls it): a named head over a project's workspaces up to the next one, dragged like a
  // row; a workspace dropped on it goes first under it. n: how many it holds; folded (a click) it hides them: hid,
  // their busiest state on it
  const shows = sideShows(find, view, needsYou)
  const found = find && live.filter(shows).length
  const sepRow = (p: Project, s: Sep, n: number, hid: WorkspaceView[] = []) => {
    const shut = folded.includes(s.id)
    const sum = hid.length ? busiest(hid) : 'idle'
    return (
      <div
        key={s.id}
        className={`ws-sep ${s.color && s.color !== 'none' ? 'tinted' : ''} ${rows.at('ws', s.id)}` /* not .ws: the looks' workspace styles stay off it */}
        style={colorVar(s.color)}
        data-row={`ws:${s.id}`}
        role="treeitem"
        aria-level={2}
        aria-expanded={!shut}
        aria-label={s.name || 'Group'}
        tabIndex={-1}
        data-group={p.id}
        data-head=""
        onPointerDown={e => rows.start(e, 'ws', s.id, p.id, true)}
        onClick={e => !rows.dragged() && !(e.target as Element).closest('button') && fold(s.id)}
        onDoubleClick={() => setDialog({ sep: p.id, id: s.id })}
        onContextMenu={e => openMenu(e, sepMenu(p, s))}
      >
        <span className="project-chev">
          <span className={`fold-chev${shut ? ' shut' : ''}`}><Icon name="chevron" size={11} /></span>
        </span>
        <span className="ws-name">{s.name}</span>
        {sum !== 'idle' && sum !== 'exited' && <Glyph s={sum} />}
        {settings.groupCount !== false && <span className="project-count group-count">{n}</span> /* Show › Group counts; its own class for Custom CSS */}
        <span className="ws-acts" onPointerDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}>
          <IconButton icon="plus" title={termsOk ? `New workspace or terminal in ${s.name || 'this group'}` : `New workspace in ${s.name || 'this group'}`} onClick={e => (termsOk ? openMenu(e, plusMenu(p, s.id)) : newWs(p.id, { place: s.id }))} />
          <IconButton icon="more" title="Group" onClick={e => openMenu(e, sepMenu(p, s))} />
        </span>
      </div>
    )
  }
  // a workspace on its way (the new-workspace page's Create): where it will be, with a spinner
  const makingRows = (p: Project, at: string) =>
    making
      .filter(m => m.project === p.id && (p.seps?.some(s => s.id === m.place) ? m.place : '') === at)
      .map(m => (
        <div key={`making-${m.key}`} className="ws making" aria-busy="true">
          <Glyph s="running" />
          <span className="ws-name">{m.name}</span>
          <span className="ws-going">creating…</span>
        </div>
      ))
  // a workspace a fold never hides: the open one, one working or being set up or made, or one waiting on you
  const matters = (w: WorkspaceView) => w.id === ws?.id || !!w.setup || !!going[w.id] || view.tabs.some(t => t.workspace === w.id && (spins(t) || needsYou(t)))
  // a project's rows as shown: none under a folded sep, the selected one too (each folded sep's in hidden)
  const shownRows = (p: Project, mine: WorkspaceView[]) => {
    const hidden = new Map<string, WorkspaceView[]>()
    const count = new Map<string, number>() // each sep's workspaces
    let sep = ''
    let under = '' // the folded sep above
    const shown = sortedRows(p, mine).filter(x => {
      if (!('path' in x)) return (sep = x.id), (under = folded.includes(x.id) ? x.id : ''), true
      if (sep) count.set(sep, (count.get(sep) ?? 0) + 1)
      if (!under) return true
      hidden.get(under)?.push(x) ?? hidden.set(under, [x])
      return false
    })
    // a long project (Fold long projects, fold.ts): then Show N more, or Show less. The filter (hits) and ⌘K never fold
    const cap = settings.foldAfter ?? FOLD_AFTER
    const whole = folded.includes(`more:${p.id}`)
    const { rows, more } = foldRows(shown, x => 'path' in x, whole ? 0 : cap, x => 'path' in x && matters(x))
    const long = cap > 0 && whole && shown.filter(x => 'path' in x).length > cap
    return [
      ...makingRows(p, ''),
      ...rows.flatMap(x => ('path' in x ? [wsRow(x)] : [sepRow(p, x, count.get(x.id) ?? 0, hidden.get(x.id)), ...makingRows(p, x.id)])),
      ...(more || long
        ? [
            <div key={`more-${p.id}`} className="ws ws-new ws-fold" role="treeitem" aria-level={2} tabIndex={-1} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), fold(`more:${p.id}`))} onClick={() => fold(`more:${p.id}`)}>
              <Icon name={more ? 'chevron' : 'chevronUp'} size={12} />
              <span className="ws-name">{more ? `Show ${more} more` : 'Show less'}</span>
            </div>,
          ]
        : []),
    ]
  }
  // the rail's list: its kind's (a filter looks through all of them)
  const listed = rail && !find ? view.projects.filter(p => railOf(p.kind) === railKind) : view.projects
  const inList = (w: WorkspaceView) => !rail || !!find || kindOf(w) === railKind
  const pins = pinned.filter(w => shows(w) && inList(w))
  return { addMenu, busiest, peekAt, pickRow, found, listed, makingRows, needNext, needsApi, needsShown, pause, peekCard, pickedArchive, pickedMute, pickedRm, pickedWs, pins, plusMenu, reminder, sendTo, shownRows, shows, sideStyle, timerMenu, wsRow }
}

// the sidebar itself (App keeps it, hidden, while a video plays)
// U11: the list is a tree: one tab stop (the selected workspace's row, else the first), ↑↓ Home End move, → opens or
// goes in, ← closes or goes up, Enter opens, Space picks (as ⌘-click), ⇧F10 or the Menu key its menu. A button in a row
// keeps its own keys
const ITEM = '[role=treeitem]'
const rove = (tree: HTMLElement, to: HTMLElement) => {
  for (const x of tree.querySelectorAll<HTMLElement>(`${ITEM}[tabindex="0"]`)) if (x !== to) x.tabIndex = -1
  to.tabIndex = 0
}
function treeKey(e: ReactKey<HTMLElement>) {
  const el = e.target as HTMLElement
  if (el.getAttribute('role') !== 'treeitem' || e.metaKey || e.ctrlKey || e.altKey) return
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>(ITEM)].filter(x => x.offsetParent)
  const i = items.indexOf(el)
  const level = (x: HTMLElement) => Number(x.getAttribute('aria-level') ?? 1)
  const to = (x?: HTMLElement) => x && (e.preventDefault(), rove(e.currentTarget, x), x.focus())
  const open = el.getAttribute('aria-expanded')
  const toggle = () => (e.preventDefault(), (el.querySelector<HTMLElement>('.project-chev') ?? el).click())
  if (e.key === 'ArrowDown') to(items[i + 1])
  else if (e.key === 'ArrowUp') to(items[i - 1])
  else if (e.key === 'Home') to(items[0])
  else if (e.key === 'End') to(items.at(-1))
  else if (e.key === 'ArrowRight') open === 'false' ? toggle() : open === 'true' && to(items[i + 1])
  else if (e.key === 'ArrowLeft') open === 'true' ? toggle() : to(items.slice(0, i).reverse().find(x => level(x) < level(el)))
  else if (e.key === 'Enter') e.preventDefault(), el.click()
  else if (e.key === ' ') e.preventDefault(), el.dispatchEvent(new MouseEvent('click', { bubbles: true, metaKey: el.classList.contains('ws') && !el.classList.contains('ws-new') }))
  else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
    e.preventDefault()
    const r = el.getBoundingClientRect()
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: r.x + 16, clientY: r.bottom - 4 }))
  }
}

export function Sidebar({ app }: { app: AppCtx }) {
  const { addMenu, busiest, dialog, find, lastAt, view, narrow, fitFoot, fold, folded, footButtons, found, groupMoves, histNav, kt, labels, listed: allListed, listOff, live, making, makingRows, needing, needNext, needsApi, newIn, newWord, onboard, onboardDone, openMenu, ownWidgets, pause, picked, pickedArchive, pickedMute, pickedRm, pickedWs, picking, pickKey, pins: allPins, plusMenu, projectActions, quickNew, rail, railBar, railKind, reminder, rows, sendTo, setDialog, setFind, setOnboard, setPicked, setPicking, setSideOpen, setStrip, setTimer, settings, setVideo, setWatch, shownRows, shows, sideOpen, sideStyle, sideW, staleMin, strip, termIn, termsOk, timerMenu, timers, toast, video, watches, wideBar, widgetApi, ws, wsRow } = app
  const call = app.call as (m: string, p: object) => Promise<unknown>
  // Desktops (Labs): the current one's projects only (Terminals and Browsers on every one)
  const dk = useDesktop(view)
  const listed = dk.shown(allListed)
  const onHere = new Set(dk.shown(view.projects).map(p => p.id))
  // U143: the filter's box: ↓↑ go over the matches as they're drawn, ⏎ opens that one (none picked: the first) and the
  // filter stays; Esc empties it, then closes it
  const findKey = (e: React.KeyboardEvent) => {
    if (!find || e.nativeEvent.isComposing) return
    if (e.key === 'Escape') return e.preventDefault(), e.stopPropagation(), setFind(find.q ? { ...find, q: '', at: undefined } : null)
    if (!['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key) || e.metaKey || e.shiftKey || e.altKey || e.ctrlKey) return
    const hits = app.order.filter(sideShows(find, view, app.needsYou))
    const i = hits.findIndex(w => w.id === find.at)
    e.preventDefault()
    if (e.key === 'Enter') return hits.length ? (app.goWs(hits[Math.max(0, i)].id), narrow && setSideOpen(false)) : undefined
    const to = hits[stepIn(i, hits.length, e.key)]
    if (to) setFind({ ...find, at: to.id }), document.querySelector(`.sidebar [data-row="ws:${CSS.escape(to.id)}"]`)?.scrollIntoView({ block: 'nearest' })
  }
  // C8: hidden ones (wsHide): out of their project, pins and recents, under a Hidden group of their own, folded
  const hid = (w: WorkspaceView) => hiddenNow(w, view.tabs.some(t => t.workspace === w.id && t.status === 'waiting'), Date.now())
  const hiddenWs = live.filter(w => w.hidden && hid(w))
  const [hiddenOpen, setHiddenOpen] = useState(false)
  const pins = allPins.filter(w => onHere.has(w.project) && !hid(w))
  const pageOf = dialog && typeof dialog === 'object' && 'project' in dialog ? dialog.project : undefined // V102: the project whose page is open: its head is lit
  const tree = useRef<HTMLDivElement>(null)
  useFlip(tree, '.project-ws, .needs-cards') // V18: a row that changes place glides there, within its project or Needs you
  // a stuck head's collapse: its section's top back in view (not the rows after it)
  const stuckFold = (head: Element) => (sec => sec && tree.current && sec.getBoundingClientRect().top < tree.current.getBoundingClientRect().top && sec.scrollIntoView({ block: 'start' }))(head.closest('.project'))
  // its one tab stop: kept where the keys left it while the focus is in it, else the selected row (or the first)
  useLayoutEffect(() => {
    const t = tree.current
    if (!t || t.contains(document.activeElement)) return
    const stop = t.querySelector<HTMLElement>(`.ws:is(.sel, [data-behind])${ITEM}`) ?? t.querySelector<HTMLElement>(ITEM)
    if (stop) rove(t, stop)
  })
  // two fingers across a row (swipe.ts): a Needs you card's or a workspace row's tab that needs you: left Snooze (an
  // hour; not one at work: its next hook would end it), further Archive (its workspace), right Seen (a finished turn's);
  // Settings › Layout › Swipe on rows (a Mac's default on), never on a phone (its own swipes)
  useRowSwipe(
    tree,
    el => {
      const id = el.dataset.swipeTab
      const w = live.find(x => x.id === (id ? view.tabs.find(t => t.id === id)?.workspace : el.dataset.row?.slice(3)))
      const t = id ? view.tabs.find(x => x.id === id) : needing.find(x => x.workspace === w?.id)
      if (!w) return
      return {
        ...(t && t.status !== 'running' && app.needsApi.snooze && { left: () => app.needsApi.snooze!(t, snoozeTimes()[0].at) }),
        ...(!w.archived && !app.projOf(w)?.kind && { left2: () => void app.archive(w) }),
        ...(t?.done && t.status === 'idle' && app.needsApi.seenUndo && { right: () => app.needsApi.seenUndo!(t) }),
      }
    },
    (settings.rowSwipe ?? /Mac/.test(navigator.userAgent)) && !narrow,
  )
  // Delete (⌫ or ⌦) with workspaces picked: Delete them… (a field's or a terminal's keys stay theirs)
  const rmNow = useRef(pickedRm)
  rmNow.current = pickedRm
  useEffect(() => {
    if (!picked.length) return
    const f = (e: KeyboardEvent) => {
      if ((e.key !== 'Backspace' && e.key !== 'Delete') || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.menu, .overlay')) return
      // the sidebar's or the page's own (a canvas, Builder's rows: theirs), never a field or a terminal
      const at = e.target as Element | null
      if (!(at === document.body || at?.closest?.('aside.sidebar')) || at?.closest?.('input, textarea, select, [contenteditable], .xterm')) return
      e.preventDefault()
      e.stopPropagation()
      void rmNow.current()
    }
    window.addEventListener('keydown', f, true)
    return () => window.removeEventListener('keydown', f, true)
  }, [picked.length > 0])
  // behind a rail page or a strip: hidden but laid out where it was (styles.css [data-away]), its width given back by a
  // margin so the main area lies over it; it comes back as it was, its scroll too
  const away = listOff || !!strip
  // #9: Recent (the head's toggle): Projects' workspaces by when they last worked, not while filtering
  const recent = settings.sideView === 'recent' && !find && (!rail || railKind === 'projects')
  const inRecent = (w: WorkspaceView) => !view.projects.find(p => p.id === w.project)?.kind && !hidWorker(w) && onHere.has(w.project)
  // #8: Show › Workers off: a workspace an orchestrator's tab started (that tab still here) takes no row; the open one does
  const hidWorker = (w: WorkspaceView) => settings.hideWorkers === true && !!w.fromTab && w.id !== ws?.id && view.tabs.some(t => t.id === w.fromTab)
  return (
    <aside className="sidebar" hidden={!sideOpen} data-away={away ? '' : undefined} data-style={sideStyle} style={{ width: sideW, ...(away && { marginRight: -sideW }), ...phVars(settings.projectLook), ...sideVars(settings.sideLook) }} {...sideAttrs(settings.sideLook, settings.projectLook)}>
      <div className="side-head drag">
        <IconButton icon="sidebar" title={kt('Hide sidebar', 'sidebar')} keyId="sidebar" onClick={() => setSideOpen(false)} />
        {!railBar && !narrow && histNav /* a phone: its bottom bar instead, the room for the rest */}
        <span className="spacer" />
        {rail && railKind !== 'projects' && !find && <IconButton icon="chevronsLeft" title="Fold the list to a strip · right click: a strip on the right" onClick={() => setStrip(railKind, 'left')} onContextMenu={e => (e.preventDefault(), setStrip(railKind, 'right'))} />}
        <ToolGroup label="Sidebar" id="side">
          {dk.on && (
            (o => <IconButton icon="layers" className={`side-desk${o.dot ? ' dot' : ''}`} title={`Desktop: ${o.tip} · click: switch, new, rename`} onClick={e => openMenu(e, desktopMenu(view, call))} />)(desktopElsewhere(view))
          )}
          <IconButton icon="filter" title={kt(find ? 'Stop filtering' : 'Filter the workspaces: by name, branch, PR, ticket, tab or project; the ones that need you, working, with a PR', 'filter')} keyId="filter" on={!!find} onClick={() => setFind(f => (f ? null : { q: '' }))} />
          {(!rail || railKind === 'projects') && <IconButton icon={settings.sideView === 'recent' ? 'clock' : 'folder'} title={settings.sideView === 'recent' ? 'Recent: every workspace by when it last worked · click: by project' : 'By project · click: Recent, every workspace by when it last worked'} on={settings.sideView === 'recent'} onClick={() => void app.call('settingsSet', { sideView: settings.sideView === 'recent' ? 'projects' : 'recent' }).catch(() => {})} />}
          <IconButton icon="plus" title="Add a project, a terminal or a browser" tip={false} onClick={e => openMenu(e, addMenu())} />
          {settings.birdView !== false && <IconButton icon="eye" title="Bird view: every live session and its screen" on={dialog === 'bird'} onClick={() => setDialog(d => (d === 'bird' ? null : 'bird'))} />}
          {settings.devMode === true && !rail && <IconButton icon="target" className="picker-toggle" title={`Pick an element: what it is, to copy into a prompt (development mode)${pickKey ? ` · ${pickKey}` : ''}`} on={picking} onClick={() => setPicking(p => !p)} />}
          <IconButton icon="help" title={kt('Help: keys and commands', 'help')} keyId="help" on={dialog === 'help'} onClick={() => setDialog(d => (d === 'help' ? null : 'help'))} />
        </ToolGroup>
      </div>
      {find && (
        <div className="side-find">
          <div className="find-field">
            <input autoFocus value={find.q} placeholder="Filter: name, branch, PR, ticket…" spellCheck={false} role="combobox" aria-expanded={!!found} aria-label="Filter the workspaces" aria-activedescendant={find.at && `side-${find.at}`} onChange={e => setFind({ ...find, q: e.target.value, at: undefined })} onKeyDown={findKey} />
            {find.client && <span className="chip small" title="Its workspaces (Settings › Security › Trusted clients)">Created by {find.client}</span>}
            {(find.q || find.only || !!find.projects?.length || !!find.client) && <IconButton icon="x" title="Clear and close the filter" onClick={() => setFind(null)} />}
          </div>
          <span className="seg">
            {ONLY.map(([id, label]) => (
              <button key={id} type="button" className={find.only === id ? 'on' : ''} onClick={() => setFind({ ...find, only: find.only === id ? undefined : id })}>
                {label}
              </button>
            ))}
          </span>
          {hasCap(view, 'ws.overview') && <button type="button" className="link small" data-tip="Every branch against its base, fetched now, and Update all" onClick={() => setDialog('branches')}>Behind or in conflict…</button>}
          {listed.length > 1 && (
            <div className="find-projects" role="group" aria-label="Projects">
              <button type="button" className={find.projects?.some(id => listed.some(p => p.id === id)) ? '' : 'on'} onClick={() => setFind({ ...find, projects: undefined })}>
                All projects
              </button>
              {listed.map(p => {
                const on = !!find.projects?.includes(p.id)
                const pick = (more: boolean) => setFind({ ...find, projects: pickProject(find.projects, p.id, more) })
                return (
                  <button key={p.id} type="button" className={on ? 'on' : ''} aria-pressed={on} data-tip={on ? 'Click: all projects again · Shift-click: take it out' : 'Click: only this one · Shift-click: add it'} onClick={e => pick(e.shiftKey)} onKeyDown={e => e.key === 'Enter' && e.shiftKey && (e.preventDefault(), pick(true))}>
                    <span className="fp-mark">
                      <ProjectMark p={p} or={markOf(p)} size={12} />
                      {on && <span className="fp-check"><Icon name="check" size={8} /></span>}
                    </span>
                    {p.name}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}
      {picked.length > 0 && (
        <div className="pick-bar" role="toolbar" aria-label={`${picked.length} picked`}>
          <b>{picked.length} picked</b>
          <span className="grow" />
          <IconButton icon="send" title="Message them…" onClick={() => setDialog({ message: pickedWs().map(w => w.id) })} />
          <IconButton icon="archive" title="Archive them" onClick={pickedArchive} />
          <IconButton icon="bellOff" title="Mute or unmute them" onClick={pickedMute} />
          <IconButton icon="sep" title="Move to group" onClick={e => (items => (items.length ? openMenu(e, items) : toast('Pick workspaces of one project to move them')))(groupMoves(pickedWs()))} />
          <IconButton icon="trash" title="Delete them… (Delete)" onClick={pickedRm} />
          <IconButton icon="x" title="Clear (Esc)" onClick={() => setPicked([])} />
        </div>
      )}
      <div className="side-scroll" role="tree" aria-label="Workspaces" ref={tree} onKeyDown={treeKey} onFocus={e => (e.target as HTMLElement).getAttribute('role') === 'treeitem' && rove(e.currentTarget, e.target as HTMLElement)}>
        <ScrollEdge glass />
        {find && !found && <div className="empty-side muted">No workspace matches.</div>}
        {!find && (!rail || railKind === 'projects') && settings.needsList !== false && (
          <NeedsList items={needsSorted(needing, staleMin).flatMap(t => (w => (w ? [{ t, w }] : []))(live.find(w => w.id === t.workspace)))} cut={view.tabs.flatMap(t => (w => (t.cutOff && w ? [{ t, w }] : []))(live.find(w => w.id === t.workspace)))} land={view.landRed} unanswered={(view.unanswered ?? []).flatMap(u => (w => (w ? [{ ...u, w }] : []))(live.find(w => w.id === u.ws)))} paused={view.pausedFlows} flows={flowWaits(view)} bots={view.bots?.flatMap(b => botRows(b).map(r => ({ b, r })))} stuck={api.answerOnly ? undefined : view.bots?.filter(b => b.stuck)} popups={popupWaits(view)} waiting={secretWaits(view)} gone={view.workspaces.filter(w => w.archived && w.csSoon)} left={live.filter(w => w.left)} suggested={suggestedIn(live)} reviews={view.reviews} notSent={view.laters?.filter(l => l.failed && (l.when || l.over))} shut={folded.includes('needs')} onFold={() => fold('needs')} api={needsApi} next={needNext?.id} staleAfter={staleMin} />
        )}
        {!find && (!rail || railKind === 'projects') && !!view.servers?.length && <ServersSide servers={view.servers} />}
        {pins.length > 0 && (
          <div className="project pinned">
            <div className="project-head" role="treeitem" aria-level={1} aria-expanded aria-label="Pinned" tabIndex={-1}>
              <span className="project-icon">
                <Icon name="pin" size={12} />
              </span>
              <span className="project-name">Pinned</span>
            </div>
            <div className="project-ws" role="group">{pins.map(w => wsRow(w, true))}</div>
          </div>
        )}
        {recent && listed.flatMap(p => [...makingRows(p, ''), ...(p.seps ?? []).flatMap(s => makingRows(p, s.id))]) /* being made: on top until it's a row */}
        {recent &&
          recentGroups(live.filter(w => !w.pinned && inRecent(w) && !hid(w)), lastAt, w => !!w.setup || view.tabs.some(t => t.workspace === w.id && spins(t))).map(g => {
            const shut = folded.includes(`recent:${g.id}`)
            return (
              <div key={g.id} className="project recent">
                <div className="project-head" role="treeitem" aria-level={1} aria-expanded={!shut} aria-label={g.label} data-holds={shut ? g.ws.map(w => w.id).join(' ') : undefined /* ⌘↑ ⌘↓ from one folded in it (App.tsx wsAt) */} tabIndex={-1} onClick={() => fold(`recent:${g.id}`)}>
                  <span className="project-chev">
                    <Icon name={shut ? 'chevronRight' : 'chevron'} size={12} />
                  </span>
                  <span className="project-name">{g.label}</span>
                  {shut && <span className="project-count">{g.ws.length}</span>}
                </div>
                <Fold open={!shut}>{shown => <div className="project-ws" role="group">{shown && g.ws.map(w => wsRow(w, true))}</div>}</Fold>
              </div>
            )
          })}
        {!recent && listed.map(p => {
          const mine = live.filter(w => w.project === p.id && !w.pinned && (find || (!hidWorker(w) && !hid(w)))) // a pinned one is above, under Pinned; a worker under its lead (Show › Workers off); a hidden one under Hidden
          const hits = find && mine.filter(shows) // filtering: only those, folded or not, without the seps
          if (hits && !hits.length) return null
          if (!hits && settings.hideEmpty === true && !mine.length && ws?.project !== p.id && !making.some(m => m.project === p.id)) return null // Show › Empty projects off: one with no rows here
          const shut = !hits && folded.includes(p.id)
          const sum = shut ? busiest(mine) : 'idle'
          return (
          <div key={p.id} className={`project ${rows.at('project', p.id)}`} /* a section: its head sticks over its rows */ data-row={`project:${p.id}` /* the whole block: a project dropped anywhere on it */}>
            <div
              className={`project-head ${p.color && p.color !== 'none' ? 'tinted' : ''} ${pageOf === p.id ? 'sel' : ''}`}
              aria-current={pageOf === p.id ? 'page' : undefined}
              role="treeitem"
              aria-level={1}
              aria-expanded={!shut}
              aria-label={p.name}
              tabIndex={-1}
              style={colorVar(p.color)}
              onPointerDown={e => rows.start(e, 'project', p.id)}
              onClick={e => !rows.dragged() && !(e.target as Element).closest('button') && (p.kind || (e.target as Element).closest('.project-chev') ? (stuckFold(e.currentTarget), fold(p.id)) : setDialog({ project: p.id }))}
              onContextMenu={e => openMenu(e, projectActions(p))}
              // a file or text held over a folded project SPRING_MS opens it (its rows take the drop)
              onDragOver={e => shut && ['Files', 'text/plain'].some(k => e.dataTransfer.types.includes(k)) && springOver(`project:${p.id}`, () => fold(p.id))}
              onDragLeave={e => !e.currentTarget.contains(e.relatedTarget as Node | null) && springOff(`project:${p.id}`)}
            >
              <span className="project-chev">
                <Icon name={shut ? 'chevronRight' : 'chevron'} size={12} />
              </span>
              {p.kind || !badgesShown() /* Project badges off: the plain mark, as before */ ? (
                <span className="project-icon">
                  <ProjectMark p={p} or={markOf(p)} />
                </span>
              ) : (
                <button type="button" className="project-icon" aria-label={`${p.name}'s badge`} data-tip="Its badge: letters, an icon or emoji, its picture, a color" onClick={e => openMenu(e, projectActions(p, true))}>
                  <ProjectMark p={p} or={markOf(p)} />
                </button>
              )}
              <span className="project-name">{p.name}</span>
              {p.muted && (
                <span className="project-muted" data-tip="Muted: no notifications, cards, pushes or Needs you count from its workspaces (⋯ › Unmute project)" aria-label="Muted">
                  <Icon name="bellOff" size={12} />
                </span>
              )}
              {shut && mine.length > 0 && (
                <>
                  {sum !== 'idle' && sum !== 'exited' && <Glyph s={sum} />}
                  <span className="project-count">{mine.length}</span>
                </>
              )}
              <span className="spacer" />
              <IconButton icon="plus" title={p.kind || !termsOk ? newWord(p) : 'New workspace or terminal'} onClick={e => (p.kind || !termsOk ? newIn(p) : openMenu(e, plusMenu(p)))} />
              <IconButton icon="more" title="Project" onClick={e => openMenu(e, projectActions(p))} />
            </div>
            <Fold open={!shut}>{shown => (
            <div className="project-ws" role="group">{/* under its project, on a guide line */}
            {hits ? hits.map(w => wsRow(w)) : !shown ? [...makingRows(p, ''), ...(p.seps ?? []).flatMap(s => makingRows(p, s.id))] : shownRows(p, mine)}{/* folded: only one on its way stays */}
            {shown && !hits && !live.some(w => w.project === p.id) && !making.some(m => m.project === p.id) && ( // nothing here yet (none pinned either): the way to start
              <div className="ws ws-new" role="treeitem" aria-level={2} tabIndex={-1} onClick={() => newIn(p)}>
                <Icon name="plus" size={12} />
                <span className="ws-name">{newWord(p)}</span>
              </div>
            )}
            {shown && !hits && !p.kind && termsOk && !live.some(w => w.project === p.id) && !making.some(m => m.project === p.id) && ( // or just a shell there
              <div className="ws ws-new" role="treeitem" aria-level={2} tabIndex={-1} onClick={() => termIn(p)}>
                <Icon name="terminal" size={12} />
                <span className="ws-name">Terminal</span>
              </div>
            )}
            </div>
            )}</Fold>
          </div>
          )
        })}
        {!find && hiddenWs.length > 0 && (
          <div className="project hidden-group">
            <div className="project-head" role="treeitem" aria-level={1} aria-expanded={hiddenOpen} aria-label={`Hidden, ${hiddenWs.length}`} tabIndex={-1} onClick={() => setHiddenOpen(o => !o)}>
              <span className="project-chev">
                <Icon name={hiddenOpen ? 'chevron' : 'chevronRight'} size={12} />
              </span>
              <span className="project-name">Hidden</span>
              <span className="project-count">{hiddenWs.length}</span>
            </div>
            <Fold open={hiddenOpen}>{shown => <div className="project-ws" role="group">{shown && hiddenWs.map(w => wsRow(w, true, true))}</div>}</Fold>
          </div>
        )}
        {!find && (!rail || railKind === 'projects') && !!view.leftovers?.length && ( // U168: whose workspace or project is gone; only these have Remove, and nothing removes them by itself
          <div className="project leftovers">
            <div className="project-head" role="treeitem" aria-level={1} aria-expanded aria-label={`Leftovers, ${view.leftovers.length}`} tabIndex={-1}>
              <span className="project-name">Leftovers</span>
              <span className="project-count">{view.leftovers.length}</span>
            </div>
            <div className="project-ws" role="group">
              {view.leftovers.map(l => (
                <div key={`${l.kind} ${l.id}`} className="leftover" role="treeitem" aria-level={2} data-tip={`${l.why}. Remove takes only this row away: branches, folders and chats stay`}>
                  <span className="ws-name">{l.name}</span>
                  <span className="tag">Leftover</span>
                  {bridge && (
                    <button type="button" className="link small" aria-label={`Remove the leftover ${l.name}`} onClick={() => void call('leftoverRm', { kind: l.kind, id: l.id }).then(() => app.done(`Removed the leftover “${l.name}”`, () => call('leftoverBack', { kind: l.kind, id: l.id })), () => {}) /* a refusal: call's own toast */}>
                      Remove
                    </button>
                  )}
                  <span className="muted small">{l.why}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {!listed.length &&
          (railKind === 'projects' || !rail || find ? (
            <div className="empty-side muted">Open a folder (⌘O) or drop one here.</div>
          ) : (
            <div className="ws ws-new" role="treeitem" aria-level={2} tabIndex={-1} onClick={() => quickNew(railKind)}>{/* Terminals and Browsers: the first one makes the project */}
              <Icon name="plus" size={12} />
              <span className="ws-name">{railKind === 'shells' ? 'New terminal' : 'New browser'}</span>
            </div>
          ))}
      </div>
      {video && (
        <Video
          key={video.at}
          src={`${video.src}${video.src.includes('?') ? '&' : '?'}enablejsapi=1&cc_load_policy=0&iv_load_policy=3&rel=0&playsinline=1${video.play ? '&autoplay=1' : ''}` /* enablejsapi: the timer pauses and plays it; captions and annotations off, related videos only the channel's (YouTube won't hide its own buttons) */}
          min={video.min}
          onMin={min => setVideo(v => v && { ...v, min })}
          onChange={() => setDialog('video')}
          onClose={() => setVideo(null)}
        />
      )}
      {timers.map(t => (
        <TimerBar key={t.id} end={t.end} failed={t.failed} wait={t.when && 'Waits'} tip={t.then === 'send' ? `To ${sendTo(t)}: ${t.text}` : undefined} label={t.then === 'send' ? `${t.when ? `Once ${needsApi.laterOnce!(t)}, to` : 'To'} ${sendTo(t)}: ${clip(t.text ?? '', 80)}` : t.then === 'remind' ? reminder(t) : `${t.important ? 'Important · ' : ''}${t.note ? `${t.note} · ` : ''}${span(t.ms)}${t.then === 'notify' ? '' : t.then === 'command' ? `, then ${t.cmd}` : `, then ${TIMER_THEN.find(x => x[0] === t.then)![1].toLowerCase().replace(' the video', '')}`}`} onMenu={e => openMenu(e, timerMenu(t))} left={t.left} onPause={t.then === 'send' || t.then === 'remind' ? undefined : () => pause(t.id)} onStop={() => setTimer(t.id, () => null)} />
      ))}
      {watches.map(w => (
        <StopwatchBar
          key={w.id}
          ms={w.ms}
          from={w.from}
          onToggle={() => setWatch(w.id, x => (x.from ? { id: x.id, ms: x.ms + Date.now() - x.from } : { ...x, from: Date.now() }))}
          onReset={() => setWatch(w.id, x => ({ ...x, ms: 0, from: x.from && Date.now() }))}
          onClose={() => setWatch(w.id, () => null)}
        />
      ))}
      <WidgetGrid widgets={ownWidgets} api={widgetApi} desk={settings.desk !== false} />
      {(steps => !onboard.off && steps.some(x => !onboardDone.has(x.id)) && dialog !== 'onboard' && <OnboardBar key={steps.filter(x => onboardDone.has(x.id)).length /* a step done: a new bar, its pulse again */} done={steps.filter(x => onboardDone.has(x.id)).length} of={steps.length} onOpen={() => setDialog('onboard')} onOff={() => setOnboard(o => ({ ...o, off: true }))} />)(stepsOf(settings))}
      <PwaBar />
      {!wideBar && (
        <div className="side-foot" ref={fitFoot}>{/* pinned under the projects, in one row: words dropped from the right as they don't fit */}
          {footButtons(labels)}
        </div>
      )}
    </aside>
  )
}
