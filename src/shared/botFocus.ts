// A107: what a bot's chat works on now (Bot.focus, a side thread's own): one target (a page, a file, a spec, a
// workspace, a PR) and what the user asked for in it, each open, done (with words seen in the result) or missing. Pure:
// test/bot-focus.test.ts; daemon/botFocus.ts keeps it
import type { Bot, BotFocus } from './types.ts'
import { fenced } from './fence.ts'

export const FOCUS_ITEMS = 30
export const FOCUS_KINDS = ['link', 'file', 'spec', 'workspace', 'pr'] as const
export const focusOf = (b: Bot, thread?: string): BotFocus | undefined => (thread ? b.threads?.find(t => t.id === thread) : b)?.focus
export const focusDone = (f: BotFocus) => f.items.filter(i => i.state === 'done').length

// a link as it may be kept: who it signs in as (its user info), and what looks like a token in its query or hash, left out.
// Which page it is stays, however long (?id=, ?pageId=, Notion's ?p= and ?v=), and an issue's ?key=SHOP-12
const SIGNED = /(^|[_-])(token|apikey|sig|signature|secret|auth|pass|password|code|session|jwt)([_-]|$)/i
const KEY = /(^|[_-])key([_-]|$)/i
const PAGE = /(^|[_-])(id|p|v)$/i
const ISSUE = /^[a-z][a-z0-9_]*-\d+$/i
export function cleanLink(raw: string) {
  const u = new URL(raw)
  if (!/^https?:$/.test(u.protocol)) throw new Error('a link: http or https')
  u.username = u.password = ''
  for (const [key, v] of [...u.searchParams]) {
    const k = key.replace(/([a-z])(?=[A-Z])/g, '$1_') // sessionId as session_id
    if (SIGNED.test(k) || (KEY.test(k) ? !ISSUE.test(v) : !PAGE.test(k) && /^(?=.*\d)(?=.*[a-z])[\w.~+/=-]{24,}$/i.test(v))) u.searchParams.delete(key)
  }
  if (u.hash.includes('=')) u.hash = ''
  return u.href
}

// a short message that goes on with what's being worked on ("add one more", "also…", "і ще…").
// ponytail: cue words in English, Ukrainian and Russian; one in another language is the model's to place, which has the focus
const CUE = /^(?:(?:and|ok|okay|so|then|please|і|й|та|а|ну|и|будь ласка|пожалуйста)[,\s]+)*(?:add|also|another|one more|plus|append|include|that one|the (?:second|third|last|next) one|same (?:there|page|one)|ще|також|теж|додай|допиши|туди|ещё|еще|также|тоже|добавь)(?!\p{L})/iu
export const followUp = (text: string) => (s => s.length <= 160 && !s.includes('\n') && CUE.test(s))(text.trim())
// one that asks for one more thing, not about one
export const addsItem = (text: string) => followUp(text) && !/\?\s*$/.test(text)

const plain = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `
// the words quoted are in what was read, whatever marks and tags are between them
export const quotedIn = (proof: string, text: string) => plain(proof).trim().length >= 3 && [text, text.replace(/<[^<>]*>/g, ' ')].some(t => plain(t).includes(plain(proof)))
// a message that names it: its address, or its title's words
export const namesFocus = (text: string, f: BotFocus) => text.includes(f.ref) || (f.kind === 'pr' && (n => !!n && new RegExp(`#${n}\\b`).test(text))(/\/(\d+)\/?$/.exec(f.ref)?.[1])) || (plain(f.title).trim().length >= 4 && plain(text).includes(plain(f.title)))

// what's against a Done: its items not checked, by name
export function focusFact(f?: BotFocus): string | undefined {
  const left = f?.items.filter(i => i.state !== 'done') ?? []
  if (!f || !left.length) return
  const names = `${left.slice(0, 3).map(i => i.text.slice(0, 60)).join('; ')}${left.length > 3 ? `; ${left.length - 3} more` : ''}`
  return `${left.length} of ${f.items.length} items ${left.every(i => i.state === 'missing') ? 'missing' : 'not checked'} (${names})`
}
// what an agent is given with it: the address and all that's left, numbered
export const focusBrief = (f: BotFocus) => (l => `Work on: ${f.title} (${f.ref})${l.length ? `\nEvery one of these:\n${l.map((i, n) => `${n + 1}. ${i.text}`).join('\n')}` : ''}\nEnd your answer with the final link or path.`)(f.items.filter(i => i.state !== 'done'))
// the prompt's part (bots.ts botSystem): the target now and how to keep it
export const focusSays = (f: BotFocus | undefined, never?: boolean) => `What this chat works on (laki_bot_focus): when the user names a page, file, spec, workspace or PR to keep working on, set it, each thing they ask for in it an item. A short follow-up (add one more, also, that one) goes on with it. ${never ? 'Two that fit: take the likeliest and name it.' : 'Ask only when two fit and a wrong pick would matter.'} A new subject: set that and say so in a few words. An agent's prompt for it has its brief (the tool gives it). Before Done: open the result yourself and mark each item done with words you see there; an agent's word is no proof. Send its agent what's missing, twice at most, then say what is; one you can't open is not checked. The Done: line has the link or path and the count.${
  f ? `\nNow (data):\n${fenced(`${f.title} (${f.kind}): ${f.ref}\n${focusDone(f)} of ${f.items.length} done${f.items.filter(i => i.state !== 'done').map(i => `\n- [${i.id}] ${i.text}${i.state === 'missing' ? ' (missing)' : ''}`).join('')}`)}` : ''}`
