// The board (the sidebar's ▥, ⌘K, laki://board): every workspace as a card in a column by what it needs next (nextStep.ts
// boardCol, the row chip's and ⌘G's rules: Working, Answer, Review, Fix, Merge, Done), and Backlog: prompts waiting for a workspace. Start, or a drag
// onto another column, makes one with the default agent; a click on a card opens its workspace, a right click (or ⋯)
// is its menu: open, archive, delete; Done's ⋯ archives the merged ones. A to-do takes screenshots and files pasted or dropped
// in: their paths go after its text as it starts.
import { StepDots } from './StepDots'
import { quickKind } from './appCtx'
import { type DragEvent, type FormEvent, type MouseEvent, useEffect, useRef, useState } from 'react'
import { AgentMap, type MapLook } from './AgentMap'
import { hasCap } from '../../shared/caps'
import { BOARD, type BoardCol, boardCol, popupWaits } from '../../shared/nextStep'
import type { QueueStatus, Todo, View, WorkspaceView } from '../../shared/types'
import { Thumbs } from './Ai'
import { Glyph, rowGlyph } from './Glyph'
import { CiMark, prState } from './Info'
import { completeOf, FileChip, type Img, PromptInput } from './PromptInput'
import { wsShown } from './text'
import { keyTip, Icon, IconButton, Page, TimeLeft, TurnTime, act, keep, load, useLift, useRoving } from './ui'
import { boardAddProject, boardKeep, choicesOf, choiceTexts } from './boardFilter'
import { useFlipXY } from './flipXY'
import './board.css'
import './pagetitle.css'

export type BoardApi = {
  open: (ws: string, from?: HTMLElement, tab?: string) => void // from: the card clicked (it grows into the workspace: ui.tsx cardMorph); tab: that tab in front (U93's +N more)
  start: (t: Todo) => Promise<unknown>
  add: (project: string, text: string, images: string[], id?: string) => Promise<unknown> // id: Undo's, the deleted one's
  saveImage: (base64: string, ext: string) => Promise<string> // imageSave: the saved file's path
  saveFile: (base64: string, name: string) => Promise<string> // fileSave: another file's
  rm: (id: string) => Promise<unknown>
  toast: (text: string, undo?: () => void, label?: string) => void // R79: a delete's, with Undo
  menu: (e: MouseEvent, w: WorkspaceView) => void // a card's: open, archive, delete
  archiveAll: (e: MouseEvent, ws: WorkspaceView[]) => void // Done's ⋯: the merged ones
  merge: (w: WorkspaceView) => boolean // its project lets the app merge (nextStep's)
  queue: (ws: WorkspaceView[]) => void // Merge in order: a confirm that lists them, then mergeQueueStart
  queueStop: (project: string) => void
  popup: (id: string) => void // F36: a window of its agent's that waits: up now
  answer: (tab: string, n: number, label: string) => void // #7: the map's Needs you: an ask's option, right there
}

const TODO = 'text/x-laki-todo' // a dragged to-do's id
const isImage = (p: string) => /\/images\/(?:[^/]+\/)?[^/]+$/.test(p) // imageSave's (<data>/images/<ws>/…), else fileSave's (<data>/files/<ws>/<id>/<name>)

const TIPS: Record<BoardCol, string> = { waiting: 'Waiting on something (its ⋯ › Waiting on…, laki wait-on): back as its agent asks or starts again', working: 'An agent works, or its setup runs', answer: 'An agent asks you, or stopped', review: 'An agent finished: look at what it changed, then ship', fix: 'A failing check, CI, conflicts or a review asking for changes', merge: 'A PR open: its CI and reviews, then merge', done: 'Nothing left: merged, closed or untouched' }
const merged = (ws: { w: WorkspaceView }[]) => ws.map(c => c.w).filter(w => w.kind === 'worktree' && w.pr?.state === 'MERGED')
const QUEUED: Record<QueueStatus, string> = { waiting: 'waiting', updating: 'updating', checking: 'checks', queued: "in GitHub's queue", merged: 'merged', stopped: 'stopped' }

