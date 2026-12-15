// #7: a .json file as a tree to fold, a .jsonl log as a table to sort (SidePanel's FilePreview: text.ts jsonOf parsed it);
// a summary strip (rows, keys, size); a double click shows one value or row as pretty JSON with Copy JSON. Lazy: its
// own chunk, out of the window's first load. U35: a filter over it (a log's rows; a tree's keys and values, the way to each
// opened), Fold all and Unfold, and a value's JSONPath to copy (jsonTree.ts)
import { useDeferredValue, useMemo, useState } from 'react'
import type { JsonShown } from './text'
import { FOUND_MAX, hasWords, jsonFind, jsonPath, kidsOf, rowsWith, unfoldAll } from './jsonTree'
import { Modal } from './panels'
import { sizeText } from './Diff'
import './json.css'

const short = (v: unknown, n = 120) => (s => (s.length > n ? `${s.slice(0, n)}…` : s))(typeof v === 'string' ? v : (JSON.stringify(v) ?? ''))
const nil = (v: unknown) => v === null || v === undefined
const cmp = (a: unknown, b: unknown) => (typeof a === 'number' && typeof b === 'number' ? a - b : short(a, 400).localeCompare(short(b, 400), undefined, { numeric: true }))
const countOf = (v: object) => (Array.isArray(v) ? v.length : Object.keys(v).length)

