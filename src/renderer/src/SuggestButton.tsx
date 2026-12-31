// F265: Suggest, in a comment's box on the diff (Diff.tsx CommentBox): GitHub's suggestion block with the lines the comment is
// on, after what's typed, its code selected; ⌘Z takes it back (execCommand: the box's own undo). Off with why on lines it can't be for
import type { RefObject } from 'react'
import { suggestionFor, suggestLines } from './suggest'
import type { DiffLine } from './Diff'
import { suggestionOf } from './text'

export default function SuggestButton({ diff, line, from, text, box }: { diff: DiffLine[]; line: DiffLine; from?: number; text: string; box: RefObject<HTMLTextAreaElement | null> }) {
  const s = suggestLines(diff, line, from)
  const no = 'no' in s ? s.no : suggestionOf(text) ? 'It has a suggestion already' : undefined
  const put = () => {
    const el = box.current
    if (!el || !('lines' in s)) return
    el.focus()
    const typed = el.value.trimEnd()
    el.setSelectionRange(typed.length, el.value.length)
    const b = suggestionFor(s.lines)
    document.execCommand('insertText', false, `${typed ? '\n\n' : ''}${b}`)
    const start = el.value.length - b.length + b.indexOf('\n') + 1
    el.setSelectionRange(start, start + s.lines.join('\n').length)
  }
  return (
    <button type="button" className="link small" aria-disabled={!!no || undefined} data-tip={no ?? 'A suggestion: change these lines here, and the author takes it with a click on GitHub'} onMouseDown={e => e.preventDefault()} onClick={() => !no && put()}>
      Suggest
    </button>
  )
}
