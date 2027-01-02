// A bot's tabs past its chat (Bots.tsx; daemon/botWork.ts): Tasks (its task list, ticked, edited, deleted; its check-ins
// with Cancel), Artifacts (its files and its workspaces', by day added: a text one read here, a page in the browser, Show
// in Finder, Delete its own), Routines (its scheduled tasks: On, Run now, Skip next, New routine with starters); and two
// parts of its Settings: Folders (each Read or Read & write) and Permissions (what it may do itself: Laki only, Ask me,
// Full behind a typed FULL; its sites; Always for this bot)
import { BOT_ACTS, HANDED } from '../../shared/actMay'
import type { Call } from '../../shared/api'
import { WHY_WORDS } from '../../shared/botWhy'
import type { BotSpendBy } from '../../shared/types'
import { monthLeft } from './botFields'
import { ReadChat } from './EarlierChat'
import { TIDY_ACTION } from '../../shared/memoryTidy'
import type { PdfDoc } from '../../daemon/pdf'
import { Fragment, lazy, type ReactNode, Suspense, useEffect, useId, useRef, useState } from 'react'
import { giveHeld, type Agent, BOT_FOLDERS, BOT_PROMPTS, BOT_TOOLS, type BotTool, type BotToolTest, TOOL_POLICIES, type ToolPolicy, AI_CLIS, type AiBackend, FILE_MAX, blockersOf, EFFORTS, INBOX_MAX, type BotFolder, type BotTask, type BotView, type BotWaitOn, type Schedule, byTask, type View } from '../../shared/types'
import type { AiMsg, BotBatchView, BotShelf as BotShelfItem, BotTurnLine, Plan, Preset, ProjectConfig, VaultUse } from '../../shared/types'
import { fenced } from '../../shared/fence'
import { hiddenSays } from '../../shared/mcp'
import { still } from './motion'
import { Modal } from './panels'
import { PermPick } from './ModelPicker'
import { api, bridge, openExternal, openKeptLink } from './api'
import { DueIn } from './DueIn'
import { linkOptions, nodeState } from './nodeState'
import { wsLink } from './links'
import { recentGroups } from './fold'
import { BotPageModal, pageInfo, type PageInfo } from './BotPage'
import { FolderField } from './SettingsProject'
import { addEach, cmdLine, cmdWords, dayClock, jsonOf } from './text'
import { clock } from './clock'
import { Markdown } from './MarkdownView'
import { FONT_SIZE, termLook } from './settingsBase'
import type { AppSettings } from './Settings'
import { Term } from './Term'
import { paintKey, paintOf, transparent } from './themes'
import { Says } from './SettingsKit'
import { ask, askText, BotFace, Icon, IconButton, ScrollEdge, Switch, useMenu } from './ui'
import { parseAfter, parseWhen } from '../../shared/when'
import { routineSays } from './runs'
import { WhenReads } from './WhenReads'
import { triggerWords } from './triggerWords' // W7: a routine on an event
import { whenSays } from '../../shared/botWhen'

const fail = (set: (e: string) => void) => (e: Error) => set(e.message)
const set = (b: BotView, o: Record<string, unknown>, err: (e: string) => void) => (err(''), api.call('botSet', { id: b.id, ...o }).catch(fail(err)))

// U130: a field of its Settings: its name, what it does, then its control. One control: a function given its aria
// (its name and what it does); more than one: a group named so
export type By = { 'aria-labelledby': string; 'aria-describedby'?: string }
export function BotField({ name, says, children }: { name: string; says?: ReactNode; children: ReactNode | ((by: By) => ReactNode) }) {
  const id = useId()
  const by: By = { 'aria-labelledby': id, ...(says && { 'aria-describedby': `${id}s` }) }
  const one = typeof children === 'function'
  return (
    <div className="bot-field" {...(!one && { role: 'group', ...by })}>
      <span id={id}>{name}</span>
      {says && (
        <span id={`${id}s`} className="bot-says">
          {says}
        </span>
      )}
      {one ? children(by) : children}
    </div>
  )
}

// Tasks: open and waiting first, done ones folded; check-ins under them
// U13: what a waiting task waits on (its own word, or the view's guess from its workspaces), its note, how long; on you
// in the waiting color
export const WAIT_ON: Record<BotWaitOn, string> = { agent: 'its agent', ci: 'CI', review: 'a review', you: 'you', time: 'a time' }
const since = (at: number) => (m => (m < 1 ? 'just now' : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 1440)} d`))(Math.floor((Date.now() - at) / 60e3))
function WaitLine({ x }: { x: BotTask }) {
  const at = x.waitAt ?? x.at
  const long = Date.now() - at > 7 * 86400e3 // A196: said in words too, not by its color alone
  return (
    <span className={`bot-wait muted small${x.waitOn === 'you' ? ' on-you' : ''}${long ? ' long' : ''}`} data-tip={x.waitGuess ? 'Guessed from its workspaces' : undefined}>
      {x.waitOn ? `on ${WAIT_ON[x.waitOn]}` : 'waiting'}
      {x.waitNote && `: ${x.waitNote}`} · {x.waitOn === 'you' && since(at) !== 'just now' ? `asked ${since(at)} ago` : since(at)}
      {long && ' · stuck'}
    </span>
  )
}
// A186: a task it gave another bot: that one's face, how it stands there; a click opens its Tasks
function GaveLine({ x, them, onBot }: { x: BotTask; them?: BotView; onBot?: (id: string) => void }) {
  const row = them?.tasks?.find(t => t.id === x.gave!.task)
  return (
    <button type="button" className="link bot-wait muted small" disabled={!them || !onBot} data-tip={`${x.gave!.name} has it: what comes after it waits till it's done there`} onClick={() => them && onBot?.(them.id)}>
      {them && (them.face ? <BotFace b={them} size={12} /> : <Icon name="robot" size={12} />)} with {x.gave!.name} · {row?.gave ? `with ${row.gave.name}` : (row?.state ?? 'open')}
    </button>
  )
}
// F11: its flag (normal, high, low: a click goes round), high first; ⋯ › Give to… another bot its talk settings allow, or
// your To-dos (botTaskGive)
const PRI_NEXT = { normal: 'high', high: 'low', low: 'normal' } as const
// A344: a check-in added by hand: when, in the words the bot's own take, and what to look at then
function AddCheckIn({ id, onErr }: { id: string; onErr: (e: string) => void }) {
  const [f, setF] = useState<{ at: string; note: string }>()
  const [busy, setBusy] = useState(false)
  if (!f) return <div className="bot-rt-starters"><button type="button" onClick={() => setF({ at: '', note: '' })}><Icon name="plus" size={12} /> Add check-in</button></div>
  const save = () => (setBusy(true), onErr(''), void api.call('botCheckIn', { id, op: 'add', ...f }).then(() => setF(undefined), fail(onErr)).finally(() => setBusy(false)))
  return (
    <form className="bot-routine-new" onSubmit={e => (e.preventDefault(), save())}>
      <input autoFocus value={f.at} placeholder="tomorrow 9am, in 30m" aria-label="When" onChange={e => setF({ ...f, at: e.target.value })} />
      <input value={f.note} maxLength={300} placeholder="What to look at then" aria-label="What" onChange={e => setF({ ...f, note: e.target.value })} />
      <div className="bot-rt-starters">
        <button type="submit" className="primary" disabled={busy || !f.at.trim() || !f.note.trim()}>Save</button>
        <button type="button" onClick={() => setF(undefined)}>Cancel</button>
      </div>
    </form>
  )
}
// A343: a task added by hand, no turn of the bot (botTask add: the daemon's own list, never the whole one from here)
function AddTask({ id, onErr }: { id: string; onErr: (e: string) => void }) {
  const [text, setText] = useState('')
  const [pri, setPri] = useState<keyof typeof PRI_NEXT>('normal')
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLInputElement>(null)
  const add = () => {
    if (busy || !text.trim()) return
    setBusy(true), onErr('')
    void api.call('botTask', { id, op: 'add', text: text.trim(), pri }).then(() => (setText(''), setPri('normal')), fail(onErr)).finally(() => (setBusy(false), box.current?.focus()))
  }
  return (
    <form className="bot-task bot-task-new" onSubmit={e => (e.preventDefault(), add())}>
      <button type="button" className={`bot-task-pri p-${pri}`} data-tip={`${pri === 'high' ? 'High' : pri === 'low' ? 'Low' : 'Normal'} priority: a click changes it`} aria-label={`Priority: ${pri}`} onClick={() => setPri(PRI_NEXT[pri])}>
        <Icon name="flag" size={12} />
      </button>
      <input ref={box} className="bot-task-text" value={text} maxLength={300} placeholder="Add a task…" aria-label="A new task" onChange={e => setText(e.target.value)} />
      <button type="submit" className="small" disabled={busy || !text.trim()}>Add</button>
    </form>
  )
}
export function BotTasks({ b, bots, onSpec, onLimit, onBot, queue, checkIn, due }: { due?: boolean /* the daemon has A342's */; checkIn?: boolean /* A344's, and not a phone that only answers */; queue?: boolean /* the daemon has A187's */; b: BotView; bots: BotView[]; onLimit?: () => void; onBot?: (id: string) => void /* its Tasks */; onSpec?: (project: string, slug: string) => void }) {
  const [err, setErr] = useState('')
  const [showDone, setShowDone] = useState(false)
  const [menu, openMenu] = useMenu()
  const tasks = b.tasks ?? []
  const save = (next: BotTask[]) => void set(b, { tasks: next }, setErr)
  const give = (x: BotTask, to: string) => void (setErr(''), api.call<{ stayed?: { name?: string; why: string }[] }>('botTaskGive', { id: b.id, task: x.id, to }).then(r => r.stayed?.length && setErr(`Given. ${r.stayed.map(w => `${w.name ?? 'A workspace'} stays with ${b.name}: ${w.why}`).join('. ')}`), fail(setErr)))
  const takers = bots.filter(y => y.id !== b.id && !y.talk?.closed && (!b.talk?.to || b.talk.to.includes(y.id)))
  // A187: its place in line, by a drag of its grip or the arrows on it: past one of another priority, that one's is its own
  const [drag, setDrag] = useState('')
  const line = tasks.filter(t => t.state !== 'done').toSorted(byTask)
  const move = (id: string, to: number) => {
    const x = line.find(t => t.id === id)
    if (!x || !line[to] || line[to].id === id) return
    const rest = line.filter(t => t.id !== id)
    rest.splice(to, 0, { ...x, pri: line[to].pri })
    save([...rest, ...tasks.filter(t => t.state === 'done')])
  }
  const row = (x: BotTask) => (
    <li key={x.id} className={`bot-task t-${x.state}${drag === x.id ? ' dragging' : ''}`} onDragOver={e => drag && x.state !== 'done' && e.preventDefault()} onDrop={e => drag && (e.preventDefault(), move(drag, line.indexOf(x)), setDrag(''))}>
      {x.state !== 'done' && line.length > 1 && (
        <button type="button" className="bot-task-grip" draggable data-tip="Drag to move it (↑ ↓)" aria-label={`Move “${x.text}”: up and down arrows`} onDragStart={e => (e.dataTransfer.setData('text/plain', x.text), (e.dataTransfer.effectAllowed = 'move'), setDrag(x.id))} onDragEnd={() => setDrag('')} onKeyDown={e => (e.key === 'ArrowUp' || e.key === 'ArrowDown') && (e.preventDefault(), move(x.id, line.indexOf(x) + (e.key === 'ArrowUp' ? -1 : 1)))}>
          ⋮⋮
        </button>
      )}
      <input type="checkbox" aria-label="Done" checked={x.state === 'done'} onChange={e => save(tasks.map(t => (t.id === x.id ? { ...t, state: e.target.checked ? 'done' : 'open' } : t)))} />
      {x.state !== 'done' && (
        <button type="button" className={`bot-task-pri p-${x.pri ?? 'normal'}`} data-tip={`${x.pri === 'high' ? 'High' : x.pri === 'low' ? 'Low' : 'Normal'} priority: a click changes it`} aria-label={`Priority: ${x.pri ?? 'normal'}`} onClick={() => save(tasks.map(t => (t.id === x.id ? { ...t, pri: (p => (p === 'normal' ? undefined : p))(PRI_NEXT[x.pri ?? 'normal']) } : t)))}>
          <Icon name="flag" size={12} />
        </button>
      )}
      <input className="bot-task-text" defaultValue={x.text} aria-label="Task" onBlur={e => e.target.value.trim() && e.target.value !== x.text && save(tasks.map(t => (t.id === x.id ? { ...t, text: e.target.value } : t)))} />
      {due && x.state !== 'done' && !x.gave && (
        <DueIn className={x.due ? `link small bot-due${x.due <= Date.now() ? ' late' : ''}` : 'bot-task-pri'} tip={x.due ? 'Due: a click changes it; Laki wakes its bot a day before' : 'Due…'} at={x.due} set={at => void (setErr(''), api.call('botTask', { id: b.id, op: 'due', task: x.id, due: at || '' }).catch(fail(setErr)))}>
          {x.due ? `${x.due <= Date.now() ? 'was due' : 'due'} ${dayClock(x.due)}` : <Icon name="clock" size={12} />}
        </DueIn>
      )}
      {x.from && <span className="muted small" data-tip={`Given by ${x.from}`}>from {x.from}</span>}
      {!!x.after?.length && x.state !== 'done' && (
        // W6: what it waits on; blocked till each is done
        <span className="muted small bot-task-after">
          after {x.after.map(id => tasks.find(t => t.id === id)?.text ?? id).map(s => `“${s.length > 30 ? `${s.slice(0, 30)}…` : s}”`).join(', ')}
          {blockersOf(tasks, x).length > 0 && <span className="bot-task-blocked">blocked</span>}
        </span>
      )}
      {x.gave && x.state !== 'done' ? <GaveLine x={x} them={bots.find(y => y.id === x.gave!.bot)} onBot={onBot} /> : x.state === 'waiting' && <WaitLine x={x} />}
      {x.specShown && (
        <button type="button" className="link muted small" disabled={!onSpec} onClick={() => x.spec && onSpec?.(x.spec.project, x.spec.slug)}>
          Spec: {x.specShown.title}
          {x.specShown.steps && ` · ${x.specShown.steps[0]}/${x.specShown.steps[1]}`}
        </button>
      )}
      {x.gave && x.state !== 'done' && <IconButton icon="undo" title={`Take back from ${x.gave.name}, while it hasn't begun`} onClick={() => void (setErr(''), api.call('botTask', { id: b.id, op: 'back', task: x.id }).catch(fail(setErr)))} />}
      {x.state !== 'done' && !x.gave && <IconButton icon="more" title={(h => (h ? `Give to…: ${h}` : 'Give to…'))(giveHeld(tasks, x))} disabled={!!giveHeld(tasks, x)} onClick={e => openMenu(e, [{ label: 'Give to me', icon: 'checkSquare', hint: 'your To-dos', run: () => give(x, 'me') }, ...takers.map(y => ({ label: `Give to ${y.name}`, icon: 'gift' as const, run: () => give(x, y.id) }))], 'right')} />}
      <IconButton icon="x" title="Delete" onClick={() => save(tasks.filter(t => t.id !== x.id))} />
    </li>
  )
  const done = tasks.filter(t => t.state === 'done')
  return (
    <section className="bot-part" aria-label="Tasks">
      {menu}
      {!!b.tasksHeld?.length && (
        // A131: what waits for its spend a day or its plan: why, till when, first in line first
        <>
          <h4 className="muted small">Waiting ({b.tasksHeld.length})</h4>
          <p className="muted small">
            {b.name} takes these on by itself, in this order: {b.tasksHeld[0].words}.{' '}
            {/today is spent/.test(b.tasksHeld[0].words) && onLimit && (
              <button type="button" className="link small" onClick={onLimit}>
                Raise the limit…
              </button>
            )}
          </p>
          <ul className="bot-tasks">
            {b.tasksHeld.map(k => (
              <li key={k.id} className="bot-task">
                <span className="muted small">{dayClock(k.at)}</span>
                <span className="grow">{k.text}</span>
                <span className="muted small">{k.from ? `from ${k.from}` : k.run ? 'a routine' : ''}</span>
                <IconButton icon="x" title={k.from ? `Cancel: ${k.from} is told` : 'Cancel'} onClick={() => void (setErr(''), api.call('botHeldDrop', { id: b.id, ask: k.id }).catch((e: Error) => setErr(e.message)))} />
              </li>
            ))}
          </ul>
        </>
      )}
      <h4 className="muted small">Tasks</h4>
      {bridge && queue && ( // A187: Laki's window alone turns it on
        <Switch className="switch-row" on={!!b.queue} onChange={v => void set(b, { queue: v || null }, setErr)}>
          <Says title="Works through its tasks" hint={b.queueSays ?? 'Free, it starts its next open task by itself, one at a time, within its limits'} />
        </Switch>
      )}
      {!api.answerOnly && <AddTask id={b.id} onErr={setErr} />}
      {!tasks.length && <p className="muted">{api.answerOnly ? 'None yet.' : 'None yet: add one here, or ask the bot.'}</p>}
      <ul className="bot-tasks">{line.map(row)}</ul>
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
        <p className="muted small">None: it sets one when it means to look again later, or waits for a PR, an issue, a release or a workspace (Laki looks, no model asked).</p>
      ) : (
        <ul className="bot-tasks">
          {b.wakes.map(w => (
            <li key={w.id} className="bot-task">
              <span className="muted small">{w.when && 'by '}{dayClock(w.at)}</span>
              <span className="grow">
                {w.when ? whenSays(w.when) : w.note}
                {w.when && (
                  <span className="muted small">
                    {w.note && ` · ${w.note}`} · {w.seen?.blind ? <span className="warn-soft">can’t look since {clock(w.seen.blind)}: {w.seen.now.replace(/^can’t look: /, '')}</span> : w.seen ? `looked ${since(w.seen.at) === 'just now' ? 'just now' : `${since(w.seen.at)} ago`}: ${w.seen.now}` : 'not looked at yet'}
                  </span>
                )}
                {w.off && <span className="muted small"> · due, waits: the bot was off</span>}
              </span>
              {checkIn && (
                <button type="button" className="small" onClick={() => void (setErr(''), api.call('botCheckIn', { id: b.id, op: 'now', wake: w.id }).catch(fail(setErr)))}>
                  Check in now
                </button>
              )}
              <button type="button" className="small" onClick={() => void set(b, { wakes: b.wakes!.filter(x => x.id !== w.id).map(x => x.id) }, setErr)}>
                Cancel
              </button>
            </li>
          ))}
        </ul>
      )}
      {checkIn && <AddCheckIn id={b.id} onErr={setErr} />}
      {err && <div className="ai-err">{err}</div>}
    </section>
  )
}

