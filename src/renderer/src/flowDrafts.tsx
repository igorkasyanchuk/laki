// a workflow's unsaved edits, by its key (Workflows.tsx keyOf): kept whatever closes the editor (the rail, another page, a
// notification) and past a window reload (U302: keptMap.ts), with the file they were made on, so one that changed since says so
import { useState } from 'react'
import { keptMap } from './keptMap.ts'

type Draft = { text: string; on?: string }
const kept = keptMap<Draft>('laki.flowDrafts', { ok: v => typeof (v as Draft).text === 'string' })
// ponytail: a 32-bit hash of the saved file: a change that collides says nothing, the draft is offered all the same
const mark = (s: string) => String([...s].reduce((h, c) => (Math.imul(h, 31) + c.codePointAt(0)!) | 0, s.length))
export const drafts = {
  has: kept.has,
  delete: kept.delete,
  get: (k: string) => kept.get(k)?.text,
  // the same edits again: as they are, with the file they were made on
  set: (k: string, text: string, file?: string) => void (kept.get(k)?.text !== text && kept.set(k, { text, ...(file !== undefined && { on: mark(file) }) })),
}
// the edits an earlier window left (none: this one's, or the file's own text)
const flowBack = (k: string, file: string) => (d => (d && kept.back(k) && d.text !== file ? { text: d.text, changed: d.on !== undefined && d.on !== mark(file) } : undefined))(kept.get(k))
// the line over them as the editor opens, till the first edit, Discard or save
export function Restored({ id, file, text, onDiscard }: { id: string; file: string; text: string; onDiscard: () => void }) {
  const [back] = useState(() => flowBack(id, file))
  if (back?.text !== text || text === file) return null
  return (
    <span className="wf-agent" role="status">
      Restored what you hadn’t saved{back.changed ? '; the file has changed since' : ''}.{' '}
      <button type="button" className="link" onClick={onDiscard}>
        Discard
      </button>
    </span>
  )
}
