import { secretsIn } from './secrets.ts'
// U18: your prompts' history (core.ts promptKeep, <data>/prompts.json; ↑ in an empty box: PromptInput.tsx
// usePromptHistory), pure: a record with where it went (an older file's { text, at, ws? } reads as it is), the same
// prompt once (its words, any spacing or case: the newest text, the metadata merged), a bare ack or two letters never
// kept, and the ones for a box's scope (this chat, bot or workspace; its project; all)
export type PromptRec = { text: string; at: number; ws?: string; project?: string; chat?: string; bot?: string; label?: string }
export type PromptCtx = Omit<PromptRec, 'text' | 'at'>
export type PromptScope = { chat?: string; bot?: string; ws?: string; project?: string }
export type PromptMode = 'here' | 'project' | 'all'

export const promptNorm = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase()
// what you typed of a message as sent: without the context Laki put after it (a bot's chat's and Laki AI's Mentioned:
// block, the Reader's [Laki workspace @id: …] lines), which a send adds again (an Edit's, a history pick's)
export const typedOf = (text: string) => splitReply(text)[1].replace(/\n\nMentioned:\n[\s\S]*$/, '').replace(/(\n\n\[Laki (?:workspace|project) @[^\n]*\])(\n\[Laki (?:workspace|project) @[^\n]*\])*$/, '')
// Reply on one message of a Reader's chat: what's typed goes under a quote naming that message, and the draft is kept as it
// would go, so the quote stays with it over a restart, a new session or ⇧⌘T; the box shows the quote as a strip over it
const REPLY = /^Replying to (?:your|my) earlier message:\n((?:>[^\n]*(?:\n|$))+)\n?/
export const withReply = (re: string, text: string) => [re, text].filter(Boolean).join('\n\n')
export const splitReply = (text: string): [re: string, words: string] => (m => (m ? [m[0].trimEnd(), text.slice(m[0].length)] : ['', text]))(REPLY.exec(text))
export const replySays = (re: string) => (REPLY.exec(re)?.[1] ?? '').replace(/^> ?/gm, '').trim() // the quoted words
// one word that only says go on (English, Ukrainian, Russian), its trailing marks aside
const ACKS = new Set('ok okay k kk yes yep yeah yup no nope y n done go thanks thx ty sure так ні ок окей добре гаразд дякую далі да нет ладно хорошо спасибо дальше давай угу ага'.split(' '))
export const promptNoise = (text: string) => (w => w.length <= 2 || ACKS.has(w))(promptNorm(text).normalize('NFKC').replace(/[\s.!?,;:…)]+$/u, ''))

// a Laki AI chat's ask, where it went: Laki AI's own ('ai'), an extension's studio, a spec's or a brainstorm's (its project)
export const chatCtx = (chat = ''): PromptCtx =>
  !chat ? { chat: 'ai', label: 'Laki AI' } : chat.startsWith('widget:') ? { chat, label: 'Extension studio' } : (m => (m ? { chat, project: m[1], label: m[2] === 'spec' ? 'Spec' : 'Brainstorm' } : { chat }))(/^plan:([\w.-]+)\/(spec|brainstorm)\//.exec(chat))

// S90: as prompts.json keeps it: each secret the finder knows (secrets.ts secretsIn: its value alone, a URL's password not
// its user or host) masked; the agent got what you typed. Before promptAdd: two that differ by the secret are one
export const maskPrompt = (text: string) => secretsIn(text).reduceRight((t, s) => `${t.slice(0, s.start)}••••${t.slice(s.end)}`, text)

// it at the end (newest last), an older copy of it gone (its metadata merged, its label not), at most max
export function promptAdd(list: PromptRec[], rec: PromptRec, max: number): PromptRec[] {
  const k = promptNorm(rec.text)
  const { label: _, ...old } = list.find(x => promptNorm(x.text) === k) ?? {} // where it went now: an old label never names it
  return [...list.filter(x => promptNorm(x.text) !== k), { ...old, ...rec }].slice(-max)
}

// a box's (newest first in, newest first out): here, its chat's (else its bot's, else its workspace's); project, its
// project's; all, every one
export function promptsIn(list: PromptRec[], scope: PromptScope, mode: PromptMode): PromptRec[] {
  if (mode === 'all') return list
  if (mode === 'project') return scope.project ? list.filter(x => x.project === scope.project) : []
  return list.filter(x => (scope.chat ? x.chat === scope.chat : scope.bot ? x.bot === scope.bot : !!scope.ws && x.ws === scope.ws))
}
// a box's modes, the one it opens on first: its own if it has one, its project's, all (an empty one gives way to the next)
export const promptModes = (scope: PromptScope): PromptMode[] => [...(scope.chat || scope.bot || scope.ws ? (['here'] as const) : []), ...(scope.project ? (['project'] as const) : []), 'all']
// here's, with the thread's own messages you sent (newest first) that the file doesn't have yet (sent before U18)
export function withRecent(here: PromptRec[], recent: { text: string; at: number }[]): PromptRec[] {
  const seen = new Set(here.map(x => promptNorm(x.text)))
  const more = recent.map(r => ({ text: maskPrompt(typedOf(r.text)), at: r.at })).filter(r => !promptNoise(r.text) && !seen.has(promptNorm(r.text)) && (seen.add(promptNorm(r.text)), true)) // as the file keeps them
  return [...here, ...more].sort((a, b) => b.at - a.at)
}
