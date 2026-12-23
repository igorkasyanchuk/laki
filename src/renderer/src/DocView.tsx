// C24: a Word document's text (fileRead's doc, daemon/doc.ts): its headings, paragraphs, lists and tables, each drawn as
// text (React's: markup in it is letters). Its own chunk; its look is Markdown's (.md), doc.css the rest
import type { ReactNode } from 'react'
import type { Doc, DocBlock } from '../../daemon/doc'
import './doc.css'

export default function DocView({ doc, onOpen }: { doc: Doc; onOpen?: () => void /* in its app */ }) {
  const out: ReactNode[] = []
  for (let i = 0; i < doc.blocks.length; ) {
    const b = doc.blocks[i]
    // a run of items is one list, a run of rows one table
    const same: DocBlock[] = []
    for (; i < doc.blocks.length && doc.blocks[i].k === b.k && (!same.length || b.k === 'li' || b.k === 'row'); i++) same.push(doc.blocks[i])
    if (b.k === 'h') out.push(((H: 'h1') => <H key={i}>{b.t}</H>)(`h${b.n ?? 1}` as 'h1'))
    else if (b.k === 'li') out.push(<ul key={i}>{same.map((x, j) => x.k === 'li' && <li key={j} style={x.n ? { marginLeft: `${x.n * 1.5}em` } : undefined}>{x.t}</li>)}</ul>)
    else if (b.k === 'row') out.push(<table key={i}><tbody>{same.map((x, j) => x.k === 'row' && <tr key={j}>{x.cells.map((c, k) => <td key={k}>{c}</td>)}</tr>)}</tbody></table>)
    else out.push(<p key={i}>{b.t}</p>)
  }
  return (
    <div className="md doc-text">
      {out.length ? out : <p className="muted">No text in it.</p>}
      {doc.cut && <p className="muted small">Showing the start of the document. {onOpen ? <button type="button" className="link small" onClick={onOpen}>Open it in its app</button> : 'Open it in its app'} for the rest.</p>}
    </div>
  )
}
