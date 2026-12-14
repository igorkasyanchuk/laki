// #7: a .json file as a tree to fold, a .jsonl log as a table to sort (SidePanel's FilePreview: text.ts jsonOf parsed it);
// a summary strip (rows, keys, size); a double click shows one value or row as pretty JSON with Copy JSON. Lazy: its
// own chunk, out of the window's first load
import { useMemo, useState } from 'react'
import type { JsonShown } from './text'
import { Modal } from './panels'
import { sizeText } from './Diff'
import './json.css'

const short = (v: unknown, n = 120) => (s => (s.length > n ? `${s.slice(0, n)}…` : s))(typeof v === 'string' ? v : (JSON.stringify(v) ?? ''))
const nil = (v: unknown) => v === null || v === undefined
const cmp = (a: unknown, b: unknown) => (typeof a === 'number' && typeof b === 'number' ? a - b : short(a, 400).localeCompare(short(b, 400), undefined, { numeric: true }))
const countOf = (v: object) => (Array.isArray(v) ? v.length : Object.keys(v).length)

function Node({ k, v, depth, pick }: { k?: string; v: unknown; depth: number; pick: (title: string, v: unknown) => void }) {
  const box = v !== null && typeof v === 'object'
  const [open, setOpen] = useState(depth < 2)
  const [more, setMore] = useState(200)
  const kids = open && box ? (Array.isArray(v) ? v.map((x, i) => [String(i), x] as const) : Object.entries(v)) : []
  return (
    <div className="jt-node">
      <div className="jt-row" onDoubleClick={e => (e.stopPropagation(), pick(k ?? 'The file', v))}>
        {box ? (
          <button type="button" className="jt-fold" aria-expanded={open} aria-label={open ? 'Fold' : 'Unfold'} onClick={() => setOpen(!open)}>
            {open ? '▾' : '▸'}
          </button>
        ) : (
          <span className="jt-fold" />
        )}
        {k !== undefined && <span className="jt-key">{k}</span>}
        {box ? <span className="jt-dim">{Array.isArray(v) ? `[${countOf(v)}]` : `{${countOf(v)}}`}</span> : <span className={`jt-${nil(v) ? 'nil' : typeof v}`}>{JSON.stringify(v)}</span>}
      </div>
      {open && box && (
        <div className="jt-kids">
          {kids.slice(0, more).map(([k2, x]) => (
            <Node key={k2} k={k2} v={x} depth={depth + 1} pick={pick} />
          ))}
          {kids.length > more && (
            <button type="button" className="link small" onClick={() => setMore(m => m + 1000)}>
              {kids.length - more} more…
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default function JsonView({ shown, size, cut }: { shown: JsonShown; size: number; cut?: boolean }) {
  const { root, rows, cols } = shown
  const [by, setBy] = useState<{ col: string; dir: 1 | -1 } | null>(null)
  const [upTo, setUpTo] = useState(500)
  const [picked, setPicked] = useState<{ title: string; v: unknown } | null>(null)
  const [copied, setCopied] = useState(false)
  const sorted = useMemo(() => {
    if (!rows || !by) return rows
    const { col, dir } = by
    return [...rows].sort((x, y) => (nil(x[col]) || nil(y[col]) ? +nil(x[col]) - +nil(y[col]) : dir * cmp(x[col], y[col]))) // empty cells last, either way
  }, [rows, by])
  const numOf = useMemo(() => new Map(rows?.map((r, i) => [r, i + 1])), [rows]) // a row's line, sorted or not
  const pick = (title: string, v: unknown) => (setCopied(false), setPicked({ title, v }))
  const sum = rows
    ? `${rows.length.toLocaleString()} rows${cut ? ' (its start)' : ''} · ${cols!.length} keys${shown.bad ? ` · ${shown.bad} not JSON` : ''} · ${sizeText(size)}`
    : `${nil(root) ? 'null' : Array.isArray(root) ? `an array of ${countOf(root as object).toLocaleString()}` : typeof root === 'object' ? `an object of ${countOf(root as object).toLocaleString()} keys` : typeof root} · ${sizeText(size)}`
  return (
    <div className="jv">
      <div className="jv-sum muted small">
        {sum} · <span className="jv-hint">double click: one {rows ? 'row' : 'value'} as JSON</span>
      </div>
      {rows && sorted ? (
        <div className="jv-scroll">
          <table className="jv-table">
            <thead>
              <tr>
                <th className="csv-n" />
                {cols!.map(c => (
                  <th key={c} aria-sort={by?.col === c ? (by.dir > 0 ? 'ascending' : 'descending') : undefined} onClick={() => setBy(b => (b?.col === c ? (b.dir > 0 ? { col: c, dir: -1 } : null) : { col: c, dir: 1 }))} data-tip="Sort by it: up, down, as it was">
                    {c}
                    {by?.col === c && (by.dir > 0 ? ' ↑' : ' ↓')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.slice(0, upTo).map((r, i) => (
                <tr key={i} onDoubleClick={() => pick(`Row ${numOf.get(r)}`, r)}>
                  <td className="csv-n">{numOf.get(r)}</td>
                  {cols!.map(c => {
                    const v = r[c]
                    return (
                      <td key={c} className={typeof v === 'number' ? 'jv-num' : nil(v) || typeof v === 'object' ? 'jv-dim' : undefined}>
                        {v === undefined ? '' : short(v)}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          {sorted.length > upTo && (
            <button type="button" className="link small pad" onClick={() => setUpTo(n => n + 2000)}>
              {(sorted.length - upTo).toLocaleString()} more rows…
            </button>
          )}
        </div>
      ) : (
        <div className="jv-tree">
          <Node v={root} depth={0} pick={pick} />
        </div>
      )}
      {picked && (
        <Modal title={picked.title} onClose={() => setPicked(null)}>
          <pre className="jv-pre">{JSON.stringify(picked.v, null, 2)}</pre>
          <div className="row">
            <button type="button" className="primary" onClick={() => void navigator.clipboard.writeText(JSON.stringify(picked.v, null, 2)).then(() => setCopied(true), () => setCopied(false))}>
              {copied ? 'Copied' : 'Copy JSON'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
