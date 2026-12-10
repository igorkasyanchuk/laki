// A bot's tabs past its chat (Bots.tsx; daemon/botWork.ts): Tasks (its task list, ticked, edited, deleted; its check-ins
// with Cancel), Artifacts (its files and its workspaces', by day added: a text one read here, a page in the browser, Show
// in Finder, Delete its own), Routines (its scheduled tasks: On, Run now, Skip next, New routine with starters); and two
// parts of its Settings: Folders (each Read or Read & write) and Permissions (what it may do itself: Laki only, Ask me,
// Full behind a typed FULL; its sites; Always for this bot)
import { useEffect, useState } from 'react'
import { BOT_FOLDERS, type BotFolder, type BotTask, type BotView, type Schedule, type View } from '../../shared/types'
import { api, bridge } from './api'
import { recentGroups } from './fold'
import { FolderField } from './SettingsProject'
import { dayClock } from './text'
import { askText, Icon, IconButton, Switch } from './ui'

const fail = (set: (e: string) => void) => (e: Error) => set(e.message)
const set = (b: BotView, o: Record<string, unknown>, err: (e: string) => void) => (err(''), api.call('botSet', { id: b.id, ...o }).catch(fail(err)))

// Tasks: open and waiting first, done ones folded; check-ins under them
export function BotTasks({ b }: { b: BotView }) {
  const [err, setErr] = useState('')
  const [showDone, setShowDone] = useState(false)
  const tasks = b.tasks ?? []
  const save = (next: BotTask[]) => void set(b, { tasks: next }, setErr)
  const row = (x: BotTask) => (
    <li key={x.id} className={`bot-task t-${x.state}`}>
      <input type="checkbox" aria-label="Done" checked={x.state === 'done'} onChange={e => save(tasks.map(t => (t.id === x.id ? { ...t, state: e.target.checked ? 'done' : 'open' } : t)))} />
      <input className="bot-task-text" defaultValue={x.text} aria-label="Task" onBlur={e => e.target.value.trim() && e.target.value !== x.text && save(tasks.map(t => (t.id === x.id ? { ...t, text: e.target.value } : t)))} />
      {x.state === 'waiting' && <span className="muted small">waiting</span>}
      <IconButton icon="x" title="Delete" onClick={() => save(tasks.filter(t => t.id !== x.id))} />
    </li>
  )
  const done = tasks.filter(t => t.state === 'done')
  return (
    <div className="bot-tab">
      {!tasks.length && <p className="muted">Its task list: it keeps one as it works (ask it to). None yet.</p>}
      <ul className="bot-tasks">{tasks.filter(t => t.state !== 'done').map(row)}</ul>
      {!!done.length && (
        <>
          <button type="button" className="link small" onClick={() => setShowDone(!showDone)}>
            {showDone ? 'Hide' : 'Show'} done ({done.length})
          </button>
          {showDone && <ul className="bot-tasks">{done.map(row)}</ul>}
        </>
      )}
      <h4 className="muted small">Check-ins</h4>
      {!b.wakes?.length ? (
        <p className="muted small">None: it sets one when it means to look again later.</p>
      ) : (
        <ul className="bot-tasks">
          {b.wakes.map(w => (
            <li key={w.id} className="bot-task">
              <span className="muted small">{dayClock(w.at)}</span>
              <span className="grow">{w.note}</span>
              <button type="button" className="small" onClick={() => void set(b, { wakes: b.wakes!.filter(x => x.id !== w.id).map(x => x.id) }, setErr)}>
                Cancel
              </button>
            </li>
          ))}
        </ul>
      )}
      {err && <div className="ai-err">{err}</div>}
    </div>
  )
}

