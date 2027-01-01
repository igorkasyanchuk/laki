// Specs & Brainstorms (off only by Settings › General › Pages; the rail's Specs, a project's Specs tab, ⌘K): a project's
// requirements written like a Notion page (SpecEditor: BlockNote, specdrop's diagrams), and brainstorms Laki AI
// explores into the same folder: ideas.md (mermaid diagrams and mind maps), prototype-*.html (each in a sandboxed
// frame the daemon serves), *.diagram.json. Each is a folder outside the repo (daemon/plans.ts); a spec's Start opens
// the new-workspace page with a prompt naming its README.md; a brainstorm has its own chat with Laki AI in a side panel
// (daemon/ai.ts: it ends after 12 hours unused). New ones start empty or from a template (Templates, settings.planTemplates).
// Loaded as the page opens (App's lazy import).
import type { Call } from '../../shared/api'
import { sendKeyName, sendTip } from '../../shared/keys'
import { lazy, memo, type MouseEvent, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { BRAINSTORM_OUTPUT, brainstormPrompt, PLAN_ASKS, PLAN_CHAT_IDLE, PLAN_TEMPLATES, planChat, planRef } from '../../shared/plans'
import { type AiMsg, PLAN_KINDS, type Plan, type PlanFile, type PlanKind, type PlanTemplate, type Project } from '../../shared/types'
import { ago } from '../../shared/widget'
import { Message, openAsks, type Picks, Tools, turns, yourMsgs } from './Ai'
import { chatActs } from './UserMsg'
import { bridge, daemonBase } from './api'
import { followChat } from './aiChat'
import { DiagramEditor, DiagramLinksCtx, DiagramView } from './diagram'
import { type DiagramLinks, type Step, stepsOf } from './nodeState'
import type { SpecMention } from './nodeState'
import { Markdown } from './MarkdownView'
import './plans.css'
import { Modal } from './panels'
import { sizeText } from '../../shared/small'
import type { PdfDoc } from '../../daemon/pdf'
import './pagetitle.css'
import { ReadDiagram, SpecEditor, useEscape } from './SpecEditor'
import { specLink } from './links'
import { Composer, PromptInput, useDraft } from './PromptInput'
import { normalizeDiagram } from './specmd'
import { outView } from './shownView'
import { CsvTable } from './SidePanel'
import { csvSep, jsonOf, parseCsv, shortPath } from './text'
import { keyTip, chooseRows, Edge, Ghosts, ask, Icon, IconButton, keep, load as stored, type MenuItem, Page, ScrollEdge, useMenu } from './ui'
import { DiffFind } from './Diff'

const JsonView = lazy(() => import('./JsonView')) // F70: with the first .json

export type SpecsApi = {
  call: Call
  aiOn: boolean
  start: (p: Plan) => void // a spec's Start: the new-workspace page, its prompt filled in
  aiSettings: () => void
  templates: PlanTemplate[] // planTemplates(settings)
  saveTemplates: (t: PlanTemplate[]) => void
  copy: (text: string) => void
  reveal: (path: string) => void
  full: boolean // the app's full screen (⌘⇧⏎): only the page, no sidebar or rail
  toggleFull: () => void
  links?: (steps: Step[]) => DiagramLinks // V21: a diagram node's state and its open, from the view (Dialogs)
  pinned?: (r: Ref) => boolean // on the rail (the rail on: App passes these)
  pin?: (r: Ref & { title: string }, on: boolean) => void
  toProject?: (p: Plan, e: MouseEvent) => void // A23: a bot's page's Move to project… (a copy into a project's specs)
  promoteWith?: boolean // F93: it takes files to include
  promote?: (r: Ref, include?: string[]) => Promise<Plan> // F69: a brainstorm as a new spec (an older daemon: none)
  mentions?: () => SpecMention[] // U25: what @ offers in the editor (workspaces, PRs, bots: the view's; the page adds its specs)
}
type Ref = { project: string; kind: PlanKind; slug: string }
// key: its prototypes' pages'; readmeAt: README.md's time; undo: Laki AI's or an agent's change to it can be taken back (since when)
type Got = { plan: Plan; doc: { title?: string; blocks?: unknown[] } | null; markdown: string; outside: boolean; readmeAt: number; undo?: number; files: PlanFile[]; key?: string }
const KIND_WORDS: Record<PlanKind, [string, string]> = { spec: ['Specs', 'spec'], brainstorm: ['Brainstorms', 'brainstorm'] }
const KIND_SAYS: Record<PlanKind, string> = {
  spec: 'Requirements for a task, written like a Notion page: text, checklists, images, diagrams. Start a workspace from one, or point any agent at it.',
  brainstorm: 'An idea to explore: Laki AI writes options, diagrams, a mind map and clickable prototypes beside it.',
}
// the list's header: one text for every kind, so it doesn't jump as the kind changes
const ALL_SAYS = 'Specs are requirements for a task, written like a Notion page; brainstorms are ideas Laki AI explores with options, diagrams and prototypes. Each is a folder outside your repo that any agent can read.'
const kindIcon = (k: PlanKind) => (k === 'spec' ? 'spec' : 'bulb')

// two levels, as breadcrumbs in the page's header: the list (both kinds in one, newest first: a filter, a kind, a
// project, New ▾) and one spec or brainstorm alone, the page's whole width (and the window's, with the app's full
// screen); Templates is the New menu's
// at: where it opens and where Back or Forward goes (project: the list's; of: an open one's, else project's); onNav:
// each move here, so App's history has the list, each spec or brainstorm opened and the templates as places
export type SpecsAt = { project?: string; of?: string; kind?: PlanKind; slug?: string; templates?: boolean }
const placeOf = (sel: Ref | null, templates: boolean) => (sel ? JSON.stringify([sel.project, sel.kind, sel.slug]) : templates ? 'templates' : '')
export function SpecsPage({ projects, at, api, onNav, onClose }: { projects: Project[]; at?: SpecsAt; api: SpecsApi; onNav?: (to: Omit<SpecsAt, 'project'>) => void; onClose: () => void }) {
  const [list, setList] = useState<Plan[] | null>(null)
  const [level, setLevel] = useState<'templates' | null>(at?.templates ? 'templates' : null) // null: the list
  const [only, setOnly] = useState<PlanKind | ''>(at?.kind && !at.slug ? at.kind : '') // the list's kind, '' both
  const [menu, openMenu] = useMenu()
  const [project, setProject] = useState(at?.project && projects.some(p => p.id === at.project) ? at.project : '')
  const [q, setQ] = useState('')
  const asked = (a?: SpecsAt): Ref | null => ((of => (of && a?.kind && a.slug ? { project: of, kind: a.kind, slug: a.slug } : null))(a?.of ?? a?.project))
  const [sel, setSel] = useState<Ref | null>(() => asked(at))
  const [selTitle, setSelTitle] = useState('')
  const here = placeOf(sel, level === 'templates')
  const there = placeOf(asked(at), !!at?.templates)
  const told = useRef(there)
  useEffect(() => {
    if (told.current === here) return
    told.current = here
    onNav?.(sel ? { of: sel.project, kind: sel.kind, slug: sel.slug } : level === 'templates' ? { templates: true } : {})
  }, [here])
  useEffect(() => {
    if (told.current === there) return // its own move, come back as at
    told.current = there
    setSelTitle('')
    setSel(asked(at))
    setLevel(at?.templates ? 'templates' : null)
    if (at?.kind && !at.slug) setOnly(at.kind) // the list as it was opened: its kind
  }, [there])
  const [width, setWidth] = useState<PlanWidth>(() => (w => (WIDTHS.includes(w) ? w : 'normal'))(stored<PlanWidth>('laki.planWidth', 'normal'))) // an open one's: normal, wide, full
  const refresh = () => api.call<Plan[]>('planList', {}).then(setList, () => setList([]))
  useEffect(() => void (sel && selTitle && api.pinned?.(sel) && api.pin!({ ...sel, title: selTitle }, true)), [selTitle]) // a pin's tip follows a rename
  const pinItem = (p: Ref & { title: string }): MenuItem[] => (api.pin ? [api.pinned!(p) ? { label: 'Unpin from the rail', icon: 'pin', run: () => api.pin!(p, false) } : { label: 'Pin to the rail', icon: 'pin', sub: 'A click away, whatever page is open', run: () => api.pin!(p, true) }] : [])
  useEffect(() => {
    if (sel) return // one open: the list isn't on screen
    void refresh()
    const t = setInterval(refresh, 5000) // what Laki AI or an agent makes shows up
    return () => clearInterval(t)
  }, [!!sel])
  const name = (id: string) => projects.find(p => p.id === id)?.name ?? id
  // U25: @'s Specs, this page's list (another project's too: its link names the project)
  const withSpecs: SpecsApi = { ...api, ...(api.mentions && { mentions: () => [...api.mentions!(), ...(list ?? []).map(p => ({ group: 'Specs' as const, name: p.title || p.slug, href: specLink(p), sub: `${KIND_WORDS[p.kind][1]} · ${name(p.project)}` }))] }) }
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const matching = (list ?? []).filter(p => (!project || p.project === project) && words.every(w => `${p.title} ${name(p.project)}`.toLowerCase().includes(w)))
  const shown = matching.filter(p => !only || p.kind === only) // newest first (planList's order)
  const open = (p: Ref & { title?: string }) => (setSelTitle(p.title ?? ''), setSel({ project: p.project, kind: p.kind, slug: p.slug }))
  const up = (l: 'templates' | null) => (setSel(null), setLevel(l))
  // empty, or a template's text under its title
  const create = (k: PlanKind, t?: PlanTemplate) => {
    const into = project || projects[0]?.id
    if (!into) return
    api.call<Plan>('planNew', { project: into, kind: k, text: t?.text }).then(open, () => {})
  }
  const where = project ? name(project) : projects[0] ? `${name(projects[0].id)} (pick a project to choose)` : 'a project'
  // New ▾: an empty spec or brainstorm, or one from a template; the templates themselves at the foot
  const newMenu = (e: MouseEvent) =>
    openMenu(e, [
      { head: `New, in ${where}` },
      ...PLAN_KINDS.map((k): MenuItem => ({ label: `New ${KIND_WORDS[k][1]}`, icon: kindIcon(k), key: k[0], sub: KIND_SAYS[k].split(':')[0], run: () => create(k) })) /* its first words */,
      ...(api.templates.length ? [null, { head: 'From a template' } as MenuItem] : []),
      ...api.templates.map((t): MenuItem => ({ label: t.name.trim() || 'Untitled template', icon: kindIcon(t.kind), sub: [`A ${KIND_WORDS[t.kind][1]}`, ...(t.text.match(/^#+\s+(.+)$/gm)?.slice(0, 3).map(h => h.replace(/^#+\s+/, '')) ?? [])].join(' · '), run: () => create(t.kind, t) })),
      { label: 'Edit templates…', icon: 'settings', foot: true, run: () => up('templates') },
    ], 'right')
  const crumbs = (
    <nav className="crumbs" aria-label="Where you are">
      {level || sel ? (
        <button className="crumb" onClick={() => up(null)}>
          Specs & Brainstorms
        </button>
      ) : (
        <b className="crumb here page-title-s">Specs & Brainstorms</b>
      )}
      {level === 'templates' && <span className="crumb-sep">›</span>}
      {level === 'templates' && <b className="crumb here">Templates</b>}
      {sel && <span className="crumb-sep">›</span>}
      {sel && <b className="crumb here">{selTitle || 'Untitled'}</b>}
    </nav>
  )
  const row = (p: Plan) => (
    <button key={`${p.project}/${p.kind}/${p.slug}`} className={`plans-row ${p.kind}`} onClick={() => open(p)} onContextMenu={e => api.pin && (e.preventDefault(), openMenu(e, pinItem(p)))}>
      <Icon name={kindIcon(p.kind)} />
      <span className="plans-title">{p.title}</span>
      <span className={`plans-kind ${p.kind}`}>{KIND_WORDS[p.kind][1]}</span>
      <span className="plans-meta muted small">
        {!project && `${name(p.project)} · `}
        {ago(p.at)}
        {p.files > 0 && ` · ${p.files} file${p.files === 1 ? '' : 's'}`}
        {p.steps && <span className={p.steps[0] === p.steps[1] ? 'plans-steps done' : 'plans-steps'} data-tip="Its checklists: steps ticked, of all"> · {p.steps[0]}/{p.steps[1]} steps</span>}
      </span>
    </button>
  )
  const count = (k: PlanKind | '') => matching.filter(p => !k || p.kind === k).length
  return (
    <Page
      title="Specs & Brainstorms"
      head={crumbs}
      big={!level && !sel}
      tools={
        <>
          {sel && (n => <IconButton icon="columns" on={width !== 'normal'} title={`Width: ${width} (click: ${n})`} onClick={() => (setWidth(n), keep('laki.planWidth', n))} />)(WIDTHS[(WIDTHS.indexOf(width) + 1) % WIDTHS.length])}
          {sel && api.pin && (on => <IconButton icon="pin" on={on} title={on ? 'Unpin from the rail' : 'Pin to the rail: a click away, whatever page is open'} onClick={() => api.pin!({ ...sel, title: selTitle || 'Untitled' }, !on)} />)(api.pinned!(sel))}
          <IconButton icon={api.full ? 'minimize' : 'maximize'} title={api.full ? 'Exit full screen (⌘⇧⏎)' : 'Full screen: just this page (⌘⇧⏎)'} onClick={api.toggleFull} />
        </>
      }
      wide
      esc={false} /* a page to stay on, as the rail's others: Esc is the editor's */
      onClose={onClose}
    >
      {menu}
      {!sel && <ScrollEdge glass /> /* V62: the list's glass edge, the page's own scroll */}
      {level === 'templates' && !sel ? (
        <Templates templates={api.templates} save={api.saveTemplates} />
      ) : sel ? (
        <PlanView key={`${sel.project}/${sel.kind}/${sel.slug}`} at={sel} width={width} api={withSpecs} projectName={name(sel.project)} onTitle={setSelTitle} onSaved={refresh} onGone={() => up(null)} onMade={p => (void refresh(), open(p))} />
      ) : (
        <div className="plans-index">
          <header className="sched-hero">
            <span className="sched-hero-icon">
              <Icon name="spec" size={20} />
            </span>
            <p className="muted">{ALL_SAYS}</p>
          </header>
          <div className="plans-bar">
            <input className="grow" type="search" data-page-find value={q} placeholder={keyTip('Filter by title or project', 'find')} aria-label="Filter" onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Escape' && q && (e.preventDefault(), e.stopPropagation(), setQ(''))} />
            <select value={project} aria-label="Project" onChange={e => setProject(e.target.value)}>
              <option value="">All projects</option>
              {projects.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button className="primary" disabled={!projects.length} data-tip={`A new spec or brainstorm in ${where}, empty or from a template`} onClick={newMenu}>
              <Icon name="plus" /> New <Icon name="chevron" size={11} />
            </button>
          </div>
          <div className="plans-kinds">
            <div className="seg" role="radiogroup" aria-label="Kind">
              {(['', ...PLAN_KINDS] as const).map(k => (
                <button key={k || 'all'} type="button" role="radio" aria-checked={only === k} className={only === k ? 'on' : ''} onClick={() => setOnly(k)}>
                  {k ? <Icon name={kindIcon(k)} size={12} /> : null}
                  {k ? KIND_WORDS[k][0] : 'All'} <span className="muted">{list ? count(k) : ''}</span>
                </button>
              ))}
            </div>
          </div>
          {list === null ? (
            <Ghosts loading={3} />
          ) : shown.length ? (
            <div className="plans-rows">{shown.map(row)}</div>
          ) : (
            (words.length || project || matching.length ? (
              <div className="plans-empty muted small">{`No ${only ? KIND_WORDS[only][0].toLowerCase() : 'specs or brainstorms'} here.`}</div>
            ) : (
              <>
              {!only && <Ghosts><div className="plans-rows">{([['Checkout: guest orders', 'spec', 2], ['How should search work?', 'brainstorm', 0], ['Dark mode', 'spec', 1]] as const).map(([title, kind, files], i) => row({ project: project || projects[0]?.id || '', kind, slug: `sample-${i}`, title, at: Date.now() - (i + 1) * 3_600_000, path: '', files }))}</div></Ghosts>}
              <div className="note-empty plans-none">
                <Icon name={only ? kindIcon(only) : 'spec'} size={28} />
                <b>{only ? `Your ${KIND_WORDS[only][0].toLowerCase()}` : 'Your specs and brainstorms'}</b>
                <p className="muted small">{only ? KIND_SAYS[only] : `${KIND_SAYS.spec} ${KIND_SAYS.brainstorm}`}</p>
                <div className="row">
                  {(only ? [only] : PLAN_KINDS).map(k => (
                    <button key={k} type="button" className={k === (only || 'spec') ? 'primary' : ''} disabled={!projects.length} data-tip={`In ${where}`} onClick={() => create(k)}>
                      <Icon name="plus" size={12} /> New {KIND_WORDS[k][1]}
                    </button>
                  ))}
                </div>
              </div>
              </>
            ))
          )}
        </div>
      )}
    </Page>
  )
}

// one spec or brainstorm: its title, the editor (saved 600 ms after a change, and as it closes), its files
// the templates a new one can start from (New ▾): a name, a kind and its Markdown; saved as they're typed
function Templates({ templates, save }: { templates: PlanTemplate[]; save: (t: PlanTemplate[]) => void }) {
  const [list, setList] = useState(templates)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const next = useRef<PlanTemplate[] | null>(null)
  const flush = () => {
    clearTimeout(timer.current)
    if (next.current) save(next.current)
    next.current = null
  }
  useEffect(() => flush, [])
  const put = (l: PlanTemplate[]) => {
    setList(l)
    next.current = l
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, 500)
  }
  const set = (i: number, t: Partial<PlanTemplate>) => put(list.map((x, j) => (j === i ? { ...x, ...t } : x)))
  return (
    <div className="plans-index">
      <p className="muted small plans-says">A new spec or brainstorm starts empty, or from one of these (New ▾): its Markdown goes under the title: headings, a checklist of the steps you want, questions to answer.</p>
      {list.map((t, i) => (
        <div key={i} className="plans-tpl">
          <div className="plans-bar">
            <input className="grow" value={t.name} aria-label="Name" placeholder="Name" onChange={e => set(i, { name: e.target.value })} />
            <select value={t.kind} aria-label="For" onChange={e => set(i, { kind: e.target.value as PlanKind })}>
              {PLAN_KINDS.map(k => (
                <option key={k} value={k}>
                  {KIND_WORDS[k][1]}
                </option>
              ))}
            </select>
            <IconButton icon="trash" title="Delete this template" onClick={() => void ask(`Delete the template ${t.name || 'without a name'}?`, { ok: 'Delete', danger: true }).then(y => y && put(list.filter((_, j) => j !== i)))} />
          </div>
          <textarea className="mono" rows={Math.min(14, Math.max(5, t.text.split('\n').length + 1))} value={t.text} aria-label="Its Markdown" placeholder={'## Goal\n\n## Steps\n- [ ] '} onChange={e => set(i, { text: e.target.value })} />
        </div>
      ))}
      <div className="plans-bar">
        <button onClick={() => put([...list, { name: 'New template', kind: 'spec', text: '## Goal\n\n## Steps\n\n- [ ] \n' }])}>
          <Icon name="plus" /> New template
        </button>
        <span className="grow" />
        <button className="link small" onClick={() => void ask('Back to the templates Laki comes with?', { text: 'Yours here are replaced by Feature (a spec) and Idea (a brainstorm).', ok: 'Replace' }).then(y => y && put(PLAN_TEMPLATES))}>
          The ones Laki comes with
        </button>
      </div>
    </div>
  )
}

type PlanWidth = 'normal' | 'wide' | 'full'
// A22: a bot's page in the real editor (the Bots page's Artifacts tab, lazy: this chunk loads only when one opens)
export function BotPlanView({ at, api, botName, onGone }: { at: Ref; api: SpecsApi; botName: string; onGone: () => void }) {
  return <PlanView at={at} width="normal" api={api} projectName={botName} onTitle={() => {}} onSaved={() => {}} onGone={onGone} />
}
const WIDTHS: PlanWidth[] = ['normal', 'wide', 'full']

// a refusal before it asked (off, busy, no key, a full queue): said by the panel; a failure while it worked is in the chat
const REFUSED = /^(Laki AI is|ask something|the AI is still|no OpenRouter|not connected|Specs & Brainstorms are off|\d+ messages wait already)/

// the editor drawn once per key (load): the files' poll (every 2 s while Laki AI works) redraws the page, not BlockNote;
// its callbacks work through refs, so the first ones hold
const StillEditor = memo(SpecEditor, () => true)

function PlanView({ at, width, api, projectName, onTitle, onSaved, onGone, onMade }: { at: Ref; width: PlanWidth; api: SpecsApi; projectName: string; onTitle: (t: string) => void; onSaved: () => void; onGone: () => void; onMade?: (p: Plan) => void /* a spec made of it: open it */ }) {
  const text = useRef<HTMLDivElement>(null) // ⌘F's (U304)
  const [got, setGot] = useState<Got | null>(null)
  const apiNow = useRef(api) // the editor is drawn once (StillEditor): its @ reads the page's latest
  apiNow.current = api
  // V21: its diagrams' links: their state from the view, the spec's own checklist as steps
  const links = useMemo(() => api.links?.(stepsOf(got?.markdown)), [api.links, got?.markdown])
  const [err, setErr] = useState('')
  const [title, setTitle] = useState('')
  const [load, setLoad] = useState<'doc' | 'readme' | null>(null) // a README.md newer than the doc: which the editor shows
  const [making, setMaking] = useState(false) // Turn into a Spec at work
  const [asking, setAsking] = useState(false) // its chat's ask is at work: the files every 2 s
  const chatKey = at.kind === 'spec' ? 'laki.specChat' : 'laki.planChat'
  const [chatOn, setChatOn] = useState(() => stored(chatKey, at.kind === 'brainstorm')) // its chat with Laki AI, a side panel: a brainstorm's shows unless hidden
  const [chatErr, setChatErr] = useState('')
  const [chatW, setChatW] = useState(() => chatWidth(stored(CHAT_W, CHAT_W_INIT))) // V62: its chat's width, dragged (Edge)
  const chat = planChat(at)
  const ownBot = at.project.startsWith('bot:') // A22: a bot's page: no chat of its own (plans.ts), no Start (Move to project… first)
  type Doc = { blocks: unknown[]; markdown: string; own?: boolean } // own: the page's save of what it just loaded, not the user's edit
  const pending = useRef<Doc | null>(null)
  const latest = useRef<Doc | null>(null) // what the editor holds: a title change saves it too
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const titleRef = useRef('')
  titleRef.current = title
  useEffect(() => onTitle(title), [title]) // the breadcrumbs' last
  // README.md changing under the open page (Laki AI's laki_plan_edit, an agent's): seen is its time as the editor last
  // loaded or saved it. A newer one loads at once (rev: the editor drawn again), kept as the doc by the page's own save;
  // with an edit of the user's not saved yet, clash asks which to keep, and no save writes over it meanwhile (planSave's seen)
  const seen = useRef(0)
  const busy = useRef(0) // saves on their way: their README.md isn't someone else's
  const resave = useRef(false)
  const loadRef = useRef(load)
  loadRef.current = load
  const [rev, setRev] = useState(0)
  const [clash, setClash] = useState(false)
  const [undoHid, setUndoHid] = useState(0)
  const [shown, setShown] = useState<Shown | null>(null) // U308: an attachment open over the page
  const mine = () => !!pending.current && !pending.current.own
  const reload = (g: Got) => {
    clearTimeout(timer.current)
    pending.current = null
    seen.current = g.readmeAt
    resave.current = true
    setClash(false)
    setTitle(g.plan.title)
    setLoad('readme')
    setRev(r => r + 1)
  }
  const get = () =>
    api.call<Got>('planGet', at).then(
      g => {
        setGot(g)
        if (busy.current || loadRef.current === null || g.readmeAt <= seen.current) return
        if (mine()) setClash(true)
        else reload(g)
      },
      e => setErr((e as Error).message),
    )
  useEffect(() => {
    api.call<Got>('planGet', at).then(
      g => {
        setGot(g)
        setTitle(g.plan.title)
        seen.current = g.readmeAt
        // a README.md newer than the doc: one that can be undone (laki_plan_edit's) loads at once, any other asks
        resave.current = !!g.doc && g.outside && !!g.undo
        setLoad(g.doc && g.outside && !g.undo ? null : g.doc && !g.outside ? 'doc' : 'readme')
      },
      e => setErr((e as Error).message),
    )
  }, [])
  const saving = useRef<Promise<boolean>>(undefined) // the last save: ⌘S after the timer took the change waits for it
  // force: over a README.md changed meanwhile (Keep mine, and leaving the page: what the user typed is never dropped)
  const flush = (force = false) => {
    clearTimeout(timer.current)
    const p = pending.current
    pending.current = null
    // false: not saved (⌘S says nothing), the change kept for the next ⌘S or the page's close unless a newer one came
    if (p) {
      busy.current++
      saving.current = api
        .call<{ readmeAt: number }>('planSave', { ...at, title: titleRef.current, blocks: p.blocks, markdown: p.markdown, keepUndo: p.own, seen: force ? undefined : seen.current })
        .then(
          r => ((seen.current = r.readmeAt), force && setClash(false), onSaved(), true),
          e => {
            if (!p.own) pending.current ??= p // the page's own: the newer README.md loads at the next look
            if (!p.own && /changed outside/.test((e as Error).message)) setClash(true)
            return false
          },
        )
        .finally(() => void busy.current--)
    }
    return saving.current
  }
  useEffect(() => () => void flush(true), []) // leaving it saves
  // ⌘S: now, not 600 ms later (the diagram editor over it takes its own)
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    let off: ReturnType<typeof setTimeout>
    const k = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 's' || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.defaultPrevented || document.querySelector('.sd-modal')) return
      e.preventDefault()
      void Promise.resolve(flush()).then(ok => ok !== false && (setSaved(true), clearTimeout(off), (off = setTimeout(() => setSaved(false), 1800))))
    }
    window.addEventListener('keydown', k)
    return () => (window.removeEventListener('keydown', k), clearTimeout(off))
  }, [])
  const later = (p: Doc) => {
    latest.current = { blocks: p.blocks, markdown: p.markdown } // without own: a title typed next is the user's edit
    pending.current = p
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, 600)
  }
  // the files beside it: a brainstorm's output (attachments in files/ are the editor's)
  useEffect(() => {
    const t = setInterval(get, asking ? 2000 : 5000) // what Laki AI or an agent writes shows up as it goes
    return () => clearInterval(t)
  }, [asking])
  if (err) return <p className="warn small">{err}</p>
  if (!got) return <p className="muted small">Loading…</p>
  const p = got.plan
  // U308: an attachment clicked in the text: in Laki when it can draw it, else macOS's Quick Look, else its folder
  const openFile = (path: string) =>
    void api.call<Shown>('planFilePath', { ...at, path }).then(
      f => (f.pdf || f.src ? setShown({ ...f, name: path.slice(path.lastIndexOf('/') + 1).replace(/^[a-z0-9]{8}-/, '') /* planUpload's own mark */ }) : bridge?.quickLook ? bridge.quickLook(f.path) : api.reveal(f.path.replace(/\/[^/]*$/, ''))),
      (e: Error) => void ask("Can't open it", { text: e.message, ok: 'OK' }),
    )
  const output = got.files.filter(f => !f.path.startsWith('files/'))
  const remove = () =>
    void ask(`Delete this ${p.kind}?`, { text: `${p.title}: its folder and everything in it (${got.files.length} file${got.files.length === 1 ? '' : 's'} besides the spec).`, ok: 'Delete', danger: true }).then(
      y => {
        if (!y) return
        clearTimeout(timer.current)
        pending.current = null
        latest.current = null
        api.call('planRm', at).then(() => (api.pinned?.(at) && api.pin!({ ...at, title: '' }, false), onGone()), () => {})
      },
    )
  const showChat = (on: boolean) => (setChatOn(on), keep(chatKey, on))
  // Laki AI's or an agent's changes to it, taken back: the doc and README.md as before the first of them
  const undo = () => {
    clearTimeout(timer.current)
    pending.current = null
    api.call<Got>('planUndo', at).then(
      g => (setGot(g), (seen.current = g.readmeAt), (resave.current = false), setClash(false), setTitle(g.plan.title), setLoad(g.doc ? 'doc' : 'readme'), setRev(r => r + 1), onSaved()),
      e => setErr((e as Error).message),
    )
  }
  // an ask in its chat (the panel shows it as it goes): false when refused before it started
  const askAi = (text: string, images: string[] = []) => {
    if (!api.aiOn) return api.aiSettings(), Promise.resolve(false)
    void flush() // the brief as it is now
    setChatErr('')
    showChat(true)
    return api.call('aiAsk', { chat, text, images, queue: true }).then( // while it answers: queued, all of it the next ask
      () => (get(), true),
      e => (REFUSED.test(e.message) ? (setChatErr(e.message), false) : (get(), true)),
    )
  }
  const brainstorm = p.kind === 'brainstorm'
  const toSpec = async () => {
    // F93: its other files (a table, data, a prototype) stay behind unless you pick them; none there: nothing asked
    const more = output.filter(f => /^[^/]+\.(csv|json|html?)$/i.test(f.path) && !/\.diagram\.json$/i.test(f.path))
    const pick = more.length && api.promoteWith ? await chooseRows('Turn into a Spec', { text: 'Its text, pictures and diagrams go with it. These files too?', rows: more.map(f => ({ id: f.path, name: f.path, chips: [{ text: `${Math.ceil(f.size / 1024)} KB` }] })), buttons: [{ label: 'Cancel' }, { label: 'Turn into a Spec', primary: true }], none: true }) : { i: 1, ids: [] }
    if (pick.i !== 1) return
    setMaking(true)
    // the text as it is now: not saved (it's said), no spec of an older one; a refusal of the call's own is toasted
    if ((await flush()) !== false) await api.promote!(at, pick.ids.length ? pick.ids : undefined).then(onMade, () => undefined)
    setMaking(false)
  }
  return (
    <div className={`plan w-${width} ${chatOn ? 'with-chat' : ''}`} style={chatOn ? ({ '--chat-w': `${chatW}px` } as React.CSSProperties) : undefined}>
      {chatOn && !ownBot && <Edge x={{ right: chatW + 12 }} to={(x, box) => setChatW(chatWidth(box.right - x - 6))} done={() => keep(CHAT_W, chatW)} reset={() => (setChatW(CHAT_W_INIT), keep(CHAT_W, CHAT_W_INIT))} init={CHAT_W_INIT} />}
      <div className="plan-main" ref={text} data-find="page">
      <DiffFind at={text} what={`this ${p.kind}`} />
      <div className="plan-head">
        <input
          className="plan-title"
          value={title}
          aria-label="Title"
          placeholder="Untitled"
          disabled={load === null}
          onChange={e => {
            setTitle(e.target.value)
            if (latest.current) later(latest.current)
          }}
          onBlur={() => void flush()}
        />
        <div className="row plan-actions">
          {ownBot ? null : p.kind === 'spec' ? (
            <button className="primary" data-tip="The new-workspace page, its prompt naming this spec's README.md: pick the agent, start" onClick={() => (void flush(), api.start(p))}>
              <Icon name="run" /> Start
            </button>
          ) : (
            <button className="primary" disabled={asking} data-tip={api.aiOn ? 'Laki AI reads the brief and writes ideas, diagrams, a mind map and prototypes here; its chat is on the right' : 'Turn Laki AI on in Settings › AI first'} onClick={() => void askAi(brainstormPrompt({ ...p, title: title.trim() || p.title }))}>
              <Icon name="ai" /> {asking ? 'Brainstorming…' : 'Brainstorm with Laki AI'}
            </button>
          )}
          {!ownBot && brainstorm && api.promote && onMade && (
            <button disabled={making || clash} data-tip="A new spec with this text, its files and diagrams; this brainstorm stays" onClick={() => void toSpec()}>
              <Icon name="spec" /> Turn into a Spec
            </button>
          )}
          {!ownBot && <IconButton icon="ai" title={chatOn ? 'Hide the chat' : brainstorm ? 'Chat with Laki AI about it' : 'Ask Laki AI to change it: its chat'} on={chatOn} onClick={() => showChat(!chatOn)} />}
          <button data-tip={`A line for any agent's prompt, its README.md's path in it: ${shortPath(p.path)}/README.md`} onClick={() => (void flush(), api.copy(planRef(p)))}>
            <Icon name="copy" /> Copy for a prompt
          </button>
          {api.toProject && p.project.startsWith('bot:') && (
            <button data-tip="A copy in a project's specs, where Start works; this page stays" onClick={e => (void flush(), api.toProject!(p, e))}>
              <Icon name="folder" /> Move to project…
            </button>
          )}
          <IconButton icon="folder" title="Show in Finder" onClick={() => api.reveal(p.path)} />
          <IconButton icon="trash" title={`Delete this ${p.kind}`} onClick={remove} />
        </div>
      </div>
      <div className="muted small plan-meta">
        {projectName} · {p.kind} · <span className="mono">{shortPath(p.path)}</span>
        {got.plan.steps && ` · ${got.plan.steps[0]}/${got.plan.steps[1]} steps`}
        {saved && <span className="plan-saved"> · saved</span>}
      </div>
      {asking && !chatOn && (
        <div className="plan-bar">
          <span className="glyph spin" /> {brainstorm ? 'Laki AI is brainstorming: its files show up below as it writes them.' : 'Laki AI is working on this spec: what it changes shows here.'}
          <button className="link" onClick={() => showChat(true)}>
            Show the chat
          </button>
        </div>
      )}
      {!!got.undo && got.undo !== undoHid && load !== null && !clash && (
        <div className="plan-bar">
          <Icon name="ai" /> <span className="grow">Changed for you {ago(got.undo)} (Laki AI or an agent). Your next edit keeps it.</span>
          <button onClick={undo}>Undo</button>
          <IconButton icon="x" title="Keep it" onClick={() => setUndoHid(got.undo!)} />
        </div>
      )}
      {clash && (
        <div className="plan-bar">
          <Icon name="conflict" /> <span className="grow">README.md changed while you were typing (Laki AI or an agent).</span>
          <button onClick={() => reload(got)}>Load theirs</button>
          <button onClick={() => void flush(true)}>Keep mine</button>
        </div>
      )}
      {load === null ? (
        <div className="plan-bar">
          <Icon name="conflict" /> README.md changed outside Laki (an agent?).
          <button onClick={() => ((resave.current = true), setLoad('readme'))}>Load it</button>
          <button onClick={() => setLoad('doc')}>Keep mine</button>
          <span className="muted small">Loading it keeps every drawing and attachment whose text is still there.</span>
        </div>
      ) : (
        <DiagramLinksCtx.Provider value={links}>
        <StillEditor
          key={`${load}${rev}`}
          initial={load === 'doc' && got.doc ? { blocks: got.doc.blocks } : { markdown: got.markdown, keep: latest.current?.blocks ?? got.doc?.blocks }}
          files={{
            upload: f => fileData(f).then(data => api.call<{ path: string }>('planUpload', { ...at, name: f.name, data }).then(r => r.path)),
            resolve: path => api.call<{ image?: string }>('planFile', { ...at, path }).then(r => r.image ?? path),
            open: openFile,
          }}
          badges={fileCss(got.files)}
          onReady={d => {
            latest.current = d
            if (resave.current) later({ ...d, own: true }) // README.md just loaded: the doc from now on
            resave.current = false
          }}
          onChange={(blocks, markdown) => later({ blocks, markdown })}
          mentions={api.mentions && (() => apiNow.current.mentions?.() ?? [])}
        />
        </DiagramLinksCtx.Provider>
      )}
      {shown && <ShownFile f={shown} onClose={() => setShown(null)} />}
      {(output.length > 0 || p.kind === 'brainstorm') && (
        <div className="plan-out">
          <div className="row">
            <b className="grow">{p.kind === 'brainstorm' ? 'Ideas and prototypes' : 'Files'}</b>
            <IconButton icon="refresh" title="Look again" onClick={get} />
          </div>
          {!output.length && <p className="muted small" data-tip={BRAINSTORM_OUTPUT}>Nothing yet. Write the idea above, then Brainstorm with Laki AI; or have any agent write files into the folder.</p>}
          {output.map(f => (
            <OutFile key={f.path} at={at} dir={p.path} f={f} api={api} pageKey={got.key} onChange={get} />
          ))}
        </div>
      )}
      </div>
      {!ownBot && <PlanChat hidden={!chatOn} chat={chat} plan={p} api={api} err={chatErr} ask={askAi} onBusy={setAsking} onClose={() => showChat(false)} />}
    </div>
  )
}

// V62: the chat's width, 300 to 640 px, kept (both kinds)
const CHAT_W = 'laki.planChatW'
const CHAT_W_INIT = 400
const chatWidth = (w: unknown) => (typeof w === 'number' && Number.isFinite(w) ? Math.round(Math.min(640, Math.max(300, w))) : CHAT_W_INIT)
type ChatData = { chat: AiMsg[]; busy: boolean; ended?: number; queue?: string[] }
// a brainstorm's own chat with Laki AI, beside it: the thread, the composer; kept mounted while hidden, so its ask is followed
function PlanChat({ hidden, chat, plan, api, err, ask, onBusy, onClose }: { hidden: boolean; chat: string; plan: Plan; api: SpecsApi; err: string; ask: (text: string, images?: string[]) => Promise<boolean>; onBusy: (b: boolean) => void; onClose: () => void }) {
  const [d, setD] = useState<ChatData>()
  const [text, setText, images, setImages] = useDraft(chat)
  const [saving, setSaving] = useState(false)
  const [oops, setOops] = useState('')
  const thread = useRef<HTMLDivElement>(null)
  useEffect(() => followChat(chat, setD, e => setOops(e.message), { who: 'Laki AI', el: thread }).off, []) // another chat's ask doesn't hold this one up
  useEffect(() => onBusy(!!d?.busy), [d?.busy])
  // its own thread to the end, not the page under it (scrollIntoView would move that too)
  useEffect(() => {
    const el = thread.current
    if (el) el.scrollTop = el.scrollHeight
  }, [d?.chat.length, d?.busy, hidden])
  const send = () => {
    if (saving || (!text.trim() && !images.length)) return // while it answers: queued (askAi's)
    const sent = { text, images }
    setText('')
    setImages([])
    void ask(sent.text, sent.images.map(i => i.path)).then(ok => ok || (setText(sent.text), setImages(sent.images)))
  }
  const pick = (id: string, n: number, only?: string[], picks?: Picks) => api.call('aiAnswer', { id, n, chat, only, picks }).catch(e => setOops(e.message))
  const edit = (t: string, imgs?: string[]) => (setText(t), setImages((imgs ?? []).map(path => ({ path }))))
  const open = openAsks(d?.chat)
  const say = err || oops
  // the thread drawn again only as it changes, not at each key typed in the box (every message's Markdown parsed)
  const shown = useMemo(
    () => (d?.chat.length ? turns(d.chat).map((g, i, all) => (Array.isArray(g) ? <Tools key={i} list={g} live={d.busy && i === all.length - 1} /> : <Message key={i} m={g} link={same} busy={d.busy || !api.aiOn || !!d.ended || (!!g.ask && !open.has(g.ask.id))} onPick={pick} act={!d.ended && chatActs({ m: g, chat, all: d.chat, busy: d.busy, edit, send: (t, imgs) => ask(t, imgs ?? []), fail: e => setOops(e.message) })} />)) : null),
    [d, api.aiOn],
  )
  return (
    <aside className="plan-chat" hidden={hidden} aria-label={`Laki AI on this ${plan.kind}`}>
      <div className="plan-chat-head">
        <Icon name="ai" />
        <b className="grow">Laki AI</b>
        <button className="ai-new" disabled={!d?.chat.length || d.busy} data-tip={`Start over: a new chat about this ${plan.kind}`} onClick={() => api.call('aiNew', { chat }).catch(e => setOops(e.message))}>
          <Icon name="plus" size={12} /> New chat
        </button>
        <IconButton icon="x" title="Hide the chat" onClick={onClose} />
      </div>
      <div className="plan-chat-thread" ref={thread} role="region" aria-label="Chat with Laki AI">
        <ScrollEdge glass />
        {!d?.chat.length ? (
          <div className="plan-chat-hello muted small">
            {plan.kind === 'brainstorm' ? (
              <p>Talk the idea through: Laki AI reads the brief and the project's code, and writes its options, diagrams, a mind map and prototypes into this brainstorm.</p>
            ) : (
              <p>Ask Laki AI to work on this spec: find what's missing, rewrite a section, add steps, draw a diagram into it. It reads the spec and the project's code; what it changes shows in the editor, with an Undo.</p>
            )}
            {plan.kind === 'brainstorm' && (
              <button disabled={!api.aiOn} onClick={() => void ask(brainstormPrompt(plan))}>
                <Icon name="ai" /> Brainstorm with Laki AI
              </button>
            )}
            {!api.aiOn && (
              <button className="link" onClick={api.aiSettings}>
                Turn Laki AI on in Settings › AI
              </button>
            )}
          </div>
        ) : (
          shown
        )}
        {d?.ended && (
          <div className="plan-bar small">
            <span className="grow">This chat ended {ago(d.ended)}, after {PLAN_CHAT_IDLE / 3600_000} hours unused: what you type starts a new one.</span>
            <button onClick={() => api.call('aiContinue', { chat }).catch(e => setOops(e.message))}>Continue it</button>
          </div>
        )}
        {d?.busy && (
          <div className="ai-working">
            <span className="ai-dots">
              <i />
              <i />
              <i />
            </span>
            Working…
            <button onClick={() => api.call('aiStop', { chat })}>Stop</button>
          </div>
        )}
      </div>
      <div className="plan-chat-dock">
        {!!d?.queue?.length && (
          <div className="ai-queue" aria-label="Waiting to be sent">
            <span className="muted small">{d.busy ? 'Sent together when this answer ends:' : 'Sending…'}</span>
            {d.queue.map((q, i) => (
              <div key={i} className="ai-queued">
                <span className="ai-queued-text">{q}</span>
                <IconButton icon="x" title="Don't send it" onClick={() => api.call('aiUnqueue', { chat, i, text: q }).catch(e => setOops(e.message))} />
              </div>
            ))}
          </div>
        )}
        {api.aiOn && !d?.ended && (
          <div className="plan-asks" aria-label="Ask in a click">
            {PLAN_ASKS[plan.kind].map(([words, text]) => (
              <button key={words} type="button" data-tip={text} onClick={() => void ask(text)}>
                {words}
              </button>
            ))}
          </div>
        )}
        <Composer size="compact" running={!!d?.busy} className={`ai-composer ${api.aiOn ? '' : 'off'}`}>
          <PromptInput
            history={{ chat, project: plan.project, here: 'This chat', recent: () => yourMsgs(d?.chat) }}
            value={text}
            onChange={setText}
            images={images}
            onImages={setImages}
            save={(data, ext) => api.call<string>('imageSave', { data, ext })}
            saveFile={(data, name) => api.call<string>('fileSave', { data, name })}
            dictate={bridge?.dictate}
            dictationSettings={bridge?.dictationSettings}
            onSubmit={send}
            enter
            onBusy={setSaving}
            rows={2}
            placeholder={plan.kind === 'spec' ? 'Ask for a change: add a step, rewrite a part, draw the flow…' : d?.chat.length ? 'Ask for more: another option, a darker prototype…' : 'Or say what to explore…'}
            send={
              <button className="primary ai-send" aria-label={`Ask (${sendKeyName()})`} data-tip={d?.busy ? `Queue it (${sendKeyName()}): sent with any others when this answer ends` : sendTip('Ask')} disabled={!api.aiOn || saving || (!text.trim() && !images.length)} onClick={send}>
                <Icon name="arrowRight" size={14} />
              </button>
            }
          />
        </Composer>
        {say && <div className="ai-err">{say}</div>}
      </div>
    </aside>
  )
}
const same = (t: string) => t

const fileData = (f: File) =>
  new Promise<string>((done, fail) => {
    const r = new FileReader()
    r.onload = () => done(String(r.result).replace(/^data:[^,]*,/, ''))
    r.onerror = () => fail(r.error)
    r.readAsDataURL(f)
  })

// a file of a brainstorm's: Markdown as a page (its mermaid diagrams drawn), a prototype in a sandboxed frame, a diagram
// drawn, an image; anything else by name
const OutFile = memo(OutFileNow, (a, b) => a.f.path === b.f.path && a.f.at === b.f.at && a.dir === b.dir && a.pageKey === b.pageKey) // the files' poll: only a changed one again
function OutFileNow({ at, dir, f, api, pageKey, onChange }: { at: Ref; dir: string; f: PlanFile; api: SpecsApi; pageKey?: string; onChange: () => void }) {
  const links = useMemo(() => api.links?.([]), [api.links])
  const [body, setBody] = useState<{ text?: string; image?: string; cut?: boolean } | null>(null)
  const view = outView(f.path, body?.text)
  const [big, setBig] = useState(false)
  const [editing, setEditing] = useState(false) // a diagram of its own, in the editor a spec's has
  const [src, setSrc] = useState('')
  const remove = () => void ask(`Delete ${f.path}?`, { text: "The file goes from this folder: it can't be brought back.", ok: 'Delete', danger: true }).then(y => void (y && api.call('planFileRm', { ...at, path: f.path }).then(onChange, () => {})))
  const page = view === 'page'
  useEffect(() => {
    if (page) daemonBase().then(b => setSrc(`${b}/plan/${encodeURIComponent(at.project)}/${at.kind}/${at.slug}/${f.path.split('/').map(encodeURIComponent).join('/')}?key=${pageKey ?? ''}&at=${f.at}`))
    else if (view !== 'none') api.call('planFile', { ...at, path: f.path }).then(setBody, () => setBody({}))
  }, [f.at])
  const diagram = useMemo(() => {
    if (view !== 'diagram' || !body?.text) return null
    try {
      return normalizeDiagram(JSON.parse(body.text))
    } catch {
      return null
    }
  }, [body])
  const head = (
    <div className="out-head">
      <Icon name={page ? 'globe' : diagram ? 'board' : view === 'image' ? 'image' : view === 'csv' ? 'table' : 'file'} />
      <b className="grow mono small">{f.path}</b>
      <span className="muted small">{ago(f.at)}</span>
      {diagram && <button className="small" data-tip="Change this diagram: move, add, connect" onClick={() => setEditing(true)}>Edit</button>}
      {(page || diagram) && <IconButton icon="maximize" title="Open it big" onClick={() => setBig(true)} />}
      <IconButton icon="folder" title="Show in Finder" onClick={() => api.reveal(`${dir}/${f.path}`.replace(/\/[^/]*$/, ''))} />
      <IconButton icon="trash" title="Delete this file" onClick={remove} />
    </div>
  )
  return (
    <div className="out-file">
      {head}
      {body?.cut && ( // F93: why a table or a .json ends early
        <p className="muted small">
          First 2 MB. <button type="button" className="link small" onClick={() => void bridge?.reveal?.(`${dir}/${f.path}`)}>Show the file in Finder</button>
        </p>
      )}
      {page && src && <iframe className="out-page" title={f.path} src={src} sandbox="allow-scripts" loading="lazy" /* a prototype runs once scrolled to */ />}
      {page && big && src && <BigPage title={f.path} src={src} onClose={() => setBig(false)} />}
      {view === 'md' && body?.text !== undefined && (
        <div className="out-md">
          <Markdown src={body.text} html />
        </div>
      )}
      {view === 'text' && body?.text !== undefined && <pre className="out-text">{body.text}{body.cut && '\n…'}</pre>}
      {view === 'json' && body?.text !== undefined && <div className="out-json"><Suspense fallback={null}><JsonView shown={jsonOf(body.text, false)} size={f.size} /></Suspense></div>}
      {view === 'csv' && body?.text !== undefined && <OutCsv path={f.path} text={body.text} cut={body.cut} />}
      {view === 'mermaid' && body?.text !== undefined && <Markdown src={`\`\`\`\`mermaid\n${body.text}\n\`\`\`\``} /> /* V21: drawn (Mermaid: its text and why, when it can't) */}
      {body?.image && <img className="out-img" src={body.image} alt={f.path} />}
      {diagram && <DiagramLinksCtx.Provider value={links}><DiagramView value={diagram} /></DiagramLinksCtx.Provider>}
      {diagram && big && <ReadDiagram value={diagram} title={f.path} onClose={() => setBig(false)} />}
      {diagram && editing && <EditDiagram value={diagram} onClose={() => setEditing(false)} onSave={d => api.call('planWrite', { ...at, path: f.path, text: JSON.stringify(d, null, 1) }).then(() => (setEditing(false), onChange()))} />}
      {view === 'diagram' && body && !diagram && <p className="warn small">Not a diagram Laki can draw.</p>}
    </div>
  )
}

// F70: a .csv as a table, its first rows; the whole file in its app (Show in Finder)
const OUT_ROWS = 200
function OutCsv({ path, text, cut }: { path: string; text: string; cut?: boolean }) {
  const rows = useMemo(() => parseCsv(text, csvSep(path, text)).rows, [path, text])
  return (
    <>
      <div className="out-csv">{rows.length ? <CsvTable path={path} text="" grid={rows.slice(0, OUT_ROWS + 1)} edit={false} onText={() => {}} /> : <p className="muted small">Empty.</p>}</div>
      {rows.length > OUT_ROWS + 1 && <p className="muted small out-more">The first {OUT_ROWS} rows of {cut ? 'more than ' : ''}{rows.length - 1}.</p>}
    </>
  )
}

// a brainstorm's diagram file in the diagram editor (Esc is the editor's: its Close asks when something isn't saved)
function EditDiagram({ value, onSave, onClose }: { value: NonNullable<ReturnType<typeof normalizeDiagram>>; onSave: (d: unknown) => Promise<unknown>; onClose: () => void }) {
  useEscape(() => {})
  return <DiagramEditor value={value} onCancel={onClose} onSave={async d => void (await onSave(d))} />
}

function BigPage({ title, src, onClose }: { title: string; src: string; onClose: () => void }) {
  useEscape(onClose)
  return (
    <div className="sd-modal">
      <div className="sd-toolbar">
        <span className="eyebrow">{title}</span>
        <span className="hint">a prototype: no requests out · Esc closes</span>
        <span className="grow" />
        <button onClick={onClose}>Close</button>
      </div>
      <iframe className="out-page big" title={title} src={src} sandbox="allow-scripts" />
    </div>
  )
}

export default SpecsPage

// U308: an attachment of a spec, as the daemon gives it (planFilePath), drawn here: a PDF's pages, a video, a sound
type Shown = { path: string; name?: string; kind: 'pdf' | 'image' | 'video' | 'audio' | 'file'; pdf?: PdfDoc; src?: string }
const PdfView = lazy(() => import('./PdfView'))
function ShownFile({ f, onClose }: { f: Shown; onClose: () => void }) {
  return (
    <Modal title={f.name ?? ''} wide onClose={onClose}>
      <div className={`plan-shown ${f.kind}`}>
        {f.pdf ? (
          <Suspense fallback={<p className="muted small">Reading…</p>}><PdfView ws="" path={f.path} doc={f.pdf} here="storage" /></Suspense>
        ) : f.kind === 'video' ? (
          <video src={f.src} controls autoPlay playsInline />
        ) : f.kind === 'audio' ? (
          <audio src={f.src} controls autoPlay />
        ) : (
          <img src={f.src} alt={f.name} />
        )}
      </div>
    </Modal>
  )
}
// each attachment's size in its row, by the path its block has (the blocks are the editor's to draw); a picture has no row
const fileCss = (files: PlanFile[]) =>
  files.filter(f => f.path.startsWith('files/')).map(f => `.bn-block-content:is([data-content-type='file'], [data-content-type='video'], [data-content-type='audio'])[data-url=${JSON.stringify(f.path)}]::after { content: ${JSON.stringify(`${sizeText(f.size)} · Open`)}; }`).join('\n')
