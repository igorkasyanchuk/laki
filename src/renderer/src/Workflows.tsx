// Workflows (off only by Settings › General › Pages; the rail's Workflows, ⌘K): an index like Scheduled tasks (the workflows,
// yours and each project's, and their runs), then one workflow or one run on a page of its own, breadcrumbs back. A
// workflow opens on a canvas (blocks dragged where they go, exits as arrows) with an inspector for the picked block, or
// as its Markdown file; both edit the same text (shared/workflow.ts parse/toFile). A run opens on the same canvas, lit
// where it is and where it went, with what it asks you, its decisions, its variables, and its whole log. Esc doesn't
// close the page: it stays open while runs go. The engine is the daemon's (daemon/workflow.ts). Loaded as the page
// opens (App's lazy import).
import type { Call } from '../../shared/api'
import { nudge } from './arrange'
import { listMatch, stepIn } from './listFilter'
import { undoBack, undoNew, undoPush, undoRedo } from './undoStack'
import { type ChangeEvent, Fragment, type PointerEvent as PE, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { mergeActions, type Preset, type Project, type RunAction, type WorkspaceView } from '../../shared/types'
import { ago } from '../../shared/widget'
import { schemaFields } from '../../shared/jsonSchema'
import { Grouped } from './Schedules'
import { bothClocks } from '../../shared/when'
import { queueOrder, barsOf, EACH_MAX, ACTIONS, leftWords, TURNS, budgetOf, budgetText, type Budget, dollars, minutes, bypassIn, permOf, permWords, routesOf, workflowAsk, BAD_EXITS, BLOCK_NAMES, DECIDE_MODELS, blockName, branchLabel, type Block, type BlockKind, check, type Calls, hints, EXITS, exitsOf, FLOW_ENDED, type FlowRun, type FlowView, flowView, MAX_BLOCKS, optioned, parse, runOf, SESSIONS, toFile, WAITS, WHERES, OUT_NAME, OUT_TAKEN, RUNS_AT_ONCE, type Shown, type Workflow, type WorkflowItem, type WorkflowSource, trustLines, trustSays, type TrustLine, pauseText, type WorkHours, type PortableInput } from '../../shared/workflow'
import { FLOW_WHY } from '../../shared/island'
import { budgetFix, callSteps, type CallStep, simTrace, stepsIn } from '../../shared/workflow'
import { CallSteps } from './WorkflowsCall'
import type { Past } from '../../shared/workflow'
import { tabAgent } from '../../shared/install'
import { bridge, pageNow } from './api'
import { highlightWorkflow } from './highlight'
import { Markdown } from './MarkdownView'
import { ShownDialog } from './Shown'
import { Modal } from './panels'
import { type At, atOf, editBlock, navOf, type Sel } from './wfNav'
export type { Sel } from './wfNav'
import { DiffRows, lineClass } from './Diff'
import { keyTip, Ghosts, ask, choose, Icon, IconButton, keep, load, type MenuItem, Page, Switch, useMenu, ScrollEdge } from './ui'
import './stats.css'
import './workflows.css'
import './pagetitle.css'
import { hc, dayClock, clock, said } from './text'
import { haptic } from './haptic'
import { drafts, Restored } from './flowDrafts'
import { Inspector, shows, VarList, VarsBody } from './WorkflowsInspector'

export type WorkflowsApi = {
  call: Call
  openWs: (id: string) => void
  openTab?: (ws: string, tab: string) => void // a block's session, in its workspace
  toast: (text: string, undo?: () => void) => void // undo: its Undo button
  phoneVia?: string[] // M23: where a notify's phone: yes goes (Phone pushes, Telegram, Slack): none set up, none
  settings?: (section: string) => void // Settings at that section
  ai?: (ask?: string) => void // the floating Laki AI chat over the page; with an ask, that sent to it
  globals?: Record<string, string> // Settings' flowVars: {{vars.NAME}} in every workflow
  setGlobals?: (v: Record<string, string>) => Promise<unknown>
  workHours?: WorkHours // W9: Settings' workHours (unset: WORK_HOURS), a wait block's hours
  setWorkHours?: (w: WorkHours) => Promise<unknown>
}
export type FlowStartAt = Sel & { ws?: string; at?: number } // the page opened on a workflow's Run sheet, in that workspace; at: when it was asked (once)
// the Run sheets already shown, by their ask's time: Back or Forward to that place shows the page, not the sheet again
const startsShown = new Set<number>()
const WHERE_TAGS: Record<string, string> = { worktree: 'worktree', main: 'project folder', here: 'a workspace you pick' }
export type Ext = { id: string; name: string; on: boolean; every?: number } // what an extension block can fetch
type RunTab = { id: string; workspace?: string; kind?: string; preset?: string; profile?: string; perm?: string; mode?: string; name?: string; status?: string } // Run's Agent tab picks among them
export const W = 180
const H = 58
const RUNS_SHOWN = 12
export const KIND_COLOR: Record<BlockKind, string> = { start: 'teal', agent: 'purple', llm: 'red', bot: 'pink', decide: 'yellow', popup: 'teal', webhook: 'brown', run: 'blue', choice: 'yellow', case: 'yellow', ask: 'orange', action: 'green', wait: 'pink', save: 'lime', extension: 'teal', parallel: 'blue', each: 'blue', call: 'teal', end: 'gray' }
const STATUS_WORDS: Record<string, string> = { queued: 'queued', running: 'running', waiting: 'asks you', paused: 'paused', done: 'done', stopped: 'stopped', failed: 'failed' }
const statusWords = (r: { status: string; hold?: number; wait?: FlowRun['wait'] }) => (r.hold ? 'pausing' : r.wait?.kind === 'timer' && r.status === 'waiting' ? `waiting until ${untilWords(r.wait.until, r.wait.tz)}` : r.wait?.kind === 'slot' ? 'waiting for a slot' : STATUS_WORDS[r.status]) // Pause after this block, asked: its block finishing
// W9: a wait block's end, short: Thu 18:00 (today's: 18:00); W17: by its zone's clock and this one's when they differ
const untilWords = (t: number, tz?: string) => (both => (both !== dayClock(t) ? both : new Date(t).toDateString() === new Date().toDateString() ? clock(t) : both))(bothClocks(t, tz, dayClock, t => clock(t)))
export const asksYou = (r: { status: string; wait?: FlowRun['wait'] }) => r.status === 'waiting' && r.wait?.kind !== 'timer' && r.wait?.kind !== 'slot' // a wait for a time or a slot asks nothing
const atEnd = (r: { wait?: FlowRun['wait'] }) => r.wait?.kind === 'hold' && r.wait.end !== undefined // parked before the run's end: cur is the block it finished
export const same = (a: Sel | null | undefined, w: { id: string; source: WorkflowSource; project?: string }) => !!a && a.id === w.id && a.source === w.source && (a.project ?? '') === (w.project ?? '')
export const ended = (r: { status: FlowRun['status'] }) => FLOW_ENDED.includes(r.status)
const breaks = new Map<string, string[]>() // each workflow's breakpoints (keyOf): the canvas's dots, its next Start's
export type Brk = { on: string[]; toggle: (id: string) => void } // the canvas's breakpoint dots
const keyOf = (w: { id: string; source: WorkflowSource; project?: string }) => `${w.source}/${w.project ?? ''}/${w.id}`

// the agent actions a workflow's blocks can use (Run ▾'s: Settings', and the project's or, for yours, every project's)
function agentActions(global: RunAction[] | undefined, projects: Project[], item: { source: WorkflowSource; project?: string }) {
  const own = item.source === 'project' ? projects.filter(p => p.id === item.project) : projects
  const l = own.length === 1 ? mergeActions(global, own[0].config?.actions) : [...mergeActions(global), ...own.flatMap(p => mergeActions([], p.config?.actions))]
  return l.filter((a, i) => a.target !== 'shell' && l.findIndex(b => b.target !== 'shell' && ref(b) === ref(a)) === i)
}
export const ref = (a: RunAction) => a.slug ?? a.name // what use: names (an older daemon's actions have no slug)

// nav, onNav: where it is (the index, a workflow, a run) as App's dialog has it, so Back and Forward go through them
export function WorkflowsPage({ view, projects, presets, actions, at: first, nav, onNav, api, onClose }: { view: { bots?: { name: string }[]; flows?: FlowView[]; flowFiles?: number; flowHeard?: number; workspaces: WorkspaceView[]; tabs: RunTab[]; widgets?: Ext[] }; projects: Project[]; presets: Preset[]; actions?: RunAction[]; at?: { run?: string; start?: FlowStartAt; wf?: Sel; draft?: { id: string; text: string } }; nav?: string; onNav?: (nav: string | undefined) => void; api: WorkflowsApi; onClose: () => void }) {
  const [list, setList] = useState<WorkflowItem[] | null>(null)
  // Back and Forward: each move here is a place of App's (onNav; the one it opened at is no nav), and a place travelled
  // to (nav) is shown again, also as it mounts there; drafts stay in `drafts`, so nothing typed is lost on the way
  const home = useRef(navOf(first?.run ? { kind: 'run', id: first.run } : first?.wf ? { kind: 'wf', sel: first.wf } : first?.draft ? { kind: 'draft' } : { kind: 'index' })).current // wf: a refused one's Look…
  const [at, setAt] = useState<At>(() => atOf(nav ?? home))
  const navKey = navOf(at)
  const told = useRef(nav)
  useEffect(() => {
    if ((told.current ?? home) === navKey) return
    told.current = navKey === home ? undefined : navKey
    onNav?.(told.current)
  }, [navKey])
  useEffect(() => {
    if (nav === told.current) return
    told.current = nav
    if ((nav ?? home) !== navKey) setAt(atOf(nav ?? home))
  }, [nav])
  const [starting, setStarting] = useState<WorkflowItem | null>(null)
  const [startWs, setStartWs] = useState(first?.start?.ws) // Run workflow › from a workspace's menu or ⌘K: that one, fixed
  const [simming, setSimming] = useState(false) // W7: the sheet simulates instead
  const startIn = (w: WorkflowItem | null, ws?: string, sim = false) => (setStartWs(ws), setSimming(sim), setStarting(w))
  const [allRuns, setAllRuns] = useState(false)
  const [menu, openMenu] = useMenu()
  const refresh = () => api.call<WorkflowItem[]>('flowList', {}).then(setList, () => setList([]))
  const lastEnd = Math.max(0, ...(view.flows ?? []).map(r => r.ended ?? 0))
  useEffect(() => void refresh(), [view.flowFiles, view.flowHeard, lastEnd]) // and as a file changes (Laki AI's, an agent's), an event is heard, a run ends (its stats)
  // opened to start one: its Run sheet once the list is in
  const [asked, setAsked] = useState(first?.start)
  useEffect(() => {
    if (!asked || !list) return
    setAsked(undefined)
    if (asked.at !== undefined && startsShown.has(asked.at)) return // travelled back to: the run it started, or the page, is what's there now
    if (asked.at !== undefined) startsShown.add(asked.at)
    const w = list.find(x => same(asked, x))
    if (w) w.problems.length ? setAt({ kind: 'wf', sel: w }) : startIn(w, asked.ws) // one with problems: its page says them
    else api.toast('That workflow is gone')
  }, [list])
  const [want, setWant] = useState('') // With Laki AI's
  const [making, setMaking] = useState(false) // its box, open
  const [sharing, setSharing] = useState<{ name: string; id: string; text: string; changes: string[] } | null>(null) // W10: Share…'s sheet
  const [importing, setImporting] = useState(false) // W10: Import…'s sheet
  // asked Laki AI for one: the workflows there were then; the first new one opens as it's written
  const [awaiting, setAwaiting] = useState<Set<string> | null>(null)
  useEffect(() => {
    const made = awaiting && at.kind === 'index' && list?.find(w => !awaiting.has(keyOf(w)))
    if (made) setAwaiting(null), setAt({ kind: 'wf', sel: made })
  }, [list])
  const make = () => {
    if (!want.trim() || !api.ai) return
    setAwaiting(new Set((list ?? []).map(keyOf)))
    api.ai(workflowAsk(want))
    setWant('')
    setMaking(false)
  }
  const flows = [...(view.flows ?? [])].sort((a, b) => Number(ended(a)) - Number(ended(b)) || b.started - a.started)
  const mine = list?.filter(w => w.source !== 'builtin') ?? null
  const templates = list?.filter(w => w.source === 'builtin') ?? []
  const [using, setUsing] = useState<WorkflowItem | null>(null) // a template's Use this… sheet
  const pname = (id?: string) => projects.find(p => p.id === id)?.name ?? id ?? ''
  // U73: the index's filter: a project's chip ('' all, 'yours' your own), words in a workflow's name, group, project or
  // state (paused, on); ↓↑ pick, ⏎ opens it, Esc clears
  const [wq, setWq] = useState('')
  const [wp, setWp] = useState('')
  const [whi, setWhi] = useState(-1)
  const wps = [...new Set((mine ?? []).map(w => w.project ?? 'yours'))]
  const found = listMatch((mine ?? []).filter(w => !wp || (w.project ?? 'yours') === wp), wq, w => [w.name, w.group, pname(w.project), w.desc, w.stats?.paused ? 'paused' : 'on'])
  const findKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') e.preventDefault(), setWhi(i => stepIn(i, found.length, e.key))
    else if (e.key === 'Enter' && found[Math.max(0, whi)]) e.preventDefault(), setAt({ kind: 'wf', sel: found[Math.max(0, whi)] })
    else if (e.key === 'Escape' && wq) e.preventDefault(), e.stopPropagation(), setWq(''), setWhi(-1)
  }
  // Save as a workflow (a workspace's menu: flowDraft): its draft in an editor, unsaved (its text the editor's draft,
  // so Save is on), yours under an id not taken; Save writes it through flowSave, as for every workflow
  const draftItem = useMemo(() => {
    const d = first?.draft
    if (!d || !list) return undefined
    const taken = new Set(list.filter(w => w.source === 'yours').map(w => w.id))
    let id = d.id.slice(0, 38) || 'workflow'
    for (let n = 2; taken.has(id); n++) id = `${d.id.slice(0, 36)}-${n}`
    const it = { ...parse(d.text, id).workflow, id, source: 'yours', text: '', problems: [] } as WorkflowItem
    drafts.set(keyOf(it), d.text) // asked for now: over an older unsaved draft of the same id (never saved: only here)
    return it
  }, [list === null])
  const cur = at.kind === 'wf' ? list?.find(w => same(at.sel, w)) : at.kind === 'draft' ? draftItem : undefined
  const run = at.kind === 'run' ? flows.find(r => r.id === at.id) : undefined
  const ofRun = run && list?.find(w => runOf(run, w)) // U160: its workflow as it is now (one of yours: its run's project is where it ran)
  const going = flows.filter(r => !ended(r) && r.status !== 'queued')
  const queued = flows.filter(r => r.status === 'queued')
  const asks = flows.filter(asksYou).length
  const done = flows.filter(ended)
  const ok = done.filter(r => r.status === 'done').length
  const failed = done.filter(r => r.status === 'failed').length

  // a new one: yours, or a project's (.laki/workflows in its repo); a copy of one, or a start, an agent and an end
  const create = (into: { source: 'yours' } | { source: 'project'; project: string }, from?: WorkflowItem) => {
    const taken = new Set(list?.filter(w => w.source === into.source && (w.project ?? '') === ('project' in into ? into.project : '')).map(w => w.id))
    const base = from ? `${from.id.slice(0, 30)}-copy` : 'workflow' // an id is 41 characters at most
    let id = base
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
    const text = from ? toFile({ ...from, name: `${from.name} (copy)` }) : BLANK
    api.call<WorkflowItem>('flowSave', { id, text, ...into }).then(w => (setAwaiting(a => a && new Set([...a, keyOf(w)])), refresh(), setAt({ kind: 'wf', sel: w })), e => api.toast((e as Error).message)) // made here: not the one Laki AI is making
  }
  const intoOf = (w: WorkflowItem) => (w.source === 'project' ? { source: 'project' as const, project: w.project! } : { source: 'yours' as const })
  const newMenu = (e: React.MouseEvent) =>
    openMenu(e, [
      { head: 'A new workflow' },
      {
        label: 'From scratch',
        sub: 'A start, an agent and an end, to build on',
        icon: 'plus',
        items: [
          { head: 'Where it lives' },
          { label: 'Yours', sub: 'In Laki, for any project', icon: 'plus', run: () => create({ source: 'yours' }) },
          ...projects.filter(p => !p.host).map((p): MenuItem => ({ label: p.name, sub: 'In its repo: .laki/workflows', icon: 'fork', run: () => create({ source: 'project', project: p.id }) })),
        ],
      },
      ...(templates.length ? [{ label: 'From a template…', sub: 'One that comes with Laki, to copy and change', icon: 'flow', items: [{ head: 'Templates' }, ...templates.map((t): MenuItem => ({ label: t.name, sub: t.desc, icon: 'flow', run: () => setAt({ kind: 'wf', sel: t }) }))] } as MenuItem] : []),
      ...(api.ai ? [{ label: 'With Laki AI…', sub: 'Say what it should do: it asks a few questions, then writes it', icon: 'ai', run: () => setMaking(true) } as MenuItem] : []),
      ...(bridge ? [{ label: 'Import…', sub: 'A workflow someone shared: paste it or choose its file', icon: 'import', run: () => setImporting(true) } as MenuItem] : []),
    ])
  const wfMenu = (e: React.MouseEvent, w: WorkflowItem) =>
    openMenu(e, [
      ...(w.stats?.paused ? [{ label: 'Turn on again', sub: w.stats.paused.why, icon: 'run', run: () => turnOn(w) } as MenuItem, null] : []),
      { label: 'Make a copy', icon: 'copy', run: () => create(intoOf(w), w) },
      ...(w.source !== 'builtin' ? [{ label: 'Share…', sub: 'A clean file: your projects, profiles, paths and secrets left out', icon: 'share', run: () => void api.call<{ name: string; id: string; text: string; changes: string[] }>('flowExport', { id: w.id, source: w.source, project: w.project }).then(setSharing, e => api.toast((e as Error).message)) } as MenuItem] : []),
      null,
      { label: 'Delete', icon: 'trash', danger: true, run: () => void removeWf(w) },
    ])
  // a group (Grouped's move): written into each file's head (group:), as a save of it; one an agent wrote or that changed
  // since you allowed it isn't saved from here (that would count as your look): its editor first
  const regroup = async (keys: string[], group: string) => {
    for (const w of mine ?? []) {
      if (!keys.includes(keyOf(w)) || (w.group ?? '') === group) continue
      const unread = parse(w.text, w.id).problems.length > 0 // a line it couldn't read would go with a save from here
      if (w.byAgent || w.untrusted || unread) {
        api.toast(`${w.name}: open it and save it first (${w.byAgent ? 'an agent wrote it' : w.untrusted ? 'it changed since you allowed it' : 'it has lines Laki can’t read'})`)
        continue
      }
      await api.call('flowSave', { id: w.id, source: w.source, project: w.project, text: toFile({ ...w, group: group || undefined }) }).catch(e => api.toast((e as Error).message))
    }
    refresh()
  }
  // a paused one (5 failed runs in a row that started by themselves): events and its schedules start it again
  const turnOn = (w: Sel) => void api.call('flowPause', { id: w.id, source: w.source, project: w.project, on: true }).then(refresh, e => api.toast((e as Error).message))
  // to the trash at once, its toast's Undo puts it back (flowRestore); its runs stay on the list
  const removeWf = (w: WorkflowItem) =>
    api.call<{ trash: string }>('flowRm', { id: w.id, source: w.source, project: w.project }).then(
      x => (refresh(), api.toast(`Deleted ${w.name}`, () => api.call('flowRestore', { trash: x.trash }).then(refresh)), true),
      e => (api.toast((e as Error).message), false),
    )
  // Run again (an ended run's id) or Run from here (and a block): the new run opens
  const again = (id: string, block?: string) => api.call<FlowRun>('flowStart', block ? { from: { run: id, block } } : { again: id }).then(x => setAt({ kind: 'run', id: x.id }), e => api.toast((e as Error).message))
  const waitEnd = (id: string, act: 'continue' | 'cancel') => api.call('flowWaitEnd', { id, act }).catch(e => api.toast((e as Error).message)) // W9
  const removeRun = async (r: FlowView) => {
    const live = !ended(r)
    if (!(await ask('Delete this run?', { text: `${r.task || r.name}\n${live ? 'It stops first. ' : ''}Its workspace and its agents' tabs stay.`, ok: 'Delete', danger: true }))) return false
    return api.call('flowForget', { id: r.id }).then(
      () => true,
      e => (api.toast((e as Error).message), false),
    )
  }

  const crumbs = (
    <nav className="crumbs" aria-label="Where you are">
      {at.kind === 'index' ? (
        <b className="crumb here page-title-s">Workflows</b>
      ) : (
        <button className="crumb" onClick={() => (setAt({ kind: 'index' }), refresh())}>
          Workflows
        </button>
      )}
      {at.kind !== 'index' && <span className="crumb-sep">›</span>}
      {at.kind === 'wf' && <b className="crumb here">{cur?.name ?? at.sel.id}</b>}
      {at.kind === 'run' && run && (
        <>
          {!list || ofRun ? (
            <button className="crumb" disabled={!ofRun} onClick={() => ofRun && setAt({ kind: 'wf', sel: ofRun })}>
              {run.name}
            </button>
          ) : (
            <span className="crumb muted" data-tip="Deleted since">
              {run.name}
            </span>
          )}
          <span className="crumb-sep">›</span>
        </>
      )}
      {at.kind === 'run' && <b className="crumb here">{run ? run.task || 'a run' : 'A run'}</b>}
    </nav>
  )

  // a workflow's row: the list's, and the empty list's samples (B6)
  const wfRow = (w: WorkflowItem) => {
                  const n = going.filter(r => runOf(r, w)).length
                  return (
                    <div className={`sched-row${wq && found[whi] === w ? ' hi' : ''}`}>
                      <span className="sched-icon">
                        <Icon name="flow" />
                      </span>
                      <button type="button" className="sched-main" data-tip="Open" onClick={() => setAt({ kind: 'wf', sel: w })}>
                        <span className="sched-name">{w.name}</span>
                        <span className="sched-meta">
                          {w.problems.length ? <b className="wf-bad">{w.problems[0]}</b> : <span>{w.desc || `${w.blocks.length} blocks`}</span>}
                          {n > 0 && <span className="sched-next">{n} running</span>}
                          {queued.some(r => runOf(r, w)) && <span className="sched-next">{queued.filter(r => runOf(r, w)).length} queued</span>}
                        </span>
                        <span className="sched-tags">
                          <span className="tag">{w.source === 'project' ? pname(w.project) : 'yours'}</span>
                          <span className="tag">{WHERE_TAGS[w.where]}</span>
                          <span className="tag">{w.blocks.length} blocks</span>
                          {w.stats?.paused && <span className="tag bad" data-tip={`${w.stats.paused.why}: events and its schedules don't start it until you turn it on again (its ⋯)`}>Paused</span>}
                          {w.stats && <StatChips s={w.stats} />}
                          {w.stats?.past && budgetFix(w.budget, w.stats.past) && <span className="tag warn" data-tip="Its budget is under what a usual run of it takes or costs: it would stop to ask. Run or its editor sets it">budget low</span>}
                          {w.byAgent && <span className="tag warn">by an agent</span>}
                          {w.untrusted && !w.byAgent && <span className="tag warn">{w.changed ? 'changed' : 'not allowed'}</span>}
                          {w.untrusted && !!w.skipped && <span className="tag warn" data-tip="Events or scheduled runs that didn’t start it since Laki started">{w.skipped === 1 ? '1 event skipped' : `${w.skipped} events skipped`}</span>}
                          {drafts.has(keyOf(w)) && <span className="tag warn">unsaved changes</span>}
                        </span>
                      </button>
                      <span className="sched-acts">
                        <IconButton icon="run" title={w.problems.length ? `Can't run: ${w.problems[0]}` : 'Run it'} onClick={() => (w.problems.length ? setAt({ kind: 'wf', sel: w }) : startIn(w))} />
                        <IconButton icon="more" title="More: copy, delete" onClick={e => wfMenu(e, w)} />
                      </span>
                    </div>
                  )
  }
  return (
    <Page title="Workflows" head={crumbs} big={at.kind === 'index'} wide={at.kind !== 'index'} esc={false} onClose={onClose}>
      {at.kind === 'index' ? (
        <div className="schedules wf-index">
          <header className="sched-hero">
            <span className="sched-hero-icon">
              <Icon name="flow" size={20} />
            </span>
            <p className="muted">Blocks Laki runs for a task, one after another: agents, commands, questions for you, a PR, its checks, files for its Artifacts. Each run gets a workspace of its own and keeps what it decided.</p>
            <span className="sched-hero-acts">
              <button type="button" className="primary" disabled={list === null} onClick={newMenu}>
                <Icon name="plus" /> New workflow <Icon name="chevron" size={10} />
              </button>
            </span>
          </header>
          {api.ai && making && (
            <Modal title="New workflow with Laki AI" onClose={() => setMaking(false)} sheet>
              <form className="wf-make" onSubmit={e => (e.preventDefault(), make())}>
                <label className="wf-field">
                  <span>What should it do?</span>
                  <textarea autoFocus rows={5} value={want} placeholder="e.g. every morning, read my unread Slack, and if anything is urgent, start an agent on it" onChange={e => setWant(e.target.value)} onKeyDown={e => e.key === 'Enter' && e.metaKey && (e.preventDefault(), make())} />
                  <span className="wf-hint">Laki AI asks you a few questions, then writes it: it opens here, you read it and save it.</span>
                </label>
                <div className="wf-start-foot">
                  <button type="button" className="btn" onClick={() => setMaking(false)}>Cancel</button>
                  <button type="submit" className="btn primary" disabled={!want.trim()}>
                    <Icon name="ai" /> Make it ⌘⏎
                  </button>
                </div>
              </form>
            </Modal>
          )}
          {sharing && <ShareSheet s={sharing} toast={api.toast} onClose={() => setSharing(null)} />}
          {importing && <ImportSheet api={api} projects={projects} presets={presets} onClose={() => setImporting(false)} onDone={w => (setImporting(false), setAt({ kind: 'wf', sel: w }))} />}
          {awaiting && !making && (
            <div className="wf-make wf-awaiting">
              <span className="ai-dots">
                <i />
                <i />
                <i />
              </span>
              <span className="grow">Laki AI is on it, in its chat: answer its questions there. The workflow opens here once it's written.</span>
              <button className="btn" onClick={() => api.ai!()}>
                Its chat
              </button>
              <IconButton icon="x" title="Don't open it" onClick={() => setAwaiting(null)} />
            </div>
          )}
          {(mine?.length || flows.length) > 0 && (
            <div className="sched-stats">
              <div>
                <b>{mine?.length ?? '—'}</b>
                <span>{mine?.length === 1 ? 'workflow' : 'workflows'}</span>
              </div>
              <div>
                <b>{going.length}</b>
                <span>running</span>
              </div>
              {queued.length > 0 && (
                <div>
                  <b>{queued.length}</b>
                  <span>queued</span>
                </div>
              )}
              <div className={asks ? 'warn' : ''}>
                <b>{asks}</b>
                <span>ask you</span>
              </div>
              <div className={failed ? 'bad' : ''}>
                <b>{done.length ? `${ok}/${done.length}` : '—'}</b>
                <span>runs done</span>
              </div>
            </div>
          )}

          {templates.length > 0 && !mine?.length && ( // once you have one, New ▾ › From a template… has them
            <section>
              <div className="sched-head">
                <h3>Start from a template</h3>
                {!mine?.length && <span className="muted small">No workflows yet: open one, then Use this… makes it yours</span>}
              </div>
              <div className={`wf-templates${mine?.length ? '' : ' big'}`}>
                {templates.map(t => (
                  <button key={t.id} type="button" className="wf-template" onClick={() => setAt({ kind: 'wf', sel: t })}>
                    <b>{t.name}</b>
                    <span className="muted small">{t.desc}</span>
                    <span className="wf-strip" aria-label={t.blocks.map(b => BLOCK_NAMES[b.kind]).join(', ')}>
                      {t.blocks.map(b => (
                        <i key={b.id} data-tip={`${BLOCK_NAMES[b.kind]}: ${blockName(b)}`} style={{ ['--kc' as string]: `var(--tc-${KIND_COLOR[b.kind]})` }} />
                      ))}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <section>
            <div className="sched-head">
              <h3>Workflows</h3>
              {!!mine?.length && <span className="muted small">{mine.length}</span>}
              {((mine?.length ?? 0) > 4 || !!wq || !!wp) && (
                <span className="list-filters">
                  {wps.length > 1 && [['', 'All'], ...wps.map(p => [p, p === 'yours' ? 'Yours' : pname(p)])].map(([id, label]) => <button key={id} type="button" className={`wf-chip small ${wp === id ? 'on' : ''}`} aria-pressed={wp === id} onClick={() => setWp(id)}>{label}</button>)}
                  <input type="search" data-page-find className="list-filter" value={wq} placeholder={keyTip('Filter', 'find')} aria-label="Filter workflows: name, group, project or state" onChange={e => (setWq(e.target.value), setWhi(e.target.value.trim() ? 0 : -1))} onKeyDown={findKey} />
                </span>
              )}
            </div>
            {mine === null ? (
              <Ghosts loading={3} />
            ) : mine.length ? (
              <Grouped
                items={found}
                keyOf={keyOf}
                groupOf={w => w.group}
                onOf={w => !w.stats?.paused}
                store="laki.flowGroups"
                what="workflows"
                onMove={(keys, group) => void regroup(keys, group)}
                onTurn={(keys, on) => void Promise.all(mine.filter(w => keys.includes(keyOf(w))).map(w => api.call('flowPause', { id: w.id, source: w.source, project: w.project, on }))).then(refresh, e => api.toast((e as Error).message))}
                row={wfRow}
              />
            ) : (
              <>
              <Ghosts>
                {([['Ship a feature', 'Plan, ask me, build, test, open a PR', 6], ['Fix a bug', 'Reproduce, fix, run the tests, review', 5], ['Weekly cleanup', 'Find dead code, remove it, one PR', 4]] as const).map(([name, desc, n]) => (
                  <Fragment key={name}>{wfRow({ id: `sample-${n}`, name, desc, where: 'worktree', blocks: Array(n).fill({}), source: 'yours', problems: [], text: '' } as unknown as WorkflowItem)}</Fragment>
                ))}
              </Ghosts>
              <div className="sched-empty">
                <Icon name="flow" size={18} />
                <span>
                  <b>No workflows yet</b>
                  <span className="muted small">Like “plan, ask me, build, test, review, open a PR”. New workflow makes one, or start from a template; Laki AI and your agents can write one too.</span>
                </span>
              </div>
              </>
            )}
          </section>

          <section>
            <div className="sched-head">
              <h3>Runs</h3>
              {flows.length > 0 && (
                <span className="muted small">
                  {flows.length}
                  {failed > 0 && <span className="sched-failed"> · {failed} failed</span>}
                </span>
              )}
            </div>
            {!flows.length ? (
              <p className="muted small">None yet: open a workflow and Run it.</p>
            ) : (
              <div className="sched-list">
                {(allRuns ? flows : flows.slice(0, RUNS_SHOWN)).map(r => (
                  <div key={r.id} className="sched-run live wf-run-row" data-status={r.status} role="button" tabIndex={0} onClick={() => setAt({ kind: 'run', id: r.id })} onKeyDown={e => e.target === e.currentTarget && e.key === 'Enter' && setAt({ kind: 'run', id: r.id })}>
                    <span className="wf-status-dot" />
                    <b>{r.task || r.name}</b>
                    <span className="muted">
                      {r.name}{r.sim ? ' (simulated)' : ''}{r.fromBot ? ` · by ${r.fromBot.name}` : ''} · {r.status === 'waiting' && r.wait?.kind === 'ask' && r.wait.until ? `waits for you · ${leftWords(r.wait.until - Date.now())} left` : statusWords(r)}
                      {!ended(r) && r.block ? ` · ${atEnd(r) ? 'the end' : r.block}` : ''}
                    </span>
                    <span className="sched-run-at">{ago(r.ended ?? r.started)}</span>
                    <span className="sched-acts" onClick={e => e.stopPropagation()}>
                      <IconButton
                        icon="more"
                        title="More: run again, delete"
                        onClick={e =>
                          openMenu(e, [
                            ...(ended(r) ? [{ label: 'Run again', sub: 'Its task and inputs, the workflow as it is now', icon: 'refresh', run: () => void again(r.id) } as MenuItem, null] : []),
                            ...(r.status === 'waiting' && r.wait?.kind === 'timer' ? [{ label: 'Continue now', sub: 'It goes on at once, not at its time', icon: 'run', run: () => void waitEnd(r.id, 'continue') } as MenuItem, { label: 'Cancel', sub: 'Stops the run', icon: 'stop', run: () => void waitEnd(r.id, 'cancel') } as MenuItem, null] : []),
                            { label: 'Delete…', icon: 'trash', danger: true, run: () => void removeRun(r) },
                          ])
                        }
                      />
                    </span>
                  </div>
                ))}
              </div>
            )}
            {flows.length > RUNS_SHOWN && (
              <button type="button" className="link small sched-more" onClick={() => setAllRuns(a => !a)}>
                {allRuns ? 'Show fewer' : `Show all ${flows.length}`}
              </button>
            )}
          </section>
        </div>
      ) : (
        <div className="wf-page">
          {at.kind === 'run' ? (
            <RunView key={at.id} id={at.id} entry={run} item={ofRun} onOpenFlow={(w, block) => setAt({ kind: 'wf', sel: { id: w.id, source: w.source, project: w.project }, block })} ahead={run ? queued.filter(x => x.id !== run.id && queueOrder(x, run) < 0 && runOf(x, { id: run.workflow, source: run.source, project: run.project })).length : 0} api={api} pname={pname} ws={view.workspaces} tabs={view.tabs.map(t => t.id)} onGone={() => setAt({ kind: 'index' })} onDelete={r => removeRun(r).then(y => y && setAt({ kind: 'index' }))} onAgain={again} others={run ? (view.flows ?? []).filter(x => x.id !== run.id && ended(x) && runOf(x, { id: run.workflow, source: run.source, project: run.project })) : []} />
          ) : cur ? (
            <Editor
              key={`${cur.source}/${cur.project}/${cur.id}`}
              item={cur}
              block={at.kind === 'wf' ? at.block : undefined}
              all={list ?? []}
              onOpenFlow={w => setAt({ kind: 'wf', sel: w })}
              projects={projects}
              presets={presets}
              actions={agentActions(actions, projects, cur)}
              exts={view.widgets ?? []}
              bots={view.bots?.map(b => b.name)}
              api={api}
              runs={going.filter(r => runOf(r, cur))}
              onSaved={w => (refresh(), setAt({ kind: 'wf', sel: w }))}
              onRemove={() => (at.kind === 'draft' ? void (drafts.delete(keyOf(cur)), setAt({ kind: 'index' })) : removeWf(cur).then(y => y && (drafts.delete(keyOf(cur)), setAt({ kind: 'index' }))))}
              onRun={() => startIn(cur)}
              onSim={() => startIn(cur, undefined, true)}
              onOpenRun={id => setAt({ kind: 'run', id })}
              onCopy={() => create(intoOf(cur), cur)}
              onTurnOn={() => turnOn(cur)}
              onUse={() => setUsing(cur)}
            />
          ) : (
            <div className="wf-empty">{list === null ? 'Loading…' : 'That workflow is gone.'}</div>
          )}
        </div>
      )}
      {using && <UseTemplate item={using} projects={projects} list={list ?? []} api={api} onClose={() => setUsing(null)} onMade={w => (setUsing(null), refresh(), setAt({ kind: 'wf', sel: w }))} />}
      {starting && <StartRun item={starting} sim={simming ? (view.flows ?? []).filter(x => runOf(x, starting) && !x.sim && x.decisions > 1) : undefined} projects={projects} presets={presets} workspaces={view.workspaces} tabs={view.tabs} fixed={startWs} api={api} onSim={() => startIn(starting, startWs, true)} onClose={() => startIn(null)} onStarted={id => (startIn(null), setAt({ kind: 'run', id }))} onSaved={refresh} />}
      {menu}
    </Page>
  )
}

// a field whose text goes through the workflow's Markdown and back (parse trims it and joins its lines; a number left
// empty is its default): what's typed stays as typed while it has the focus, or a space before the next word, a new
// line or an emptied number would be gone as it's typed. A value changed elsewhere meanwhile (the File tab) wins
export function Typed({ area, value, onText, ...rest }: { area?: boolean; value: string | number; onText: (v: string) => void; rows?: number; placeholder?: string; disabled?: boolean; 'aria-label'?: string; type?: string; min?: number; max?: number; className?: string; list?: string }) {
  const [typed, setTyped] = useState<string | null>(null)
  const was = useRef<string | null>(null) // the value as the last keystroke left it
  const now = String(value)
  if (typed === null) was.current = null
  else if (was.current === null) was.current = now
  const p = { ...rest, value: typed !== null && was.current === now ? typed : now, onChange: (e: ChangeEvent<HTMLInputElement & HTMLTextAreaElement>) => ((was.current = null), setTyped(e.target.value), onText(e.target.value)), onBlur: () => setTyped(null) }
  return area ? <textarea {...p} /> : <input {...p} />
}

// a workflow's budget as typed (not its normal form until the field is left: "60 m" isn't "1h" mid-word); each
// text that reads is kept, one that doesn't is said
export function BudgetField({ budget, onBudget }: { budget?: Budget; onBudget: (b: Budget | undefined) => void }) {
  const [typed, setTyped] = useState<string | null>(null)
  const text = typed ?? (budget ? budgetText(budget) : '')
  const b = text.trim() ? budgetOf(text) : undefined
  return (
    <>
      <input value={text} placeholder="none: 60 min, $5" className={typeof b === 'string' ? 'bad' : ''} onChange={e => (setTyped(e.target.value), (n => typeof n !== 'string' && onBudget(n))(e.target.value.trim() ? budgetOf(e.target.value) : undefined))} onBlur={() => setTyped(null)} />
      {typeof b === 'string' && <span className="wf-hint wf-bad">{b}</span>}
    </>
  )
}

// W8: an ask's deadline: how long is left (1h 12m) and what it picks then, a minute at a time
function Countdown({ until, then }: { until: number; then: string }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick(n => n + 1), 30000)
    return () => clearInterval(t)
  }, [])
  return <span className="wf-hint wf-deadline" data-tip="No answer by then: it goes on that way">{until > Date.now() ? `${leftWords(until - Date.now())} left, then ${then}` : `${then} now`}</span>
}

// a run's use of a limit: a bar when it has one
function Meter({ label, now, max, say, tip }: { label: string; now: number; max?: number; say: string; tip?: string }) {
  const p = max ? Math.min(1, now / max) : 0
  return (
    <span className="wf-meter" data-tip={tip} data-level={p >= 1 ? 'over' : p >= 0.8 ? 'near' : undefined}>
      <span className="muted small">{label}</span>
      <b>{say}</b>
      {max ? <i style={{ ['--p' as string]: `${Math.round(p * 100)}%` }} /> : null}
    </span>
  )
}

// W2: what a run's cost is, as the cost meters say theirs: a plan bills its own way
const PRICED = "at API prices: its AI calls, decisions and Claude's and Codex's turns (an estimate; a plan bills its own way)"
// a workflow's runs at a glance: how many, done of the last 30 days', a done run's median time, what a run spends
export function StatChips({ s }: { s: NonNullable<WorkflowItem['stats']> }) {
  return (
    <>
      <span className="tag" data-tip="Runs so far">{s.runs} {s.runs === 1 ? 'run' : 'runs'}</span>
      {s.ok !== undefined && <span className="tag" data-tip="Done, of the runs that ended in the last 30 days">✓ {Math.round(s.ok * 100)}%</span>}
      {s.ms !== undefined && <span className="tag" data-tip="A done run's median time">⏱ {dur(s.ms)}</span>}
      {s.cost !== undefined && <span className="tag" data-tip={`What a run spends on average ${PRICED}`}>{dollars(s.cost)}</span>}
    </>
  )
}

// its last runs (stats.past): what a usual one took and cost, and the most; a budget under the usual run's: a warning,
// and onFix sets it to twice that (settings only: the workflow keeps running)
export function PastLine({ past, budget, onFix }: { past: Past; budget?: Budget; onFix?: (b: Budget) => void }) {
  const fix = budgetFix(budget, past)
  return (
    <div className="wf-past">
      <span className="wf-hint" data-tip={`The median of its last ${past.n === 1 ? 'run' : `${past.n} runs`}, and the most; cost ${PRICED}`}>
        {past.n === 1 ? 'Last run' : `Last ${past.n} runs`}: {dur(past.ms)} (at most {dur(past.msMax)})
        {past.cost !== undefined && `, ${dollars(past.cost)} (at most ${dollars(past.costMax ?? past.cost)})`}
        {!!past.unknown && `; ${past.unknown} not priced`}
      </span>
      {fix && (
        <span className="wf-bad">
          Its budget is under a usual run's: it would stop to ask.
          {onFix && (
            <>
              {' '}
              <button type="button" className="link" onClick={() => onFix(fix)}>
                Set it to {budgetText(fix)}
              </button>
            </>
          )}
        </span>
      )}
    </div>
  )
}

const BLANK = toFile({ id: 'workflow', name: 'New workflow', desc: 'What it does, in a line.', where: 'worktree', session: 'new', blocks: [
  { id: 'start', kind: 'start', input: 'task', to: { next: 'work' }, at: [70, 20] },
  { id: 'work', kind: 'agent', name: 'Work on it', agent: 'claude', text: '{{task}}', to: { next: 'done' }, at: [70, 110] },
  { id: 'done', kind: 'end', name: 'Done', result: 'success', notify: true, at: [70, 200] },
] })

const STEP_H = 22 // a called workflow's step on the canvas (workflows.css' .wf-step)
const ZOOM_MIN = 0.5
const ZOOM_MAX = 1.5
// ---------- the canvas: blocks where they are (at), else a column in their order

// where each block is drawn: its at:, else in rows by its longest way from the start (a loop's way back left out), a
// decision's or a case's ways side by side; what the start never reaches below
function placed(blocks: Block[]): Map<string, [number, number]> {
  const by = new Map(blocks.map(b => [b.id, b]))
  const next = (id: string) => exitsOf(by.get(id)!).flatMap(e => (e.to && by.has(e.to) ? [e.to] : []))
  const order: string[] = []
  const seen = new Set<string>()
  const visit = (id: string) => {
    seen.add(id)
    for (const n of next(id)) if (!seen.has(n)) visit(n)
    order.push(id)
  }
  const start = blocks.find(b => b.kind === 'start')
  if (start) visit(start.id)
  order.reverse() // each block before the ones it leads to (a way back aside)
  const at = new Map(order.map((id, i) => [id, i]))
  const row = new Map<string, number>(order.map(id => [id, 0]))
  for (const id of order) for (const n of next(id)) if (at.get(n)! > at.get(id)!) row.set(n, Math.max(row.get(n)!, row.get(id)! + 1))
  let last = Math.max(-1, ...row.values())
  for (const b of blocks) if (!row.has(b.id)) row.set(b.id, ++last)
  const cols = new Map<number, number>()
  const m = new Map<string, [number, number]>()
  for (const id of [...order, ...blocks.filter(b => !at.has(b.id)).map(b => b.id)]) {
    const r = row.get(id)!
    const c = cols.get(r) ?? 0
    cols.set(r, c + 1)
    m.set(id, by.get(id)!.at ?? [70 + c * (W + 40), 20 + r * 90])
  }
  return m
}

// an arrow from a to b: down when b is below, sideways when beside, around the side when it goes back up
// h: how tall a is drawn (a call opened: its steps)
function geo(a: [number, number], b: [number, number], i: number, k: number, h = H) {
  const [ax, ay] = a
  const [bx, by] = b
  if (by >= ay + h + 14) {
    const sx = ax + (W * (i + 1)) / (k + 1), sy = ay + h, tx = bx + W / 2, ty = by, dy = Math.max(26, (ty - sy) / 2)
    return [sx, sy, sx, sy + dy, tx, ty - dy, tx, ty]
  }
  if (bx >= ax + W) {
    const sx = ax + W, sy = ay + H / 2, tx = bx, ty = by + H / 2, dx = Math.max(30, (tx - sx) / 2)
    return [sx, sy, sx + dx, sy, tx - dx, ty, tx, ty]
  }
  if (bx + W <= ax) {
    const sx = ax, sy = ay + H / 2, tx = bx + W, ty = by + H / 2, dx = Math.max(30, (sx - tx) / 2)
    return [sx, sy, sx - dx, sy, tx + dx, ty, tx, ty]
  }
  const left = ax < 300, side = left ? -1 : 1
  const sx = left ? ax : ax + W, tx = left ? bx : bx + W, sy = ay + H / 2, ty = by + H / 2, d = 40 + Math.min(40, Math.abs(sy - ty) / 6)
  return [sx, sy, sx + side * d, sy, tx + side * d, ty, tx, ty]
}

// what a block's prompt or body can use: the run's own, and what each other block gives
export function varsHint(wf: Workflow, b: Block) {
  const gives = wf.blocks.filter(x => x.id !== b.id).flatMap(x => [...(x.kind === 'agent' || x.kind === 'llm' || x.kind === 'bot' ? [`steps.${x.id}.answer`] : x.kind === 'run' || x.kind === 'webhook' ? [`steps.${x.id}.output`] : []), ...(x.out ?? []).map(n => `steps.${x.id}.${n}`), ...(x.schema ? schemaFields(x.schema).map(f => `steps.${x.id}.${f.name}`) : []), ...(x.qs ?? []).map(q => `steps.${x.id}.${q.name}`)])
  return ['task', 'answer', ...gives.slice(0, 12)].map(v => `{{${v}}}`).join(', ')
}
// an outputs field's words: what the block does to give them, and a bad name
export function outHint(b: Block) {
  const bad = (b.out ?? []).filter(n => !OUT_NAME.test(n) || OUT_TAKEN.includes(n))
  if (bad.length) return `${bad.join(', ')}? letters, digits, - _; not ${OUT_TAKEN.join(', ')}`
  const how = b.kind === 'run' ? 'its output is a JSON object with them' : b.kind === 'webhook' ? 'its response is a JSON object with them' : 'it’s told to end its answer with a JSON object of them'
  return `Names the blocks after it use as {{steps.${b.id}.<name>}}: ${how}`
}

// what it names for the blocks after it: its schema's fields, its outputs
const gives = (b: Block) => (n => n.length > 0 && `→ ${n.join(', ')}`)([...(b.schema ? schemaFields(b.schema).slice(1).map(f => f.name.slice(5)).filter(n => !n.includes('.')) : []), ...(b.out ?? [])])
function subOf(b: Block, wf: Workflow) {
  switch (b.kind) {
    case 'start': return b.input === 'task' ? 'a task' : b.input === 'none' ? '' : 'a task, if given'
    case 'agent': return [b.agent || 'claude', b.consult && 'consult', b.use, b.model, b.effort, !b.consult && permWords(permOf(wf, b), b.fast, b.agent || 'claude')].filter(Boolean).join(' · ')
    case 'run': return b.cmd ?? ''
    case 'llm': return [b.model || 'Settings › AI’s model', gives(b)].filter(Boolean).join(' · ')
    case 'bot': return [b.bot || 'which bot?', gives(b)].filter(Boolean).join(' · ')
    case 'webhook': return `${b.method ?? 'POST'} ${(b.url ?? '').replace(/^https?:\/\//, '')}`
    case 'decide': return [DECIDE_MODELS.find(m => m.id === (b.model || DECIDE_MODELS[0].id))?.name.replace(/ \(.*\)$/, '') ?? b.model, (b.qs ?? []).map(q => `${q.name}?`).join(' '), b.route && `routes on ${b.route}`].filter(Boolean).join(' · ')
    case 'popup': return `${b.title || 'a window'}${b.schema ? ' · a form' : ''}${b.files ? ` · ${b.compare ? 'compares ' : ''}${b.files}` : ''}${shows(b, b.modal !== false)}`
    case 'ask': return b.question ?? ''
    case 'choice': return branchLabel({ of: b.of ?? '', test: b.test && b.test !== 'js' ? b.test : 'contains', value: b.value ?? '' })
    case 'case': return [b.of, `${b.options?.length ?? 0} ways`].filter(Boolean).join(' · ')
    case 'action': return (ACTIONS[b.action ?? ''] ?? b.action ?? '') + (b.confirm === false ? '' : ['ship', 'approve', 'merge', 'archive'].includes(b.action ?? '') ? ' · asks first' : '')
    case 'wait': return b.pause ? pauseText(b.pause) : (WAITS[b.for ?? ''] ?? b.for ?? '')
    case 'save': return b.link !== undefined ? `link: ${b.link}` : b.from !== undefined ? `${b.from} → ${b.file ?? ''}` : b.file ?? ''
    case 'parallel': return `${b.join === 'any' ? 'the first ok' : 'every one ok'} · ${b.children?.length ?? 0} at once`
    case 'each': return [b.items, `max ${b.limit ?? EACH_MAX}`, b.goOn && 'goes on past a failure'].filter(Boolean).join(' · ')
    case 'call': return b.with?.task ? `task: ${b.with.task}` : ''
    case 'end': return `${b.result ?? 'success'}${shows(b, !!b.modal)}`
  }
}

type Lit = { state: Record<string, 'running' | 'waiting' | 'done' | 'failed'>; taken: Set<string>; visits: Record<string, number>; live?: string; kids?: Record<string, string>; took?: Record<string, string>; skipped?: Set<string>; steps?: Record<string, CallStep[]> /* W21: its calls' workflows' steps */ } // live: the arrow it just took, while it runs; kids: a parallel's children's exits; took: each block's time and cost, under it
// a call's own (onCall): the workflow it runs, by its name, and Open
export type CallLink = (ref: string) => { name: string; open: () => void } | undefined

// many (the editor's): the blocks picked together (⇧ or ⌘-click, a box dragged on the canvas), moved and deleted as one;
// onKey: a key while the canvas has the keyboard (Delete, ⌘A, Esc)
function Canvas({ wf, sel, many = [], onPick, onMany, onMove, onMenu, onDrop, onKey, doomed, lit, onCall, brk }: { brk?: Brk; onCall?: CallLink; wf: Workflow; sel?: string | null; many?: string[]; onPick?: (id: string | null) => void; onMany?: (ids: string[]) => void; onMove?: (moves: [string, [number, number]][]) => void; onMenu?: (e: React.MouseEvent, id: string) => void; onDrop?: (kind: BlockKind, more: Partial<Block> | undefined, at: [number, number]) => void; onKey?: (e: React.KeyboardEvent, at: [number, number]) => void; doomed?: string | null; lit?: Lit }) {
  const pos = placed(wf.blocks)
  // W21: the call blocks opened (a run's): what's below one moves down by its steps
  const [opened, setOpened] = useState<string[]>([])
  const room = new Map(wf.blocks.flatMap(b => (b.kind === 'call' && opened.includes(b.id) && lit?.steps?.[b.id] ? [[b.id, stepsIn(lit.steps, b.id).length * STEP_H + 6] as const] : [])))
  const was = new Map(pos)
  for (const [id, h] of room) for (const [x, p] of was) if (p[1] >= was.get(id)![1] + H) pos.set(x, [pos.get(x)![0], pos.get(x)![1] + h])
  // from: where each block it moves was (the picked ones, when it's one of them)
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number; x: number; y: number; moved: boolean; from: [string, [number, number]][] } | null>(null)
  const [band, setBand] = useState<{ x0: number; y0: number; x1: number; y1: number; add: boolean } | null>(null)
  // W3: its zoom, 50% to 150% (⌘ or Ctrl and the wheel, a pinch; the capsule's −, +, Fit), kept: CSS zoom on the canvas,
  // so a pointer's place on it is its offset over z
  const [z, setZ] = useState(() => (v => (v >= ZOOM_MIN && v <= ZOOM_MAX ? v : 1))(load<number>('laki.wfZoom', 1)))
  const zoom = (n: number) => (v => (setZ(v), keep('laki.wfZoom', v)))(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, n)))
  const scroller = useRef<HTMLDivElement>(null)
  const zoomBy = useRef((_k: number) => {})
  zoomBy.current = k => zoom(z * k)
  useEffect(() => {
    const el = scroller.current
    const wheel = (e: WheelEvent) => (e.ctrlKey || e.metaKey) && (e.preventDefault(), zoomBy.current(Math.exp(-e.deltaY / 300)))
    el?.addEventListener('wheel', wheel, { passive: false }) // React's onWheel is passive: no preventDefault there
    return () => el?.removeEventListener('wheel', wheel)
  }, [])
  const shift = (d: NonNullable<typeof drag>) => {
    const [x0, y0] = d.from.find(([id]) => id === d.id)![1]
    return d.from.map(([id, [x, y]]): [string, [number, number]] => [id, [Math.max(0, x + d.x - x0), Math.max(0, y + d.y - y0)]])
  }
  if (drag) for (const [id, at] of shift(drag)) pos.set(id, at)
  const maxX = Math.max(0, ...[...pos.values()].map(p => p[0])) + W + 140
  const maxY = Math.max(0, ...[...pos].map(([id, p]) => p[1] + (room.get(id) ?? 0))) + H + 80
  const by = new Map(wf.blocks.map(b => [b.id, b]))
  const down = (e: PE, b: Block) => {
    if (e.button !== 0) return
    if (onMany && (e.shiftKey || e.metaKey)) {
      // in or out of the picked ones
      const now = new Set(many.length ? many : sel ? [sel] : [])
      if (now.has(b.id)) now.delete(b.id)
      else now.add(b.id)
      onMany([...now])
      return void onPick?.(now.has(b.id) ? b.id : null)
    }
    const [x, y] = pos.get(b.id)!
    const group = many.length > 1 && many.includes(b.id) ? many : [b.id]
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    setDrag({ id: b.id, dx: e.clientX / z - x, dy: e.clientY / z - y, x, y, moved: false, from: group.flatMap(id => (pos.has(id) ? [[id, pos.get(id)!] as [string, [number, number]]] : [])) })
    if (group.length === 1) onMany?.([])
    onPick?.(b.id)
  }
  const move = (e: PE) => {
    if (!drag || !onMove) return
    const [x, y] = [Math.max(0, Math.round((e.clientX / z - drag.dx) / 10) * 10), Math.max(0, Math.round((e.clientY / z - drag.dy) / 10) * 10)]
    // V12: lined up with a block it doesn't carry, as it gets there: the trackpad taps (haptic.ts)
    const lined = (v: number, i: 0 | 1) => [...pos].some(([id, p]) => p[i] === v && !drag.from.some(([f]) => f === id))
    if ((x !== drag.x && lined(x, 0)) || (y !== drag.y && lined(y, 1))) haptic('alignment')
    setDrag({ ...drag, x, y, moved: true })
  }
  const up = () => {
    if (drag?.moved) onMove?.(shift(drag))
    else if (drag && drag.from.length > 1) onMany?.([]) // a click on one of the picked ones: just it
    setDrag(null)
  }
  // a box dragged on the empty canvas picks what it touches (⇧: as well); a click there, nothing
  const at = (e: PE) => (r => [(e.clientX - r.left) / z, (e.clientY - r.top) / z])((e.currentTarget as HTMLElement).getBoundingClientRect())
  const bandDown = (e: PE) => {
    if (e.target !== e.currentTarget || e.button !== 0) return
    if (!onMany) return onPick?.(null)
    const [x, y] = at(e)
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    setBand({ x0: x, y0: y, x1: x, y1: y, add: e.shiftKey || e.metaKey })
  }
  const bandMove = (e: PE) => band && (([x, y]) => setBand({ ...band, x1: x, y1: y }))(at(e))
  const box = band && { l: Math.min(band.x0, band.x1), t: Math.min(band.y0, band.y1), r: Math.max(band.x0, band.x1), b: Math.max(band.y0, band.y1) }
  const bandUp = () => {
    if (!band || !box) return
    setBand(null)
    if (box.r - box.l < 4 && box.b - box.t < 4) return void (band.add || (onPick?.(null), onMany?.([])))
    const hit = wf.blocks.filter(b => (([x, y]) => x < box.r && x + W > box.l && y < box.b && y + H > box.t)(pos.get(b.id)!)).map(b => b.id)
    const ids = band.add ? [...new Set([...(many.length ? many : sel ? [sel] : []), ...hit])] : hit
    onMany!(ids)
    onPick?.(ids.length === 1 ? ids[0] : null)
  }
  const paths: React.ReactNode[] = []
  const labels: React.ReactNode[] = []
  for (const a of wf.blocks) {
    const ex = exitsOf(a).filter(e => e.to && by.has(e.to) && e.to !== a.id)
    ex.forEach((e, i) => {
      const [x0, y0, x1, y1, x2, y2, x3, y3] = geo(pos.get(a.id)!, pos.get(e.to!)!, i, ex.length, H + (room.get(a.id) ?? 0))
      const key = `${a.id}>${e.to}`
      const cls = lit?.live === key ? 'live' : lit?.taken.has(key) ? 'taken' : e.bad ? 'bad' : ''
      const d = `M${x0},${y0} C${x1},${y1} ${x2},${y2} ${x3},${y3}`
      paths.push(<path key={`${a.id}-${e.name}`} className={`wf-e ${cls}`} d={d} markerEnd={`url(#wf-ah${cls ? `-${cls}` : ''})`} />)
      // the way it just went, while the next block works: a dot running along it
      if (cls === 'live')
        paths.push(
          <circle key={`${a.id}-${e.name}-dot`} className="wf-run-dot" r="3.5">
            <animateMotion dur="1.3s" repeatCount="indefinite" path={d} />
          </circle>,
        )
      if (e.name !== 'next' && (ex.length > 1 || e.max || optioned(a.kind) || !!a.route))
        labels.push(
          <div key={`${a.id}-${e.name}`} className={`wf-el ${cls}`} style={{ left: (x0 + 3 * x1 + 3 * x2 + x3) / 8, top: (y0 + 3 * y1 + 3 * y2 + y3) / 8 }}>
            {(l => (l.length > 28 ? `${l.slice(0, 27)}…` : l))(e.label ?? e.name)}
          </div>,
        )
    })
  }
  return (
    <div className="wf-zoomed">
    <div
      ref={scroller}
      className="wf-scroll"
      tabIndex={onKey ? 0 : undefined}
      onPointerDownCapture={e => onKey && (e.currentTarget as HTMLElement).focus({ preventScroll: true }) /* the keyboard: Delete, ⌘A */}
      onKeyDown={e => (el => onKey?.(e, [Math.max(0, Math.round(((el.scrollLeft + el.clientWidth / 2) / z - W / 2) / 10) * 10), Math.max(0, Math.round(((el.scrollTop + el.clientHeight / 2) / z - H / 2) / 10) * 10)]))(e.currentTarget)} // the view's middle: ⏎'s block goes there
      onPointerDown={e => e.target === e.currentTarget && (onPick?.(null), onMany?.([]))}
      onDragOver={e => onDrop && e.dataTransfer.types.includes(DRAG) && (e.preventDefault(), (e.dataTransfer.dropEffect = 'copy'))}
      onDrop={e => {
        const raw = onDrop && e.dataTransfer.getData(DRAG)
        if (!raw) return
        e.preventDefault()
        const { kind, more } = JSON.parse(raw) as { kind: BlockKind; more?: Partial<Block> }
        const r = e.currentTarget.querySelector('.wf-canvas')!.getBoundingClientRect() // scrolled with it: canvas coordinates
        const snap = (v: number) => Math.max(0, Math.round(v / 10) * 10)
        onDrop!(kind, more, [snap((e.clientX - r.left) / z - W / 2), snap((e.clientY - r.top) / z - H / 2)])
      }}
    >
      <div className="wf-canvas" style={{ width: maxX, height: maxY, zoom: z }} onPointerDown={bandDown} onPointerMove={bandMove} onPointerUp={bandUp} onPointerCancel={() => setBand(null)}>
        <svg width={maxX} height={maxY}>
          <defs>
            {['', '-bad', '-taken', '-live'].map(s => (
              <marker key={s} id={`wf-ah${s}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path className={`wf-ah ${s.slice(1)}`} d="M0,1 L10,5 L0,9 z" />
              </marker>
            ))}
          </defs>
          {paths}
        </svg>
        {labels}
        {box && <div className="wf-band" style={{ left: box.l, top: box.t, width: box.r - box.l, height: box.b - box.t }} />}
        {wf.blocks.map(b => {
          const [x, y] = pos.get(b.id)!
          const st = lit?.state[b.id]
          const n = lit?.visits[b.id] ?? 0
          return (
            <div
              key={b.id}
              className={`wf-node ${b.kind === 'start' || b.kind === 'end' ? 'pill' : ''} ${sel === b.id || many.includes(b.id) ? 'sel' : ''} ${drag?.from.some(([id]) => id === b.id) ? 'dragging' : ''} ${doomed === b.id ? 'doomed' : ''}`}
              style={{ left: x, top: y, ['--kc' as string]: `var(--tc-${KIND_COLOR[b.kind]})` }}
              data-kind={b.kind}
              data-state={st}
              data-skipped={lit?.skipped?.has(b.id) || undefined}
              data-open={room.has(b.id) || undefined}
              onPointerDown={e => down(e, b)}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={() => setDrag(null)}
              onContextMenu={onMenu && (e => (many.includes(b.id) || (onPick?.(b.id), onMany?.([])), onMenu(e, b.id)))}
            >
              <div className="k">
                <i />
                {BLOCK_NAMES[b.kind]}
                {b.kind !== 'start' && b.name && b.name !== b.id && <code className="wf-id">{b.id}</code>}
              </div>
              <div className="t">{blockName(b)}</div>
              <div className="s">{subOf(b, wf)}</div>
              {b.kind === 'each' && (
                // a frame around its body: the item's variable in its head, the blocks it runs for each, in order
                <div className="wf-kids wf-each" aria-label={`For each {{${b.as || 'item'}}}`}>
                  <div className="wf-each-head">
                    for each <code>{`{{${b.as || 'item'}}}`}</code>
                  </div>
                  {(b.children ?? []).map((c, i) => (
                    <div key={c.id} className="wf-kid" data-state={lit?.state[c.id]} style={{ ['--kc' as string]: `var(--tc-${KIND_COLOR[c.kind] ?? 'gray'})` }}>
                      <b>
                        {i + 1}. {blockName(c)}
                      </b>
                      <span>{subOf(c, wf)}</span>
                    </div>
                  ))}
                </div>
              )}
              {b.kind === 'parallel' && (
                <div className="wf-kids">
                  {(b.children ?? []).map(c => (
                    <div key={c.id} className="wf-kid" data-state={lit?.kids?.[c.id] && (BAD_EXITS.includes(lit.kids[c.id]) ? 'failed' : 'done')} style={{ ['--kc' as string]: `var(--tc-${KIND_COLOR[c.kind] ?? 'gray'})` }}>
                      <b>{blockName(c)}</b>
                      <span>{subOf(c, wf)}</span>
                    </div>
                  ))}
                </div>
              )}
              {b.kind === 'call' && b.workflow && !lit?.steps?.[b.id] && (l => (l ? <button type="button" className="link wf-call-open" onPointerDown={e => e.stopPropagation()} onClick={l.open}>{l.name} ›</button> : <div className="s">{b.workflow}?</div>))(onCall?.(b.workflow))}
              {b.kind === 'call' && lit?.steps?.[b.id] && (
                <>
                  <button type="button" className="link wf-call-open wf-steps-open" aria-expanded={opened.includes(b.id)} onPointerDown={e => e.stopPropagation()} onClick={() => setOpened(o => (o.includes(b.id) ? o.filter(x => x !== b.id) : [...o, b.id]))}>
                    {b.workflow} · {lit.steps[b.id].length} steps <Icon name={opened.includes(b.id) ? 'chevronUp' : 'chevron'} size={11} />
                  </button>
                  {opened.includes(b.id) && <CallSteps steps={lit.steps} call={b.id} sel={sel} brk={brk} onPick={onPick} />}
                </>
              )}
              {(b.max || n > 1) && <span className="tries">{b.max ? `${n}/${b.max.n}` : `×${n}`}</span>}
              {lit?.took?.[b.id] && <span className="wf-took">{lit.took[b.id]}</span>}
              {brk && b.kind !== 'start' && (
                <button type="button" className={`wf-brk ${brk.on.includes(b.id) ? 'on' : ''}`} aria-pressed={brk.on.includes(b.id)} aria-label={`Breakpoint before ${blockName(b)}`} data-tip={brk.on.includes(b.id) ? 'Breakpoint: the run pauses before this block. A click takes it off' : 'A breakpoint: the run pauses before this block'} onPointerDown={e => e.stopPropagation()} onClick={e => (e.stopPropagation(), brk.toggle(b.id))} />
              )}
              {st && <span className="badge">{st === 'running' ? <span className="wf-gear"><Icon name="gear" size={16} /></span> : { waiting: '?', done: '✓', failed: '✕' }[st]}</span>}
            </div>
          )
        })}
      </div>
    </div>
      <div className="wf-zoom" role="group" aria-label="Zoom">
        <button type="button" aria-label="Zoom out" disabled={z <= ZOOM_MIN} onClick={() => zoom(Math.round(z * 10 - 1) / 10)}>
          −
        </button>
        <button type="button" data-tip="Back to 100%" onClick={() => zoom(1)}>
          {Math.round(z * 100)}%
        </button>
        <button type="button" aria-label="Zoom in" disabled={z >= ZOOM_MAX} onClick={() => zoom(Math.round(z * 10 + 1) / 10)}>
          +
        </button>
        <button type="button" data-tip="Every block in view" onClick={() => scroller.current && zoom(Math.min(scroller.current.clientWidth / maxX, scroller.current.clientHeight / maxY))}>
          Fit
        </button>
      </div>
    </div>
  )
}

// ---------- the editor: canvas and inspector, or the file

// W10: Share…: what was changed to make it clean, then Save file (a download) or Copy
function ShareSheet({ s, toast, onClose }: { s: { name: string; id: string; text: string; changes: string[] }; toast: (t: string) => void; onClose: () => void }) {
  const save = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([s.text], { type: 'text/markdown' }))
    a.download = `${s.id}.md`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <Modal title={`Share · ${s.name}`} onClose={onClose} sheet>
      <div className="wf-make">
        {s.changes.length ? (
          <>
            <p className="wf-hint">Changed so it works on another Mac; whoever imports it fills these in:</p>
            <ul className="muted small">
              {s.changes.map(c => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </>
        ) : (
          <p className="wf-hint">Nothing of this Mac's in it: it goes as it is.</p>
        )}
        <div className="wf-start-foot">
          <button type="button" className="btn" onClick={() => void navigator.clipboard.writeText(s.text).then(() => toast('Copied'))}>
            <Icon name="copy" /> Copy
          </button>
          <button type="button" className="btn primary" onClick={save}>
            <Icon name="download" /> Save file
          </button>
        </div>
      </div>
    </Modal>
  )
}
// W10: Import…: paste it or choose its file; read (what it would do, its inputs) before anything is saved; a project and
// a profile from pickers; saved as yours, off
function ImportSheet({ api, projects, presets, onClose, onDone }: { api: WorkflowsApi; projects: Project[]; presets: Preset[]; onClose: () => void; onDone: (w: WorkflowItem) => void }) {
  const [text, setText] = useState('')
  const [look, setLook] = useState<{ name: string; inputs: PortableInput[]; summary: string[]; problems: string[] } | null>(null)
  const [vals, setVals] = useState<Record<string, string>>({})
  const [err, setErr] = useState('')
  // read once it's all there (Read it, or a file chosen): not as it's typed, where a first line would already parse
  const read = (t: string) => (setText(t), setErr(''), t.trim() && void api.call<NonNullable<typeof look>>('flowImport', { text: t }).then(setLook, e => setErr((e as Error).message)))
  const set = (k: string, v: string) => setVals(o => ({ ...o, [k]: v }))
  const pick = (i: PortableInput, v: string) => {
    set(i.name, v)
    const root = look?.inputs.find(x => x.kind === 'root')
    const p = projects.find(x => x.id === v)
    if (i.kind === 'project' && root && p && !vals[root.name]) set(root.name, p.path) // its folder, from the project picked
  }
  const ready = !!look && look.inputs.every(i => vals[i.name]?.trim())
  const save = () => void api.call<WorkflowItem>('flowImportSave', { text, inputs: vals }).then(onDone, e => setErr((e as Error).message))
  return (
    <Modal title="Import a workflow" onClose={onClose} wide sheet>
      <div className="wf-make">
        {!look ? (
          <label className="wf-field">
            <span>Paste it, or choose its file</span>
            <textarea autoFocus rows={8} value={text} placeholder="# A workflow…" onChange={e => (setText(e.target.value), setErr(''))} />
            <input type="file" accept=".md,text/markdown,text/plain" onChange={e => void e.target.files?.[0]?.text().then(read)} />
          </label>
        ) : (
          <>
            <b>{look.name}</b>
            <p className="wf-hint">What it does (nothing runs until you start it, and it's saved off):</p>
            <ul className="muted small">
              {look.summary.map(l => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            {look.inputs.map(i => (
              <label key={i.name} className="wf-field">
                <span>
                  {`{{${i.name}}}`} · {i.kind === 'project' ? 'a project' : i.kind === 'profile' ? `a ${i.agent ?? 'agent'} profile` : i.kind === 'root' ? "the project's folder" : i.kind === 'home' ? 'your home folder' : `a secret: ${i.what ?? 'token'}`}
                </span>
                {i.kind === 'project' ? (
                  <select value={vals[i.name] ?? ''} onChange={e => pick(i, e.target.value)}>
                    <option value="">Pick one…</option>
                    {projects.filter(p => !p.kind).map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                ) : i.kind === 'profile' ? (
                  <select value={vals[i.name] ?? ''} onChange={e => set(i.name, e.target.value)}>
                    <option value="">Pick one…</option>
                    {presets.filter(p => !i.agent || p.agent === i.agent).map(p => (
                      <option key={p.name} value={p.name}>{p.name}</option>
                    ))}
                  </select>
                ) : (
                  <input type={i.kind === 'secret' ? 'password' : 'text'} value={vals[i.name] ?? ''} placeholder={i.kind === 'root' ? '/Users/you/code/app' : i.kind === 'home' ? '/Users/you' : ''} onChange={e => set(i.name, e.target.value)} />
                )}
              </label>
            ))}
            {look.problems.length > 0 && <p className="wf-hint">Its problems, as Laki checks it: {look.problems.slice(0, 3).join('; ')}</p>}
          </>
        )}
        {err && <p className="field-err">{err}</p>}
        <div className="wf-start-foot">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          {look ? (
            <button type="button" className="btn primary" disabled={!ready} onClick={save}>
              Import it, off
            </button>
          ) : (
            <button type="button" className="btn primary" disabled={!text.trim()} onClick={() => read(text)}>
              Read it
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}

function Editor({ item, block, all = [], onOpenFlow, projects, presets, actions, exts, bots, api, runs, onSaved, onRemove, onRun, onSim, onOpenRun, onCopy, onTurnOn, onUse }: { block?: string; all?: WorkflowItem[]; onOpenFlow?: (w: WorkflowItem) => void; item: WorkflowItem; projects: Project[]; presets: Preset[]; actions: RunAction[]; exts: Ext[]; bots?: string[]; api: WorkflowsApi; runs: FlowView[]; onSaved: (w: WorkflowItem) => void; onRemove: () => void; onRun: () => void; onSim: () => void; onOpenRun: (id: string) => void; onCopy: () => void; onTurnOn: () => void; onUse: () => void }) {
  const ro = item.source === 'builtin' // a template: looked at here, changed in a copy (Use this…)
  const [text, setText] = useState(drafts.get(keyOf(item)) ?? item.text)
  const [mode, setMode] = useState<'canvas' | 'file'>('canvas')
  const [pick, setPick] = useState<string | null>(null)
  // U160: from a run that stopped at it: that block picked and in sight, once
  useEffect(() => {
    if (!block) return
    setPick(block)
    setMode('canvas')
    const f = requestAnimationFrame(() => document.querySelector('.wf-node.sel')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }))
    return () => cancelAnimationFrame(f)
  }, [block])
  const [many, setMany] = useState<string[]>([]) // blocks picked together (Canvas)
  const [menu, openMenu] = useMenu()
  const [hist, setHist] = useState(false) // History…
  const [bp, setBp] = useState(() => breaks.get(keyOf(item)) ?? []) // its breakpoints: the next Start's
  const brk: Brk = { on: bp, toggle: id => setBp(l => (n => (breaks.set(keyOf(item), n), n))(l.includes(id) ? l.filter(x => x !== id) : [...l, id])) }
  const parsed = useMemo(() => parse(text, item.id), [text])
  const wf = parsed.workflow
  // its call blocks' workflows: the same source's (yours, or its project's), this one as it is here
  const mates = all.filter(w => w.source === item.source && (w.source !== 'project' || w.project === item.project) && w.id !== item.id)
  const flowOf = (ref: string) => [{ ...item, ...wf }, ...mates].find(w => w.id === ref || w.name.toLowerCase() === ref.toLowerCase())
  const calls: Calls = { find: ref => (w => w && { workflow: w, problems: w === mates.find(x => x.id === w.id) ? w.problems : [], untrusted: w.untrusted })(flowOf(ref)), untrusted: item.untrusted }
  const problems = [...parsed.problems, ...check(wf, calls)]
  const callLink: CallLink = ref => (w => w && { name: w.name, open: () => (w.id === item.id ? undefined : onOpenFlow?.(w)) })(flowOf(ref))
  const tips = problems.length ? [] : hints(wf, presets) // W1: runs as it is, said
  const dirty = text !== item.text
  const [doomed, setDoomed] = useState<string | null>(null) // the block its trash is under the pointer: red on the canvas
  useEffect(() => setDoomed(null), [pick]) // another block's panel: not that one
  // the file changed under it (Laki AI, an agent, the CLI): taken when it wasn't changed here, or when Laki AI wrote it
  // (it was shown this draft as it was asked)
  const seen = useRef(item.text)
  // ⌘Z: the file before each change on the canvas or in the inspector, a Discard or a file taken from disk (the last 50);
  // U74: ⌘⇧Z the one undone (a new change drops those)
  const past = useRef(undoNew<string>())
  const [, setUndone] = useState(0) // the bar's two buttons follow it
  const replace = (next: string) => !ro && next !== text && ((past.current = undoPush(past.current, text)), setUndone(n => n + 1), setText(next))
  useEffect(() => {
    if (item.text === seen.current) return
    const was = seen.current
    seen.current = item.text
    if (text === was || item.byAgent) replace(item.text)
  }, [item.text])
  // what Laki AI's chat is told as you ask: this workflow, as the editor has it
  useEffect(() => {
    pageNow.workflow = () =>
      `the workflow "${wf.name}" open in its editor (id ${item.id}, source ${item.source}${item.project ? `, project ${item.project}` : ''}${dirty ? ', with changes not saved yet' : ''}). To change it, write the whole file back with laki_workflow_write, the same id and project. Its file as the editor shows it now:\n<workflow>\n${text.slice(0, 6000)}${text.length > 6000 ? '\n… (cut: laki_workflows with its id has all of it)' : ''}\n</workflow>`
    return () => void (pageNow.workflow = undefined)
  })
  useEffect(() => void (dirty ? drafts.set(keyOf(item), text, seen.current) : drafts.delete(keyOf(item))), [text, item.text])
  const edit = (f: (w: Workflow) => void) => {
    const w: Workflow = JSON.parse(JSON.stringify(wf))
    f(w)
    replace(toFile(w))
  }
  // blocks out (never the start): the picked one, or the ones picked together
  const remove = (ids: string[]) => {
    if (ro) return
    const out = ids.filter(id => wf.blocks.some(b => b.id === id && b.kind !== 'start'))
    if (!out.length) return
    edit(w => out.forEach(id => dropBlock(w, id)))
    setPick(null)
    setMany([])
    api.toast(`${out.length === 1 ? 'Deleted a block' : `Deleted ${out.length} blocks`} · ⌘Z brings ${out.length === 1 ? 'it' : 'them'} back`)
  }
  const picked = many.length > 1 ? many : pick ? [pick] : []
  // the canvas's keys: Delete or ⌫ deletes what's picked, ⌘A picks every block, Esc none; U71: the arrows move what's
  // picked 10 px (⇧: 50), ⏎ the block list, the one chosen added at the middle of the view (Canvas' at)
  const onKey = (e: React.KeyboardEvent, at?: [number, number]) => {
    if (e.target !== e.currentTarget) return
    const moves = !ro && nudge(placed(wf.blocks), picked, e.key, e.shiftKey)
    if (moves) e.preventDefault(), edit(w => moves.forEach(([id, p]) => (b => b && (b.at = p))(w.blocks.find(b => b.id === id))))
    else if (e.key === 'Enter' && at && !ro) e.preventDefault(), openMenu(e.currentTarget.getBoundingClientRect(), addItems(at))
    else if ((e.key === 'Delete' || e.key === 'Backspace') && picked.length) e.preventDefault(), remove(picked)
    else if (e.metaKey && e.key === 'a') e.preventDefault(), setMany(wf.blocks.map(b => b.id)), setPick(null)
    else if (e.key === 'Escape' && picked.length) e.preventDefault(), setMany([]), setPick(null)
  }
  const save = () => ro ? undefined : api.call<WorkflowItem>('flowSave', { id: item.id, source: item.source, project: item.project, text }).then(onSaved, e => api.toast((e as Error).message))
  // a repo's (.laki/workflows) not allowed as it is: the file, then Allow (or Save it here: you've read it)
  // the sheet: what changed since you allowed it (flowTrustDiff), commands and agents' prompts in the warn color; an
  // older daemon's: the file in a plain dialog, as before
  const [sheet, setSheet] = useState<{ was?: string; now: string } | null>(null)
  const allow = () => api.call<WorkflowItem>('flowTrust', { id: item.id, project: item.project, text: item.text }).then(onSaved, e => api.toast((e as Error).message))
  const trust = async () => {
    const got = await api.call<{ was?: string; now: string }>('flowTrustDiff', { id: item.id, source: 'project', project: item.project }).catch(() => null)
    if (got && got.now === item.text) return setSheet(got)
    const say = `Events, schedules and agents start it only once you allow it as it is (an edit asks again). Its commands, webhooks and agents run on this Mac.\n\n${item.text}`
    if ((await choose(`Allow ${item.name}?`, say, [{ label: 'Not now' }, { label: 'Allow this workflow', primary: true }])) === 1) allow()
  }
  const trustSheet = sheet && (
    <Modal title={`Allow ${item.name}?`} onClose={() => setSheet(null)} wide sheet>
      {(t => (
        <div className="flow-trust">
          <p className="muted small">Events, schedules and agents start it only once you allow it as it is (an edit asks again). Its commands, webhooks and agents run on this Mac.</p>
          <p className={t.cmds || t.prompts || t.limits ? 'warn small' : 'small'}>
            {sheet.was === undefined ? 'First time: read it all.' : trustSays(t) || 'No command, agent prompt, permission or budget changed.'}
          </p>
          <div className="sp-diff flow-trust-diff">
            <DiffRows fd={{ lines: t.lines, hunks: [] }} split={false} cls={l => lineClass(l) + ((l as TrustLine).risky ? ' risky' : '')} row={() => ({})} head={() => null} />
          </div>
          <div className="row end">
            <button type="button" onClick={() => setSheet(null)}>Not now</button>
            <button type="button" className="primary" onClick={() => (setSheet(null), allow())}>Allow this workflow</button>
          </div>
        </div>
      ))(trustLines(sheet.was, sheet.now))}
    </Modal>
  )
  // ⌘S saves
  const saveRef = useRef(save)
  saveRef.current = save
  // ⌘Z and ⌘⇧Z, outside a box being typed in (its own undo): the change before, the one after
  const undoRef = useRef((_redo: boolean) => {})
  undoRef.current = redo => {
    const r = (redo ? undoRedo : undoBack)(past.current, text)
    if (r) (past.current = r[0]), setUndone(n => n + 1), setText(r[1]), setPick(null), setMany([])
  }
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.metaKey && e.key === 's') return void (e.preventDefault(), saveRef.current())
      const field = (document.activeElement as HTMLElement | null)?.closest('input, textarea, select, [contenteditable]')
      if (e.metaKey && e.key.toLowerCase() === 'z' && !field) e.preventDefault(), undoRef.current(e.shiftKey)
    }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [])
  // at: where it was dropped on the canvas (none: below the block it comes after, the blocks under it moved down)
  // the add-block menu: Enter on the canvas (at: where), and W33's + Block where the palette is hidden (a phone): after the picked one
  const addItems = (at?: [number, number]): MenuItem[] => picks(actions, presets, bots).flatMap(g => [{ head: g.head } as MenuItem, ...g.items.map(p => ({ label: p.label, run: () => addBlock(p.kind, p.more, pick, at) }))])
  const addBlock = (kind: BlockKind, more: Partial<Block> = {}, after = pick, at?: [number, number]) =>
    edit(w => {
      if (w.blocks.length >= MAX_BLOCKS) return
      const id = freeId(w, kind)
      const from = w.blocks.find(b => b.id === after) ?? w.blocks.at(-1)
      const pos = placed(w.blocks)
      const [fx, fy] = from ? pos.get(from.id)! : [70, 20]
      const b: Block = { id, kind, ...JSON.parse(JSON.stringify(NEW_BLOCK[kind])), ...more, at: at ?? [fx, fy + 90] }
      ;(b.children ?? []).forEach((c, i, kids) => (c.id = freeId({ ...w, blocks: [...w.blocks, { ...b, children: kids.slice(0, i) }] }, c.id))) // a second Checks: lint2, test2 (the first: lint, test)
      // {{prev}} in its defaults: what the block before gives (an agent's or AI call's answer, a command's output), else the task
      const give = from?.kind === 'agent' || from?.kind === 'llm' || from?.kind === 'bot' ? 'answer' : from?.kind === 'run' || from?.kind === 'webhook' || from?.kind === 'wait' ? 'output' : ''
      const prev = give ? `{{steps.${from!.id}.${give}}}` : '{{task}}'
      for (const k of ['text', 'title', 'items'] as const) if (b[k]) b[k] = b[k]!.split('{{prev}}').join(prev)
      // between the picked block and where its first good exit went (one with options or routes: you link it)
      if (from && !optioned(from.kind) && !routesOf(from) && from.kind !== 'end') {
        const e = EXITS[from.kind].find(x => !BAD_EXITS.includes(x)) ?? EXITS[from.kind][0]
        const was = from.to?.[e]
        from.to = { ...from.to, [e]: id }
        if (was && !optioned(kind) && kind !== 'end') b.to = { [EXITS[kind][0]]: was }
        if (!at) for (const o of w.blocks) if (o !== from && o.at && o.at[1] > fy && Math.abs(o.at[0] - fx) < W) o.at = [o.at[0], o.at[1] + 90] // room below
      }
      w.blocks.push(b)
      setPick(id)
    })
  // a block's right click on the canvas: a block after it, a copy of it, out with it
  const blockActions = (id: string): MenuItem[] => {
    const b = wf.blocks.find(x => x.id === id)
    if (!b) return []
    const full = wf.blocks.length >= MAX_BLOCKS
    return [
      { head: blockName(b) },
      b.kind !== 'end' && !full ? { label: 'Add a block after it', icon: 'plus', items: blockMenu(`After ${blockName(b)}`, actions, presets, (k, more) => addBlock(k, more, id), bots) } : null,
      b.kind !== 'start' && !full
        ? {
            label: 'Duplicate',
            icon: 'copy',
            run: () =>
              edit(w => {
                const x: Block = JSON.parse(JSON.stringify(w.blocks.find(y => y.id === id)!))
                const pos = placed(w.blocks)
                const [bx, by] = pos.get(id)!
                let ax = bx + W + 40 // beside it, past any block there
                while ([...pos.values()].some(([px, py]) => Math.abs(px - ax) < W && Math.abs(py - by) < H)) ax += W + 40
                const b: Block = { ...x, id: freeId(w, id.replace(/\d+$/, '') || x.kind), name: x.name && `${x.name} (copy)`, at: [ax, by] }
                ;(b.children ?? []).forEach((c, i, kids) => (c.id = freeId({ ...w, blocks: [...w.blocks, { ...b, children: kids.slice(0, i) }] }, c.id.replace(/\d+$/, '') || c.kind))) // a parallel's or a for-each's blocks: ids of their own (a file's are unique)
                w.blocks.push(b)
                setPick(w.blocks.at(-1)!.id)
              }),
          }
        : null,
      b.kind !== 'start' ? (many.length > 1 && many.includes(id) ? { label: `Delete these ${many.length}`, icon: 'trash', danger: true, run: () => remove(many) } : { label: 'Delete', icon: 'trash', danger: true, run: () => remove([id]) }) : null,
    ]
  }
  const where = (
    <span className="wf-facts">
      <select value={wf.where} onChange={e => edit(w => void (w.where = e.target.value as Workflow['where']))} data-tip="Where each run works">
        {Object.entries(WHERES).map(([k, v]) => (
          <option key={k} value={k}>{v}</option>
        ))}
      </select>
      <select value={wf.session} onChange={e => edit(w => void (w.session = e.target.value as Workflow['session']))} data-tip="Its agents' sessions">
        {Object.entries(SESSIONS).map(([k, v]) => (
          <option key={k} value={k}>{v}</option>
        ))}
      </select>
    </span>
  )
  return (
    <div className="wf-editor" data-own-undo={ro ? undefined : '' /* its ⌘Z, above: never keydown.ts' */}>
      <div className="wf-head">
        <div className="wf-title">
          <b>{wf.name}</b>
          <span className="wf-src">{item.source === 'yours' ? 'yours' : ro ? 'a template that comes with Laki' : `${projects.find(p => p.id === item.project)?.name ?? item.project} · .laki/workflows/${item.id}.md`}</span>
          {wf.desc && <span className="wf-desc">{wf.desc}</span>}
          {ro && <span className="wf-agent">A template: Use this… copies it into yours or a project's, where you change it and run it{wf.on ? <>; the copy starts on <code>{wf.on}</code></> : ''}</span>}
          <Restored id={keyOf(item)} file={item.text} text={text} onDiscard={() => replace(item.text)} />
          {item.byAgent && <span className="wf-agent">An agent wrote it: read it, then Save it. Until then only Start here runs it (no schedule, event or agent)</span>}
          {item.untrusted && !item.byAgent && (
            <span className="wf-agent">
              {item.changed ? 'Changed since you allowed it' : 'From this repo'}: {wf.on ? <>starts on <code>{wf.on}</code> {item.changed && 'again '}once you allow it; until then only Start here runs it</> : 'only Start here runs it (no schedule, event or agent) until you allow it'}. <button className="link" onClick={trust}>Allow…</button>
            </span>
          )}
        </div>
        <span className="grow" />
        {!ro && <IconButton icon="undo" title="Undo (⌘Z)" disabled={!past.current.past.length} onClick={() => undoRef.current(false)} />}
        {!ro && <IconButton icon="redo" title="Redo (⌘⇧Z)" disabled={!past.current.future.length} onClick={() => undoRef.current(true)} />}
        <div className="seg">
          <button className={mode === 'canvas' ? 'on' : ''} onClick={() => setMode('canvas')}>Blocks</button>
          <button className={mode === 'file' ? 'on' : ''} onClick={() => setMode('file')}>File</button>
        </div>
        {ro ? (
          <button className="btn primary" onClick={onUse} data-tip="A copy of it, yours or a project's: change it and run it there">
            Use this…
          </button>
        ) : (
          <>
        {dirty && (
          <button className="btn" onClick={() => replace(item.text)} data-tip="Back to the saved file (⌘Z: your changes again)">
            Discard
          </button>
        )}
        <button className="btn" disabled={!dirty && !item.byAgent && !item.untrusted} onClick={save} data-tip={item.byAgent ? 'An agent wrote it: saving it here says you read it, and lets schedules, events and agents run it' : item.untrusted ? "From this repo: saving it here says you read it, and lets schedules, events and agents run it" : '⌘S'}>{dirty || item.byAgent || item.untrusted ? 'Save' : 'Saved'}</button>
        {runs.length > 0 && (
          <button className="btn" onClick={() => onOpenRun(runs[0].id)} data-tip-card data-tip={runs.map(r => `${r.task || r.name}: ${statusWords(r)}`).join('\n')}>
            <span className="wf-dot" /> {runs.length} running
          </button>
        )}
        {api.ai && <IconButton icon="ai" title="Change it with Laki AI: its chat knows this workflow" onClick={() => api.ai!()} />}
        <IconButton
          icon="more"
          title="More: copy, history, delete"
          onClick={e =>
            openMenu(e, [
              { label: 'Make a copy', icon: 'copy', run: onCopy },
              { label: 'History…', sub: 'Earlier versions: each save keeps the one before', icon: 'clock', run: () => setHist(true) },
              null,
              { label: 'Delete this workflow', icon: 'trash', danger: true, run: onRemove },
            ])
          }
        />
        <button className="btn" disabled={problems.length > 0 || dirty} onClick={onSim} data-tip={problems[0] ?? (dirty ? 'Save it first' : 'Walk its blocks with nothing run: you pick each way, or replay a run of it')}>
          <Icon name="flow" size={12} /> Simulate
        </button>
        <button className="btn primary" disabled={problems.length > 0 || dirty} onClick={onRun} data-tip={problems[0] ?? (dirty ? 'Save it first' : 'Start a run')}>
          <Icon name="run" size={12} /> Run
        </button>
          </>
        )}
      </div>
      <div className="wf-bar">
        <fieldset className="wf-ro" disabled={ro}>{where}</fieldset>
        {problems.length > 0 && (
          <span className="wf-problems" data-tip={problems.join('\n')}>
            {problems.length === 1 ? problems[0] : `${problems[0]} · ${problems.length - 1} more`}
          </span>
        )}
        {tips.length > 0 && (
          <span className="wf-hint" data-tip={tips.join('\n')}>
            {tips.length === 1 ? tips[0] : `${tips[0]} · ${tips.length - 1} more`}
          </span>
        )}
      </div>
      {mode === 'canvas' ? (
        <div className="wf-split">
          {!ro && <Palette wf={wf} actions={actions} presets={presets} bots={bots} full={wf.blocks.length >= MAX_BLOCKS} pick={pick} onAdd={(k, more) => addBlock(k, more)} toast={api.toast} edit={edit} api={api} />}
          {!ro && (
            <button type="button" className="wf-add-block small" disabled={wf.blocks.length >= MAX_BLOCKS} data-tip={wf.blocks.length >= MAX_BLOCKS ? `${MAX_BLOCKS} blocks at most` : 'Add a block after the picked one'} onClick={e => openMenu(e.currentTarget.getBoundingClientRect(), addItems())}>
              <Icon name="plus" size={12} /> Block
            </button>
          )}
          <Canvas wf={wf} brk={ro ? undefined : brk} onCall={callLink} sel={pick} many={many} onPick={setPick} onMany={setMany} onKey={onKey} onMove={moves => edit(w => moves.forEach(([id, at]) => (b => b && (b.at = at))(w.blocks.find(b => b.id === id))))} onMenu={(e, id) => openMenu(e, blockActions(id))} onDrop={(k, more, at) => addBlock(k, more, pick, at)} doomed={doomed} />
          {many.length > 1 ? (
            <div className="wf-insp">
              <div className="wf-insp-head">
                <b>{many.length} blocks picked</b>
              </div>
              <p className="wf-hint">Drag one to move them all. ⇧-click adds or takes out one; a box dragged on the canvas picks what it touches.</p>
              {many.some(id => wf.blocks.some(b => b.id === id && b.kind !== 'start')) && (
                <button className="btn danger" onClick={() => remove(many)}>
                  <Icon name="trash" size={12} /> Delete them <kbd>⌫</kbd>
                </button>
              )}
              <p className="wf-hint">⌘Z brings back what you deleted; Discard goes back to the saved file.</p>
            </div>
          ) : (
            <fieldset className="wf-ro" disabled={ro}>
              <Inspector wf={wf} flows={mates} onCall={callLink} id={pick} presets={presets} actions={actions} exts={exts} edit={edit} onPick={setPick} api={api} project={item.project} onDoom={setDoomed} stats={item.stats} onTurnOn={onTurnOn} events={item.events} onOpenRun={onOpenRun} />
            </fieldset>
          )}
        </div>
      ) : (
        <div className="wf-file">
          <FileEdit text={text} onText={ro ? () => {} : setText} />
          <details className="wf-format">
            <summary>The format</summary>
            <Markdown src={FORMAT_HELP} />
          </details>
        </div>
      )}
      {menu}
      {hist && <HistoryDialog item={item} dirty={dirty} api={api} onClose={() => setHist(false)} onBack={w => (replace(w.text), onSaved(w))} />}
      {trustSheet}
    </div>
  )
}

const KIND_SAYS: Record<BlockKind, string> = {
  start: 'Where it begins',
  agent: 'A prompt to an agent; waits for its turn to end',
  run: 'A shell command: ok or fail by its exit code',
  llm: 'One call to a model on OpenRouter: a prompt in, an answer out',
  bot: 'A question to one of your bots: its answer back',
  webhook: 'An HTTP request to another system: its response back',
  decide: 'Typed questions to a decision model: probabilities, not text',
  popup: 'A window in Laki with a result: HTML or Markdown',
  choice: 'Yes or no, by what a block said (if / else)',
  case: 'Many ways: the first branch that holds (if / elsif / else)',
  ask: 'A question with buttons, for you',
  action: 'Open a PR, approve, merge, dev server, archive',
  wait: 'Until its PR’s checks pass or fail',
  save: 'Text, a file or a link, into the workspace’s Artifacts',
  extension: 'Fetch one of your extensions now: its data as variables',
  parallel: 'Agents, commands, AI calls or webhooks at once: every one ok, or the first',
  each: 'Its blocks once per item of a list, in order',
  call: 'Another workflow, inside this run: its outputs back',
  end: 'Done, stopped or failed',
}
// an id no block has: the kind's name, else with a number (agent2)
export function freeId(w: Workflow, base: string) {
  const ids = new Set(w.blocks.flatMap(b => [b.id, ...(b.children ?? []).map(c => c.id)])) // a parallel's children's too
  let id = base
  for (let n = 2; ids.has(id); n++) id = `${base.slice(0, 38)}${n}` // ID's 41 at most
  return id
}
// a block out, and every way to it (exits, options, a max's) with it: they go nowhere now; a session on it: the run's
export function dropBlock(w: Workflow, id: string) {
  w.blocks = w.blocks.filter(x => x.id !== id)
  for (const o of w.blocks) {
    for (const [k, v] of Object.entries(o.to ?? {})) if (v === id) delete o.to![k]
    for (const opt of o.options ?? []) if (opt.to === id) delete opt.to
    if (o.max?.to === id) delete o.max.to
    if (o.session === id) delete o.session // its tab: the run's again
  }
}
export const NEW_BLOCK: Record<BlockKind, Partial<Block>> = {
  start: { input: 'task' },
  agent: { name: 'Agent', agent: 'claude', text: '{{task}}' },
  run: { name: 'Tests', cmd: 'npm test', restart: 'again' },
  bot: { name: 'Ask a bot', bot: '', text: 'Look at this:\n\n{{prev}}' },
  llm: { name: 'Sum it up', text: 'Sum up this work in three lines, and give it a title:\n\n{{prev}}', out: ['title', 'summary'] },
  decide: {
    name: 'Triage',
    model: DECIDE_MODELS[0].id,
    text: '{"input": {{prev}}}',
    qs: [{ name: 'urgent', type: 'yes/no', ask: 'Does any of these messages need me today?', opts: [{ label: 'yes', text: 'someone is blocked, a deadline today, an outage' }, { label: 'no', text: 'FYI, chatter, newsletters' }] }],
  },
  popup: { name: 'Show the result', title: 'Done: {{task}}', text: '{{prev}}' },
  webhook: { name: 'Post it', url: 'https://example.com/hook', text: '{"task": "{{task}}", "text": "{{prev}}"}' },
  choice: { name: 'If', of: 'answer', test: 'contains', value: 'yes', options: [{ label: 'Yes' }, { label: 'No' }] },
  case: { name: 'Case', of: 'answer', options: [{ label: 'equals "only_specs"' }, { label: 'contains "fix"' }, { label: 'else' }] },
  ask: { name: 'Ask you', question: 'Go on?', options: [{ label: 'Yes' }, { label: 'Stop' }] },
  action: { name: 'Open a PR', action: 'ship', text: '{{task}}' },
  wait: { name: 'CI checks', for: 'checks' },
  save: { name: 'Save', file: 'notes.md', text: '{{prev}}' },
  extension: { name: 'Extension', extension: '' },
  parallel: { name: 'Checks', children: [{ id: 'lint', kind: 'run', cmd: 'npm run lint', restart: 'again' }, { id: 'test', kind: 'run', cmd: 'npm test', restart: 'again' }] },
  each: { name: 'Each file', items: '{{prev}}', children: [{ id: 'one', kind: 'agent', agent: 'claude', text: 'Look at {{item}}' }] },
  call: { name: 'Run workflow', workflow: '', with: { task: '{{task}}' } },
  end: { name: 'Done', result: 'success' },
}
// what a workflow can add, in groups: each kind, an agent action (Run ▾'s) as an agent block, and the three ways to keep
// something (the sidebar's tiles and a block's Add a block after it)
export type Pick = { label: string; sub?: string; pill?: string; kind: BlockKind; more?: Partial<Block> }
export function picks(actions: RunAction[], presets: Preset[], bots?: string[]): { head: string; items: Pick[] }[] {
  const one = (k: BlockKind): Pick => ({ label: BLOCK_NAMES[k], sub: KIND_SAYS[k], kind: k })
  const presetOf = (a: RunAction) => (a.target !== 'any' && presets.some(p => p.name === a.target) ? a.target : undefined)
  return [
    { head: 'Blocks', items: [one('agent'), ...(['run', 'parallel', 'each', 'call', 'choice', 'case', 'ask', 'popup', 'action', 'wait'] as const).map(one), ...(bots ? [{ ...one('bot'), ...(bots[0] && { more: { bot: bots[0] } }) }] : [])] }, // W9: a Bot block with Bots on
    { head: 'Agent actions', items: actions.map(a => ({ label: a.name, sub: a.slug, pill: a.target === 'any' ? undefined : a.target, kind: 'agent', more: { name: a.name, use: ref(a), text: undefined, ...(presetOf(a) && { agent: presetOf(a) }) } })) },
    { head: 'Outside Laki', items: [one('llm'), one('decide'), one('webhook'), one('extension')] },
    {
      head: 'Into its Artifacts',
      items: [
        { label: 'Save text', sub: 'An answer, notes: a file in the storage folder', kind: 'save' },
        { label: 'Save a file', sub: 'A file or folder of the workspace, copied there', kind: 'save', more: { name: 'Keep a file', file: 'report.html', from: 'report.html', text: undefined } },
        { label: 'Save a link', sub: 'A URL (its PR, a deploy), listed first', kind: 'save', more: { name: 'Keep the PR', file: 'Pull request', link: '{{pr.url}}', text: undefined } },
      ],
    },
    { head: 'The end', items: [one('end')] },
  ]
}
// a block's Add a block after it: picks as a menu, the agent actions in a submenu
function blockMenu(head: string, actions: RunAction[], presets: Preset[], add: (k: BlockKind, more?: Partial<Block>) => void, bots?: string[]): MenuItem[] {
  const [main, acts, ...rest] = picks(actions, presets, bots)
  const item = (p: Pick): MenuItem => ({ label: p.label, sub: p.sub, pill: p.pill, run: () => add(p.kind, p.more) })
  return [
    { head },
    item(main.items[0]),
    acts.items.length ? { label: 'Agent action', sub: 'One of Run ▾’s, as an agent block', items: acts.items.map(item) } : { label: 'Agent action', sub: 'None yet: Settings › Actions', run: () => add('agent') },
    ...main.items.slice(1).map(item),
    ...rest.flatMap((g): MenuItem[] => [{ head: g.head }, ...g.items.map(item)]),
  ]
}

// the editor's left sidebar: Blocks (a click adds one after the picked block, a drag drops it where you let go) and
// Variables (a click copies one, a drag drops it into a field)
const DRAG = 'application/x-laki-block'
function Palette({ wf, actions, presets, bots, full, pick, onAdd, toast, edit, api }: { wf: Workflow; actions: RunAction[]; presets: Preset[]; bots?: string[]; full: boolean; pick: string | null; onAdd: (k: BlockKind, more?: Partial<Block>) => void; toast: (t: string) => void; edit: (f: (w: Workflow) => void) => void; api: WorkflowsApi }) {
  const [tab, setTab] = useState<'blocks' | 'vars'>('blocks')
  const after = wf.blocks.find(b => b.id === pick)
  return (
    <aside className="wf-palette" aria-label="Blocks and variables">
      <div className="seg">
        <button className={tab === 'blocks' ? 'on' : ''} onClick={() => setTab('blocks')}>Blocks</button>
        <button className={tab === 'vars' ? 'on' : ''} onClick={() => setTab('vars')}>{'{{ }}'} Variables</button>
      </div>
      {tab === 'blocks' ? (
        <>
          <p className="wf-hint">{full ? `${MAX_BLOCKS} blocks at most` : `A click adds it ${after ? `after ${blockName(after)}` : 'at the end'}; or drag it onto the canvas`}</p>
          {picks(actions, presets, bots).map(g => (
            <section key={g.head}>
              <h4>{g.head}</h4>
              {!g.items.length && <p className="wf-hint">None yet: Settings › Actions</p>}
              {g.items.map(p => (
                <div
                  key={`${p.kind}:${p.label}`}
                  role="button"
                  tabIndex={0}
                  aria-disabled={full}
                  draggable={!full}
                  className="wf-tile"
                  style={{ ['--kc' as string]: `var(--tc-${KIND_COLOR[p.kind]})` }}
                  data-tip={p.sub}
                  onDragStart={e => (e.dataTransfer.setData(DRAG, JSON.stringify({ kind: p.kind, more: p.more })), (e.dataTransfer.effectAllowed = 'copy'))}
                  onClick={() => !full && onAdd(p.kind, p.more)}
                  onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), !full && onAdd(p.kind, p.more))}
                >
                  <i />
                  <b>{p.label}</b>
                  {p.pill && <span className="wf-tile-pill">{p.pill}</span>}
                </div>
              ))}
            </section>
          ))}
        </>
      ) : (
        <>
          <p className="wf-hint">{'A click copies one; drag it into a field. A block’s are there once it ran'}</p>
          <VarList title="This workflow’s" hint="In its file: saved with it" vars={wf.vars ?? {}} onSet={v => edit(w => void (w.vars = Object.keys(v).length ? v : undefined))} toast={toast} />
          {api.setGlobals && <VarList title="Every workflow’s" hint="Global: kept in Laki’s settings; a workflow’s own of the same name wins" vars={api.globals ?? {}} onSet={v => void api.setGlobals!(v)} toast={toast} />}
          <VarsBody wf={wf} toast={toast} />
        </>
      )}
    </aside>
  )
}

// the editor's History…: the file's earlier versions (each save keeps the one before it, the last 20), one shown, Put
// this one back (a save: the file as it is now goes to the history first)
function HistoryDialog({ item, dirty, api, onClose, onBack }: { item: WorkflowItem; dirty: boolean; api: WorkflowsApi; onClose: () => void; onBack: (w: WorkflowItem) => void }) {
  type V = { at: number; size: number; first: string }
  const ref = { id: item.id, source: item.source, project: item.project }
  const [list, setList] = useState<V[] | null>(null)
  const [sel, setSel] = useState<number | null>(null)
  const [text, setText] = useState('')
  useEffect(() => void api.call<V[]>('flowHistory', ref).then(l => (setList(l), l[0] && setSel(l[0].at)), e => (api.toast((e as Error).message), setList([]))), [])
  useEffect(() => {
    if (sel === null) return
    let now = true // a slower answer for an earlier pick doesn't show
    setText('')
    api.call<{ text: string }>('flowHistory', { ...ref, at: sel }).then(v => now && setText(v.text), () => now && setText(''))
    return () => void (now = false)
  }, [sel])
  const lines = useMemo(() => highlightWorkflow(text), [text])
  const [whole, setWhole] = useState(false) // Changes (unset): what putting it back changes, against the file as saved now
  const diff = useMemo(() => (text ? trustLines(item.text, text) : null), [text, item.text])
  const back = async () => {
    if (sel === null) return
    if (dirty && !(await ask('Put this version back?', { text: 'Your changes that aren’t saved go. The file as it is now stays in History.', ok: 'Put it back', danger: true }))) return
    api.call<WorkflowItem>('flowRevert', { ...ref, at: sel }).then(w => (onBack(w), onClose(), api.toast('Put back: the version before it is in History')), e => api.toast((e as Error).message))
  }
  return (
    <Modal title={`History · ${item.name}`} onClose={onClose} wide>
      {list === null ? (
        <Ghosts loading={3} />
      ) : !list.length ? (
        <p className="wf-hint">No earlier versions yet: each save keeps the one before it (the last 20).</p>
      ) : (
        <div className="wf-hist">
          <div className="wf-hist-list">
            <ScrollEdge glass />
            {list.map(v => (
              <button key={v.at} className={`wf-hist-row ${v.at === sel ? 'on' : ''}`} onClick={() => setSel(v.at)}>
                <b>{ago(v.at)}</b>
                <span className="wf-hint">{new Date(v.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', ...hc() })} · {v.size < 1024 ? `${v.size} B` : `${Math.round(v.size / 1024)} KB`}</span>
              </button>
            ))}
          </div>
          <div className="wf-hist-side">
            <div className="row">
              <div className="seg" role="radiogroup" aria-label="Show">
                {([[false, 'Changes'], [true, 'Whole']] as const).map(([k, name]) => (
                  <button key={name} role="radio" aria-checked={whole === k} className={whole === k ? 'on' : ''} onClick={() => setWhole(k)}>
                    {name}
                  </button>
                ))}
              </div>
              {!whole && diff && (
                <span className={`small ${diff.cmds || diff.prompts || diff.limits ? 'warn' : 'muted'}`}>
                  {!diff.lines.some(l => l.text[0] !== ' ') ? 'The same as the file now' : `Putting it back: ${trustSays(diff) || 'no command, prompt, permission or budget changes'}`}
                </span>
              )}
            </div>
            {whole || !diff ? (
              <pre className="wf-hist-text">
                {lines.map((l, i) => (
                  <Fragment key={i}>
                    {i > 0 && '\n'}
                    {l.map(([c, t], j) => (c ? <span key={j} className={c}>{t}</span> : t))}
                  </Fragment>
                ))}
              </pre>
            ) : (
              <div className="sp-diff flow-trust-diff wf-hist-diff">
                <DiffRows fd={{ lines: diff.lines, hunks: [] }} split={false} cls={l => lineClass(l) + ((l as TrustLine).risky ? ' risky' : '')} row={() => ({})} head={() => null} />
              </div>
            )}
          </div>
        </div>
      )}
      <div className="wf-start-foot">
        <button className="btn" onClick={onClose}>Close</button>
        <button className="btn primary" disabled={sel === null} onClick={back}>Put this one back</button>
      </div>
    </Modal>
  )
}

// the File view: the file colored (highlight.ts' highlightWorkflow) in a pre laid under the textarea, whose own text is
// clear: the same box, font and wrapping (workflows.css' .wf-code), the pre following its scroll
function FileEdit({ text, onText }: { text: string; onText: (t: string) => void }) {
  const area = useRef<HTMLTextAreaElement>(null)
  const pre = useRef<HTMLPreElement>(null)
  const lines = useMemo(() => highlightWorkflow(text), [text])
  const follow = () => void (pre.current && area.current && (pre.current.scrollTop = area.current.scrollTop))
  useLayoutEffect(follow)
  return (
    <div className="wf-code">
      <pre ref={pre} aria-hidden>
        {lines.map((l, i) => (
          <Fragment key={i}>
            {i > 0 && '\n'}
            {l.map(([c, t], j) => (c ? <span key={j} className={c}>{t}</span> : t))}
          </Fragment>
        ))}
        {' ' /* a last empty line takes its room, as in the textarea */}
      </pre>
      <textarea ref={area} value={text} spellCheck={false} aria-label="The workflow's file" onChange={e => onText(e.target.value)} onScroll={follow} />
    </div>
  )
}

const FORMAT_HELP =`\`# Name\`, a line saying what it does, then \`runs in: worktree|main · session: new|shared · at once: 3 · turns: 30 · perm: acceptEdits · when done: keep · on: pr.merged\` (perm: its agent blocks' permission mode unless one says its own; when done: archive, a worktree run's default, archives the worktree a done run made when it's clean, keep keeps it; on: an event that starts a run by itself, its fields as \`{{event.…}}\`; optional).

A \`## id\` per block. Its first key says its kind: \`input: task\` (start), \`agent: claude · model: opus · effort: high · perm: auto|acceptEdits|plan|bypassPermissions · fast: yes · session: run|new|<block> · json: yes\` (perm: how freely it acts, unset the workflow's, else its profile's, else the agent's own, which asks; fast: unset, its profile's; JSON mode: its answer the JSON it ends with), \
\`run: npm test\`, \`ask: Build it?\` with \`show:\`, \`choice: steps.review.answer contains "LGTM"\` (if / else: two options), \`case: steps.classify.answer\` with branches \`- equals "only_specs" → id\`, \`- steps.size.output equals "0" → id\`, \`- else → id\` (the first that holds; else last), \`action: ship|approve|merge|dev|archive\` (\`ask first: no\`), \`wait: checks\`, \`save: notes.md\` \
(its text as \`>\` lines, or \`from: a/file\`, or \`link: {{pr.url}}\`), \`llm: anthropic/claude-sonnet-4.5\` (one OpenRouter call, its prompt as \`>\` lines; empty: Settings › AI's model; \`json: yes\`: its answer one JSON object, the default with \`out:\`), \`webhook: https://…\` with \`method: POST\`, \`header: Authorization: Bearer {{env.TOKEN}}\` lines and its body as \`>\` lines (or \`from: \
a/file\`; none: the run's variables as JSON), \`decide: typesafe/jev-1.13 · sure: 0.7\` (an AI decision: the state as \`>\` lines, then \`question: urgent · yes/no|choice|score · what it asks\` lines (\`noul\` is yes/no), each with indented \`  yes: …\` / \`  <option>: …\` / \`  - <level>\` lines; each answer is \`{{steps.<id>.<name>}}\` with \`.p\` and \`.confidence\`; \`route: urgent\` then \`- \
<answer> → id\` lines: a way out per answer, a score's by its level's number), \`popup: Done\`, \`notify: yes\`, \`popover: yes\`, \`modal: no\`, \`phone: yes\` (a window in Laki, its body as \`>\` lines: HTML or Markdown; a corner card; a macOS notification), \`end: success|stopped|failed · notify: yes · popover: yes · modal: yes · phone: yes\` (its \`>\` lines: what they say; \`phone\`: a push \
too, Settings › Phone pushes). A case's branch may also be \`- steps.triage.urgent.p >= 0.8 → id\` or \`- js: num('steps.triage.urgency') >= 2 → id\` (vars, num(name), json(name)). \`out: title, summary\` on an agent, llm, run or webhook block: what it gives the blocks after it, \`{{steps.<id>.title}}\` (an agent or an llm ends its answer with a JSON object of them; a command's output or a \
response is one). \`schema: {"type": "object", …}\` (a JSON Schema on one line) on an agent, llm or bot block: its answer must be JSON that matches it (asked for once more when it doesn't, then its error way); \`{{steps.<id>.json}}\` is all of it, \`{{steps.<id>.json.<field>}}\` a field of it. An agent block's \`use: <slug>\` sends one of Run ▾'s agent actions (its slug: Settings › Actions), the \`>\` lines after it.

\`> lines\` are its prompt (or text). Exits: \`next: id\`, \`ok:\`, \`fail:\`, \`error:\`, \`pass:\`; a choice's and an ask's options: \`- Label → id\`. \`max: 3 → id\` limits a block (every loop needs one, or an ask). \`retry: 2\` on an agent, run, llm, decide or extension block tries it again after a fail or an error (10 s, then 60 s), before it goes that way; a run block's \`retry on: 1, 75\`: only those exit codes. A run block's \`after a restart: again\`: a command a restart of Laki cut off runs again by itself (without it, and without retry, the run asks). \`at: x,y\`: where it's drawn.

\`parallel: all|any\` with 2 to 6 blocks indented under it (\`  ## lint\`, then \`  run: npm run lint\`): agents (each in a tab of its own; \`perm: plan\` for all but one: they share the worktree), commands, AI calls or webhooks at once, each its own \`{{steps.<id>.*}}\`; all goes on once every one is ok, any with the first. \`each: {{steps.<id>.answer}}\` (\`as: file · max: 20 · continue: yes\`) runs the blocks indented under it once per item of a list (a JSON list, or a line each), in order, the item as \`{{item}}\` (fenced for agents: outside text); after it \`{{steps.<id>.count}}\` and each item's \`{{steps.<id>.items[0].output}}\`. \`workflow: <id or name>\` runs another of the same place inside this run, \`with task: …\` and \`with NAME: …\` lines its task and values; its blocks' \`out:\` names come back as \`{{steps.<id>.<name>}}\`, 3 deep at most.

Variables: \`{{task}}\`, \`{{answer}}\` (your last), \`{{steps.<id>.answer}}\` (an agent's), \`{{steps.<id>.output}}\` (a command's last lines, a wait's failed checks, a webhook's response), \`{{steps.<id>.log}}\` (the end of a wait's failed GitHub Actions logs), \`{{steps.<id>.status}}\` (a webhook's HTTP status), \`{{steps.<id>.<name>}}\` (its \`out:\`), \`{{env.NAME}}\` (a webhook's only), \`{{pr.url}}\`, \`{{ws.branch}}\`, \`{{base}}\`, \`{{project}}\`.`


// a template copied: yours (the default) or a project's, its id free there (-2…), as the user's own file (a project's
// trusted: you read it here); unticked Start on events drops its on: and only when: lines
function UseTemplate({ item, projects, list, api, onClose, onMade }: { item: WorkflowItem; projects: Project[]; list: WorkflowItem[]; api: WorkflowsApi; onClose: () => void; onMade: (w: WorkflowItem) => void }) {
  const [into, setInto] = useState('') // '': yours, else a project's id
  const [events, setEvents] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const source = into ? 'project' : 'yours'
  const go = () => {
    const taken = new Set(list.filter(w => w.source === source && (w.project ?? '') === into).map(w => w.id))
    let id = item.id
    for (let n = 2; taken.has(id); n++) id = `${item.id}-${n}`
    const text = item.on && !events ? toFile({ ...item, on: undefined, when: undefined }) : item.text
    setBusy(true)
    api.call<WorkflowItem>('flowSave', { id, source, ...(into && { project: into }), text }).then(onMade, e => (setBusy(false), setErr((e as Error).message)))
  }
  return (
    <Modal title={`Use ${item.name}`} onClose={() => !busy && onClose()} chromeless className="wf-start">
      <form onSubmit={e => (e.preventDefault(), go())}>
        <b>Use {item.name}</b>
        <span className="wf-hint">A copy of it, yours to change and run; the template stays as it is.</span>
        <label className="wf-field">
          <span>Where it lives</span>
          <select autoFocus value={into} onChange={e => setInto(e.target.value)}>
            <option value="">Yours: in Laki, for any project</option>
            {projects.filter(p => !p.host && !p.kind).map(p => (
              <option key={p.id} value={p.id}>{p.name}: in its repo, .laki/workflows</option>
            ))}
          </select>
        </label>
        {item.on && (
          <>
            <Switch className="switch-row" on={events} onChange={setEvents}>
              Start on events
            </Switch>
            <span className="wf-hint">{events ? <>It starts on <code>{item.on}</code> once it's saved{item.when?.length ? ', only when its tests hold' : ''}.</> : 'Without its on: line: you run it, or schedule it.'}</span>
          </>
        )}
        {err && <span className="wf-err">{err}</span>}
        <div className="wf-start-foot">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Copying…' : 'Use this'}</button>
        </div>
      </form>
    </Modal>
  )
}

type Tried = { name: string; from: string; last?: { at: number; ws?: string }; vars: Record<string, string>; when: { test: string; ok: boolean }[]; start: boolean; why?: string; run?: string } // flowEvent's
// fixed: the workspace it runs in (its ⋯ › Run workflow, ⌘K); runs in: here without one picks it here
// sim (W7): Simulate's: its runs to replay; no workspace, agent tab, event, budget or dry run, the task optional
function StartRun({ item, sim, projects, presets, workspaces, tabs, fixed, api, onClose, onStarted, onSaved, onSim }: { onSim?: () => void; onSaved?: () => void; item: WorkflowItem; sim?: FlowView[]; projects: Project[]; presets: Preset[]; workspaces: WorkspaceView[]; tabs: RunTab[]; fixed?: string; api: WorkflowsApi; onClose: () => void; onStarted: (id: string) => void }) {
  const [from, setFrom] = useState('')
  const fix = workspaces.find(w => w.id === fixed)
  const ok = projects.filter(p => !p.host && (item.source !== 'project' || p.id === item.project) && (item.where !== 'worktree' || p.git !== false || p.id === fix?.project))
  const [project, setProject] = useState(fix?.project ?? item.project ?? ok[0]?.id ?? '')
  const [ws, setWs] = useState('') // runs in: here, none fixed: one of the project's
  const choices = workspaces.filter(w => w.project === project && !w.archived && !w.host)
  const taskIs = item.blocks.find(b => b.kind === 'start')?.input
  const needsTask = taskIs === 'task' && !sim
  const [task, setTask] = useState('')
  const [dry, setDry] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  // its Start's inputs: a field each, its default first; a branch picks from the project's
  const inputs = item.blocks.find(b => b.kind === 'start')?.inputs ?? []
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(inputs.map(i => [i.name, i.default ?? ''])))
  const [branches, setBranches] = useState<string[]>([])
  useEffect(() => {
    if (!project || !inputs.some(i => i.kind === 'branch')) return
    api.call<{ branches: string[] }>('branches', { project }).then(r => setBranches(r.branches), () => setBranches([]))
  }, [project])
  const missing = inputs.some(i => !i.optional && !vals[i.name]?.trim())
  // Agent tab: one of yours in the run's workspace whose agent has blocks in the run's session: they go to its chat
  const runWs = fixed || ws
  // (its mode as the blocks': the daemon's yourTab refuses another, so none is offered)
  const sessionBlocks = item.blocks.filter(b => b.kind === 'agent' && (!b.session || b.session === 'run'))
  const modeOk = (t: RunTab, ag?: string) => (now => sessionBlocks.every(b => tabAgent({ preset: b.agent || 'claude' }, presets) !== ag || (p => p === undefined || (p || 'default') === now)(permOf(item, b, ag))))((t.mode ?? t.perm ?? presets.find(p => p.name === t.profile)?.perm) || 'default')
  const tabsHere = runWs ? tabs.filter(t => (ag => t.workspace === runWs && t.kind === 'agent' && t.status !== 'exited' && sessionBlocks.some(b => tabAgent({ preset: b.agent || 'claude' }, presets) === ag) && modeOk(t, ag))(tabAgent(t, presets))) : []
  const [tab, setTab] = useState('')
  const inTab = tabsHere.some(t => t.id === tab) ? tab : '' // a workspace picked since: none
  const never = bypassIn(item, b => presets.find(p => p.name === (b.agent || 'claude'))).map(blockName) // its profile's mode counts too
  // As if on an event (one with on:): the last one heard, or a sample in the workspace picked; what it would get first
  const [budget, setBudget] = useState(item.budget ? budgetText(item.budget) : '') // this run's, over the file's
  const badBudget = budget.trim() && typeof budgetOf(budget) === 'string' ? (budgetOf(budget) as string) : ''
  // the past runs' Set it: this run's, and the file's (a settings-only change) when it's yours to save from here
  const fixBudget = (b: Budget) => {
    setBudget(budgetText(b))
    if (item.source === 'builtin' || item.byAgent || item.untrusted || parse(item.text, item.id).problems.length) return api.toast(`This run only: open ${item.name} and save it to keep it`)
    void api.call('flowSave', { id: item.id, source: item.source, project: item.project, text: toFile({ ...item, budget: { ...item.budget, ...b } }) }).then(onSaved, e => api.toast((e as Error).message))
  }
  const [ev, setEv] = useState<'' | 'last' | 'sample' | 'fixture'>('')
  const [tried, setTried] = useState<Tried | null>(null)
  const [last, setLast] = useState<Tried['last']>()
  const [heardAs, setHeardAs] = useState('') // the event the last one is (custom.*'s: custom.test): Save the last one's
  // fixtures: the project's saved events (.laki/workflows/fixtures/*.json), this workflow's event's first
  const [fixtures, setFixtures] = useState<{ name: string; event?: string }[]>([])
  const [fixture, setFixture] = useState('')
  const loadFixtures = () => item.on && project ? api.call<{ fixtures: { name: string; event?: string }[] }>('flowFixtures', { project }).then(x => setFixtures([...x.fixtures].sort((a, b) => +(b.event === item.on) - +(a.event === item.on))), () => setFixtures([])) : setFixtures([])
  useEffect(() => void loadFixtures(), [project])
  const fx = fixtures.some(f => f.name === fixture) ? fixture : fixtures[0]?.name ?? ''
  useEffect(() => void (ev === 'fixture' && !fixtures.length && setEv('')), [fixtures]) // none in the project picked now
  const saveFixture = () => {
    const name = `${heardAs}-${new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-')}`.replace(/[^\w.-]/g, '-')
    void api.call<{ name: string; path: string }>('flowFixtureSave', { project, event: heardAs, name }).then(x => (api.toast(`Saved as ${x.path}`), void loadFixtures(), setFixture(x.name)), e => api.toast((e as Error).message))
  }
  const evWs = ev === 'sample' || ev === 'fixture' ? fixed || ws : ''
  const ask = (use: '' | 'last' | 'sample' | 'fixture') => ({ id: item.id, source: item.source, project, use: use === 'last' ? use : 'sample', ...(use === 'fixture' && fx && { fixture: fx }), ...(evWs && { ws: evWs }), editor: true })
  useEffect(() => void (item.on && api.call<Tried>('flowEvent', { id: item.id, source: item.source, project, use: 'sample' }).then(t => (setLast(t.last), setHeardAs(t.name), !t.last && setEv(e => (e === 'last' ? '' : e))), () => {})), [project]) // the project's last one
  useEffect(() => void (ev ? api.call<Tried>('flowEvent', ask(ev)).then(t => (setTried(t), setErr('')), e => (setTried(null), setErr((e as Error).message))) : setTried(null)), [ev, evWs, project, fx])
  const go = () => {
    setBusy(true)
    setErr('')
    if (ev)
      return void api.call<Tried>('flowEvent', { ...ask(ev), go: true, ...(sim ? { simulate: { ...(from && { from }) } } : { dry, budget }), ...(inputs.length && { inputs: vals }) }).then(
        r => onStarted(r.run!),
        e => (setBusy(false), setErr((e as Error).message)),
      )
    if (sim)
      return void api.call<FlowRun>('flowStart', { workflow: item.id, source: item.source, project, task, ...(inputs.length && { inputs: vals }), simulate: { ...(from && { from }) } }).then(
        r => onStarted(r.id),
        e => (setBusy(false), setErr((e as Error).message)),
      )
    api.call<FlowRun>('flowStart', { workflow: item.id, source: item.source, project, editor: true, ...((bp => bp?.length && { breakpoints: bp })(breaks.get(keyOf(item)))), budget, ...(runWs && { ws: runWs }), ...(inTab && { tab: inTab }), task, dry, ...(inputs.length && { inputs: vals }) }).then(
      r => onStarted(r.id),
      e => (setBusy(false), setErr((e as Error).message)),
    )
  }
  return (
    <Modal title={`${sim ? 'Simulate' : 'Run'} ${item.name}`} onClose={() => !busy && onClose()} chromeless className="wf-start">
      <form onSubmit={e => (e.preventDefault(), go())}>
        <b>{sim ? 'Simulate' : 'Run'} {item.name}</b>
        <span className="wf-hint">{sim ? 'Nothing runs: no workspace, agent, command or request. Each block shows what it would be sent; a choice or case whose values are known goes as a run would, else a run of it decides, or you pick.' : `${fix ? `Runs in ${fix.name ?? fix.id}, the workspace you picked` : WHERES[item.where]} · ${SESSIONS[item.session]}`}</span>
        {item.untrusted && !sim && <span className="wf-agent">From this repo, {item.changed ? 'changed since you allowed it' : 'not allowed yet'}: read it before you run it.</span>}
        <label className="wf-field">
          <span>Project</span>
          <select value={project} onChange={e => (setProject(e.target.value), setWs(''))} disabled={item.source === 'project' || !!fix}>
            {ok.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
        {sim && (
          <label className="wf-field">
            <span>Its ways</span>
            <select value={from} onChange={e => setFrom(e.target.value)}>
              <option value="">You pick each one</option>
              {sim.slice(0, 20).map(x => (
                <option key={x.id} value={x.id}>
                  As run {x.id} went: {x.task || x.name}, {statusWords(x)}, {ago(x.started)}
                </option>
              ))}
            </select>
            <span className="wf-hint">{from ? 'Each block takes the way it took at that visit in that run; past what the run did, you pick' : 'A block with one way takes it'}</span>
          </label>
        )}
        {item.on && (
          <div className="wf-field">
            <span>As if on an event</span>
            <div className="seg wf-ev">
              <button type="button" className={ev === '' ? 'on' : ''} onClick={() => setEv('')}>No, a task</button>
              <button type="button" className={ev === 'last' ? 'on' : ''} disabled={!last} onClick={() => setEv('last')} data-tip={last ? undefined : `No ${item.on} heard yet`}>
                {last ? `The last one, ${ago(last.at)}${last.ws ? ` in ${last.ws}` : ''}` : 'The last one'}
              </button>
              <button type="button" className={ev === 'sample' ? 'on' : ''} onClick={() => setEv('sample')}>A sample</button>
              <button type="button" className={ev === 'fixture' ? 'on' : ''} disabled={!fixtures.length} onClick={() => setEv('fixture')} data-tip={fixtures.length ? 'A saved event, from the project’s .laki/workflows/fixtures' : 'None saved in this project: .laki/workflows/fixtures/<name>.json'}>
                A fixture
              </button>
            </div>
            {ev === 'fixture' && (
              <select className="wf-fixture" value={fx} onChange={e => setFixture(e.target.value)} aria-label="Fixture">
                {fixtures.map(f => (
                  <option key={f.name} value={f.name}>{f.name}{f.event && f.event !== item.on ? ` (${f.event})` : ''}</option>
                ))}
              </select>
            )}
            {last && (
              <button type="button" className="btn ghost wf-fixture-save" onClick={saveFixture} data-tip={`Into ${projects.find(p => p.id === project)?.name ?? 'the project'}’s .laki/workflows/fixtures, its text redacted: a dry run can start from it again, and git shares it`}>
                <Icon name="save" size={11} /> Save the last one as a fixture
              </button>
            )}
          </div>
        )}
        {((item.where === 'here' && ev !== 'last') || ev === 'sample' || ev === 'fixture') && !fix && !sim && (
          <label className="wf-field">
            <span>{ev === 'sample' || ev === 'fixture' ? 'The event’s workspace' : 'Workspace'}</span>
            <select value={ws} onChange={e => setWs(e.target.value)}>
              <option value="">pick one</option>
              {choices.map(w => (
                <option key={w.id} value={w.id}>{w.name ?? w.id}</option>
              ))}
            </select>
          </label>
        )}
        {!ev && !sim && tabsHere.length > 0 && (
          <label className="wf-field">
            <span>Agent tab</span>
            <select value={inTab} onChange={e => setTab(e.target.value)}>
              <option value="">A new one for this run</option>
              {tabsHere.map(t => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.status === 'running' ? ' (working: after its turn)' : ''}
                </option>
              ))}
            </select>
            <span className="wf-hint">Its {[...new Set(tabsHere.map(t => tabAgent(t, presets)))].join(', ')} blocks go to that chat, as it is</span>
          </label>
        )}
        {tried && (
          <div className="wf-tried">
            <details>
              <summary>{Object.keys(tried.vars).length} variables: <code className="var">{'{{event.…}}'}</code></summary>
              <dl>
                {Object.entries(tried.vars).slice(0, 60).map(([k, v]) => (
                  <Fragment key={k}>
                    <dt>{k}</dt>
                    <dd>{v.length > 200 ? `${v.slice(0, 200)}…` : v}</dd>
                  </Fragment>
                ))}
              </dl>
            </details>
            {tried.when.map(w => (
              <span key={w.test} className={w.ok ? 'ok' : 'wf-bad'}>{w.ok ? '✓' : '✗'} only when: {w.test}</span>
            ))}
            <span className={tried.start ? 'ok' : 'wf-bad'}>{tried.start ? `It starts, as on ${tried.name}` : `It wouldn't start: ${tried.why}`}</span>
          </div>
        )}
        {!ev && taskIs !== 'none' && (
        <label className="wf-field">
          <span>Task</span>
          <textarea autoFocus rows={4} value={task} placeholder={needsTask ? 'What should it work on?' : 'What should it work on? (optional)'} onChange={e => setTask(e.target.value)} onKeyDown={e => e.key === 'Enter' && e.metaKey && (e.preventDefault(), go())} />
        </label>
        )}
        {inputs.map(i => {
          const v = vals[i.name] ?? ''
          const put = (x: string) => setVals(o => ({ ...o, [i.name]: x }))
          return (
            <label key={i.name} className="wf-field">
              <span>
                {i.name}
                {!i.optional && <b className="wf-need" data-tip="Needed"> *</b>}
              </span>
              {i.kind === 'choice' ? (
                <select value={v} onChange={e => put(e.target.value)}>
                  {(i.optional || !i.choices?.includes(v)) && <option value="">{i.optional ? 'none' : 'pick one'}</option>}
                  {(i.choices ?? []).map(c => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              ) : i.kind === 'branch' ? (
                <select value={v} onChange={e => put(e.target.value)}>
                  {(i.optional || !v) && <option value="">{i.optional ? 'none' : 'pick one'}</option>}
                  {[...new Set([...(v ? [v] : []), ...branches])].map(c => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              ) : (
                <input type={i.kind === 'number' ? 'number' : 'text'} value={v} placeholder={i.optional ? 'optional' : ''} onChange={e => put(e.target.value)} />
              )}
            </label>
          )
        })}
        {!sim && (
        <label className="wf-field">
          <span>Budget</span>
          <input value={budget} placeholder="none: 60 min, $5" onChange={e => setBudget(e.target.value)} className={badBudget ? 'bad' : ''} />
          <span className={badBudget ? 'wf-hint wf-bad' : 'wf-hint'}>{badBudget || 'Its working time and its cost at API prices (AI calls, decisions, Claude’s and Codex’s turns); past either it asks you. This run only.'}</span>
        </label>
        )}
        {!sim && item.stats?.past && <PastLine past={item.stats.past} budget={budget.trim() && !badBudget ? (budgetOf(budget) as Budget) : undefined} onFix={fixBudget} />}
        {!sim && (
        <Switch className="switch-row" on={dry} onChange={setDry}>
          Dry run: opening a PR, approving, merging and archiving are said, not done
        </Switch>
        )}
        {never.length > 0 && !sim && <span className="wf-err">Never asks: {never.join(', ')} {never.length === 1 ? 'runs' : 'run'} with bypass permissions, anything goes.</span>}
        {err && <span className="wf-err">{err}</span>}
        <div className="wf-start-foot">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          {!sim && !ev && onSim && <button type="button" className="btn" onClick={onSim} data-tip="Nothing runs: no workspace, agent, command or request. Each block shows what it would be sent">Simulate</button>}
          <button className="btn primary" disabled={busy || !project || (sim ? missing : !!badBudget || (ev ? !tried?.start || missing : (needsTask && !task.trim()) || missing || (item.where === 'here' && !fixed && !ws)))}>{busy ? 'Starting…' : sim ? 'Simulate ⌘⏎' : 'Run ⌘⏎'}</button>
        </div>
      </form>
    </Modal>
  )
}

// ---------- a run: where it is, what it asks, its decisions, variables and log

// two runs of a workflow side by side (a run's Compare with…): their time, cost and turns, then each block whose way
// differs: the exits each took there, in order (— : never came to it)
function RunDiff({ a, b, onClose }: { a: FlowRun; b: FlowRun; onClose: () => void }) {
  const took = (r: FlowRun) => (r.ended ? dur(r.ended - r.started) : '—')
  const ways = (r: FlowRun) => r.decisions.filter(d => !d.block.includes('/')).reduce<Record<string, string[]>>((o, d) => ((o[d.block] ??= []).push(d.exit), o), {})
  const wa = ways(a)
  const wb = ways(b)
  const blocks = [...new Set([...Object.keys(wa), ...Object.keys(wb)])].filter(k => (wa[k] ?? []).join() !== (wb[k] ?? []).join())
  const name = (k: string) => (x => (x ? blockName(x) : k))(a.flow.blocks.find(x => x.id === k) ?? b.flow.blocks.find(x => x.id === k))
  const rows: [string, string, string][] = [
    ['Status', statusWords(a), statusWords(b)],
    ['Took', took(a), took(b)],
    ['Working time', dur(a.spent ?? 0), dur(b.spent ?? 0)],
    ['Cost', dollars(a.cost ?? 0), dollars(b.cost ?? 0)],
    ['Agent turns', String(a.turns), String(b.turns)],
    ['Blocks', String(a.decisions.length), String(b.decisions.length)],
  ]
  return (
    <div className="wf-diff" role="region" aria-label={`Run ${a.id} and run ${b.id}`}>
      <div className="wf-diff-head">
        <b>Run {a.id} and run {b.id}</b>
        <span className="grow" />
        <IconButton icon="x" title="Close the comparison" onClick={onClose} />
      </div>
      <table>
        <thead>
          <tr><th /><th>This run{a.sim ? ' (simulated)' : ''}</th><th>Run {b.id}{b.sim ? ' (simulated)' : ''}</th></tr>
        </thead>
        <tbody>
          {rows.map(([k, x, y]) => (
            <tr key={k} data-same={x === y || undefined}><th>{k}</th><td>{x}</td><td>{y}</td></tr>
          ))}
          <tr className="wf-diff-sub"><th colSpan={3}>{blocks.length ? `Went another way at ${blocks.length} block${blocks.length === 1 ? '' : 's'}` : 'The same way at every block'}</th></tr>
          {blocks.map(k => (
            <tr key={k}><th>{name(k)}</th><td>{wa[k]?.join(' → ') ?? '—'}</td><td>{wb[k]?.join(' → ') ?? '—'}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// W37: a stuck step passed over: the way it goes, and what it should have given the blocks after it
function PassOver({ b, go }: { b: Block; go: (exit: string, output?: string) => void }) {
  const ways = exitsOf(b).filter(e => !e.max)
  const [exit, setExit] = useState((ways.find(e => !e.bad) ?? ways[0])?.name ?? '')
  const [text, setText] = useState('')
  return (
    <details>
      <summary className="wf-hint">Pass this step over</summary>
      <textarea className="wf-ask-text" rows={2} value={text} placeholder={b.schema ? 'What it should have given: JSON, if any' : 'What it should have given, if anything'} aria-label="Its output" onChange={e => setText(e.target.value)} />
      <div className="wf-ask-btns">
        <select value={exit} aria-label="Which way it goes" onChange={e => setExit(e.target.value)}>
          {ways.map(e => (
            <option key={e.name}>{e.name}</option>
          ))}
        </select>
        <button className="btn" onClick={() => go(exit, text.trim() || undefined)}>Go on that way</button>
      </div>
    </details>
  )
}
function RunView({ id, entry, item, onOpenFlow, ahead, api, pname, ws, tabs, onGone, onDelete, onAgain, others = [] }: { item?: WorkflowItem; onOpenFlow: (w: WorkflowItem, block?: string) => void; others?: FlowView[]; id: string; entry?: FlowView; ahead: number; api: WorkflowsApi; pname: (id?: string) => string; ws: WorkspaceView[]; tabs: string[]; onGone: () => void; onDelete: (r: FlowView) => void; onAgain: (id: string, block?: string) => void }) {
  const [r, setR] = useState<FlowRun | null>(null)
  const [menu, openMenu] = useMenu()
  const [tab, setTab] = useState<'decisions' | 'state' | 'sent'>('decisions')
  const [mode, setMode] = useState<'blocks' | 'log' | 'time'>('blocks')
  const [typed, setTyped] = useState('')
  const [pick, setPick] = useState<string | null>(null)
  const [win, setWin] = useState<Shown | null>(null) // what a Show you showed, again
  const [vs, setVs] = useState<FlowRun | null>(null) // Compare with: another run of it, side by side
  // again as the view says it moved (status, block, a decision)
  useEffect(() => void api.call<FlowRun>('flowGet', { id }).then(setR, onGone), [id, entry?.status, entry?.cur, entry?.decisions, entry?.at, entry?.wait?.kind, entry?.turns, entry?.hold])
  // the log while it goes: every few seconds (an agent's turn adds lines without moving the view)
  useEffect(() => {
    if (mode !== 'log' || !entry || ended(entry)) return
    const t = setInterval(() => api.call<FlowRun>('flowGet', { id }).then(setR, () => {}), 3000)
    return () => clearInterval(t)
  }, [mode, id, entry?.status])
  if (!r) return <Ghosts loading={3} />
  const over = ended(r)
  const w = ws.find(x => x.id === r.ws)
  const lit: Lit = { state: {}, taken: new Set(), visits: r.visits, kids: Object.assign({}, ...Object.values(r.par ?? {})), steps: callSteps(r) }
  const top = (id?: string) => id?.split('/')[0] // a called block lights its call block
  r.decisions.forEach((d, i) => {
    const next = top(r.decisions[i + 1]?.block ?? r.cur)
    if (next && next !== top(d.block)) lit.taken.add(`${top(d.block)}>${next}`)
    if (!d.block.includes('/')) lit.state[d.block] = d.bad ? 'failed' : 'done'
  })
  const per: Record<string, { ms: number; usd: number }> = {} // each block's visits' time and cost, together
  for (const d of r.decisions) if (!d.block.includes('/')) (p => ((p.ms += d.ms ?? 0), (p.usd += d.usd ?? 0)))((per[d.block] ??= { ms: 0, usd: 0 }))
  const trace = r.sim ? simTrace(r) : undefined // a dry run's path: each block's way (and why), the blocks it never came to
  const way = Object.fromEntries((trace?.visited ?? []).map(t => [t.block, t]))
  lit.took = Object.fromEntries(Object.entries(per).flatMap(([k, v]) => (t => (t ? [[k, t]] : []))(r.sim ? (way[k] ? `→ ${way[k].exit}${way[k].branchReason.startsWith('evaluated') ? ' · evaluated' : way[k].you ? ' · you picked' : ''}` : 'simulated') : [v.ms >= 1000 && dur(v.ms), v.usd > 0 && dollars(v.usd)].filter(Boolean).join(' · '))))
  if (trace && over) lit.skipped = new Set(trace.skipped)
  const parked = r.wait?.kind === 'hold' ? r.wait : undefined // Pause after this block: before cur (not entered yet), or before the end
  if (r.cur && !parked) lit.state[top(r.cur)!] = r.status === 'waiting' ? 'waiting' : r.status === 'running' || r.status === 'paused' ? 'running' : r.status === 'failed' ? 'failed' : 'done'
  const last = r.decisions.at(-1)
  if (r.status === 'running' && r.cur && last && top(last.block) !== top(r.cur)) lit.live = `${top(last.block)}>${top(r.cur)}`
  const tabOfBlock = (id?: string) => (id && r.ws && tabs.includes(r.tabs[id]) ? r.tabs[id] : undefined) // an agent block's session, while it's open
  const openTab = (id?: string) => {
    const t = tabOfBlock(id)
    if (t && r.ws && api.openTab) api.openTab(r.ws, t)
  }
  const answer = (n: number) => api.call('flowAnswer', { id, n, text: typed }).then(x => (setTyped(''), setR(x)), e => api.toast((e as Error).message))
  const first = () => api.call('flowFirst', { id }).then(setR, e => api.toast((e as Error).message))
  const stop = async () => (await ask('Stop this run?', { text: 'Its agents stay as they are, in their tabs.', ok: 'Stop', danger: true })) && api.call('flowStop', { id }).then(setR, e => api.toast((e as Error).message))
  const hold = (on: boolean) => api.call<FlowRun>('flowHold', { id, on }).then(setR, e => api.toast((e as Error).message)) // Pause after this block, Resume
  const step = () => api.call<FlowRun>('flowStep', { id }).then(setR, e => api.toast((e as Error).message)) // one block, then parked again
  const setVar = (key: string, value: string) => api.call<FlowRun>('flowVarSet', { id, key, value }).then(setR, e => api.toast((e as Error).message))
  const brk: Brk | undefined = over || r.sim ? undefined : { on: r.breakpoints ?? [], toggle: b => void api.call<FlowRun>('flowBreak', { id, block: b, on: !r.breakpoints?.includes(b) }).then(setR, e => api.toast((e as Error).message)) }
  const picked = pick ? [...r.flow.blocks, ...(r.inner ?? [])].find(b => b.id === pick) : undefined
  const vars = Object.entries(r.vars).filter(([k]) => !pick || k === 'task' || k === 'answer' || k.startsWith(`steps.${pick}.`))
  const decisions = [...r.decisions].reverse().filter(d => !pick || d.block === pick)
  const asking = r.status === 'waiting' && r.wait && 'options' in r.wait ? r.wait : undefined // what it asks you
  const edits = editBlock(r, item) // U160
  return (
    <div className="wf-runview">
      <div className="wf-head">
        <div className="wf-title">
          <b>{r.task || r.flow.name}</b>
          <span className="wf-src">
            {r.sim ? `simulated${r.sim.from ? ` as run ${r.sim.from} went` : ''} · ` : r.dry ? 'dry run · ' : ''}{pname(r.project)} · started {ago(r.started)}
            {r.ended ? ` · took ${dur(r.ended - r.started)}` : ''}
          </span>
        </div>
        <span className="grow" />
        <span className="wf-pill" data-status={r.status}>{r.status === 'running' && <span className="wf-gear"><Icon name="gear" size={11} /></span>}{statusWords(r)}{!over && r.cur ? ` · ${atEnd(r) ? 'the end' : blockName(blockIn(r, r.cur) ?? { id: r.cur, kind: 'agent' })}` : ''}</span>
        {edits && (
          <button className="btn" data-tip={edits.changed ? 'The workflow changed since this run: its block as it is now' : 'The workflow, at the block this run stands on'} onClick={() => onOpenFlow(item!, edits.block)}>
            <Icon name="pencil" size={12} /> Edit this block
          </button>
        )}
        {w && !w.archived && (
          <button className="btn" onClick={() => api.openWs(w.id)}>
            <Icon name={w.kind === 'worktree' ? 'fork' : 'folder'} size={12} /> {w.name ?? w.id}
          </button>
        )}
        {!r.sim && r.of && r.trigger.startsWith('from ') && <span className="tag" data-tip={`It went on from run ${r.of}, in its workspace: the answers that still fit the workflow as it is came with it`}>Continued from {r.of}</span>}
        {r.sim?.fixture && (
          <button className="btn" data-tip={`Its way into ${r.sim.fixture}.json's expect: laki flow check --fixtures fails when it changes`} onClick={() => void api.call<{ path: string[] }>('flowFixtureExpect', { project: r.project, name: r.sim!.fixture, workflow: r.workflow, source: r.source }).then(x => api.toast(`Saved as expected: ${x.path.join(' → ')}`), e => api.toast((e as Error).message))}>
            Save as expected
          </button>
        )}
        <div className="seg">
          <button className={mode === 'blocks' ? 'on' : ''} onClick={() => setMode('blocks')}>Blocks</button>
          <button className={mode === 'log' ? 'on' : ''} onClick={() => setMode('log')}>Log {r.log.length}</button>
          <button className={mode === 'time' ? 'on' : ''} onClick={() => setMode('time')}>Time</button>
        </div>
        {r.status === 'queued' && (
          <button className="btn" onClick={first} disabled={!ahead} data-tip={ahead ? 'It takes the next free slot, ahead of the others waiting; the queue and its at once stay as they are' : 'Next in line already'}>
            <Icon name="arrowUp" size={11} /> Run First
          </button>
        )}
        {!over && r.status !== 'queued' && (parked || r.hold ? (
          <>
            {parked && parked.end === undefined && <button className="btn" onClick={step} data-tip="Runs the next block, then pauses again"><Icon name="arrowRight" size={11} /> Step</button>}
            <button className="btn primary" onClick={() => hold(false)} data-tip={parked ? 'Goes on from there, to the next breakpoint' : 'Takes the pause back: it goes on after this block'}><Icon name="run" size={11} /> {parked?.brk ? 'Continue' : parked ? 'Resume' : 'Keep going'}</button>
          </>
        ) : (
          <button className="btn" onClick={() => hold(true)} data-tip="The block it's on finishes; no next block, retry or archive starts until Resume"><Icon name="pause" size={11} /> Pause after this block</button>
        ))}
        {!over && <button className="btn" onClick={stop} data-tip="Ends the run now; its agents stay as they are, in their tabs"><Icon name="stop" size={11} /> Stop run</button>}
        {over && others.length > 0 && (
          <select className="wf-vs" value={vs?.id ?? ''} aria-label="Compare with another run" onChange={e => (e.target.value ? api.call<FlowRun>('flowGet', { id: e.target.value }).then(setVs, x => api.toast((x as Error).message)) : setVs(null))}>
            <option value="">Compare with…</option>
            {others.slice(0, 30).map(x => (
              <option key={x.id} value={x.id}>Run {x.id}{x.sim ? ' (simulated)' : ''}: {statusWords(x)}, {ago(x.started)}</option>
            ))}
          </select>
        )}
        {over && !r.sim && (
          <button className="btn" onClick={() => onAgain(r.id)} data-tip="A new run: its task and inputs, the workflow as it is now. A block’s right click: Run from here">
            <Icon name="refresh" size={11} /> Run again
          </button>
        )}
        <IconButton icon="trash" title="Delete this run" className="danger" onClick={() => onDelete(entry ?? flowView(r))} />
      </div>
      {vs && <RunDiff a={r} b={vs} onClose={() => setVs(null)} />}
      <div className="wf-meters">
        <Meter label="Agent turns" now={r.turns} max={r.flow.turns ?? TURNS} say={`${r.turns} of ${r.flow.turns ?? TURNS}`} />
        <Meter label="Working time" now={r.spent ?? 0} max={r.budget?.ms} say={`${dur(r.spent ?? 0)}${r.budget?.ms ? ` of ${minutes(r.budget.ms)}` : ''}`} tip="Not while it waits for you, a usage limit or its turn" />
        <Meter label="Cost" now={(r.cost ?? 0) + (r.budget?.usd ? (r.costGuess ?? 0) : 0)} max={r.budget?.usd} say={`${r.budget?.usd && r.costGuess ? '~' : ''}${dollars((r.cost ?? 0) + (r.budget?.usd ? (r.costGuess ?? 0) : 0))}${r.budget?.usd ? ` of ${dollars(r.budget.usd)}` : ''}${r.uncounted?.length ? ` + agents not counted: ${r.uncounted.join(', ')}` : ''}`} tip={`What it would cost ${PRICED}${r.uncounted?.length ? `; ${r.uncounted.join(', ')}’s turns have no cost Laki can read` : ''}`} />
      </div>
      {r.status === 'waiting' && r.wait?.kind === 'timer' && (
        <div className="wf-ask">
          <div className="wf-ask-q">
            <Icon name="clock" size={14} />
            <b>Waits until {untilWords(r.wait.until, r.wait.tz)}</b>
            <span className="wf-hint">it holds no agent, tab or budget meanwhile</span>
          </div>
          <div className="wf-ask-btns">
            <button className="btn primary" onClick={() => void api.call('flowWaitEnd', { id, act: 'continue' }).catch(e => api.toast((e as Error).message))}>Continue now</button>
            <button className="btn danger" onClick={() => void api.call('flowWaitEnd', { id, act: 'cancel' }).catch(e => api.toast((e as Error).message))}>Cancel</button>
          </div>
        </div>
      )}
      {asking && (
        <div className={`wf-ask ${asking.kind === 'agent-ask' ? 'agent' : ''}`}>
          <div className="wf-ask-q">
            <Icon name="help" size={14} />
            <b>{asking.kind === 'agent-ask' ? `${blockName(blockIn(r, r.cur) ?? { id: r.cur ?? '', kind: 'agent' })} asks: ${asking.question}` : asking.question}</b>
            <span className="wf-hint">{asking.kind === 'sim' ? 'simulated: pick the way it goes' : asking.kind === 'agent-ask' ? (asking.ns.length ? 'its agent waits: a pick here answers in its tab' : 'its agent waits: answer it in its tab') : (FLOW_WHY[asking.kind] ?? '')}</span>
            {asking.kind === 'ask' && asking.until && asking.fallback && <Countdown until={asking.until} then={`it takes ${asking.fallback}`} />}
          </div>
          {'show' in asking && asking.show && (
            <div className="wf-ask-show">
              <Markdown src={asking.show} />
            </div>
          )}
          {asking.kind === 'ask' && <input className="wf-ask-text" value={typed} placeholder="Add words, if any: they're {{answer}}" onChange={e => setTyped(e.target.value)} />}
          {asking.kind === 'agent-ask' ? (
            <div className="wf-ask-btns">
              {asking.ns.map((k, n) => (
                <button key={n} className={`btn ${n === 0 ? 'primary' : ''}`} onClick={() => answer(n)}>{`${k}. ${asking.options[n]}`}</button>
              ))}
              {tabs.includes(asking.tab) && r.ws && api.openTab && (
                <button className="btn" onClick={() => api.openTab!(r.ws!, asking.tab)}>
                  Open its tab
                </button>
              )}
              <button className="btn danger" onClick={() => answer(asking.options.length - 1)}>Stop the run</button>
            </div>
          ) : (
            <div className="wf-ask-btns">
              {asking.options.map((o, n) => (
                <button key={n} className={`btn ${n === 0 ? 'primary' : ''}`} onClick={() => answer(n)}>{o}</button>
              ))}
            </div>
          )}
          {asking.kind === 'stuck' && !r.sim && (b => b && <PassOver key={`${b.id}:${r.at}`} b={b} go={(exit, output) => api.call<FlowRun>('flowStepOverride', { id, exit, output }).then(setR, e => api.toast((e as Error).message))} />)(blockIn(r, r.cur))}
        </div>
      )}
      {(r.shown?.length ?? 0) > 0 && (
        <div className="wf-shown">
          <span className="wf-hint">It showed you</span>
          {[...r.shown!].reverse().map((x, i) => (
            <button key={i} className="btn small" onClick={() => setWin(x)}>
              {x.title}
            </button>
          ))}
        </div>
      )}
      {win && <ShownDialog s={{ run: r.id, name: r.flow.name, title: win.title, body: win.body }} onClose={() => setWin(null)} />}
      {menu}
      {r.status === 'queued' && <div className="wf-note">Queued: {ahead ? `${ahead} ${ahead === 1 ? 'run' : 'runs'} of ${r.flow.name} ahead of it` : 'next in line'}. It starts {r.pick ? 'in the workspace you picked' : r.where === 'main' ? 'in the project’s folder' : 'in a worktree of its own'} once a run of it ends (at once: {r.flow.runs ?? RUNS_AT_ONCE}).</div>}
      {r.hold && !parked && <div className="wf-note">Pausing: {r.cur ? `${blockName(blockIn(r, r.cur) ?? { id: r.cur, kind: 'agent' })} is finishing. ` : ''}No next block will start.</div>}
      {parked && <div className="wf-note">{parked.brk === 'breakpoint' ? 'At a breakpoint: paused' : 'Paused'} before {parked.end !== undefined ? 'the end' : blockName(blockIn(r, r.cur) ?? { id: r.cur ?? '', kind: 'agent' })}{parked.again ? ' (its try again)' : ''}: {parked.brk ? 'Step runs it, Continue goes on' : 'Resume goes on from there'}. Its variables can change now (State).</div>}
      {r.wait?.kind === 'day' && <div className="wf-note">Waits: today’s spend cap is reached. It goes on tomorrow, or as you raise it (Settings › Notifications).</div>}{r.status === 'paused' && r.wait?.kind === 'limit' && <div className="wf-note">Paused at a usage limit: it goes on when the limit resets{r.wait.until ? `, at ${clock(r.wait.until)}` : ''}.</div>}
      {mode === 'log' ? (
        <RunLog log={r.log} />
      ) : mode === 'time' ? (
        <RunTime r={r} onPick={id => (setMode('blocks'), setPick(id))} />
      ) : (
      <div className="wf-split">
        <Canvas wf={r.flow} brk={brk} sel={pick} onPick={setPick} lit={lit} onMenu={over && !r.sim ? (e, b) => openMenu(e, [{ label: 'Run from here', sub: 'A new run in its workspace, its state kept: the blocks before it don’t run again', icon: 'run', run: () => onAgain(r.id, b) }]) : undefined} />
        <div className="wf-insp wf-runside">
          <div className="seg">
            {(r.sim ? (['decisions', 'sent', 'state'] as const) : (['decisions', 'state'] as const)).map(t => (
              <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
                {t === 'decisions' ? `Decisions ${r.decisions.length}` : t === 'sent' ? `Would send ${r.sim?.sent.length ?? 0}` : 'State'}
              </button>
            ))}
          </div>
          {picked && (
            <div className="wf-hint">
              Only {blockName(picked)}’s · <button className="link" onClick={() => setPick(null)}>show all</button>
              {tabOfBlock(picked.id) && w && !w.archived && api.openTab && (
                <>
                  {' · '}
                  <button className="link" onClick={() => openTab(picked.id)}>open its session</button>
                </>
              )}
            </div>
          )}
          {tab === 'decisions' &&
            (decisions.length ? (
              decisions.map((d, i) => {
                const b = blockIn(r, d.block)
                return (
                  <div key={i} className={`wf-dec ${d.bad ? 'bad' : ''} ${d.you ? 'you' : ''}`}>
                    <div className="wf-dec-head">
                      <b>{b ? blockName(b) : d.block}</b>
                      <span className="wf-exit-name">{d.exit}</span>
                      <span className="grow" />
                      <span className="wf-hint">{clock(d.at, { seconds: true })}{d.ms && d.ms > 1500 ? ` · ${dur(d.ms)}` : ''}</span>
                    </div>
                    <div className="wf-dec-why">{d.why}</div>
                    {b?.kind === 'agent' && tabOfBlock(b.id) && w && !w.archived && api.openTab && (
                      <button className="link wf-dec-open" onClick={() => openTab(b.id)}>
                        Open its session
                      </button>
                    )}
                  </div>
                )
              })
            ) : (
              <p className="wf-hint">No decisions yet.</p>
            ))}
          {tab === 'sent' &&
            ((l => (l.length ? l.map((x, i) => {
              const b = blockIn(r, x.block)
              return (
                <div key={i} className="wf-dec">
                  <div className="wf-dec-head">
                    <b>{b ? blockName(b) : x.block}</b>
                    {x.n > 1 && <span className="wf-hint">visit {x.n}</span>}
                  </div>
                  <pre className="wf-log">{x.what}</pre>
                </div>
              )
            }) : <p className="wf-hint">Nothing yet: a block that sends something (a prompt, a command, a request) shows it here.</p>))([...(r.sim?.sent ?? [])].reverse().filter(x => !pick || x.block === pick)))}
          {tab === 'state' && (
            <div className="wf-state">
              <div className="wf-sub">Where</div>
              <div className="wf-kv"><span>block</span><code>{r.cur ?? '—'}</code></div>
              <div className="wf-kv"><span>agent turns</span><code>{r.turns}/{r.flow.turns ?? 30}</code></div>
              {Object.entries(r.visits).map(([k, n]) => (
                <div key={k} className="wf-kv"><span>{k}</span><code>×{n}</code></div>
              ))}
              <div className="wf-sub">Variables</div>
              {vars.map(([k, v]) => (
                <details key={k} className="wf-var">
                  <summary>
                    <code className="var">{`{{${k}}}`}</code> <span className="wf-hint">{v.split('\n')[0].slice(0, 60)}</span>
                  </summary>
                  {parked ? <textarea className="wf-var-edit" defaultValue={v} aria-label={`{{${k}}}`} data-tip="Paused: change it, then click away; the next block reads it" onBlur={e => e.target.value !== v && void setVar(k, e.target.value)} /> : <pre>{v}</pre>}
                </details>
              ))}
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  )
}

// the whole log, newest last: each entry's time and line, and what went with it (a prompt, an answer, a command's
// output) folded under it; a filter keeps the entries with every word typed
// a run's block, a called one's too (its <call>/<id>)
const blockIn = (r: FlowRun, id?: string) => r.flow.blocks.find(b => b.id === id) ?? r.inner?.find(b => b.id === id)
// a parallel's or a for-each's child too
const blockAny = (r: FlowRun, id: string) => blockIn(r, id) ?? [...r.flow.blocks, ...(r.inner ?? [])].flatMap(b => b.children ?? []).find(b => b.id === id)
// the run's time (shared/workflow.ts barsOf): a row per block in the order it ran, a parallel's, a for-each's and a
// called workflow's blocks under theirs, each try a bar on one axis, what waited on you or on CI in the waiting color, a
// running one growing (a tick a second); a row's click picks its block in Blocks, as the list does
function RunTime({ r, onPick }: { r: FlowRun; onPick: (id: string) => void }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (ended(r)) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [r.id, r.status])
  const t = barsOf(r, ended(r) ? (r.ended ?? now) : now)
  if (!t.rows.length) return <div className="wf-empty">No block has run yet.</div>
  const name = (id: string) => (b => (b ? blockName(b) : id))(blockAny(r, id))
  const clockS = (ms: number) => clock(ms, { seconds: true })
  const KIND = { work: 'working', you: 'waiting on you', ci: 'waiting on CI', timer: 'waiting for a time' } as const
  return (
    <div className="wf-time">
      <div className="wf-time-sum">
        {dur(t.total)} in all · {dur(t.you)} waiting on you · {dur(t.ci)} on CI{t.cost ? ` · ${dollars(t.cost)}` : ''}
      </div>
      {t.rows.map(row => (
        <button
          key={row.block}
          type="button"
          className={`wf-time-row ${row.running ? 'running' : ''}`}
          style={{ ['--depth' as string]: row.depth }}
          aria-label={`${name(row.block)}: ${dur(row.ms)}${row.running ? ', running' : ''}${row.tries > 1 ? `, ${row.tries} tries` : ''}${row.you ? `, ${dur(row.you)} waiting on you` : ''}${row.ci ? `, ${dur(row.ci)} on CI` : ''}${row.cost ? `, ${dollars(row.cost)}` : ''}, from ${clockS(row.start)}`}
          onClick={() => onPick(row.block)}
        >
          <span className="wf-time-name">{name(row.block)}</span>
          <span className="wf-time-track" aria-hidden>
            {row.segs.map((s, i) => (
              <i key={i} data-kind={s.kind} data-tip={`${KIND[s.kind]}: ${clockS(s.start)} – ${row.running && s.to >= 1 ? (s.until ? `until ${new Date(s.until).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit', ...hc() })}` : 'now') : clockS(s.end)} (${dur(s.end - s.start)})`} style={{ left: `${s.from * 100}%`, width: `${(s.to - s.from) * 100}%` }} />
            ))}
          </span>
          <span className="wf-time-end">
            {row.running && row.segs.at(-1)?.until ? `until ${new Date(row.segs.at(-1)!.until!).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit', ...hc() })} · ` : ''}
            {dur(row.ms)}
            {row.cost ? ` · ${dollars(row.cost)}` : ''}
          </span>
        </button>
      ))}
    </div>
  )
}
function RunLog({ log }: { log: string[] }) {
  const [find, setFind] = useState('')
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const stick = useRef(true) // at the bottom: new entries keep it there; scrolled up to read, it stays put
  const words = find.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = log.map((l, i) => [l, i] as const).filter(([l]) => words.every(w => l.toLowerCase().includes(w)))
  useEffect(() => {
    if (stick.current && box.current) box.current.scrollTop = box.current.scrollHeight
  }, [log])
  return (
    <div className="wf-logview">
      <div className="wf-bar">
        <input className="wf-log-find" value={find} placeholder="Filter the log" onChange={e => setFind(e.target.value)} />
        <span className="wf-hint">{words.length ? `${shown.length} of ${log.length}` : `${log.length} entries`}</span>
        <span className="grow" />
        <button className="btn small" onClick={() => setOpen(o => !o)}>{open ? 'Fold all' : 'Unfold all'}</button>
        <button className="btn small" onClick={() => void said(navigator.clipboard.writeText(log.join('\n\n')), 'Not copied')}>
          <Icon name="copy" size={11} /> Copy
        </button>
      </div>
      <div className="wf-log" ref={box} onScroll={e => (stick.current = e.currentTarget.scrollHeight - e.currentTarget.scrollTop - e.currentTarget.clientHeight < 40)}>
        {shown.map(([l, i]) => {
          const nl = l.indexOf('\n')
          const head = nl < 0 ? l : l.slice(0, nl)
          const t = /^\d\d:\d\d:\d\d /.test(head) ? head.slice(0, 8) : ''
          const line = t ? head.slice(9) : head
          return (
            <div key={`${i}-${open}`} className={`wf-log-row ${/→ (fail|error)\b|failed|stuck|asks you/.test(line) ? 'note' : ''}`}>
              <span className="wf-log-t">{t}</span>
              {nl < 0 ? (
                <span className="wf-log-line">{line}</span>
              ) : (
                <details open={open || undefined}>
                  <summary className="wf-log-line">{line}</summary>
                  <pre>{l.slice(nl + 1)}</pre>
                </details>
              )}
            </div>
          )
        })}
        {!shown.length && <p className="wf-hint">{log.length ? 'Nothing matches.' : 'Nothing yet.'}</p>}
      </div>
    </div>
  )
}

export const dur = (ms: number) => (ms < 60e3 ? `${Math.round(ms / 1000)}s` : ms < 3600e3 ? `${Math.round(ms / 60e3)} min` : `${(ms / 3600e3).toFixed(1)} h`)
