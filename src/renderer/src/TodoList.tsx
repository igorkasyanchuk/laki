// To-dos (settings.todoList, on unless false; the rail's To-dos, ⌘K; App's dialog 'todos'): one checklist of your own,
// Notion's way, in SpecEditor (BlockNote): Enter makes the next to-do, "# " a heading, Tab nests one under the one
// above, its handle (⋮⋮ on hover) drags it, and its nested ones, into place; / for any other block. Saved 600 ms after a
// change and as it closes (daemon/notes.ts' todoListGet and todoListSave). No files: a pasted picture says so. Loaded
// only as it opens (App's lazy import), BlockNote with it. App.tsx passes a TodoListApi.
// R32: a change from elsewhere (Laki AI's or a bot's laki_notes: its todos event) loads at once when nothing of yours
// waits to be saved; otherwise a bar asks: Reload latest (yours dropped) or Keep my edits (saved over it). A save says
// the list it was made on (expectedAt): one made on an older list is refused, and the bar asks the same
import type { Call } from '../../shared/api'
import { useEffect, useRef, useState } from 'react'
import type { Msg } from './api'
import { SpecEditor } from './SpecEditor'
import { Ghosts, Icon, Page } from './ui'
import './stale.css'

export type TodoListApi = { call: Call; on?: (f: (m: Msg) => void) => () => void }
export const isStale = (e: unknown) => /^Updated elsewhere/.test((e as Error).message) // notes.ts STALE
// a page's bar when another's change came while yours waits (Notes.tsx too)
export const StaleBar = ({ onReload, onKeep }: { onReload: () => void; onKeep: () => void }) => (
  <div className="stale-bar" role="status">
    <Icon name="refresh" size={13} />
    <span>Updated by Laki AI or a bot</span>
    <button type="button" className="primary" onClick={onReload}>
      Reload latest
    </button>
    <button type="button" onClick={onKeep}>
      Keep my edits
    </button>
  </div>
)
type List = { blocks: unknown[]; md: string; at: number }
const FIRST = [{ type: 'checkListItem' }] // a new list: a to-do to write in
// how many are done: its Markdown's checkboxes (specmd.ts writes "- [x] "), an empty one (a new list's) not counted
export const doneOf = (md: string) => ({ all: (md.match(/^\s*- \[[ x]\] +\S/gm) ?? []).length, done: (md.match(/^\s*- \[x\] +\S/gm) ?? []).length })

export default function TodoListPage({ api, onClose }: { api: TodoListApi; onClose: () => void }) {
  const [list, setList] = useState<List | null>(null)
  const [md, setMd] = useState('')
  const [err, setErr] = useState('')
  const [stale, setStale] = useState(false)
  const [gen, setGen] = useState(0) // the editor made again on a reload
  const pending = useRef<{ blocks: unknown[]; md: string } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const loadedAt = useRef(0) // the list's at as this page has it
  const saving = useRef(0) // its own saves in flight: each one's event comes before its answer, not another's change
  const heard = useRef(0) // the newest at heard meanwhile: past what its answers brought, another's
  const load = () =>
    api.call('todoListGet').then(
      l => ((loadedAt.current = l.at), (pending.current = null), setList(l), setMd(l.md), setGen(g => g + 1), setStale(false), setErr('')),
      e => setErr((e as Error).message),
    )
  const theirs = () => (pending.current ? setStale(true) : void load()) // another's change: loaded, or with yours waiting, asked
  const send = (p: { blocks: unknown[]; md: string }, keep = false) => {
    saving.current++
    return api
      .call('todoListSave', keep ? p : { ...p, expectedAt: loadedAt.current })
      .then(
        r => ((loadedAt.current = r.at), setStale(false), setErr('')),
        // a failed one stays pending (unless a newer edit came meanwhile): the next change or the close sends it again
        e => ((pending.current ??= p), isStale(e) ? setStale(true) : setErr((e as Error).message)),
      )
      .finally(() => --saving.current || (heard.current > loadedAt.current && theirs(), (heard.current = 0)))
  }
  const flush = () => {
    clearTimeout(timer.current)
    const p = pending.current
    pending.current = null
    if (p) void send(p)
  }
  useEffect(() => {
    void load()
    const off = api.on?.(m => {
      if (m.ev !== 'todos' || !(Number(m.at) > loadedAt.current)) return
      if (saving.current) heard.current = Math.max(heard.current, Number(m.at))
      else theirs()
    })
    return () => (off?.(), flush()) // what's typed in its last 600 ms too
  }, [])
  const keepMine = () => (p => (clearTimeout(timer.current), (pending.current = null), p ? void send(p, true) : setStale(false)))(pending.current)
  const { all, done } = doneOf(md)
  return (
    <Page title="To-dos" esc={false} /* a page to stay on, as the rail's others: Esc is the editor's */ onClose={onClose} tools={all > 0 && <span className="muted small">{done} of {all} done</span>}>
      <div className="todo-list">
        {err && <p className="warn small">{err}</p>}
        {stale && <StaleBar onReload={() => void load()} onKeep={keepMine} />}
        {list && !md.replace(/^\s*- \[[ x]\]\s*$/gm, '').trim() /* nothing written yet (an empty to-do aside) */ && (
          <div className="note-empty todo-empty">
            <Ghosts className="todo-ghosts">
              {([['Reply to the review on the cart PR', true], ['Try the new onboarding on a clean install', false], ['Write the release notes', false]] as const).map(([text, done]) => (
                <label key={text} className="ghost">
                  <input type="checkbox" checked={done} readOnly tabIndex={-1} />
                  <span className={done ? 'done' : ''}>{text}</span>
                </label>
              ))}
            </Ghosts>
            <Icon name="listChecks" size={28} />
            <b>Your to-dos</b>
            <p className="muted small">One checklist of your own, for any project. Enter makes the next to-do, Tab puts one under the one above, # a heading; a tick keeps it until you delete it.</p>
            <button type="button" className="primary" onClick={() => document.querySelector<HTMLElement>('.todo-list [contenteditable="true"]')?.focus()}>
              <Icon name="plus" size={12} /> Write the first one
            </button>
          </div>
        )}
        {!list ? (
          !err && <Ghosts loading={3} />
        ) : (
          <SpecEditor
            key={gen}
            initial={{ blocks: list.blocks.length ? list.blocks : FIRST }}
            placeholders={{ checkListItem: 'A to-do', default: "A to-do, or type '/' for a heading, a list…" }}
            files={{ upload: () => Promise.reject(new Error('to-dos keep text: put files in a note')), resolve: p => Promise.resolve(p) }}
            onChange={(blocks, text) => {
              pending.current = { blocks, md: text }
              setMd(text)
              clearTimeout(timer.current)
              timer.current = setTimeout(flush, 600)
            }}
          />
        )}
      </div>
    </Page>
  )
}