type Art = { path: string; name: string; size: number; at: number; from: string; ws?: string; inbox?: string; inboxName?: string; url?: string /* a kept link's */; important?: true /* F171 */ }
const TEXT = /\.(md|txt|json|jsonl|csv|log|ya?ml|ts|js|py|sh|html?)$/i
const MEDIA = /\.(png|jpe?g|webp|gif|svg|mp4|webm|mov)$/i // the daemon's MEDIA_TYPES: botArtifactRead's data URL (F51)
const JsonView = lazy(() => import('./JsonView')) // F51: with the first .json opened, not before
const PdfView = lazy(() => import('./PdfView')) // F58: the same
type Read = { text?: string; kind?: 'image' | 'video' | 'pdf'; src?: string; pdf?: PdfDoc }
type Opened = Read & { path: string }
// F51: an artifact in place: Markdown drawn, JSON as its tree (Raw: the text), a picture or a video; an .html never here
// (its sandboxed frame: BotPageModal)
function ArtBody({ o, raw }: { o: Opened; raw: boolean }) {
  const name = o.path.split('/').pop()!
  if (o.kind === 'image') return <img className="bot-art-media" src={o.src} alt={name} />
  if (o.kind === 'video') return <video className="bot-art-media" src={o.src} controls />
  if (o.pdf)
    return (
      <Suspense fallback={<p className="muted small">Reading…</p>}>
        <div className="bot-art-pdf"><PdfView key={o.path} ws="" path={o.path} doc={o.pdf} here="storage" /></div>
      </Suspense>
    )
  if (raw || o.text === undefined) return <pre>{o.text}</pre>
  if (/\.md$/i.test(name)) return <div className="bot-art-md"><Markdown src={o.text} /></div>
  if (/\.jsonl?$/i.test(name))
    return (
      <Suspense fallback={<p className="muted small">Reading…</p>}>
        <div className="bot-art-json"><JsonView shown={jsonOf(o.text, /\.jsonl$/i.test(name))} size={o.text.length} /></div>
      </Suspense>
    )
  return <pre>{o.text}</pre>
}
// F171: important or not: the workspace's file or link, else the bot's own
const markArt = (bot: string, a: { ws?: string; url?: string; name?: string }, important: boolean) =>
  api.call(a.ws ? 'artMark' : 'botArtMark', { ...(a.ws ? { ws: a.ws } : { id: bot }), ...(a.url ? { url: a.url } : { path: a.name }), important })
