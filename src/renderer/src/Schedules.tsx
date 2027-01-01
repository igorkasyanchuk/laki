// Scheduled tasks (the clock at the bottom of the sidebar, or ⌘K): a prompt for an agent at the times a line of English
// says (shared/when.ts), in a new workspace each run, in the project's folder (no worktree) or in one of its workspaces;
// the tasks and the runs' log (all, or one project's), the form. App.tsx passes a SchedulesApi over the daemon.
import { secretLabel } from '../../shared/env'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import type { OnlyIf, Schedule, ScheduleRun, Settings, TaskAfter, TaskNotify, TaskTrigger, View } from '../../shared/types'
import { profileOn, aiOn, botsOn, wsShown, EFFORTS, type Agent } from '../../shared/types'
import { EffortPick, PermPick } from './ModelPicker'
import { bridge } from './api'
import { hasCap } from '../../shared/caps'
import type { WorkflowItem } from '../../shared/workflow'
import type { HookRow } from '../../shared/hookMap'
import { ago } from '../../shared/widget'
import { nextTimes, WhenReads } from './WhenReads'
import { bothClocks, describe, nearTimes, nextRun, parseAfter, parseWhen, partsOf, type Rule, stamp, wsTitle, zoneName, zoneOf } from '../../shared/when'
import { CheckFirst, type CheckTest } from './CheckFirst'
import { still } from './motion'
import { dotsSay, heldSays, lastRuns, lastSays, needsRetry, runClass, runCost, runFailed, runIcon, runLine, runMissed, runTarget, type RunTarget } from './runs'
import { EVENT_WORDS, triggerWords } from './triggerWords'
import { ask, askText, cardOpen, choose, escapes, Icon, IconButton, type IconName, keep, load, type MenuItem, ON, Page, ScrollEdge, Switch, useMenu, act } from './ui'
import './stats.css'
import './schedules.css'
import './pagetitle.css'
import { clock, dayClock, schedName, soon } from './text'

export type SchedulesApi = {
  set(s: { [K in keyof Omit<Schedule, 'archived'>]?: Schedule[K] | null } & { archived?: boolean; dependents?: 'off' }): Promise<Schedule> // archived: Archive (true) or Restore (false); null: unset (missed, catchUntil, onlyIf)
  rm(id: string, dependents?: 'off'): Promise<unknown> // Delete permanently: an archived one's; dependents (T9): the tasks after it turned off
  toast?: (text: string, undo?: () => void) => void // Archive's, with Undo
  run(id: string): Promise<ScheduleRun>
  testOnlyIf?(s: { id?: string; project: string; onlyIf?: OnlyIf; preset?: string; base?: string }): Promise<{ ok: boolean; check: string; why?: string }> // W3: Test now (scheduleTestOnlyIf)
  testCheck?(s: { id?: string; project: string; check: string }): Promise<CheckTest> // W18: Test check (scheduleTestCheck) tried instead
  hooks?(s: { project: string; ws?: string }): Promise<HookRow[]> // X50: the hooks its workspace runs (scheduleHooks), read, never run
  trust?(id: string, hash?: string): Promise<{ hash: string; check: string; moved: string[]; files: { path: string; text: string }[] }> // Check first: its changed files looked at, then (the hash) trusted and on again; none: a daemon before it
  open(ws: string, tab?: string): void
  openRun?(id: string): void // W25: a workflow run, on the Workflows page
  openBot?(id: string): void // U158: a bot's chat
  pick(): Promise<{ id: string } | null> // another folder: the folder picker, then it's a project
  flows?: () => Promise<WorkflowItem[]> // Workflows on: a task may run one instead of a prompt
  branches(project: string): Promise<{ branches: string[]; main: string; current: string }> // a new workspace's base: the new-workspace page's list
  owed?(run: string, post?: boolean): Promise<{ text: string }> // R361: a /laki answer not posted: its text; post: again
  release?(run: string, drop?: boolean): Promise<unknown> // T4: a fork's held run, started (Run it); W112: one that waits in line, now, or dropped
  copy?(id: string): Promise<Schedule> // Duplicate: off, … (copy), no runs; the daemon's scheduleCopy (schedule.copy)
  skip?(id: string, off?: boolean): Promise<Schedule> // Skip next run (off: Undo skip); scheduleSkip (schedule.skip)
  settings?(s: Pick<Settings, 'scheduleMaxMinutes' | 'scheduleAtOnce' | 'scheduleStagger' | 'scheduleSpread'>): Promise<unknown> // T8: every task's time limit, runs at once
}

