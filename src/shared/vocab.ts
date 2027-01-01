// #V1: speech-to-text that knows this project's words: the names of workspaces, tabs, projects, branches and agents, and
// the files the focused workspace changed (their base names). The daemon (voice.ts voiceText) sends them to the model as
// its prompt where the endpoint takes one, and fixes the transcript after: a term with a hyphen, an underscore, a dot or
// camelCase has a spoken form (its words, lower case: checkout-flow → "checkout flow", useSession → "use session"),
// and that run of words in the transcript, whole words only, becomes the term. Never by sound. Pure: test/vocab.test.ts
import { reEsc } from './small.ts'
export const VOCAB_MAX = 100
export type VocabWs = { id: string; name?: string; branch?: string; project: string; hidden?: boolean; tabs?: string[] }
export type VocabIn = { focused?: string; files?: string[]; workspaces: VocabWs[]; projects: { id: string; name?: string; hidden?: boolean }[]; agents?: string[] }
// a changed file whose very name is nobody's business (B7): never a word to send
const PRIVATE_FILE = /^\.env|credential|^id_(rsa|dsa|ecdsa|ed25519)|\.(pem|key|p12|pfx)$/i
// at most VOCAB_MAX, the focused workspace's first (its name, branch, tabs, changed files), then the rest; nothing
// hidden (Recording mode's Private), each once
export function vocabOf(v: VocabIn): string[] {
  const out = new Set<string>()
  const add = (t?: string) => {
    const s = (t ?? '').trim()
    if (s && s.length <= 60 && !/[\r\n]/.test(s) && out.size < VOCAB_MAX) out.add(s)
  }
  const shown = v.workspaces.filter(w => !w.hidden && !v.projects.find(p => p.id === w.project)?.hidden)
  const f = shown.find(w => w.id === v.focused)
  if (f) {
    add(f.name)
    add(f.branch?.split('/').pop())
    f.tabs?.forEach(add)
    for (const f of (v.files ?? []).map(p => p.split('/').pop()!)) if (!PRIVATE_FILE.test(f)) add(f.replace(/\.[^.]+$/, ''))
  }
  for (const w of shown) w !== f && (add(w.name), add(w.branch?.split('/').pop()), w.tabs?.forEach(add))
  for (const p of v.projects) if (!p.hidden) add(p.name)
  v.agents?.forEach(add)
  return [...out]
}
// how it's said: its words, lower case; undefined for one plain word (nothing to fix)
export function spokenOf(term: string): string | undefined {
  const words = term
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[-_./\s]+/)
    .filter(Boolean)
    .map(w => w.toLowerCase())
  return words.length > 1 && words.every(w => /^[\p{L}\p{N}]+$/u.test(w)) ? words.join(' ') : undefined
}
// the transcript with each spoken run as its term (the longest first); swaps: each one made, for the voice box (a click
// puts heard back)
export function vocabFix(text: string, terms: string[]): { text: string; swaps: { term: string; heard: string }[] } {
  const rules = terms.flatMap(t => (s => (s ? [[s, t] as const] : []))(spokenOf(t))).sort((a, b) => b[0].length - a[0].length)
  if (!rules.length) return { text, swaps: [] }
  const esc = (s: string) => reEsc(s).replace(/ /g, '[\\s-]+')
  const re = new RegExp(`(?<![\\p{L}\\p{N}_-])(?:${rules.map(([s]) => `(${esc(s)})`).join('|')})(?![\\p{L}\\p{N}_-])`, 'giu')
  const swaps: { term: string; heard: string }[] = []
  const out = text.replace(re, (heard, ...g) => {
    const term = rules[g.findIndex(x => x !== undefined)][1]
    if (heard !== term) swaps.push({ term, heard })
    return term
  })
  return { text: out, swaps }
}

// #V9: your own words (Settings › Voice › Your words): a line each, a term, or `term = heard as, heard as` (as pasted
// from a list); the heard forms join the word fixes as `heard → term`. Comments (#) and blank lines skipped
export function yourWords(s?: string): { terms: string[]; fixes: string } {
  const terms: string[] = []
  const fixes: string[] = []
  for (const l of (s ?? '').split('\n').slice(0, VOCAB_MAX)) {
    const line = l.trim()
    if (!line || line.startsWith('#')) continue
    const at = line.indexOf('=')
    const term = (at < 0 ? line : line.slice(0, at)).trim().slice(0, 60)
    if (!term) continue
    terms.push(term)
    const heard = at < 0 ? [] : line.slice(at + 1).split(',').map(x => x.trim()).filter(Boolean)
    if (heard.length) fixes.push(`${heard.join(', ')} → ${term}`)
  }
  return { terms, fixes: fixes.join('\n') }
}
// #V9: words to suggest for the list: project words and the names in your prompts (a hyphen, an underscore, a dot,
// camelCase or a capital inside: checkout-flow, useSession, GraphQL) said twice or more, the most used first; none you
// have. ponytail: by counting, not by what dictation got wrong (Laki never keeps what it heard)
export function vocabSuggest(prompts: string[], project: string[], have: string[], max = 20): string[] {
  const own = new Set(have.map(x => x.toLowerCase()))
  const n = new Map<string, number>()
  for (const p of prompts) for (const w of new Set(p.match(/[\p{L}\p{N}][\p{L}\p{N}_.-]*[\p{L}\p{N}]/gu) ?? []))
    if (w.length <= 40 && (/[-_.]/.test(w) || /\p{Ll}\p{Lu}|\p{Lu}{2}/u.test(w)) && !/^\d|\.(md|ts|js|json|txt)$/i.test(w) && !/^https?/.test(w)) n.set(w, (n.get(w) ?? 0) + 1)
  const said = [...n].filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1]).map(([w]) => w)
  return [...new Set([...project, ...said])].filter(w => !own.has(w.toLowerCase())).slice(0, max)
}
