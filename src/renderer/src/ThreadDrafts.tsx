// F102: an agent's draft of its reply under the reviewer's thread (daemon/threadDrafts.ts), yours to change, drop or
// post as yourself; and Send all, above the threads: one confirm with each reply's first line. Nothing goes by itself
import { useEffect, useState } from 'react'
import type { ThreadDraft } from '../../shared/types'
import { api } from './api'
import { ask, Icon, IconButton } from './ui'
import { plainLine } from '../../shared/island'

export type DraftsAt = { ws: string; at?: number; on: string; toast: (text: string) => void } // on: GitHub or GitLab
type T = { id?: string; resolved: boolean; path: string; line?: number; comments: { at?: string }[] }
const asked = new Map<string, Promise<ThreadDraft[]>>() // one read for every card of a workspace's list, as it is now
function useDrafts(a?: DraftsAt) {
  const [l, setL] = useState<ThreadDraft[]>([])
  const key = a ? `${a.ws}\0${a.at ?? ''}` : '' // no at: none changed since the daemon started, but there may be some from before
  useEffect(() => {
    if (!key || !a) return setL([])
    let on = true
    if (!asked.has(key)) asked.clear(), asked.set(key, api.call<ThreadDraft[]>('threadDrafts', { ws: a.ws }).catch(() => (asked.delete(key), []))) // an older daemon, or gone: none
    void asked.get(key)!.then(x => on && setL(x))
    return () => void (on = false)
  }, [key])
  return l
}
const newer = (d: ThreadDraft, t: T) => t.comments.some(c => Date.parse(String(c.at)) > d.at)
const STATE = { fixed: 'Fixed', wont: "Won't fix", question: 'A question' } as const

export function DraftReply({ t, at, done }: { t: T; at?: DraftsAt; done?: () => void }) {
  const d = useDrafts(t.resolved ? undefined : at).find(x => x.thread === t.id)
  const [text, setText] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  if (!d || !at) return null
  const run = (f: () => Promise<unknown>) => (setBusy(true), setErr(''), void f().then(() => setText(undefined), (e: Error) => setErr(e.message)).finally(() => setBusy(false)))
  const set = (o: object) => api.call('threadDraftSet', { ws: at.ws, thread: d.thread, ...o })
  const send = async () => {
    if (text !== undefined && text !== d.text) await set({ text })
    const r = await api.call<{ failed?: { why: string } }>('threadDraftsSend', { ws: at.ws, thread: d.thread, seen: { [d.thread]: { text: text ?? d.text, state: d.state } } })
    if (r.failed) throw new Error(r.failed.why)
    at.toast(`Replied on ${at.on}${d.state === 'fixed' ? ' and resolved' : ''}`)
    done?.()
  }
  return (
    <div className="sp-thread-acts sp-draft" data-draft={d.thread}>
      <div className="sp-comment-by">
        <Icon name="pencil" size={12} />
        <b>{d.agent ?? 'Its agent'}'s draft</b>
        <span className="tag">{STATE[d.state]}</span>
        {newer(d, t) && <span className="tag warn-soft" data-tip="A comment came after it was written: Send all leaves it out. Changing it, or its own Send, says you've read it">newer comment</span>}
        <span className="grow" />
        <IconButton icon="x" title="Drop the draft" onClick={() => run(() => set({ drop: true }))} />
      </div>
      <textarea rows={3} value={text ?? d.text} maxLength={2000} disabled={busy} aria-label="The draft of a reply" onChange={e => setText(e.target.value)} />
      <span className="row-buttons">
        <button type="button" className="sm" disabled={busy || !(text ?? d.text).trim()} data-tip={`Posts it on ${at.on}, as you${d.state === 'fixed' ? ', and resolves the thread' : ''}`} onClick={() => run(send)}>
          Send
        </button>
        <label className="small">
          <input type="checkbox" checked={d.state === 'fixed'} disabled={busy} onChange={e => run(() => set({ state: e.target.checked ? 'fixed' : 'wont', ...(text !== undefined && { text }) }))} /> and resolve
        </label>
      </span>
      {err && <span className="warn small">{err}</span>}
    </div>
  )
}

export function SendDrafts({ threads, at, done }: { threads: T[]; at?: DraftsAt; done?: () => void }) {
  const mine = useDrafts(at).flatMap(d => (t => (t && !t.resolved ? [{ d, t }] : []))(threads.find(x => x.id === d.thread)))
  const go = mine.filter(x => !newer(x.d, x.t))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  if (!at || mine.length < 2) return null
  const all = async () => {
    const lines = go.map(({ d, t }) => `${t.path}${t.line ? `:${t.line}` : ''} (${STATE[d.state]}${d.state === 'fixed' ? ', resolves it' : ''}): ${plainLine(d.text, 100)}`)
    if (!(await ask(`Send ${go.length} repl${go.length === 1 ? 'y' : 'ies'} on ${at.on} as you?`, { text: `${lines.join('\n')}${mine.length > go.length ? `\n\nLeft out: ${mine.length - go.length} with a newer comment.` : ''}`, ok: 'Send all' }))) return
    setBusy(true), setErr('')
    await api.call<{ sent: string[]; failed?: { thread: string; why: string } }>('threadDraftsSend', { ws: at.ws, seen: Object.fromEntries(go.map(({ d }) => [d.thread, { text: d.text, state: d.state }])) }).then(r => {
      if (r.failed) setErr(`${r.sent.length} sent, then stopped: ${r.failed.why}. The rest are still drafts.`)
      else at.toast(`${r.sent.length} replies on ${at.on}`)
      done?.()
    }, (e: Error) => setErr(e.message))
    setBusy(false)
  }
  return (
    <div className="row-buttons sp-drafts">
      <span className="small">{mine.length} drafts of replies</span>
      <button type="button" className="sm" disabled={busy || !go.length} onClick={() => void all()}>
        {busy ? 'Sending…' : `Send all… (${go.length})`}
      </button>
      {err && <span className="warn small">{err}</span>}
    </div>
  )
}