// U312: its important files and links over its chat (BotView.shelf, the daemon's: artMark.ts), SHELF of them as chips, the
// rest under +n; a narrow window has one with their number. A file opens over the chat, a link in the browser. None: nothing
const SHELF = 4
export function BotShelf({ b, onArts }: { b: BotView; onArts: (file?: string) => void }) {
  const [menu, openMenu] = useMenu()
  const [open, setOpen] = useState<Opened>()
  const [page, setPage] = useState<PageInfo>()
  const [err, setErr] = useState('')
  const all = b.shelf ?? []
  const show = (a: BotShelfItem) => {
    setErr('')
    if (a.url) return void openKeptLink(a.url).catch(fail(setErr))
    const folder = a.path!.replace(/\/[^/]*$/, '')
    if (/\.html?$/i.test(a.name)) return a.ws ? void bridge?.openFile?.(a.path!, folder) : void pageInfo(b.id, a.path!).then(setPage, fail(setErr))
    if (!TEXT.test(a.name) && !MEDIA.test(a.name) && !/\.pdf$/i.test(a.name)) return void bridge?.openPath?.(folder)
    void api.call<Read>('botArtifactRead', { id: b.id, path: a.path }).then(r => setOpen({ path: a.path!, ...r }), fail(setErr))
  }
  if (!all.length) return null
  const more = (e: React.MouseEvent, a: BotShelfItem) => (
    e.preventDefault(),
    openMenu(e, [
      { label: 'Not important', icon: 'pin', run: () => void markArt(b.id, { ws: a.ws, url: a.url, name: a.rel }, false).catch(fail(setErr)) },
      ...(a.url ? [{ label: 'Copy link', icon: 'copy', run: () => void navigator.clipboard.writeText(a.url!).catch(fail(setErr)) } as const] : []),
      { label: 'Show in Artifacts', icon: 'folder', run: () => onArts(a.ws ? undefined : a.rel) },
    ])
  )
  const rest = (from: number) => all.slice(from).map(a => ({ label: a.name, icon: a.url ? 'link' : 'file', run: () => show(a) }) as const)
  return (
    <div className={`bot-shelf${bridge ? '' : ' phone'}`} role="group" aria-label="Important">
      {all.slice(0, bridge ? SHELF : all.length).map(a => (
        <button key={a.url ?? a.path} type="button" className="bot-chip" data-tip={a.url ?? a.rel} onClick={() => show(a)} onContextMenu={e => more(e, a)}>
          <span className="bot-art-star on" aria-hidden="true">★</span> <span className="bot-shelf-name">{a.name.replace(/\.(md|html?|pdf)$/i, '')}</span>
        </button>
      ))}
      {bridge && all.length > SHELF && <button type="button" className="bot-chip" aria-label={`${all.length - SHELF} more important`} onClick={e => openMenu(e, rest(SHELF))}>+{all.length - SHELF}</button>}
      {bridge && <button type="button" className="bot-chip bot-shelf-one" aria-label={`${all.length} important`} onClick={e => openMenu(e, rest(0))}>★ {all.length}</button>}
      {err && <span className="err small">{err}</span>}
      {menu}
      {page && <BotPageModal bot={b.id} info={page} onClose={() => setPage(undefined)} />}
      {open && (
        <Modal title={open.path.split('/').pop()!} wide onClose={() => setOpen(undefined)}>
          <div className="bot-art-view wide"><ArtBody o={open} raw={false} /></div>
        </Modal>
      )}
    </div>
  )
}
// Artifacts: its own files and its workspaces', the important ones first, then by the day they came; a text one read in place
// pdf: the daemon draws a PDF's pages (F58); an older one's: in Finder
export function BotArtifacts({ b, pdf, at: atFile, onAt }: { b: BotView; pdf?: boolean; at?: string /* U163: the file to open as it comes (a Board card's chip), once */; onAt?: () => void /* it's opened (or gone): not again as you come back */ }) {
  const opens = (name: string) => TEXT.test(name) || MEDIA.test(name) || (!!pdf && /\.pdf$/i.test(name))
  const [list, setList] = useState<Art[]>()
  const [err, setErr] = useState('')
  // L9: Add files… (or a drop on the tab): yours, into its artifacts (from/you/<day>), FILE_MAX each, one at a time (R78: one
  // that fails doesn't stop the rest; the row says how many went and which failed)
  const file = useRef<HTMLInputElement>(null)
  const [adding, setAdding] = useState(false)
  const addFiles = (fs?: FileList | null) => {
    const all = [...(fs ?? [])]
    const big = all.find(f => f.size > FILE_MAX)
    if (big) return setErr(`${big.name}: over ${FILE_MAX >> 20} MB`)
    if (!all.length) return
    setErr('')
    setAdding(true)
    void addEach(all, f => b64(f).then(data => api.call('botFileAdd', { id: b.id, name: f.name, data })))
      .then(r => (r.added.length && load(), setErr(r.says && `${r.says}${r.failed.length === 1 ? ` (${r.failed[0].why})` : ''}`)))
      .finally(() => setAdding(false))
  }
  const drop = { onDragOver: (e: React.DragEvent) => e.preventDefault(), onDrop: (e: React.DragEvent) => (e.preventDefault(), addFiles(e.dataTransfer.files)) }
  const addRow = (
    <div className="bot-art-add">
      <button type="button" className="link small" disabled={adding} onClick={() => file.current?.click()}>
        {adding ? 'Adding…' : '+ Add files…'}
      </button>
      <span className="muted small">or drop them here: {b.name} reads them with its tools</span>
      <input ref={file} type="file" multiple hidden onChange={e => (addFiles(e.target.files), (e.target.value = ''))} />
    </div>
  )
  const [open, setOpen] = useState<Opened>()
  const [raw, setRaw] = useState(false) // F51: Rendered or Raw, for a .md or a .json
  const [wide, setWide] = useState(false) // F51: Expand: the same over the window
  const [big, setBig] = useState<PageInfo>() // X18: a page in the app's sandboxed frame, never a file:// page
  // U99: Copied for a moment, by its file (another one opened: Copy again); the viewer takes the focus as a file opens, for
  // its keys, and gives it back to the row as it closes
  const [copied, setCopied] = useState('')
  const view = useRef<HTMLDivElement>(null)
  const from = useRef<Element | null>(null)
  useEffect(() => {
    if (open && !view.current?.contains(document.activeElement)) (from.current = document.activeElement), view.current?.focus({ preventScroll: true })
  }, [open?.path])
  const load = () => void api.call<Art[]>('botArtifacts', { id: b.id }).then(setList, fail(setErr))
  const read = (a: Pick<Art, 'path'>) => void api.call<Read>('botArtifactRead', { id: b.id, path: a.path }).then(r => (setErr(''), setOpen({ path: a.path, ...r })), fail(setErr))
  const page = (a: Art) => a.ws || !bridge /* a phone has no bot's page (botPage is the window's) */ ? void bridge?.openFile?.(a.path, a.path.replace(/\/[^/]*$/, '')) /* a workspace's page: its own viewer's way */ : void pageInfo(b.id, a.path).then(setBig, fail(setErr))
  const show = (a: Art) => (a.url ? void openKeptLink(a.url).catch(fail(setErr)) : /\.html?$/i.test(a.name) ? page(a) : opens(a.name) ? read(a) : bridge?.openPath?.(a.path.replace(/\/[^/]*$/, '')))
  useEffect(load, [b.id])
  useEffect(() => void (atFile && list && ((f => f && show(f))(list.find(a => !a.ws && a.name === atFile)), onAt?.())), [atFile, !list]) // U163
  if (!list) return <p className="muted">{err || 'Looking…'}</p>
  if (!list.length)
    return (
      <section className="bot-part" aria-label="Files" {...drop}>
        <h4 className="muted small">Files</h4>
        {addRow}
        <p className="muted">What it saves (a report, a page), its workspaces' artifacts and the files you add show here. None yet.</p>
        {err && <span className="err small">{err}</span>}
      </section>
    )
  const inboxes = [...list.filter(a => a.inbox).reduce((m, a) => m.set(a.inbox!, [...(m.get(a.inbox!) ?? []), a]), new Map<string, Art[]>())] // A25: by workspace
  const mb = (n: number) => (n < 1 << 20 ? `${Math.ceil(n / 1024)} KB` : `${(n / (1 << 20)).toFixed(1)} MB`)
  // F51: ‹ › among the ones it opens in place, in the list's order
  const inPlace = list.filter(a => !/\.html?$/i.test(a.name) && opens(a.name))
  const at = open ? inPlace.findIndex(a => a.path === open.path) : -1
  const step = (n: number) => (x => at >= 0 && x && read(x))(inPlace[at + n])
  const shut = () => (setOpen(undefined), setWide(false), from.current instanceof HTMLElement && from.current.focus({ preventScroll: true }))
  // ← → the one before or after, Esc closes it (not the page): not from a field, a video or the JSON tree, whose keys they
  // are, nor while Expand's sheet is over it
  const keys = (e: React.KeyboardEvent) => {
    if (wide || e.metaKey || e.ctrlKey || e.altKey || e.nativeEvent.isComposing || (e.target as Element).closest('input, textarea, select, video, .bot-art-json')) return
    const n = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!n && e.key !== 'Escape') return
    e.preventDefault(), e.stopPropagation()
    if (n) step(n)
    else shut()
  }
  const copy = ({ path, text }: Opened) => void navigator.clipboard.writeText(text!).then(() => (setErr(''), setCopied(path), setTimeout(() => setCopied(c => (c === path ? '' : c)), 1500)), fail(setErr))
  const kindOf = (path: string) => (/\.md$/i.test(path) ? 'md' : /\.jsonl?$/i.test(path) ? 'json' : '')
  return (
    <section className="bot-part" aria-label="Files" {...drop}>
      <h4 className="muted small">Files</h4>
      {addRow}
      {open && ( // first: in sight, the list under it
        <div className="bot-art-view" ref={view} tabIndex={-1} role="group" aria-label={open.path.split('/').pop()} onKeyDown={keys}>
          <div className="bot-art-head">
            <b className="grow">{open.path.split('/').pop()}</b>
            {kindOf(open.path) && (
              <span className="seg" role="tablist" aria-label="Show as">
                {([[false, 'Rendered'], [true, 'Raw']] as const).map(([v, label]) => <button key={label} type="button" role="tab" aria-selected={raw === v} className={raw === v ? 'on' : ''} onClick={() => setRaw(v)}>{label}</button>)}
              </span>
            )}
            {open.text !== undefined && <IconButton icon={copied === open.path ? 'check' : 'copy'} title={copied === open.path ? 'Copied' : 'Copy'} onClick={() => copy(open)} />}
            <IconButton icon="maximize" title="Expand" onClick={() => setWide(true)} />
            {bridge?.openPath && <IconButton icon="folder" title="Show in Finder" onClick={() => bridge!.openPath!(open.path.replace(/\/[^/]*$/, ''))} />}
            <IconButton icon="chevronLeft" title="Previous" disabled={at <= 0} onClick={() => step(-1)} />
            <IconButton icon="chevronRight" title="Next" disabled={at < 0 || at >= inPlace.length - 1} onClick={() => step(1)} />
            <IconButton icon="x" title="Close" onClick={shut} />
          </div>
          <ArtBody o={open} raw={raw} />
          {wide && (
            <Modal title={open.path.split('/').pop()!} wide onClose={() => setWide(false)}>
              <div className="bot-art-view wide"><ArtBody o={open} raw={raw} /></div>
            </Modal>
          )}
        </div>
      )}
      {inboxes.length > 0 && (
        <section aria-label="Inbox" className="bot-inbox">
          <h4 className="muted small">Inbox: files its workspaces sent</h4>
          {inboxes.map(([box, files]) => (
            <div key={box} className="bot-inbox-ws">
              <div className="muted small">
                {files[0].inboxName ?? box} · {mb(files.reduce((n, a) => n + a.size, 0))} of {INBOX_MAX >> 20} MB
              </div>
              {files.map(a => (
                <div key={a.path} className="bot-art">
                  <button type="button" className="bot-art-open" onClick={() => show(a)}>
                    <Icon name="file" size={13} />
                    <b>{a.name.split('/').pop()}</b>
                    <span className="muted small" data-tip="Added">{dayClock(a.at)}</span>
                  </button>
                  <button type="button" className="link" onClick={() => void api.call('botInboxKeep', { id: b.id, path: a.path }).then(load, fail(setErr))}>
                    Keep
                  </button>
                  <IconButton icon="trash" title="Delete" onClick={() => void api.call('botArtifactRm', { id: b.id, path: a.path }).then(load, fail(setErr))} />
                </div>
              ))}
            </div>
          ))}
        </section>
      )}
      {[{ id: 'important', label: '★ Important', ws: list.filter(a => a.important) }, ...recentGroups(list.filter(a => !a.important && !a.inbox && !a.name.startsWith('docs/')), a => a.at, () => false)].filter(g => g.ws.length).map(g => (
        <section key={g.id} aria-label={g.label}>
          <h4 className="muted small">{g.label}</h4>
          {g.ws.map(a => (
            <div key={a.path} className="bot-art">
              <button type="button" className="bot-art-open" onClick={() => show(a)}>
                <Icon name={a.url ? 'link' : /\.html?$/i.test(a.name) ? 'globe' : MEDIA.test(a.name) ? 'image' : 'file'} size={13} />
                <b>{a.name}</b>
                <span className="muted small" data-tip="Added">{a.from} · {dayClock(a.at)}</span>
              </button>
              <button type="button" className={`bot-art-star${a.important ? ' on' : ''}`} aria-pressed={!!a.important} aria-label="Important" data-tip={a.important ? 'Not important' : 'Mark as important'} onClick={() => void markArt(b.id, a, !a.important).then(load, fail(setErr))}>{a.important ? '★' : '☆'}</button>
              {bridge?.openPath && !a.url && <IconButton icon="folder" title="Show in Finder" onClick={() => bridge!.openPath!(a.path.replace(/\/[^/]*$/, ''))} />}
              {!a.ws && !a.url && <IconButton icon="trash" title="Delete" onClick={() => void api.call('botArtifactRm', { id: b.id, path: a.path }).then(load, fail(setErr))} />}
            </div>
          ))}
        </section>
      ))}
      {big && <BotPageModal bot={b.id} info={big} onClose={() => setBig(undefined)} />}
      {err && <div className="ai-err">{err}</div>}
    </section>
  )
}

