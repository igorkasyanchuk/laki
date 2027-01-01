// #7: a .json file as a tree to fold, a .jsonl log as a table to sort (SidePanel's FilePreview: text.ts jsonOf parsed it);
// a summary strip (rows, keys, size); a double click shows one value or row as pretty JSON with Copy JSON. Lazy: its
// own chunk, out of the window's first load. U35: a filter over it (a log's rows; a tree's keys and values, the way to each
// opened), Fold all and Unfold, and a value's JSONPath to copy (jsonTree.ts). U42: the tree by keys (a role="tree", one
// row of it in the Tab order: nextRow), a row's Copy path, and Copy N rows of a log as it's filtered and sorted
import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { JsonShown } from './text'
import { FOUND_MAX, hasWords, jsonFind, jsonPath, kidsOf, rowsWith, unfoldAll, within } from './jsonTree'
import { nextRow } from './roving'
import { Icon } from './ui'
import { Modal } from './panels'
import { sizeText } from './Diff'
import './json.css'

const short = (v: unknown, n = 120) => (s => (s.length > n ? `${s.slice(0, n)}…` : s))(typeof v === 'string' ? v : (JSON.stringify(v) ?? ''))
const nil = (v: unknown) => v === null || v === undefined
const cmp = (a: unknown, b: unknown) => (typeof a === 'number' && typeof b === 'number' ? a - b : short(a, 400).localeCompare(short(b, 400), undefined, { numeric: true }))
const countOf = (v: object) => (Array.isArray(v) ? v.length : Object.keys(v).length)

