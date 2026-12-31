// A project's page (a click on its name in the sidebar): its Notes, its Scheduled tasks, Memory (the user's items to
// keep, and what agents learned, auto-memory: MEMORY_MAX each; claude and codex get both at every start), its Specs
// (settings.specs, on unless turned off; the Specs page opens one) and its Settings (Settings' own project section). Notes are
// the user's alone: kept with the project in the daemon. App.tsx passes a ProjectApi.
import { useEffect, useState } from 'react'
import { memoryFit } from '../../shared/memoryFit'
import { type CostWarn, type CompactLogLine, type Memory, type MemoryFrom, MEMORY_MAX, MEMORY_TRASH_DAYS, type Plan, type PlanKind, type Project, type ProjectConfig, type RunAction, type Schedule, type Template } from '../../shared/types'
import { ago } from '../../shared/widget'
import { describe } from '../../shared/when'
import { Markdown } from './MarkdownView'
import { NotesView } from './panels'
import { at, WHERE } from './Schedules'
import { soon } from './text'
import { Says } from './SettingsKit'
import { type GlobalSec, ProjectSection } from './SettingsProject'
import { bridge } from './api'
import { Ghosts, ask, Icon, IconButton, keep, load, Page, ProjectMark, Switch } from './ui'
import './pagetitle.css'
import './project.css'

export const PROJECT_TABS = [
  ['notes', 'Notes'],
  ['tasks', 'Scheduled tasks'],
  ['memory', 'Memory'],
  ['specs', 'Specs & Brainstorms'],
  ['settings', 'Settings'],
] as const
export type ProjectTab = (typeof PROJECT_TABS)[number][0]
export type ProjectApi = {
  save(o: { notes?: string; memory?: Memory[]; inRepo?: boolean }): Promise<unknown>
  saveSettings(o: { name?: string; config: ProjectConfig; notes?: string; color?: string; icon?: string }): unknown
  file(id: string): Promise<ProjectConfig>
  global?: { actions?: RunAction[]; templates?: Template[]; simulator?: boolean; flows?: boolean; branchPrefix?: string; doneCheck?: boolean; costWarn?: CostWarn; profiles?: { name: string; agent: string }[] } // Settings' own, which go with the project's (flows: Workflows on)
  onGlobal(sec: GlobalSec, title?: string): void
  onCheckAll(): void
  schedules(): void // the Scheduled tasks page, at this project: making and changing them is there
  newSchedule(): void // the same, on a new task's form
  setSchedule(id: string, on: boolean): Promise<unknown>
  specs?: { list(): Promise<Plan[]>; open(at?: { kind: PlanKind; slug?: string }): void } // Specs on (specsOn): the Specs tab
  compact?: CompactApi // Laki AI on: the learned memories' Compact now and its log
  copied?: { n: number; update(): Promise<unknown> } // its workspaces' copied files behind the checkout (copied.ts): Update all
}
export type CompactApi = { run(): Promise<unknown>; log(): Promise<CompactLogLine[]> }

