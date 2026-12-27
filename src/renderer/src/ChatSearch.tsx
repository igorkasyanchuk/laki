// Search (⌥⌘F, ⌘K): everywhere at once (the daemon's omniSearch) or one kind by its pill: chats (the hits under their
// workspace's name; Enter opens one in the Reader at that message), Specs & Notes, Diffs (a file a live worktree
// changed, or a line: its Review at that file). ↑↓ and Enter, ←→ on an empty box (or a pill's click) the kinds. An
// archived workspace's chat opens only from its Restore (a click)
import { useEffect, useRef, useState } from 'react'
import type { ChatHit, ChatSkip, OmniHit, OmniKind } from '../../shared/types'
import { skipSays } from '../../shared/omniSays'
import { Icon, ResultCount, useListbox } from './ui'
import { hc } from './text'

const PILLS: [string, OmniKind[] | undefined][] = [
  ['All', undefined],
  ['Chats', ['chat']],
  ['Specs & Notes', ['spec', 'note']],
  ['Diffs', ['diff']],
  ['Artifacts', ['artifact']],
]
// the hits' places: a workspace (a chat's or a diff's), Notes, Specs & Brainstorms; in the order their first hit came
const placeOf = (h: OmniHit) => (h.kind === 'chat' ? `ws:${h.chat.ws}` : h.kind === 'diff' ? `diff:${h.ws}` : h.kind === 'artifact' ? `art:${h.dir ? 'deleted ' : ''}${h.name}` : h.kind)
// the hits by place, in the order shown; flatOf: the rows the arrows walk
const groupsOf = (hits: OmniHit[]) => [...new Set(hits.map(placeOf))].map(place => ({ place, hits: hits.filter(h => placeOf(h) === place) }))
const flatOf = (hits: OmniHit[]) => groupsOf(hits).flatMap(g => g.hits)

// the daemon's answer: more (a kind with more hits than it sends), late (a kind cut by time, with what it had: asked once
// more with LONG_MS), diffs (the worktrees whose diff came back, of those searched)
type Found = { hits: OmniHit[]; more?: OmniKind[]; late?: OmniKind[]; diffs?: { searched: number; of: number }; skipped?: ChatSkip[] }
const LONG_MS = 3000 // omni.ts OMNI_WAIT
const KIND_WORD: Record<OmniKind, string> = { chat: 'chats', note: 'notes', spec: 'specs', diff: 'changes', artifact: 'artifacts' }
const ORDER: OmniKind[] = ['chat', 'note', 'spec', 'diff', 'artifact']

