// #3: a Markdown file's diff as the page reads (Changes, the Review tab): its blocks rendered, the added ones green, the
// gone ones red, a changed one as its sentence with the words gone and come marked (shared/mdDiff.ts). The file is read
// (the worktree's, or the PR head's) and the one before is it with the diff undone. A changed block takes a comment on
// its first changed line, and the comments on its lines show under it. Rendered or not: per file type, remembered.
// ponytail: a changed block's sentence is plain text (its bold, links and code as words); ⌘F finds the code lines
import { Fragment, type HTMLAttributes, type ReactNode, useEffect, useMemo, useState } from 'react'
import { cellText, inline } from '../../shared/markdown'
import { type MdBlock, mdDiff, oldOf, wordOps } from '../../shared/mdDiff'
import { type DiffLine, DiffRows, type FileDiff, localStore } from './Diff'
import { Markdown } from './MarkdownView'
import type { FileContent } from './SidePanel'
import { IconButton } from './ui'

export const MD_FILE = /\.(md|markdown|mdx)$/i
const extOf = (p: string) => p.slice(p.lastIndexOf('.') + 1).toLowerCase()
const subs = new Set<() => void>()
// rendered or not, per file type (laki.diffRendered.<ext>), one choice for every diff on screen
export function useRendered() {
  const [, tick] = useState(0)
  useEffect(() => {
    const f = () => tick(n => n + 1)
    subs.add(f)
    return () => void subs.delete(f)
  }, [])
  return {
    on: (p: string) => MD_FILE.test(p) && localStore(`laki.diffRendered.${extOf(p)}`) === 'on',
    set: (p: string, on: boolean) => (localStore(`laki.diffRendered.${extOf(p)}`, on ? 'on' : 'off'), subs.forEach(f => f())),
  }
}
export function RenderedToggle({ path, r }: { path: string; r: ReturnType<typeof useRendered> }) {
  if (!MD_FILE.test(path)) return null
  const on = r.on(path)
  return <IconButton icon={on ? 'code' : 'eye'} on={on} title={on ? 'Code: the diff by lines' : 'Rendered: the page as it reads, the changes marked'} onClick={e => (e.stopPropagation(), r.set(path, !on))} />
}

