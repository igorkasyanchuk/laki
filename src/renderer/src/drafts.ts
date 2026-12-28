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
// F38: a picture for a tab's box (Draw and reply): its Reader takes it, drawn already or as it opens
const pics = new Map<string, { path: string; url?: string }[]>()
export function giveDraftPic(id: string, pic: { path: string; url?: string }) {
  pics.set(id, [...(pics.get(id) ?? []), pic])
  globalThis.dispatchEvent?.(new CustomEvent('laki-draft-pic', { detail: id }))
}
export const takeDraftPics = (id: string) => ((l = pics.get(id) ?? []) => (pics.delete(id), l))()
// gone from the daemon (⌘K's Drafts sent or deleted it): this window's copy too, and its box if drawn (as carryDraft's from)
export function dropDraft(id: string) {
  clearTimeout(draftsDue.get(id)?.at)
  draftsDue.delete(id)
  drafts.delete(id)
  globalThis.dispatchEvent?.(new CustomEvent('laki-draft-carried', { detail: { from: id, to: '', text: '' } }))
}

// U40: a deleted draft as Undo puts it back: a tab's (its id) or a chat's (its key, with its pictures' paths), each where
// it was, never over what's been typed there since. Gives how many stayed out (that, or their tab gone)
export type Kept = { key: string; chat?: true; text: string; images?: string[] }
export async function putBack(was: Kept[], box: { taken: (d: Kept) => Promise<boolean>; put: (d: Kept) => Promise<unknown> }) {
  let left = 0
  for (const d of was)
    try {
      if (await box.taken(d)) left++
      else await box.put(d)
    } catch {
      left++
    }
  return left
}
// F44: text added to a tab's draft (this window's copy, else the daemon's), after a blank line when it holds some: kept
// now, and its box if drawn takes the whole (put: over what it shows, which is that same draft)
export async function draftAppend(id: string, text: string, save: (tab: string, text?: string) => Promise<unknown>) {
  const was = drafts.get(id) ?? ((await save(id)) as { text?: string } | undefined)?.text ?? ''
  const whole = was.trim() ? `${was.replace(/\s+$/, '')}\n\n${text}` : text
  clearTimeout(draftsDue.get(id)?.at)
  draftsDue.delete(id)
  drafts.set(id, whole)
  await save(id, whole)
  globalThis.dispatchEvent?.(new CustomEvent('laki-draft-carried', { detail: { from: '', to: id, text: whole, put: true } }))
  return whole
}
// U347: words put in a tab's box, not sent (an extension's insert, a quoted reply), where the user sees it: its Reader's
// draft while that's shown, never its terminal behind it; else typed at its prompt, but not into the menu of its question
export async function insertInto(t: { id: string; name: string; status?: string }, text: string, to: { reader: boolean; save: (tab: string, text?: string) => Promise<unknown>; send: (p: { target: string; text: string; enter: false }) => Promise<unknown> }): Promise<'draft' | 'typed'> {
  if (to.reader) return await draftAppend(t.id, text, to.save), 'draft'
  if (t.status === 'waiting') throw new Error(`${t.name} asks you something: answer it first, or the words would go into its menu`)
  await to.send({ target: t.id, text, enter: false })
  return 'typed'
}
// a tab's, in this window's box too, if drawn (as carryDraft's to)
export function setDraft(id: string, text: string) {
  drafts.set(id, text)
  globalThis.dispatchEvent?.(new CustomEvent('laki-draft-carried', { detail: { from: '', to: id, text } }))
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

// refused before it asked (bots.ts botMay, ai.ts aiAsk): the text back in the box; any other failure its chat says
export const REFUSED = /^(a secret in it|Bots are off|Laki AI is off|Laki AI is busy|Today's spend cap|Laki AI works in|ask something|the AI is still|no OpenRouter API key|not connected|no bot |no such thread|\d+ messages wait already)|( is at work in its| is off: turn it on| a (day|month)( \(.*\))?: more (tomorrow|next month))/