// #7: look: the columns (board), or every workspace as a picture (AgentMap: map, village), kept as last picked (⌘K Agent map picks Map)
const LOOK = 'laki.boardLook'
const FILTER = 'laki.boardProject' // U72: the project picked
const LOOKS = ['board', 'map', 'village'] as const
export function BoardPage({ view, timers, going = {}, api, onClose }: { view: View; timers?: boolean; going?: Record<string, string>; api: BoardApi; onClose: () => void }) {
  const [look, setLookNow] = useState<'board' | MapLook>(() => ((v => (v === 'map' || v === 'village' ? v : 'board'))(localStorage.getItem(LOOK))))
  const setLook = (v: 'board' | MapLook) => (setLookNow(v), localStorage.setItem(LOOK, v))
  const looks = useRoving(LOOKS.length, LOOKS.indexOf(look), i => setLook(LOOKS[i])) // U70: arrows pick, as a radiogroup's
  useEffect(() => {
    const f = (e: Event) => setLookNow((e as CustomEvent<MapLook>).detail) // ⌘K Agent map with the Board open already
    window.addEventListener('laki-board-look', f)
    return () => window.removeEventListener('laki-board-look', f)
  }, [])
  const [pick, setPick] = useState('')
  const lift = useLift() // a to-do card dragged: lifted, a gap where it was (ui.tsx)
  const projects = view.projects.filter(p => !quickKind(p.kind)) // Terminals and Browsers: no tasks
  const [text, setText] = useState('')
  const [images, setImages] = useState<Img[]>([])
  const [saving, setSaving] = useState(false) // images still on their way
  const [starting, setStarting] = useState<string[]>([]) // to-dos whose workspace is on its way
  const [over, setOver] = useState('') // the column a to-do is dragged over
  const name = (id: string) => view.projects.find(p => p.id === id)?.name ?? id
  const waits = popupWaits(view)
  // U72: a project picked (kept) and words: the columns, Backlog's to-dos, Map and Village alike
  const [fpick, setFpick] = useState(() => load<string>(FILTER, ''))
  const [q, setQ] = useState('')
  const fp = projects.some(p => p.id === fpick) ? fpick : ''
  const pickProject = (id: string) => (setFpick(id), keep(FILTER, id), setPick('')) // U78: the form follows the chip again
  const project = boardAddProject(pick, fp, projects) // its select's, else the chip's, else the first (projects come and go)
  const shownW = (w: { id: string; name?: string; project: string; branch?: string }) => boardKeep({ project: fp, q }, w, name(w.project))
  const open = view.workspaces.filter(w => !w.archived && !w.term && projects.some(p => p.id === w.project)) // a project's terminal: not a task
  const cards = open
    .filter(shownW)
    .map(w => {
      const tabs = view.tabs.filter(t => t.workspace === w.id)
      return { w, tabs, col: boardCol(w, view.tabs, { asks: waits.some(p => p.ws === w.id), merge: api.merge(w), git: view.projects.find(p => p.id === w.project)?.git !== false }) }
    })
  const board = useRef<HTMLDivElement>(null)
  useFlipXY(board, look === 'board' ? cards.map(c => `${c.col} ${c.w.id}`).join() : '') // V24: a card that goes to another column flies there
  const [gone, setGone] = useState<string[]>([]) // R79: deleted here, hidden before the view says so
  const todos = (view.todos ?? []).filter(t => !gone.includes(t.id) && shownW({ id: t.id, name: t.text, project: t.project }))
  const back = (id: string) => setGone(g => g.filter(x => x !== id))
  // R79: trash: gone at once, deleted, then 8 s to Undo (it comes back as it was: its text, its pictures and files, its id)
  const trash = (t: Todo) => {
    setGone(g => [...g, t.id])
    // a refusal: the app's own toast says why (Dialogs' call)
    api.rm(t.id).then(
      () => api.toast('To-do deleted', () => void api.add(t.project, t.text, t.images ?? [], t.id).then(() => back(t.id), () => back(t.id)), 'Undo'),
      () => back(t.id),
    )
  }
  const start = (t: Todo) => {
    if (starting.includes(t.id)) return
    setStarting(s => [...s, t.id])
    api.start(t).catch(() => {}).finally(() => setStarting(s => s.filter(x => x !== t.id))) // a failure is the app's toast
  }
  const add = (e?: FormEvent) => {
    e?.preventDefault()
    if ((!text.trim() && !images.length) || !project || saving) return
    api.add(project, text, images.map(i => i.path)).then(() => (setText(''), setImages([])), () => {})
  }
  // a to-do dropped on a column of workspaces starts one
  const drop = (col: string) => ({
    onDragOver: (e: DragEvent) => e.dataTransfer.types.includes(TODO) && (e.preventDefault(), setOver(col)),
    onDragLeave: (e: DragEvent) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(''),
    onDrop: (e: DragEvent) => {
      setOver('')
      const t = todos.find(t => t.id === e.dataTransfer.getData(TODO))
      if (t) e.preventDefault(), start(t)
    },
  })
  return (
    <Page
      title="Board"
      big
      esc={false} /* a page to stay on, as the rail's others */
      onClose={onClose}
      wide
      tools={
        <>
        <div className="board-filter" role="group" aria-label="Filter">
          {projects.length > 1 &&
            [{ id: '', name: 'All' }, ...projects].map(p => (
              <button key={p.id} type="button" className={`board-chip small ${fp === p.id ? 'on' : ''}`} aria-pressed={fp === p.id} onClick={() => pickProject(p.id)}>
                {p.name} <span className="muted">{open.filter(w => !p.id || w.project === p.id).length}</span>
              </button>
            ))}
          <input type="search" data-page-find className="board-q" value={q} placeholder={keyTip('Filter', 'find')} aria-label="Filter workspaces by name" onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Escape' && q && (e.stopPropagation(), setQ(''))} />
        </div>
        <div className="seg" role="radiogroup" aria-label="Look" onKeyDown={looks.onKeyDown}>
          {LOOKS.map((v, i) => (
            <button key={v} type="button" role="radio" aria-checked={look === v} tabIndex={looks.tabIndex(i)} className={look === v ? 'on' : ''} data-tip={v === 'board' ? 'Columns by what each needs next' : v === 'map' ? 'A star map: each project a sun, each workspace a planet' : 'A village: each workspace a house that grows with its change'} onClick={() => setLook(v)}>
              {v === 'board' ? 'Board' : v === 'map' ? 'Map' : 'Village'}
            </button>
          ))}
        </div>
        </>
      }
    >
      {q.trim() && !cards.length && !todos.length && (open.length > 0 || !!view.todos?.length) && (
        <div className="board-none muted small" role="status">
          No matches for “{q.trim()}”{' '}
          <button type="button" className="link small" onClick={() => setQ('')}>
            Clear filter
          </button>
        </div>
      )}
      {look !== 'board' ? (
        <AgentMap view={view} look={look} api={api} keep={shownW} />
      ) : (
      <div className="board" ref={board}>
        <section className="board-col">
          <h3>
            Backlog <span className="board-count">{todos.length || ''}</span>
          </h3>
          {todos.map(t => (
            <div key={t.id} className={`board-card todo ${starting.includes(t.id) ? 'busy' : ''}`} draggable onDragStart={e => (lift.onDragStart(e), e.dataTransfer.setData(TODO, t.id))} onDragEnd={lift.onDragEnd}>
              {t.text && <div className="board-text">{t.text}</div>}
              {!!t.images?.some(isImage) && <Thumbs paths={t.images.filter(isImage)} />}
              {t.images?.filter(p => !isImage(p)).map(p => <FileChip key={p} path={p} />)}
              <div className="board-foot">
                <span className="muted small">{name(t.project)}</span>
                <span className="spacer" />
                {starting.includes(t.id) ? (
                  <span className="muted small">Starting…</span>
                ) : (
                  <>
                    <IconButton icon="trash" title="Delete" onClick={() => trash(t)} />
                    <IconButton icon="run" title={`Start: a new workspace with ${view.settings.agent || 'claude'} on it`} onClick={() => start(t)} />
                  </>
                )}
              </div>
            </div>
          ))}
          {projects.length > 0 && (
            <form className="board-add nw-card nw-composer" onSubmit={add}>{/* one box, as the new-workspace page's: the text, then attach, the project and Add in its row */}
              <PromptInput
                value={text}
                onChange={setText}
                images={images}
                onImages={setImages}
                save={api.saveImage}
                saveFile={api.saveFile}
                onSubmit={add}
                onBusy={setSaving}
                rows={3}
                focus={false}
                placeholder="What should an agent do? Paste or drop screenshots and files. (⌘⏎ adds it)"
                complete={completeOf(view, { project, files: true })}
                tools={
                  projects.length > 1 && (
                    <select value={project} onChange={e => setPick(e.target.value)} title="Project">
                      {projects.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  )
                }
                send={
                  <button type="submit" className="primary" disabled={(!text.trim() && !images.length) || saving}>
                    Add
                  </button>
                }
              />
            </form>
          )}
        </section>
        {BOARD.map(([col, title]) => {
          const ws = cards.filter(c => c.col === col)
          return (
            // U5: none in it: a narrow strip, its name down it and 0; wide again under the pointer or a dragged to-do
            <section key={col} className={`board-col ${over === col ? 'over' : ''} ${ws.length ? '' : 'empty'}`} data-tip={ws.length ? undefined : TIPS[col]} {...drop(col)}>
              <h3>
                {title} <span className="board-count">{ws.length || 0}</span>
                {col === 'merge' &&
                  hasCap(view, 'merge.queue') &&
                  // the merge queue (pr.ts): each project's open GitHub PRs here that it lets the app merge, in this column's order
                  [...new Set(ws.map(c => c.w.project))].map(pid => {
                    const mine = ws.map(c => c.w).filter(w => w.project === pid && w.pr?.state === 'OPEN' && !w.pr.forge && api.merge(w))
                    const on = view.mergeQueues?.some(q => q.project === pid && !q.stopped && !q.done)
                    return mine.length > 0 && !on ? (
                      <button key={pid} className="board-queue" data-tip={`Merge ${name(pid)}'s PRs one after another in this order, each once its checks pass`} onClick={() => api.queue(mine)}>
                        Merge in order{new Set(ws.map(c => c.w.project)).size > 1 && <span className="board-queue-name">: {name(pid)}</span>}&nbsp;({mine.length})
                      </button>
                    ) : null
                  })}
                {col === 'done' && merged(ws).length > 0 && (
                  <>
                    <span className="spacer" />
                    <IconButton icon="more" title="Archive the merged ones" onClick={e => api.archiveAll(e, merged(ws))} />
                  </>
                )}
              </h3>
              {col === 'merge' &&
                (view.mergeQueues ?? [])
                  .filter(q => (!q.stopped && !q.done) || (q.stopped && Date.now() - q.at < 3_600_000))
                  .map(q => (
                    <div key={q.project} className="board-queue-list" role="status">
                      <div className="board-foot">
                        <b className="small">{q.stopped ? 'Merge queue stopped' : 'Merge queue'}</b>
                        <span className="muted small">{name(q.project)}</span>
                        <span className="spacer" />
                        {!q.stopped && <button className="small" onClick={() => api.queueStop(q.project)}>Stop</button>}
                      </div>
                      <ol>
                        {q.items.map(i => {
                          // C1: a stack is one row: its PRs, the step it's at (the first not merged) of how many
                          const g = i.group ? q.items.filter(x => x.group === i.group) : [i]
                          if (g[0] !== i) return null
                          const at = g.find(x => x.status !== 'merged') ?? g[g.length - 1]
                          const shown = (id: string) => (w => (w ? wsShown(w) : id))(view.workspaces.find(w => w.id === id))
                          return (
                            <li key={i.ws} className={`q-${at.status}`}>
                              {g.map(x => `#${x.pr}`).join(' → ')} {shown(at.ws)} <span className="muted">· {g.length > 1 && `step ${g.indexOf(at) + 1} of ${g.length} · `}{QUEUED[at.status]}</span>
                              {at.why && <div className="muted small">{at.why}</div>}
                            </li>
                          )
                        })}
                      </ol>
                    </div>
                  ))}
              {ws.map(({ w, tabs }) => {
                const last = tabs.find(t => t.kind === 'agent' && t.last)?.last
                return (
                  // a click anywhere opens it; from the keyboard its name does (a button), its ⋯ is one of its own
                  <div key={w.id} data-flip={w.id} data-flip-in={col} className={`board-card opens ${going[w.id] ? 'busy' : ''}`} {...act(e => api.open(w.id, e.currentTarget))} onContextMenu={e => api.menu(e, w)}>
                    <div className="board-foot">
                      <Glyph s={w.setup ? 'running' : rowGlyph(tabs)} />
                      <button type="button" className="board-name" onClick={e => (e.stopPropagation(), api.open(w.id, e.currentTarget.closest<HTMLElement>('.board-card') ?? undefined))}>
                        {wsShown(w)}
                      </button>
                      <span className="spacer" />
                      {going[w.id] ? <span className="muted small">{going[w.id]}…</span> : timers && <TurnTime tabs={tabs} />}
                      <button className="board-more" aria-label="More" data-tip="Open, archive, delete" onClick={e => (e.stopPropagation(), api.menu(e, w))}>
                        <Icon name="more" size={14} />
                      </button>
                    </div>
                    <div className="muted small">
                      {name(w.project)}
                      {w.branch && w.kind === 'worktree' ? ` · ${w.branch}` : ''}
                    </div>
                    {w.ticket && (
                      <div className="board-ticket small" data-tip={w.ticket.status}>
                        <b>{w.ticket.key}</b> {w.ticket.title ?? ''}{w.ticket.status ? ` · ${w.ticket.status}` : ''}
                      </div>
                    )}
                    {last && <div className="board-last">{last}</div>}
                    {tabs.map(t => t.plan && <StepDots key={`s${t.id}`} plan={t.plan} tab={t.id} /> /* F46: each agent's plan */)}
                    {/* U72: an agent's choice answered right here (risky, secret or multi-step ones: open it) */}
                    {col === 'answer' &&
                      tabs.filter(t => t.status === 'waiting').map(t =>
                        (c =>
                          c.length > 0 && (
                            <div key={t.id} className="board-ask board-choices small">
                              {t.ask?.question && <span className="board-ask-says">{t.ask.question.slice(0, 140)}</span>}
                              <span className="am-opts">
                                {choiceTexts(c).map((x, i) => (
                                  <button key={c[i].n} type="button" className={`small${x.whole ? ' whole' : ''}`} data-tip={c[i].label} onClick={e => (e.stopPropagation(), api.answer(t.id, c[i].n, c[i].label))}>
                                    {x.text}
                                  </button>
                                ))}
                                {(t.ask?.options.length ?? 0) > c.length && (
                                  <button type="button" className="small link" onClick={e => (e.stopPropagation(), api.open(w.id, e.currentTarget.closest<HTMLElement>('.board-card') ?? undefined, t.id))}>
                                    +{(t.ask?.options.length ?? 0) - c.length} more
                                  </button>
                                ) /* U93: the rest in its tab */}
                              </span>
                            </div>
                          ))(choicesOf(t.ask)),
                      )}
                    {waits.filter(p => p.ws === w.id).map(p => (
                      <div key={p.id} className="board-ask small">
                        <span className="board-ask-says" data-tip={`${p.name}: ${p.title}`}>
                          {p.title}
                        </span>
                        <TimeLeft to={p.till} />
                        <button type="button" className="small" onClick={e => (e.stopPropagation(), api.popup(p.id))}>
                          Answer
                        </button>
                      </div>
                    ))}
                    {w.pr && (
                      <div className="board-pr">
                        <span className={`ws-pr ${prState(w.pr)}`}>
                          <Icon name="github" size={11} /> #{w.pr.number}
                        </span>
                        {w.pr.checks ? <> · <span className={`ci-${w.pr.checks}`}><CiMark pr={w.pr} /></span></> : ''}
                        {w.pr.conflict && w.pr.state === 'OPEN' ? <> · <span className="ci-fail">conflicts</span></> : ''}
                      </div>
                    )}
                  </div>
                )
              })}
            </section>
          )
        })}
      </div>
      )}
    </Page>
  )
}