type Art = { path: string; name: string; size: number; at: number; from: string; ws?: string }
const TEXT = /\.(md|txt|json|csv|log|ya?ml|ts|js|py|sh|html?)$/i
// Artifacts: its own files and its workspaces', grouped by the day they came; a text one read in place
export function BotArtifacts({ b }: { b: BotView }) {
  const [list, setList] = useState<Art[]>()
  const [err, setErr] = useState('')
  const [open, setOpen] = useState<{ path: string; text: string }>()
  const load = () => void api.call<Art[]>('botArtifacts', { id: b.id }).then(setList, fail(setErr))
  useEffect(load, [b.id])
  if (!list) return <p className="muted bot-tab">{err || 'Looking…'}</p>
  if (!list.length) return <p className="muted bot-tab">What it saves (a report, a page) and its workspaces' artifacts show here. None yet.</p>
  const read = (a: Art) => void api.call<{ text: string }>('botArtifactRead', { id: b.id, path: a.path }).then(r => setOpen({ path: a.path, text: r.text }), fail(setErr))
  const page = (a: Art) => void bridge?.openFile?.(a.path, a.path.replace(/\/[^/]*$/, ''))
  return (
    <div className="bot-tab bot-arts">
      {recentGroups(list, a => a.at, () => false).map(g => (
        <section key={g.id} aria-label={g.label}>
          <h4 className="muted small">{g.label}</h4>
          {g.ws.map(a => (
            <div key={a.path} className="bot-art">
              <button type="button" className="bot-art-open" onClick={() => (/\.html?$/i.test(a.name) ? page(a) : TEXT.test(a.name) ? read(a) : bridge?.openPath?.(a.path.replace(/\/[^/]*$/, '')))}>
                <Icon name={/\.html?$/i.test(a.name) ? 'globe' : 'file'} size={13} />
                <b>{a.name}</b>
                <span className="muted small">{a.from}</span>
              </button>
              {bridge?.openPath && <IconButton icon="folder" title="Show in Finder" onClick={() => bridge!.openPath!(a.path.replace(/\/[^/]*$/, ''))} />}
              {!a.ws && <IconButton icon="trash" title="Delete" onClick={() => void api.call('botArtifactRm', { id: b.id, path: a.path }).then(load, fail(setErr))} />}
            </div>
          ))}
        </section>
      ))}
      {open && (
        <div className="bot-art-view">
          <div className="bot-art-head">
            <b className="grow">{open.path.split('/').pop()}</b>
            <IconButton icon="x" title="Close" onClick={() => setOpen(undefined)} />
          </div>
          <pre>{open.text}</pre>
        </div>
      )}
      {err && <div className="ai-err">{err}</div>}
    </div>
  )
}