const TAB = 'laki.projectTab' // the last tab shown, for the next project opened
// tab: the one shown, App's (the project's ⋯ › Settings sets it, a click here through onTab), else the last one shown
export function ProjectPage({ project: p, schedules, tab: at, onTab, api, onClose }: { project: Project; schedules: Schedule[]; tab?: ProjectTab; onTab: (t: ProjectTab) => void; api: ProjectApi; onClose: () => void }) {
  const tabs = PROJECT_TABS.filter(([k]) => k !== 'specs' || api.specs)
  const tab = (t => (tabs.some(x => x[0] === t) ? t : 'notes'))(at ?? load<ProjectTab>(TAB, 'notes'))
  const pick = (t: ProjectTab) => (onTab(t), keep(TAB, t))
  const count = (t: ProjectTab) => (t === 'tasks' ? schedules.length : t === 'memory' ? (p.memory?.length ?? 0) : 0)
  return (
    <Page title={p.name} big={<Hero p={p} />} onClose={onClose}>
      <div className="project-page">
        <div className="pp-head">
          <div className="seg" role="tablist">
            {tabs.map(([k, label]) => (
              <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => pick(k)}>
                {label}
                {count(k) > 0 && <span className="muted"> {count(k)}</span>}
              </button>
            ))}
          </div>
        </div>
        {api.copied && (
          <div className="pp-copied">
            <span className="muted">
              {api.copied.n} copied {api.copied.n === 1 ? 'file' : 'files'} (.env and the like) behind the checkout in its workspaces
            </span>
            <button type="button" className="link" onClick={() => void api.copied!.update().catch(() => {})}>
              Update all {api.copied.n}
            </button>
          </div>
        )}
        {(tab === 'notes' || tab === 'memory') && !p.host && p.git !== false && (
          // B6: this Mac keeps them in the repo (.laki/), shared through git, or in Laki; switching moves nothing
          <Switch className="switch-row pp-repo" on={!!p.inRepo} onChange={on => void api.save({ inRepo: on }).catch(() => {})}>
            <Says title="Keep notes and memory in the repo" hint={p.inRepo ? 'In .laki/notes.md and .laki/memory.md: commit them, and teammates and your other Macs get them through git; an agent in a worktree reads its own branch\'s. What Laki kept before comes back when you turn this off' : 'Off: in Laki, on this Mac only. On: in .laki/notes.md and .laki/memory.md, shared through git (each Mac turns it on; nothing is moved)'} />
          </Switch>
        )}
        {tab === 'notes' && <NotesView key={`${p.id}:${!!p.inRepo}`} notes={p.notes ?? ''} onSave={notes => api.save({ notes })} />}
        {tab === 'tasks' && <Tasks schedules={schedules} api={api} />}
        {tab === 'memory' && <MemoryList key={`${p.id}:${!!p.inRepo}`} memory={p.memory ?? []} save={memory => api.save({ memory })} compact={api.compact} last={p.compacted} />}
        {tab === 'specs' && api.specs && <Specs key={p.id} specs={api.specs} />}
        {tab === 'settings' && (
          <div className="settings-main form pp-settings">
            <ProjectSection key={p.id} project={{ ...p, git: p.git !== false }} noNotes rename file={api.file} global={api.global} onGlobal={api.onGlobal} onCheckAll={api.onCheckAll} onSave={api.saveSettings} />
          </div>
        )}
      </div>
    </Page>
  )
}

// its top: its mark and name (large while the head is glass, else the head's), where it is: the host, the folder (a
// click copies it), Show in Finder
// ponytail: ~ by the path's shape (/Users/<you> but Shared, /home/<you>), not by asking the daemon for its home
function Hero({ p }: { p: Project }) {
  const [copied, setCopied] = useState(false)
  const short = p.host ? p.path : p.path.replace(/^\/(Users|home)\/(?!Shared(?:\/|$))[^/]+(?=\/|$)/, '~')
  const copy = () => void navigator.clipboard?.writeText(p.path).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1200)), () => {})
  return (
    <div className="pp-hero">
      <span className="pp-mark">
        <ProjectMark p={p} size={20} or="folder" />
      </span>
      <div className="pp-who">
        <h1 className="page-title-l" aria-hidden>
          {p.name}
        </h1>
        <div className="pp-facts">
          {p.host && (
            <span className="pp-chip">
              <Icon name="server" size={12} /> {p.host}
            </span>
          )}
          <button type="button" className="pp-chip pp-path" data-tip={copied ? 'Copied' : `Copy ${p.path}`} aria-label={`Copy the path ${p.path}`} onClick={copy}>
            <Icon name="folder" size={12} />
            <span className="mono">{short}</span>
            <Icon name={copied ? 'check' : 'copy'} size={11} />
          </button>
          {!p.host && bridge?.openPath && (
            <button type="button" className="pp-chip" onClick={() => void bridge!.openPath!(p.path)}>
              Show in Finder
            </button>
          )}
          {p.git === false && <span className="pp-chip muted">No git</span>}
        </div>
      </div>
    </div>
  )
}