export function ChatSearch(p: {
  search: (q: string, kinds?: OmniKind[], wait?: number) => Promise<Found>
  wsName: (id: string) => string
  archived: (id: string) => boolean
  onOpen: (h: ChatHit) => void
  onRestore: (h: ChatHit) => void
  onNote?: (id: string) => void
  onSpec?: (h: Extract<OmniHit, { kind: 'spec' }>) => void
  onDiff?: (ws: string, path: string) => void
  onArtifact?: (h: Extract<OmniHit, { kind: 'artifact' }>) => void // F124
  onClose: () => void
}) {
  const [q, setQ] = useState('')
  const [pill, setPill] = useState(0)
  const [got, setGot] = useState<Found & { q: string; err?: string; again?: boolean }>() // again: the late kinds asked once more, on their way
  const [i, setI] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const words = q.trim()
    if (!words) return setGot(undefined)
    let alive = true
    const t = setTimeout(
      () =>
        void p.search(words, PILLS[pill][1]).then(
          r => {
            if (!alive) return
            setGot({ q: words, ...r, again: !!r.late?.length })
            setI(0)
            // a kind cut by time: what it had is shown, and it's asked once more with the longer wait (the next key ends it)
            if (r.late?.length)
              void p.search(words, r.late, LONG_MS).then(
                x => {
                  if (!alive) return
                  const hits = [...r.hits.filter(h => !r.late!.includes(h.kind)), ...x.hits].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))
                  setGot({ q: words, hits, more: [...new Set([...(r.more ?? []), ...(x.more ?? [])])], late: x.late, diffs: x.diffs, skipped: x.skipped ?? r.skipped })
                  // the chosen row stays chosen as the late ones land above it (one of a late kind itself: the same place in the list)
                  setI(n => {
                    const at = flatOf(hits).indexOf(flatOf(r.hits)[n])
                    return at < 0 ? n : at
                  })
                },
                () => alive && setGot(g => g && { ...g, again: false }),
              )
          },
          e => alive && setGot({ q: words, hits: [], err: String(e?.message ?? e) }),
        ),
      250,
    )
    return () => ((alive = false), clearTimeout(t))
  }, [q, pill])
  useEffect(() => void list.current?.querySelector('.ff-item.sel')?.scrollIntoView({ block: 'nearest' }), [i])
  const hits = got?.hits ?? []
  const groups = groupsOf(hits)
  const flat = groups.flatMap(g => g.hits)
  const close = (f: () => void) => (p.onClose(), f())
  const open = (h?: OmniHit) => {
    if (!h) return
    if (h.kind === 'chat') return !p.archived(h.chat.ws) && close(() => p.onOpen(h.chat))
    if (h.kind === 'note') return p.onNote && close(() => p.onNote!(h.id))
    if (h.kind === 'spec') return p.onSpec && close(() => p.onSpec!(h))
    if (h.kind === 'artifact') return p.onArtifact && close(() => p.onArtifact!(h))
    return p.onDiff && close(() => p.onDiff!(h.ws, h.path))
  }
  const when = (at?: number) => (at ? new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', ...hc() }) : '')
  const head = (place: string) => (place.startsWith('ws:') ? p.wsName(place.slice(3)) : place.startsWith('diff:') ? `${p.wsName(place.slice(5))} · its changes` : place.startsWith('art:') ? `${place.slice(4).replace(/^deleted (.*)/, '$1, deleted')} · its artifacts` : place === 'note' ? 'Notes' : 'Specs & Brainstorms')
  const lb = useListbox(flat.length, i, 'Search chats, specs, notes, changes and artifacts')
  let k = -1
  return (
    <div className="overlay top" onMouseDown={e => e.target === e.currentTarget && p.onClose()}>
      <div className="finder chat-search" role="dialog" aria-label="Search">
        <input
          autoFocus
          value={q}
          {...lb.box}
          placeholder="Search chats, specs, notes, changes and artifacts"
          spellCheck={false}
          onChange={e => setQ(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              setI(x => Math.max(0, Math.min(flat.length - 1, x + (e.key === 'ArrowDown' ? 1 : -1))))
            } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && (!q || e.altKey)) {
              e.preventDefault()
              setPill(x => (x + (e.key === 'ArrowRight' ? 1 : PILLS.length - 1)) % PILLS.length)
            } else if (e.key === 'Enter') {
              e.preventDefault() // or its keypress reaches the terminal focused after it closes
              open(flat[i])
            } else if (e.key === 'Escape') (e.stopPropagation(), p.onClose())
          }}
        />
        <div className="seg cs-pills" role="tablist" aria-label="What to search">
          {PILLS.map(([label], n) => (
            <button key={label} type="button" role="tab" aria-selected={n === pill} className={n === pill ? 'on' : ''} onClick={() => setPill(n)} data-tip={n === 0 ? 'Everything at once (⌥← ⌥→ picks one)' : undefined}>
              {label}
            </button>
          ))}
        </div>
        {got && !got.again && <ResultCount n={flat.length} q={got.q} />}
        <div className="ff-list" ref={list} {...lb.list}>
          {got?.err && <div className="warn small pad">{got.err}</div>}
          {q.trim() && !got && <div className="muted small pad">Searching…</div>}
          {groups.map(g => (
            <div key={g.place} className="cs-group" role="group" aria-label={`${head(g.place)}${g.place.startsWith('ws:') && p.archived(g.place.slice(3)) ? ', archived' : ''}`}>
              <div className="cs-head small muted" aria-hidden>
                {head(g.place)}
                {g.place.startsWith('ws:') && p.archived(g.place.slice(3)) && <> · archived</>}
              </div>
              {g.hits.map(h => {
                const n = ++k
                const sel = `ff-item cs-hit ${n === i ? 'sel' : ''}`
                if (h.kind !== 'chat')
                  return (
                    <div key={`${g.place}${n}`} className={sel} onMouseEnter={() => setI(n)} {...lb.row(n, () => open(h))}>
                      <Icon name={h.kind === 'note' ? 'note' : h.kind === 'spec' ? 'spec' : 'file'} />
                      <span className="cs-text">{h.kind === 'diff' || h.kind === 'artifact' ? h.text || h.path : `${h.title}${h.text ? ` · ${h.text}` : ''}`}</span>
                      <span className="cs-where small muted">{h.kind === 'diff' ? `${h.path}${h.line ? `:${h.line}` : ''}${h.gone ? ' (taken out)' : ''}` : h.kind === 'artifact' ? `${h.path}${h.line ? `:${h.line}` : ''} · ${when(h.at)}` : when(h.at)}</span>
                    </div>
                  )
                const c = h.chat
                const old = p.archived(c.ws)
                const key = `${c.id}${c.who}${n}`
                const row = (
                  <div key={key} className={sel} onMouseEnter={() => setI(n)} {...lb.row(n, () => open(h))}>
                    <Icon name={c.who === 'you' ? 'user' : c.who === 'tool' ? 'terminal' : 'robot'} />
                    <span className="cs-text">{c.text}</span>
                    <span className="cs-where small muted">
                      {c.tab ? c.name : `${c.name} (closed)`}{c.only && ' · its last answer'} · {when(c.at)}
                    </span>
                  </div>
                )
                // beside the row, not in it: an option has no buttons of its own for a screen reader
                return !old ? row : (
                  <div key={key} className="cs-old">
                    {row}
                    <button type="button" className="cs-restore" aria-label={`Restore ${p.wsName(c.ws)}`} onClick={() => (p.onClose(), p.onRestore(c))}>
                      Restore
                    </button>
                  </div>
                )
              })}
            </div>
          ))}
          {got && !got.err && !hits.length && !got.again && <div className="muted small pad">Nothing matches.</div>}
          {!!got?.late?.length && (
            <div className="muted small pad" data-late={got.again ? 'again' : 'cut'}>
              {got.again ? `Still searching ${got.late.map(k => KIND_WORD[k]).join(' and ')}…` : `Not all ${got.late.map(k => KIND_WORD[k]).join(' and ')} searched: it took too long${got.diffs ? ` (changes: ${got.diffs.searched} of ${got.diffs.of} workspaces)` : ''}`}
            </div>
          )}
          {!!got?.skipped?.length && <div className="muted small pad">{skipSays(got.skipped)}</div>}
          {!!got?.more?.length && <div className="muted small pad">More… (the first ones shown: add words to narrow it)</div>}
        </div>
      </div>
    </div>
  )
}