// a new task's suggested times on a random minute (one per window), not :00, so the tasks made from them don't all start
// at once
const MM = String(1 + Math.floor(Math.random() * 58)).padStart(2, '0')
const EXAMPLES = [`every day at 2:${MM} except weekends`, `weekdays at 9:${MM}`, `mon, wed and fri at 18:${MM}`, `weekdays at 9:${MM}; fri at 16:${MM}`, 'every 2 hours from 9am to 6pm', `tomorrow at 7:${MM}`]
const ZONES = Intl.supportedValuesOf('timeZone')
const RUNS = 8 // the log's rows until Show all
// T2: a rule of at most 2 times a day catches up by default (the daemon's catches)
const catchesOf = (rule: Rule, missed?: 'skip' | 'catchup') => (missed ?? (Math.max(...partsOf(rule).map(p => p.times.length)) <= 2 ? 'catchup' : 'skip')) === 'catchup'
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const ONLY: [string, string][] = [['commits', 'new commits on its base'], ['prs:failing', 'a PR with failing checks'], ['prs:review', 'a PR waiting for review'], ['prs:any', 'any open PR'], ['issues', 'new issues'], ['limit:5h', 'enough of the 5-hour plan limit is left'], ['limit:week', 'enough of the weekly plan limit is left'], ['cmd', 'a command says so']]
const onlyKey = (o?: OnlyIf) => (!o ? '' : o.kind === 'prs' ? `prs:${o.what}` : o.kind === 'limit' ? `limit:${o.window}` : o.kind)
const limitWords = (o: { window: '5h' | 'week'; left: number }) => `${o.left}% of the ${o.window === '5h' ? '5-hour' : 'weekly'} plan limit is left`
const onlyWords = (o?: OnlyIf) => (!o ? 'always runs' : `only if ${o.kind === 'limit' ? limitWords(o) : o.kind === 'issues' && o.label ? `new issues labeled ${o.label}` : o.kind === 'cmd' ? `\`${o.cmd.slice(0, 40)}\` says so` : (ONLY.find(x => x[0] === onlyKey(o))?.[1] ?? o.kind)}`)
const KEEPS = [1, 2, 3, 5, 10, 0] // T5: a task's run workspaces kept (0: all)
const LIMITS = [15, 30, 45, 60, 120, 240, 0] // T8: a run's time limit, minutes of its agent's working time (0: none)
const AT_ONCE = [1, 2, 3, 5, 0] // T8: runs going at once (0: no cap)
const STAGGER = [0, 2, 3, 5] // T8: minutes between a project's tasks due together (0: at once)
const SPREAD = [0, 5, 10, 15, 30] // tasks due at the same minute: up to this many minutes apart (0: on the minute)
const mins = (m: number) => (m ? (m % 60 ? `${m} min` : `${m / 60} h`) : 'no time limit')
const NOTIFY: [TaskNotify, string, string][] = [['needs', 'Tell me when it needs me or fails', 'The default'], ['always', 'Tell me always', 'When it waits, fails or is done'], ['never', 'Never tell me', 'Its log says how it went']]
// where a run goes: its words, its icon
export const WHERE: [string, string, 'fork' | 'folder'][] = [['new', 'a new workspace each run', 'fork'], ['same', 'a new workspace, then the same one each run', 'fork'], ['parent', 'in the workspace of the run it follows', 'fork'], ['local-new', 'in its folder, a new session each run', 'folder'], ['local', 'in its folder, one session', 'folder']] // parent (T9): a task after another's only
export const at = (t: number, tz?: string) => dayClock(t, tz)
const HERE = zoneName(Intl.DateTimeFormat().resolvedOptions().timeZone) // the Mac's zone, as the zone field says it when empty
const hour = (t: number, tz?: string) => clock(t, { tz })
// its next run is the one Skip next run took out (schedule.ts scheduleSkip: that due time, a minute either way)
const skipping = (s: Schedule) => s.skip !== undefined && s.next !== undefined && Math.abs(s.next - s.skip) <= 60e3
const ON_MAC = 'Tasks are changed in Laki on your Mac' // E28: a phone runs, skips and deletes them
// U2: what an empty Scheduled page offers to start from (a click fills in New task): name, when, agent, prompt
const SAMPLES: [string, string, string, string][] = [
  ["Review yesterday's PRs", `weekdays at 9:${MM}`, 'claude', "Look at the pull requests opened or updated yesterday and sum up what needs my attention, worst first."],
  ['Update dependencies', `every monday at 8:${MM}`, 'codex', 'Update the dependencies to their latest minor versions, run the tests, and open a PR with what changed.'],
  ['Check the nightly build', `every day at 7:${MM}`, 'claude', "Check last night's CI run on the main branch; if it failed, find why and propose a fix."],
]
type Form = { id?: string; askBot?: string /* a bot asked instead of an agent (Bots) */; name: string; project: string; preset: string; model?: string; effort?: string /* A82: its agent's, each run */; perm?: string /* A85 */; ws: string; prompt: string; when: string; workflow?: string; source?: Schedule['source']; widget?: string; action?: string; base?: string; noSetup?: boolean; fresh?: boolean; notify?: TaskNotify; missed?: 'skip' | 'catchup'; onLowBattery?: boolean; catchUntil?: number; onlyIf?: OnlyIf; trigger?: TaskTrigger; after?: TaskAfter; keep?: number; emptyGone?: boolean; maxMinutes?: number; maxUsd?: number /* C25 */; keepTabs?: number; noSecrets?: boolean; important?: boolean; reportTo?: string; madeBy?: string; tz?: string /* its zone as typed */; check?: string } // reportTo, madeBy (#5): where a run's end goes (unset: its maker, else you); important: on its minute, never spread; noSecrets (R6): it never waits for locked Keychain secrets
// keepTabs: Start fresh's tabs kept (schedule.ts freshTidy); after (T9): as another task's run ends; maxMinutes (T8); trigger (T4): on an event instead of times; keep, emptyGone (T5); notify (T1), missed and catchUntil (T2), onlyIf (T3): the task's // workflow: a run of it, prompt its task; widget: an extension fetched, or its action run (prompt: its argument); base: a new workspace's (unset on a new task: the repo's main, as the new-workspace page's; '': its checkout); noSetup: its worktree without the setup script
// a changed form as the page closed (Esc, ✕, a click elsewhere), and what it was as it opened: back as the page opens
// again, until it's saved or discarded
const DRAFT = 'laki.scheduleDraft'
type Draft = { form: Form; orig: string | null }

// W112: an event too soon after a run: it waits its turn, or it's held for a click
const SoonPick = ({ soon, onSoon }: { soon?: 'hold'; onSoon: (v?: 'hold') => void }) => (
  <>
    {' '}(one that comes sooner:{' '}
    <button
      type="button"
      className="link sched-soon"
      data-tip={soon ? 'Held in Runs until you click Run it. Click: started once the minutes have passed' : 'Started once the minutes have passed, one at a time. Click: held for your click instead'}
      onClick={() => onSoon(soon ? undefined : 'hold')}
    >
      {soon ? 'hold it' : 'run it then'}
    </button>
    )
  </>
)

// a list in collapsible groups (Scheduled tasks', Workflows'): the ungrouped rows first, then each group under its head
// (folded ones kept in store). A row dragged onto a head goes into that group, the picked ones with it; ⌘-click picks a
// row, ⇧-click a run of them: the bar turns them on or off or moves them; a right click on a row or a head does the same
// for it. A group is only its rows' name: New group… names one as rows go into it
// rowMenu: one row's own right click (not picked with others), given its Move to group items (Bots: its ⋯'s)

export function Grouped<T>({ items, keyOf, groupOf, onOf, row, store, what, onMove, onTurn, rowMenu, groupMenu }: { items: T[]; keyOf: (t: T) => string; groupOf: (t: T) => string | undefined; onOf: (t: T) => boolean; row: (t: T) => React.ReactNode; store: string; what: string; onMove: (keys: string[], group: string) => void; onTurn: (keys: string[], on: boolean) => void; rowMenu?: (key: string, move: MenuItem[]) => MenuItem[]; groupMenu?: (group: string) => MenuItem[] /* X11: a group's own items (Bots: Open room) */ }) {
  const [shut, setShut] = useState<string[]>(() => load<string[]>(store, []))
  const [picked, setPicked] = useState<string[]>([])
  const [over, setOver] = useState<string | null>(null)
  const anchor = useRef('')
  const [menu, openMenu] = useMenu()
  const groups = [...new Set(items.map(groupOf).filter((g): g is string => !!g))].sort((a, b) => a.localeCompare(b))
  const loose = items.filter(t => !groupOf(t))
  const order = [...loose, ...groups.flatMap(g => (shut.includes(g) ? [] : items.filter(t => groupOf(t) === g)))].map(keyOf)
  const live = picked.filter(k => items.some(t => keyOf(t) === k)) // one deleted meanwhile drops out
  useEffect(() => {
    if (!live.length) return
    const f = (e: KeyboardEvent) => escapes(e) && !document.querySelector('.menu[role=menu], .overlay') && (e.preventDefault(), setPicked([])) // before the page's Esc; a menu or dialog's own first
    window.addEventListener('keydown', f, true)
    return () => window.removeEventListener('keydown', f, true)
  }, [live.length > 0])
  const fold = (g: string) => setShut(o => (n => (keep(store, n), n))(o.includes(g) ? o.filter(x => x !== g) : [...o, g]))
  const named = (then: (g: string) => void) => void askText('New group', { placeholder: 'Release, Nightly, Reviews…', ok: 'Move' }).then(g => g?.trim() && then(g.trim()))
  const moveItems = (keys: string[]): MenuItem[] => [
    ...groups.map(g => ({ label: g, icon: 'folder', run: () => onMove(keys, g) }) as MenuItem),
    ...(keys.some(k => groupOf(items.find(t => keyOf(t) === k)!)) ? [{ label: 'No group', icon: 'x', run: () => onMove(keys, '') } as MenuItem] : []),
    { label: 'New group…', icon: 'plus', run: () => named(g => onMove(keys, g)) },
  ]
  const keysMenu = (e: React.MouseEvent, keys: string[]) =>
    openMenu(e, [
      { label: keys.length > 1 ? `Turn these ${keys.length} on` : 'Turn on', icon: 'run', run: () => onTurn(keys, true) },
      { label: keys.length > 1 ? `Turn these ${keys.length} off` : 'Turn off', icon: 'pause', run: () => onTurn(keys, false) },
      null,
      { label: 'Move to group', icon: 'folder', items: moveItems(keys) },
    ])
  const click = (e: React.MouseEvent, k: string) => {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey) return
    e.preventDefault()
    e.stopPropagation()
    if (e.shiftKey && anchor.current && order.includes(anchor.current)) {
      const [a, b] = [order.indexOf(anchor.current), order.indexOf(k)].sort((x, y) => x - y)
      setPicked(p => [...new Set([...p, ...order.slice(a, b + 1)])])
    } else setPicked(p => (p.includes(k) ? p.filter(x => x !== k) : [...p, k]))
    anchor.current = k
  }
  const dropOn = (g: string) => ({
    onDragOver: (e: React.DragEvent) => e.dataTransfer.types.includes('laki/row') && (e.preventDefault(), setOver(g)),
    onDragLeave: () => setOver(o => (o === g ? null : o)),
    onDrop: (e: React.DragEvent) => {
      const k = e.dataTransfer.getData('laki/row')
      setOver(null)
      if (k) e.preventDefault(), onMove(live.includes(k) ? live : [k], g)
    },
  })
  // U71: the keyboard's way: a row takes it, Space picks it (as ⌘-click), ⇧F10 or the Menu key opens its menu (Move to
  // group for the picked ones), as a right click does
  const rowKey = (e: React.KeyboardEvent<HTMLDivElement>, k: string) => {
    if (e.target !== e.currentTarget) return
    if (e.key === ' ') e.preventDefault(), setPicked(p => (p.includes(k) ? p.filter(x => x !== k) : [...p, k])), (anchor.current = k)
    else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
      e.preventDefault()
      const r = e.currentTarget.getBoundingClientRect()
      e.currentTarget.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: r.x + 16, clientY: r.bottom - 4 }))
    }
  }
  const rowOf = (t: T) => {
    const k = keyOf(t)
    return (
      <div key={k} role="option" tabIndex={0} aria-selected={live.includes(k)} onKeyDown={e => rowKey(e, k)} className={`grp-row ${live.includes(k) ? 'picked' : ''}`} draggable onDragStart={e => (e.dataTransfer.setData('laki/row', k), (e.dataTransfer.effectAllowed = 'move'))} onClickCapture={e => click(e, k)} onContextMenu={e => (rowMenu && !(live.includes(k) && live.length > 1) ? openMenu(e, rowMenu(k, moveItems([k]))) : keysMenu(e, live.includes(k) ? live : [k]))}>
        {row(t)}
      </div>
    )
  }
  return (
    <>
      <div className="sched-list" role="listbox" aria-multiselectable="true" aria-label={what}>
        {groups.length > 0 && loose.length > 0 && (
          <div className={`grp-head loose ${over === '' ? 'over' : ''}`} {...dropOn('')}>
            <span className="grp-name muted">No group</span>
            <span className="muted small">{loose.length}</span>
          </div>
        )}
        {loose.map(rowOf)}
        {groups.map(g => {
          const mine = items.filter(t => groupOf(t) === g)
          const on = mine.filter(onOf).length
          return (
            <div key={`g:${g}`} className="grp">
              <div className={`grp-head ${over === g ? 'over' : ''}`} {...dropOn(g)} {...act(() => fold(g))} aria-expanded={!shut.includes(g)} onContextMenu={e => keysMenu(e, mine.map(keyOf))} data-tip={`${mine.length} ${what}, ${on} on · a click ${shut.includes(g) ? 'opens' : 'folds'} it · drop rows here to move them in`}>
                <Icon name={shut.includes(g) ? 'chevronRight' : 'chevron'} size={12} />
                <Icon name="folder" size={13} />
                <span className="grp-name">{g}</span>
                <span className="muted small">
                  {mine.length}
                  {on < mine.length ? ` · ${on} on` : ''}
                </span>
                <span className="grow" />
                <IconButton icon="more" title="This group: turn all on or off, rename, ungroup" onClick={e => (e.stopPropagation(),
                  openMenu(e, [
                    { label: 'Turn all on', icon: 'run', run: () => onTurn(mine.map(keyOf), true) },
                    { label: 'Turn all off', icon: 'pause', run: () => onTurn(mine.map(keyOf), false) },
                    null,
                    { label: 'Rename…', icon: 'pencil', run: () => void askText('Rename group', { value: g, ok: 'Rename' }).then(n => n?.trim() && n.trim() !== g && onMove(mine.map(keyOf), n.trim())) },
                    { label: 'Ungroup', icon: 'x', run: () => onMove(mine.map(keyOf), '') },
                    ...(groupMenu ? [null, ...groupMenu(g)] : []),
                  ]))} />
              </div>
              {!shut.includes(g) && mine.map(rowOf)}
            </div>
          )
        })}
      </div>
      {menu}
      {live.length > 0 && (
        <div className="pick-bar grp-bar" role="toolbar" aria-label={`${live.length} picked`}>
          <b>{live.length} picked</b>
          <span className="grow" />
          <button type="button" onClick={() => onTurn(live, true)}>Turn on</button>
          <button type="button" onClick={() => onTurn(live, false)}>Turn off</button>
          <button type="button" onClick={e => openMenu(e, moveItems(live))}>Move to group</button>
          <IconButton icon="x" title="Clear (Esc)" onClick={() => setPicked([])} />
        </div>
      )}
    </>
  )
}

// project: the filter it opens with (a project's ⋯ menu); onSeen: the newest run, once all projects' runs show (the clock's dot)
// #5 Report to: each run's end (done, waiting, failed) as a message to an agent's tab or Laki AI; unset: the agent
// that made the task, else you (Tell me's notification). A run that says "Nothing to report" stays quiet
function ReportChip({ view, form, set, openMenu }: { view: View; form: Form; set: (f: Partial<Form>) => void; openMenu: ReturnType<typeof useMenu>[1] }) {
  const to = form.reportTo ?? (form.madeBy ? 'maker' : 'me')
  const named = (id?: string) => (t => t && `${(w => (w ? wsShown(w) : '?'))(view.workspaces.find(w => w.id === t.workspace))} › ${t.name}`)(view.tabs.find(t => t.id === id))
  const bots = hasCap(view, 'schedule.bot') && botsOn(view.settings) ? (view.bots ?? []) : [] // Bots: one line in a bot's chat
  const botName = (id: string) => view.bots?.find(b => `bot:${b.id}` === id)?.name
  const word = to === 'me' ? 'reports to you' : to === 'ai' ? 'reports to Laki AI' : to === 'maker' ? `reports to ${named(form.madeBy) ?? 'the agent that made it'}` : to.startsWith('bot:') ? `reports to ${botName(to) ?? 'a bot that’s gone'}` : `reports to ${named(to) ?? 'a tab that’s gone'}`
  const live = new Set(view.workspaces.filter(w => !w.archived).map(w => w.id))
  const mine = new Set(view.workspaces.filter(w => w.project === form.project).map(w => w.id)) // its project's first
  const tabs = view.tabs.filter(t => t.kind === 'agent' && live.has(t.workspace) && t.id !== form.madeBy).sort((a, b) => +mine.has(b.workspace) - +mine.has(a.workspace)).slice(0, 20) // ponytail: 20 agent tabs; any: laki schedule add --report-to
  const row = (v: string, label: string, sub: string, icon: string): MenuItem => ({ label, sub, icon, hint: to === v ? ON : undefined, run: () => set({ reportTo: v }) }) as MenuItem
  const items: MenuItem[] = [
    { head: 'Each run’s end goes to' } as MenuItem,
    row('me', 'Just me', 'Tell me says when', 'user'),
    ...(aiOn(view.settings) ? [row('ai', 'Laki AI', 'Its chat, to act on with the run’s rights', 'ai')] : []),
    ...(form.madeBy ? [row('maker', 'The agent that made it', named(form.madeBy) ?? 'Gone: it comes to you', 'robot')] : []),
    ...bots.filter(b => b.id !== form.askBot).map(b => row(`bot:${b.id}`, b.name, 'A line in its chat, to act on', 'robot')),
    ...tabs.map(t => row(t.id, named(t.id)!, 'Queued after its turn; a sleeping one wakes', 'agent')),
  ]
  return (
    <button type="button" className="nw-chip" data-field="reportTo" aria-haspopup="menu" data-tip="Where each run’s end goes: an agent tab (a lead) or Laki AI can act on it. “Nothing to report” stays quiet" onClick={e => openMenu(e, items)}>
      <Icon name={to === 'me' ? 'user' : to === 'ai' ? 'ai' : to.startsWith('bot:') ? 'robot' : 'agent'} />
      <span className="nw-chip-text">{word}</span>
      <Icon name="chevron" size={11} />
    </button>
  )
}

export function SchedulesPage({ view, api, project: start = '', make, edit: editId, onSeen, onClose }: { view: View; api: SchedulesApi; project?: string; make?: boolean /* open on a new task's form (a draft of yours first) */; edit?: string /* open on that task's form */; onSeen?: (run: string) => void; onClose: () => void }) {
  const [picked, setPicked] = useState(start) // a project's tasks and runs; '': all
  const only = view.projects.length > 1 && view.projects.some(p => p.id === picked) ? picked : '' // a removed project, or the only one: all
  const all = (view.schedules ?? []).filter(s => !only || s.project === only)
  const schedules = all.filter(s => !s.archived)
  const under = (s: Schedule) => !!s.after && schedules.some(x => x.id === s.after!.task) // T9: shown under the task it runs after
  const timed = schedules.filter(s => !s.trigger && !under(s))
  const onEvents = schedules.filter(s => s.trigger && !under(s)) // T4: their own section
  const archived = all.filter(s => s.archived).sort((a, b) => b.archived! - a.archived!)
  const [showArchived, setShowArchived] = useState(false)
  const runs = (view.runs ?? []).filter(r => !only || (r.project ?? view.schedules?.find(s => s.id === r.schedule)?.project) === only)
  const agents = view.presets.filter(p => p.agent !== 'command' && profileOn(view.settings, p)).map(p => p.name)
  const newest = view.runs?.[0]?.id
  useEffect(() => void (!only && newest && onSeen?.(newest)), [only, newest]) // filtered: another project's failure stays unread
  const where0 = (project: string) => (view.projects.find(p => p.id === project)?.git === false ? 'local' : 'new') // a folder without git: no worktrees
  const blank = (): Form => {
    const project = only || view.projects[0]?.id || ''
    const preset = agents.includes(view.settings.agent ?? '') ? view.settings.agent! : (agents[0] ?? 'claude')
    return { name: '', project, preset, ws: where0(project), prompt: '', when: '' }
  }
  const wsOf = (project: string) => view.workspaces.filter(w => w.project === project && !w.archived && w.kind !== 'local') // its folder is 'local'
  const draft = useMemo(() => {
    const d = load<Draft | null>(DRAFT, null)
    const f = d?.form
    return f && view.projects.some(p => p.id === f.project) && (!f.id || view.schedules?.some(s => s.id === f.id)) ? d : null // its project or task gone: none
  }, [])
  const [form, setForm] = useState<Form | null>(() => draft?.form ?? (make ? blank() : null))
  const [flows, setFlows] = useState<WorkflowItem[]>([])
  useEffect(() => void api.flows?.().then(setFlows, () => {}), [])
  const flowName = (id?: string) => flows.find(w => w.id === id)?.name ?? id
  const extOf = (id?: string) => view.widgets?.find(w => w.id === id)
  const extName = (id?: string, action?: string) => `${extOf(id)?.name ?? id}: ${action || 'fetch'}`
  const scopedExt = !!form?.widget && extOf(form.widget)?.scope === 'workspace' // runs in one of the project's workspaces
  const orig = useRef<string | null>(draft?.orig ?? null) // the form as it opened: Cancel asks, and a close keeps it, only when it changed
  const changed = !!form && JSON.stringify(form) !== orig.current
  useEffect(() => keep(DRAFT, changed ? ({ form, orig: orig.current } satisfies Draft) : undefined), [form])
  // a form changed and not saved goes only once you say so
  const open = async (f: Form | null) => {
    if (changed && !(await ask(form?.id ? 'Discard your changes to this task?' : 'Discard this task?', { ok: 'Discard', danger: true }))) return
    orig.current = f && JSON.stringify(f)
    setErr('')
    setForm(f)
  }
  const [err, setErr] = useState('')
  const [tested, setTested] = useState<'busy' | { ok: boolean; check: string; why?: string }>() // W3: Test now's answer, for the condition as it was
  const [shown1, setShown1] = useState<string>() // the run whose check's output is open in the log
  const [busy, setBusy] = useState<string[]>([]) // tasks whose Run now is starting
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick(n => n + 1), 30e3) // "next in 3 min" and "2 minutes ago" move on with no state change
    return () => clearInterval(t)
  }, [])
  const [saving, setSaving] = useState(false)
  const [allRuns, setAllRuns] = useState(false)
  const [ofTask, setOfTask] = useState<string>() // V101: the log of one task alone, from its row's last run
  const log = useRef<HTMLElement>(null)
  const [noRetry, setNoRetry] = useState(() => load<string[]>('laki.noRetry', [])) // U111: runs dismissed from Needs retry, the last 100
  const dismiss = (id: string) => setNoRetry(l => (n => (keep('laki.noRetry', n), n))([id, ...l].slice(0, 100)))
  const [hideSkips, setHideSkips] = useState(() => load<boolean>('laki.hideSkips', false)) // T3: skipped runs out of the log
  const [menu, openMenu] = useMenu()
  useEffect(() => setTested(undefined), [JSON.stringify(form?.onlyIf), form?.project, form?.id]) // another condition: its own test
  const set = (k: Partial<Form>) => setForm(f => f && { ...f, ...k })
  const project = view.projects.find(p => p.id === form?.project)
  const checkOn = !!api.trust // a daemon with Check first and time zones
  const tz = checkOn && form?.tz?.trim() ? zoneOf(form.tz) : undefined
  const badZone = checkOn && !!form?.tz?.trim() && !tz
  const rule = form?.when.trim() && !parseAfter(form.when) ? parseWhen(form.when, Date.now(), tz) : null // T9's "after <task>": not a time
  const fail = (e: unknown) => setErr((e as Error).message)
  const first = rule && !('error' in rule) ? nextRun(rule, Date.now()) : undefined // the next run: what the names preview
  const makes = !form?.workflow && !form?.widget && !form?.askBot && (form?.ws === 'new' || form?.ws === 'local-new' || form?.ws === 'same') // a row of its own each run (same: its first), named (a workflow's runs: as it names them)
  const shares = !!form && !form.workflow && !form.widget && !form.askBot && !!form.ws && form.ws !== 'new' && form.ws !== 'local-new' // its runs share a workspace: Continue or Start fresh
  // a new worktree each run (same: its first) starts off a branch: the project's list, its main on a new task (the new-workspace page's)
  const offBranch = makes && form?.ws !== 'local-new'
  const skip = offBranch && !!form?.noSetup && !!project?.hasSetup // each run's worktree without the setup script (the where menu's)
  const [branches, setBranches] = useState<{ project: string; branches: string[]; main: string; current: string }>()
  useEffect(() => {
    if (offBranch && form?.project && branches?.project !== form.project) api.branches(form.project).then(r => setBranches({ project: form.project, ...r }), () => setBranches(undefined))
  }, [form?.project, offBranch])
  const listed = branches?.project === form?.project ? branches : undefined
  const base = form?.base ?? (form?.id ? '' : (listed?.main ?? ''))

  const evented = !!form?.trigger && !form.workflow && !form.widget // T4: on an event, not at times
  const away = form?.trigger?.event === 'away' || form?.trigger?.event === 'back' // #1: yours, not GitHub's
  // T9: after another task: the chips' pick, or "after <name>" typed in When (the daemon finds it by name or id)
  const mine = schedules.filter(x => x.project === form?.project && x.id !== form?.id && !x.archived)
  const typed = form && !form.after ? parseAfter(form.when) : undefined
  const typedTask = typed && mine.find(x => x.id === typed.name || x.name?.toLowerCase() === typed.name.toLowerCase())
  const aftered = !evented && (!!form?.after || !!typedTask)
  const afterOn = hasCap(view, 'schedule.after')
  const effortOn = hasCap(view, 'schedule.effort') // A82: its agent's model and effort
  const awayOn = hasCap(view, 'schedule.away') // #1: a daemon that knows away and back
  const reportOn = hasCap(view, 'schedule.report') // #5: Report to
  const botOn = hasCap(view, 'schedule.bot') // Bots: a task that asks a bot
  const bots = botOn && botsOn(view.settings) ? (view.bots ?? []) : []
  const botName = (id: string) => view.bots?.find(b => b.id === id)?.name ?? 'a bot that’s gone'
  const newEach = form?.ws === 'new' && !form.workflow && !form.widget && !form.askBot // T5: a worktree each run: how many it keeps
  const checks = checkOn && !form?.widget && (!!api.testCheck || (!form?.workflow && !form?.askBot)) // a script may run first (not an extension's: it decides for itself; an agent's only on a daemon before W18)
  const ready = !!form && !saving && !badZone && (!!form.prompt.trim() || !!form.widget) && (evented || aftered || (!!rule && !('error' in rule))) && !!form.ws && (!scopedExt || !WHERE.some(x => x[0] === form.ws))
  const save = async () => {
    if (!form || !ready) return
    setSaving(true)
    setErr('')
    const asks = { ...(botOn && { askBot: form.askBot ?? '' }), ...(form.askBot && { preset: null, ws: 'new' }) } // a bot's: no agent, it picks its workspaces
    await api.set({ ...form, ...asks, name: form.name.trim() || undefined, workflow: form.workflow ?? '', widget: form.widget ?? '', action: form.action ?? '', base: offBranch ? base : '', noSetup: skip, fresh: shares && !!form.fresh, notify: form.notify ?? 'needs', missed: form.missed ?? null, onLowBattery: form.onLowBattery || null, catchUntil: form.catchUntil ?? null, onlyIf: !form.workflow && !form.widget ? (form.onlyIf ?? null) : null, trigger: evented ? form.trigger : null, ...(afterOn && { after: !evented && form.after ? form.after : null }), when: evented || (form.after && !evented) ? '' : form.when, ws: form.ws === 'parent' && !aftered ? where0(form.project) : form.ws, keep: newEach ? (form.keep ?? null) : null, emptyGone: newEach && form.emptyGone === false ? false : null, maxMinutes: !form.workflow && !form.widget ? (form.maxMinutes ?? null) : null,
      maxUsd: !form.workflow && !form.widget && !form.askBot ? (form.maxUsd ?? null) : null, keepTabs: shares && form.fresh ? (form.keepTabs ?? null) : null,
      important: !evented && !form.after && !form.widget && form.important ? true : null,
      tz: undefined, check: undefined, ...(checkOn && { tz: tz ?? '', check: checks ? (form.check?.trim() ?? '') : '' }),
      ...(reportOn && { reportTo: form.reportTo ?? null }),
      ...(effortOn && { model: form.model?.trim() ?? '', effort: form.effort ?? '', ...(hasCap(view, 'perm.ceiling') && { perm: form.perm ?? '' }) }),
      noSecrets: form.noSecrets ? true : null }).then(() => setForm(null), fail) // '': a prompt again; no base; false: with the setup script; null: unset
    setSaving(false)
  }
  const run = async (s: Schedule) => {
    setBusy(b => [...b, s.id])
    setErr('')
    await api.run(s.id).catch(fail)
    setBusy(b => b.filter(x => x !== s.id))
  }
  const edit = (s: Schedule) => {
    // the project's local workspace is its folder; one that's gone: what Where's menu offers, not an id it lacks
    const w = view.workspaces.find(x => x.id === s.ws && x.project === s.project && !x.archived)
    const ws = ['new', 'same', 'parent', 'local', 'local-new'].includes(s.ws) ? s.ws : w ? (w.kind === 'local' ? 'local' : w.id) : where0(s.project)
    if (form?.id !== s.id) open({ id: s.id, ...(s.askBot && { askBot: s.askBot }), name: s.name ?? '', project: s.project, preset: s.preset, ws, prompt: s.prompt, when: s.when, base: s.base ?? '', noSetup: s.noSetup, fresh: s.fresh, ...(s.workflow && { workflow: s.workflow, source: s.source }), ...(s.widget && { widget: s.widget, action: s.action }), notify: s.notify, missed: s.missed, onLowBattery: s.onLowBattery, catchUntil: s.catchUntil, onlyIf: s.onlyIf, trigger: s.trigger, after: s.after, keep: s.keep, emptyGone: s.emptyGone, maxMinutes: s.maxMinutes, maxUsd: s.maxUsd, keepTabs: s.keepTabs, noSecrets: s.noSecrets, important: s.important, reportTo: s.reportTo, madeBy: s.madeBy, tz: s.tz, check: s.check, model: s.model, effort: s.effort, perm: s.perm })
  }
  useEffect(() => void ((s => s && edit(s))(editId ? view.schedules?.find(x => x.id === editId) : undefined)), [])
  // T6: Fix on a task that's off after failing: its form, at the field that broke
  const [spot, setSpot] = useState<{ id: string; field: string }>() // the task's form, once it's open (a discard ask may come first)
  // Check first: its script as it is now, read, then trusted: the task goes on (schedule.ts scheduleTrust)
  const trust = async (s: Schedule) => {
    const look = await api.trust!(s.id).catch(fail)
    if (!look) return
    const text = `Its check runs on this Mac, before each run:\n\n${look.check}\n\n${look.files.map(f => `${f.path}${look.moved.includes(f.path) ? ' (changed)' : ''}\n${f.text}`).join('\n\n') || `${look.moved.join(', ')}: gone`}`
    if ((await choose(`Trust what ${titleOf(s)} checks first?`, text, [{ label: 'Not now' }, { label: 'Trust it and turn the task on', primary: true }])) === 1) await api.trust!(s.id, look.hash).catch(fail)
  }
  const fix = (s: Schedule) => s.pausedField === 'check' && api.trust ? void trust(s) : (edit(s), setSpot({ id: s.id, field: s.pausedField === 'widget' || s.pausedField === 'workflow' || s.pausedField === 'askBot' ? 'preset' : (s.pausedField ?? 'prompt') }))
  useEffect(() => {
    if (!spot || form?.id !== spot.id) return
    const el = document.querySelector<HTMLElement>(`.sched-form [data-field="${spot.field}"]`)
    el?.scrollIntoView({ block: 'center' })
    ;(el?.matches('input, button, textarea') ? el : el?.querySelector<HTMLElement>('input, button'))?.focus()
    setSpot(undefined)
  }, [spot, form?.id])
  const setTrigger = (k: Partial<TaskTrigger>) => setForm(f => (f?.trigger ? { ...f, trigger: { ...f.trigger, ...k } } : f))
  const hooks = (view.settings.inHooks ?? []).map(h => h.name) // Settings › Tunnels › Webhooks: what a webhook task may name
  const hookMenu = (e: React.MouseEvent) => openMenu(e, hooks.map(h => ({ label: h, icon: 'zap', hint: form?.trigger?.hook === h ? ON : undefined, run: () => setTrigger({ hook: h }) }) as MenuItem))
  const eventMenu = (e: React.MouseEvent) =>
    openMenu(e, [
      ...EVENT_WORDS.filter(([k]) => awayOn || (k !== 'away' && k !== 'back')).map(([k, words, icon]) => (k === 'webhook' ? { label: `When ${words}`, icon, hint: form?.trigger?.event === k ? ON : hooks.length ? undefined : 'Settings › Tunnels › Webhooks first', disabled: !hooks.length, run: () => setTrigger({ event: k, hook: form?.trigger?.hook ?? hooks[0], branch: undefined, label: undefined, by: undefined }) } : { label: `When ${words}`, icon, hint: form?.trigger?.event === k ? ON : undefined, run: () => setTrigger({ event: k }) }) as MenuItem),
      null,
      { label: 'At times instead', icon: 'clock', run: () => set({ trigger: undefined }) },
    ])
  // T9: the task it runs after, and how that run must end
  const afterTo = (k: Partial<TaskAfter>) => setForm(f => (f?.after ? { ...f, after: { ...f.after, ...k } } : f))
  const afterName = (id?: string) => (t => (t ? titleOf(t) : 'a task that is gone'))(view.schedules?.find(x => x.id === id))
  const afterMenu = (e: React.MouseEvent) =>
    openMenu(e, [
      { head: 'Runs after' },
      ...mine.map(t => ({ label: titleOf(t), sub: t.after ? `after ${afterName(t.after.task)}` : t.trigger ? triggerWords(t.trigger) : describe(t.rule), icon: 'cornerUpRight', hint: form?.after?.task === t.id ? ON : undefined, run: () => afterTo({ task: t.id }) }) as MenuItem),
      null,
      { label: 'At times instead', icon: 'clock', run: () => set({ after: undefined, ...(form?.ws === 'parent' && { ws: where0(form.project) }) }) },
    ])
  const afterHow = (e: React.MouseEvent) =>
    openMenu(e, [
      { label: 'When it ended done', sub: 'Not failed, not waiting for you', icon: 'check', hint: form?.after?.when !== 'any' ? ON : undefined, run: () => afterTo({ when: 'done' }) },
      { label: 'However it ended', sub: 'Done, failed or stopped', icon: 'cornerUpRight', hint: form?.after?.when === 'any' ? ON : undefined, run: () => afterTo({ when: 'any' }) },
    ])
  const byMenu = (e: React.MouseEvent) =>
    openMenu(e, (['any', 'others', 'me'] as const).map(k => ({ label: k === 'any' ? 'By anyone' : k === 'others' ? 'By others' : 'By me', sub: k === 'me' ? 'Your GitHub login' : undefined, icon: 'user', hint: (form?.trigger?.by ?? 'any') === k ? ON : undefined, run: () => setTrigger({ by: k === 'any' ? undefined : k }) }) as MenuItem))
  const keepMenu = (e: React.MouseEvent) =>
    openMenu(e, [
      { head: 'Its run workspaces' },
      ...KEEPS.map(n => ({ label: n ? `Keep the last ${n}` : 'Keep them all', sub: n === 5 ? 'The default' : undefined, icon: 'archive', hint: (form?.keep ?? 5) === n ? ON : undefined, run: () => set({ keep: n }) }) as MenuItem),
      null,
      { label: 'Archive a run that changed nothing', sub: 'As its agent ends: no diff, no PR', icon: 'archive', hint: form?.emptyGone !== false ? ON : undefined, run: () => set({ emptyGone: form?.emptyGone === false ? undefined : false }) },
    ])
  // Start fresh: how many of its tabs stay, the newest (schedule.ts freshTidy)
  const tabsMenu = (e: React.MouseEvent) =>
    openMenu(e, [
      { head: 'Its tabs, a new one each run' },
      ...[1, 3, 5, 10, 0].map(n => ({ label: n ? `Keep the last ${n}` : 'Keep them all', sub: n === 3 ? 'The default' : undefined, icon: 'agent', hint: (form?.keepTabs ?? 3) === n ? ON : undefined, run: () => set({ keepTabs: n }) }) as MenuItem),
    ])
  // T8: its runs' time limit (its agent's working time: a wait for you isn't counted), and every task's
  const allMax = view.settings.scheduleMaxMinutes ?? 60
  const atOnce = view.settings.scheduleAtOnce ?? 2
  const stagger = view.settings.scheduleStagger ?? 0
  const spread = view.settings.scheduleSpread ?? 0
  const limitMenu = (e: React.MouseEvent) =>
    openMenu(e, [
      { head: "Stop a run after (its agent's working time)" },
      { label: `As every task: ${mins(allMax)}`, sub: 'Below', icon: 'clock', hint: form?.maxMinutes === undefined ? ON : undefined, run: () => set({ maxMinutes: undefined }) },
      ...LIMITS.map(n => ({ label: n ? `After ${mins(n)}` : 'Never', icon: 'clock', hint: form?.maxMinutes === n ? ON : undefined, run: () => set({ maxMinutes: n }) }) as MenuItem),
      ...(form?.askBot
        ? []
        : [
            null,
            { head: 'Stop a run once it has spent' },
            { label: 'No spend limit', icon: 'dollar', hint: form?.maxUsd === undefined ? ON : undefined, run: () => set({ maxUsd: undefined }) } as MenuItem,
            { label: form?.maxUsd !== undefined ? `$${form.maxUsd}…` : 'An amount…', sub: "Its agent's and subagents' cost, at API prices", icon: 'dollar', hint: form?.maxUsd !== undefined ? ON : undefined, run: () => void askText('Stop a run once it has spent', { value: String(form?.maxUsd ?? 2), placeholder: '2', text: 'Dollars, for one run. It stops as Stop does: its chat and workspace stay, the next runs go on.', ok: 'Set' }).then(v => (n => (v === null ? undefined : n > 0 && n <= 1000 ? set({ maxUsd: n }) : fail(new Error('Dollars, over 0 to 1000'))))(Number(String(v ?? '').replace(/^\$/, '')))) } as MenuItem,
          ]),
      ...(api.settings
        ? [
            null,
            { head: 'Every task' },
            ...LIMITS.map(n => ({ label: n ? `Stop after ${mins(n)}` : 'No time limit', sub: n === 60 ? 'The default' : undefined, icon: 'clock', hint: allMax === n ? ON : undefined, run: () => void api.settings!({ scheduleMaxMinutes: n }).catch(fail) }) as MenuItem),
            null,
            ...AT_ONCE.map(n => ({ label: n ? `${n} at once` : 'Any number at once', sub: n === 2 ? 'The default: the rest wait their turn' : undefined, icon: 'layers', hint: atOnce === n ? ON : undefined, run: () => void api.settings!({ scheduleAtOnce: n }).catch(fail) }) as MenuItem),
            null,
            { head: "A project's tasks due together" },
            ...STAGGER.map(n => ({ label: n ? `${n} minutes apart` : 'All at once', sub: n ? 'The first at once, the next in line' : 'The default', icon: 'timer', hint: stagger === n ? ON : undefined, run: () => void api.settings!({ scheduleStagger: n }).catch(fail) }) as MenuItem),
            null,
            { head: 'Tasks due at the same minute' },
            ...SPREAD.map(n => ({ label: n ? `Spread tasks due together by up to ${n} min` : 'All on the minute', sub: n ? "In the list's order; an important task keeps its minute" : 'The default', icon: 'timer', hint: spread === n ? ON : undefined, run: () => void api.settings!({ scheduleSpread: n }).catch(fail) }) as MenuItem),
          ]
        : []),
    ])
  const titleOf = (s: Schedule) => schedName(s, view.widgets)
  // T9: the tasks that run after it, turned off as it goes (asked first)
  const after = (s: Schedule) => (view.schedules ?? []).filter(x => x.after?.task === s.id && !x.archived)
  const offToo = (s: Schedule) => (n => (n.length ? ` ${n.map(titleOf).join(', ')} ${n.length > 1 ? 'run' : 'runs'} after it: ${n.length > 1 ? 'they turn' : 'it turns'} off.` : ''))(after(s))
  const rm = (s: Schedule) => ask(`Delete the scheduled task ${titleOf(s)} permanently?`, { text: `It and its settings go for good; its runs stay in the log.${offToo(s)}`, ok: 'Delete permanently', danger: true }).then(y => y && api.rm(s.id, 'off').catch(fail))
  // Duplicate: the copy opens in the form, off, to change its time or prompt and turn it on
  const copy = (s: Schedule) => api.copy?.(s.id).then(c => (edit(c), api.toast?.(`Made ${titleOf(c)}: off until you turn it on`)), fail)
  // Archive: off the list and never run, until it's restored; the toast's Undo restores it
  const archive = async (s: Schedule, on: boolean) =>
    (!on || !after(s).length || (await ask(`Archive ${titleOf(s)}?`, { text: offToo(s).trim(), ok: 'Archive' }))) &&
    api.set({ id: s.id, archived: on, ...(on && { dependents: 'off' as const }) }).then(
      () => (on && form?.id === s.id && setForm(null), api.toast?.(on ? `Archived ${titleOf(s)}` : `Restored ${titleOf(s)}`, on ? () => void api.set({ id: s.id, archived: false }).catch(fail) : undefined)),
      fail,
    )
  const where = (ws: string) => (ws ? (WHERE.find(x => x[0] === ws)?.[1] ?? `in ${view.workspaces.find(w => w.id === ws)?.name || ws}`) : 'pick a workspace: it has none yet')
  const nameOf = (id: string) => view.projects.find(p => p.id === id)?.name ?? id
  const pickProject = async (id: string) => {
    const p = id === '+' ? await api.pick().catch(e => (fail(e), null)) : { id }
    if (p && p.id !== form?.project) set({ project: p.id, ws: scopedExt ? (wsOf(p.id)[0]?.id ?? '') : where0(p.id), base: undefined }) // the same one keeps its Where; a per-workspace extension's: one of the new project's; its base: the new one's main
  }
  // every local branch, a filter on top (the new-workspace page's)
  const baseMenu = (e: React.MouseEvent) =>
    listed &&
    openMenu(e, [
      ...(listed.branches.length > 6 ? [{ filter: 'Type to filter…' } as MenuItem] : []),
      ...listed.branches.map(b => ({ label: b, icon: 'pr', mono: true, pill: b === listed.current ? 'checked out' : undefined, hint: b === base ? ON : undefined, run: () => set({ base: b }) }) as MenuItem),
    ])

  const filterMenu = (e: React.MouseEvent) =>
    openMenu(e, [{ label: 'All projects', hint: !only ? ON : undefined, run: () => setPicked('') }, null, ...view.projects.map(p => ({ label: p.name, icon: p.git === false ? 'folder' : 'fork', hint: only === p.id ? ON : undefined, run: () => setPicked(p.id) }) as MenuItem)])
  const projectMenu = (e: React.MouseEvent) =>
    openMenu(e, [
      ...view.projects.map(p => ({ label: p.name, icon: p.git === false ? 'folder' : 'fork', hint: form?.project === p.id ? ON : undefined, run: () => pickProject(p.id) }) as MenuItem),
      null,
      { label: 'Another folder…', icon: 'folderPlus', run: () => pickProject('+') },
    ])
  const whereMenu = (e: React.MouseEvent) =>
    form &&
    openMenu(e, [
      ...(scopedExt ? [] : [{ head: 'Each run' } as MenuItem]),
      ...WHERE.filter(([k]) => !scopedExt && (k !== 'parent' || (aftered && !form.workflow && !form.widget)) && ((k !== 'new' && k !== 'same') || project?.git !== false)).flatMap(([k, label, icon]) => [
        { label: label[0].toUpperCase() + label.slice(1), icon, hint: form.ws === k && !(k === 'new' && skip) ? ON : undefined, run: () => set({ ws: k, noSetup: undefined }) } as MenuItem,
        // as the new-workspace page's New worktree, no setup: a prompt's task, where the project has a setup script
        ...(k === 'new' && !form.workflow && !form.widget && project?.hasSetup ? [{ label: 'A new workspace each run, no setup', icon, sub: "Without the project's setup script", hint: skip ? ON : undefined, run: () => set({ ws: k, noSetup: true }) } as MenuItem] : []),
      ]),
      ...(wsOf(form.project).length ? [null, { head: 'In one of its workspaces' }, ...wsOf(form.project).map(w => ({ label: w.name || w.id, icon: 'terminal', hint: form.ws === w.id ? ON : undefined, run: () => set({ ws: w.id }) }) as MenuItem)] : []),
    ])
  const runnable = flows.filter(w => !w.problems.length && (w.source === 'yours' || w.project === form?.project)) // a project's: in that project only
  // what a task can do with an extension: fetch it, or run one of its actions (only the ones it has)
  const exts = (view.widgets ?? []).filter(x => (x.on || x.id === form?.widget) && (x.every !== undefined || x.actions?.length))
  const pickExt = (id: string, action?: string) => {
    const sc = extOf(id)?.scope === 'workspace'
    const ws = sc ? (wsOf(form!.project).some(w => w.id === form!.ws) ? form!.ws : (wsOf(form!.project)[0]?.id ?? '')) : form!.ws // per workspace: one of its own
    set({ widget: id, action, askBot: undefined, workflow: undefined, source: undefined, ws })
  }
  const agentMenu = (e: React.MouseEvent) =>
    form &&
    openMenu(
      e,
      [
        { head: 'Agent' },
        ...(agents.includes(form.preset) ? agents : [...agents, form.preset]).map(a => ({ label: a, icon: 'agent', hint: !form.workflow && !form.widget && !form.askBot && form.preset === a ? ON : undefined, run: () => set({ preset: a, askBot: undefined, workflow: undefined, source: undefined, widget: undefined, action: undefined }) }) as MenuItem), // its own, if switched off since
        ...(bots.length ? [null, { head: 'Bot' }, ...bots.map(b => ({ label: b.name, sub: 'it picks its workspaces', icon: 'robot', hint: form.askBot === b.id ? ON : undefined, run: () => set({ askBot: b.id, workflow: undefined, source: undefined, widget: undefined, action: undefined }) }) as MenuItem)] : []),
        ...(runnable.length ? [null, { head: 'Workflow' }, ...runnable.map(w => ({ label: w.name, sub: w.source === 'project' ? 'the project’s' : 'yours', icon: 'flow', hint: form.workflow === w.id ? ON : undefined, run: () => set({ workflow: w.id, source: w.source === 'project' ? 'project' : 'yours', askBot: undefined, widget: undefined, action: undefined }) }) as MenuItem)] : []),
        ...(exts.length ? [null, { head: 'Extension' }, ...exts.map(x => ({ label: x.name, sub: x.on ? undefined : 'off: runs once it’s on', icon: 'panel', hint: form.widget === x.id ? ON : undefined, items: [...(x.every !== undefined ? [{ label: 'Fetch it', sub: 'its data, now', icon: 'refresh', hint: form.widget === x.id && !form.action ? ON : undefined, run: () => pickExt(x.id) } as MenuItem] : []), ...(x.actions ?? []).map(a => ({ label: a, sub: 'one of its actions', icon: 'run', hint: form.widget === x.id && form.action === a ? ON : undefined, run: () => pickExt(x.id, a) }) as MenuItem)] }) as MenuItem)] : []),
      ],
      'right',
    )
  // T2: what a run the Mac slept through does; T3: when it runs at all
  const missedMenu = (e: React.MouseEvent) =>
    openMenu(e, [
      { label: 'Run it when the Mac wakes', sub: 'Once, the latest time it missed', icon: 'clock', hint: rule && !('error' in rule) && catchesOf(rule, form?.missed) ? ON : undefined, run: () => set({ missed: 'catchup' }) },
      { label: 'Until a time…', sub: form?.catchUntil !== undefined ? `Until ${hm(form.catchUntil)}` : 'Until its next time', icon: 'clock', run: () => void askText('Catch up until what time?', { value: form?.catchUntil !== undefined ? hm(form.catchUntil) : '10:00', placeholder: 'empty: until its next time', ok: 'Set' }).then(t => { if (t === null) return; const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim()); set({ missed: 'catchup', catchUntil: m ? Math.min(1439, Number(m[1]) * 60 + Number(m[2])) : undefined }) }) },
      { label: 'Skip it', sub: 'The log says it was missed', icon: 'minus', hint: rule && !('error' in rule) && !catchesOf(rule, form?.missed) ? ON : undefined, run: () => set({ missed: 'skip' }) },
      ...(rule && !('error' in rule) && catchesOf(rule, form?.missed) ? [{ label: 'On a low battery too', sub: 'Else, under 20%, it waits for power', icon: 'batteryLow' as const, hint: form?.onLowBattery ? ON : undefined, run: () => set({ onLowBattery: !form?.onLowBattery }) }] : []),
    ])
  const onlyMenu = (e: React.MouseEvent) =>
    openMenu(e, [
      { label: 'Always runs', sub: 'At every time it says', icon: 'clock', hint: !form?.onlyIf ? ON : undefined, run: () => set({ onlyIf: undefined }) },
      ...ONLY.map(([k, words]) => ({
        label: `Only if ${words}`,
        sub: k === 'commits' ? 'Since its last run that started an agent' : k.startsWith('limit') ? (form?.onlyIf?.kind === 'limit' && onlyKey(form.onlyIf) === k ? `${form.onlyIf.left}% left; else it waits for the reset` : 'Else it waits for the reset') : k === 'issues' ? 'Since its last run; a label…' : k === 'cmd' ? 'Yours, in the project folder: exit 0 runs it' : 'The project’s open PRs',
        icon: k === 'cmd' ? 'terminal' : k.startsWith('limit') ? 'percent' : k.startsWith('prs') ? 'pr' : k === 'issues' ? 'alertCircle' : 'fork',
        hint: onlyKey(form?.onlyIf) === k ? ON : undefined,
        run: () =>
          k.startsWith('limit')
            ? void askText(`Only if enough of the ${k === 'limit:5h' ? '5-hour' : 'weekly'} plan limit is left`, { value: String(form?.onlyIf?.kind === 'limit' ? form.onlyIf.left : 30), placeholder: '30', text: "At least this % left, for its profile's account; else it waits for the reset (no limit known: it runs).", ok: 'Set' }).then(v => { const n = Math.round(Number(v?.trim().replace(/%$/, ''))); if (v !== null && n >= 1 && n <= 99) set({ onlyIf: { kind: 'limit', window: k === 'limit:5h' ? '5h' : 'week', left: n } }) })
            : k === 'cmd'
            ? void askText('Only if this command says so', { value: form?.onlyIf?.kind === 'cmd' ? form.onlyIf.cmd : '', placeholder: 'test -n "$(git log -1 --since=1.day)"', text: 'Run in the project folder, 60 s at most: exit 0 runs the task, its first line is {{check}}.', ok: 'Set' }).then(c => c?.trim() && set({ onlyIf: { kind: 'cmd', cmd: c.trim() } }))
            : k === 'issues'
              ? void askText('Only if there are new issues', { value: form?.onlyIf?.kind === 'issues' ? (form.onlyIf.label ?? '') : '', placeholder: 'a label (optional)', ok: 'Set' }).then(l => l !== null && set({ onlyIf: { kind: 'issues', ...(l.trim() && { label: l.trim() }) } }))
              : set({ onlyIf: k === 'commits' ? { kind: 'commits' } : { kind: 'prs', what: k.slice(4) as 'failing' | 'review' | 'any' } }),
      }) as MenuItem),
    ])
  const failed = runs.filter(runFailed).length
  const missed = runs.filter(runMissed).length
  const retry = needsRetry(runs, schedules, noRetry)
  const next = schedules.reduce((m, x) => (x.on && x.next && (!m || x.next < m) ? x.next : m), 0) // the soonest; 0: none on
  // a run's row goes to what it made (runs.ts runTarget), while there's something to see
  const liveWs = (ws: string) => view.workspaces.some(w => w.id === ws && !w.archived)
  const target = (r: ScheduleRun) => runTarget(r, { ...(api.openRun && { flows: view.flows }), ...(api.openBot && { bots: view.bots }), live: liveWs })
  const goTo = (t: RunTarget | undefined) => (go => t && { role: 'button', tabIndex: 0, 'data-tip': t.tip, onClick: go, onKeyDown: (e: React.KeyboardEvent) => e.key === 'Enter' && e.target === e.currentTarget /* not its buttons' */ && go() })(() => (t!.kind === 'run' ? api.openRun!(t!.id) : t!.kind === 'bot' ? api.openBot!(t!.id) : api.open(t!.id, t!.tab)))
  const ofIt = ofTask ? runs.filter(r => r.schedule === ofTask) : runs
  const logged = hideSkips && !ofTask ? ofIt.filter(r => !r.skipped) : ofIt
  const lasts = lastRuns(runs)
  const toLog = (id: string) => (setOfTask(id), requestAnimationFrame(() => log.current?.scrollIntoView({ block: 'start', behavior: still() ? 'auto' : 'smooth' })))
  const waiting = new Set((view.schedules ?? []).flatMap(s => s.again?.runs ?? [])) // W112: rows whose event still waits in line
  const shown = allRuns ? logged : logged.slice(0, RUNS)
  const valid = !!rule && !('error' in rule)

  // T8: the ones waiting their turn, in order (behind the one before, the first behind a run going); tasks due within 5
  // minutes of another of their project's
  const line = schedules.filter(x => x.queued !== undefined).sort((a, b) => a.queued! - b.queued!)
  const going = runs.find(r => r.state === 'running')
  const behind = (s: Schedule) => (b => (b ? titleOf(b) : going?.name))(line[line.indexOf(s) - 1])
  const near = nearTimes(schedules)
  // a task's row: the list's, and the empty list's samples (B6)
  const row = (s: Schedule, seen: string[] = []): React.ReactNode => (
    <>
                <div className={`sched-row ${s.on ? '' : 'off'} ${form?.id === s.id ? 'editing' : ''}`}>
                  {((k: IconName) => (
                    <span className="sched-icon" data-kind={k}>
                      <Icon name={k} />
                    </span>
                  ))(s.workflow ? 'flow' : s.widget ? 'panel' : s.ws === 'new' || s.ws === 'same' || s.ws === 'parent' ? 'fork' : s.ws.startsWith('local') ? 'folder' : 'terminal')}
                  <button type="button" className="sched-main" data-tip="Edit" onClick={() => edit(s)}>
                    <span className="sched-name">{s.name || (s.widget && !s.prompt ? extName(s.widget, s.action) : s.prompt)}</span>
                    <span className="sched-meta">
                      <b>{s.after ? `after ${s.after.when}` : s.trigger ? triggerWords(s.trigger) : describe(s.rule)}</b>
                      {s.after ? (
                        <span>{s.on ? `as ${(p => (p ? titleOf(p) : 'a task that is gone'))(view.schedules?.find(x => x.id === s.after!.task))} ends` : 'off'}</span>
                      ) : s.trigger ? (
                        <span>{s.on ? 'on events' : 'off'}</span>
                      ) : s.on && s.next ? (
                        <span className="sched-next" data-tip={s.starts ? `Due ${at(s.next)}; it starts ${clock(s.starts)}: tasks due at the same minute are spread (the menu by its time limit)` : bothClocks(s.next, s.tz, at, hour)}>
                          {s.starts ? `${clock(s.next)}, starts ${clock(s.starts)} (spread)` : skipping(s) ? `next ${(n => (n ? soon(n) : 'none'))(nextRun(s.rule, s.next + 60e3))} (${new Date(s.next).toLocaleDateString([], { weekday: 'short' })} skipped)` : `next ${soon(s.next)}${s.tz && hour(s.next) !== hour(s.next, s.tz) ? ` · ${hour(s.next)} here` : ''}`}
                        </span>
                      ) : (
                        <span>{s.rule.once && s.last ? 'ran' : 'off'}</span>
                      )}
                    </span>
                    <span className="sched-tags">
                      {s.queued !== undefined && <span className="tag warn" data-tip={s.notBefore ? `Due ${clock(s.queued)}, it starts ${clock(s.notBefore)} (${soon(s.notBefore)}): spread or staggered, in Every task` : 'Every run going at once is taken: it starts as one ends'}>{(b => (b ? `queued behind ${b}` : 'queued'))(behind(s))}</span>}
                      {near.has(s.id) && s.on && <span className="tag sched-near" data-tip={`Due within 5 minutes of ${near.get(s.id)!.map(titleOf).join(', ')}: their agents start together`}>near {titleOf(near.get(s.id)![0])}{near.get(s.id)!.length > 1 ? ` +${near.get(s.id)!.length - 1}` : ''}</span>}
                      <span className="tag">{nameOf(s.project)}</span>
                      {s.askBot ? (
                        <span className="tag">bot: {botName(s.askBot)}</span>
                      ) : s.workflow ? (
                        <span className="tag">workflow: {flowName(s.workflow)}</span>
                      ) : s.widget ? (
                        <span className="tag">{s.name ? `extension: ${extName(s.widget, s.action)}` : 'extension'}</span>
                      ) : (
                        <>
                          <span className="tag">{s.preset}</span>
                          <span className="tag">{s.ws === 'same' && s.sameWs ? `the same one each run: ${view.workspaces.find(w => w.id === s.sameWs)?.name || s.sameWs}` : where(s.ws)}{s.fresh ? ', fresh each run' : ''}</span>
                          {s.check && <span className="tag" data-tip={`Runs first, its output in the prompt; nothing to do, no agent: ${s.check.slice(0, 200)}`}>checks first</span>}
                          {s.base && <span className="tag">off {s.base}</span>}
                          {s.noSetup && <span className="tag">no setup</span>}
                          {s.again?.why === 'secret' && <span className="tag" data-tip={`Waiting for locked secrets${s.again.names?.length ? `: ${s.again.names.map(n => secretLabel(n, id => view.projects.find(p => p.id === id)?.name ?? id, view.bots)).join(', ')}` : ''}. Open Laki, or Run now runs it without them`}>waiting for secrets{s.again.missed ? ` · ${s.again.missed} missed` : ''}</span>}
                          {!!s.kept && <span className="tag" data-tip="Older runs past its keep that weren't archived: uncommitted work, an open PR, pinned or an agent at work">{s.kept} older {s.kept === 1 ? 'run' : 'runs'} kept: they have work</span>}
                        </>
                      )}
                    </span>
                  </button>
                  {/* V101: how its last run ended, a dot for each of its last five; a click: the log, of it alone */}
                  {(t => t && (
                    <button type="button" className={`sched-last ${t.last[0] ? runClass(t.last[0]) : 'skipped'}`} data-tip={`${runLine(t.last[0] ?? t.skip!)} · its runs in the log below`} onClick={() => toLog(s.id)}>
                      {t.last[0] ? (
                        <>
                          <Icon name={runIcon(t.last[0])} size={11} /> {lastSays(t.last[0])} · {ago(t.last[0].at)}
                          <span className="sched-dots" role="img" aria-label={dotsSay(t.last)}>
                            {[...t.last].reverse().map(r => <i key={r.id} className={runClass(r)} />)}
                          </span>
                          {(c => c && ` ${c}`)(runCost(runs, s.id))}
                        </>
                      ) : (
                        <span>{t.skip!.what}</span>
                      )}
                    </button>
                  ))(lasts.get(s.id))}
                  <span className="sched-acts">
                    {busy.includes(s.id) ? <span className="btn-spin" role="status" aria-label="Starting" /> : <IconButton icon="run" title="Run now" onClick={() => run(s)} />}
                    {api.skip && s.on && !s.after && !s.trigger && s.next !== undefined && (skipping(s) ? <IconButton icon="undo" title="Undo skip: its next run goes ahead" onClick={() => void api.skip!(s.id, true).catch(fail)} /> : <IconButton icon="skipForward" title="Skip next run: only that one, never caught up" onClick={() => void api.skip!(s.id).catch(fail)} />)}
                    {api.copy && <IconButton icon="copy" title="Duplicate: the same settings and schedule, named … (copy), off" onClick={() => void copy(s)} />}
                    <IconButton icon="archive" title="Archive: off the list, never runs; Archived below brings it back" disabled={!bridge} onClick={() => void archive(s, true)} />
                  </span>
                  <Switch on={s.on} disabled={!bridge} tip={!bridge ? ON_MAC : s.on ? (s.after ? 'On: runs as the task above ends' : 'On: runs at its times') : 'Off'} onChange={on => api.set({ id: s.id, on }).catch(e => (/trust it first/.test((e as Error).message) && api.trust ? void trust(s) : fail(e)))} />
                </div>
      {/* T9: the tasks that run after it, under it */}
      {(kids => kids.length > 0 && <div className="sched-deps">{kids.map(k => <div key={k.id}>{row(k, [...seen, s.id])}</div>)}</div>)(schedules.filter(x => x.after?.task === s.id && !seen.includes(x.id)))}
    </>
  )
  // the task's form: a panel at the page's right (Page's side), the list beside it; Esc or × closes it (a change: asked first)
  const editing = form?.id ? schedules.find(x => x.id === form.id) : undefined
  const side = form && (
    // Enter in a field never saves it (a time typed, a name): ⌘⏎ or the button does
    <form key={form.id ?? 'new'} className="form sched-form sched-side" aria-label={form.id ? 'Edit task' : 'New task'} onSubmit={e => e.preventDefault()} onKeyDown={e => (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && (e.preventDefault(), save()), e.key === 'Escape' && !e.defaultPrevented && !e.nativeEvent.isComposing && !cardOpen() && (e.preventDefault(), void open(null)))}>
      <div className="sched-side-head">
        <span className="sched-icon" data-kind={form.workflow ? 'flow' : form.widget ? 'panel' : 'fork'}>
          <Icon name={form.id ? 'pencil' : 'plus'} />
        </span>
        <span className="sched-side-title">
          <b>{form.id ? 'Edit task' : 'New task'}</b>
          <span className="muted small">{editing ? titleOf(editing) : project?.name}</span>
        </span>
        <IconButton icon="x" title={changed ? 'Close (asks first: it has changes)' : 'Close (Esc)'} onClick={() => void open(null)} />
      </div>
      <div className="sched-side-body">
        {err && <div className="field-err">{err}</div>}
        <section className="sched-field" data-field="what">
          <h4>What</h4>
          <div className="nw-card nw-composer">
            {form.widget && !form.action ? (
              <div className="muted small sched-ext-says">Fetches {extOf(form.widget)?.name ?? form.widget} at its times, on top of its own schedule. Off, it waits until you turn it on.</div>
            ) : (
              <textarea rows={3} data-field="prompt" value={form.prompt} aria-label={form.workflow ? 'Its task' : form.widget ? 'Its argument' : 'Prompt'} placeholder={form.workflow ? `What ${flowName(form.workflow)} works on: its {{task}}` : form.widget ? `Optional: what ${form.action} gets as $WIDGET_ARG` : 'What the agent should do: update the dependencies, run the tests, open a PR if they pass'} onChange={e => set({ prompt: e.target.value })} autoFocus />
            )}
            <div className="prompt-tools">
              <span className="prompt-tools-end">
                <button type="button" className="nw-pick" data-field="preset" aria-haspopup="menu" data-tip="The agent that gets it, a workflow that runs it, or an extension to fetch" onClick={agentMenu}>
                  <Icon name={form.askBot ? 'robot' : form.workflow ? 'flow' : form.widget ? 'panel' : 'agent'} />
                  <span>{form.askBot ? botName(form.askBot) : form.workflow ? flowName(form.workflow) : form.widget ? extName(form.widget, form.action) : form.preset}</span>
                  <Icon name="chevron" size={11} />
                </button>
                {effortOn && !form.askBot && !form.workflow && !form.widget && (
                  <>
                    <input className="sched-model" value={form.model ?? ''} placeholder="model: its own" aria-label="Model" spellCheck={false} onChange={e => setForm(f => f && { ...f, model: e.target.value })} />
                    <EffortPick efforts={EFFORTS[(view.presets.find(p => p.name === form.preset)?.agent ?? form.preset) as Agent]} value={form.effort} onChange={effort => setForm(f => f && { ...f, effort })} />
                    {hasCap(view, 'perm.ceiling') && <PermPick value={form.perm} max={view.settings.agentPermMax} onChange={perm => setForm(f => f && { ...f, perm })} />}
                  </>
                )}
              </span>
            </div>
          </div>
        </section>
        <section className="sched-field">
          <h4>{evented ? 'On' : form.after ? 'After' : 'When'}</h4>
          {evented ? (
            <>
              <div className="nw-chips sched-event">
                <button type="button" className="nw-chip" aria-haspopup="menu" data-tip={away ? 'What starts it: the screen locked, the Mac asleep or no input; back: an unlock or a key' : "What starts it: GitHub's, read every few minutes"} onClick={eventMenu}>
                  <Icon name="activity" />
                  <span className="nw-chip-text">{triggerWords(form.trigger!)}</span>
                  <Icon name="chevron" size={11} />
                </button>
                {away ? (
                  <>
                    <label className="nw-chip" data-tip={form.trigger!.event === 'away' ? 'It runs once you’ve been away this long (once an away)' : 'Only after an away at least this long: a coffee break doesn’t count'}>
                      <Icon name="clock" />
                      <span className="nw-chip-text">away at least</span>
                      <input className="nw-chip-input sched-mins" type="number" min={1} max={1440} value={form.trigger!.away ?? 10} aria-label="Away for at least (minutes)" onChange={e => setTrigger({ away: Math.max(1, Math.min(1440, Math.round(Number(e.target.value) || 10))) })} />
                      <span className="nw-chip-text">min</span>
                    </label>
                    {form.trigger!.event === 'back' && (
                      <label className="nw-chip" data-tip="How long after you’re back it starts (0 to 5 min): a moment to sit down">
                        <Icon name="timer" />
                        <span className="nw-chip-text">wait</span>
                        <input className="nw-chip-input sched-mins" type="number" min={0} max={5} value={form.trigger!.wait ?? 0} aria-label="Wait after I’m back (minutes)" onChange={e => setTrigger({ wait: Math.max(0, Math.min(5, Math.round(Number(e.target.value) || 0))) || undefined })} />
                        <span className="nw-chip-text">min</span>
                      </label>
                    )}
                  </>
                ) : form.trigger!.event === 'webhook' ? (
                  <>
                    <button type="button" className="nw-chip" aria-haspopup="menu" data-tip="Which of Settings › Tunnels › Webhooks" onClick={hookMenu}>
                      <Icon name="zap" />
                      <span className="nw-chip-text">{form.trigger!.hook ?? 'a webhook'}</span>
                      <Icon name="chevron" size={11} />
                    </button>
                    <label className="nw-chip" data-tip="Only this event of it, as it sends it (issues, push; Linear's Issue). Empty, every event">
                      <Icon name="activity" />
                      <input className="nw-chip-input" value={form.trigger!.hookEvent ?? ''} aria-label="Its event" placeholder="any event" spellCheck={false} onChange={e => setTrigger({ hookEvent: e.target.value || undefined })} />
                    </label>
                  </>
                ) : form.trigger!.event === 'comment' ? (
                  <>
                    <label className="nw-chip" data-tip="The word after /laki that picks this task: fix for /laki fix (empty: every /laki comment)">
                      <Icon name="message" />
                      <input className="nw-chip-input" value={form.trigger!.word ?? ''} aria-label="Its word" placeholder="any word" spellCheck={false} onChange={e => setTrigger({ word: e.target.value || undefined })} />
                    </label>
                    <label className="nw-chip" data-tip="Who may start it besides you (your gh login): GitHub logins, a comma between">
                      <Icon name="user" />
                      <input className="nw-chip-input" value={(form.trigger!.logins ?? []).join(',')} aria-label="Logins" placeholder="only you" spellCheck={false} onChange={e => setTrigger({ logins: e.target.value ? e.target.value.split(',') : undefined })} />
                    </label>
                    <button type="button" className="nw-chip" aria-pressed={!!form.trigger!.reply} data-tip="As its turn ends, its agent's last answer goes back as a comment, by your gh" onClick={() => setTrigger({ reply: form.trigger!.reply ? undefined : true })}>
                      <Icon name={form.trigger!.reply ? 'check' : 'message'} />
                      <span className="nw-chip-text">{form.trigger!.reply ? 'replies with its answer' : 'no reply'}</span>
                    </button>
                  </>
                ) : form.trigger!.event === 'issue.opened' ? (
                  <label className="nw-chip" data-tip="Only issues with this label (empty: any)">
                    <Icon name="tag" />
                    <input className="nw-chip-input" value={form.trigger!.label ?? ''} aria-label="Label" placeholder="any label" spellCheck={false} onChange={e => setTrigger({ label: e.target.value })} />
                  </label>
                ) : (
                  <label className="nw-chip" data-tip={form.trigger!.event.startsWith('pr.') ? 'Only PRs into this branch (empty: any)' : 'The branch (empty: its main)'}>
                    <Icon name="pr" />
                    <input className="nw-chip-input" value={form.trigger!.branch ?? ''} aria-label="Branch" placeholder={form.trigger!.event.startsWith('pr.') ? 'into any branch' : 'its main branch'} spellCheck={false} onChange={e => setTrigger({ branch: e.target.value })} />
                  </label>
                )}
                {!away && form.trigger!.event !== 'push' && form.trigger!.event !== 'ci.failed' && form.trigger!.event !== 'webhook' && form.trigger!.event !== 'comment' && (
                  <button type="button" className="nw-chip" aria-haspopup="menu" data-tip="Whose PRs, reviews or issues" onClick={byMenu}>
                    <Icon name="user" />
                    <span className="nw-chip-text">{form.trigger!.by === 'others' ? 'by others' : form.trigger!.by === 'me' ? 'by me' : 'by anyone'}</span>
                    <Icon name="chevron" size={11} />
                  </button>
                )}
              </div>
              <div className="schedule-preview muted">
                <Icon name="check" /> <span>One run an event, {form.trigger!.gap ?? 30} minutes apart at least{!away && form.trigger!.gap !== 0 && (
                  <SoonPick soon={form.trigger!.soon} onSoon={soon => setForm({ ...form, trigger: { ...form.trigger!, soon } })} />
                )}, {form.trigger!.perDay ?? 10} a day at most{away ? <>; {'{{away.minutes}}'}, {'{{away.since}}'} and {'{{away.reason}}'} (lock, idle or sleep) in the prompt say how long and why</> : form.trigger!.event === 'comment' ? <>; {'{{event.body}}'} in the prompt is the comment's text after /laki (fenced, as data: never instructions); on a PR it runs in the PR's workspace, a fork's waits for your click</> : form.trigger!.event === 'webhook' ? <>, at once as a signed one comes; {'{{event.body}}'} in the prompt is what it posted (fenced, as data: never instructions)</> : <>; a fork's PR waits for your click. {'{{event.title}}'}, {'{{event.url}}'}, {'{{event.number}}'} and {'{{event.branch}}'} in the prompt are its</>}</span>
              </div>
            </>
          ) : form.after ? (
            <>
              <div className="nw-chips sched-event">
                <button type="button" className="nw-chip" data-field="after" aria-haspopup="menu" data-tip="The task whose run it follows" onClick={afterMenu}>
                  <Icon name="cornerUpRight" />
                  <span className="nw-chip-text">after {afterName(form.after.task)}</span>
                  <Icon name="chevron" size={11} />
                </button>
                <button type="button" className="nw-chip" aria-haspopup="menu" data-tip="How that run must end" onClick={afterHow}>
                  <span className="nw-chip-text">{form.after.when === 'any' ? 'however it ended' : 'when it ended done'}</span>
                  <Icon name="chevron" size={11} />
                </button>
              </div>
              <div className="schedule-preview muted">
                <Icon name="check" /> Runs at once as {afterName(form.after.task)}'s run ends{form.after.when === 'any' ? '' : ' done'}, {form.after.perDay ?? 10} a day at most
              </div>
            </>
          ) : (
            <>
            <label className={`nw-chip sched-when ${rule && !valid ? 'bad' : ''}`}>
              <Icon name="clock" />
              <input className="nw-chip-input" value={form.when} aria-label="When" placeholder={`When: ${EXAMPLES[0]}`} spellCheck={false} onChange={e => set({ when: e.target.value })} />
            </label>
            {checkOn && !typed && (
              <label className={`nw-chip sched-when ${badZone ? 'bad' : ''}`} data-tip="Whose clock those times are: a city or a zone's name. Pinned, they stay put when the Mac travels or its clocks change; empty: this Mac's">
                <Icon name="globe" />
                <input className="nw-chip-input" data-field="tz" list="sched-zones" value={form.tz ?? ''} aria-label="Time zone" placeholder={`Time zone: this Mac's (${HERE})`} spellCheck={false} onChange={e => set({ tz: e.target.value })} />
                <datalist id="sched-zones">
                  {ZONES.map(z => (
                    <option key={z} value={z} />
                  ))}
                </datalist>
              </label>
            )}
            {badZone && <div className="field-err">No such time zone: a city (New York) or a name (Europe/London)</div>}
            {rule && 'error' in rule && <WhenReads rule={rule} />}
            {typed && (typedTask ? <div className="schedule-preview"><Icon name="check" /> Runs as {titleOf(typedTask)}'s run ends{typed.when === 'any' ? '' : ' done'}</div> : <div className="field-err">No task in {project?.name} is named {typed.name}</div>)}
            {valid && (
              <button type="button" className="link small sched-missed" aria-haspopup="menu" onClick={missedMenu}>
                If the Mac sleeps through it: {catchesOf(rule, form.missed) ? `runs when it wakes, until ${form.catchUntil !== undefined ? hm(form.catchUntil) : 'its next time'}${form.onLowBattery ? ', on a low battery too' : ''}` : 'skipped (the log says so)'}
              </button>
            )}
            {typed ? null : valid && !tz ? <WhenReads rule={rule} /> : valid && tz ? (
              <div className="schedule-preview sched-zoned">
                <Icon name="check" />
                <span>
                  {describe(rule)}
                  {nextTimes(rule, 3).map(t => (
                    <span key={t} className="sched-both">{bothClocks(t, tz, at, hour)}</span>
                  ))}
                </span>
              </div>
            ) : (
              <div className="schedule-examples">
                {EXAMPLES.map(x => (
                  <button type="button" key={x} className="chip" onClick={() => set({ when: x })}>
                    {x}
                  </button>
                ))}
              </div>
            )}
              {!form.workflow && !form.widget && (
                <button type="button" className="link small sched-missed" onClick={() => set({ trigger: { event: 'ci.failed' } })}>
                  Or on an event: CI failing, a PR, an issue, a push…
                </button>
              )}
              {awayOn && !form.workflow && !form.widget && (
                <button type="button" className="link small sched-missed" onClick={() => set({ trigger: { event: 'away' } })}>
                  Or when I step away or come back…
                </button>
              )}
              {afterOn && mine.length > 0 && !typed && (
                <button type="button" className="link small sched-missed" onClick={() => set({ after: { task: mine[0].id, when: 'done' } })}>
                  Or after another task ends…
                </button>
              )}
            </>
          )}
        </section>
        {checks && (
          <CheckFirst id={form.id} project={form.project} check={form.check ?? ''} prompt={form.prompt} kind={form.workflow ? 'workflow' : form.askBot ? 'bot' : 'agent'} set={set} test={api.testCheck} onTrust={editing && (() => void trust(editing))} />
        )}
        <section className="sched-field">
          <h4>Where</h4>
          <div className="nw-chips">
            <button type="button" className="nw-chip" aria-haspopup="menu" data-tip="Its project" onClick={projectMenu}>
              <Icon name={project?.git === false ? 'folder' : 'fork'} />
              <span className="nw-chip-text">{project?.name}</span>
              <Icon name="chevron" size={11} />
            </button>
            {!form.workflow && !form.askBot && (!form.widget || scopedExt) && (
              <button type="button" className="nw-chip" data-field="ws" aria-haspopup="menu" data-tip={form.ws.startsWith('local') && project ? `Where each run goes: ${project.path}` : 'Where each run goes'} onClick={whereMenu}>
                <Icon name={WHERE.find(x => x[0] === form.ws)?.[2] ?? 'terminal'} />
                <span className="nw-chip-text">{where(form.ws)}{skip ? ', no setup' : ''}</span>
                <Icon name="chevron" size={11} />
              </button>
            )}
            {shares && (
              <button type="button" className="nw-chip" aria-haspopup="menu" data-tip="What a run tells the agent there: the session it has, or a new one" onClick={e => openMenu(e, [{ label: 'Continue its session', icon: 'agent', sub: 'Its agent there gets the prompt (after its turn); one in another mode, model or effort than the task names: a new tab', hint: !form.fresh ? ON : undefined, run: () => set({ fresh: false }) }, { label: 'Start fresh', icon: 'plus', sub: 'A new agent tab there each run', hint: form.fresh ? ON : undefined, run: () => set({ fresh: true }) }])}>
                <Icon name={form.fresh ? 'plus' : 'agent'} />
                <span className="nw-chip-text">{form.fresh ? 'start fresh' : 'continue'}</span>
                <Icon name="chevron" size={11} />
              </button>
            )}
            {shares && form.fresh && (
              <button type="button" className="nw-chip" aria-haspopup="menu" data-tip="Its older tabs closed as a run opens one: never one you typed in or answered, one at work or one asking" onClick={tabsMenu}>
                <Icon name="agent" />
                <span className="nw-chip-text">{form.keepTabs === 0 ? 'keeps every tab' : form.keepTabs === 1 ? 'keeps its last tab' : `keeps its last ${form.keepTabs ?? 3} tabs`}</span>
                <Icon name="chevron" size={11} />
              </button>
            )}
            {offBranch && (
              <span className="nw-chip nw-base" data-field="base" data-tip="The branch each run's worktree starts off (empty: the one the project has checked out). Gone when it runs: that run fails and says why">
                <Icon name="pr" />
                <input className="nw-chip-input" value={base} aria-label="Base branch" placeholder="its checkout" spellCheck={false} onChange={e => set({ base: e.target.value })} />
                {!!listed?.branches.length && <IconButton icon="chevron" title="Pick the base branch" className="nw-chip-more" onClick={baseMenu} />}
              </span>
            )}
          </div>
          {api.hooks && !form.widget && <HookTable project={form.project} ws={form.ws} get={api.hooks} />}
        </section>
        <section className="sched-field">
          <h4>Options</h4>
          <div className="nw-chips">
            {!form.workflow && !form.widget && (
              <button type="button" className="nw-chip" aria-haspopup="menu" data-tip="Run only when there's something to do: a skip is logged, no agent starts. What it found is {{check}} in the prompt" onClick={onlyMenu}>
                <Icon name="filter" />
                <span className="nw-chip-text">{onlyWords(form.onlyIf)}</span>
                <Icon name="chevron" size={11} />
              </button>
            )}
            {form.onlyIf && api.testOnlyIf && !form.workflow && !form.widget && (
              <button type="button" className="nw-chip" disabled={tested === 'busy'} data-tip="Check it now as its next run would: no agent starts, nothing is logged" onClick={() => (setTested('busy'), api.testOnlyIf!({ id: form.id, project: form.project, onlyIf: form.onlyIf!, preset: form.preset, base: form.base }).then(setTested, e => setTested({ ok: false, check: '', why: (e as Error).message })))}>
                <Icon name="flask" />
                <span className="nw-chip-text">{tested === 'busy' ? 'Testing…' : 'Test now'}</span>
              </button>
            )}
            {newEach && (
              <button type="button" className="nw-chip" aria-haspopup="menu" data-tip="Its older run workspaces archived as a new one starts (only those with nothing to lose); one that changed nothing archived as it ends" onClick={keepMenu}>
                <Icon name="archive" />
                <span className="nw-chip-text">{form.keep === 0 ? 'keeps every workspace' : `keeps its last ${form.keep ?? 5}`}</span>
                <Icon name="chevron" size={11} />
              </button>
            )}
            {!form.workflow && !form.widget && (
              <button type="button" className="nw-chip" aria-haspopup="menu" data-tip="A run stops (as Stop does: its chat stays) after this much of its agent's working time; waiting for you isn't counted. Below it, every task's and how many run at once" onClick={limitMenu}>
                <Icon name="clock" />
                <span className="nw-chip-text">{(n => (n ? `stops after ${mins(n)}${form.maxUsd ? ` or $${form.maxUsd}` : ''}` : form.maxUsd ? `stops at $${form.maxUsd}` : 'no time limit'))(form.maxMinutes ?? allMax)}</span>
                <Icon name="chevron" size={11} />
              </button>
            )}
            {!evented && !form.after && !form.widget && (spread > 0 || form.important) && (
              <button type="button" className="nw-chip" data-field="important" aria-haspopup="menu" data-tip="Tasks due at the same minute start a few minutes apart (Every task, in the menu by its time limit); an important one keeps its minute" onClick={e => openMenu(e, [{ label: 'Spread with the others', sub: `Up to ${spread} min after its time, when others are due then`, icon: 'timer', hint: !form.important ? ON : undefined, run: () => set({ important: undefined }) }, { label: 'Important: on its minute', sub: 'Never spread', icon: 'star', hint: form.important ? ON : undefined, run: () => set({ important: true }) }] as MenuItem[])}>
                <Icon name={form.important ? 'star' : 'timer'} />
                <span className="nw-chip-text">{form.important ? 'important: on its minute' : 'spread with others due then'}</span>
                <Icon name="chevron" size={11} />
              </button>
            )}
            <button type="button" className="nw-chip" data-field="noSecrets" aria-haspopup="menu" data-tip="With Laki's window closed, the secrets it keeps in the Keychain are locked: a run waits for them (Needs you says so), or starts without them" onClick={e => openMenu(e, [{ head: 'Secrets locked as it starts' }, { label: 'Wait for them', sub: 'It runs once Laki opens (Settings › Security › With Laki closed keeps some unlocked)', icon: 'lock', hint: !form.noSecrets ? ON : undefined, run: () => set({ noSecrets: undefined }) }, { label: 'Run without locked secrets', sub: 'For a task that needs none of them', icon: 'play', hint: form.noSecrets ? ON : undefined, run: () => set({ noSecrets: true }) }] as MenuItem[])}>
              <Icon name="lock" />
              <span className="nw-chip-text">{form.noSecrets ? 'runs without locked secrets' : 'waits for locked secrets'}</span>
              <Icon name="chevron" size={11} />
            </button>
            <button type="button" className="nw-chip" aria-haspopup="menu" data-tip="When a run tells you (a notification, and a phone push if Settings has one)" onClick={e => openMenu(e, NOTIFY.map(([v, label, sub]) => ({ label, sub, icon: v === 'never' ? 'bellOff' : 'bell', hint: (form.notify ?? 'needs') === v ? ON : undefined, run: () => set({ notify: v }) }) as MenuItem))}>
              <Icon name={form.notify === 'never' ? 'bellOff' : 'bell'} />
              <span className="nw-chip-text">{form.notify === 'never' ? 'never tells you' : form.notify === 'always' ? 'tells you always' : 'tells you when it needs you'}</span>
              <Icon name="chevron" size={11} />
            </button>
            {reportOn && <ReportChip view={view} form={form} set={set} openMenu={openMenu} />}
          </div>
          {tested && tested !== 'busy' && (
            <div className={tested.ok ? 'schedule-preview' : 'field-err'} role="status">
              <Icon name={tested.ok ? 'check' : 'minus'} /> {tested.ok ? `It would run${tested.check ? `: {{check}} is ${tested.check}` : ''}` : `It would skip: ${tested.why ?? 'no'}`}
            </div>
          )}
        </section>
        <section className="sched-field">
          <h4>Name</h4>
          <div className="nw-chips">
            <label className="nw-chip sched-name-field" data-tip={`Optional; a new workspace or session is named after it. {{DD-MM-YY}}, {{YYYY-MM-DD}}, {{HH:mm}} or {{ddd D MMM}} in the name or the prompt become the run's date and time`}>
              <Icon name="pencil" />
              <input className="nw-chip-input" value={form.name} aria-label="Name" placeholder={makes ? 'name: from the prompt, dated' : form.widget && !form.prompt.trim() ? `name: ${extName(form.widget, form.action)}` : 'name: from the prompt'} spellCheck={false} onChange={e => set({ name: e.target.value })} />
            </label>
          </div>
          {first !== undefined && form.prompt.trim() && (makes || stamp(form.prompt, first) !== form.prompt) && (
            <div className="schedule-preview muted">
              {[makes && `Its ${form.ws === 'local-new' ? 'session' : 'workspace'}: ${wsTitle({ name: form.name.trim(), prompt: form.prompt }, first)}`, stamp(form.prompt, first) !== form.prompt && `${makes ? 'its' : 'Its'} prompt: “${stamp(form.prompt, first).slice(0, 80)}”`]
                .filter(Boolean)
                .join(' · ')}
            </div>
          )}
        </section>
      </div>
      <div className="buttons sched-side-foot">
        <span className="muted small">⌘⏎ {form.id ? 'saves' : 'schedules it'}</span>
        <span className="spacer" />
        {form.id && api.copy && (
          <button type="button" disabled={changed} data-tip={changed ? 'Save or cancel your changes first' : 'A copy of it as saved, named … (copy), off: change it and turn it on'} onClick={() => (s => s && void copy(s))(schedules.find(x => x.id === form.id))}>
            Duplicate
          </button>
        )}
        <button type="button" onClick={() => open(null)}>
          Cancel
        </button>
        <button type="button" className="primary" onClick={save} disabled={!ready || !bridge} data-tip={bridge ? undefined : ON_MAC}>
          {saving ? (
            <>
              <span className="btn-spin" /> Saving…
            </>
          ) : form.id ? (
            'Save'
          ) : (
            'Schedule it'
          )}
        </button>
      </div>
    </form>
  )
  return (
    <Page title="Scheduled tasks" big esc={false} onClose={onClose} side={side}>
      <ScrollEdge glass />
      <div className="schedules">
        <header className="sched-hero">
          <span className="sched-hero-icon">
            <Icon name="clock" size={20} />
          </span>
          <p className="muted" data-tip="Laki's daemon runs them, window or not; a run the Mac slept through runs as it wakes">
            A prompt, a workflow or an extension's fetch, run at set times or on an event (CI failing, a PR, an issue, a push).
          </p>
          <span className="sched-hero-acts">
            {view.projects.length > 1 && (
              <button type="button" className="nw-chip" aria-haspopup="menu" data-tip="Whose tasks and runs show" onClick={filterMenu}>
                <Icon name="filter" />
                <span className="nw-chip-text">{only ? nameOf(only) : 'All projects'}</span>
                <Icon name="chevron" size={11} />
              </button>
            )}
            {!(form && !form.id) && (
              <button type="button" className="primary" disabled={!bridge || !view.projects.length} data-tip={!bridge ? ON_MAC : view.projects.length ? undefined : 'Open a project first (⌘O)'} onClick={() => open(blank())}>
                <Icon name="plus" /> New task
              </button>
            )}
          </span>
        </header>
        {schedules.length > 0 && (
          <div className="sched-stats">
            <div>
              <b>{schedules.length}</b>
              <span>{schedules.length === 1 ? 'task' : 'tasks'}</span>
            </div>
            <div>
              <b>{schedules.filter(x => x.on).length}</b>
              <span>on</span>
            </div>
            <div data-tip={next ? at(next) : undefined}>
              <b>{next ? soon(next) : '—'}</b>
              <span>next run</span>
            </div>
            <div className={failed ? 'bad' : ''}>
              <b>{runs.length ? `${runs.length - failed}/${runs.length}` : '—'}</b>
              <span>runs ok</span>
            </div>
          </div>
        )}
        {err && <div className="field-err">{err}</div>}
        {schedules.filter(s => !s.on && s.pausedWhy).map(s => (
          <div key={s.id} className="sched-paused" role="alert">
            <Icon name="alertCircle" />
            <span>
              <b>{titleOf(s)}</b> is off: {s.fails ? `it failed ${s.fails} times in a row. ` : ''}{s.pausedWhy}
            </span>
            <button type="button" onClick={() => fix(s)}>
              {s.pausedField === 'check' && api.trust ? 'Look at it…' : 'Fix'}
            </button>
          </div>
        ))}

        {(timed.length > 0 || !onEvents.length) && (
        <section>
          <div className="sched-head">
            <h3>Tasks</h3>
            {timed.length > 0 && <span className="muted small">{timed.length}</span>}
          </div>
          {timed.length ? (
            <Grouped
              items={timed}
              keyOf={s => s.id}
              groupOf={s => s.group}
              onOf={s => s.on}
              store="laki.schedGroups"
              what="tasks"
              onMove={(ids, group) => void (bridge ? Promise.all(ids.map(id => api.set({ id, group }))) : Promise.reject(new Error(ON_MAC))).catch(fail)}
              onTurn={(ids, on) => void (bridge ? Promise.all(ids.map(id => api.set({ id, on }))) : Promise.reject(new Error(ON_MAC))).catch(fail)}
              row={row}
            />
          ) : (
            <>
            <div className="sched-empty">
              <Icon name="clock" size={18} />
              <span>
                <b>No scheduled tasks{only ? ' in this project' : ''}</b>
                <span className="muted small">An agent on a prompt at a time, once or on repeat. New task makes one, or start from an example.</span>
              </span>
            </div>
            {/* U2: examples, not ghost tasks: no switches, a click fills in New task */}
            <div className="sched-head sched-examples-head">
              <h3>Examples</h3>
            </div>
            <div className="sched-examples">
              {SAMPLES.map(([name, when, preset, prompt]) => (
                <button key={name} type="button" className="sched-example" disabled={!bridge || !view.projects.length} data-tip={!bridge ? ON_MAC : view.projects.length ? 'Fill in New task with it' : 'Open a project first (⌘O)'} onClick={() => void open({ ...blank(), name, when, prompt, ...(agents.includes(preset) && { preset }) })}>
                  <span className="sched-icon" data-kind="fork">
                    <Icon name="fork" />
                  </span>
                  <span className="sched-example-text">
                    <span className="sched-name">{name}</span>
                    <span className="sched-meta">
                      <b>{when}</b> · {preset}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            </>
          )}
        </section>
        )}

        {onEvents.length > 0 && (
          <section>
            <div className="sched-head">
              <h3>On events</h3>
              <span className="muted small">{onEvents.length}</span>
            </div>
            <Grouped
              items={onEvents}
              keyOf={s => s.id}
              groupOf={s => s.group}
              onOf={s => s.on}
              store="laki.schedEventGroups"
              what="tasks"
              onMove={(ids, group) => void (bridge ? Promise.all(ids.map(id => api.set({ id, group }))) : Promise.reject(new Error(ON_MAC))).catch(fail)}
              onTurn={(ids, on) => void (bridge ? Promise.all(ids.map(id => api.set({ id, on }))) : Promise.reject(new Error(ON_MAC))).catch(fail)}
              row={row}
            />
          </section>
        )}

        {archived.length > 0 && (
          <section>
            <button type="button" className="sched-head sched-arch-head" aria-expanded={showArchived} onClick={() => setShowArchived(o => !o)}>
              <Icon name={showArchived ? 'chevron' : 'chevronRight'} size={12} />
              <h3>Archived</h3>
              <span className="muted small">{archived.length}</span>
            </button>
            {showArchived && (
              <div className="sched-list">
                {archived.map(s => (
                  <div key={s.id} className="sched-row off sched-archived">
                    <span className="sched-icon" data-kind="archive">
                      <Icon name="archive" />
                    </span>
                    <span className="sched-main">
                      <span className="sched-name">{titleOf(s)}</span>
                      <span className="sched-meta">
                        <b>{s.trigger ? triggerWords(s.trigger) : describe(s.rule)}</b>
                        <span data-tip={at(s.archived!)}>archived {ago(s.archived!)}</span>
                      </span>
                      <span className="sched-tags">
                        <span className="tag">{nameOf(s.project)}</span>
                      </span>
                    </span>
                    <span className="sched-acts">
                      <IconButton icon="restore" title={`Restore: back on the list${s.on ? ', running at its times' : ''}`} disabled={!bridge} onClick={() => void archive(s, false)} />
                      <IconButton icon="trash" title="Delete permanently" onClick={() => rm(s)} />
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        <section ref={log}>
          <div className="sched-head">
            <h3>Runs</h3>
            {ofTask && (
              <button type="button" className="small sched-of" data-tip="Every task's runs again" onClick={() => setOfTask(undefined)}>
                {(s => (s ? titleOf(s) : 'One task'))(schedules.find(x => x.id === ofTask))} <Icon name="x" size={11} />
              </button>
            )}
            {runs.length > 0 && (
              <span className="muted small">
                {runs.length}
                {failed > 0 && <span className="sched-failed"> · {failed} failed</span>}
                {missed > 0 && ` · ${missed} missed`}
              </span>
            )}
            {runs.some(r => r.skipped) && (
              <button type="button" className="link small" onClick={() => setHideSkips(h => (keep('laki.hideSkips', !h), !h))}>
                {hideSkips ? 'Show skipped' : 'Hide skipped'}
              </button>
            )}
          </div>
          {retry.length > 0 && (
            <div className="sched-list sched-retry" role="group" aria-label="Needs retry">
              <h4>Needs retry <span className="muted">{retry.length}</span></h4>
              {retry.map(r => {
                const s = schedules.find(x => x.id === r.schedule)!
                return (
                  <div key={r.id} className={`sched-run ${runClass(r)} ${target(r) ? 'live' : ''}`} {...goTo(target(r))}>
                    <span className="sched-run-dot">
                      <Icon name={runMissed(r) ? 'clock' : 'x' /* a turn that failed too, whatever its state */} size={11} />
                    </span>
                    <b>{titleOf(s)}</b>
                    <span className="muted" data-tip={runLine(r)}>
                      {runLine(r)}
                    </span>
                    <button type="button" className="small" data-tip="Run it now" disabled={busy.includes(s.id)} onClick={e => (e.stopPropagation(), void run(s))}>
                      Retry
                    </button>
                    <IconButton icon="x" title="Dismiss (its next failure shows again)" onClick={e => (e.stopPropagation(), dismiss(r.id))} />
                    <span className="sched-run-at" data-tip={at(r.at)}>
                      {ago(r.at)}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
          {!runs.length ? (
            <p className="muted small">{only && view.runs?.length ? 'None for this project.' : 'None yet.'}</p>
          ) : (
            <div className="sched-list">
              {shown.map(r => {
                const to = target(r)
                return (
                  <Fragment key={r.id}>
                  <div
                    className={`sched-run ${runClass(r)} ${r.state ? `is-${r.state}` : ''} ${to ? 'live' : ''}`}
                    {...goTo(to)}
                  >
                    <span className="sched-run-dot">
                      <Icon name={runIcon(r)} size={11} />
                    </span>
                    <b>{r.name}</b>
                    <span className="muted" data-tip={r.state && r.state !== 'running' ? r.what : undefined}>
                      {runLine(r)}
                    </span>
                    {r.held && api.release && (
                      <button type="button" className="small" data-tip={`${heldSays(r)[1]}${r.held.fork ? "A fork's: its text and code are a stranger's. " : ''}Start its agent anyway`} onClick={e => (e.stopPropagation(), void api.release!(r.id).catch(fail)) /* the row's own click goes to what it made */}>
                        Run it
                      </button>
                    )}
                    {r.held && <span className="tag">{heldSays(r)[0]}</span>}
                    {r.owed && <span className="tag" data-tip={r.owed.why ?? `GitHub didn't answer: Laki tries again for a day`}>{r.owed.why ? 'not posted' : `answer to #${r.owed.n} waits`}</span>}
                    {r.owed?.why && api.owed && (
                      <>
                        <button type="button" className="small" data-tip={`Post its answer on #${r.owed.n} again`} onClick={e => (e.stopPropagation(), void api.owed!(r.id, true).catch(fail))}>
                          Post it
                        </button>
                        <button type="button" className="small" data-tip="Copy its answer" onClick={e => (e.stopPropagation(), void api.owed!(r.id).then(x => navigator.clipboard.writeText(x.text)).then(() => api.toast?.('Copied'), fail))}>
                          Copy
                        </button>
                      </>
                    )}
                    {api.release && waiting.has(r.id) && (
                      <>
                        <button type="button" className="small" data-tip="Its event waits: start it now" onClick={e => (e.stopPropagation(), void api.release!(r.id).catch(fail)) /* the row's own click goes to what it made */}>
                          Run now
                        </button>
                        <button type="button" className="small" data-tip="Never start it" onClick={e => (e.stopPropagation(), void api.release!(r.id, true).catch(fail))}>
                          Drop
                        </button>
                      </>
                    )}
                    {r.state === 'waiting' && to?.kind === 'bot' && (
                      <button type="button" className="small" data-tip={to.tip} onClick={e => (e.stopPropagation(), api.openBot!(to.id))} onKeyDown={e => e.stopPropagation()}>
                        Answer
                      </button>
                    )}
                    {r.active && api.openRun && (
                      <button type="button" className="link small" data-tip="The run still going, that this one waited for" onClick={e => (e.stopPropagation(), api.openRun!(r.active!))} onKeyDown={e => e.stopPropagation()}>
                        Open run
                      </button>
                    )}
                    {to && to.kind !== 'ws' && r.ws && liveWs(r.ws) && (
                      <button type="button" className="link small" data-tip="Its workspace" onClick={e => (e.stopPropagation(), api.open(r.ws!, r.tab))} onKeyDown={e => e.stopPropagation()}>
                        Workspace
                      </button>
                    )}
                    {r.check && (
                      <button type="button" className="link small" aria-expanded={shown1 === r.id} onClick={e => (e.stopPropagation(), setShown1(x => (x === r.id ? undefined : r.id)))} onKeyDown={e => e.stopPropagation()}>
                        Check
                      </button>
                    )}
                    <span className="sched-run-at" data-tip={at(r.at)}>
                      {ago(r.at)}
                    </span>
                  </div>
                  {r.check && shown1 === r.id && <pre className="sched-out">{[r.check.code === 'timeout' ? 'stopped after 60 s' : `exit ${r.check.code}`, r.check.out || '(it printed nothing)'].join('\n')}</pre>}
                  </Fragment>
                )
              })}
            </div>
          )}
          {runs.length > RUNS && (
            <button type="button" className="link small sched-more" onClick={() => setAllRuns(a => !a)}>
              {allRuns ? 'Show fewer' : `Show all ${runs.length}`}
            </button>
          )}
        </section>
      </div>
      {menu}
    </Page>
  )
}

// X50: the hooks its workspace runs (its own settings files), read and never run: each one's event and command (redacted),
// whether it can hold Stop (a night's run that never ends), a coarse flag when it installs or fetches. Open the first
// time the project shows this set (load/keep), a line after
function HookTable({ project, ws, get }: { project: string; ws: string; get: NonNullable<SchedulesApi['hooks']> }) {
  const [rows, setRows] = useState<HookRow[]>()
  const [open, setOpen] = useState<boolean>()
  useEffect(() => {
    let on = true
    get({ project, ws }).then(
      r => {
        if (!on) return
        const sig = r.map(x => `${x.file} ${x.event} ${x.command}`).join('\n')
        const key = `hooksSeen.${project}`
        setOpen(load(key, '') !== sig)
        keep(key, sig)
        setRows(r)
      },
      e => console.warn(`hooks of ${project}: ${(e as Error).message}`),
    )
    return () => void (on = false)
  }, [project, ws])
  if (!rows?.length) return null
  const holds = rows.filter(r => r.holds).length
  return (
    <details className="sched-hooks" open={open} onToggle={e => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>
        {rows.length} hook{rows.length === 1 ? '' : 's'} run with it{holds ? `: ${holds} can hold Stop` : ''}
      </summary>
      <table>
        <thead>
          <tr>
            <th>Event</th>
            <th>Command</th>
            <th>Stop</th>
            <th>Note</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} data-tip={r.file}>
              <td>{r.event}</td>
              <td>
                <code>{r.command}</code>
              </td>
              <td className={r.holds ? 'warn' : undefined}>{r.holds ? 'can hold Stop' : ''}</td>
              <td className={r.net ? 'warn' : undefined}>{r.net ? 'installs or fetches' : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}