// the project's scheduled tasks, as Scheduled tasks lists them: a click goes there to make or change them
function Tasks({ schedules, api }: { schedules: Schedule[]; api: ProjectApi }) {
  return (
    <>
      {/* what they are, and its two ways in: a new one (the page's form, at this project) and the page */}
      <div className="pp-lead">
        <span className="muted small">Prompts an agent runs at the times you set, in this project.</span>
        <span className="pp-lead-acts">
          <button type="button" className="ghost small" onClick={api.schedules}>
            Scheduled tasks <Icon name="arrowRight" size={12} />
          </button>
          {schedules.length > 0 && ( // none yet: the empty card has it
            <button type="button" className="primary small" onClick={api.newSchedule}>
              <Icon name="plus" size={12} /> New task
            </button>
          )}
        </span>
      </div>
      {schedules.length ? (
        <div className="sched-list">
          {schedules.map(s => (
            <div key={s.id} className={`sched-row ${s.on ? '' : 'off'}`}>
              <span className="sched-icon">
                <Icon name={WHERE.find(x => x[0] === s.ws)?.[2] ?? 'terminal'} />
              </span>
              <button type="button" className="sched-main" data-tip="Open it on the Scheduled tasks page" onClick={api.schedules}>
                <span className="sched-name">{s.name || s.prompt}</span>
                <span className="sched-meta">
                  <b>{describe(s.rule)}</b>
                  {s.on && s.next ? (
                    <span className="sched-next" data-tip={at(s.next)}>
                      next {soon(s.next)}
                    </span>
                  ) : (
                    <span>{s.rule.once && s.last ? 'ran' : 'off'}</span>
                  )}
                </span>
                <span className="sched-tags">
                  <span className="tag">{s.preset}</span>
                  <span className="tag">{WHERE.find(x => x[0] === s.ws)?.[1] ?? 'in a workspace'}</span>
                </span>
              </button>
              <Switch on={s.on} disabled={!bridge} tip={!bridge ? 'Tasks are changed in Laki on your Mac' : s.on ? 'On: runs at its times' : 'Off'} onChange={on => void api.setSchedule(s.id, on).catch(() => {})} />
            </div>
          ))}
        </div>
      ) : (
        <div className="sched-empty">
          <Icon name="clock" size={18} />
          <span>
            <b>No scheduled tasks in this project</b>
            <span className="muted small">Like “weekdays at 9:00: review yesterday's PRs”.</span>
          </span>
          <button type="button" className="primary small" onClick={api.newSchedule}>
            <Icon name="plus" size={12} /> New task
          </button>
        </div>
      )}
    </>
  )
}

