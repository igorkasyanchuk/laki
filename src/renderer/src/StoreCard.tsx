import { useEffect, useState } from 'react'
import type { WidgetView } from '../../shared/types'
import { storeLine } from '../../shared/widgetWords'
import type { WidgetsApi } from './SettingsExtensions'
import { ask, IconButton } from './ui'

const SHOWN = 200 // keys

// M1: an extension's own store (laki.store, a script's store, laki widget store), as it is now; Read again for later writes.
// U353: a row a key, each deleted by its key (never the whole object written back: a fetch may write meanwhile)
export function StoreCard({ w, cfg, copy }: { w: WidgetView; cfg: WidgetsApi; copy: (t: string) => void }) {
  const [s, setS] = useState<{ values: Record<string, unknown>; bytes: number; max: number }>()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const at = w.here ?? undefined
  const read = () => cfg.storeAll!(w.id, at).then(x => (setS(x), setErr('')), e => setErr(String(e?.message ?? e)))
  useEffect(() => {
    setS(undefined)
    if (w.on) void read()
  }, [w.id, w.here, w.on])
  const keys = Object.keys(s?.values ?? {})
  const drop = async (l: string[]) => {
    setBusy(true)
    let bad = ''
    try {
      for (const k of l) await cfg.storeDel!(w.id, k, at)
    } catch (e) {
      bad = String((e as Error)?.message ?? e)
    }
    await read()
    if (bad) setErr(bad) // after the read, which clears it
    setBusy(false)
  }
  const clear = async () => {
    if (await ask(`Clear ${w.name}'s store?`, { text: `${keys.length} key${keys.length === 1 ? '' : 's'}${w.scope ? ', in this workspace only' : ''}: what it kept there is gone for good.`, ok: 'Clear all', danger: true })) await drop(keys)
  }
  return (
    <section className="ext-card">
      <div className="ext-card-head">
        <b>Store</b>
        <span className="muted small">{s ? `${keys.length} key${keys.length === 1 ? '' : 's'}, ${Math.ceil(s.bytes / 1024)} KB of ${s.max >> 10}` : 'what it keeps for itself: laki.store, a script’s store, laki widget store'}</span>
        <span className="grow" />
        {cfg.storeDel && keys.length > 0 && (
          <button className="sm" disabled={busy} onClick={() => void clear()}>
            Clear all
          </button>
        )}
        {w.on && (
          <button className="sm" disabled={busy} onClick={() => void read()}>
            Read again
          </button>
        )}
      </div>
      {!w.on && <p className="muted small">It’s off: turn it on to see its store.</p>}
      {err && <p className="warn small">{err}</p>}
      {s && !keys.length && <p className="muted small">Empty.</p>}
      {keys.length > 0 && (
        <ul className="ext-store">
          {keys.slice(0, SHOWN).map(k => {
            const line = storeLine(s!.values[k])
            const all = JSON.stringify(s!.values[k], null, 2)
            return (
              <li key={k}>
                <b className="mono">{k}</b>
                {line.cut ? (
                  <details>
                    <summary className="mono">{line.text}</summary>
                    <pre className="mono">{all}</pre>
                  </details>
                ) : (
                  <span className="mono">{line.text}</span>
                )}
                <IconButton icon="copy" title={`Copy ${k}'s value`} onClick={() => copy(all)} />
                {cfg.storeDel && <IconButton icon="trash" title={`Delete ${k}`} disabled={busy} onClick={() => void drop([k])} />}
              </li>
            )
          })}
        </ul>
      )}
      {keys.length > SHOWN && <p className="muted small">The first {SHOWN} of {keys.length} keys: laki widget store lists them all.</p>}
    </section>
  )
}

// F131: the points Laki keeps of it (widget.json's history), newest first; drawn only for one that keeps some
export function HistoryCard({ w, cfg }: { w: WidgetView; cfg: WidgetsApi }) {
  const [h, setH] = useState<Awaited<ReturnType<NonNullable<WidgetsApi['history']>>>>()
  const [err, setErr] = useState('')
  const at = w.here ?? undefined
  const read = () => cfg.history!(w.id, at).then(x => (setH(x), setErr('')), e => setErr(String(e?.message ?? e)))
  useEffect(() => void (w.on ? read() : setH(undefined)), [w.id, w.here, w.on, w.at])
  const points = h?.points
  if (!points) return null
  const fields = [...new Set(points?.flatMap(p => Object.keys(p)) ?? [])].filter(k => k !== 'at')
  const clear = async () => {
    if (await ask(`Clear ${w.name}'s history?`, { text: `${points!.length} point${points!.length === 1 ? '' : 's'}${w.scope ? ', in this workspace only' : ''}, gone for good. It starts again with its next data.`, ok: 'Clear', danger: true })) await cfg.history!(w.id, at, true).then(read, e => setErr(String(e?.message ?? e)))
  }
  return (
    <section className="ext-card">
      <div className="ext-card-head">
        <b>History</b>
        <span className="muted small">{`${points.length} of ${h!.keep} points`}</span>
        <span className="grow" />
        {!!points?.length && (
          <button className="sm" onClick={() => void clear()}>
            Clear
          </button>
        )}
      </div>
      {err && <p className="warn small">{err}</p>}
      {points && !points.length && <p className="muted small">Empty: a point comes with its next data.</p>}
      {!!points?.length && (
        <ul className="ext-store">
          {points.toReversed().slice(0, SHOWN).map(p => (
            <li key={p.at}>
              <span className="muted small">{new Date(p.at).toLocaleString()}</span>
              <span className="mono">{fields.map(k => `${k} ${p[k] ?? '—'}`).join(' · ')}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