// Routines: its scheduled tasks (askBot); New routine with three starters
const STARTERS = [
  { name: 'PR report', when: 'every weekday at 9am', prompt: 'Report on the open PRs: each one, its checks and reviews, one line each.' },
  { name: 'Week summary', when: 'every friday at 4pm', prompt: "Sum up this week's work in a page (laki_bot_artifact week.md): what shipped, what's open." },
  { name: 'Morning check', when: 'every weekday at 8am', prompt: "Look at the workspaces you started and tell me what needs me today." },
]
export function BotRoutines({ b, view }: { b: BotView; view: View }) {
  const [err, setErr] = useState('')
  const [draft, setDraft] = useState<{ name: string; when: string; prompt: string }>()
  const mine = (view.schedules ?? []).filter((s: Schedule) => s.askBot === b.id)
  const run = <T,>(p: Promise<T>) => (setErr(''), p.catch(fail(setErr)))
  const add = () => draft && void run(api.call('scheduleSet', { askBot: b.id, name: draft.name, when: draft.when, prompt: draft.prompt, ...(b.projects?.[0] && { project: b.projects[0] }) })).then(r => r && setDraft(undefined))
  return (
    <div className="bot-tab">
      {!mine.length && !draft && <p className="muted">A routine asks it at its times (every weekday at 9am). None yet.</p>}
      {mine.map(s => (
        <div key={s.id} className="bot-routine">
          <Switch on={!!s.on} tip={s.on ? 'On' : 'Off'} onChange={on => void run(api.call('scheduleSet', { id: s.id, on }))} />
          <div className="grow">
            <b>{s.name || s.prompt.slice(0, 60)}</b>
            <div className="muted small">
              {s.when}
              {s.next ? ` · next ${dayClock(s.next)}` : ''}
            </div>
          </div>
          <button type="button" className="small" onClick={() => void run(api.call('scheduleRun', { id: s.id }))}>
            Run now
          </button>
          <button type="button" className="small" disabled={!s.next} onClick={() => void run(api.call('scheduleSkip', { id: s.id }))}>
            Skip next
          </button>
        </div>
      ))}
      {draft ? (
        <div className="bot-routine-new">
          <input value={draft.name} placeholder="Name" aria-label="Name" onChange={e => setDraft({ ...draft, name: e.target.value })} />
          <input value={draft.when} placeholder="every weekday at 9am" aria-label="When" onChange={e => setDraft({ ...draft, when: e.target.value })} />
          <textarea value={draft.prompt} rows={3} placeholder="What it does each time" aria-label="Prompt" onChange={e => setDraft({ ...draft, prompt: e.target.value })} />
          <div className="bot-rt-starters">
            <button type="button" className="primary" disabled={!draft.prompt.trim() || !draft.when.trim()} onClick={add}>
              Save routine
            </button>
            <button type="button" onClick={() => setDraft(undefined)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="bot-rt-starters">
          <button type="button" onClick={() => setDraft({ name: '', when: '', prompt: '' })}>
            <Icon name="plus" size={12} /> New routine
          </button>
          {STARTERS.map(s => (
            <button key={s.name} type="button" className="small" onClick={() => setDraft(s)}>
              {s.name}
            </button>
          ))}
        </div>
      )}
      {err && <div className="ai-err">{err}</div>}
    </div>
  )
}

// Settings › Folders: each one Read or Read & write, ×; Add folder
export function BotFolders({ b }: { b: BotView }) {
  const [err, setErr] = useState('')
  const [rows, setRows] = useState<BotFolder[]>(b.folders ?? [])
  const save = (next: BotFolder[]) => (setRows(next), void set(b, { folders: next.filter(f => f.path.trim()) }, setErr))
  return (
    <div className="bot-folders">
      <p className="muted small">Folders it may read (laki_bot_files, laki_bot_read), or write too. Never Laki's data folder; a project's code goes through a workspace.</p>
      {rows.map((f, i) => (
        <div key={i} className="bot-folder">
          <FolderField value={f.path} placeholder="~/Documents/notes" label="Folder" onChange={path => save(rows.map((x, j) => (j === i ? { ...x, path } : x)))} />
          <select aria-label="Access" value={f.write ? 'write' : 'read'} onChange={e => save(rows.map((x, j) => (j === i ? { path: x.path, ...(e.target.value === 'write' && { write: true as const }) } : x)))}>
            <option value="read">Read</option>
            <option value="write">Read &amp; write</option>
          </select>
          <IconButton icon="x" title="Remove" onClick={() => save(rows.filter((_, j) => j !== i))} />
        </div>
      ))}
      <button type="button" disabled={rows.length >= BOT_FOLDERS} onClick={() => setRows([...rows, { path: '' }])}>
        <Icon name="plus" size={12} /> Add folder
      </button>
      {err && <div className="ai-err">{err}</div>}
    </div>
  )
}

// Settings › Permissions: what it may do itself (botSet level), its sites, Always for this bot
const LEVELS = [
  ['laki', 'Laki only', "Laki's tools and reading files: it works through workspaces' agents."],
  ['ask', 'Ask me', "Its CLI's own tools (shell, edit, web) in Laki's sandbox: a new kind of action asks you once."],
  ['full', 'Full', 'The same tools in the sandbox, no asks.'],
] as const
export function BotPermissions({ b }: { b: BotView }) {
  const sandbox = /Mac/.test(navigator.platform) ? undefined : "Ask me and Full run in macOS's sandbox: Laki only here." // the daemon says so too (bots.ts BOX_MISSING)
  const [err, setErr] = useState('')
  const level = b.level ?? 'laki'
  const pick = async (l: string) => {
    if (l === 'full' && (await askText(`Full for ${b.name}?`, { text: `Its CLI's tools run with no asks, inside Laki's sandbox: its work folder and Read & write folders writable, your projects read-only, Laki's data and your keys unreadable, the network ${b.net?.length ? `to ${b.net.join(', ')}` : 'open'}. Type FULL to turn it on.`, placeholder: 'FULL', ok: 'Turn on' })) !== 'FULL')
      return
    void set(b, { level: l, ...(l === 'full' && { confirm: 'FULL' }) }, setErr)
  }
  return (
    <div className="bot-perms">
      {LEVELS.map(([k, name, what]) => (
        <label key={k} className={`bot-level${sandbox && k !== 'laki' ? ' off' : ''}`}>
          <input type="radio" name="level" checked={level === k} disabled={!!sandbox && k !== 'laki'} onChange={() => void pick(k)} />
          <span>
            <b>{name}</b>
            <span className="muted small"> {what}</span>
          </span>
        </label>
      ))}
      {sandbox && <p className="muted small">{sandbox}</p>}
      {b.backend === 'codex' && level !== 'laki' && <p className="muted small">Codex can't ask per action: Ask me works as Full, inside the same sandbox.</p>}
      <h4 className="muted small">Sites it reaches</h4>
      <input defaultValue={(b.net ?? []).join(', ')} placeholder="All: or list them (api.github.com, registry.npmjs.org)" aria-label="Sites" onBlur={e => void set(b, { net: e.target.value.split(/[\s,]+/).filter(Boolean) }, setErr)} />
      <h4 className="muted small">Always for this bot</h4>
      {!b.allowTools?.length ? (
        <p className="muted small">None: an Ask me's “Always for this bot” lands here.</p>
      ) : (
        <ul className="bot-tasks">
          {b.allowTools.map(x => (
            <li key={x} className="bot-task">
              <code className="grow">{x}</code>
              <IconButton icon="x" title="Remove" onClick={() => void set(b, { allowTools: b.allowTools!.filter(y => y !== x) }, setErr)} />
            </li>
          ))}
        </ul>
      )}
      {err && <div className="ai-err">{err}</div>}
    </div>
  )
}