// how the tree is drawn: pick (a double click, ⏎), the filter's words and what it keeps, which nodes are open (flip: one
// by hand), the row Tab reaches (at), and what a key on a row or its Copy path does
type Tree = {
  pick: (path: string, v: unknown) => void
  q: string
  keep?: Map<object, Set<string>>
  opens: (v: object, depth: number, path: string) => boolean
  flip: (path: string) => void
  at: string
  onAt: (path: string) => void
  onKey: (e: KeyboardEvent<HTMLElement>, path: string, v: unknown) => void
  copied?: string
  copyPath: (path: string) => void
}
// named: its key has the filter's words; whole: so has one it's under, so all of it shows
function Node({ k, v, depth, path, named, whole = named, t }: { k?: string; v: unknown; depth: number; path: string; named?: boolean; whole?: boolean; t: Tree }) {
  const box = v !== null && typeof v === 'object'
  const open = box && t.opens(v, depth, path)
  const [more, setMore] = useState(200)
  const arr = Array.isArray(v)
  const only = box && !whole ? t.keep?.get(v) : undefined
  const kids = open && box ? kidsOf(v).filter(([k2]) => !only || only.has(k2)) : []
  return (
    <div className="jt-node" role="none">
      <div className="jt-row" role="treeitem" aria-level={depth + 1} aria-expanded={box ? open : undefined} tabIndex={t.at === path ? 0 : -1} onFocus={e => e.target === e.currentTarget && t.onAt(path)} onKeyDown={e => e.target === e.currentTarget && t.onKey(e, path, v)} onDoubleClick={e => (e.stopPropagation(), t.pick(path, v))}>
        {box ? (
          <button type="button" className="jt-fold" tabIndex={-1} aria-label={open ? 'Fold' : 'Unfold'} onClick={() => t.flip(path)}>
            {open ? '▾' : '▸'}
          </button>
        ) : (
          <span className="jt-fold" />
        )}
        {k !== undefined && <span className={`jt-key${named ? ' jt-hit' : ''}`}>{k}</span>}
        {box ? <span className="jt-dim">{arr ? `[${countOf(v)}]` : `{${countOf(v)}}`}</span> : <span className={`jt-${nil(v) ? 'nil' : typeof v}${t.q && hasWords(v, t.q) ? ' jt-hit' : ''}`}>{JSON.stringify(v)}</span>}
        <button type="button" className={`jt-copy${t.copied === path ? ' on' : ''}`} tabIndex={-1} data-tip={`Copy path: ${short(path, 80)}`} aria-label="Copy path" onClick={() => t.copyPath(path)} onDoubleClick={e => e.stopPropagation()}>
          {t.copied === path ? '✓' : <Icon name="copy" size={11} />}
        </button>
      </div>
      {open && box && (
        <div className="jt-kids" role="group">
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
  const [copied, setCopied] = useState<'json' | 'path' | 'rows'>()
  const [words, setWords] = useState('')
  const q = useDeferredValue(words).trim().toLowerCase() // a big file is looked through after the keystroke is drawn
  const found = useMemo(() => (q && !rows ? jsonFind(root, q) : undefined), [root, rows, q])
  // what's open: Fold all's or Unfold all's (its nodes), else the first two levels; but the ones folded or opened by hand
  // since, by path. A filter has its own (seen: for its words), so clearing it gives back the tree as it was
  const [fold, setFold] = useState<{ folded?: boolean; all?: Set<object>; flips: Set<string> }>({ flips: new Set() })
  const [seen, setSeen] = useState({ q: '', flips: new Set<string>() })
  const flips = q ? (seen.q === q ? seen.flips : new Set<string>()) : fold.flips
  const [at, setAt] = useState('$')
  const [pathCopied, setPathCopied] = useState<string>()
  const treeEl = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (at !== '$' && !treeEl.current?.querySelector('.jt-row[tabindex="0"]')) setAt('$') // the file changed, and that value is gone
  }, [root, at])
  const flipOne = (path: string) => {
    const next = new Set(flips)
    if (!next.delete(path)) next.add(path)
    if (q) setSeen({ q, flips: next })
    else setFold(f => ({ ...f, flips: next }))
    if (within(at, path)) setAt(path) // the row Tab reaches was in it
  }
  const copyPath = (path: string) => void navigator.clipboard.writeText(path).then(() => (setPathCopied(path), setTimeout(() => setPathCopied(p => (p === path ? undefined : p)), 1200)), () => setPathCopied(undefined))
  const onKey = (e: KeyboardEvent<HTMLElement>, path: string, v: unknown) => {
    const done = () => (e.preventDefault(), e.stopPropagation())
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.code === 'KeyC') {
      if (e.altKey) return done(), copyPath(path)
      if (!getSelection()?.isCollapsed) return // words picked with the mouse: those
      return done(), void navigator.clipboard.writeText(typeof v === 'string' ? v : (JSON.stringify(v, null, 2) ?? '')).catch(() => setPathCopied(undefined))
    }
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
    if (e.key === 'Enter') return done(), pick(path === '$' ? 'The file' : path, v, path)
    const els = [...(treeEl.current?.querySelectorAll<HTMLElement>('.jt-row') ?? [])]
    const to = nextRow(els.map(x => ({ level: Number(x.ariaLevel), open: x.ariaExpanded === null ? undefined : x.ariaExpanded === 'true' })), els.indexOf(e.currentTarget), e.key)
    if (to === undefined) return
    done()
    if (to === 'flip') return flipOne(path)
    els[to]?.focus()
    els[to]?.scrollIntoView({ block: 'nearest' })
  }
  const some = useMemo(() => rows && rowsWith(rows, q), [rows, q])
  const sorted = useMemo(() => {
    if (!some || !by) return some
    const { col, dir } = by
    return [...some].sort((x, y) => (nil(x[col]) || nil(y[col]) ? +nil(x[col]) - +nil(y[col]) : dir * cmp(x[col], y[col]))) // empty cells last, either way
  }, [some, by])
  const numOf = useMemo(() => new Map(rows?.map((r, i) => [r, i + 1])), [rows]) // a row's line, sorted or not
  const pick = (title: string, v: unknown, path?: string) => (setCopied(undefined), setPicked({ title, v, path }))
  const copy = (what: 'json' | 'path' | 'rows', text: string) => void navigator.clipboard.writeText(text).then(() => (setCopied(what), setTimeout(() => setCopied(undefined), 1500)), () => setCopied(undefined))
  const tree: Tree = {
    pick: (path, v) => pick(path === '$' ? 'The file' : path, v, path),
    q,
    keep: found?.keep,
    opens: (v, depth, path) => (found ? found.keep.has(v) : fold.all ? fold.all.has(v) : depth < (fold.folded ? 1 : 2)) !== flips.has(path),
    flip: flipOne,
    at,
    onAt: setAt,
    onKey,
    copied: pathCopied,
    copyPath,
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
        <input type="search" className="jv-find" value={words} placeholder={rows ? 'Filter rows' : 'Filter keys and values'} aria-label={rows ? 'Filter rows' : 'Filter keys and values'} spellCheck={false} onChange={e => (setWords(e.target.value), setAt('$'))} onKeyDown={e => e.key === 'Escape' && words && (e.preventDefault(), e.stopPropagation(), (e.currentTarget.dataset.esc = '1'), setWords(''), setAt('$'))} />
        {rows && sorted && sorted.length > 0 && (
          <button type="button" className="link small" data-tip={`As JSONL${q ? ', those the filter keeps' : ''}${by ? `, by ${by.col}` : ''}`} onClick={() => copy('rows', sorted.map(r => JSON.stringify(r)).join('\n'))}>
            {copied === 'rows' ? 'Copied' : `Copy ${sorted.length.toLocaleString()} ${sorted.length === 1 ? 'row' : 'rows'}`}
          </button>
        )}
        {!rows && root !== null && typeof root === 'object' && !q && (
          <>
            <button type="button" className="link small" onClick={() => (setFold({ folded: true, flips: new Set() }), setAt('$'))}>
              Fold all
            </button>
            <button type="button" className="link small" data-tip="Opens the outer levels first, about 2,000 rows in a big file" onClick={() => setFold({ all: unfoldAll(root), flips: new Set() })}>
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
                  <th key={c} aria-sort={by?.col === c ? (by.dir > 0 ? 'ascending' : 'descending') : undefined}>
                    <button type="button" onClick={() => setBy(b => (b?.col === c ? (b.dir > 0 ? { col: c, dir: -1 } : null) : { col: c, dir: 1 }))} data-tip="Sort by it: up, down, as it was">
                      {c}
                      {by?.col === c && <span aria-hidden>{by.dir > 0 ? ' ↑' : ' ↓'}</span>}
                    </button>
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
        <div className="jv-tree" ref={treeEl} {...(found && !found.hits ? {} : { role: 'tree', 'aria-label': 'Its values: arrows move and fold, ⏎ shows one, ⌘C copies it, ⌥⌘C its path' })}>{found && !found.hits ? <div className="muted">Nothing in it has “{q}”.</div> : <Node v={root} depth={0} path="$" t={tree} />}</div>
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
