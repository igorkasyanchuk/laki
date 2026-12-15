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

// U35: the Laki AI boxes' own drafts (PromptInput.tsx useDraft: by chat, this window's storage, no daemon's), for ⌘K's
// Drafts: the bots' ("bot:<id>", a thread's "bot:<id>:<thread>") and Laki AI's own ("ai:"); a removed bot's, a spec's
// or an extension's chat: none. A picture with no words counts too
export type ChatDraft = { text: string; images?: string[] }
export type ChatDraftRow = { key: string; label: string; text: string; images: number; bot?: string; thread?: string }
export const chatDraftRows = (all: Record<string, ChatDraft>, bots: { id: string; name: string; threads?: { id: string; title: string }[] }[], ai: boolean): ChatDraftRow[] =>
  Object.entries(all).flatMap(([key, d]) => {
    const row = { key, text: String(d?.text ?? ''), images: d?.images?.length ?? 0 }
    if (!row.text.trim() && !row.images) return []
    if (key === 'ai:') return ai ? [{ ...row, label: 'Laki AI' }] : []
    const [, id, thread] = /^bot:([^:]+)(?::(.+))?$/.exec(key) ?? []
    const b = bots.find(x => x.id === id)
    const t = b && thread ? b.threads?.find(x => x.id === thread) : undefined
    return b && (!thread || t) ? [{ ...row, label: `Bot · ${b.name}${t ? ` › ${t.title}` : ''}`, bot: b.id, ...(t && { thread: t.id }) }] : []
  })