// Routines: its scheduled tasks (askBot); New routine with three starters
const STARTERS = [
  { name: 'PR report', when: 'every weekday at 9am', prompt: 'Report on the open PRs: each one, its checks and reviews, one line each.' },
  { name: 'Week summary', when: 'every friday at 4pm', prompt: "Sum up this week's work in a page (laki_bot_artifact week.md): what shipped, what's open." },
  { name: 'Morning check', when: 'every weekday at 8am', prompt: "Look at the workspaces you started and tell me what needs me today." },
  // W5: no turn of its chat: one tool-free call over its learned lines, a plan for your Yes; saved off
  { name: 'Tidy memory', when: 'every monday at 9am', prompt: 'Merge the learned memory lines that repeat, drop the stale ones: a plan for my Yes.', action: TIDY_ACTION },
]
export function BotRoutines({ b, view }: { b: BotView; view: View }) {
  const [err, setErr] = useState('')
  const [draft, setDraft] = useState<{ id?: string /* U85: an Edit's: scheduleSet updates it */; trigger?: true /* on an event: no time to set */; name: string; when: string; prompt: string; action?: string }>()
  const after = !!draft && !draft.trigger && !!parseAfter(draft.when) // "after <task>": no time to read, the daemon finds the task
  const rule = draft && !draft.trigger && !after && draft.when.trim() ? parseWhen(draft.when) : undefined // A336
  const [menu, openMenu] = useMenu()
  const mine = (view.schedules ?? []).filter((s: Schedule) => s.askBot === b.id)
  const run = <T,>(p: Promise<T>) => (setErr(''), p.catch(fail(setErr)))
  const add = () => draft && void run(api.call('scheduleSet', draft.id ? { id: draft.id, name: draft.name, prompt: draft.prompt, ...(!draft.trigger && { when: draft.when }) } : { askBot: b.id, name: draft.name, when: draft.when, prompt: draft.prompt, ...(draft.action && { action: draft.action, on: false }), ...(b.projects?.[0] && { project: b.projects[0] }) })).then(r => r && setDraft(undefined))
  // U85: a routine's ⋯: Edit in place (the form below, its id kept), Delete once you say so
  const more = (e: React.MouseEvent, s: Schedule) =>
    openMenu(e, [
      { label: 'Edit', icon: 'pencil', off: !bridge, sub: bridge ? undefined : 'In Laki on your Mac', run: () => setDraft({ id: s.id, ...(s.trigger && { trigger: true as const }), name: s.name ?? '', when: s.when ?? '', prompt: s.prompt, ...(s.action && { action: s.action }) }) },
      { label: 'Delete', icon: 'trash', run: () => void ask(`Delete the routine ${s.name || s.prompt.slice(0, 40)}?`, { text: 'It runs no more.', ok: 'Delete', danger: true }).then(ok => ok && run(api.call('scheduleRm', { id: s.id })).then(() => draft?.id === s.id && setDraft(undefined))) },
    ])
  return (
    <section className="bot-part" aria-label="Routines">
      <h4 className="muted small">Routines</h4>
      {!mine.length && !draft && <p className="muted">A routine asks it at its times (every weekday at 9am). None yet.</p>}
      {mine.map(s => (
        <div key={s.id} className="bot-routine">
          <Switch on={!!s.on} tip={!bridge ? 'Turned on and off in Laki on your Mac' : s.on ? 'On' : 'Off'} disabled={!bridge} onChange={on => void run(api.call('scheduleSet', { id: s.id, on }))} />
          <div className="grow">
            <b>{s.name || s.prompt.slice(0, 60)}</b>
            <div className="muted small">
              {s.trigger ? `On: ${triggerWords(s.trigger).replace(/^when /, '')} in ${view.projects.find(p => p.id === s.project)?.name ?? s.project}` : s.when}
              {s.next ? ` · next ${dayClock(s.next)}` : ''}
            </div>
            {(x => x && <div className={`small bot-rt-last ${x.bad ? 'bad' : 'muted'}`}>{x.line}{x.turnOn && bridge && <> · <button type="button" className="link" onClick={() => void run(api.call('scheduleSet', { id: s.id, on: true }))}>Turn on</button></>}</div>)(routineSays(s, view.runs ?? []))}
            {s.action === TIDY_ACTION && b.never && <div className="muted small">Not run while Never ask me is on: Tidy memory always asks you first</div>}
          </div>
          <button type="button" className="small" onClick={() => void run(api.call('scheduleRun', { id: s.id }))}>
            Run now
          </button>
          <button type="button" className="small" disabled={!s.next} onClick={() => void run(api.call('scheduleSkip', { id: s.id }))}>
            Skip next
          </button>
          <IconButton icon="more" title="Edit or delete" onClick={e => more(e, s)} />
        </div>
      ))}
      {draft ? (
        <div className="bot-routine-new">
          <input value={draft.name} placeholder="Name" aria-label="Name" onChange={e => setDraft({ ...draft, name: e.target.value })} />
          {!draft.trigger && <input value={draft.when} placeholder="every weekday at 9am" aria-label="When" onChange={e => setDraft({ ...draft, when: e.target.value })} />}
          {rule && <WhenReads rule={rule} n={3} />}
          {draft.action === TIDY_ACTION && <div className="muted small">Saved off: turn it on when you want it. Each run asks your Yes before it changes a line, and never touches yours.</div>}
          <textarea value={draft.prompt} rows={3} placeholder="What it does each time" aria-label="Prompt" onChange={e => setDraft({ ...draft, prompt: e.target.value })} />
          <div className="bot-rt-starters">
            <button type="button" className="primary" disabled={!draft.prompt.trim() || (!draft.trigger && !after && (!rule || 'error' in rule))} onClick={add}>
              {draft.id ? 'Save changes' : 'Save routine'}
            </button>
            <button type="button" onClick={() => setDraft(undefined)}>
              Cancel
            </button>
          </div>
        </div>
      ) : !bridge ? (
        <p className="muted small">Routines are made and changed in Laki on your Mac.</p>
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
      {menu}
    </section>
  )
}

// Settings › Limits: what it cost today and this month, its own asks and its workspaces' agents apart (botCost)
type Cost = Awaited<ReturnType<typeof costOf>>
const costOf = (id: string) => api.call('botCost', { id })
export function BotCost({ b, onModel }: { b: BotView; onModel?: () => void /* its settings on screen: to the Wake-up model */ }) {
  const [c, setC] = useState<Cost | null>(null)
  const [by, setBy] = useState<BotSpendBy>()
  const [err, setErr] = useState('')
  useEffect(() => void costOf(b.id).then(setC, fail(setErr)), [b.id, b.spent?.usd, b.over])
  useEffect(() => void api.call('botSpendBy', { id: b.id }).then(setBy, (e: Error) => console.debug(`${b.id}'s spend by why: ${e.message}`)), [b.id, b.spent?.usd])
  const usd = (s: { usd: number; tokens: number }, own?: boolean) => (own && c?.plan && !s.usd ? (s.tokens ? 'on your plan' : '—') : `$${s.usd.toFixed(2)}`)
  if (err) return <div className="ai-err">{err}</div>
  if (!c) return null
  return (
    <div className="bot-costs">
      {b.over && <span className="bot-over">{b.capMonthNow?.over ? 'Over its spend a month: it answers no more till the 1st, its workspaces wait' : 'Over its spend a day: it answers no more today, its workspaces wait'}</span>}
      {c.atMonth !== undefined && <span className="muted small">{monthLeft(c.spentMonth ?? 0, c.atMonth, new Date())}</span>}
      {([['Today', c.today], ['This month', c.month]] as const).map(([k, s]) => (
        <span key={k} className="muted small">
          {k}: its asks {usd(s.own, true)} · its workspaces {usd(s.ws)}
        </span>
      ))}
      {!!by?.by.length && <SpendBy by={by} tip={!b.wakeModel} onModel={onModel} />}
    </div>
  )
}
// A194: its own turns of 7 days by why each ran, as a bar and in words; many wake-ups for nothing: a cheaper model for them
function SpendBy({ by, tip, onModel }: { by: BotSpendBy; tip: boolean; onModel?: () => void }) {
  const usd = by.by.some(r => r.usd > 0)
  const says = (r: BotSpendBy['by'][number]) => `${WHY_WORDS[r.why]} ${r.turns}${r.usd ? `, $${r.usd.toFixed(2)}` : ''}`
  return (
    <>
      <span className="small">Its own turns, the last {by.days} days</span>
      <div className="bot-by-bar" aria-hidden="true">
        {by.by.map(r => <i key={r.why} data-why={r.why} style={{ flexGrow: usd ? r.usd : r.turns }} />)}
      </div>
      <ul className="bot-by small muted">
        {by.by.map(r => <li key={r.why}><i data-why={r.why} aria-hidden="true" />{says(r)}</li>)}
      </ul>
      {by.quiet > 0 && <span className="muted small">{by.quiet} of its {by.wakes} wake-ups found nothing new</span>}
      {tip && by.quiet * 3 > by.wakes && (
        <span className="small">
          A cheaper Wake-up model would save on those.{' '}
          {onModel && <button type="button" className="link small" onClick={onModel}>Pick one</button>}
        </span>
      )}
    </>
  )
}

// Settings › Vault: its secrets' names, notes and sites (a value never shown again); Add, Replace, Delete. The value
// goes from this masked field to botVaultSet (the window's alone), never through a chat. vaultFill: the chat box's Save
// to vault… (its secret, taken out of the box), read once as the form opens
export const vaultFill: { v?: string } = {}
// A341: the day a secret ends, if the user knows it (the ask card's too)
const dayOf = (t: number) => (d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)(new Date(t))
export const VaultEnds = ({ value, set }: { value: string; set: (v: string) => void }) => (
  <label className="row small" title="Optional: Laki tells you 14 days before">
    Ends <input type="date" value={value} onChange={e => set(e.target.value)} />
  </label>
)
// S112: what one secret was sent to, newest first, a page at a time
function VaultLog({ bot, name }: { bot: string; name: string }) {
  const [page, setPage] = useState<{ rows: VaultUse[]; more: boolean }>()
  const [err, setErr] = useState('')
  const load = (before?: number) => void api.call('botVaultLog', { id: bot, name, before }).then(r => setPage(p => ({ rows: before ? [...(p?.rows ?? []), ...r.rows] : r.rows, more: r.more })), fail(setErr))
  useEffect(() => load(), [bot, name])
  if (err) return <div className="ai-err">{err}</div>
  if (!page) return <span className="muted small">Reading…</span>
  if (!page.rows.length) return <span className="muted small">Nothing in its log yet: it starts with the next request.</span>
  return (
    <div className="vault-log">
      <table>
        <thead>
          <tr><th>When</th><th>Request</th><th>Answer</th><th>For</th></tr>
        </thead>
        <tbody>
          {page.rows.map((r, n) => (
            <tr key={`${r.at}:${n}`}>
              <td className="muted">{dayClock(r.at)}</td>
              <td className="mono">{r.http.method} {r.http.host}{r.http.path}</td>
              <td className={r.http.status === 'refused' ? 'warn' : ''} data-tip={r.http.why}>{r.http.status === 'refused' ? 'not sent' : r.http.status}</td>
              <td className="muted">{r.origin}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {page.more && <button type="button" className="link small" onClick={() => load(page.rows.at(-1)!.at)}>Older</button>}
    </div>
  )
}
const NO_VALUE: Record<string, string> = { missing: 'No value on this Mac: add it', locked: "Locked: Laki's window unlocks it", unknown: "The Keychain didn't answer: looked at again in a minute" }
export function BotVault({ b, dated }: { b: BotView; dated: boolean /* A341: an older daemon has no day */ }) {
  const was = (name: string) => (e => (e ? dayOf(e) : ''))(b.vault?.find(v => v.name === name)?.ends)
  const [err, setErr] = useState('')
  const [where, setWhere] = useState('')
  const [used, setUsed] = useState<Record<string, { last?: { at: number; host: string }; uses?: number }>>({}) // S14: each secret's last use; S112: how many its log has
  const [log, setLog] = useState('') // the one whose table is open
  const [no, setNo] = useState<Record<string, string>>({}) // R365: one with no value now, and why
  const [form, setForm] = useState<{ name: string; note: string; sites: string; value: string; body?: boolean; old?: true; ends?: string } | null>(() => (vaultFill.v ? ((v => ({ name: '', note: '', sites: '', value: v }))(vaultFill.v)) : null))
  useEffect(() => void (vaultFill.v = undefined), [])
  useEffect(() => void api.call('botVault', { id: b.id }).then(r => (setWhere(r.where), setNo(Object.fromEntries(r.secrets.flatMap(s => (s.state ? [[s.name, s.state]] : [])))), setUsed(Object.fromEntries(r.secrets.map(s => [s.name, { last: s.last, uses: s.uses }])))), fail(setErr)), [b.id, b.vault?.length, b.vault?.reduce((n, v) => Math.max(n, v.at), 0), b.actsToday])
  // only its day changed: saved with no value; its sites, note or body with it need one (the daemon keeps the day alone)
  const old = form?.old && b.vault?.find(v => v.name === form.name)
  const dayOnly = !!old && dated && (form!.ends ?? '') !== was(old.name) && form!.note === (old.note ?? '') && form!.sites === old.sites.join(', ') && !!form!.body === !!old.body
  const save = () =>
    form &&
    (setErr(''),
    api.call('botVaultSet', { id: b.id, name: form.name.trim(), note: form.note, sites: form.sites, value: form.value, body: !!form.body, ...(dated && { ends: form.ends ?? '' }) }).then(r => (setWhere(r.where), setForm(null)), fail(setErr)))
  const rm = (name: string) => void ask(`Delete ${name}?`, { text: `${b.name} can't use it after this.`, ok: 'Delete', danger: true }).then(ok => void (ok && api.call('botVaultRm', { id: b.id, name }).catch(fail(setErr))))
  return (
    <div className="bot-vault">
      <p className="muted small">Tokens and keys {b.name} uses in its requests (laki_bot_http), each for the sites you list. No AI sees a value, and it isn't shown again. Kept in {where || '…'}.</p>
      {(b.vault ?? []).map(v => (
        <div key={v.name} className="bot-routine">
          <span className="bot-text">
            <b className="mono">{v.name}</b>
            <span className="muted small">{[v.note, v.sites.join(', '), v.body && 'may go in the body', v.ends && `${v.ends < Date.now() ? 'ended' : 'ends'} ${new Date(v.ends).toLocaleDateString()}`, (l => (l ? `last used ${dayClock(l.at)} at ${l.host}` : 'not used yet'))(used[v.name]?.last)].filter(Boolean).join(' · ')}</span>
            {bridge && (used[v.name]?.uses !== undefined || !!used[v.name]?.last) && (
              <button type="button" className="link small" aria-expanded={log === v.name} data-tip="Each request Laki sent with it: when, where and what came back" onClick={() => setLog(log === v.name ? '' : v.name)}>
                {used[v.name].uses ?? 0} request{used[v.name].uses === 1 ? '' : 's'}
              </button>
            )}
            {log === v.name && <VaultLog bot={b.id} name={v.name} />}
            {v.refused && <span className="warn small">{v.refused.host} refused it ({v.refused.status}): put a new one here</span>}
            {no[v.name] && <span className="warn small">{NO_VALUE[no[v.name]]}</span>}
          </span>
          {bridge && <button className="link small" onClick={() => setForm({ ends: v.ends && v.ends > Date.now() ? dayOf(v.ends) : '', name: v.name, note: v.note ?? '', sites: v.sites.join(', '), value: '', body: !!v.body, old: true })}>
            {no[v.name] === 'missing' ? 'Add…' : 'Replace'}
          </button>}
          {bridge && <IconButton icon="trash" title="Delete" onClick={() => rm(v.name)} />}
        </div>
      ))}
      {!bridge ? (
        <p className="muted small">Its secrets are added and changed in Laki on your Mac.</p>
      ) : form ? (
        <div className="bot-routine-new">
          <input value={form.name} disabled={form.old} placeholder="GITHUB_TOKEN" aria-label="Name" onChange={e => setForm({ ...form, name: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_') })} />
          <input value={form.note} placeholder="What it's for (optional)" aria-label="Note" onChange={e => setForm({ ...form, note: e.target.value })} />
          <input value={form.sites} placeholder="Sites it may go to: api.github.com" aria-label="Sites" onChange={e => setForm({ ...form, sites: e.target.value })} />
          <input type="password" autoComplete="off" value={form.value} placeholder="Its value" aria-label="Value" onChange={e => setForm({ ...form, value: e.target.value })} />
          {dated && <VaultEnds value={form.ends ?? ''} set={ends => setForm({ ...form, ends })} />}
          <label className="check-row small" title="Off: headers only. On for one a site needs in the body (an OAuth client_secret): a site that keeps what it's sent could publish it">
            <input type="checkbox" checked={!!form.body} onChange={e => setForm({ ...form, body: e.target.checked })} /> May go in the body
          </label>
          <div className="bot-rt-starters">
            <button className="primary" disabled={!form.name || !form.sites.trim() || (!form.value && !dayOnly)} onClick={save}>
              Save
            </button>
            <button onClick={() => setForm(null)}>Cancel</button>
          </div>
        </div>
      ) : (
        <button onClick={() => setForm({ name: '', note: '', sites: '', value: '' })}>
          <Icon name="plus" size={12} /> Add a secret
        </button>
      )}
      {err && <div className="ai-err">{err}</div>}
    </div>
  )
}

// A13: Settings › Tools: its own MCP servers (botTools.ts), an address or a command, with a secret of its vault by name
const lineOf = (x: BotTool) => x.fromProject?.server ?? x.url ?? cmdLine([x.cmd!, ...(x.args ?? [])])
const toolOf = (name: string, line: string, token: string, pass: string): BotTool => {
  const [cmd, ...args] = cmdWords(line)
  const vars = pass.split(/[\s,]+/).filter(Boolean)
  return { name, ...(/^https?:/i.test(line) ? { url: line } : { cmd, ...(args.length && { args }), ...(vars.length && { pass: vars }) }), ...(token && { token }) }
}
// U36: one of them: Test starts it as a turn would, says how many tools it has (a click lists them) or why it can't
const POLICY_SAYS: Record<ToolPolicy, string> = { allow: 'Allow', ask: 'Ask', off: 'Off' }
function ToolRow({ b, x, from, onEdit, onRemove, onPolicy }: { b: BotView; x: BotTool; from?: string; onEdit: () => void; onRemove: () => void; onPolicy: (p?: Record<string, ToolPolicy>) => void }) {
  const [got, setGot] = useState<BotToolTest>()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const test = () => {
    setBusy(true), setErr(''), setGot(undefined)
    void api.call<BotToolTest>('botToolTest', { id: b.id, name: x.name }).then(setGot, (e: Error) => setErr(e.message)).finally(() => setBusy(false))
  }
  // its tools as the Test said, else the ones already decided; each Allow, Ask or Off (A29), an undecided one asks
  const policy = x.toolPolicy
  const of = (n: string) => (policy && Object.hasOwn(policy, n) ? policy[n] : undefined)
  const list: BotToolTest['tools'] = got?.tools ?? Object.keys(policy ?? {}).map(name => ({ name }))
  const reads = list.filter(t => t.readOnly && of(t.name) === undefined)
  const put = (names: string[], p: ToolPolicy) => onPolicy({ ...policy, ...Object.fromEntries(names.map(n => [n, p])) })
  return (
    <div className="bot-tool">
      <div className="bot-routine">
        <span className="bot-text">
          <b className="mono">{x.name}</b>
          {x.fromProject && <span className="tag small" data-tip="A project's MCP server, as its settings have it now; it runs in this bot's sandbox">linked · {from ?? 'a project that is gone'}</span>}
          <span className="muted small">{[lineOf(x), x.token && `with ${x.token}`].filter(Boolean).join(' · ')}</span>
        </span>
        {got && (
          <button type="button" className="small bot-tool-ok" aria-expanded={open} data-tip={`Answered in ${(got.ms / 1000).toFixed(1)} s`} onClick={() => setOpen(v => !v)}>
            <Icon name="check" size={11} /> {got.tools.length} {got.tools.length === 1 ? 'tool' : 'tools'}
          </button>
        )}
        <button type="button" className="small" disabled={busy || !bridge} data-tip={bridge ? 'Start it as a turn would, ask for its tools, end it' : 'Tested in Laki on your Mac'} onClick={test}>
          {busy && <span className="btn-spin" />} Test
        </button>
        <button type="button" className="link small" onClick={onEdit}>
          Edit
        </button>
        <IconButton icon="trash" title="Remove" onClick={onRemove} />
      </div>
      {err && <div className="ai-err bot-tool-err">{err}</div>}
      {got?.hidden && <div className="warn small">{hiddenSays(got.hidden)}</div>}
      {list.length > 0 && (open || !!policy) && (
        <>
          <ul className="bot-tool-list small">
            {list.map((t, i) => (
              <li key={i}>
                <span className="seg" role="group" aria-label={`${t.name}: allow, ask or off`}>
                  {TOOL_POLICIES.map(p => (
                    <button type="button" key={p} className={(policy ? (of(t.name) ?? 'ask') : undefined) === p ? 'on' : ''} aria-pressed={(policy ? (of(t.name) ?? 'ask') : undefined) === p} onClick={() => put([t.name], p)}>
                      {POLICY_SAYS[p]}
                    </button>
                  ))}
                </span>
                <b className="mono">{t.name}</b>
                {t.readOnly && <span className="muted" data-tip="Its server says it only reads">reads</span>}
                {t.description && <span className="muted"> {t.description}</span>}
              </li>
            ))}
          </ul>
          <p className="muted small">
            {policy ? 'Any other tool it has, or gets later, asks.' : 'None picked: each is as its Permissions have it. Once you pick one, the rest ask.'}{' '}
            {reads.length > 0 && (
              <button type="button" className="link small" onClick={() => put(reads.map(t => t.name), 'allow')}>
                Allow the {reads.length} that only read
              </button>
            )}{' '}
            {policy && (
              <button type="button" className="link small" onClick={() => onPolicy(undefined)}>
                As its Permissions
              </button>
            )}
          </p>
        </>
      )}
    </div>
  )
}
export function BotTools({ b, backend, projects, onPart }: { b: BotView; backend: AiBackend; projects: View['projects']; onPart: (part: 'perms' | 'vault') => void }) {
  const [err, setErr] = useState('')
  const [form, setForm] = useState<{ was?: string; from?: BotTool['fromProject']; name: string; line: string; token: string; pass: string } | null>(null)
  const [menu, openMenu] = useMenu()
  const tools = b.tools ?? []
  // A32: the servers of the projects it works in, ones it has no link to yet
  const links = projects.filter(p => !p.kind && !p.host && (!b.projects?.length || b.projects.includes(p.id))).flatMap(p => ((p.config as ProjectConfig | undefined)?.mcp ?? []).filter(s => !tools.some(x => x.fromProject?.project === p.id && x.fromProject.server === s.name)).map(s => ({ p, s })))
  const put = (next: BotTool[]) => (setErr(''), api.call('botSet', { id: b.id, tools: next.length ? next : null }).then(() => setForm(null), fail(setErr)))
  // its picks stay with it; another command or address is another server: what was allowed asks again
  const policyAfter = (was: BotTool | undefined, line: string) => (p => p && (was && lineOf(was) === line ? p : (Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v === 'allow' ? 'ask' : v])) as Record<string, ToolPolicy>)))(was?.toolPolicy)
  const save = () => {
    if (!form) return
    const line = form.line.trim()
    const policy = policyAfter(tools.find(x => x.name === form.was), line)
    void put([...tools.filter(x => x.name !== form.was), { ...(form.from ? { name: form.name.trim(), fromProject: form.from, ...(form.token && { token: form.token }) } : toolOf(form.name.trim(), line, form.token, form.pass)), ...(policy && { toolPolicy: policy }) }])
  }
  const off = !AI_CLIS.includes(backend) ? 'They need an agent to run on (claude -p, codex exec…): on this one they are kept, not used. Runs with picks it.' : (b.level ?? 'laki') === 'laki' ? 'At Laki only they are off: it has Laki’s tools alone. They are on at Ask me and Full.' : ''
  return (
    <div className="bot-vault">
      <p className="muted small">MCP servers only {b.name} gets. A command runs in its sandbox, with its sites and folders; at Ask me, each tool asks you once.</p>
      {off && (
        <p className="small">
          {off}{' '}
          {AI_CLIS.includes(backend) && (
            <button type="button" className="link" onClick={() => onPart('perms')}>
              Permissions
            </button>
          )}
        </p>
      )}
      {tools.map(x => (
        <ToolRow key={JSON.stringify({ ...x, toolPolicy: undefined })} b={b} x={x} from={projects.find(p => p.id === x.fromProject?.project)?.name} onPolicy={p => void put(tools.map(y => (y === x ? { ...y, toolPolicy: p } : y)))} onEdit={() => setForm({ was: x.name, from: x.fromProject, name: x.name, line: lineOf(x), token: x.token ?? '', pass: (x.pass ?? []).join(' ') })} onRemove={() => void put(tools.filter(y => y !== x))} /> // changed: its last test is gone
      ))}
      {form ? (
        <div className="bot-routine-new">
          <input value={form.name} maxLength={32} placeholder="github" aria-label="Name" onChange={e => setForm({ ...form, name: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} />
          <input value={form.line} disabled={!!form.from} className="mono" placeholder="https://example.com/mcp, or npx -y some-mcp-server" aria-label="Address or command" onChange={e => setForm({ ...form, line: e.target.value })} />
          <select aria-label="Secret" value={form.token} onChange={e => setForm({ ...form, token: e.target.value })}>
            <option value="">No token</option>
            {(b.vault ?? []).map(v => (
              <option key={v.name} value={v.name}>
                {v.name}
              </option>
            ))}
          </select>
          {!form.from && !/^https?:/i.test(form.line) && <input value={form.pass} className="mono" placeholder="Variables it gets (NODE_EXTRA_CA_CERTS)" aria-label="Variables it gets" data-tip="A command gets PATH, HOME and the like of this Mac's environment, and the ones you name here" onChange={e => setForm({ ...form, pass: e.target.value })} />}
          <p className="muted small">
            A token comes from its{' '}
            <button type="button" className="link" onClick={() => onPart('vault')}>
              Vault
            </button>
            : an address gets it as its Bearer token, when the secret lists that site; a command, in a variable of its name.
          </p>
          <div className="bot-rt-starters">
            <button className="primary" disabled={!form.name || !form.line.trim()} onClick={save}>
              Save
            </button>
            <button onClick={() => (setForm(null), setErr(''))}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="bot-rt-starters">
          <button disabled={tools.length >= BOT_TOOLS} onClick={() => setForm({ name: '', line: '', token: '', pass: '' })}>
            <Icon name="plus" size={12} /> Add a tool
          </button>
          {links.length > 0 && (
            <button disabled={tools.length >= BOT_TOOLS} data-tip="An MCP server one of its projects has already: it follows that project's settings" onClick={e => openMenu(e, links.map(({ p, s }) => ({ label: s.name, hint: p.name, icon: 'link', run: () => setForm({ from: { project: p.id, server: s.name }, name: s.name.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 32), line: s.name, token: (b.vault ?? []).find(v => s.env && Object.hasOwn(s.env, v.name))?.name ?? '', pass: '' }) })))}>
              <Icon name="link" size={12} /> Link from project…
            </button>
          )}
        </div>
      )}
      {menu}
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

// its sandboxed claude's sign-in (claudeSignIn.ts, the view's claudeToken): at Ask me and Full on a Mac, claude can't
// reach your Keychain, where it keeps its sign-in, so it signs in with a token of its own: claude setup-token's, pasted
// here (kept as Laki AI's key is, for its profile's account; never shown again). Set: a line with Remove. compact: the
// chat's, over its box
export function BotSignIn({ b, compact }: { b: BotView; compact?: boolean }) {
  const [token, setToken] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  if (!b.claudeToken || (!bridge && b.claudeToken === 'set')) return null
  const save = (t: string) => (setBusy(true), setErr(''), api.call('botToken', { id: b.id, token: t }).then(() => setToken(''), fail(setErr)).finally(() => setBusy(false)))
  if (b.claudeToken === 'set')
    return compact ? null : (
      <p className="muted small">
        Its claude signs in with a token of its own, kept as Laki AI's key is.{' '}
        <button type="button" className="link" disabled={busy} onClick={() => void save('')}>
          Remove it
        </button>
      </p>
    )
  if (!bridge) return <p className="muted small">{b.name}'s claude can't sign in yet: give it a token in Laki on your Mac.</p>
  const copy = () => void navigator.clipboard.writeText('claude setup-token').then(() => (setCopied(true), setTimeout(() => setCopied(false), 1500)), fail(setErr))
  return (
    <div className="bot-signin" role="note">
      <b>
        <Icon name="alertCircle" size={13} /> {b.name}'s claude can't sign in yet
      </b>
      <span className="small">At Ask me and Full it runs in macOS's sandbox, which hides your Keychain, where claude keeps its sign-in. Give it a token of its own (a year, on your plan):</span>
      <ol className="small">
        <li>
          In a terminal, run <code>claude setup-token</code>: it opens your browser, then prints a token.{' '}
          <button type="button" className="link" onClick={copy}>
            {copied ? 'Copied' : 'Copy the command'}
          </button>
        </li>
        <li>
          <span className="bot-runs">
            <input type="password" value={token} placeholder="Paste it here: sk-ant-oat01-…" aria-label="claude's token" autoComplete="off" spellCheck={false} onChange={e => setToken(e.target.value)} onKeyDown={e => e.key === 'Enter' && token.trim() && void save(token)} />
            <button type="button" className="primary" disabled={!token.trim() || busy} onClick={() => void save(token)}>
              Save
            </button>
          </span>
        </li>
      </ol>
      {!compact && <span className="muted small">Or set its Permissions to Laki only: no sandbox, and claude signs in as it does in your terminal.</span>}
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
// what an Always entry covers (permCard.ts' keys), beside it
const ruleWords = (x: string) => (m => (m ? `${m[1].slice(m[1].indexOf('__') + 2)} · ${m[2]} ${m[3]}` : (x.startsWith('BashBackground(') ? 'in the background, ' : '') + (!/^Bash\w*\(/.test(x) ? 'any use' : x.endsWith(':*)') ? 'any arguments' : 'this exact command')))(/^([\w.-]+__[\w.-]+)\((\w+):(.+)\)$/.exec(x)) // A54: an MCP tool's, its argument's pattern (permCard.ts toolKeyLabel)
export function BotPermissions({ b, permMax }: { b: BotView; permMax?: string }) {
  const sandbox = /Mac|Linux/.test(navigator.platform) ? undefined : "Ask me and Full run in Laki's sandbox (macOS, or Linux with bubblewrap): Laki only here." // the daemon says so too (bots.ts BOX_MISSING)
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
      {level === 'ask' && (
        <label className="row small" data-tip={'ls, cat, grep, wc, du, df, ps, lsof…: the whole command is checked, its paths inside the bot\'s folders and projects, never a secret\'s file. Anything else (;, &&, >, $(…), a program Laki doesn\'t list) still asks. Each one is in its Activity'}>
          <input type="checkbox" checked={!!b.readOnly} disabled={!bridge} onChange={e => void set(b, { readOnly: e.target.checked }, setErr)} />
          <span className="grow">Read-only commands without asking</span>
        </label>
      )}
      <h4 className="muted small">On its own work</h4>{/* A189 */}
      {BOT_ACTS.map(k => (
        <Fragment key={k}>
          <label className="row small">
            <span className="grow">{{ merge: 'Merge', ship: 'Ship', archive: 'Archive' }[k]}</span>
            <select value={b.acts?.[k] ?? ''} disabled={!bridge} aria-label={`${k} by itself`} onChange={e => void set(b, { acts: { ...b.acts, [k]: e.target.value || undefined } }, setErr)}>
              <option value="">{k === 'merge' ? 'By itself, asks when there are no checks' : 'By itself'}</option>
              {k === 'merge' && <option value="self">By itself, checks or not</option>}
              <option value="ask">Asks me</option>
              <option value="never">Never</option>
            </select>
          </label>
          {HANDED.filter(h => h === k && (b.acts?.[h] ?? 'self') === 'self').map(h => (
            <label key={h} className="row small" data-tip={`Only a workspace this bot started${h === 'merge' ? ', never a PR with failing or running checks' : ', never one that would lose files'}. Off: another bot's ask is a card for you`}>
              <input type="checkbox" checked={!!b.acts?.handed?.[h]} disabled={!bridge} onChange={e => void set(b, { acts: { ...b.acts, handed: { ...b.acts?.handed, [h]: e.target.checked || undefined } } }, setErr)} />
              <span className="grow">Also when another bot asks</span>
            </label>
          ))}
        </Fragment>
      ))}
      <p className="muted small">Your own words in its chat always go.</p>
      <h4 className="muted small">Agents it starts</h4>{/* A85: their mode, under your ceiling (the window's alone) */}
      <PermPick value={b.perm} max={permMax} onChange={perm => void set(b, { perm: perm ?? null }, setErr)} />
      <BotSignIn b={b} />
      <h4 className="muted small">Sites it reaches</h4>
      <input defaultValue={(b.net ?? []).join(', ')} placeholder="All: or list them (api.github.com, registry.npmjs.org)" aria-label="Sites" onBlur={e => void set(b, { net: e.target.value.split(/[\s,]+/).filter(Boolean) }, setErr)} />
      <h4 className="muted small">Always for this bot</h4>
      {!b.allowTools?.length ? (
        <p className="muted small">None: what you pick “Always” for on its cards lands here.</p>
      ) : (
        <ul className="bot-tasks">
          {b.allowTools.map(x => (
            <li key={x} className="bot-task">
              <code className="grow">{x}</code>
              <span className="muted small">{ruleWords(x)}</span>
              <IconButton icon="x" title="Remove" onClick={() => void set(b, { allowTools: b.allowTools!.filter(y => y !== x) }, setErr)} />
            </li>
          ))}
        </ul>
      )}
      {err && <div className="ai-err">{err}</div>}
    </div>
  )
}

// R11: Fresh chat (Bot.rotate: one of daily at a time, after turns, at a % of its context; Keep a summary) and the chats it
// ended, read here (Previous chats: botChats, its turns) or deleted
type Fresh = '' | 'at' | 'turns' | 'context'
const FRESH: Record<Exclude<Fresh, ''>, [string, string | number]> = { at: ['Daily at', '04:00'], turns: ['After a number of turns', 40], context: ['At a share of its context', 70] }
export function BotFresh({ b, name }: { b: BotView; name: string }) {
  const [err, setErr] = useState('')
  const r = b.rotate
  const mode: Fresh = r?.at ? 'at' : r?.turns ? 'turns' : r?.context ? 'context' : ''
  const put = (m: Fresh, v?: string | number, sum = !!r?.summarize) => set(b, { rotate: m ? { ...(m === mode && r), [m]: v ?? FRESH[m][1], summarize: sum } : null }, setErr) // its value or summary: the CLI's other conditions kept
  const now = mode && (r?.[mode] ?? FRESH[mode][1])
  return (
    <BotField name={name} says="Only while it's idle and asks you nothing. Its tasks, check-ins and routines stay; the old chat is under Previous chats.">
      <div className="bot-projects">
        <div className="bot-runs">
          <select aria-label={name} value={mode} onChange={e => void put(e.target.value as Fresh)}>
            <option value="">Never: one long chat</option>
            {(Object.keys(FRESH) as Exclude<Fresh, ''>[]).map(k => (
              <option key={k} value={k}>
                {FRESH[k][0]}
              </option>
            ))}
          </select>
          {mode === 'at' && <input type="time" key={String(now)} defaultValue={String(now)} aria-label="At" onBlur={e => e.currentTarget.value && e.currentTarget.value !== now && void put('at', e.currentTarget.value)} />}
          {(mode === 'turns' || mode === 'context') && <input type="number" key={String(now)} min={mode === 'turns' ? 1 : 10} max={mode === 'turns' ? 1000 : 95} defaultValue={String(now)} aria-label={mode === 'turns' ? 'Turns' : 'Percent'} onBlur={e => Number(e.currentTarget.value) !== now && void put(mode, Number(e.currentTarget.value))} />}
          {mode === 'context' && <span className="muted small">%</span>}
        </div>
        {mode && (
          <label className="bot-check">
            <input type="checkbox" checked={!!r?.summarize} onChange={e => void put(mode, now, e.target.checked)} /> Keep a summary of the old chat in its memory
          </label>
        )}
        {err && <span className="err small">{err}</span>}
        <BotPrevious b={b} />
      </div>
    </BotField>
  )
}
function BotPrevious({ b }: { b: BotView }) {
  const [list, setList] = useState<{ name: string; at: number; turns: number; title?: string }[]>([])
  const [open, setOpen] = useState<{ name: string; chat: AiMsg[] }>()
  const [err, setErr] = useState('')
  const load = () => api.call<{ chats: { name: string; at: number; turns: number; title?: string }[] }>('botChats', { id: b.id }).then(r => setList(r.chats), fail(setErr))
  useEffect(() => void load(), [b.id, b.rotatedAt])
  if (!list.length) return err ? <span className="err small">{err}</span> : null
  return (
    <div className="bot-prev">
      <b className="small">Previous chats</b>
      {list.map(c => (
        <div key={c.name}>
          <div className="bot-runs">
            <button type="button" className="bot-work-open" aria-expanded={open?.name === c.name} onClick={() => (open?.name === c.name ? setOpen(undefined) : void api.call<{ chat: AiMsg[] }>('botChats', { id: b.id, name: c.name }).then(r => setOpen({ name: c.name, chat: r.chat }), fail(setErr)))}>
              <Icon name="clock" size={12} />
              <b>{c.title ?? dayClock(c.at)}</b>
              <span className="muted small">
                {c.title && `${dayClock(c.at)} · `}
                {c.turns} turn{c.turns === 1 ? '' : 's'}
              </span>
            </button>
            <IconButton icon="trash" title="Delete this chat" onClick={() => void ask(`Delete ${b.name}'s chat of ${dayClock(c.at)}?`, { ok: 'Delete', danger: true }).then(ok => void (ok && api.call('botChatRm', { id: b.id, name: c.name }).then(() => (setOpen(undefined), load()), fail(setErr))))} />
          </div>
          {open?.name === c.name && (
            <div className="bot-prev-chat">
              {open.chat
                .filter(m => m.role === 'user' || m.role === 'ai')
                .map((m, i) => (
                  <p key={i}>
                    <b>{m.role === 'ai' ? b.name : m.laki ? 'Laki' : m.from ? m.from.name : 'You'}:</b> {m.text}
                  </p>
                ))}
            </div>
          )}
        </div>
      ))}
      {err && <span className="err small">{err}</span>}
    </div>
  )
}

// A76: a batch's steps, each how it stands and why, its workspace, its result (read as it's opened) and, a failed one's in a
// held batch, Retry of it alone
type BatchStep = NonNullable<BotBatchView['steps']>[number]
const STEP_SAID: Record<string, string> = { waiting: 'Waiting', running: 'Running', done: 'Done', failed: 'Failed', skipped: 'Left out', stopped: 'Stopped' }
function BatchSteps({ bot, x, onRetry }: { bot: string; x: BotBatchView; onRetry?: (step: string) => void }) {
  const [open, setOpen] = useState<{ id: string; text?: string; err?: string }>()
  const read = (st: BatchStep) => {
    if (open?.id === st.id) return setOpen(undefined)
    setOpen({ id: st.id })
    const put = (o: object) => setOpen(was => (was?.id === st.id ? { id: st.id, ...o } : was))
    void api.call<{ text: string; cut?: true }>('botBatchRead', { id: bot, batch: x.id, step: st.id }).then(r => put({ text: r.cut ? `${r.text}\n\n[cut: the file has more]` : r.text }), (e: Error) => put({ err: e.message }))
  }
  return (
    <ul className="bot-batch-steps">
      {x.steps!.map(st => (
        <li key={st.id} data-status={st.status}>
          <span className="bot-plan-step">
            <span className="bot-batch-pills" aria-hidden="true"><i className={st.status === 'done' ? 'done' : st.status === 'running' ? 'run' : st.status === 'failed' ? 'fail' : ''} /></span>
            <span className="bot-plan-title">{st.phase === 'reduce' ? 'Reduce: ' : ''}{st.title}</span>
            <span className="muted small">{st.checking ? 'Its Done check runs' : (STEP_SAID[st.status ?? ''] ?? st.status)}{st.tab === 'waiting' ? ' · its agent asks you' : st.tab === 'running' && st.status !== 'running' ? ' · its agent works' : st.tab === 'exited' ? ' · its agent ended' : ''}</span>
            {st.workspaceId && <button type="button" className="link small" onClick={() => openExternal(wsLink(st.workspaceId!))}>Workspace</button>}
            {st.lastTry && st.lastTry !== st.workspaceId && <button type="button" className="link small" data-tip="The try before this one, which failed" onClick={() => openExternal(wsLink(st.lastTry!))}>Last try</button>}
            {st.result && <button type="button" className="link small" aria-expanded={open?.id === st.id} onClick={() => read(st)}>Result</button>}
            {st.status === 'failed' && onRetry && <button type="button" className="btn" onClick={() => onRetry(st.id)}>Retry</button>}
          </span>
          {(st.why || st.late) && <span className={`small ${st.status === 'failed' ? 'error' : 'muted'}`}>{st.why || `Went on after: ${st.late}`}</span>}
          {open?.id === st.id && (open.text === undefined ? <p className="muted small">{open.err ?? 'Reading…'}</p> : <div className="bot-batch-result"><Markdown src={open.text} /></div>)}
        </li>
      ))}
    </ul>
  )
}

// W8: its Map-Reduce batches (botBatch.ts) over its chat: each one's map steps done of all (a pill each), the write
// scopes it keeps to one at a time (a lock each), its reduce; a held one's Retry failed, Reduce with the rest, Cancel
export function BotBatches({ b, presets = [] }: { b: BotView; presets?: Preset[] }) {
  const [err, setErr] = useState('')
  const [open, setOpen] = useState<string>() // the batch whose steps show
  const live = (b.batches ?? []).filter(x => x.status !== 'proposed')
  const [result, setResult] = useState<Opened>() // M34: a phone's, read here: no file opens there
  const full = !api.answerOnly // M34: over remote access: Answer only sees it and cancels it
  const planned = full ? (b.batches ?? []).filter(x => x.status === 'proposed' && x.steps?.length) : [] // the card in the chat has them too
  if (!live.length && !planned.length) return null
  const readResult = (x: BotBatchView) => void api.call<{ text: string; cut?: true }>('botBatchRead', { id: b.id, batch: x.id, step: x.steps?.find(st => st.phase === 'reduce')?.id }).then(r => (setErr(''), setResult({ path: x.result!, text: r.cut ? `${r.text}\n\n[cut: the file has more]` : r.text })), (e: Error) => setErr(e.message))
  // A19: a proposed batch's steps: Laki's pick of profile, model and effort (its reason under), each yours to change
  // before Run plan (botBatchStep)
  const step = (batch: string, id: string, o: object) => (setErr(''), api.call('botBatchStep', { id: b.id, batch, step: id, ...o }).catch((e: Error) => setErr(e.message)))
  const agentOf = (name?: string) => presets.find(p => p.name === (name ?? 'claude'))?.agent as Agent | undefined
  const act = (method: 'botBatchRetry' | 'botBatchCancel', batch: string, o: object = {}) => (setErr(''), api.call(method, { id: b.id, batch, ...o }).catch((e: Error) => setErr(e.message)))
  const said: Record<string, string> = { running: 'Map running', held: 'A step failed', reducing: 'Reducing', done: 'Done', failed: 'Its reduce failed', cancelled: 'Cancelled' }
  return (
    <div className="bot-batches" aria-label="Batches">
      {planned.map(x => (
        <div key={x.id} className="bot-batch bot-plan" data-status="proposed" aria-label={`${x.title}: its steps`}>
          <b>{x.title}</b>
          <span className="muted small">Proposed: change a step or leave it out, then run it on its card.</span>
          {x.steps!.map(st => (
            <div key={st.id} className="bot-plan-step" data-out={st.out ? '' : undefined}>
              <span className="bot-plan-title">{st.phase === 'reduce' ? 'Reduce: ' : ''}{st.title}</span>
              <select aria-label={`${st.title}: profile`} value={st.preset ?? 'claude'} onChange={e => step(x.id, st.id, { preset: e.target.value })}>
                {presets.map(p => <option key={p.name} value={p.name}>{p.name}</option>)}
              </select>
              <input key={`${st.preset}:${st.model}`} aria-label={`${st.title}: model`} className="bot-plan-model" defaultValue={st.model ?? ''} placeholder="default" onBlur={e => e.target.value.trim() !== (st.model ?? '') && step(x.id, st.id, { model: e.target.value.trim() })} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} />
              {(EFFORTS[agentOf(st.preset)!] ?? []).length > 0 && (
                <select aria-label={`${st.title}: effort`} value={st.effort ?? ''} onChange={e => step(x.id, st.id, { effort: e.target.value })}>
                  <option value="">default</option>
                  {EFFORTS[agentOf(st.preset)!]!.map(e => <option key={e} value={e}>{e}</option>)}
                </select>
              )}
              {st.rec && <span className="muted small bot-plan-why">{st.rec}</span>}
              {st.prompt !== undefined && ( // W73: an older daemon's plan has none
                <>
                  {st.phase === 'map' && (st.out || x.map.n > 1) && <button type="button" className="link small" onClick={() => step(x.id, st.id, { out: !st.out })}>{st.out ? 'Put back' : 'Leave out'}</button>}
                  {!st.out && !!st.lacks?.length && (
                    <label className="small bot-plan-why">
                      <input type="checkbox" checked={!!st.alone} onChange={e => step(x.id, st.id, { alone: e.target.checked })} /> Run without {st.lacks.join(', ')} (it goes on from {st.lacks.length > 1 ? 'them' : 'it'})
                    </label>
                  )}
                  {!st.out && (
                    <details className="small bot-plan-why">
                      <summary>{st.edited ? 'What it is told: your words' : 'What it is told'}</summary>
                      <textarea key={st.prompt} aria-label={`${st.title}: what it is told`} rows={5} maxLength={4000} defaultValue={st.prompt} onBlur={e => e.target.value.trim() !== st.prompt && step(x.id, st.id, { prompt: e.target.value })} />
                    </details>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      ))}
      {live.map(x => (
        <div key={x.id} className="bot-batch" data-status={x.status}>
          {x.steps ? (
            <button type="button" className="bot-batch-head" aria-expanded={open === x.id} data-tip="Its steps" onClick={() => setOpen(open === x.id ? undefined : x.id)}>
              <span className={`fold-chev${open === x.id ? '' : ' shut'}`}><Icon name="chevron" size={12} /></span>
              <b>{x.title}</b>
            </button>
          ) : (
            <b>{x.title}</b>
          )}
          <span className="bot-batch-pills" aria-label={`Map ${x.map.done} of ${x.map.n} done`}>
            {Array.from({ length: x.map.n }, (_, i) => <i key={i} className={i < x.map.done ? 'done' : i < x.map.done + x.map.running ? 'run' : i < x.map.done + x.map.running + x.map.failed ? 'fail' : ''} />)}
          </span>
          <span className="muted small">{x.waits ? `Waits: ${x.waits}` : (said[x.status] ?? x.status)} · map {x.map.done}/{x.map.n}{x.map.paused ? ` · ${x.map.paused} paused (limit)` : ''}{x.map.goesOn ? ` · ${x.map.goesOn} continue${x.map.goesOn === 1 ? 's' : ''} after an API error` : ''} · reduce {x.reduce}</span>
          {x.scopes.map(s => <span key={s} className="bot-batch-lock small" data-tip="Steps that write here go one at a time"><Icon name="lock" size={10} /> {s}</span>)}
          {full && x.status === 'held' && (
            <>
              <button className="btn" onClick={() => act('botBatchRetry', x.id)}>Retry failed</button>
              {x.map.done > 0 && x.reduce !== 'failed' && <button className="btn" onClick={() => act('botBatchRetry', x.id, { reduce: true })}>Reduce with {x.map.done}</button>}
              {bridge && !!x.outside && <button className="btn" data-tip="Files changed that its plan doesn't allow (the card in the chat names them): take them, and its result" onClick={() => act('botBatchRetry', x.id, { allow: true })}>Allow {x.outside} change{x.outside === 1 ? '' : 's'}</button>}
            </>
          )}
          {full && x.status === 'failed' && x.reduce === 'failed' && <button className="btn" data-tip="Its reduce alone, on the results it has. Its last attempt may have left changes in its workspace" onClick={() => act('botBatchRetry', x.id)}>Retry reduce</button>}
          {(x.status === 'running' || x.status === 'held' || x.status === 'reducing') && <button className="btn ghost" onClick={() => act('botBatchCancel', x.id)}>Cancel</button>}
          {x.result && <button className="btn ghost" onClick={() => (bridge ? void bridge.openFile?.(x.result!, x.result!.replace(/\/[^/]*$/, '')) : readResult(x))}>Open its result</button>}
          {open === x.id && x.steps && <BatchSteps bot={b.id} x={x} onRetry={full && (x.status === 'held' || x.status === 'failed') ? step => act('botBatchRetry', x.id, { step }) : undefined} />}
        </div>
      ))}
      {err && <p className="error small">{err}</p>}
      {result && (
        <Modal title={result.path.split('/').pop()!} wide onClose={() => setResult(undefined)}>
          <div className="bot-art-view wide"><ArtBody o={result} raw={false} /></div>
        </Modal>
      )}
    </div>
  )
}

// A26: where Dispatch sent the user's message (its route): a chip under it (a click opens its thread; its tip the why),
// its ⋯ Send elsewhere (the open threads, New task, Answer here); a better bot's offer: Send to <bot>, a click
// R43: a message asked here and refused (the bot paused, its cap): why, its words as they were, Retry
export function Unsent({ b, m }: { b: BotView; m: AiMsg }) {
  const [err, setErr] = useState('')
  return (
    <span className="bot-route small">
      <span className="error">Not sent: {err || m.unsent}</span>
      <button type="button" className="link" onClick={() => void api.call('botRouteMove', { id: b.id, at: m.at, to: 'here' }).catch(fail(setErr))}>
        Retry
      </button>
    </span>
  )
}
export function RouteChip({ b, m, view, onThread }: { b: BotView; m: AiMsg; view: View; onThread?: (id: string) => void }) {
  const [menu, openMenu] = useMenu()
  const [err, setErr] = useState('')
  const r = m.route
  if (!r || r.to === 'here') return null
  const pname = (id: string) => view.projects.find(p => p.id === id)?.name ?? id
  const title = b.threads?.find(t => t.id === r.thread)?.title ?? r.thread ?? ''
  const other = r.to === 'bot' ? view.bots?.find(x => x.id === r.bot) : undefined
  const words = r.to === 'bot' ? `Better for ${other?.name ?? r.bot}` : r.to === 'new' ? `New task · ${r.projects?.length ? r.projects.map(pname).join(' + ') : title}` : `Sent to ${title}`
  const move = (o: object) => void (setErr(''), api.call<{ said: string; stopped?: unknown[] }>('botRouteMove', { id: b.id, at: m.at, ...o }).then(r => r.stopped?.length && setErr(r.said), (e: Error) => setErr(e.message)))
  const items = [
    { head: 'Send elsewhere' },
    ...(b.threads ?? []).filter(t => !t.archived && t.id !== r.thread).map(t => ({ label: t.title, icon: 'messages' as const, run: () => move({ to: 'thread', thread: t.id }) })),
    { label: 'New task', icon: 'plus' as const, run: () => move({ to: 'new' }) },
    { label: 'Answer here', icon: 'reply' as const, run: () => move({ to: 'here' }) },
  ]
  return (
    <span className="bot-route">
      {menu}
      <button type="button" className="bot-thread-chip bot-route-chip" data-tip={r.why ?? (r.by === 'you' ? 'You sent it there' : 'By a rule')} onClick={() => r.thread && onThread?.(r.thread)}>
        <Icon name={r.to === 'bot' ? 'agent' : 'messages'} size={11} />
        {words}
      </button>
      {other && (
        <button type="button" className="link" onClick={() => void api.call('botAsk', { id: other.id, text: m.text, queue: true }).then(() => setErr(`Sent to ${other.name}`), (e: Error) => setErr(e.message))}>
          Send to {other.name}
        </button>
      )}
      <IconButton icon="more" title="Send elsewhere" onClick={e => openMenu(e, items)} />
      {err && <span className="muted small">{err}</span>}
    </span>
  )
}

// Terminal: its own, one a bot: a shell in its folder (quickNew with project bot:<id>; a workspace of Terminals that
// no list shows: U311, View.botTerms), started as you open this tab and kept till you end it (exit, or End terminal)
export function BotTerm({ b, view }: { b: BotView; view: View }) {
  const [err, setErr] = useState('')
  const w = view.botTerms?.find(x => x.bot === b.id)
  const t = w?.tab
  const [ended, setEnded] = useState(false) // End terminal: no new one till you open it
  const end = async () => (view.settings.closeNoAsk || (await ask(`End ${b.name}'s terminal?`, { text: 'Its process will be stopped. Its folder stays.', ok: 'End terminal', danger: true }))) && (setEnded(true), void api.call('wsRm', { id: w!.ws }).catch(fail(setErr)))
  const s = view.settings as AppSettings
  const open = () => (setErr(''), void api.call('quickNew', { kind: 'shells', project: `bot:${b.id}` }).catch(fail(setErr)))
  useEffect(() => void (t || ended || open()), [b.id])
  if (!t)
    return (
      <div className="bot-tab">
        <p className="muted">A terminal in {b.name}'s own folder: its work and its artifacts.</p>
        <button type="button" onClick={open}>
          <Icon name="terminal" size={12} /> Open terminal
        </button>
        {err && <div className="ai-err">{err}</div>}
      </div>
    )
  return (
    <div className="bot-term">
      <div className="bot-term-head small">
        <span className="muted grow mono">{w.path}</span>
        {err && <span className="err">{err}</span>}
        <button type="button" className="link" onClick={() => void end()}>End terminal</button>
      </div>
      <div className="bot-term-body">
        <Term key={`${t.id}${transparent() ? ':clear' : ''}`} tab={t.id} cwd={w.path} fontSize={s.fontSize ?? FONT_SIZE} fontFamily={s.fontFamily} copyOnSelect={s.copyOnSelect !== false} editKeys={s.editKeys !== false} theme={paintKey(paintOf(s))} look={termLook(s)} reader={s.screenReader} glide={s.termCursorGlide === true} onFile={p => void bridge?.openPath?.(p)} />
      </div>
    </div>
  )
}

// A22: Pages: its specs and brainstorms (laki_plan_* of its own, project bot:<id>), opened in the Specs editor (lazy:
// that chunk loads as one opens); no Start or chat of its own; Move to project… copies one into a project's specs
const BotPlanView = lazy(() => import('./Specs').then(m => ({ default: m.BotPlanView })))
export const PAGE_TOOLS = /^(laki_plan_new|laki_plan_write|laki_plan_edit) (\{.*\})$/s
export function BotPages({ b, view, at, setAt, onSpec, children }: { children?: ReactNode /* its files, under the list */; b: BotView; view: View; at?: string; setAt: (slug?: string) => void; onSpec?: (project: string, slug: string) => void }) {
  const [list, setList] = useState<Plan[]>()
  const [err, setErr] = useState('')
  const [menu, openMenu] = useMenu()
  const ref = `bot:${b.id}`
  const load = () => void api.call<Plan[]>('planList', { project: ref }).then(setList, fail(setErr))
  useEffect(load, [b.id, at])
  const open = list?.find(p => p.slug === at || p.title === at)
  if (open)
    return (
      <div className="bot-tab bot-pages-open">
        {menu}
        <button type="button" className="link small" onClick={() => setAt(undefined)}>
          ← Artifacts
        </button>
        <Suspense fallback={<p className="muted">Opening…</p>}>
          <BotPlanView
            key={open.slug}
            at={{ project: ref, kind: open.kind, slug: open.slug }}
            botName={b.name}
            onGone={() => setAt(undefined)}
            api={{
              call: api.call.bind(api) as Call,
              aiOn: false,
              start: () => {},
              aiSettings: () => {},
              templates: [],
              saveTemplates: () => {},
              copy: t => void navigator.clipboard.writeText(t).catch(fail(setErr)),
              reveal: path => void bridge?.openPath?.(path),
              full: false,
              toggleFull: () => {},
              links: steps => ({ stateOf: ref => nodeState(ref, view, steps), open: openExternal, options: linkOptions(view, steps) }),
              toProject: bridge && ((p, e) =>
                openMenu(e, [
                  { head: 'Move to project…' },
                  ...view.projects.filter(x => !x.kind && (!b.projects?.length || b.projects.includes(x.id))).map(x => ({ label: x.name, run: () => void api.call<Plan>('planCopy', { page: { project: ref, kind: p.kind, slug: p.slug }, to: x.id }).then(n => onSpec?.(n.project, n.slug), fail(setErr)) })),
                ])),
            }}
          />
        </Suspense>
        {err && <div className="ai-err">{err}</div>}
      </div>
    )
  return (
    <div className="bot-tab">
      <ScrollEdge glass />
      <h4 className="muted small">Pages</h4>
      {!list ? <p className="muted">{err || 'Looking…'}</p> : !list.length && <p className="muted small">A page is a spec or a brainstorm {b.name} writes for you: text, checklists, diagrams, prototypes. Ask it in its chat: "write a page about…". None yet.</p>}
      {list?.map(p => (
        <div key={p.slug} className="bot-art">
          <button type="button" className="bot-art-open" onClick={() => setAt(p.slug)}>
            <Icon name="file" size={13} />
            <b>{p.title}</b>
            <span className="muted small">
              {p.kind}
              {p.steps && ` · ${p.steps[0]}/${p.steps[1]}`}
            </span>
          </button>
        </div>
      ))}
      {list && err && <div className="ai-err">{err}</div>}
      {children}
    </div>
  )
}
// its chat's laki_plan_new / write / edit of its own page: a chip that opens it in Pages
export function PageChips({ list, onPage }: { list: AiMsg[]; onPage: (slugOrTitle: string) => void }) {
  const pages = list.flatMap(m => {
    const x = m.role === 'tool' ? PAGE_TOOLS.exec(m.text) : null
    if (!x) return []
    try {
      const a = JSON.parse(x[2]) as { project?: string; slug?: string; title?: string }
      return a.project && !a.project.startsWith('bot:') ? [] : [a.slug ?? a.title ?? ''].filter(Boolean)
    } catch {
      return []
    }
  })
  if (!pages.length) return null
  return (
    <span className="bot-thread-chips">
      {[...new Set(pages)].map(p => (
        <button key={p} type="button" className="bot-thread-chip" onClick={() => onPage(p)}>
          <Icon name="file" size={11} /> Page: {p}
        </button>
      ))}
    </span>
  )
}

// K8: Search its chats (botSearch): its main chat, threads and previous chats, the newest first. A thread's hit opens it;
// the main chat's scrolls to the message, marked a moment; a previous chat's is shown here (Settings › General › Previous chats)
type BotHit = { where: 'chat' | 'thread' | 'previous'; thread?: string; title?: string; name?: string; at: number; role: string; text: string }
export function BotFind({ b, onThread, onClose }: { b: BotView; onThread: (id?: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<BotHit[]>()
  const [err, setErr] = useState('')
  const [prev, setPrev] = useState<{ at: number; chat: AiMsg[]; k: number }>() // U80: a previous chat's hit: that chat, read only
  useEffect(() => {
    if (q.trim().length < 2) return void setHits(undefined)
    let live = true // an older query's answer, late: dropped
    const t = setTimeout(() => void api.call<BotHit[]>('botSearch', { id: b.id, q }).then(h => live && (setErr(''), setHits(h)), e => live && setErr(e.message)), 250)
    return () => ((live = false), clearTimeout(t))
  }, [q, b.id])
  const go = (h: BotHit) => {
    // the k-th of its chat's hits (newest first) is the k-th of its messages with the words, from the end
    const k = (hits ?? []).filter(x => x.where === h.where && x.thread === h.thread && x.name === h.name).indexOf(h)
    if (h.where === 'previous') return void api.call<{ chat: AiMsg[] }>('botChats', { id: b.id, name: h.name }).then(r => setPrev({ at: h.at, chat: r.chat, k }), (e: Error) => setErr(e.message))
    onThread(h.where === 'thread' ? h.thread : undefined)
    // in its own pane (a thread's beside the chat), tried a few times while it loads
    const find = (n: number) => {
      const els = [...document.querySelectorAll<HTMLElement>('.ai-thread .ai-msg')].filter(e => !!e.closest('.bot-side') === (h.where === 'thread') && !!e.textContent?.toLowerCase().includes(q.trim().toLowerCase()))
      if (els.length <= k && n) return void setTimeout(() => find(n - 1), 300)
      const el = els[els.length - 1 - k] ?? els.at(-1)
      el?.scrollIntoView({ block: 'center', behavior: still() ? 'auto' : 'smooth' })
      el?.classList.add('bot-hit')
      setTimeout(() => el?.classList.remove('bot-hit'), 2000)
    }
    setTimeout(() => find(6), 300)
  }
  return (
    <div className="bot-find" role="search">
      <div className="bot-runs">
        <Icon name="search" size={12} />
        <input autoFocus value={q} placeholder={`Search ${b.name}'s chats`} aria-label="Search its chats" onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Escape' && onClose()} />
        <IconButton icon="x" title="Close the search" onClick={onClose} />
      </div>
      {hits && (
        <div className="bot-find-hits">
          {!hits.length && <span className="muted small">Nothing with “{q.trim()}”.</span>}
          {hits.map((h, i) => (
            <button key={i} type="button" className="bot-work-open" onClick={() => go(h)}>
              <span className="muted small bot-find-where">{h.where === 'thread' ? h.title : h.where === 'previous' ? (h.title ?? 'Previous chat') : 'Chat'} · {h.at ? dayClock(h.at) : ''}</span>
              <span className="small">
                <b>{h.role === 'ai' ? b.name : 'You'}:</b> {h.text}
              </span>
            </button>
          ))}
        </div>
      )}
      {err && <span className="err small">{err}</span>}
      {prev && <PrevChat b={b} {...prev} q={q.trim()} onClose={() => setPrev(undefined)} />}
    </div>
  )
}
// U80: a previous chat (Settings › General › Previous chats) read only, its k-th message with the words (from the end)
// scrolled to and marked
function PrevChat({ b, chat, k, q, at, onClose }: { b: BotView; chat: AiMsg[]; k: number; q: string; at: number; onClose: () => void }) {
  const has = chat.filter(m => m.role === 'user' || m.role === 'ai').flatMap((m, i) => (m.text?.toLowerCase().includes(q.toLowerCase()) ? [i] : []))
  return <ReadChat title={`${b.name}'s chat of ${dayClock(at)}`} chat={chat} who={b.name} hit={has[has.length - 1 - k] ?? has.at(-1)} onClose={onClose} />
}

// K4: Quick prompts (its Settings › General): a label and what it sends; chips over its box
export function BotPromptsEdit({ b, name }: { b: BotView; name: string }) {
  const [err, setErr] = useState('')
  // the list as you left it, at once (two quick removes never bring one back); the view's again as it comes
  const [list, setList] = useState(b.prompts ?? [])
  useEffect(() => setList(b.prompts ?? []), [b.prompts])
  const save = (ps: { label: string; text: string }[]) => (setList(ps), set(b, { prompts: ps.length ? ps : null }, setErr))
  const add = () => void askText('New quick prompt', { text: 'What it sends when you click its chip. The chip shows its first words unless you start it with a label and a colon (Status: Where does each task stand?).', multi: true, ok: 'Add' }).then(t => {
    if (t?.trim()) void save([...list, promptOf(t)])
  })
  return (
    <BotField name={name} says="Chips over its box: a click sends it, ⌥-click puts it in the box first.">
      <div className="bot-projects">
        {list.map((p, i) => (
          <div key={i} className="bot-runs">
            <span className="bot-mention">{p.label}</span>
            <span className="muted small grow bot-prompt-text">{p.text}</span>
            <IconButton icon="trash" title="Remove it" onClick={() => void save(list.filter((_, j) => j !== i))} />
          </div>
        ))}
        {list.length < BOT_PROMPTS && (
          <button type="button" className="link small" onClick={add}>
            + Add a quick prompt
          </button>
        )}
        {err && <span className="err small">{err}</span>}
      </div>
    </BotField>
  )
}

// K5: Quiet hours: from and to (local), or none
export function BotQuietEdit({ b, name }: { b: BotView; name: string }) {
  const [err, setErr] = useState('')
  const q = b.quiet
  // both fields as they are now, on either's blur: a quick From then To never undoes the From
  const fromEl = useRef<HTMLInputElement>(null)
  const toEl = useRef<HTMLInputElement>(null)
  const both = () => {
    const [from, to] = [fromEl.current?.value, toEl.current?.value]
    if (from && to && (from !== q?.from || to !== q?.to)) void set(b, { quiet: { from, to } }, setErr)
  }
  return (
    <div className="bot-field">
      <Switch className="switch-row" on={!!q} onChange={on => void set(b, { quiet: on ? { from: '22:00', to: '08:00' } : null }, setErr)}>
        <Says title={name} hint={q ? `${b.quietTill ? `Quiet now, till ${b.quietTill}. ` : ''}Its workspaces' news and check-ins wait till then, its routines are skipped. You, other bots and workflows still reach it.` : "On, it doesn't wake on its own at night. Off: it works at any hour."} />
      </Switch>
      {q && (
        <div className="bot-runs">
          <input ref={fromEl} type="time" aria-label="Quiet from" defaultValue={q.from} onBlur={both} />
          <span className="muted small">to</span>
          <input ref={toEl} type="time" aria-label="Quiet to" defaultValue={q.to} onBlur={both} />
        </div>
      )}
      {err && <span className="err small">{err}</span>}
    </div>
  )
}

// K4: Label: text (a space after its colon: never a URL's or a time's), else the text alone (its chip: its first words)
export const promptOf = (t: string) => (m => (m ? { label: m[1].trim(), text: m[2].trim() } : { label: '', text: t.trim() }))(t.trim().match(/^([^:\n]{1,40}):\s+([\s\S]+)$/))
const b64 = (f: File) =>
  new Promise<string>((ok, no) => {
    const r = new FileReader()
    r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, ''))
    r.onerror = () => no(r.error ?? new Error(`couldn't read ${f.name}`))
    r.readAsDataURL(f)
  })

// L10: Storage (Settings › Limits): its folder by part, a bar of them, Delete previous chats, Show in Finder
type Disk = { chat: number; threads: number; previous: number; artifacts: number; inbox: number; work: number; other: number; total: number; path: string }
const size = (n: number) => (n < 1024 ? `${n} B` : n < 1 << 20 ? `${Math.ceil(n / 1024)} KB` : `${(n / (1 << 20)).toFixed(1)} MB`)
export function BotStorage({ b, name }: { b: BotView; name: string }) {
  const [d, setD] = useState<Disk>()
  const [err, setErr] = useState('')
  const load = () => void api.call<Disk>('botDisk', { id: b.id }).then(setD, fail(setErr))
  useEffect(load, [b.id, b.rotatedAt])
  const clear = () =>
    void ask(`Delete ${b.name}'s previous chats?`, { text: 'Its chat, threads, memory and files stay. Older tasks go to the Trash, the rest cannot be undone.', ok: 'Delete', danger: true }).then(
      ok => void (ok && api.call<{ chats: { name: string }[] }>('botChats', { id: b.id }).then(r => Promise.all(r.chats.map(c => api.call('botChatRm', { id: b.id, name: c.name })))).then(load, fail(setErr))),
    )
  if (!d) return err ? <span className="err small">{err}</span> : null
  const rows = ([['Chat', d.chat], ['Threads', d.threads], ['Previous chats', d.previous], ['Artifacts', d.artifacts], ['Inbox', d.inbox], ['Work folder', d.work], ['The rest', d.other]] as const).filter(([, n]) => n > 0)
  return (
    <BotField name={name}>
      <div className="bot-projects">
        <div className="bot-disk" role="img" aria-label={rows.map(([k, n]) => `${k} ${size(n)}`).join(', ')}>
          {rows.map(([k, n]) => (
            <i key={k} style={{ flexGrow: n }} />
          ))}
        </div>
        {rows.map(([k, n]) => (
          <div key={k} className="bot-runs small bot-disk-row">
            <span className="grow">{k}</span>
            <span className="muted">{size(n)}</span>
          </div>
        ))}
        <div className="bot-runs">
          <span className="muted small grow">{size(d.total)} in all</span>
          {d.previous > 0 && (
            <button type="button" className="link small" onClick={clear}>
              Delete previous chats
            </button>
          )}
          {bridge?.openPath && (
            <button type="button" className="link small" onClick={() => bridge!.openPath!(d.path)}>
              Show in Finder
            </button>
          )}
        </div>
        {err && <span className="err small">{err}</span>}
      </div>
    </BotField>
  )
}

// F45: a turn as the bot recorded it (daemon/botTurns.ts), read only: what started it, each tool it called with what came
// back (masked, the first 8 KB), its answer and cost; Ask about this turn sends its file's path to its chat
export function BotTurnView({ bot, at, onClose }: { bot: string; at: number; onClose: () => void }) {
  const [d, setD] = useState<{ path: string; lines: BotTurnLine[] }>()
  const [err, setErr] = useState('')
  const [asked, setAsked] = useState(false)
  useEffect(() => void api.call<{ path: string; lines: BotTurnLine[] }>('botTurn', { id: bot, at }).then(setD, e => setErr((e as Error).message)), [bot, at])
  const askAbout = () =>
    d && api.call('botAsk', { id: bot, text: `About your turn at ${dayClock(at)}: what did you see, and why did you decide as you did? Its record, one JSON line an event (read it with laki_bot_read):\n${fenced(d.path)}`, queue: true }).then(() => setAsked(true), e => setErr((e as Error).message))
  const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })
  return (
    <Modal title={`Turn at ${dayClock(at)}`} onClose={onClose} wide>
      {err && <div className="ai-err">{err}</div>}
      {!d ? !err && <p className="muted small">Reading…</p> : (
        <ol className="bot-turn">
          {d.lines.map((l, i) => (
            <li key={i} className={`bot-turn-${l.kind}`}>
              <span className="muted small">{time(l.at)}</span>
              {l.kind === 'trigger' ? (
                <div><b>{l.origin ? `From ${l.origin}` : 'Started'}</b><pre>{l.text}</pre></div>
              ) : l.kind === 'call' ? (
                <details><summary><code>{l.name}</code> <span className="muted small">{l.args.slice(0, 160)}</span></summary><pre>{l.result || '(nothing)'}</pre></details>
              ) : (
                <div>
                  <b>{l.error ? 'Failed' : 'Decided'}</b> <span className="muted small">{[l.model, l.cost !== undefined && `$${l.cost.toFixed(4)}`, `${Math.round(l.ms / 1000)} s`].filter(Boolean).join(' · ')}</span>
                  {(l.error || l.text) && <pre>{l.error || l.text}</pre>}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      <div className="row">
        <span className="grow muted small">Masked as it was written; kept 7 days.</span>
        <button type="button" disabled={!d || asked} onClick={() => void askAbout()}>{asked ? 'Asked in its chat' : 'Ask about this turn'}</button>
      </div>
    </Modal>
  )
}
