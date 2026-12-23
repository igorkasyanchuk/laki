// Spoken answers (Settings › Voice › Speak Laki AI's answers, voice.speak 'short'): what the talk pill reads out of Laki
// AI's answer to a question you asked by the talk key: its first two sentences of plain prose, no code, Markdown, paths,
// URLs or anything secrets.ts' shapes flag, 240 characters at most (cut at a sentence's or a word's end). langOf: the
// answer's language by its script, for a voice that speaks it (the user's languages first). Pure: test/speak.test.ts
import type { RiskLine } from './walk.ts'
import { SECRETS } from './secrets.ts'

export const SPEAK_MAX = 240
// o.code 'summary' (Q15: What Conversation reads' Code and paths): a code block said as one, short inline code read, a
// path as its file's name; o.sentences: how many (Infinity: all, to max)
export function speakable(text: string, max = SPEAK_MAX, o: { code?: 'summary' | 'skip'; sentences?: number } = {}): string {
  const sum = o.code === 'summary'
  let t = text.replace(/(```|~~~)[\s\S]*?(\1|$)/g, sum ? ' (a code block) ' : ' ') // code blocks, an unclosed one to the end
  for (const [re] of SECRETS) t = t.replace(re, ' ') // never read out, not even as a mask
  t = t
    .replace(/`([^`\n]*)`/g, (_, c: string) => (sum ? ` ${c.length <= 30 && !/[/\\$|;&<>]/.test(c) ? c : 'some code'} ` : ' ')) // inline code
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ') // pictures
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // a link: its words
    .replace(/<?\b(?:https?|ftp|file):\/\/[^\s>)\]]+>?/gi, ' ') // URLs
    .replace(/(^|[\s(])(?:~|\.{1,2})?\/[\w.@-]+(?:\/[\w.@-]*)*/g, (m, pre: string) => `${pre}${sum ? baseOf(m) : ''} `) // absolute and ~ paths
    .replace(/(^|[\s(])[\w.-]+(?:\/[\w.-]+)+\.\w+/g, (m, pre: string) => `${pre}${sum ? baseOf(m) : ''} `) // relative paths with a file's name (src/app.ts)
    .replace(/^\s{0,3}(?:#{1,6}|>|[-*+]|\d+[.)])\s+/gm, '') // heads, quotes, list marks
    .replace(/^\s*(?:[-*_]\s*){3,}$/gm, ' ') // rules
    .replace(/(\*\*|~~|\*)(?=\S)([^\n]*?\S)\1/g, '$2') // emphasis: its words
    .replace(/(?<!\w)(__|_)(?=\S)([^\n]*?\S)\1(?!\w)/g, '$2') // _ only at a word's edge: snake_case stays a word (its _ a space below)
    .replace(/[|#*_~<>]/g, ' ') // what's left of tables and marks
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim()
  const sentences = t.match(/(?:[^.!?。！？]|[.!?](?=[^\s.!?]))+(?:[.!?。！？]+["')\]]*|$)/g) ?? [] // a dot inside a word (app.ts, v2.3) ends none
  let out = sentences.slice(0, o.sentences ?? 2).join(' ').replace(/\s+/g, ' ').trim()
  if (out.length > max) {
    const cut = out.slice(0, max)
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '))
    out = end >= 40 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' ') > 0 ? cut.lastIndexOf(' ') : max).trim()}…`
  }
  return out
}

// M27: Laki AI's answer in the phone's talk pill: its words without the marks, code or links, this long at most; '': it said none
export const PILL_MAX = 600
export const pillAnswer = (r: unknown) => (t => (typeof t === 'string' ? speakable(t, PILL_MAX, { code: 'summary', sentences: Infinity }) : ''))((r as { text?: unknown } | null | undefined)?.text)

const baseOf = (p: string) => p.trim().split('/').filter(Boolean).pop() ?? ''

// a script's languages, the most spoken first; Latin script: the user's own language (prefer's first)
const SCRIPTS: [RegExp, string[]][] = [
  [/[぀-ヿ]/g, ['ja']],
  [/[가-힯]/g, ['ko']],
  [/[一-鿿]/g, ['zh']],
  [/[Ѐ-ӿ]/g, ['ru', 'uk', 'bg', 'sr', 'be', 'kk']],
  [/[؀-ۿ]/g, ['ar', 'fa', 'ur']],
  [/[֐-׿]/g, ['he']],
  [/[Ͱ-Ͽ]/g, ['el']],
  [/[ऀ-ॿ]/g, ['hi', 'mr']],
  [/[฀-๿]/g, ['th']],
]
export function langOf(text: string, prefer: readonly string[] = []): string | undefined {
  const letters = text.match(/\p{L}/gu)?.length ?? 0
  const mine = (l: string) => prefer.some(p => p.toLowerCase().split('-')[0] === l)
  for (const [re, langs] of SCRIPTS) if (letters && (text.match(re)?.length ?? 0) > letters * 0.3) return langs.find(mine) ?? langs[0]
  return prefer[0]
}

// Settings › Voice › Speak asks / Speak when done (voice.speakAsks, voice.speakDone): what's said as an agent asks or
// finishes (useDaemon's notify, main's notify speaks it unless the talk key is down): "<workspace> asks: <its first
// sentence>", speakable's (no code, links, paths or secrets), 20 words at most; '' says nothing: the setting off, Quiet,
// Recording mode, a private workspace, the user dictating, or Laki in front with that tab in view
export const SPOKEN_WORDS = 20
// silent: Out loud's Only on headphones, and the default output isn't (personalOutput) or can't be told
export type Spoken = { risk?: RiskLine /* B9: a finish's riskiest changed line, after its words */; kind: 'ask' | 'done'; ws: string; text: string; on?: boolean; quiet?: boolean; recording?: boolean; private?: boolean; dictating?: boolean; inView?: boolean; silent?: boolean }
export function spokenNote(n: Spoken): string {
  if (!n.on || n.quiet || n.recording || n.private || n.dictating || n.inView || n.silent) return ''
  const first = speakable(n.text).match(/^[^.!?。！？]+[.!?。！？]*/)?.[0].trim() ?? ''
  const said = `${speakable(n.ws, 60).replace(/[.!?…]+$/, '') || 'An agent'} ${n.kind === 'ask' ? 'asks' : 'finished'}${first ? `: ${first}` : '.'}`
  const words = said.split(' ')
  const risk = n.kind === 'done' ? riskSay(n.risk) : ''
  return `${words.length > SPOKEN_WORDS ? `${words.slice(0, SPOKEN_WORDS).join(' ').replace(/[,;:]$/, '')}…` : said}${risk && ` ${risk}`}`
}
// B9: a turn's riskiest changed line (walk.ts topRiskLine: masked) in one sentence: "Look at session.ts, auth: added if
// user.role is …". Its secrets' shapes once more, what's masked as "hidden", its marks as spaces, 12 words at most
export function riskSay(r?: RiskLine): string {
  if (!r) return ''
  let line = r.line
  for (const [re] of SECRETS) line = line.replace(re, '••••')
  const words = line.replace(/^[+-]\s*/, '').replace(/[•…]+/g, ' hidden ').replace(/[^\p{L}\p{N}_.=-]+/gu, ' ').replace(/(^|\s)[.=-]+(?=\s|$)/g, ' ').trim().split(/\s+/).filter(Boolean)
  return `Look at ${speakable(baseOf(r.file), 60, { code: 'summary' }) || 'one file'}, ${r.reason}${words.length ? `: ${r.line[0] === '-' ? 'removed' : 'added'} ${words.slice(0, 12).join(' ').slice(0, 100).trim()}` : ''}.`
}

// B11: a turn Risk Hold holds (turns.ts heldCard's hold: its reason and file, masked as the card has them), as it's said:
// with Speak asks on, at once, though the talk pill is open; convo: in its conversation, whatever Speak asks says
export function heldSay(h: { file: string; reason: string }): string {
  let why = h.reason
  for (const [re] of SECRETS) why = why.replace(re, 'hidden')
  return `Turn held in ${speakable(baseOf(h.file), 60, { code: 'summary' }) || 'a file'}: ${why.replace(/\s+/g, ' ').trim().slice(0, 80)}. Keep or undo?`
}
export const heldSpoken = (h: { file: string; reason: string }, n: Pick<Spoken, 'on' | 'quiet' | 'recording' | 'private' | 'silent'>, convo = false) => ((!n.on && !convo) || n.quiet || n.recording || n.private || n.silent ? '' : heldSay(h))

// Q15: Settings › Voice › What Conversation reads (voice.readOut): how much of each kind of thing a conversation reads of
// an agent's ask or finish. Where two meet the stricter wins: questions on Skip says only that it asks; a command or a
// change an ask is about goes by its own level, code in a question by code's. Secrets are never read, whatever the levels
export type ReadKind = 'ask' | 'diff' | 'command' | 'code' | 'long'
export type ReadLevel = 'whole' | 'two' | 'summary' | 'skip'
export type ReadOut = Partial<Record<ReadKind, ReadLevel>>
export const READ_LEVELS: Record<ReadKind, readonly ReadLevel[]> = { ask: ['whole', 'summary', 'skip'], diff: ['summary', 'skip'], command: ['summary', 'skip'], code: ['summary', 'skip'], long: ['two', 'summary', 'skip'] }
export const READ_DEFAULT: Record<ReadKind, ReadLevel> = { ask: 'whole', diff: 'summary', command: 'summary', code: 'skip', long: 'two' }
export const readLevel = (r: ReadOut | undefined, k: ReadKind): ReadLevel => (l => (l && READ_LEVELS[k].includes(l) ? l : READ_DEFAULT[k]))(r?.[k])
export const READ_MAX = 600 // a whole question and its options, at most (a question SPEAK_MAX at least)
// a command in a few words: its program and what it does (npm install, git push), past env settings, cd and flags;
// a path as its name; nothing that could be a secret
export function cmdWords(cmd: string): string {
  let c = cmd
  for (const [re] of SECRETS) c = c.replace(re, ' ')
  const one = c.split(/&&|\|\||;|\||\n|↵/).map(x => x.trim().split(/\s+/).filter(w => !/^\w+=/.test(w))).find(ws => ws.length && ws[0] !== 'cd') ?? []
  const prog = one[0] ? baseOf(one[0]) : ''
  const sub = one[1] && /^[a-z][a-z-]{0,19}$/i.test(one[1]) ? one[1] : '' // a word (install, push): a token of a shape SECRETS doesn't know never
  return /^[\w.+-]+$/.test(prog) ? [prog, sub].filter(Boolean).join(' ') : ''
}
// Q14: what a conversation (the talk pill's, talk.ts) reads out of an agent's finish or ask, read though the pill is
// open and whatever Speak asks and Speak when done say, by readOut's levels; never in Quiet or Recording mode, never a
// private workspace's, not on speakers with Out loud's Only on headphones ('': the pill says it finished or asks).
// An ask: its question (text) and options, or the command (Bash) or the file and diff counts it asks for; a finish: its
// answer (text; sum: Laki AI's one sentence of it, for long answers on Summary) and the files its turn changed
export type Heard = Omit<Spoken, 'on' | 'dictating' | 'inView'> & { options?: string[]; command?: string; file?: string; diff?: { add: number; del: number }; changes?: { n: number; files: string[]; risk?: RiskLine }; sum?: string }
// an answer long enough for Long answers' level: past two sentences or SPEAK_MAX
export const isLong = (text: string) => (t => t.length > SPEAK_MAX || (t.match(/[.!?。！？]+(\s|$)/g)?.length ?? 0) > 2)(speakable(text, 10_000, { sentences: Infinity, code: 'summary' }))
export function convoNote(n: Heard, r?: ReadOut): string {
  if (n.quiet || n.recording || n.private || n.silent) return ''
  const lv = (k: ReadKind) => readLevel(r, k)
  const code = lv('code') === 'summary' ? 'summary' : 'skip'
  const ws = speakable(n.ws, 60).replace(/[.!?…]+$/, '') || 'An agent'
  if (n.kind === 'ask') {
    const ask = lv('ask')
    if (ask === 'skip') return `${ws} asks.`
    const opts = ask === 'whole' && n.options?.length ? ` Options: ${n.options.map(o => speakable(o, 80, { code })).filter(Boolean).join(', ')}.` : ''
    if (n.command !== undefined) return `${ws} asks to run ${(lv('command') === 'summary' && cmdWords(n.command)) || 'a command'}.${opts}`
    if (n.file !== undefined || n.diff) return `${ws} asks to change ${(lv('diff') === 'summary' && n.file && speakable(baseOf(n.file), 60, { code: 'summary' })) || 'a file'}${lv('diff') === 'summary' && n.diff ? `, ${n.diff.add} lines in and ${n.diff.del} out` : ''}.${opts}`
    const q = speakable(n.text, ask === 'whole' ? Math.max(SPEAK_MAX, READ_MAX - opts.length) : SPEAK_MAX, { code, sentences: ask === 'whole' ? Infinity : 1 }) // the options' room left
    return `${ws} asks${q ? `: ${q}` : '.'}${opts}`
  }
  const long = lv('long')
  const said = !isLong(n.text) ? speakable(n.text, SPEAK_MAX, { code }) : long === 'skip' ? '' : long === 'summary' && n.sum ? speakable(n.sum, SPEAK_MAX, { code }) : speakable(n.text, SPEAK_MAX, { code })
  const ch = lv('diff') === 'summary' && n.changes?.n ? [changeWords(n.changes), riskSay(n.changes.risk)].filter(Boolean).join(' ') : ''
  return `${ws} finished${said ? `: ${said}` : '.'}${ch ? ` ${ch}` : ''}`
}
// a turn's changes in a line: "It changed 3 files in src/cart." (the folder its files share, two deep at most)
export function changeWords(c: { n: number; files: string[] }) {
  const dirs = c.files.map(f => f.split('/').slice(0, -1))
  let common = dirs[0] ?? []
  for (const d of dirs) common = common.slice(0, common.findIndex((x, i) => d[i] !== x) < 0 ? Math.min(common.length, d.length) : common.findIndex((x, i) => d[i] !== x))
  const dir = common.slice(0, 2).join('/')
  return `It changed ${c.n === 1 && c.files[0] ? baseOf(c.files[0]) : `${c.n} files`}${dir && /^[\w./-]+$/.test(dir) ? ` in ${dir}` : ''}.`
}

// #H1: Settings › Voice › Out loud's Only on headphones (voice.speakOn 'headphones'): is the output, by the name the
// system gives it (navigator.mediaDevices' default audiooutput; Chromium's "Default - " before it), yours alone:
// headphones, AirPods, earbuds, buds, a headset, a Bluetooth hands-free one. Speakers, a display's or an HDMI output:
// not; an empty or unknown name: not either (a headset that doesn't say so too). Pure: test/speak.test.ts
export function personalOutput(label: string): boolean {
  const l = label.replace(/^default\s*-\s*/i, '').toLowerCase()
  if (!l.trim() || /\b(speakers?|display|hdmi|displayport|monitor|tv)\b/.test(l)) return false
  return /(head ?(phones?|set)|airpods|ear ?(buds?|phones?)|\bbuds(?![a-z])|hands-?free|\bhfp\b)/.test(l)
}