// how the tree is drawn: pick (a double click), the filter's words and what it keeps, and which nodes start open
type Tree = { pick: (path: string, v: unknown) => void; q: string; keep?: Map<object, Set<string>>; opens: (v: object, depth: number) => boolean }
// named: its key has the filter's words; whole: so has one it's under, so all of it shows
function Node({ k, v, depth, path, named, whole = named, t }: { k?: string; v: unknown; depth: number; path: string; named?: boolean; whole?: boolean; t: Tree }) {
  const box = v !== null && typeof v === 'object'
  const [open, setOpen] = useState(() => box && t.opens(v, depth))
  const [more, setMore] = useState(200)
  const arr = Array.isArray(v)
  const only = box && !whole ? t.keep?.get(v) : undefined
  const kids = open && box ? kidsOf(v).filter(([k2]) => !only || only.has(k2)) : []
  return (
    <div className="jt-node">
      <div className="jt-row" onDoubleClick={e => (e.stopPropagation(), t.pick(path, v))}>
        {box ? (
          <button type="button" className="jt-fold" aria-expanded={open} aria-label={open ? 'Fold' : 'Unfold'} onClick={() => setOpen(!open)}>
            {open ? '▾' : '▸'}
          </button>
        ) : (
          <span className="jt-fold" />
        )}
        {k !== undefined && <span className={`jt-key${named ? ' jt-hit' : ''}`}>{k}</span>}
        {box ? <span className="jt-dim">{arr ? `[${countOf(v)}]` : `{${countOf(v)}}`}</span> : <span className={`jt-${nil(v) ? 'nil' : typeof v}${t.q && hasWords(v, t.q) ? ' jt-hit' : ''}`}>{JSON.stringify(v)}</span>}
      </div>
      {open && box && (
        <div className="jt-kids">
          {kids.slice(0, more).map(([k2, x]) => (
            <Node key={k2} k={k2} v={x} depth={depth + 1} path={jsonPath(path, k2, arr)} named={!!t.q && !arr && k2.toLowerCase().includes(t.q)} whole={whole || undefined} t={t} />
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
  const [picked, setPicked] = useState<{ title: string; v: unknown; path?: string } | null>(null) // path: a tree's value (a log's row is a file of its own to JSONPath)
  const [copied, setCopied] = useState<'json' | 'path'>()
  const [words, setWords] = useState('')
  const q = useDeferredValue(words).trim().toLowerCase() // a big file is looked through after the keystroke is drawn
  const found = useMemo(() => (q && !rows ? jsonFind(root, q) : undefined), [root, rows, q])
  const [fold, setFold] = useState<{ n: number; all?: Set<object> }>({ n: 0 }) // Unfold all's nodes; n: Fold all or Unfold all pressed, the tree drawn again
  const some = useMemo(() => rows && rowsWith(rows, q), [rows, q])
  const sorted = useMemo(() => {
    if (!some || !by) return some
    const { col, dir } = by
    return [...some].sort((x, y) => (nil(x[col]) || nil(y[col]) ? +nil(x[col]) - +nil(y[col]) : dir * cmp(x[col], y[col]))) // empty cells last, either way
  }, [some, by])
  const numOf = useMemo(() => new Map(rows?.map((r, i) => [r, i + 1])), [rows]) // a row's line, sorted or not
  const pick = (title: string, v: unknown, path?: string) => (setCopied(undefined), setPicked({ title, v, path }))
  const copy = (what: 'json' | 'path', text: string) => void navigator.clipboard.writeText(text).then(() => setCopied(what), () => setCopied(undefined))
  const tree: Tree = {
    pick: (path, v) => pick(path === '$' ? 'The file' : path, v, path),
    q,
    keep: found?.keep,
    opens: (v, depth) => (found ? found.keep.has(v) : fold.all ? fold.all.has(v) : depth < (fold.n ? 1 : 2)),
  }
  const sum = rows
    ? `${rows.length.toLocaleString()} rows${cut ? ' (its start)' : ''} · ${cols!.length} keys${shown.bad ? ` · ${shown.bad} not JSON` : ''} · ${sizeText(size)}`
    : `${nil(root) ? 'null' : Array.isArray(root) ? `an array of ${countOf(root as object).toLocaleString()}` : typeof root === 'object' ? `an object of ${countOf(root as object).toLocaleString()} keys` : typeof root} · ${sizeText(size)}`
  return (
    <div className="jv">
      <div className="jv-sum muted small">
        <span className="grow">
          {sum} · <span className="jv-hint">double click: one {rows ? 'row' : 'value'} as JSON</span>
        </span>
        {q && (
          <span role="status">{rows ? `${some!.length.toLocaleString()} / ${rows.length.toLocaleString()} rows` : `${found!.hits.toLocaleString()} found${found!.hits > FOUND_MAX ? `, the first ${FOUND_MAX} shown` : ''}`}</span>
        )}
        <input type="search" className="jv-find" value={words} placeholder={rows ? 'Filter rows' : 'Filter keys and values'} aria-label={rows ? 'Filter rows' : 'Filter keys and values'} spellCheck={false} onChange={e => setWords(e.target.value)} onKeyDown={e => e.key === 'Escape' && words && (e.preventDefault(), e.stopPropagation(), (e.currentTarget.dataset.esc = '1'), setWords(''))} />
        {!rows && root !== null && typeof root === 'object' && !q && (
          <>
            <button type="button" className="link small" onClick={() => setFold(f => ({ n: f.n + 1 }))}>
              Fold all
            </button>
            <button type="button" className="link small" data-tip="Opens the outer levels first, about 2,000 rows in a big file" onClick={() => setFold(f => ({ n: f.n + 1, all: unfoldAll(root) }))}>
              Unfold
            </button>
          </>
        )}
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
        <div className="jv-tree">{found && !found.hits ? <div className="muted">Nothing in it has “{q}”.</div> : <Node key={`${fold.n} ${q}`} v={root} depth={0} path="$" t={tree} />}</div>
      )}
      {picked && (
        <Modal title={picked.title} onClose={() => setPicked(null)}>
          <pre className="jv-pre">{JSON.stringify(picked.v, null, 2)}</pre>
          <div className="row">
            <button type="button" className="primary" onClick={() => copy('json', JSON.stringify(picked.v, null, 2))}>
              {copied === 'json' ? 'Copied' : 'Copy JSON'}
            </button>
            {picked.path && (
              <button type="button" data-tip={picked.path} onClick={() => copy('path', picked.path!)}>
                {copied === 'path' ? 'Copied' : 'Copy path'}
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
