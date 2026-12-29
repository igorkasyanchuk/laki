// Where it went (wsSpend, shared/spend.ts): a workspace's tokens by what entered the context and by what its agents wrote,
// a bar each with its share, and up to three hints; every number an estimate. Read when it's opened (a click), not before:
// Info's section and the Proof card's line. trim: Context Surgery (contextExcise) on its Claude tabs: their heavy tool
// outputs, the ones you tick cut from a fork of the chat, resumed in a new tab
import { useEffect, useRef, useState } from 'react'
import { useSpendAt } from './spendAt'
import type { Spend, TimeSpent } from '../../shared/spend'

export type SpendView = Spend & { tabs: number; time?: TimeSpent } // time: API 281
const k = (x: number) => (x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : x >= 1e3 ? `${Math.round(x / 1e3)}k` : String(x))
const pc = (x: number) => `${Math.round(x * 100)}%`
const OUT = { edits: 'edits', messages: 'messages', thinking: 'thinking', tools: 'tool calls' } as const

function Bars({ rows }: { rows: { label: string; share: number; tip?: string }[] }) {
  return (
    <ul className="spend-bars">
      {rows.map((r, i) => (
        <li key={`${r.label}-${i}`} title={r.tip ?? r.label}>
          <span className="spend-pct num">{pc(r.share)}</span>
          <span className="spend-bar" aria-hidden="true">
            <span style={{ width: `${Math.max(2, Math.round(r.share * 100))}%` }} />
          </span>
          <span className="spend-what">{r.label}</span>
        </li>
      ))}
    </ul>
  )
}

export type Heavy = { id: string; tool: string; what: string; bytes: number }
export type TrimApi = { tabs: { id: string; name: string }[]; list: (tab: string) => Promise<{ heavy: Heavy[] }>; fork: (tab: string, ids: string[]) => Promise<unknown> }

export function Trim({ api }: { api: TrimApi }) {
  const [tab, setTab] = useState(api.tabs[0]?.id ?? '')
  const [list, setList] = useState<Heavy[] | null>(null)
  const [on, setOn] = useState<ReadonlySet<string>>(new Set())
  const [msg, setMsg] = useState<{ err?: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let gone = false
    setList(null), setOn(new Set()), setMsg(null)
    if (tab) api.list(tab).then(r => !gone && setList(r.heavy), (e: Error) => !gone && setMsg({ err: true, text: e.message }))
    return () => void (gone = true)
  }, [tab]) // eslint-disable-line react-hooks/exhaustive-deps -- read again only for another tab (api is new each render)
  const saves = (list ?? []).filter(h => on.has(h.id)).reduce((n, h) => n + h.bytes / 4, 0)
  const flip = (id: string) => setOn(s => (x => (x.delete(id) || x.add(id), x))(new Set(s)))
  const fork = () => {
    setBusy(true)
    api.fork(tab, [...on]).then(
      () => (setOn(new Set()), setMsg({ text: 'Its fork is open in a new tab; this one goes on as it was.' })),
      (e: Error) => setMsg({ err: true, text: e.message }),
    ).finally(() => setBusy(false))
  }
  return (
    <>
      <div className="spend-h">Heavy tool outputs</div>
      {api.tabs.length > 1 && (
        <select className="small" aria-label="Chat" value={tab} onChange={e => setTab(e.target.value)}>
          {api.tabs.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      )}
      {!list ? !msg && <p className="muted">Reading its chat…</p> : !list.length ? <p className="muted">None over 2 KB in its chat.</p> : (
        <>
          <ul className="spend-trim">
            {list.map(h => (
              <li key={h.id}>
                <label title={h.what || h.tool}>
                  <input type="checkbox" checked={on.has(h.id)} onChange={() => flip(h.id)} />
                  <span className="spend-pct num">≈{k(Math.round(h.bytes / 4))}</span>
                  <span className="spend-what">{h.tool}{h.what && ` · ${h.what}`}</span>
                </label>
              </li>
            ))}
          </ul>
          <button type="button" className="small spend-fork" disabled={!on.size || busy} onClick={fork} title="A copy of its chat without them, in a new tab; its own chat stays as it is">
            {busy ? 'Forking…' : `Trim and fork${on.size ? ` · ≈${k(Math.round(saves))} tokens less` : ''}`}
          </button>
        </>
      )}
      {msg && <p className={msg.err ? 'err' : 'muted'}>{msg.text}</p>}
    </>
  )
}

export function SpendSection({ load, title = 'Where it went', trim, at }: { at?: string /* ws:<id>: U195's */; load: () => Promise<SpendView>; title?: string; trim?: TrimApi }) {
  const [s, setS] = useState<SpendView | null>(null)
  const [err, setErr] = useState('')
  const [open, setOpen] = useState(false)
  const toggle = () => {
    setOpen(!open)
    if (!open) setErr(''), void load().then(setS, (e: Error) => setErr(e.message)) // read anew each time it opens: the transcript grows; an old error goes
  }
  const box = useRef<HTMLElement>(null)
  useSpendAt(at, () => (open || toggle(), box.current?.scrollIntoView({ block: 'nearest' })))
  return (
    <section className="spend" ref={box}>
      <button type="button" className="link small spend-head" aria-expanded={open} onClick={toggle}>
        {title}
      </button>
      {open && (err ? <p className="err small">{err}</p> : !s ? <p className="muted small">Reading its transcripts…</p> : !s.tabs ? <p className="muted small">No claude or codex transcript to read yet.</p> : (
        <div className="spend-body small">
          <p className="muted">
            Estimates{s.exact ? ': totals from the transcripts, spread by size' : ': by size (its transcript has no usage)'} · {s.turns} turn{s.turns === 1 ? '' : 's'}
          </p>
          <div className="spend-h">Input · {k(s.input.total)} tokens</div>
          <Bars rows={s.input.parts.filter(p => p.share >= 0.01).slice(0, 12).map(p => ({ label: `${p.label}${p.kind === 'file' && p.reads ? ` · read ${p.reads}×` : p.kind === 'command' && p.reads ? ` · ${p.reads} runs` : ''}`, share: p.share, tip: `${p.label}: ≈${k(p.tokens)} tokens` }))} />
          <div className="spend-h">Output · {k(s.output.total)} tokens</div>
          <Bars rows={s.output.parts.map(p => ({ label: OUT[p.kind], share: p.share, tip: `${OUT[p.kind]}: ≈${k(p.tokens)} tokens` }))} />
          {s.hints.length > 0 && (
            <ul className="spend-hints">
              {s.hints.map(h => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          )}
          {trim && trim.tabs.length > 0 && <Trim api={trim} />}
        </div>
      ))}
    </section>
  )
}