// a changed block's text as it reads: its marker (#, -, 1., >) off, its inline Markdown as plain words
const plain = (b: MdBlock) => cellText(inline(b.text.split('\n').map(l => l.replace(/^ {0,3}(#{1,6}\s*|>\s?)|^\s*([-*+]|\d{1,9}[.)])\s+(\[[ xX]\]\s+)?/, '')).join(' ')))
function Changed({ a, b }: { a: MdBlock; b: MdBlock }) {
  const ops = wordOps(plain(a), plain(b))
  if (!ops)
    return (
      <>
        <div className="mdd-b mdd-del"><Markdown src={a.text} /></div>
        <div className="mdd-b mdd-add"><Markdown src={b.text} /></div>
      </>
    )
  const words = ops.map(([t, k], i) => (k ? <mark key={i} className={k > 0 ? 'wd wd-add' : 'wd wd-del'}>{t}</mark> : t))
  const h = b.text.match(/^ {0,3}(#{1,6})/)?.[1].length
  const n = b.text.match(/^\s*(\d{1,9})[.)]/)?.[1]
  return (
    <div className="md">
      {h ? (H => <H>{words}</H>)(`h${h}` as 'h1')
        : b.kind === 'li' ? (n ? <ol start={Number(n)}><li>{words}</li></ol> : <ul><li>{words}</li></ul>)
        : b.kind === 'quote' ? <blockquote><p>{words}</p></blockquote>
        : <p>{words}</p>}
    </div>
  )
}

export function MdDiff({ path, fd, read, gone, row, after }: { path: string; fd: FileDiff; read: (p: string) => Promise<FileContent>; gone?: boolean; row: (l: DiffLine) => HTMLAttributes<HTMLDivElement>; after: (l: DiffLine) => ReactNode }) {
  const [got, setGot] = useState<{ path: string; text?: string; err?: string }>()
  useEffect(() => {
    let live = true
    if (gone) return setGot({ path, text: '' })
    read(path).then(
      fc => live && setGot(fc.text === undefined || fc.lossy || fc.cut ? { path, err: fc.text === undefined ? 'not a text file' : fc.cut ? 'the file is over 512 KB' : 'not UTF-8 text' } : { path, text: fc.text }),
      (e: Error) => live && setGot({ path, err: String(e?.message ?? e) }),
    )
    return () => void (live = false)
  }, [path, fd, gone])
  const ops = useMemo(() => {
    if (got?.path !== path || got.text === undefined || fd.cut) return
    const before = oldOf(got.text, fd.lines)
    return before === undefined ? ('moved' as const) : mdDiff(before, got.text)
  }, [got, fd, path])
  // the diff's lines by number (the new side's; a gone line by its old one): a block's comments and its line to take one
  const at = useMemo(() => {
    const neu = new Map<number, DiffLine>()
    const old = new Map<number, DiffLine>()
    for (const l of fd.lines) if (!l.text.startsWith('@@')) l.new !== undefined ? neu.set(l.new, l) : l.old !== undefined && old.set(l.old, l)
    return { neu, old }
  }, [fd])
  const note = (s: string) => <div className="mdd-note muted small">{s}</div>
  if (fd.cut) return note('Too long to show rendered: its diff is cut. The code button shows it by lines.')
  if (got?.path === path && got.err) return note(`Can't show it rendered: ${got.err}`)
  if (ops === 'moved') return note('The file changed since this diff: refresh it, or see it by lines.')
  if (!ops) return note('Reading…')
  // a block's diff lines (own), and those since the block before (gap: a blank line's; their comments go between the
  // two); ops go in the file's order on both sides
  let lastOld = 0
  let lastNew = 0
  const linesOf = (a?: MdBlock, b?: MdBlock, end = false) => {
    const own: DiffLine[] = []
    const gap: DiffLine[] = []
    const take = (m: Map<number, DiffLine>, from: number, last: number, to: number) => {
      for (let n = from; n <= to; n++) (l => l && (n < last ? gap : own).push(l))(m.get(n))
    }
    if (a || end) (take(at.old, lastOld + 1, a?.from ?? Infinity, a?.to ?? top(at.old)), (lastOld = a?.to ?? lastOld))
    if (b || end) (take(at.neu, lastNew + 1, b?.from ?? Infinity, b?.to ?? top(at.neu)), (lastNew = b?.to ?? lastNew))
    return { own, gap }
  }
  const top = (m: Map<number, DiffLine>) => [...m.keys()].reduce((x, y) => Math.max(x, y), 0)
  const notesOf = (lines: DiffLine[]) => lines.map((l, j) => <Fragment key={j}>{after(l)}</Fragment>)
  return (
    <div className="mdd">
      {ops.map((o, i) => {
        const { own, gap } = linesOf(o.a, o.b)
        const take = own.find(l => !l.ctx && /^[+-]/.test(l.text))
        const notes = notesOf(own)
        if (o.op === 'same') return <Fragment key={i}>{notesOf(gap)}<div className="mdd-b"><Markdown src={o.b!.text} /></div>{notes}</Fragment>
        return (
          <Fragment key={i}>
            {notesOf(gap)}
            <div className={`mdd-b mdd-${o.op}`} {...(take && row(take))} data-tip={take ? 'A click comments on its line' : undefined}>
              {o.op === 'chg' ? <Changed a={o.a!} b={o.b!} /> : <Markdown src={(o.b ?? o.a)!.text} />}
            </div>
            {notes}
          </Fragment>
        )
      })}
      {notesOf(linesOf(undefined, undefined, true).gap) /* the comments on the lines after the last block */}
    </div>
  )
}
// DiffRows, or with md (a Markdown file, Rendered on) the page as it reads
export function DiffOrMd({ md, ...p }: Parameters<typeof DiffRows>[0] & { md?: { path: string; read: (p: string) => Promise<FileContent>; gone?: boolean } }) {
  return md ? <MdDiff {...md} fd={p.fd} row={p.row} after={p.after ?? (() => null)} /> : <DiffRows {...p} />
}
