// The side panel's Files tab: the worktree's files as a tree (its keys: treeKeys.ts), search, a new file or folder, rename,
// duplicate and delete (U184), or its Artifacts. Loaded as it opens
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { parentOf, useLoad } from './Diff'
import type { FilesRoot, PanelApi } from './SidePanel'
import { searchFiles } from './text'
import { treeKey } from './treeKeys'
import { Ghosts, Icon, IconButton, keep, load, type MenuItem, ScrollEdge } from './ui'

type Node = { name: string; path: string; dir: boolean }

// each folder's entries, folders first; a path ending in / is an empty folder
function tree(files: string[]) {
  const kids = new Map<string, Node[]>([['', []]])
  for (const f of files) {
    const parts = f.split('/')
    let parent = ''
    for (let i = 0; i < parts.length && parts[i]; i++) {
      const path = parent ? `${parent}/${parts[i]}` : parts[i]
      const dir = i < parts.length - 1
      if (!dir || !kids.has(path)) kids.get(parent)!.push({ name: parts[i], path, dir })
      if (dir && !kids.has(path)) kids.set(path, [])
      parent = path
    }
  }
  for (const l of kids.values()) l.sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name))
  return kids
}

const ST: Record<string, string> = { M: 'modified', A: 'new', D: 'deleted', R: 'renamed', '?': 'new' }