// the project's specs and brainstorms, newest first: a click opens it on the Specs page, where they're made and edited
function Specs({ specs }: { specs: NonNullable<ProjectApi['specs']> }) {
  const [list, setList] = useState<Plan[] | null>(null)
  useEffect(() => void specs.list().then(setList, () => setList([])), [])
  return (
    <>
      <div className="row">
        <span className="muted small grow">Requirements to implement, and ideas to explore with Laki AI: each a folder outside the repo, with a README.md any agent can read.</span>
        <button onClick={() => specs.open({ kind: 'spec' })}>
          <Icon name="spec" /> Specs
        </button>
        <button onClick={() => specs.open({ kind: 'brainstorm' })}>
          <Icon name="bulb" /> Brainstorms
        </button>
      </div>
      {list === null ? (
        <Ghosts loading={3} />
      ) : list.length ? (
        <div className="sched-list">
          {list.map(x => (
            <div key={`${x.kind}/${x.slug}`} className="sched-row">
              <span className="sched-icon">
                <Icon name={x.kind === 'spec' ? 'spec' : 'bulb'} />
              </span>
              <button type="button" className="sched-main" data-tip="Open it on the Specs page" onClick={() => specs.open({ kind: x.kind, slug: x.slug })}>
                <span className="sched-name">{x.title}</span>
                <span className="sched-meta">
                  <b>{x.kind}</b>
                  <span>edited {ago(x.at)}</span>
                  {x.files > 0 && <span>{x.files === 1 ? '1 file' : `${x.files} files`}</span>}
                </span>
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="sched-empty">
          <Icon name="spec" size={18} />
          <span>
            <b>No specs or brainstorms in this project</b>
            <span className="muted small">Write one like a Notion page, with checklists, images and diagrams; Start a workspace from it, or have Laki AI brainstorm it.</span>
          </span>
        </div>
      )}
    </>
  )
}

// Memory: what to keep about the project, one item each (Markdown), newest first: yours, then what agents learned
// (auto-memory: laki memory add, MCP's laki_remember); the whole list is saved each time. global: Settings › Global
// memory, the user's rules for every project (no learned ones)
const newId = () => `m-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
// bot: a bot's name, its memory's words (Bots.tsx; no Compact)
// F10, a bot's (restore): find, All | Yours | Learned, where each line came from (onFrom), its text before an edit, a
// delete at once with Undo, its deleted lines for MEMORY_TRASH_DAYS (trash) with Restore
export function MemoryList({ memory, save, global, compact, last, bot, forAll, trash, restore, onFrom }: { memory: Memory[]; save: (m: Memory[]) => Promise<unknown>; global?: boolean; compact?: CompactApi; last?: Project['compacted']; bot?: string; forAll?: (m: Memory) => Promise<unknown> /* A11: a bot's line to About you */; trash?: Memory[]; restore?: (id: string) => Promise<unknown>; onFrom?: (f: MemoryFrom) => void }) {
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [log, setLog] = useState<CompactLogLine[] | null>(null)
  const [err, setErr] = useState('')
  const compactNow = () => {
    setBusy(true)
    setErr('')
    compact!.run().then(() => log && compact!.log().then(setLog), e => setErr((e as Error).message)).finally(() => setBusy(false))
  }
  const toggleLog = () => (log ? setLog(null) : void compact!.log().then(setLog, e => setErr((e as Error).message)))
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const [q, setQ] = useState('')
  const [only, setOnly] = useState<'all' | 'yours' | 'learned'>('all')
  const [undo, setUndo] = useState<Memory>()
  useEffect(() => { if (undo) { const t = setTimeout(() => setUndo(undefined), 8000); return () => clearTimeout(t) } }, [undo])
  const hit = (m: Memory) => !q.trim() || m.text.toLowerCase().includes(q.trim().toLowerCase())
  const mine = memory.filter(m => !m.auto)
  const learned = memory.filter(m => m.auto && !m.chat)
  const chats = memory.filter(m => m.chat && hit(m)) // A100: a bot's summaries of its earlier chats
  // C28: what an agent doesn't get of each list (a bot's has a budget of its own: bots.ts)
  const cut = bot ? undefined : { yours: memoryFit(memory, global ? 'global' : 'mine').left, learned: memoryFit(memory, 'learned').left }
  const unseen = new Set([...(cut?.yours ?? []), ...(cut?.learned ?? [])].map(m => m.id))
  const cutLine = (l?: Memory[]) => !!l?.length && <p className="warn small">{l.length === 1 ? "1 older memory doesn't fit: agents don't see it" : `${l.length} older memories don't fit: agents don't see them`}</p>
  const full = mine.length >= MEMORY_MAX
  const add = () => draft.trim() && !full && save([...memory, { id: newId(), text: draft.trim(), at: Date.now() }]).then(() => setDraft(''), () => {})
  // a learned one kept as yours: the agents' rolling list no longer drops it
  const keep = (m: Memory) => !full && save([...memory.filter(x => x.id !== m.id), { ...m, auto: undefined, by: undefined, chat: undefined, edited: Date.now() }]).catch(() => {})
  const update = () => editing?.text.trim() && save(memory.map(m => (m.id === editing.id ? { ...m, text: editing.text.trim(), edited: Date.now() } : m))).then(() => setEditing(null), () => {})
  const back = (id: string) => void restore!(id).then(() => setUndo(u => (u?.id === id ? undefined : u)), e => setErr(String(e?.message ?? e)))
  const remove = (m: Memory) => restore ? void save(memory.filter(x => x.id !== m.id)).then(() => setUndo(m), e => setErr(String(e?.message ?? e))) : void ask('Delete this memory?', { text: m.text.length > 120 ? `${m.text.slice(0, 120)}…` : m.text, ok: 'Delete', danger: true }).then(y => y && save(memory.filter(x => x.id !== m.id)).catch(() => {}))
  // ⌘⏎ does it; Esc leaves the box (the page's Esc would close it, the text with it)
  const keys = (f: () => unknown) => (e: React.KeyboardEvent<HTMLTextAreaElement>) =>
    e.key === 'Enter' && (e.metaKey || e.ctrlKey) ? (e.preventDefault(), f()) : e.key === 'Escape' && !e.nativeEvent.isComposing && e.currentTarget.value.trim() && (e.preventDefault(), e.currentTarget.blur())
  return (
    <>
      <div className="mem-new">
        <textarea
          rows={3}
          value={draft}
          aria-label="A new memory"
          placeholder={bot ? `Something ${bot} should keep in mind: how you like reports, who to ask… (Markdown)` : global ? 'A rule for every project: how you like commits, tests to run, words to avoid… (Markdown)' : 'Something to keep about this project: a decision, a gotcha, who to ask… (Markdown)'}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={keys(add)}
        />
        <div className="row">
          <span className="muted small grow">{full ? `${MEMORY_MAX} of yours at most: delete one to add another` : bot ? `${bot} gets these with every ask · ⌘⏎ adds it` : `Claude and Codex get these at every start${global ? ', in every project' : ' in this project'} · ⌘⏎ adds it`}</span>
          <button className="primary" disabled={!draft.trim() || full} onClick={add}>
            Add
          </button>
        </div>
      </div>
      {restore && (
        <div className="mem-find">
          <input type="search" value={q} placeholder="Find in its memory" aria-label="Find in its memory" onChange={e => setQ(e.target.value)} />
          <div className="seg" role="radiogroup" aria-label="Which">
            {(['all', 'yours', 'learned'] as const).map(k => (
              <button key={k} type="button" role="radio" aria-checked={only === k} className={only === k ? 'on' : ''} onClick={() => setOnly(k)}>
                {k === 'all' ? 'All' : k === 'yours' ? 'Yours' : 'Learned'}
              </button>
            ))}
          </div>
        </div>
      )}
      {undo && (
        <div className="mem-undo small" role="status">
          <span className="grow">Deleted “{undo.text.length > 60 ? `${undo.text.slice(0, 60)}…` : undo.text}”</span>
          <button type="button" className="link" onClick={() => back(undo.id)}>
            Undo
          </button>
        </div>
      )}
      {only !== 'learned' && (
        <>
      <div className="mem-head">
        <b>Yours</b>
        <span className="muted small">
          {mine.length}/{MEMORY_MAX}
        </span>
      </div>
      {cutLine(cut?.yours)}
      {!mine.length && <p className="muted small">Nothing yet.</p>}
      {!!mine.length && !mine.some(hit) && <p className="muted small">None has “{q.trim()}”.</p>}
      {[...mine].reverse().filter(hit).map(m => item(m))}
        </>
      )}
      {!global && only !== 'yours' && (
        <>
      <div className="mem-head">
        <b>{bot ? `Learned by ${bot}` : 'Learned by agents'}</b>
        <span className="muted small" data-tip={bot ? `It keeps what it learns about how you work (laki_bot_remember); past ${MEMORY_MAX}, the oldest goes` : `Agents add what they learn about the project (laki memory add); past ${MEMORY_MAX}, the oldest goes`}>
          {learned.length}/{MEMORY_MAX} · auto-memory
        </span>
        {compact && (
          <span className="mem-compact">
            <button type="button" disabled={busy || learned.length < 2} data-tip="Laki AI merges duplicates, joins what overlaps and drops what's stale: a shorter list replaces these (never yours)" onClick={compactNow}>
              <Icon name={busy ? 'refresh' : 'collapse'} size={12} /> {busy ? 'Compacting…' : 'Compact now'}
            </button>
            <button type="button" className={log ? 'on' : ''} aria-expanded={!!log} onClick={toggleLog}>
              Log
            </button>
          </span>
        )}
      </div>
      {cutLine(cut?.learned)}
      {(compact ? last || err : err) && ( // a bot's list: Keep it for every bot's error
        <p className={`small ${err || (last && !last.ok) ? 'field-err' : 'muted'}`}>
          {err || (last!.ok ? `Compacted ${ago(last!.at)}: ${last!.before} → ${last!.after}${last!.why === 'you' ? '' : last!.why === 'full' ? ' (it was full)' : ' (every few days)'}` : `Compacting failed ${ago(last!.at)}: ${last!.error}`)}
        </p>
      )}
      {log && (
        <div className="mem-log">
          {!log.length && <p className="muted small">No compaction yet.</p>}
          {log.map(l => (
            <details key={l.at}>
              <summary>
                <span className={l.ok ? '' : 'field-err'}>{new Date(l.at).toLocaleString()}</span> · {l.ok ? `${l.before} → ${l.after}` : `failed: ${l.error}`} · {l.why === 'you' ? 'by you' : l.why === 'full' ? 'it was full' : 'every few days'}
              </summary>
              <div className="mem-log-cols">
                <div>
                  <b className="small">Before</b>
                  <ul>{(l.was ?? []).map((t, i) => <li key={i}>{t}</li>)}</ul>
                </div>
                {l.now && (
                  <div>
                    <b className="small">After</b>
                    <ul>{l.now.map((t, i) => <li key={i}>{t}</li>)}</ul>
                  </div>
                )}
              </div>
            </details>
          ))}
        </div>
      )}
      {!learned.length && <p className="muted small">{bot ? 'Nothing yet: it adds what it learns as it works.' : 'Nothing yet: agents add what they learn as they work here.'}</p>}
      {!!learned.length && !learned.some(hit) && <p className="muted small">None has “{q.trim()}”.</p>}
      {[...learned].reverse().filter(hit).map(m => item(m))}
      {!!chats.length && (
        <div className="mem-head">
          <span className="muted small" data-tip="Its summaries of the chats a Fresh chat ended, the newest few">
            Earlier chats
          </span>
        </div>
      )}
      {[...chats].reverse().map(m => item(m))}
        </>
      )}
      {restore && !!trash?.length && (
        <details className="mem-trash">
          <summary className="muted small">
            Deleted · {trash.length} (kept {MEMORY_TRASH_DAYS} days)
          </summary>
          {[...trash].reverse().map(m => (
            <div key={m.id} className="mem-trash-row small">
              <span className="grow">{m.text.length > 120 ? `${m.text.slice(0, 120)}…` : m.text}</span>
              <button type="button" className="link" onClick={() => back(m.id)}>
                Restore
              </button>
            </div>
          ))}
        </details>
      )}
    </>
  )
  // F10: where a learned line came from: a workspace (a click opens it), a routine, a chat
  function source(f: MemoryFrom) {
    const word = f.kind === 'workspace' ? `from ${f.label ?? 'a workspace'}` : f.kind === 'routine' ? `routine ${f.label ?? ''}`.trim() : f.label ? `from ${f.label}` : f.ref ? 'in a thread' : 'in your chat'
    return onFrom && (f.kind === 'workspace' || f.kind === 'routine') && f.ref ? (
      <>
        {' · '}
        <button type="button" className="link mem-from" onClick={() => onFrom(f)}>
          {word}
        </button>
      </>
    ) : (
      ` · ${word}`
    )
  }
  function item(m: Memory) {
    return (
        editing?.id === m.id ? (
          <div key={m.id} className="mem editing">
            <textarea autoFocus rows={Math.min(14, Math.max(3, editing.text.split('\n').length + 1))} value={editing.text} aria-label="The memory" onChange={e => setEditing({ id: m.id, text: e.target.value })} onKeyDown={keys(update)} />
            <div className="row">
              <span className="muted small grow">⌘⏎ saves</span>
              <button onClick={() => setEditing(null)}>Cancel</button>
              <button className="primary" disabled={!editing.text.trim()} onClick={update}>
                Save
              </button>
            </div>
          </div>
        ) : (
          <div key={m.id} className={`mem${unseen.has(m.id) ? ' unseen' : ''}`} data-tip={unseen.has(m.id) ? "Doesn't fit: agents don't see it" : undefined}>
            <div className="mem-text">
              <Markdown src={m.text} />
            </div>
            <div className="mem-foot">
              <span className="muted small grow" data-tip={`${new Date(m.edited ?? m.at).toLocaleString()}${m.was ? `\nwas: ${m.was.length > 200 ? `${m.was.slice(0, 200)}…` : m.was}` : ''}`}>
                {m.edited ? `edited ${ago(m.edited)}` : `added ${ago(m.at)}`}
                {m.by && !m.from ? ` · ${m.by}` : ''}
                {m.from && source(m.from)}
              </span>
              {m.auto && <IconButton icon="pin" title={full ? `${MEMORY_MAX} of yours at most` : 'Keep it as yours'} onClick={() => void keep(m)} />}
              {forAll && <IconButton icon="users" title="Keep it for every bot (Bots › About you)" onClick={() => void forAll(m).catch(e => setErr(String(e?.message ?? e)))} />}
              <IconButton icon="pencil" title="Edit" onClick={() => setEditing({ id: m.id, text: m.text })} />
              <IconButton icon="trash" title="Delete" onClick={() => remove(m)} />
            </div>
          </div>
        )
    )
  }
}
