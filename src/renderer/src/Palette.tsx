// ⌘K: the palette (Palette) and what App puts in it (paletteItems: built as it shows, from what appCtx.ts says it reads)
import { liveHidden, liveHide } from './liveCard'
import { accountSwitched } from './accountMove'
import { BRIEF, BRIEFS } from '../../shared/brief'
import type { AppCtx } from './appCtx'
import { desktopGo, desktopNew, desktopNow, desktopsOn } from './desktops'
import { briefsHere, briefsOf } from './briefs'
import { desktopsOf } from '../../shared/desktops'
import { quickNew } from '../../shared/batchPrompt'
import { readerSel } from './SelPill'
import { plainLine } from '../../shared/island'
import { type IconName, type MenuItem, Icon, IconButton, keep, load, ON, ProjectMark, askPick, askText, ResultCount, ScrollEdge, useListbox } from './ui'
import { type ReactNode, useState, useMemo, useRef, useEffect, useId, useSyncExternalStore } from 'react'
import { type Preview, type PreviewAct, previewOf } from './palettePreview'
import type { SettingRow, settingRows } from './paletteSettings'
import { clock, type PalKind, paletteGroups, paletteKey, fuzzy, PAL_RECENT, needsSorted, prNo, rowFact, schedName, soon } from './text'
import { Glyph, rollup } from './Glyph'
import { copyDiagnostics, Modal } from './panels'
import { type Action, wsName } from './appCtx'
import { aiOn, botsOn, HOME_ACCOUNT, AGENT_NAMES, recorded, type View } from '../../shared/types'
const LAB_PAGES = [['calendar', 'Calendar', 'calendar'], ['todoList', 'To-dos', 'listChecks'], ['specs', 'Specs & Brainstorms', 'spec']] as const
import { cmdMap, keyShow } from '../../shared/keys'
import { opLeft, opWords, reviewQueue } from '../../shared/nextStep'
import { hasCap } from '../../shared/caps'
import { LAYOUT_PRESETS, paneBeside } from '../../shared/layout'
import { paneTo } from './roving'
import { quietChoices } from '../../shared/tray'
import { neverAsk } from '../../shared/talk'
import { api, bridge, openExternal } from './api'
import { tabGlyph, prNum, appIcon, SCRIPT_ICONS } from './appCtx'

const QUICK_NEW = 'quick-new' // its label is the prompt: never a recent one
export type PaletteItem = { id?: string; label: string; hint?: string; glyph?: string; icon?: IconName; mark?: ReactNode; run: () => void; kind?: PalKind; more?: () => MenuItem[]; find?: string[]; ws?: string; tab?: string; on?: string; acts?: Partial<Record<PreviewAct, () => void>> } // ws, tab: what its preview shows (palettePreview.ts), on: the workspace an action acts on, acts: its preview's buttons; mark: before the hint (its project's); kind: its group (text.ts paletteGroups; none: an action); more: ⇥'s actions (its ⋯ menu); find: links a pasted one matches (a workspace's PRs)

export { fuzzy } from './text' // the palette's matching

// what the palette ran last (labels, newest first; localStorage laki.recent): first in it, and ahead when they match
const recent = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem('laki.recent') ?? '[]')
  } catch {
    return []
  }
}

