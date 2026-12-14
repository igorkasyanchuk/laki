// The Reader's box, per tab (Reader.tsx): what's typed and not sent, here at once (a switch of tabs), in the daemon a
// moment after you stop typing (tabDraft). Its attached files and pictures are paths in that text, so they go with it
type Save = (tab: string, text?: string) => Promise<unknown>
export const drafts = new Map<string, string>()
export const draftsDue = new Map<string, { at: ReturnType<typeof setTimeout>; go: () => Promise<unknown> }>()
export function keepDraft(id: string, text: string, save: Save) {
  drafts.set(id, text)
  clearTimeout(draftsDue.get(id)?.at)
  const go = () => (draftsDue.delete(id), save(id, text).catch(() => {}))
  draftsDue.set(id, { at: setTimeout(go, 600), go })
}
// now, not in a moment: a tab about to close keeps what was just typed (the daemon moves its draft to ⇧⌘T's list)
export function flushDraft(id: string) {
  const due = draftsDue.get(id)
  if (!due) return
  clearTimeout(due.at)
  return due.go()
}
// New session and Trim and fork (App.tsx): what's typed in the old tab's box goes to the new tab's, once, and the old
// one's is emptied (its Reader hears laki-draft-carried); a new tab with a draft of its own keeps it, and nothing moves
export function carryDraft(from: string, to: string, save: Save) {
  const text = drafts.get(from)
  if (!text?.trim() || drafts.get(to)?.trim()) return false
  clearTimeout(draftsDue.get(from)?.at)
  draftsDue.delete(from)
  drafts.delete(from)
  drafts.set(to, text)
  void Promise.all([save(from, ''), save(to, text)]).catch(() => {}) // background: the boxes have it now, and the next keystroke saves again
  globalThis.dispatchEvent?.(new CustomEvent('laki-draft-carried', { detail: { from, to, text } })) // both boxes, if drawn already
  return true
}
// gone from the daemon (⌘K's Drafts sent or deleted it): this window's copy too, and its box if drawn (as carryDraft's from)
export function dropDraft(id: string) {
  clearTimeout(draftsDue.get(id)?.at)
  draftsDue.delete(id)
  drafts.delete(id)
  globalThis.dispatchEvent?.(new CustomEvent('laki-draft-carried', { detail: { from: id, to: '', text: '' } }))
}
