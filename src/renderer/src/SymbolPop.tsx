// F27: a name looked up from the Review tab (⌘-click, a line's right click): where the workspace's files declare it and
// use it, by text (shared/symbols.ts), on a card at the click; a row goes to its line, in the diff when it's there
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { rankSymbolMatches, shortPaths, symbolAt } from '../../shared/symbols'
import { parentOf } from './Diff'
import type { TextFound } from './SidePanel'
import { Backdrop, Ghosts, IconButton, useEscape } from './ui'

// the name under the pointer, read off the row as it's drawn (its colors and word marks cut it in pieces)
export function symbolUnder(e: { clientX: number; clientY: number; currentTarget: EventTarget }): string | undefined {
  const pos = document.caretPositionFromPoint?.(e.clientX, e.clientY)
  const r0 = pos ? undefined : document.caretRangeFromPoint?.(e.clientX, e.clientY) // an older Safari (a phone's page) has this one only
  const at = pos ?? (r0 && { offsetNode: r0.startContainer, offset: r0.startOffset })
  const row = e.currentTarget as HTMLElement
  if (at?.offsetNode.nodeType !== 3 || !row.contains(at.offsetNode) || at.offsetNode.parentElement?.closest('.dl-n, button')) return undefined
  const r = document.createRange()
  r.setStart(row, 0)
  r.setEnd(at.offsetNode, at.offset)
  return symbolAt(row.textContent ?? '', r.toString().length)
}

export type SymbolAsk = { name: string; x: number; y: number }
export function SymbolPop({ ask, find, changed, onGo, onClose }: { ask: SymbolAsk; find: (name: string) => Promise<TextFound>; changed: string[]; onGo: (path: string, line: number) => void; onClose: () => void }) {
  const [found, setFound] = useState<TextFound | null>(null)
  const [err, setErr] = useState('')
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let on = true
    find(ask.name).then(r => on && setFound(r), (e: Error) => on && setErr(e.message))
    return () => void (on = false)
  }, [ask.name])
  useEscape(onClose)
  useEffect(() => box.current?.focus({ preventScroll: true }), [])
  const r = useMemo(() => found && rankSymbolMatches(ask.name, found.files, changed), [found, changed])
  const short = useMemo(() => shortPaths(r?.decls.map(d => d.path) ?? []), [r]) // two index.ts: daemon/index.ts and main/index.ts
  // under the click, over it when there's more room
  useLayoutEffect(() => {
    const el = box.current!
    const left = Math.max(8, Math.min(ask.x - 24, window.innerWidth - el.offsetWidth - 8))
    const over = ask.y > window.innerHeight * 0.6
    el.style.left = `${left}px`
    el.style.setProperty('--ox', `${ask.x - left}px`)
    el.style.setProperty('--oy', over ? '100%' : '0px')
    el.style[over ? 'bottom' : 'top'] = `${over ? window.innerHeight - ask.y + 12 : ask.y + 12}px`
    el.style.maxHeight = `${Math.max(200, (over ? ask.y : window.innerHeight - ask.y) - 48)}px`
  }, [ask, found, err])
  const go = (path: string, line: number) => (onClose(), onGo(path, line))
  const row = (path: string, h: { line: number; text: string }, name = false) => (
    <button key={`${path}:${h.line}`} type="button" className="sym-row" title={`${path}:${h.line}`} onClick={() => go(path, h.line)}>
      {name ? (
        <span>
          <span className="muted">{parentOf(short.get(path)!) && `${parentOf(short.get(path)!)}/`}</span>
          {path.split('/').pop()}:{h.line}
        </span>
      ) : (
        <span className="muted">{h.line}</span>
      )}{' '}
      <code>{h.text.trim()}</code>
    </button>
  )
  const off = <span className="tag" data-tip="This branch didn't change that file">not changed here</span>
  return (
    <Backdrop onClose={onClose}>
      <div className="tunnel-pop bg-pop sym-pop" ref={box} tabIndex={-1} role="dialog" aria-label={`Where ${ask.name} is`}>
        <div className="tunnel-head">
          <b className="mono">{ask.name}</b>
          <span className="tag" data-tip="Found by the text of the files, whole word: not by a language server, so another thing of the same name is in it too">Text search</span>
          <span className="muted small grow">{found && `${found.total}${found.cut ? '+' : ''} in ${found.files.length} file${found.files.length === 1 ? '' : 's'}`}</span>
          <IconButton icon="x" title="Close (Esc)" onClick={onClose} />
        </div>
        <div className="sym-list">
          {err && <span className="warn small">{err}</span>}
          {!err && !r && <Ghosts loading={3} />}
          {r && !r.total && <span className="muted small">Nowhere in this workspace's files.</span>}
          {!!r?.decls.length && (
            <section aria-label="Declared">
              <div className="small muted">Looks declared here</div>
              {r.decls.map(d => (
                <div key={`${d.path}:${d.line}`} className="sym-decl">{row(d.path, d, true)}{d.untouched && off}</div>
              ))}
            </section>
          )}
          {r?.uses.map(u => (
            <section key={u.path} aria-label={u.path}>
              <div className="small sym-file" title={u.path}>
                <b>{u.path.split('/').pop()}</b> <span className="muted">{parentOf(u.path)}</span> {u.untouched && off}
              </div>
              {u.hits.map(h => row(u.path, h))}
              {!!u.more && <div className="small muted">{u.more} more in it</div>}
            </section>
          ))}
          {!!r?.more && <div className="small muted">{r.more} more file{r.more === 1 ? '' : 's'}: search for it with ⇧⌘F</div>}
        </div>
      </div>
    </Backdrop>
  )
}
