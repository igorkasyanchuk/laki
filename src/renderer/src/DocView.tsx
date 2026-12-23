// C24: a Word document's text (fileRead's doc, daemon/doc.ts): its headings, paragraphs, lists and tables, each drawn as
// text (React's: markup in it is letters). Its own chunk; its look is Markdown's (.md), doc.css the rest
import { Fragment, type ReactNode } from 'react'
import type { Doc, DocBlock } from '../../daemon/doc'
import type { List } from '../../shared/docList'
import { listsOf } from '../../shared/docList'
import './doc.css'

const headed = (b?: DocBlock) => b?.k === 'row' && !!b.head
const TYPE = { bullet: undefined, decimal: '1', letter: 'a', roman: 'i' } as const
// a run of items: lists in lists, each numbered as the document has it
const lists = (all: List[], above = -1): ReactNode =>
  all.map((l, i) => {
    const items = l.items.map((x, j) => <li key={j}>{x.t}{lists(x.in, l.depth)}</li>)
    const style = l.depth > above + 1 ? { marginLeft: `${(l.depth - above - 1) * 1.5}em` } : undefined // a level the text skips
    const type = TYPE[l.kind]
    return type ? <ol key={i} type={l.up ? (type.toUpperCase() as 'A' | 'I') : type} start={l.start} style={style}>{items}</ol> : <ul key={i} style={style}>{items}</ul>
  })

export default function DocView({ doc, onOpen }: { doc: Doc; onOpen?: () => void /* in its app */ }) {
  const out: ReactNode[] = []
  for (let i = 0; i < doc.blocks.length; ) {
    const b = doc.blocks[i]
    // a run of items is its lists, a run of rows one table, up to the next one's header
    const same: DocBlock[] = []
    for (; i < doc.blocks.length && doc.blocks[i].k === b.k && (!same.length || b.k === 'li' || (b.k === 'row' && !(headed(doc.blocks[i]) && !headed(same.at(-1))))); i++) same.push(doc.blocks[i])
    if (b.k === 'h') out.push(((H: 'h1') => <H key={i}>{b.t}</H>)(`h${b.n ?? 1}` as 'h1'))
    else if (b.k === 'li') out.push(<Fragment key={i}>{lists(listsOf(same.filter(x => x.k === 'li')))}</Fragment>)
    else if (b.k === 'row') out.push(<table key={i}><tbody>{same.map((x, j) => x.k === 'row' && <tr key={j}>{x.cells.map((c, k) => (x.head ? <th key={k}>{c}</th> : <td key={k}>{c}</td>))}</tr>)}</tbody></table>)
    else out.push(<p key={i}>{b.t}</p>)
  }
  return (
    <div className="md doc-text">
      {out.length ? out : <p className="muted">No text in it.</p>}
      {doc.cut && <p className="muted small">Showing the start of the document. {onOpen ? <button type="button" className="link small" onClick={onOpen}>Open it in its app</button> : 'Open it in its app'} for the rest.</p>}
    </div>
  )
}