// root: the worktree's files, or its Artifacts (read-only here: no new files; a double click opens one in its app)
export function FilesTab({ api, ws, root, onRoot }: { api: PanelApi; ws: string; root: FilesRoot; onRoot: (r: FilesRoot) => void }) {
  const art = root === 'artifacts' ? api.artifacts : undefined
  // Show ignored files (kept; ⌘K's too, by the laki-ignored event): what git ignores, dimmed
  const [ign, setIgn] = useState(() => load('laki.filesIgnored', false))
  useEffect(() => {
    const f = () => setIgn(load('laki.filesIgnored', false))
    window.addEventListener('laki-ignored', f)
    window.addEventListener('storage', f) // another window's (the floated side panel's, or the app's)
    return () => (window.removeEventListener('laki-ignored', f), window.removeEventListener('storage', f))
  }, [])
  const showIgn = !art && ign
  const [d, err, reload] = useLoad(art?.files ?? (() => api.files(showIgn ? { ignored: true } : undefined)), `${ws}:${art ? 'art' : 'ws'}:${showIgn}`, 8000)
  const [under, setUnder] = useState<Record<string, string[]>>({}) // ignored folders opened: their entries (git lists none)
  useEffect(() => setUnder({}), [ws, !!art, showIgn])
  const ignored = useMemo(() => new Set(d?.ignored ?? []), [d])
  const isIgn = (p: string) => {
    for (let x = p; x; x = parentOf(x)) if (ignored.has(x) || ignored.has(`${x}/`)) return true
    return false
  }
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [sel, setSel] = useState('')
  const [made, setMade] = useState<string[]>([]) // folders made here: git lists no empty ones
  const [making, setMaking] = useState<{ dir: boolean } | null>(null)
  const [name, setName] = useState('')
  const [makeErr, setMakeErr] = useState('')
  useEffect(() => {
    setOpen(new Set())
    setSel('')
    setMade([])
  }, [ws, !!art])
  const preview = (f: string) => (art ? art.preview(f) : api.preview(f))
  const look = (f: string) => api.look && (() => (setSel(f), api.look!(f, !!art)))
  const drag = (f: string) => (api.drag ? { draggable: true, onDragStart: (e: React.DragEvent) => (e.preventDefault(), api.drag!(f, !!art)) } : {}) // C10: to Finder or any app
  const menu = (e: MouseEvent, f: string, dir: boolean) => (art ? art.menu(e, f) : api.menu(e, f, dir, opsOf(f, dir)))
  const kids = useMemo(() => tree([...(d?.files ?? []), ...(d?.ignored ?? []), ...Object.values(under).flat(), ...made.map(m => `${m}/`)]), [d, made, under])
  const changed = d?.changed ?? {}
  const changedDirs = useMemo(() => {
    const s = new Set<string>()
    for (const p of Object.keys(d?.changed ?? {})) for (let x = parentOf(p); x; x = parentOf(x)) s.add(x)
    return s
  }, [d])
  // U184: rename in the row (F2: ⏎ opens), Duplicate, Delete (⌘⌫). want: the row to go to once the list has it
  const [ren, setRen] = useState<{ path: string; err?: string; tried?: string }>()
  const want = useRef('')
  const again = (p: string, to?: string) => {
    const its = (x: string) => x === p || x.startsWith(`${p}/`)
    if (to) setSel(s => (its(s) ? to + s.slice(p.length) : s))
    setOpen(o => new Set([...o].flatMap(x => (!its(x) ? [x] : x in under ? [] : [to ? to + x.slice(p.length) : x]))))
    setUnder(u => Object.fromEntries(Object.entries(u).filter(([k]) => !its(k)))) // an ignored folder's entries, read as it opened: gone with it
    setMade(m => m.flatMap(x => (!its(x) ? [x] : to ? [to + x.slice(p.length)] : [])))
    for (const d of new Set([parentOf(p), to ? parentOf(to) : ''])) if (d in under) void api.files({ under: d }).then(r => setUnder(u => ({ ...u, [d]: r.files })), () => setUnder(({ [d]: _, ...u }) => u)) // it went with it
    reload()
  }
  const rename = async (p: string, name: string) => {
    const to = [parentOf(p), name.trim()].filter(Boolean).join('/')
    const keys = want.current === p // ⏎: its row next; a click elsewhere keeps the focus it took
    want.current = ''
    await api.fileOps!().then(o => o.move(p, to)).then(x => (setRen(undefined), again(p, x), keys && (want.current = x)), (e: Error) => (setRen({ path: p, err: e.message, tried: name }), requestAnimationFrame(() => body.current?.querySelector<HTMLElement>('.sp-ren')?.focus())))
  }
  const dup = (p: string) => void api.fileOps!().then(o => o.copy(p)).then(x => x && (again(x), (want.current = x)))
  const rm = (p: string) => void api.fileOps!().then(o => o.rm(p, () => again(p)))
  const startRen = (p: string) => (reveal(p), setQ(''), setRen({ path: p }))
  const opsOf = (p: string, dir: boolean): MenuItem[] | undefined =>
    api.fileOps && [null, { label: 'Rename…', icon: 'pencil', hint: 'F2', run: () => startRen(p) }, { label: 'Duplicate', icon: 'copy', run: () => dup(p) }, { label: 'Delete', icon: 'trash', hint: '⌘⌫', danger: true, tip: dir ? 'The folder and what is in it; Undo brings it back' : 'Undo brings it back', run: () => rm(p) }]
  const folder = kids.has(sel) ? sel : parentOf(sel) // where new files go
  const toggle = (p: string) => {
    // an ignored folder's entries as it first opens (node_modules: none listed until then)
    if (!open.has(p) && !kids.get(p)?.length && !(p in under) && isIgn(p)) void api.files({ under: p }).then(r => setUnder(u => ({ ...u, [p]: r.files })), () => setUnder(u => ({ ...u, [p]: [] })))
    setOpen(o => (o.has(p) ? (o.delete(p), new Set(o)) : new Set(o.add(p))))
  }
  // p's folders open
  const reveal = (p: string) =>
    setOpen(o => {
      const n = new Set(o)
      for (let x = parentOf(p); x; x = parentOf(x)) n.add(x)
      return n
    })
  const make = async () => {
    const path = [folder, name.trim().replace(/^\/+|\/+$/g, '')].filter(Boolean).join('/')
    if (!name.trim()) return setMaking(null)
    try {
      const p = await api.newFile(path, making!.dir)
      if (making!.dir) setMade(m => [...m, p])
      reveal(`${p}/x`)
      setSel(p)
      setMaking(null)
      reload()
      if (!making!.dir) api.openFile(p)
    } catch (e) {
      setMakeErr((e as Error).message ?? String(e))
    }
  }
  const startMaking = (dir: boolean) => (setMaking({ dir }), setName(''), setMakeErr(''))

  const rows: { n: Node; depth: number }[] = []
  const walk = (p: string, depth: number) => {
    for (const n of kids.get(p) ?? []) {
      rows.push({ n, depth })
      if (n.dir && open.has(n.path)) walk(n.path, depth + 1)
    }
  }
  const query = q.trim()
  const { found, total } = useMemo(() => (query ? searchFiles(query, d?.files ?? [], (d?.ignored ?? []).filter(f => !f.endsWith('/'))) : { found: [], total: 0 }), [d, query])
  const go = (f: string) => (setSel(f), preview(f))
  if (!query) walk('', 0)
  // U183: a tree's keys (treeKeys.ts). The tab stop: the picked row, or the nearest folder of it still there, else the first;
  // a focused row that has gone (the list read again) leaves the focus there too
  const inTree = new Set(query ? found.map(f => f.path) : rows.map(r => r.n.path))
  const near = (p: string) => {
    for (let x = p; x; x = parentOf(x)) if (inTree.has(x)) return x
  }
  const stop = near(sel) ?? inTree.values().next().value
  const body = useRef<HTMLDivElement>(null)
  const focused = useRef('')
  const rowAt = (p?: string) => (p === undefined ? null : body.current?.querySelector<HTMLElement>(`[data-path="${CSS.escape(p)}"]`))
  useLayoutEffect(() => {
    if (want.current) return void (!ren && inTree.has(want.current) && (rowAt(want.current)?.focus(), (want.current = '')))
    if (focused.current && !ren && !inTree.has(focused.current) && (document.activeElement === document.body || !document.activeElement)) rowAt(near(focused.current) ?? stop)?.focus()
  })
  const item = (p: string, level: number, open?: boolean) => ({ 'data-path': p, tabIndex: p === stop ? 0 : -1, 'aria-level': level, 'aria-selected': p === sel, 'aria-expanded': open })
  const dot = (p: string, dir: boolean) =>
    dir ? changedDirs.has(p) && <span className="sp-dot" /> : changed[p] && <span className={`sp-dot st-${changed[p]}`} data-tip={ST[changed[p]]} />
  return (
    <>
      {api.artifacts && (
        <div className="seg sp-roots" role="tablist">
          <button role="tab" aria-selected={!art} className={art ? '' : 'on'} onClick={() => onRoot('ws')}>
            Workspace
          </button>
          <button role="tab" aria-selected={!!art} className={art ? 'on' : ''} data-tip="What its agents keep for you ($LAKI_STORAGE_FOLDER)" onClick={() => onRoot('artifacts')}>
            Artifacts
          </button>
        </div>
      )}
      <div className="sp-tools">
        <Icon name="search" />
        <input value={q} placeholder={art ? 'Search artifacts' : 'Search files'} spellCheck={false} onChange={e => setQ(e.target.value)} onKeyDown={e => {
          if (e.key === 'Escape') e.stopPropagation(), setQ('')
          else if (found.length && !e.nativeEvent.isComposing && e.key === 'Enter') go(found[0].path)
          else if (found.length && e.key === 'ArrowDown') e.preventDefault(), e.currentTarget.closest('.sp-tools')!.parentElement!.querySelector<HTMLElement>('.sp-tree .sp-row')?.focus()
        }} />
        {!art && <IconButton icon="filePlus" title={`New file in ${folder || 'the root'}`} onClick={() => startMaking(false)} />}
        {!art && <IconButton icon="folderPlus" title={`New folder in ${folder || 'the root'}`} onClick={() => startMaking(true)} />}
        {!art && <IconButton icon="eye" on={ign} title={ign ? 'Hide ignored files' : 'Show ignored files: what git ignores (.env, build output, logs), dimmed'} onClick={() => (keep('laki.filesIgnored', !ign), setIgn(!ign))} />}
        <IconButton icon="refresh" title="Refresh" onClick={reload} />
        <IconButton icon="collapse" title="Collapse all" onClick={() => setOpen(new Set())} />
      </div>
      {making && (
        <div className="sp-make">
          <input
            autoFocus
            value={name}
            placeholder={`${making.dir ? 'folder' : 'file'} name, in ${folder || 'the root'}`}
            spellCheck={false}
            onChange={e => (setName(e.target.value), setMakeErr(''))}
            onKeyDown={e => (e.key === 'Enter' ? make() : e.key === 'Escape' && (e.stopPropagation(), setMaking(null)))}
            onBlur={() => !name.trim() && setMaking(null)}
          />
          {makeErr && <div className="warn small">{makeErr}</div>}
        </div>
      )}
      {total !== found.length && <div role="status" className="muted small pad">{found.length} of {total ?? `${found.length}+`}: type more to narrow</div>}
      <div
        className="sp-body sp-tree"
        role="tree"
        aria-label={art ? 'Artifacts' : 'Files'}
        ref={body}
        onFocus={e => (p => p !== undefined && ((focused.current = p), setSel(p)))((e.target as HTMLElement).dataset.path)}
        onBlur={e => (el => requestAnimationFrame(() => el.isConnected && !body.current?.contains(document.activeElement) && (focused.current = '')))(e.target)}
        onKeyDown={e => {
          const p = (e.target as HTMLElement).dataset.path
          const key = !art && api.fileOps && p !== undefined && !e.ctrlKey && !e.altKey && !e.shiftKey && (e.key === 'F2' && !e.metaKey ? () => startRen(p) : e.key === 'Backspace' && e.metaKey ? () => rm(p) : undefined)
          if (key) return e.preventDefault(), e.stopPropagation(), e.repeat ? undefined : key() // held: once, or ⌘⌫ would go on to the folder the focus falls to
          treeKey(e, {
            space: el => (p => (kids.has(p) && !query ? el.click() : (look(p) || (() => go(p)))()))(el.dataset.path!),
            cmdEnter: el => (p => (kids.has(p) && !query ? el.click() : art ? art.open(p) : api.openFile(p)))(el.dataset.path!), // as a double click
          })
        }}
      >
        <ScrollEdge glass />
        {err && <div className="warn small pad">{err}</div>}
        {!d && !err && <Ghosts className="pad" loading={4} />}
        {query
          ? found.map(({ path: f, hits, ign }) => (
              <div key={f} className={`sp-row ${sel === f ? 'sel' : ''} ${ign ? 'ign' : ''}`} data-tip={f} role="treeitem" {...item(f, 1)} onClick={() => go(f)} {...drag(f)} onContextMenu={e => (setSel(f), menu(e, f, false))}>
                <Icon name="file" />
                <span className="sp-name">
                  {[...f.slice(f.lastIndexOf('/') + 1)].map((c, i) => (hits.includes(f.lastIndexOf('/') + 1 + i) ? <b key={i}>{c}</b> : c))} <span className="muted">{parentOf(f)}</span>
                </span>
                {dot(f, false)}
              </div>
            ))
          : rows.map(({ n, depth }) => (
              <div
                key={n.path}
                className={`sp-row ${sel === n.path ? 'sel' : ''} ${n.dir ? '' : `ch-${changed[n.path] ?? ''}`} ${showIgn && isIgn(n.path) ? 'ign' : ''}`}
                style={{ paddingLeft: 8 + depth * 14 }}
                role="treeitem"
                {...item(n.path, depth + 1, n.dir ? open.has(n.path) : undefined)}
                onClick={e => (setSel(n.path), n.dir ? toggle(n.path) : e.detail < 2 && preview(n.path))} // a double click: its second opens the editor
                {...(!n.dir && drag(n.path))}
                onDoubleClick={() => !n.dir && (art ? art.open(n.path) : api.openFile(n.path))}
                onContextMenu={e => (setSel(n.path), menu(e, n.path, n.dir))}
              >
                <span className="sp-chev">{n.dir && <Icon name={open.has(n.path) ? 'chevron' : 'chevronRight'} />}</span>
                {ren?.path === n.path ? (
                  <input
                    className="sp-ren"
                    autoFocus
                    defaultValue={n.name}
                    aria-label={`New name for ${n.name}`}
                    aria-invalid={!!ren.err}
                    data-tip={ren.err}
                    spellCheck={false}
                    onFocus={e => e.currentTarget.setSelectionRange(0, !n.dir && n.name.lastIndexOf('.') > 0 ? n.name.lastIndexOf('.') : n.name.length)}
                    onClick={e => e.stopPropagation()}
                    onDoubleClick={e => e.stopPropagation()}
                    onKeyDown={e => {
                      e.stopPropagation()
                      if (e.nativeEvent.isComposing) return
                      if (e.key === 'Escape') e.currentTarget.value = n.name
                      if (e.key === 'Escape' || e.key === 'Enter') (want.current = n.path), e.currentTarget.blur()
                    }}
                    onBlur={e => ([n.name, ren.tried, ''].includes(e.currentTarget.value.trim()) ? setRen(undefined) : void rename(n.path, e.currentTarget.value))}
                  />
                ) : (
                  <span className="sp-name">{n.name}</span>
                )}
                {ren?.path === n.path && ren.err && <span className="warn small" role="alert">{ren.err}</span>}
                {dot(n.path, n.dir)}
              </div>
            ))}
        {query && !found.length && <div className="muted small pad">No file matches.</div>}
        {art && d && !d.files.length && !query && <div className="muted small pad">Nothing kept yet: its agents save files and links here.</div>}
        {d?.cut && <div className="muted small pad">Showing the first 50,000 files.</div>}
      </div>
    </>
  )
}
