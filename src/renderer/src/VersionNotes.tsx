// F275: Settings › Release notes: the newest versions, each its own Markdown, older ones at a click: over a hundred at
// once is half a megabyte of page. Nothing opens it at a version, so it always starts at the newest
import { useMemo, useState } from 'react'
import { notesParts } from '../../shared/update'
import { Markdown } from './MarkdownView'

const [FIRST, MORE] = [5, 20]
export function VersionNotes({ md, version }: { md: string; version: string }) {
  const parts = useMemo(() => notesParts(md), [md])
  const [n, setN] = useState(FIRST)
  const older = parts.length - n
  return (
    <>
      {parts.slice(0, n).map(p => <Markdown key={p.slice(0, p.indexOf('\n'))} src={p.replace(/^## Next$/m, `## New since ${version}`)} />)}
      {older > 0 && (
        <button type="button" className="ghost small notes-older" onClick={() => setN(n + MORE)}>
          Show older · {older}
        </button>
      )}
    </>
  )
}
