// U101: notes not sent yet on a PDF (PdfView), a picture or a video (MediaNotes), kept as the file, its tab or its
// workspace is switched and shown again: by workspace, where the file is (its artifacts or the workspace) and path, as two
// workspaces may have a file of the same path
// U302: past a window reload too (keptMap.ts)
import { keptMap } from './keptMap.ts'

export type NotesKept<M> = { marks: M[]; draft: M | null }
const kept = keptMap<NotesKept<{ note: string }>>('laki.noteDrafts', { ok: v => Array.isArray((v as NotesKept<unknown>).marks) })
export const noteKey = (ws: string, here: 'storage' | 'workspace', path: string) => [ws, here, path].join('\0')
export const notesOf = <M extends { note: string }>(key: string): NotesKept<M> => (kept.get(key) as unknown as NotesKept<M> | undefined) ?? { marks: [], draft: null }
// as they are now; none, or only a mark with nothing written: the entry goes
export function notesKeep<M extends { note: string }>(key: string, n: NotesKept<M>) {
  const draft = n.draft?.note.trim() ? n.draft : null
  if (n.marks.length || draft) kept.set(key, { marks: n.marks, draft })
  else kept.delete(key)
}
export const notesDrop = (key: string) => void kept.delete(key)
// a PDF that changed and has fewer pages now: only the notes on pages it still has
export const onPages = <M extends { page: number; note: string }>(n: NotesKept<M>, pages: number): NotesKept<M> => ({ marks: n.marks.filter(m => m.page <= pages), draft: n.draft && n.draft.page <= pages ? n.draft : null })