// ⌘K: groups under headings (text.ts paletteGroups). ⇥ on a workspace or a tab shows its own actions in here (its ⋯
// menu, the same items), filtered as you type; Esc or ⇧⇥ goes back, a submenu goes in with ⇥ or ⏎
type Step = { title: string; items: MenuItem[]; q: string; i: number } // an actions list, and where the one under it was
const acts = (xs: MenuItem[]) => xs.filter((m): m is Extract<MenuItem, { label: string }> => !!m && 'label' in m)
// two columns at 720px and wider (the list, the highlighted item's preview); narrower, a phone's: one
const WIDE = '(min-width: 720px)'
const wideNow = () => matchMedia(WIDE).matches
const wideOn = (f: () => void) => (m => (m.addEventListener('change', f), () => m.removeEventListener('change', f)))(matchMedia(WIDE))
const ACT_WORDS: Record<PreviewAct, string> = { open: 'Open', changes: 'Changes', ship: 'Ship' }
// the preview: Preview's rows, the last lines its agent said, its buttons (⇥ from the box comes here, Esc goes back);
// described-by the box, not live: read when asked, not on every arrow press
function PreviewPane({ pv, id, run, act, more, back }: { pv: Preview | null; id: string; run: string; act: (a: PreviewAct) => void; more?: () => void; back: () => void }) {
  return (
    <div id={id} className="palette-preview" role="region" aria-label="Preview" onKeyDown={e => e.key === 'Escape' && (e.preventDefault(), back())}>
      {pv && (
        <div key={pv.title} className="pv-in">
          <div className="pv-title">{pv.title}</div>
          {pv.sub && <div className="pv-sub muted">{pv.sub}</div>}
          {pv.rows.length > 0 && (
            <dl className="pv-rows">
              {pv.rows.map((r, n) => (
                <div key={`${r.label}-${n}`} className={r.tone ? `pv-${r.tone}` : undefined}>
                  <dt className="muted">{r.label}</dt>
                  <dd>{r.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {pv.tail && <pre className="pv-tail">{pv.tail.join('\n')}</pre>}
          <div className="pv-acts">
            {pv.acts.map(a => (
              <button key={a} type="button" className={a === 'open' ? 'primary' : undefined} onClick={() => act(a)}>
                {a === 'open' ? run : ACT_WORDS[a]}
              </button>
            ))}
            {more && (
              <button type="button" onClick={more}>
                All actions
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
export function Palette({ items, setting, onClose, forName, here, view, onNew }: { items: PaletteItem[]; setting?: (r: SettingRow) => PaletteItem /* F61: a setting's row */; onClose: () => void; forName?: string; here?: string; view?: View | null; onNew?: (project: string, prompt: string) => void }) {
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const [opening, setOpening] = useState(true) // V19: its first screen's stagger (styles.css), only as it opens
  useEffect(() => (t => () => clearTimeout(t))(setTimeout(() => setOpening(false), 250)), [])
  const [steps, setSteps] = useState<Step[]>([])
  const ran = useMemo(recent, [])
  const been = useMemo(() => load<string[]>('laki.visits', []).filter(id => id !== here), []) // App's: the workspaces you opened, the one you're in aside
  const step = steps.at(-1)
  // U6: `new <project> <prompt>`: that workspace made on ⏎, first (shared/batchPrompt.ts quickNew)
  const quick = step || !view || !onNew ? undefined : quickNew(q, view.projects.filter(x => !x.kind))
  const [find, setFind] = useState<{ rows: typeof settingRows }>() // F61: Settings' tables, loaded as this opens
  useEffect(() => void import('./paletteSettings').then(m => setFind({ rows: m.settingRows })), [])
  const groups = useMemo(() => {
    const g = paletteGroups([...items, ...(setting && find ? find.rows(q, view?.settings ?? {}, view?.managed?.keys).map(setting) : [])], q, ran, forName, 8, been)
    return quick ? [{ head: 'New workspace', items: [{ id: QUICK_NEW, label: `New workspace in ${quick.project.name}: ${quick.prompt}`, icon: 'plus' as const, hint: '⏎', run: () => onNew!(quick.project.id, quick.prompt) }] }, ...g] : g
  }, [items, q, ran, been, forName, find, quick?.project.id, quick?.prompt])
  const shown = step ? acts(step.items).filter(m => fuzzy(q, `${m.label} ${m.sub ?? ''}`) > 0) : []
  const list: (PaletteItem | (typeof shown)[number])[] = step ? shown : groups.flatMap(g => g.items)
  const ref = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLInputElement>(null)
  const pane = useRef<HTMLDivElement>(null)
  const pvId = useId()
  const wide = useSyncExternalStore(wideOn, wideNow)
  const cur = step ? undefined : (list[i] as PaletteItem | undefined)
  // the highlighted one's only; its buttons those the item can run (Open always: a Needs you row has no Changes of its own)
  const pv = useMemo(() => (p => p && { ...p, acts: p.acts.filter(a => a === 'open' || !!cur?.acts?.[a]) })(wide && cur && view ? previewOf(cur, view) : null), [wide, cur, view])
  useEffect(() => void ref.current?.querySelector('.sel')?.scrollIntoView({ block: 'nearest' }), [i, steps.length])
  const pick = (x?: PaletteItem) => {
    if (!x) return
    if (x.id !== QUICK_NEW && x.kind !== 'setting')
      try {
        localStorage.setItem('laki.recent', JSON.stringify([x.label, ...recent().filter(l => l !== x.label)].slice(0, PAL_RECENT)))
      } catch {}
    onClose()
    x.run()
  }
  const into = (title: string, xs: MenuItem[]) => (setSteps(s => [...s, { title, items: xs, q, i }]), setQ(''), setI(0))
  const back = () => step && (setSteps(s => s.slice(0, -1)), setQ(step.q), setI(step.i))
  const runAct = (m?: (typeof shown)[number], deeper = false) => {
    if (!m) return
    if (m.items) return into(m.label, m.items)
    if (deeper) return
    onClose()
    m.run()
  }
  const lb = useListbox(list.length, i, step ? `What to do with ${step.title}` : 'Go to')
  const row = (x: PaletteItem | (typeof shown)[number], n: number) => {
    const p = x as PaletteItem
    const m = x as (typeof shown)[number]
    return (
      <div key={x.label + n} className={`palette-item ${n === i ? 'sel' : ''} ${step && m.danger ? 'danger' : ''}`} onMouseMove={() => setI(n)} {...lb.row(n, () => (step ? runAct(m) : pick(p)))}>
        <span className="pg">{x.icon ? <Icon name={x.icon} /> : !step && p.glyph && <Glyph s={p.glyph} />}</span>
        <span className="pl">{x.label}</span>
        <span className="ph muted">
          {x.mark}
          {step ? (m.items ? '›' : m.sub ?? (m.hint === ON ? '✓' : m.hint)) : p.hint}
        </span>
        {!step && p.more && n === i && <span className="palette-tab">⇥</span>}
      </div>
    )
  }
  let n = 0
  return (
    <Modal title="Go to" onClose={onClose} wide loose chromeless className="palette">
      <div className="palette-bar">
      <Icon name="search" size={16} />
      {step ? (
        <span className="palette-pill">
          <button className="ghost" onClick={back} aria-label="Back">
            <Icon name="chevronLeft" size={12} />
          </button>
          {steps.map(s => s.title).join(' › ')}
        </span>
      ) : forName && !q && <span className="palette-pill" title="The workspace you're in comes first">{forName}</span>}
      <input
        ref={box}
        className="palette-input"
        value={q}
        {...lb.box}
        aria-describedby={pv ? pvId : undefined}
        autoFocus
        placeholder={step ? `What to do with ${step.title}…` : 'Workspace, tab or action…'}
        onChange={e => {
          setQ(e.target.value)
          setI(0)
        }}
        onKeyDown={e => {
          const t = e.currentTarget
          const k = paletteKey(e.key, e.shiftKey, { step: !!step, more: !step && !!(list[i] as PaletteItem | undefined)?.more, pane: !!pv, atEnd: t.selectionStart === t.value.length && t.selectionEnd === t.value.length })
          if (k === 'down') setI(n => Math.min(n + 1, list.length - 1))
          else if (k === 'up') setI(n => Math.max(n - 1, 0))
          else if (k === 'enter') step ? runAct(list[i] as (typeof shown)[number]) : pick(list[i] as PaletteItem)
          else if (k === 'back') back()
          else if (k === 'deeper') runAct(list[i] as (typeof shown)[number], true)
          else if (k === 'actions') (x => x?.more && into(x.label, x.more()))(list[i] as PaletteItem)
          else if (k === 'pane') pane.current?.querySelector<HTMLButtonElement>('button')?.focus() // the preview's buttons
          else return
          e.preventDefault()
        }}
      />
      {!wide && <IconButton icon="x" title="Close (Esc)" onClick={onClose} /> /* a phone has no Esc */}
      </div>
      <ResultCount n={list.length} q={q} />
      <div className={`palette-body${wide && !step ? ' two' : ''}`}>
      <div className="palette-list" ref={ref} data-opening={opening ? '' : undefined} {...lb.list}>
        {step
          ? shown.map(m => row(m, n++))
          : groups.map(g => (
              <div key={g.head} className="palette-group" role="group" aria-label={g.head}>
                <div className="palette-head" aria-hidden>{g.head}</div>
                {g.items.map(x => row(x, n++))}
              </div>
            ))}
        {!list.length && <div className="muted pad">Nothing matches.</div>}
        <ScrollEdge end />
      </div>
      {wide && !step && (
        <div ref={pane} className="palette-pane">
          <PreviewPane
            pv={pv}
            id={pvId}
            run={cur && !cur.ws && !cur.tab ? 'Run' : 'Open'}
            act={a => (a === 'open' ? pick(cur) : cur?.acts?.[a] && (onClose(), cur.acts[a]!()))}
            more={cur?.more && (() => (into(cur.label, cur.more!()), box.current?.focus()))}
            back={() => box.current?.focus()}
          />
        </div>
      )}
      </div>
      <div className="palette-foot muted">
        {(step ? [['⏎', 'run'], ['⇧⇥', 'back'], ['Esc', 'back']] : [['⏎', 'open'], ['⇥', 'actions'], ...(pv ? [['→', 'preview']] : []), ['Esc', 'close']]).map(([k, w]) => (
          <span key={k}>
            <kbd>{k}</kbd> {w}
          </span>
        ))}
      </div>
    </Modal>
  )
}

// F61: a setting in ⌘K: a plain switch turns in place (Undo in its toast; ⇥ opens it in Settings), any other opens there lit
export function settingItem({ call, toast, setDialog }: AppCtx, r: SettingRow): PaletteItem {
  const open = () => setDialog({ section: r.sec, ...(r.title && { spot: r.title }) })
  const t = r.toggle
  const set = (on: boolean, then?: () => void) => void call('settingsSet', { [t!.key]: on }).then(then, () => {}) // refused: call said why
  const item = { label: r.title || `Settings: ${r.where}`, kind: 'setting' as const, icon: 'settings' as const, hint: t ? `${t.on ? 'On' : 'Off'} · ${r.where}` : r.title ? r.where : undefined }
  if (!t) return { ...item, run: open }
  return { ...item, run: () => set(!t.on, () => toast(`${r.title}: ${t.on ? 'off' : 'on'}`, () => set(t.on), undefined, true)), more: () => [{ label: 'Open in Settings', icon: 'settings', run: open }] }
}

// ⌘K's items: for the workspace you're in first, then every workspace, tab and action
export function paletteItems(app: AppCtx): PaletteItem[] {
  const { reviewGo, group, accountsOf, achKept, aiDock, allows, call, canOverlap, checkOverlaps, closePreview, closeTabs, copyTab, devRunning, devTab, dock, done, fail, editLayout, editor, editScripts, extMenus, extRun, find, floated, floatTab, flowItems, flowMenu, flowsHere, flowsOn, full, gallery, git, gitOpAct, hereCtx, keyText, kh, layoutMenu, live, needing, needsYou, newTabActions, newWs, nextNeed, openIn, openPort, openProject, order, panelHost, prAct, previewed, prFix, project, projOf, quickNew, restore, run, runFlow, runScript, selectTab, sendLater, setDialog, setFind, setFolded, setOnboard, setSharing, setSideOpen, setTimers, settings, setVideo, setWsId, showInfo, showPanel, sideOpen, specsOn, staleMin, tab, tabMenu, targets, timers, toast, toggleArtifacts, toggleFull, video, view, ws, wsActions, wsMenu } = app
  const items: PaletteItem[] = []
  const cmds = cmdMap(settings.cmdKeys)
  const a = (x: Action & { id?: string; on?: string }) => items.push({ ...x, hint: (x.id && cmds[x.id] && keyShow(cmds[x.id])) || (x.hint ?? 'action') }) // id: a key can be given it (Settings › Keys)
  // U39: words selected in an answer as ⌘K opens (SelPill.tsx): Reply, as their pill does
  const sel = readerSel()
  if (sel) a({ label: `Reply to “${plainLine(sel.text, 50)}”`, icon: 'reply', run: () => app.setReply({ ...sel, quote: true }) })
  // For <workspace>: its next step, only the ones that apply
  if (ws) {
    const wt = view!.tabs.filter(t => t.workspace === ws.id)
    const f = (x: Action) => items.push({ ...x, kind: 'for', on: wsName(ws) })
    const asks = wt.find(t => t.status === 'waiting')
    if (asks) f({ label: `Answer ${asks.name}: ${asks.ask?.question || asks.ask?.options.map(o => o.label).join(' / ') || 'it waits for you'}`, icon: 'bell', run: () => selectTab(asks) })
    const failed = wt.find(t => t.failed)
    if (failed) f({ label: `Continue ${failed.name}: ${failed.failed}`, icon: 'run', run: () => void call('send', { target: failed.id, text: 'continue' }).catch(() => {}) })
    const op = ws.gitOp // a paused rebase, merge, cherry-pick or revert
    if (op) f({ label: op.conflicts.length ? `Resolve: ${opWords(op)}, ${opLeft(op)}` : `Continue: ${opWords(op)}`, icon: op.conflicts.length ? 'conflict' : 'gitBranch', run: () => void gitOpAct(ws, op.conflicts.length ? 'resolve' : 'continue') })
    if (op?.conflicts.length && bridge && hasCap(view, 'conflicts')) f({ label: `Resolve conflicts by hand: ${opLeft(op)}`, icon: 'conflict', run: () => setDialog({ conflicts: ws.id }) })
    if (op) f({ label: `Abort the ${op.kind}…`, icon: 'x', run: () => void gitOpAct(ws, 'abort') })
    const pr = ws.pr?.state === 'OPEN' ? ws.pr : undefined
    if (pr?.checks === 'fail') f({ label: `Fix CI: send ${prNo(pr)}'s failing checks to the agent`, icon: 'ciFail', run: () => void prFix(ws, 'ci') })
    if (pr?.conflict) f({ label: `Resolve conflicts with ${pr.base ?? 'the base'}`, icon: 'conflict', run: () => void prFix(ws, 'conflict') })
    if (pr && !pr.draft && pr.checks === 'pass' && !pr.conflict && pr.ready !== false && allows(ws, 'merge')) f({ label: `Merge ${prNo(pr)}…`, icon: 'pr', run: () => prAct(ws, 'merge') })
    if (ws.kind === 'worktree' && !ws.pr && !ws.prNever && (ws.stat ? ws.stat.files > 0 || ws.stat.dirty > 0 : wt.some(t => t.kind === 'agent' && t.last))) f({ label: 'Ship: commit, push, open a PR', icon: 'ship', run: () => setDialog('ship') })
    if (git && wt.some(t => t.kind === 'agent' && t.done && t.status === 'idle')) f({ label: 'Review changes: the agent is done', icon: 'changes', run: () => showPanel('changes') })
  }
  // Needs you: every other tab of needsYou, in its order
  for (const t of needsSorted(needing, staleMin)) {
    const w = t.workspace !== ws?.id && live.find(w => w.id === t.workspace)
    if (w) items.push({ label: t.status === 'waiting' ? `Answer ${wsName(w)}: ${t.ask?.question || t.ask?.options[0]?.label || 'it waits for you'}` : t.failed ? `${wsName(w)} stopped: ${t.failed}` : t.loop ? `${wsName(w)} loops: ${t.loop.cmd}` : `${wsName(w)} is done`, hint: t.name, glyph: tabGlyph(t), kind: 'needs', tab: t.id, acts: { changes: () => (selectTab(t.id), showPanel('changes')), ship: () => (selectTab(t.id), setDialog('ship')) }, mark: <ProjectMark p={projOf(w)} />, run: () => selectTab(t) })
  }
  // the Review tab's Next (shared/nextStep.ts reviewQueue): the next workspace to review, its Review tab open
  const rq = settings.fullReview !== false ? reviewQueue(view!, ws?.id) : []
  if (rq[0]) a({ label: `Review next: ${wsName(rq[0])}${rq.length > 1 ? ` (${rq.length - 1} more)` : ''}`, icon: 'review', hint: kh('reviewNext'), run: () => reviewGo(rq[0]) })
  if (ws && liveHidden(ws.id)) a({ label: "Show the agent browser's live card here", icon: 'globe', run: () => liveHide(ws.id, false) }) // U310
  if (ws) a({ label: 'Find files…', icon: 'search', hint: kh('files'), run: () => setDialog('files') })
  if (ws) a({ label: 'Search in files…', icon: 'search', tip: "The text of the workspace's files", hint: kh('searchText'), run: () => setDialog('search') })
  for (const w of order) items.push({ kind: 'ws', ws: w.id, acts: { changes: () => (setWsId(w.id), showPanel('changes')), ship: () => (setWsId(w.id), setDialog('ship')) }, more: () => wsMenu(w), label: wsName(w), hint: [(f => f.kind !== 'branch' && f.text)(rowFact(w, view!.tabs.filter(t => t.workspace === w.id))), w.branch || 'folder', prNum(w)].filter(Boolean).join(' · '), glyph: rollup(view!.tabs.filter(t => t.workspace === w.id)), mark: <ProjectMark p={projOf(w)} />, find: [w.pr?.url, w.prUrl, w.issue?.url, ...(w.related ?? [])].filter((u): u is string => !!u), run: () => setWsId(w.id) })
  // ⇥'s actions only on the open workspace's tabs: tabMenu splits and moves in its layout (another's: no tab found)
  for (const t of view?.tabs ?? []) {
    const w = live.find(w => w.id === t.workspace)
    if (w) items.push({ kind: 'tab', tab: t.id, acts: { changes: () => (selectTab(t.id), showPanel('changes')), ship: () => (selectTab(t.id), setDialog('ship')) }, more: t.workspace === ws?.id ? () => tabMenu([t.id]) : undefined, label: `${wsName(w)} / ${t.name}`, hint: t.last ? t.last.slice(0, 80) : 'tab', glyph: tabGlyph(t), mark: <ProjectMark p={projOf(w)} />, run: () => selectTab(t.id) })
  }
  // F79: a project's page, a scheduled task, a workflow by its name (what Recording mode hides left out)
  const place = (it: Omit<PaletteItem, 'kind'>) => items.push({ ...it, kind: 'place' })
  const seen = view && recorded(view)
  const pname = (id?: string) => seen?.projects.find(p => p.id === id)?.name
  for (const p of seen?.projects ?? []) {
    if (p.kind || p.archived) continue
    const mine = seen!.workspaces.filter(w => w.project === p.id && !w.archived)
    const need = seen!.tabs.filter(t => mine.some(w => w.id === t.workspace) && needsYou(t)).length
    place({ label: `Project: ${p.name}`, hint: [`${mine.length} workspace${mine.length === 1 ? '' : 's'}`, need && `${need} need${need === 1 ? 's' : ''} you`].filter(Boolean).join(' · '), mark: <ProjectMark p={p} />, run: () => setDialog({ project: p.id }) })
  }
  for (const s of seen?.schedules ?? []) if (!s.archived && (!s.project || pname(s.project))) place({ label: `Scheduled: ${schedName(s, view?.widgets)}`, icon: 'clock', hint: [s.on ? s.next && `next ${soon(s.next)}` : 'off', pname(s.project)].filter(Boolean).join(' · '), run: () => setDialog({ schedules: '', edit: s.id }) })
  if (flowsOn) for (const f of flowItems) if (f.source !== 'builtin' && (!f.project || pname(f.project))) place({ label: `Workflow: ${f.name}`, icon: 'flow', hint: f.stats?.paused ? 'paused' : (pname(f.project) ?? 'yours'), run: () => setDialog({ workflows: '', wf: { id: f.id, source: f.source, ...(f.project && { project: f.project }) } }) })
  a({ label: 'Next that needs you', icon: 'bell', hint: kh('next'), run: nextNeed })
  a({ label: 'Search chats', icon: 'search', hint: kh('chatSearch'), run: () => setDialog('chats') })
  a({ id: 'shown', label: 'Recently shown: what agents opened in Laki', icon: 'eye', run: () => setDialog('shown') })
  if (hasCap(view, 'ws.overview')) a({ label: 'Branches behind their base…', icon: 'gitCompare', tip: 'Every session against its base, fetched now; Update all merges the clean ones and asks an agent only where it conflicts', run: () => setDialog('branches') })
  a({ label: 'Recent actions', icon: 'history', tip: 'Undo what you did in the last 30 minutes, and read an error again', run: () => setDialog('recent') })
  if (bridge && (settings.devMode || seen?.scriptRuns)) a({ label: 'Setup & teardown logs', icon: 'file', tip: 'What each script printed and how it ended', run: () => setDialog('scriptLogs') })
  if (hasCap(view, 'drafts')) a({ label: 'Drafts: every unsent message', icon: 'pencil', tip: 'What is typed in each tab\'s box and not sent: edit, send or delete them', run: () => setDialog('drafts') })
  for (const { w, m } of extMenus('palette', ws)) a({ label: `${w.name}: ${m.title}`, icon: 'panel', hint: m.key ? keyText(m.key) : 'extension', run: () => void extRun(w, m, hereCtx()) })
  if (group && tab && !('tab' in group)) for (const [dir, id, word] of [['left', 'paneLeft', 'to the left'], ['right', 'paneRight', 'to the right'], ['up', 'paneUp', 'above'], ['down', 'paneDown', 'below']] as const) (to => to && a({ label: `The pane ${word}`, icon: 'splitRight', hint: kh(id), run: () => (setDialog(null), paneTo(app, to)) }))(paneBeside(group, tab.id, dir)) // U177
  a({ label: full ? 'Exit full screen' : 'Full screen: just this tab', icon: full ? 'minimize' : 'maximize', hint: kh('full'), run: () => toggleFull() })
  if (aiOn(settings)) a({ id: 'aiLater', label: 'Ask Laki AI later…', icon: 'timer', run: () => sendLater('ai') })
  if (aiOn(settings) && settings.ai?.float !== false && aiDock) a({ label: 'Float the Laki AI button again', icon: 'popOut', run: () => dock(false) }) // minimized: where no status bar shows it too
  if (ws?.storage) a({ label: gallery === ws.id ? 'Hide artifacts' : 'Show artifacts', icon: 'image', hint: kh('artifacts'), run: toggleArtifacts })
  for (const race of new Set(live.flatMap(w => (w.race ? [w.race] : [])))) {
    const w = live.find(w => w.race === race)!
    a({ label: `Compare the race: ${wsName(w).replace(/-[^-]+$/, '')}`, icon: 'race', run: () => setDialog({ compare: race }) })
  }
  a({ label: 'New workspace', icon: 'plus', hint: kh('newWs'), run: () => newWs(ws?.project) })
  a({ label: 'Open project folder…', icon: 'folderPlus', hint: '⌘O', run: openProject })
  a({ id: 'terminal', label: 'New terminal (in your home folder)', icon: 'terminal', run: () => quickNew('shells') })
  a({ id: 'start', label: 'Get started: the first steps', icon: 'check', run: () => (setOnboard(o => ({ ...o, off: false })), setDialog('onboard')) })
  a({ id: 'browser', label: 'New browser', icon: 'globe', run: () => quickNew('browsers') })
  a({ id: 'ssh', label: 'Open a project over SSH…', icon: 'server', run: () => setDialog('project') })
  // U8: Stop all agents, Quiet
  if (app.view?.tabs.some(t => t.kind === 'agent' && t.status === 'running')) a({ label: 'Stop all agents: every turn under way', icon: 'stopCircle', hint: kh('stopAll'), run: () => void app.stopAllAsk() })
  // X32: a rule for the night in a line, and each live one's Clear
  a({ label: 'Temporary rule…', icon: 'shield', hint: 'until 9:00, don’t push', run: () => void askText('A rule until a time', { placeholder: 'Until 9:00, don’t push', text: 'Its permission asks get a line on their card: Deny with note, Allow anyway. A day at most.', ok: 'Add' }).then(t => void (t?.trim() && call<{ pattern: string; until: number; silent?: number }>('guardAdd', { text: t }).then(g => app.toast(`Until ${clock(g.until)}: no ${g.pattern} without your word${g.silent ? `. ${neverAsk(g.silent)}` : ''}`), (e: Error) => app.toast(e.message)))) })
  for (const g of app.view?.tempGuards ?? []) a({ label: `Clear rule: ${g.note.replace(/^You said: /, '')}`, icon: 'shield', hint: `until ${clock(g.until)}`, run: () => void call('guardRm', { id: g.id }).catch((e: Error) => app.toast(e.message)) })
  if (app.view?.dnd) a({ label: 'Quiet: end now', icon: 'moon', run: () => void call('dndSet', { off: true }).catch(() => {}) })
  else for (const c of quietChoices()) a({ label: `Quiet ${c.label}`, icon: 'moon', hint: 'no notifications', run: () => void call('dndSet', c.o).then(() => app.toast(`Quiet ${c.label}: a summary follows`)).catch(() => {}) })
  if (bridge) a({ id: 'clone', label: 'Clone a repository… (a URL, or owner/repo)', icon: 'github', run: () => setDialog('clone') })
  if (desktopsOn(view)) for (const d of desktopsOf(view!.desktops)) if (d.id !== desktopNow(view).id) a({ label: `Desktop: ${d.name}`, icon: 'layers', hint: 'Desktops', run: () => desktopGo(d.id) })
  if (ws && briefsHere(view, ws)) {
    const brief = (id?: string) => setDialog({ brief: { ws: ws.id, ...(tab?.workspace === ws.id && { tab: tab.id }), ...(id ? { id } : { made: Date.now() }) } })
    a({ label: `New ${BRIEF.toLowerCase()}…`, icon: 'filePlus', hint: BRIEF, run: () => brief() })
    for (const b of briefsOf(ws.id)) a({ label: `${BRIEFS}: ${b.title}`, icon: 'fileText', hint: b.sent ? 'sent' : BRIEF, run: () => brief(b.id) })
  }
  if (desktopsOn(view)) a({ label: 'New desktop…', icon: 'layers', hint: 'Desktops', run: () => desktopNew(call as (m: string, o: object) => Promise<unknown>) })
  if (bridge && hasCap(view!, 'projectNew')) a({ id: 'newProject', label: 'New project… (an empty folder with git)', icon: 'filePlus', run: () => setDialog('newProject') })
  a({ label: 'Settings', icon: 'gear', hint: kh('settings'), run: () => setDialog('settings') })
  a({ id: 'themes', label: 'Themes: change how Laki looks', icon: 'palette', run: () => setDialog({ section: 'appearance', spot: 'Theme' }) }) // Settings › Appearance, at its Theme card, lit
  a({ id: 'schedules', label: 'Scheduled tasks', icon: 'clock', run: () => setDialog('schedules') })
  a({ id: 'board', label: 'Board: every workspace by where it is, and to-dos', icon: 'board', run: () => setDialog('board') })
  a({ id: 'watch', label: 'Watch: every agent at work, big, to read from across the room', icon: 'eye', run: () => setDialog('watch') })
  a({ id: 'agentMap', label: 'Agent map: every workspace as a star map or a village, what needs you in the corner', icon: 'globe', run: () => (localStorage.setItem('laki.boardLook', 'map'), window.dispatchEvent(new CustomEvent('laki-board-look', { detail: 'map' })), setDialog('board')) }) // #7: the Board's Map
  if (!achKept.off) a({ id: 'achievements', label: 'Achievements: what to try next', icon: 'trophy', run: () => setDialog('achievements') })
  if (specsOn) a({ id: 'specs', label: 'Specs & Brainstorms: requirements to implement, ideas to explore', icon: 'spec', run: () => setDialog({ specs: '' }) })
  if (flowsOn) a({ id: 'workflows', label: 'Workflows: blocks Laki runs for a task, and their runs', icon: 'flow', run: () => setDialog({ workflows: '' }) })
  // Run workflow: each one, in the selected workspace (none, or one it can't run in: the Run sheet asks)
  const flowWs = flowsOn && ws && flowMenu(ws).length ? ws : undefined
  if (flowsOn) for (const f of flowWs ? flowsHere(flowWs) : flowItems) if (!f.problems.length) a({ label: `Run workflow: ${f.name}`, icon: 'flow', hint: flowWs ? wsName(flowWs) : 'workflow', run: () => runFlow(f, flowWs?.id) })
  if (settings.birdView !== false) a({ id: 'bird', label: 'Bird view: every live session and its screen', icon: 'eye', run: () => setDialog('bird') })
  a({ id: 'usage', label: 'Usage: tokens and cost by day and model', icon: 'activity', run: () => setDialog('usage') })
  if (settings.calendar !== false) a({ id: 'calendar', label: 'Calendar: scheduled tasks and reminders by week or month', icon: 'calendar', run: () => setDialog('calendar') })
  if (settings.desk !== false) a({ id: 'desk', label: 'My Desk: your extensions as tiles, an overview of what is going on', icon: 'desk', run: () => setDialog('desk') })
  if (settings.notes !== false) a({ id: 'notes', label: 'Notes: your own, for any project', icon: 'note', run: () => setDialog({ note: '' }) })
  if (view?.glance) a({ id: 'glance', label: 'Glance: cards your bots and agents keep', icon: 'grid', run: () => setDialog('glance') })
  if (settings.todoList !== false) a({ id: 'todos', label: 'To-dos: your checklist', icon: 'listChecks', run: () => setDialog('todos') })
  // a Labs page that's off (a new install's): found here still, turned on from here
  for (const [k, label, icon] of LAB_PAGES) if (settings[k] === false) a({ label: `Turn on ${label} (Labs)`, icon, hint: 'Settings › General › Pages', run: () => void call('settingsSet', { [k]: true }).catch(() => {}) })
  for (const [k, label, icon] of [['workflows', 'Workflows', 'flow'], ['desk', 'My Desk', 'desk'], ['notes', 'Notes', 'note']] as const) if (settings[k] === false) a({ label: `Turn on ${label}`, icon, hint: 'Settings › General › Pages', run: () => void call('settingsSet', { [k]: true }).catch(() => {}) }) // core, not Labs: still found here once off
  if (aiOn(settings)) a({ id: 'ai', label: 'Laki AI: ask Laki to work your agents, and what it cost', icon: 'ai', run: () => setDialog('ai') })
  if (botsOn(settings)) {
    a({ label: 'Bots: your assistants', icon: 'robot', run: () => setDialog({ bots: '' }) })
    a({ label: 'New bot…', icon: 'plus', run: () => setDialog({ bots: 'new' }) })
    // K10: Ask a bot from anywhere: pick it (one: that one), say it; its answer in its chat, a toast's Open a click away.
    // In a workspace: about that one (its name and id first, which its tools take)
    const askBot = (about?: { id: string; name: string }) =>
      void (async () => {
        const on = (view?.bots ?? []).filter(b => !b.off)
        if (!on.length) return setDialog({ bots: 'new' })
        const id = on.length === 1 ? on[0].id : await askPick('Ask a bot', { options: on.map(b => ({ value: b.id, label: b.name })), ok: 'Next' })
        const b = on.find(x => x.id === id)
        const text = b && (await askText(`Ask ${b.name}`, { multi: true, ok: 'Send', placeholder: about ? `About ${about.name}: what to do or find out` : 'A task or a question' }))
        if (!b || !text?.trim()) return
        // its answer comes when its turn ends: Sent once it wasn't refused at once (its spend a day, Laki AI off)
        let refused = false
        call('botAsk', { id: b.id, text: about ? `About the workspace ${about.name} (${about.id}): ${text.trim()}` : text.trim(), queue: true }).catch(e => ((refused = true), fail(e)))
        setTimeout(() => !refused && app.toast(`Sent to ${b.name}`, () => setDialog({ bots: b.id }), 'Open'), 500)
      })()
    a({ label: 'Ask a bot…', icon: 'robot', hint: 'its answer in its chat', run: () => askBot() })
    if (ws) a({ label: `Ask a bot about ${wsName(ws)}…`, icon: 'robot', run: () => askBot({ id: ws.id, name: wsName(ws) }) })
    a({ label: 'What did my bots do', icon: 'history', hint: 'the last 24 hours, from their Activity', run: () => (keep('laki.digestAsk', true), dispatchEvent(new Event('laki-bots-digest')), setDialog({ bots: '' })) }) // U12: the page reads it as it opens, or hears it open
    a({ label: 'Bots: Board', icon: 'board', hint: 'Needs you · Working · Waiting', run: () => setDialog({ bots: '', board: true }) }) // U9
    a({ label: settings.botsPaused ? 'Bots: Resume all' : 'Bots: Pause all', icon: settings.botsPaused ? 'run' : 'pause', hint: settings.botsPaused ? 'each hears where its workspaces stand' : 'your messages still go', run: () => void call('botsPause', { on: !settings.botsPaused }).then(r => app.toast(r.paused ? 'Bots paused' : 'Bots resumed'), (e: Error) => app.toast(e.message)) }) // R15
    for (const b of view?.bots ?? []) a({ label: `Bot: ${b.name}`, icon: 'robot', hint: b.state === 'asks' ? 'asks you' : b.state === 'working' ? 'working' : undefined, run: () => setDialog({ bots: b.id }) })
  }
  a({ label: "Release notes: what's new in Laki", icon: 'file', run: () => setDialog({ section: 'notes' }) })
  for (const w of view?.widgets ?? []) if (w.on && w.full && (!w.project || w.project === ws?.project)) a({ label: `Extension: ${w.name}`, icon: 'panel', run: () => setDialog({ widget: w.id }) })
  a({ id: 'extensions', label: 'Extensions (plugins): settings, reload, delete', icon: 'panel', run: () => setDialog({ section: 'widgets' }) })
  a({ id: 'newExtension', label: aiOn(settings) ? 'New extension…: make one with Laki AI, on its page' : 'New extension…: its page, the prompt for any AI chat', icon: 'plus', run: () => setDialog({ extension: '' }) })
  if (bridge) a({ id: 'starters', label: 'New extension from a starter…: each one shown on its sample data', icon: 'plus', run: () => setDialog('starters') })
  if (hasCap(view, 'widget.order') && view?.widgets?.some(w => w.on)) a({ id: 'editLayout', label: "Edit extensions' layout: drag them between the sidebar, the bars, the rail and the foot", icon: 'panel', run: () => editLayout(true) })
  a({ id: 'uikit', label: 'UI kit: the elements an extension is made of, each with its JSON', icon: 'panel', run: () => setDialog({ uikit: true }) })
  a({ id: 'icons', label: 'Icons: every icon an extension can use, by name', icon: 'smile', run: () => setDialog({ uikit: true, icons: true }) })
  a({ id: 'extCan', label: 'What an extension can do: run in the background, notify, dialogs, alerts, control Laki…', icon: 'puzzle', run: () => setDialog({ uikit: true, can: true }) })
  a({ id: 'resources', label: 'Resources: memory and CPU by tab', icon: 'memory', run: () => setDialog({ section: 'resources' }) })
  a({ label: "Security: what's open", icon: 'lock', run: () => setDialog({ section: 'security' }) }) // Settings › Security's What's open
  a({ label: 'Help: keys and commands', icon: 'help', hint: kh('help'), run: () => setDialog('help') })
  a({ id: 'about', label: 'About Laki', icon: 'info', run: () => setDialog('about') })
  if (bridge) a({ id: 'diagnostics', label: 'Copy diagnostics: versions, checks and logs for a bug report (redacted)', icon: 'copy', run: () => void copyDiagnostics().then(() => done('Diagnostics copied: paste them in a bug report'), fail) })
  // Needs you's own fold stays as you left it (it's not a project): collapsed, it stays so as new asks come in
  a({ id: 'collapseAll', label: 'Collapse all projects', icon: 'chevronRight', run: () => setFolded(f => [...f.filter(x => x === 'needs'), ...(view?.projects.map(p => p.id) ?? [])]) })
  a({ id: 'expandAll', label: 'Expand all projects', icon: 'chevron', run: () => setFolded(f => f.filter(x => x === 'needs')) })
  a({ label: sideOpen ? 'Hide sidebar' : 'Show sidebar', icon: 'sidebar', hint: kh('sidebar'), run: () => setSideOpen(o => !o) })
  a({ label: video ? 'Another YouTube video…' : 'Watch a YouTube video…', icon: 'youtube', run: () => setDialog('video') })
  if (video) a({ label: 'Close the video', icon: 'x', run: () => setVideo(null) })
  const ticking = timers.filter(t => t.then !== 'remind').length // reminders stay
  if (ticking) a({ label: ticking > 1 ? 'Stop all timers' : 'Stop the timer', icon: 'stop', run: () => setTimers(l => l.filter(t => t.then === 'remind')) })
  a({ id: 'timer', label: 'Start a timer…', icon: 'timer', run: () => setDialog('timer') })
  if (ws) a({ id: 'remind', label: `Remind me about ${wsName(ws)}…`, icon: 'timer', run: () => setDialog({ remind: ws.id }) })
  a({ label: find ? 'Stop filtering the sidebar' : 'Filter the sidebar…', icon: 'filter', run: () => (setSideOpen(true), setFind(f => (f ? null : { q: '' }))) })
  if (!view?.remote) {
    // the way Settings has it: Laki's PIN, or the saved email
    if (settings.remoteAuth === 'tailscale') a({ label: `Start remote access ${settings.remoteFunnel ? 'on the internet (Tailscale Funnel)' : 'on your tailnet'}, 1 hour`, icon: 'link', run: () => (call('remoteStart', { hours: 1, via: 'tailscale', pin: !!(settings.remoteTsPin || settings.remoteFunnel), funnel: !!settings.remoteFunnel }).catch(() => {}), setDialog({ section: 'remote' })) })
    else if (settings.remoteAuth === 'domain') a({ label: 'Start remote access on your domain, 1 hour', icon: 'link', run: () => (call('remoteStart', { hours: 1, host: settings.remoteHost ?? '' }).catch(() => {}), setDialog({ section: 'remote' })) })
    else if (settings.remoteAuth === 'pin' || settings.remoteAuth === 'lan') a({ label: `Start remote access ${settings.remoteAuth === 'lan' ? 'on your local network' : 'with a PIN'}, 1 hour`, icon: 'link', run: () => (call('remoteStart', { hours: 1, pin: true, ...(settings.remoteAuth === 'lan' && { via: 'lan' }) }).catch(() => {}), setDialog({ section: 'remote' })) })
    else if (settings.remoteMail) a({ label: `Start remote access for ${settings.remoteMail}, 1 hour`, icon: 'link', run: () => (call('remoteStart', { hours: 1, mail: settings.remoteMail }).catch(() => {}), setDialog({ section: 'remote' })) })
    a({ id: 'remote', label: 'Remote access…', icon: 'link', run: () => setDialog({ section: 'remote' }) })
  } else {
    a({ label: 'Remote access: the link and QR code', icon: 'link', run: () => setDialog({ section: 'remote' }) })
    a({ id: 'remoteStop', label: 'Stop remote access', icon: 'stop', danger: true, run: () => call('remoteStop').catch(() => {}) })
  }
  a({ id: 'notify', label: `Turn macOS notifications ${settings.notify === false ? 'on' : 'off'}`, icon: 'bell', run: () => call('settingsSet', { notify: settings.notify === false }).catch(() => {}) })
  a({ id: 'recording', label: `Recording mode ${settings.recording ? 'off: show private workspaces' : 'on: hide private workspaces'}`, icon: 'lock', run: () => call('settingsSet', { recording: !settings.recording }).catch(() => {}) })
  a({ id: 'broadcast', label: `Broadcast mode ${settings.broadcast ? 'off: show secrets and private details' : 'on: cover secrets and private details'}`, icon: 'lock', run: () => call('settingsSet', { broadcast: !settings.broadcast }).catch((e: Error) => console.warn(`broadcast: ${e.message}`)) })
  if (ws) {
    const aw = (x: Action & { id?: string }) => a({ ...x, on: wsName(ws) }) // its preview says what it acts on
    newTabActions.forEach(x => aw({ ...x, label: `New tab: ${x.label}` }))
    for (const x of targets) aw({ label: `Open in ${x.name}`, icon: appIcon(x.id), hint: x.id === editor ? '⌘E' : undefined, run: () => openIn(x.id) })
    aw({ id: 'openPort', label: `Open localhost:${ws.port} ($PORT)`, icon: 'link', run: () => openPort(ws.port) })
    aw({ label: 'Files', icon: 'file', hint: kh('panel'), run: () => showPanel('files') })
    if (git) (on => aw({ label: on ? 'Hide ignored files' : 'Show ignored files', icon: 'eye', tip: 'In Files: what git ignores (.env, build output, logs), dimmed', run: () => (keep('laki.filesIgnored', !on), window.dispatchEvent(new Event('laki-ignored')), showPanel('files')) }))(load('laki.filesIgnored', false))
    if (bridge?.floatPanel) aw(panelHost.out ? { label: 'Bring the side panel back', icon: 'popIn', tip: 'From its own window into this one', run: () => panelHost.float(false) } : { label: 'Move the side panel to its own window', icon: 'popOut', tip: 'Changes, Files, Review and Preview in a window of their own, say on another screen; it follows this window\'s workspace', run: () => panelHost.float() })
    if (git) aw({ label: 'Changes', icon: 'changes', hint: '⌘D', run: () => showPanel('changes') })
    if (git) aw({ id: 'showGenerated', label: 'Show generated files in diffs', icon: 'package', tip: 'Changes and Review: open the lock files and linguist-generated ones they fold', run: () => window.dispatchEvent(new Event('laki-show-generated')) }) // Diff.tsx useGenerated
    if (git && project) (on => aw({ id: 'hideSpace', label: on ? 'Show whitespace in diffs' : 'Hide whitespace in diffs', icon: 'alignLeft', tip: 'Changes and Review: changes of indents and spaces only (git diff -w), kept for this project', run: () => (keep('laki.hideSpace', (x => (on ? delete x[project.id] : (x[project.id] = true), x))(load<Record<string, boolean>>('laki.hideSpace', {}))), window.dispatchEvent(new Event('laki-hide-space'))) }))(load<Record<string, boolean>>('laki.hideSpace', {})[project.id] === true) // Diff.tsx useHideSpace's
    if (git) aw({ id: 'review', label: 'PR comments: checks and threads', icon: 'review', run: () => showPanel('review') })
    aw({ label: 'Workspace info', icon: 'info', hint: kh('info'), run: () => showInfo(true) })
    if (tab?.kind === 'agent') aw({ label: tab.bell ? 'Bell off: no one-time notification' : 'Tell me when this one finishes', icon: tab.bell ? 'bellOff' : 'bell', run: () => void call('tabBell', { id: tab.id, on: !tab.bell }).catch(fail) }) // T16
    if (tab) aw({ id: 'copyTab', label: "Copy the tab's contents: its whole terminal as text", icon: 'copy', run: () => copyTab(tab) })
    if (tab && bridge?.floatTab) aw(floated.includes(tab.id) ? { id: 'floatTab', label: 'Bring the tab back from its own window', icon: 'popIn', run: () => floatTab(tab.id, false) } : { id: 'floatTab', label: 'Float the tab in its own window', icon: 'popOut', run: () => floatTab(tab.id) })
    aw({ id: 'run', label: ws.run ? 'Run the run script' : 'Set a run script…', icon: 'run', run: ws.run ? run : editScripts })
    if (devRunning) aw({ id: 'stopRun', label: 'Stop the run script', icon: 'stop', run: () => api.send('input', { tab: devTab!.id, data: '\x03' }) })
    for (const k of ws.scripts ?? []) aw({ id: `script-${k}`, label: `Run the ${k} script`, icon: SCRIPT_ICONS[k], run: () => runScript(ws, k) })
    if (ws.kind === 'worktree') aw({ id: 'ship', label: 'Ship: commit, push, open a PR', icon: 'ship', run: () => setDialog('ship') })
    wsActions.forEach(aw)
    if (canOverlap(ws)) aw({ id: 'overlaps', label: 'Check overlaps…', icon: 'gitCompare', run: () => checkOverlaps(ws) })
    if (tab && !tab.share) aw({ id: 'share', label: 'Share live view…', icon: 'globe', run: () => setSharing(tab.id) })
    const layouts = layoutMenu()
    for (const p of LAYOUT_PRESETS) {
      const m = layouts.find((x): x is Extract<MenuItem, { run: () => void }> => !!x && 'label' in x && x.label === p.name && !!x.run)
      if (m) aw({ id: `layout-${p.id}`, label: `Layout: ${p.name}`, icon: m.icon ?? 'layers', run: m.run })
    }
    if (previewed) aw({ label: 'Close the file preview', icon: 'x', hint: kh('closeTab'), run: closePreview })
    if (tab) aw({ label: `Close ${tab.name}`, icon: 'x', hint: previewed ? undefined : kh('closeTab'), run: () => closeTabs([tab]) })
    if (ws.pr) aw({ id: 'openPR', label: `Open PR #${ws.pr.number}`, icon: 'pr', run: () => openExternal(ws.pr!.url) })
    for (const p of ws.ports) aw({ label: `Open localhost:${p}`, icon: 'link', run: () => openExternal(`http://localhost:${p}`) })
    if (project && !project.kind) aw({ id: 'projectSettings', label: `Project settings: ${project.name}`, icon: 'settings', run: () => setDialog({ settings: project.id }) })
  }
  ;(n => n && a({ label: 'Archived workspaces…', icon: 'archive', hint: `${n} archived`, tip: 'All of them, every project: search, Restore, Delete', run: () => setDialog('archived') }))(view?.workspaces.filter(w => w.archived && !w.term).length)
  for (const w of view?.workspaces.filter(w => w.archived) ?? []) a({ label: `Restore ${wsName(w)}`, icon: 'restore', hint: 'archived', run: () => restore(w.id) })
  // the default account for new sessions (Settings › Agents & profiles)
  for (const agent of ['claude', 'codex'] as const)
    for (const x of accountsOf(agent))
      if ((settings.accountUse?.[agent] ?? HOME_ACCOUNT) !== x.id) a({ label: `Switch ${AGENT_NAMES[agent]} to ${x.name}`, icon: 'agent', hint: 'new sessions', run: () => (was => call('settingsSet', { accountUse: { ...settings.accountUse, [agent]: x.id } }).then(() => accountSwitched(view!, call, toast, agent, was, x.name), () => {}) /* call says why */)(settings.accountUse?.[agent] ?? HOME_ACCOUNT) })
  return items
}
