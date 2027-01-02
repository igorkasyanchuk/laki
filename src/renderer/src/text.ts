// Small text helpers, kept apart from React so tests can load them.

import type { BotTab } from './links.ts'
import { plainLine, tookText } from '../../shared/island.ts'
import { fenced, untrusted } from '../../shared/fence.ts'
import { opLeft, opWords } from '../../shared/nextStep.ts'
import { replySays, typedOf } from '../../shared/promptHistory.ts'
import { botsOn, type BotAct, type BotDigestDone, type BotView, type CheckTally, type SetupFail, COST_WARN, type CostWarn, FILE_MAX, type Found, type SaidShow, type GitOp, HIDDEN, type WorkspaceView, type View, type Agent, AGENT_NAMES, EFFORTS, MODELS, type Sep, type AgentUsage, fillTemplate, HOME_ACCOUNT, mergeActions, type PendingView, type PR, prRef, type RunAction, type Stat, type Suggestion as SuggestedTask, type TabView, taskTitle, type Template, wsShown, templated, templatesFor, type UsageWindow } from '../../shared/types.ts'
export type { Template }

import { clock, hc } from './clock.ts'
import type { Dialog } from './appCtx'

export const PICKER_KEY = '⇧⌘C' // settings.pickerKey unset: as a browser's Inspect
export { clock, clockPrefs, dayClock, hc, weekdayOfApple, weekStart } from './clock.ts' // times (clock.ts: out of the first load's way)

// a group's defaults for a new workspace under it (Edit group): where it's made, permission mode ('ask': Ask first),
// model, effort, base; unset ones leave the page's as they were. agent: what the page starts: another agent's model
// (one of its MODELS, not this one's) or an effort it hasn't stays out (codex -m opus would fail as it starts)
export const groupNew = (s?: Sep, agent?: string): { local?: boolean; noSetup?: boolean; perm?: string; model?: string; effort?: string; base?: string } => {
  if (!s) return {}
  const mine = MODELS[agent as Agent] ?? []
  const theirs = !!s.model && !mine.includes(s.model) && Object.values(MODELS).some(l => l?.includes(s.model!))
  return {
    ...(s.where && { local: s.where === 'local', noSetup: s.where === 'bare' || undefined }),
    ...(s.perm && { perm: s.perm === 'ask' ? '' : s.perm }),
    ...(s.model && !theirs && { model: s.model }),
    ...(s.effort && EFFORTS[agent as Agent]?.includes(s.effort) && { effort: s.effort }),
    ...(s.base && { base: s.base }),
  }
}
// a prompt template (Settings → Prompt templates, and a project's own): {{prompt}} is what you type, {{project}} and
// {{base}} the new workspace's, {{pr}} its PR (prRef); an unknown {{name}} stays as it is
export { fillTemplate, mergeActions, prRef, templated, templatesFor } // shared: laki mcp's (Laki AI's) templates and actions too

// New workspace's drafts, one per project (panels.tsx): the DRAFTS_MAX edited last kept, each with when (at); the one
// slot from before (laki.newDraft) becomes its project's
export const DRAFTS_MAX = 10
export type Drafts<D> = Record<string, D & { at: number }>
export function draftsOf<D extends { p?: { project?: string } }>(raw: unknown, legacy?: D | null): Drafts<D> {
  const m: Drafts<D> = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...(raw as Drafts<D>) } : {}
  const project = legacy?.p?.project
  if (project && !m[project]) m[project] = { ...legacy, at: 0 }
  return m
}
export function draftPut<D>(m: Drafts<D>, project: string, d: D | undefined, at = Date.now()): Drafts<D> {
  const { [project]: _, ...rest } = m
  const all: Drafts<D> = d ? { ...rest, [project]: { ...d, at } } : rest
  return Object.fromEntries(Object.entries(all).sort(([, a], [, b]) => (b.at ?? 0) - (a.at ?? 0)).slice(0, DRAFTS_MAX))
}
export const draftNewest = <D>(m: Drafts<D>) => Object.values(m).sort((a, b) => (b.at ?? 0) - (a.at ?? 0))[0]
// a secret's name as the agent will know it (/secret, PromptInput.tsx askSecret); '' none
// U118: a project's Done check: off for every project in Settings, no script to run yet, or on; and what a cost warning
// "as in Settings" is now
export const checkState = (everywhere: boolean | undefined, scripts: (string | undefined)[]): 'off' | 'none' | 'on' => (everywhere === false ? 'off' : scripts.some(s => s?.trim()) ? 'on' : 'none')
export const costSays = (c?: CostWarn) => (c?.on === true ? `$${c.yellow ?? COST_WARN.yellow}, then $${c.red ?? COST_WARN.red}` : 'off')

export const secretName = (s?: string | null) => (s ?? '').trim().replace(/\s+/g, '_').slice(0, 60)
// a workspace's name from what was typed, not the template around it (as the daemons do: its first words)
export const nameOf = (prompt: string) => taskTitle(prompt, 4) || undefined // its words, no links, paths or please

// the prompt an agent gets: the text, then each pasted image's or attached file's path on a line of its own, in quotes
// (JSON's) when it has a space, a quote or a backslash: the agent reads it whole
export const pathText = (p: string) => (/[\s"'\\]/.test(p) ? JSON.stringify(p) : p)
// Reply's message (a terminal's selected text quoted to an agent): where it's from (none: its own output), the text
// fenced (longer than any run of backticks in it; each line's trailing spaces and the blank lines around it dropped),
// then your words
export function replyText(quote: string, words: string, from?: string) {
  const q = quote.split('\n').map(l => l.trimEnd()).join('\n').replace(/^\n+|\n+$/g, '')
  const fence = '`'.repeat(Math.max(3, ...[...q.matchAll(/`+/g)].map(m => m[0].length + 1)))
  return `${from ? `From ${from}:` : 'From your output:'}\n${fence}\n${q}\n${fence}${words.trim() ? `\n\n${words.trim()}` : ''}`
}
// V27: where a changed image's two sides are read: a renamed one's before by its old path; a new one has none, a
// deleted one no after. A rename whose old path isn't known: its after alone
export function imageSides(f: { path: string; status: string; old?: string }): { before?: string; after?: string } {
  const s = f.status[0]
  return { ...(s !== 'A' && s !== '?' && (s !== 'R' || f.old) && { before: f.old ?? f.path }), ...(s !== 'D' && { after: f.path }) }
}
export { type Moved, movedBlocks } from '../../shared/moved.ts' // V28
export type ImageHow = 'slider' | 'side' | 'overlay' | 'changes'
export type ImageSize = { w: number; h: number }
// two pictures at one scale in one frame as wide as the wider: each one's share of its width (%), and the frame's width
// at most (theirs, and under IMAGE_TALL px high). A size not known (loading, an SVG with none): the whole frame
const IMAGE_TALL = 480
export function imageFit(a?: ImageSize, b?: ImageSize) {
  if (!a?.w || !b?.w || !a.h || !b.h) return { widths: [100, 100] as const, differ: false }
  const w = Math.max(a.w, b.w), h = Math.max(a.h, b.h)
  return { widths: [(a.w / w) * 100, (b.w / w) * 100] as const, differ: a.w !== b.w || a.h !== b.h, max: Math.round(Math.max(160, Math.min(w, (IMAGE_TALL * w) / h))) }
}
// U39: an answer's selected words (the Reader's), as a quote in a message: each line after >, its indent kept (code), no
// trailing spaces nor blank lines past one; '' when there's nothing in it
export function quoteOf(text: string) {
  const t = text.replace(/\u00a0/g, ' ').replace(/\r\n?/g, '\n').split('\n').map(l => l.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '')
  if (!t.trim()) return ''
  return t.includes('\n') ? t.split('\n').map(l => (l ? `> ${l}` : '>')).join('\n') : `> ${t.trim().replace(/\s+/g, ' ')}`
}
// the words selected, quoted under what's in a box already, a line free for yours (U46)
// U161: how many messages come after each of yours (tools and errors aside), by its time and words: one pass from the
// end, kept with the list (a chat's is a new one as it moves), not a search and a filter a message
const REPLIES = new WeakMap<object, Map<string, number>>()
export function repliesAfter(all: { role: string; at: number; text: string }[]): Map<string, number> {
  const had = REPLIES.get(all)
  if (had) return had
  const by = new Map<string, number>()
  let n = 0
  for (const m of all.toReversed()) {
    if (m.role === 'user') by.set(`${m.at}\n${m.text}`, n)
    if (m.role === 'user' || m.role === 'ai') n++
  }
  REPLIES.set(all, by)
  return by
}
export const withQuote = (had: string, words: string) => (q => (q ? `${[had.trimEnd(), q].filter(Boolean).join('\n\n')}\n\n` : had))(quoteOf(words))
// Reply on a whole message (the Reader's): the quote that names it, enough to find it by, and its own quote left out when
// it was a reply too. U109: a long one's last paragraph outside its code: where an answer asks its question
const RE_MAX = 280
const lastSaid = (t: string) => t.replace(/^ *(```|~~~)[\s\S]*?(^ *\1`*~* *$|(?![\s\S]))/gm, '\n').split(/\n\s*\n/).findLast(p => p.trim())?.trim() ?? t
export const replyTo = (who: 'you' | 'agent', text: string) =>
  (q => q && `Replying to ${who === 'you' ? 'my' : 'your'} earlier message:\n${q}`)(quoteOf((t => (t.length > RE_MAX ? `${t.slice(0, RE_MAX).replace(/\s+\S*$/, '')} …` : t))((t => (t.length > RE_MAX ? lastSaid(t) : t))(typedOf(text).trim()))))
// U109: the message a reply's quote names, the newest of the ones before; -1: not among them
export const replySource = (said: { who: string; text: string }[], re: string, before = said.length) =>
  saidAt(said.slice(0, before).map(x => ({ who: x.who, text: typedOf(x.text) })), { who: re.startsWith('Replying to my') ? 'you' : 'agent', text: replySays(re).replace(/ …$/, '').replace(/\s+/g, ' ') })
// V30: the review's map (ReviewMap.tsx): a segment a file, its top and height parts of 1 by its changed lines, none under
// SEG_MIN (or half an even share, with many); add: the share of them added; dense: against the file with the most;
// comments, hits (find's matches): how many, by path
export type ReviewSeg = { path: string; top: number; height: number; add: number; dense: number; adds: number; dels: number; risk: boolean; comments: number; hits: number }
// V42: what its callout says of a file, in words: +12 −3, then what to look at there
export const reviewSegSays = (s: Pick<ReviewSeg, 'adds' | 'dels' | 'risk' | 'comments' | 'hits'>) => ({
  lines: [s.adds && `+${s.adds}`, s.dels && `−${s.dels}`].filter(Boolean).join(' ') || 'no lines',
  marks: [s.risk && 'risk', s.comments && `${s.comments} comment${s.comments === 1 ? '' : 's'}`, s.hits && `${s.hits} match${s.hits === 1 ? '' : 'es'}`].filter(Boolean).join(' · '),
})
const SEG_MIN = 0.02
export function reviewMap(files: { path: string; add?: number; del?: number; risk?: boolean }[], comments: ReadonlyMap<string, number>, hits: ReadonlyMap<string, number>): ReviewSeg[] {
  const lines = files.map(f => (f.add ?? 0) + (f.del ?? 0))
  const all = lines.reduce((a, b) => a + b, 0)
  const most = Math.max(1, ...lines)
  const min = Math.min(SEG_MIN, 0.5 / files.length)
  let top = 0
  return files.map((f, i) => {
    const height = min + (1 - files.length * min) * (all ? lines[i] / all : 1 / files.length)
    const s = { path: f.path, top, height, add: lines[i] ? (f.add ?? 0) / lines[i] : 1, dense: Math.sqrt(lines[i] / most), adds: f.add ?? 0, dels: f.del ?? 0, risk: !!f.risk, comments: comments.get(f.path) ?? 0, hits: hits.get(f.path) ?? 0 }
    top += height
    return s
  })
}
// V29: My Desk: a tile's data fetched longer ago than two of its turns (every: minutes)
export const tileOld = (at: number, every: number, now = Date.now()) => now - at > 2 * every * 60_000
// U110: where a saved screenshot can go: the workspaces with an agent at work in them (ws), the last visited first, each
// with its button's words (a long name cut)
export const attachTo = <W extends { id: string }>(visits: string[], ws: W[], name: (w: W) => string) =>
  [...visits.flatMap(id => ws.find(w => w.id === id) ?? []), ...ws.filter(w => !visits.includes(w.id))].map(w => ({ w, label: `Attach to ${(n => (n.length > 28 ? `${n.slice(0, 27).trimEnd()}…` : n))(name(w))}` }))
// V43: the compared pictures' divider: held to 50% when dragged within 1.5 of it; the corner names fade as it nears them
export const compareAt = (pct: number) => (Math.abs(pct - 50) <= 1.5 ? 50 : Math.round(Math.max(0, Math.min(100, pct)) * 10) / 10)
export const compareFade = (x: number): [left: number, right: number] => [Math.min(1, x / 15), Math.min(1, (100 - x) / 15)]
// V44: the quick replies a selection's pill has room for, the rest behind its ⋯ (one left over: it takes ⋯'s own place)
export function pillSplit<T>(quick: T[], vw: number): { show: T[]; more: T[] } {
  const n = vw < 900 ? 3 : 4
  return quick.length <= n + 1 ? { show: quick, more: [] } : { show: quick.slice(0, n), more: quick.slice(n) }
}
// and whether ⋯'s list opens over it: no room for its rows (28px each) under
export const pillUp = (top: number, rows: number, vh: number) => top + 24 + rows * 28 + 24 > vh
// where a selection's pill goes: under it and to its right, in the window (vw × vh) with 8px of room all round
export const pillPos = (x: number, y: number, width: number, vw: number, vh: number) => ({ left: `${Math.max(8, Math.min(x + 6, vw - width - 8))}px`, top: `${Math.max(8, Math.min(y + 10, vh - 34))}px` })
export const withPaths = (text: string, paths: string[]) => [text.trim(), paths.map(pathText).join('\n')].filter(Boolean).join('\n\n')
// Q9: what a drop on a bubble sends: what you said to do with it, the text or link dropped, then each file's or
// picture's path on a line of its own, as a paste into a prompt box gives them (withPaths)
export const dropText = (note: string, drop: { text?: string; paths: string[] }) => withPaths([note.trim(), drop.text?.trim() ?? ''].filter(Boolean).join('\n\n'), drop.paths)
// a notification's body: past NOTE_MAX characters cut with … (never through an emoji's pair), so it never looks whole
// when it isn't; one that's cut gets no Yes or Allow (App's): it would approve what you can't see
export const NOTE_MAX = 200
export const noteCut = (s: string) => (s.length > NOTE_MAX ? `${s.slice(0, NOTE_MAX - 1).replace(/[\uD800-\uDBFF]$/, '')}…` : s)
// a Yes or Allow on it: only when it shows all of it as it is: not cut, and nothing HIDDEN (U+202E and the like: macOS
// draws them, so what you'd read isn't what runs; a tab or a line break is fine), the rule an agent's command asked in
// the app has
export const noteWhole = (s: string) => s.length <= NOTE_MAX && !HIDDEN.test(s)
// an MCP tool's ask in a notification: server: tool, then an argument a line (its own lines on one, ↵ between)
export const argsBody = (a: { tool?: string; what?: string; args?: { name: string; value: string }[] }) =>
  [a.what?.match(/^(.+?: \S+)/)?.[1] ?? a.tool ?? '', ...(a.args ?? []).map(x => `${x.name}: ${x.value.replace(/\s*\n\s*/g, ' ↵ ')}`)].join('\n')

export { wsShown } // shared: Telegram's words for a workspace build on it (wsWords)

// a path for the status bar: ~ for the home folder, and only the last two folders of a long one
export function shortPath(p: string) {
  const parts = p.replace(/^\/Users\/[^/]+(?=\/|$)/, '~').split('/')
  return parts.length > 4 ? [parts[0], '…', ...parts.slice(-2)].join('/') : parts.join('/')
}

// a cloud workspace's state (gh's word, or Laki's while it's made) as the row and the status bar say it
export const csWord = (st = '') => (({ Available: 'on', Shutdown: 'stopped', ShuttingDown: 'stopping', Creating: 'being made', Provisioning: 'being made', Queued: 'being made', Starting: 'starting', Failed: 'failed' }) as Record<string, string>)[st] ?? st.toLowerCase()

// what the daemons take: an address, or *@domain for a whole domain (cloudflared's wildcard domains)
export const MAIL_OK = /^(?:\*|[^\s@*,]+)@[^\s@*,]+\.[^\s@*,]+$/

// a *@domain anyone can get an address at (webmail): "only these emails" then lets in anyone who signs up; its domain
const WEBMAIL = /^\*@((?:gmail|googlemail|outlook|hotmail|live|yahoo|icloud|me|protonmail)\.com|proton\.me|mail\.ru|(?:gmx|yandex)\.[a-z]{2,3}(?:\.[a-z]{2})?)$/i
export const webmail = (m: string) => WEBMAIL.exec(m.trim())?.[1]?.toLowerCase()

// who a tunnel lets in, as typed: addresses and whole domains (*@team.com; @team.com and team.com say the same)
export const parseMails = (s: string) =>
  [...new Set(s.split(/[\s,;]+/).filter(Boolean).map(m => (m.includes('@') ? m.replace(/^@/, '*@') : `*@${m}`)))]

// an action (Settings › Actions, or a project's): a prompt for an agent, or a command for a terminal
export type { RunAction }
export type ActionTab = { id: string; agent?: string; shell?: boolean; busy?: boolean } // a workspace's live tab: its agent, or a shell (busy: a command in front, vim, a server)

// Run ▾'s actions, worked out as it opens: the global ones, then the project's (one with a global one's name and
// target replaces it). An agent's only while the workspace runs that agent (its focused tab first; any: any agent); a shell's
// always (the focused shell at its prompt, else any at its prompt; none: a new one)
export function actionsFor(global: RunAction[] = [], project: RunAction[] = [], tabs: ActionTab[] = [], focused?: string) {
  const pick = (ok: (t: ActionTab) => boolean) => tabs.find(t => t.id === focused && ok(t)) ?? tabs.find(ok)
  const agent: { action: RunAction; tab: string }[] = []
  const terminal: { action: RunAction; tab?: string }[] = []
  for (const a of mergeActions(global, project)) {
    if (a.target === 'shell') terminal.push({ action: a, tab: pick(t => !!t.shell && !t.busy)?.id })
    else {
      const t = pick(t => (a.target === 'any' ? !!t.agent : t.agent === a.target))
      if (t) agent.push({ action: a, tab: t.id })
    }
  }
  return { agent, terminal }
}

// a YouTube link (watch, youtu.be, shorts, live, embed, a playlist; t= or start=; or a bare video id) as the
// sidebar player's embed URL, else null. youtube-nocookie: no cookies until you play
export function youtubeEmbed(link: string): string | null {
  const s = link.trim()
  let u: URL
  try {
    u = new URL(/^[\w-]{11}$/.test(s) ? `https://youtu.be/${s}` : /^https?:\/\//i.test(s) ? s : `https://${s}`)
  } catch {
    return null
  }
  const host = u.hostname.replace(/^(www|m|music)\./, '')
  const [first, second] = u.pathname.split('/').filter(Boolean)
  const vid = (x?: string | null) => (x && /^[\w-]{11}$/.test(x) ? x : null)
  const id = host === 'youtu.be' ? vid(first) : host === 'youtube.com' || host === 'youtube-nocookie.com' ? vid(first === 'watch' ? u.searchParams.get('v') : ['shorts', 'live', 'embed', 'v'].includes(first) ? second : null) : undefined
  const list = u.searchParams.get('list')?.match(/^[\w-]+$/)?.[0]
  if (id === undefined || (!id && !list)) return null // not YouTube, or no video in it
  const out = new URL(`https://www.youtube-nocookie.com/embed/${id ?? 'videoseries'}`)
  if (list) out.searchParams.set('list', list)
  // t=90, 90s, 1h2m3s; start=90
  const t = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(u.searchParams.get('t') ?? u.searchParams.get('start') ?? '')
  const start = t ? Number(t[1] ?? 0) * 3600 + Number(t[2] ?? 0) * 60 + Number(t[3] ?? 0) : 0
  if (start) out.searchParams.set('start', String(start))
  return out.href
}

// a timer's length as typed: minutes (25, 2.5), or with units (1h 30m, 90s, 45 min); in ms, up to a day, else null
export function parseDuration(typed: string): number | null {
  const s = typed.trim().toLowerCase()
  const UNIT: Record<string, number> = { h: 3600000, m: 60000, s: 1000 }
  const parts = /^\d+(\.\d+)?$/.test(s) ? [[s, 'm']] : /^(\s*\d+(\.\d+)?\s*(h|hrs?|hours?|m|mins?|minutes?|s|secs?|seconds?)(?![a-z]))+$/.test(s) ? [...s.matchAll(/(\d+(?:\.\d+)?)\s*([hms])/g)].map(m => [m[1], m[2]]) : []
  const ms = Math.round(parts.reduce((n, [v, u]) => n + Number(v) * UNIT[u], 0))
  return ms >= 1000 && ms <= 86400000 ? ms : null
}

// when to send a message later, as ms from now: in a length (parseDuration's: 10m, 2h, 1h 30m, "in 45") or at a
// time of day (15:30, 3pm, at 9:05am, at 15): today, or tomorrow once it's past
export function parseLater(typed: string, now = Date.now()): number | null {
  const at = /^\s*at\s/i.test(typed)
  const s = typed.trim().toLowerCase().replace(/^(in|at)\s+/, '')
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/.exec(s)
  if (!m || !(at || m[2] || m[3])) return at ? null : parseDuration(s)
  let h = Number(m[1])
  const min = Number(m[2] ?? 0)
  if (m[3]) {
    if (h < 1 || h > 12) return null
    h = (h % 12) + (m[3] === 'pm' ? 12 : 0)
  }
  if (h > 23 || min > 59) return null
  const d = new Date(now)
  d.setHours(h, min, 0, 0)
  if (d.getTime() <= now) d.setDate(d.getDate() + 1)
  return d.getTime() - now
}

// a message for later's When again (its edit): at H:MM, digits by hand (a locale's own, ٣:٣٠, wouldn't parse), or 1m once
// that minute has begun (at it would mean tomorrow)
export const laterText = (at: number, now = Date.now()) => (at - now < 120000 ? '1m' : (d => `at ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`)(new Date(at)))

// time left as a clock: 4:05, 1:02:03
export function leftClock(ms: number) {
  const t = Math.max(0, Math.ceil(ms / 1000))
  const [h, m, sec] = [Math.floor(t / 3600), Math.floor((t % 3600) / 60), t % 60]
  const two = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`
}

// CSV (the file preview's Table): RFC 4180 rows, quotes doubled inside quotes, newlines inside them; quoted: which
// fields were in quotes, cell by cell (written back the same way, so an edit doesn't rewrite the whole file). sep: a
// comma, or what the first line has most of (; or a tab), a tab for .tsv
export function csvSep(path: string, text: string) {
  if (/\.tsv$/i.test(path)) return '\t'
  const line = text.slice(0, text.search(/\r?\n|$/)).replace(/"[^"]*"/g, '')
  return [',', ';', '\t'].map(c => [c, line.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0]
}
// #7: a .json file's value (a tree), or a .jsonl/.ndjson log's rows and columns (a table: when every line is an object
// and they share a key; columns: every key, first seen first, 60 at most). why: no tree or table, and why. cut: the
// file's start only (its last line partial); all: that start is Load all's (32 MB) already
export type JsonShown = { root?: unknown; rows?: Record<string, unknown>[]; cols?: string[]; bad?: number; why?: string }
export function jsonOf(text: string, lines: boolean, cut?: boolean, all?: boolean): JsonShown {
  if (!lines) {
    if (cut) return { why: all ? 'Too big to read whole here: open it in its app' : 'Only its start is read: Load all to see it as a tree' }
    try {
      return { root: JSON.parse(text) }
    } catch (e) {
      return { why: `Not valid JSON: ${(e as Error).message}` }
    }
  }
  const ls = text.split('\n')
  if (cut) ls.pop()
  const rows: unknown[] = []
  let bad = 0
  for (const l of ls)
    if (l.trim())
      try {
        rows.push(JSON.parse(l))
      } catch {
        bad++
      }
  if (!rows.length) return { why: bad ? 'No line is JSON' : 'No lines' }
  if (!rows.every(r => r !== null && typeof r === 'object' && !Array.isArray(r))) return { why: 'Not every line is an object, so no table' }
  const objs = rows as Record<string, unknown>[]
  const cols = new Set<string>()
  let shared = new Set(Object.keys(objs[0]))
  for (const r of objs) {
    const ks = Object.keys(r)
    for (const k of ks) cols.add(k)
    if (shared.size) shared = new Set(ks.filter(k => shared.has(k)))
  }
  if (!shared.size) return { why: 'The lines share no key, so no table' }
  return { rows: objs, cols: [...cols].slice(0, 60), ...(bad && { bad }) }
}
export function parseCsv(text: string, sep = ','): { rows: string[][]; quoted: boolean[][] } {
  const rows: string[][] = []
  const quoted: boolean[][] = []
  let row: string[] = []
  let qs: boolean[] = []
  let cell = ''
  let q = false // inside quotes
  let was = false // this field was quoted
  const end = () => {
    row.push(cell)
    qs.push(was)
    cell = ''
    was = false
  }
  const next = () => (rows.push(row), quoted.push(qs), (row = []), (qs = []))
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') (cell += '"'), i++
      else q = false
    } else if (c === '"' && !cell && !was) q = was = true
    else if (c === sep) end()
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      end()
      next()
    } else cell += c
  }
  if (cell || was || row.length) end(), next()
  return { rows, quoted }
}
// LF only: the edit's text is (FilePreview's save puts a CRLF file's \r\n back). A cell in quotes before stays in
// them; a new row is quoted like the one above it, a new column like the cell before it; any that needs them gets them
export function toCsv(rows: string[][], sep = ',', quoted: boolean[][] = [], trail = true) {
  const was = (r: number, c: number): boolean => (quoted[r] ? (quoted[r][c] ?? quoted[r][c - 1] ?? false) : r > 0 && was(r - 1, c))
  return rows.map((row, r) => row.map((v, c) => (was(r, c) || v.includes(sep) || /["\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(sep)).join('\n') + (trail && rows.length ? '\n' : '')
}

// what an imported field must be where a page would break on anything else (a list it maps, a number it adds to)
const KINDS: Record<string, string> = { presets: 'array null', memory: 'array', imageDays: 'number', templates: 'array', actions: 'array', tunnelMails: 'array',
  widgetDirs: 'array', favThemes: 'array', env: 'object', prPrompts: 'object', webhook: 'object', ai: 'object', voice: 'object', prScan: 'number',
  prQuiet: 'number', prStuckReview: 'number', prStuckChecks: 'number', prTries: 'number', prBots: 'array', archivedDays: 'number', archiveIdle: 'number', longTurn: 'number', riskHold: 'array', cmdKeys: 'object',
  mcp: 'array', costWarn: 'object', sleepAfter: 'number', pageZoom: 'number', notifyOn: 'object', waitRows: 'object', usageAt: 'number', updateDelay: 'number', modelEfforts: 'object', background: 'object',
  usage: 'object', projectLook: 'object', sideLook: 'object', prMarks: 'object', rowMarks: 'object', planTemplates: 'array', railPlans: 'array',
  railOrder: 'array', railHide: 'array', railColors: 'object', fontSize: 'number', lineHeight: 'number', letterSpacing: 'number', minContrast: 'number',
  scrollSpeed: 'number', glassWindow: 'number', glassSide: 'number', glassTerm: 'number', sideClear: 'number', iconWidth: 'number', iconSize: 'number',
  floaterRecent: 'number', floaterRecentHours: 'number', staleAfter: 'number', floaterMax: 'number', flowVars: 'object', deskTiles: 'array', deskTabs: 'array',
  keys: 'object', layouts: 'array', tunnel: 'object', editors: 'object', customCss: 'string' }
// what Export leaves out and Import never takes (this Mac's stay): secrets (env and presets' env: API keys; the phone
// webhook's URL: its token) and what's private (remote access's and tunnels' emails, workflows' variables)
const PRIVATE = ['env', 'webhook', 'remoteMail', 'tunnelMails', 'flowVars']
type EnvPreset = { name: string; env?: Record<string, string> }
export function exportable<T extends { presets?: EnvPreset[] | null }>(s: T) {
  const out: Record<string, unknown> = Object.fromEntries(Object.entries(s).filter(([k]) => !PRIVATE.includes(k)))
  if (s.presets) out.presets = s.presets.map(({ env: _e, ...p }) => p)
  return out
}
// an imported settings file (Settings › General › Import): a field of the wrong kind (a file from another version) is
// left out, the rest comes in; one this version doesn't know stays, harmless. ponytail: top level only
export function importable(v: Record<string, unknown>, mine?: { presets?: EnvPreset[] | null }) {
  const kind = (x: unknown) => (x === null ? 'null' : Array.isArray(x) ? 'array' : typeof x)
  v = Object.fromEntries(Object.entries(v).filter(([k]) => !PRIVATE.includes(k))) // an older file's: yours stay
  const bad = Object.keys(v).filter(k => KINDS[k] && v[k] !== undefined && !KINDS[k].split(' ').includes(kind(v[k])))
  const ok = Object.fromEntries(Object.entries(v).filter(([k]) => !bad.includes(k)))
  // Export leaves presets' env out (secrets): a preset in the file keeps this Mac's, by name; the file's own wins
  const envs = new Map((mine?.presets ?? []).map(p => [p.name, p.env]))
  if (Array.isArray(ok.presets)) ok.presets = (ok.presets as EnvPreset[]).map(p => (p?.env || !envs.get(p?.name) ? p : { ...p, env: envs.get(p.name) }))
  return { ok, bad }
}

// the preview's address bar: a path on the port (/x), :5173/x, localhost:5173/x, a whole URL, or a site's address
// (example.com/x, docs.example.com:8080: https). ponytail: index.html typed bare reads as a site; /index.html is the path
const SITE = /^[\w-]+(\.[\w-]+)+(:\d+)?([/?#]|$)/
const LOCAL_HOST = /^((?:[a-z0-9-]+\.)*localhost|127\.0\.0\.1)(:\d+)?([/?#]|$)/ // F5: a workspace's <ws>.<project>.localhost too
export function previewUrl(typed: string, port: number) {
  const a = typed.trim()
  if (/^https?:\/\//i.test(a)) return a.replace(/^https?/i, x => x.toLowerCase()) // HTTP://: load takes it lowercase
  if (/^:\d+([/?#]|$)/.test(a)) return `http://localhost${a}`
  if (LOCAL_HOST.test(a)) return `http://${a}`
  if (SITE.test(a)) return `https://${a}`
  return `http://localhost:${port}${a.startsWith('/') ? a : `/${a}`}`
}
// and what it shows for a URL: this Mac's without the http://
export const previewAddr = (url: string) => url.replace(/^http:\/\/(?=((?:[a-z0-9-]+\.)*localhost|127\.0\.0\.1)(:\d+)?([/?#]|$))/, '')

// the preview's sizes (Preview's devices bar): the page laid out at that width and height, scaled down to fit the panel
export const SIZES: [string, number, number][] = [
  ['Desktop', 1440, 900],
  ['iPhone SE', 375, 667],
  ['iPhone', 393, 852],
  ['Android', 412, 915],
  ['iPad', 768, 1024],
  ['Laptop', 1366, 768],
  ['HD', 1280, 720],
  ['Full HD', 1920, 1080],
]
// V32: Compare sizes: up to three of them side by side in the panel, at one scale (so they compare), in its middle: each
// one's place and that scale. Too narrow for all (under COMPARE_MIN): fewer, the widest left out first. cap: the height
// the captions take
export const COMPARE: [string, number, number][] = [['iPhone', 393, 852], ['iPad', 768, 1024], ['Desktop', 1440, 900]]
export const COMPARE_MIN = 0.15
const COMPARE_GAP = 12
export type Fitted = { name: string; w: number; h: number; k: number; x: number }
export function fitSizes(panelWidth: number, panelHeight: number, presets: [string, number, number][], cap = 22): Fitted[] {
  let l = presets.slice(0, 3)
  const scale = () => Math.min(1, (panelWidth - COMPARE_GAP * (l.length + 1)) / l.reduce((a, p) => a + p[1], 0), (panelHeight - cap - COMPARE_GAP) / Math.max(...l.map(p => p[2])))
  if (!l.length || panelWidth <= 0 || panelHeight <= 0) return []
  while (l.length > 1 && scale() < COMPARE_MIN) l = (widest => l.filter(p => p !== widest))(l.reduce((a, b) => (b[1] > a[1] ? b : a)))
  const k = Math.max(0.05, scale())
  let x = Math.max(0, (panelWidth - l.reduce((a, p) => a + p[1] * k, 0) - COMPARE_GAP * (l.length - 1)) / 2)
  return l.map(([name, w, h]) => (at => ((x += w * k + COMPARE_GAP), at))({ name, w, h, k, x }))
}
// a typed size: 1440x900, 1440×900, 1440 900 (each 200 to 4000 px)
export function parseSize(s: string): [number, number] | null {
  const m = /^\s*(\d{3,4})\s*[x×*, ]\s*(\d{3,4})\s*$/i.exec(s)
  if (!m) return null
  const [w, h] = [Number(m[1]), Number(m[2])]
  return w >= 200 && h >= 200 && w <= 4000 && h <= 4000 ? [w, h] : null
}

// how many of a double-clicked word's last characters are punctuation after it (Term.tsx): "it." 1, "e.g.," 2, "file.ts" 0;
// all punctuation: none (a "..." stays)
export const wordTrim = (w: string) => (n => (n < w.length ? n : 0))(/[.,:;!?]*$/.exec(w)![0].length)

// the floating bubbles' labels: two letters per bubble, none the same: a name's words without pr, issue and numbers (pr-14176-bound-regen: BR),
// the first two words' initials first (fix-cart-total: FC), then other pairs, then a word's first two letters, then
// its initial and a digit
export const initials = (names: string[]) => {
  const used = new Set<string>()
  return names.map(name => {
    const all = name.split(/[\s_./-]+/).filter(Boolean)
    const w = all.filter(x => !/^(\d+|pr|issue)$/i.test(x))
    const ws = (w.length ? w : all.length ? all : ['?']).map(x => [...x])
    const pairs = ws.flatMap((a, i) => ws.slice(i + 1).map(b => a[0] + b[0]))
    const tries = [...pairs, ...ws.map(a => a.slice(0, 2).join('')), ...[2, 3, 4, 5, 6, 7, 8, 9].map(d => ws[0][0] + d)].map(x => x.toUpperCase())
    const pick = tries.find(x => !used.has(x)) ?? tries[0]
    used.add(pick)
    return pick
  })
}

// #9: what a new, empty Browsers page lists: what listens in each workspace but a Browsers one (its ports, the status
// bar's; own ones aren't there), with .laki.json's name for it and the process, each with its project's name
export type DevServer = { ws: string; wsName: string; project: string; port: number; name?: string; proc?: string }
export const devServers = (ws: WorkspaceView[], projectName: (id: string) => string, wsName: (w: WorkspaceView) => string): DevServer[] =>
  ws.filter(w => w.browser === undefined).flatMap(w => w.ports.map(port => ({ ws: w.id, wsName: wsName(w), project: projectName(w.project), port, name: w.portNames?.[port], proc: w.procs?.[port]?.cmd })))
// a Browsers page's address bar: a URL as it is, a site (example.com, localhost:3000/x, 192.168.1.1) on http(s), else a search
export const browserUrl = (s: string) => {
  const t = s.trim()
  if (!t) return ''
  if (/^(https?:\/\/|about:blank$)/i.test(t)) return t
  if (/^(localhost|\d{1,3}(\.\d{1,3}){3})(:\d+)?(\/\S*)?$/i.test(t)) return `http://${t}` // this Mac, or a device on the network (a router): plain http
  if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(t)) return `https://${t}`
  return `https://duckduckgo.com/?q=${encodeURIComponent(t)}`
}

// ⌘F in the full review: each file's count of the word (lowercase) in its diff's lines (added, removed, the context in
// its hunks; not a hunk's @@ line, nor the + or - in front), case-insensitive and not overlapping as the bar finds it in
// the drawn lines. Only files with one. ponytail: context the expand draws isn't in the hunks, so isn't counted
export function findHits(files: { path: string; hunks?: string[] }[], word: string): Map<string, number> {
  const out = new Map<string, number>()
  if (!word) return out
  for (const f of files) {
    let n = 0
    for (const h of f.hunks ?? [])
      for (const l of h.toLowerCase().split('\n')) if (!l.startsWith('@@')) for (let j = l.indexOf(word, 1); j >= 0; j = l.indexOf(word, j + word.length)) n++
    if (n) out.set(f.path, n)
  }
  return out
}

// the Review tab's files with Unviewed on (only): those not viewed yet, and one just marked (leaving) until the next frame
export const reviewList = <T extends { path: string }>(files: T[], viewed: (p: string) => boolean, only: boolean, leaving: ReadonlySet<string> = new Set()) => (only ? files.filter(f => !viewed(f.path) || leaving.has(f.path)) : files)
// ] and [ in the Review tab: the change (a hunk's @@ head) after or before the one at the top, by each head's top in
// the scroll box less its file's sticky head (0: at the top), in order; -1: none that way
export function hunkNext(tops: number[], dir: 1 | -1, slop = 4) {
  if (dir > 0) return tops.findIndex(t => t > slop)
  return tops.findLastIndex(t => t < -slop)
}

// changed files as a tree (Changes' and the full review's tree view): a folder's row, then what's in it a level down,
// folders first; a folder that holds one folder and no file is one row with it (src/renderer/src); a folded one's
// insides left out. n: how many files are under a folder
export type TreeRow<T> = { dir: string; name: string; depth: number; n: number } | { file: T; depth: number }
type TreeNode<T> = { dirs: Map<string, TreeNode<T>>; files: T[]; n: number }
export function fileTree<T extends { path: string }>(files: T[], folded: ReadonlySet<string> = new Set()): TreeRow<T>[] {
  const node = (): TreeNode<T> => ({ dirs: new Map(), files: [], n: 0 })
  const root = node()
  for (const f of files) {
    let at = root
    for (const part of f.path.split('/').slice(0, -1)) {
      at.n++
      at = at.dirs.get(part) ?? (at.dirs.set(part, node()), at.dirs.get(part)!)
    }
    at.n++
    at.files.push(f)
  }
  const rows: TreeRow<T>[] = []
  const walk = (at: TreeNode<T>, prefix: string, depth: number) => {
    for (const [first, d0] of [...at.dirs].sort(([a], [b]) => a.localeCompare(b))) {
      let name = first
      let d = d0
      while (!d.files.length && d.dirs.size === 1) {
        const [[k, v]] = d.dirs
        name += `/${k}`
        d = v
      }
      const dir = prefix + name
      rows.push({ dir, name, depth, n: d.n })
      if (!folded.has(dir)) walk(d, `${dir}/`, depth + 1)
    }
    for (const f of at.files) rows.push({ file: f, depth })
  }
  walk(root, '', 0)
  return rows
}

// a diff's lines side by side, as GitHub's split view: a context line on both sides, a run of removed lines beside the
// added lines right after it, pair by pair; anything else (a hunk's @@, "\ No newline") across both
export type SplitRow<T> = { left?: T; right?: T; full?: T }
// a ```diff block an agent wrote in a chat (Markdown's): its lines with their kinds, each file's name (the +++ line's, a
// deleted one's ---), and old/new numbers once a @@ head gives them; null when it has no + or - line (plain code then)
export type ProposalLine = { kind: 'file' | 'hunk' | 'add' | 'del' | 'ctx'; text: string; old?: number; new?: number }
export function proposalOf(text: string): ProposalLine[] | null {
  const out: ProposalLine[] = []
  const ls = text.split('\n')
  let old = 0
  let now = 0
  let numbered = false
  let changes = false
  const name = (l: string) => l.slice(4).replace(/\t.*$/, '').trim().replace(/^[ab]\//, '')
  for (let i = 0; i < ls.length; i++) {
    const l = ls[i]
    if (/^(diff --git |index [0-9a-f]+\.\.|new file mode|deleted file mode|similarity index|rename (from|to) )/.test(l)) continue
    // a file's head: --- then +++, before any hunk or with its @@ next (inside a hunk, '-- x' taken out and '++ y' put in read the same)
    if (l.startsWith('--- ') && ls[i + 1]?.startsWith('+++ ') && (!numbered || ls[i + 2]?.startsWith('@@ '))) {
      const to = name(ls[++i])
      out.push({ kind: 'file', text: to === '/dev/null' ? name(l) : to })
      numbered = false
      continue
    }
    const h = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(l)
    if (h) {
      old = +h[1]
      now = +h[2]
      numbered = true
      out.push({ kind: 'hunk', text: l })
    } else if (l.startsWith('\\')) continue // \ No newline at end of file
    else if (l[0] === '+') (changes = true), out.push({ kind: 'add', text: l.slice(1), ...(numbered && { new: now++ }) })
    else if (l[0] === '-') (changes = true), out.push({ kind: 'del', text: l.slice(1), ...(numbered && { old: old++ }) })
    else out.push({ kind: 'ctx', text: l[0] === ' ' ? l.slice(1) : l, ...(numbered && { old: old++, new: now++ }) })
  }
  while (out.length && out[out.length - 1].kind === 'ctx' && !out[out.length - 1].text) out.pop() // the block's last newline
  return changes ? out : null
}

export function splitRows<T extends { old?: number; new?: number }>(lines: T[]): SplitRow<T>[] {
  const rows: SplitRow<T>[] = []
  const del = (l?: T) => !!l && l.old !== undefined && l.new === undefined
  const add = (l?: T) => !!l && l.new !== undefined && l.old === undefined
  for (let i = 0; i < lines.length; ) {
    const l = lines[i]
    if (!del(l) && !add(l)) {
      rows.push(l.old !== undefined ? { left: l, right: l } : { full: l })
      i++
      continue
    }
    const dels: T[] = []
    const adds: T[] = []
    while (del(lines[i])) dels.push(lines[i++])
    while (add(lines[i])) adds.push(lines[i++])
    for (let k = 0; k < Math.max(dels.length, adds.length); k++) rows.push({ left: dels[k], right: adds[k] })
  }
  return rows
}

// U125: a long file's rows (over CUT_OVER) in blocks of about CUT_ROWS, each drawn as it comes near (Diff.tsx DiffRows): cut at
// a hunk's head when one is within CUT_NEAR of the place, never inside a row (a pair of the two columns is one). [from, to)
export const CUT_OVER = 800
export const CUT_ROWS = 400
const CUT_NEAR = 60
export function blocksOf<R>(rows: readonly R[], head: (r: R) => boolean): [number, number][] {
  if (rows.length <= CUT_OVER) return rows.length ? [[0, rows.length]] : []
  const out: [number, number][] = []
  for (let from = 0; from < rows.length; ) {
    let to = from + CUT_ROWS
    if (rows.length - to < CUT_NEAR) to = rows.length // no crumb at the end
    else for (let d = 0; d <= CUT_NEAR; d++) {
      const at = [to - d, to + d].find(i => i < rows.length && head(rows[i]))
      if (at !== undefined) { to = at; break }
    }
    out.push([from, to])
    from = to
  }
  return out
}
// the line numbers a block has, each side's lowest and highest (0, -1: none of that side), and whether one is in it
export type Span = [oldFrom: number, oldTo: number, newFrom: number, newTo: number]
export function spanOf(lines: readonly { old?: number; new?: number }[]): Span {
  const s: Span = [0, -1, 0, -1]
  for (const l of lines) {
    if (l.old !== undefined) (s[1] < 0 && (s[0] = l.old)), (s[1] = l.old)
    if (l.new !== undefined) (s[3] < 0 && (s[2] = l.new)), (s[3] = l.new)
  }
  return s
}
export const inSpan = (s: Span, side: 'old' | 'new', n: number) => (side === 'old' ? n >= s[0] && n <= s[1] : n >= s[2] && n <= s[3])

// a review comment's ```suggestion block (GitHub's: 3 or more backticks or tildes, suggestion the info string's first
// word; unclosed, it runs to the end): the lines it puts in place of the thread's ([]: deletes them), and the comment
// without it. The first one only
export function suggestionOf(body: string): { lines: string[]; rest: string } | null {
  const ls = body.split(/\r?\n/)
  for (let i = 0; i < ls.length; i++) {
    const m = /^( {0,3})(`{3,}|~{3,})[ \t]*suggestion([ \t].*)?$/.exec(ls[i])
    if (!m || (m[2][0] === '`' && m[3]?.includes('`'))) continue
    const close = new RegExp(`^ {0,3}${m[2][0]}{${m[2].length},}[ \\t]*$`)
    let j = i + 1
    while (j < ls.length && !close.test(ls[j])) j++
    const indent = new RegExp(`^ {0,${m[1].length}}`)
    return { lines: ls.slice(i + 1, j).map(l => l.replace(indent, '')), rest: [...ls.slice(0, i), ...ls.slice(j + 1)].join('\n').trim() }
  }
  return null
}

// the new file's last n lines in a review comment's diff hunk (GitHub's diffHunk ends at the comment's line): what the
// review saw there; null: the hunk has fewer
export function reviewedLines(hunk: string, n: number): string[] | null {
  const ls = hunk.split(/\r?\n/)
  if (ls.at(-1) === '') ls.pop()
  const right = ls.filter(l => !/^(@@|-|\\)/.test(l)).map(l => l.slice(1))
  return n > 0 && right.length >= n ? right.slice(-n) : null
}

// the unchanged lines between a file's hunks, as GitHub's expand shows them (the full review's arrows): before each hunk,
// then after the last; lines from..to of the new file (none when to < from), the old file's number is the new one's +
// shift. heads: each hunk's @@ line; total: the new file's lines (unknown: Infinity)
export type Gap = { from: number; to: number; shift: number }
export function gapsOf(heads: string[], total: number): Gap[] {
  const out: Gap[] = []
  let newEnd = 0
  let shift = 0
  for (const h of heads) {
    const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(h)
    if (!m) continue
    const [a, b, c, d] = [+m[1], m[2] === undefined ? 1 : +m[2], +m[3], m[4] === undefined ? 1 : +m[4]]
    const oldStart = b ? a : a + 1 // an empty side's number is the line before it
    const newStart = d ? c : c + 1
    out.push({ from: newEnd + 1, to: newStart - 1, shift: oldStart - newStart })
    newEnd = newStart + d - 1
    shift = oldStart + b - 1 - newEnd
  }
  out.push({ from: newEnd + 1, to: total, shift })
  return out
}

// a review suggestion as an edit: lines start..end (from 1) were seen, become lines
export type Suggestion = { start: number; end: number; seen: string[]; lines: string[] }
const piecesOf = (text: string) => text.split(/(?<=\n)/) // each line with its own ending, the last one's maybe none
const bare = (p: string) => p.replace(/\r?\n$/, '')
export const linesAt = (text: string, start: number, end: number) => piecesOf(text).slice(start - 1, end).map(bare)
export const sameLines = (a?: string[] | null, b?: string[] | null) => !!a && !!b && JSON.stringify(a) === JSON.stringify(b)

// suggestions put in a file's text, bottom-up so the line numbers hold: each one's lines must still be what the review
// saw, else it throws and nothing changes. New lines take the replaced ones' line endings (else the file's), the last
// one its last's; the file ends with a newline only if it did
export function applySuggestions(text: string, edits: Suggestion[]) {
  const ps = piecesOf(text)
  const down = [...edits].sort((a, b) => b.start - a.start)
  down.forEach((e, i) => {
    if (i && e.end >= down[i - 1].start) throw new Error('two suggestions on the same lines: apply them one at a time')
    const now = ps.slice(e.start - 1, e.end)
    if (e.start < 1 || e.end < e.start || e.end > ps.length || !sameLines(now.map(bare), e.seen)) throw new Error('changed since the review')
    const eol = (now.find(p => p.endsWith('\n')) ?? text).includes('\r\n') ? '\r\n' : '\n'
    const last = now.at(-1)!.slice(bare(now.at(-1)!).length)
    ps.splice(e.start - 1, now.length, ...e.lines.map((l, k) => l + (k === e.lines.length - 1 ? last : eol)))
  })
  const out = ps.join('')
  return !text || text.endsWith('\n') ? out : out.replace(/\r?\n$/, '')
}

// bytes as base64, a chunk at a time (a recording's WAV: voice.ts, the talk pill's)
export const base64 = (b: Uint8Array) => {
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}
// Voice's recording as a WAV file (voice.ts, for OpenRouter's speech-to-text): one channel of samples (-1..1) as 16-bit PCM
export function wavOf(samples: Float32Array, rate: number) {
  const b = new DataView(new ArrayBuffer(44 + samples.length * 2))
  const str = (at: number, s: string) => [...s].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0)))
  str(0, 'RIFF')
  b.setUint32(4, 36 + samples.length * 2, true)
  str(8, 'WAVEfmt ')
  b.setUint32(16, 16, true) // the fmt chunk's size
  b.setUint16(20, 1, true) // PCM
  b.setUint16(22, 1, true) // one channel
  b.setUint32(24, rate, true)
  b.setUint32(28, rate * 2, true) // bytes a second
  b.setUint16(32, 2, true) // bytes a sample
  b.setUint16(34, 16, true) // bits
  str(36, 'data')
  b.setUint32(40, samples.length * 2, true)
  samples.forEach((v, i) => b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 0x7fff, true))
  return new Uint8Array(b.buffer)
}

// a shell's command (vim, a server, a REPL) spins its first SHELL_SPIN ms only, then shows as idle: it may run for
// good. An agent, and one typed in a shell (runs), spins its whole turn. App re-renders as one crosses it (spinsUntil)
export const SHELL_SPIN = 5000
const shellish = (t: TabView) => (t.kind === 'shell' || t.kind === 'dev') && !t.runs // a terminal or the run tab; not one running an agent
const quiet = (t: TabView, now: number) => t.status === 'running' && shellish(t) && !!t.runAt && now - t.runAt >= SHELL_SPIN
// U364: its turn over, its background tasks (the meters': claude's alone say them) not: at work, whatever settings.bgHold
// is (that holds the done telling only, bgHold.ts) and however long they run
export const bgNow = (t: TabView) => t.status === 'idle' && !t.asleep && !!(t.bgHold || t.background?.now.length)
export const shownStatus = (t: TabView, now = Date.now()) => (quiet(t, now) ? 'idle' : bgNow(t) ? 'running' : t.status)
export const spins = (t: TabView, now = Date.now()) => shownStatus(t, now) === 'running'
// when the next shell stops spinning (ms from now), or undefined: none will
export function spinsUntil(tabs: TabView[], now = Date.now()) {
  const left = tabs.filter(t => t.status === 'running' && shellish(t) && t.runAt && !quiet(t, now)).map(t => t.runAt! + SHELL_SPIN - now)
  return left.length ? Math.max(0, Math.min(...left)) : undefined
}

// Needs you (Needs.tsx), ⌘J and the bubbles: a done tab is stale once it's been done (needAt) staleAfter minutes
// (settings.staleAfter; unset STALE_AFTER; 0 never); a waiting one never is, nor one looping (it's at work)
export const STALE_AFTER = 30
export const isStale = (t: TabView, after = STALE_AFTER, now = Date.now()) => t.status !== 'waiting' && !t.loop && !t.riskHeld && after > 0 && !!t.needAt && now - t.needAt >= after * 60e3
// waiting first, the starred ones before the rest (U67), each the oldest first (one with no time yet last); then done,
// the newest first: fresh ones, then stale ones. ⌘J reads this same list
export function needsSorted(tabs: TabView[], after = STALE_AFTER, now = Date.now()) {
  const oldest = (a: TabView, b: TabView) => Number(!!b.starred && b.status === 'waiting') - Number(!!a.starred && a.status === 'waiting') || (a.needAt ?? Infinity) - (b.needAt ?? Infinity)
  const newest = (a: TabView, b: TabView) => (b.needAt ?? 0) - (a.needAt ?? 0)
  const asks = (t: TabView) => t.status === 'waiting' || !!t.riskHeld // U50: a held turn waits for you as a question does
  const done = tabs.filter(t => !asks(t)).sort(newest)
  return [...tabs.filter(asks).sort(oldest), ...done.filter(t => !isStale(t, after, now)), ...done.filter(t => isStale(t, after, now))]
}

// U141: what ⌘J walks: everything Needs you has that waits for an answer, the tabs first (sorted: needsSorted's), then the
// windows agents put up, the bots and the workflow runs that ask; the finished tabs last
export type Wait = { kind: 'tab' | 'popup' | 'bot' | 'run'; id: string }
export const waitLine = (sorted: TabView[], popups: { id: string }[], bots: { id: string }[], runs: { id: string }[]): Wait[] => {
  const as = (kind: Wait['kind'], l: { id: string }[]) => l.map((x): Wait => ({ kind, id: x.id }))
  const asks = (t: TabView) => t.status === 'waiting' || !!t.riskHeld
  return [...as('tab', sorted.filter(asks)), ...as('popup', popups), ...as('bot', bots), ...as('run', runs), ...as('tab', sorted.filter(t => !asks(t)))]
}
// the one after where you are (here: a tab's, a bot's or a run's id), round to the first; undefined: nothing waits
export const nextIn = (line: Wait[], here?: string): Wait | undefined => line[(line.findIndex(x => x.id === here) + 1) % (line.length || 1)]

// dialogs one at a time (extension tools' asks): the first is on screen; drop: answered or gone, true when it was the
// one on screen; front: a notification's click brings one first, the one on screen back to second
export class Line<T extends { req: string }> {
  items: T[] = []
  get first(): T | undefined {
    return this.items[0]
  }
  add(t: T) {
    this.items.push(t)
  }
  has(req: string) {
    return this.items.some(x => x.req === req)
  }
  drop(req: string) {
    const i = this.items.findIndex(x => x.req === req)
    if (i >= 0) this.items.splice(i, 1)
    return i === 0
  }
  front(req: string) {
    const i = this.items.findIndex(x => x.req === req)
    if (i > 0) this.items.unshift(...this.items.splice(i, 1))
    return i > 0
  }
}

// a plan limit nearly used (App, on each of Usage.tsx's minute reads): a window (agent, account, label) at `at`% or more
// now and below it at the last reading (last: each window's then; none, as the app opens: past it already counts),
// unless told for this reset (told: each window's reset when it was said; within an hour is the same one, as Codex's may
// come from "in n seconds"). A window past its reset is at 0; one with a note (an amount, extra usage) isn't a limit.
// seen: last as it is now
export { USAGE_AT } from '../../shared/types.ts'
export type LimitHit = { id: string; r: AgentUsage; w: UsageWindow; used: number }
export function limitsCrossed(rows: AgentUsage[], at: number, last: Record<string, number>, told: Record<string, number>, now = Date.now()) {
  const seen = { ...last }
  const hits: LimitHit[] = []
  for (const r of rows)
    for (const w of r.windows) {
      if (w.note) continue
      const id = `${r.agent}:${r.account ?? HOME_ACCOUNT}:${w.label}`
      const used = w.resets && w.resets <= now ? 0 : w.used
      const was = last[id]
      seen[id] = used
      if (used >= at && (was === undefined || was < at) && !(id in told && Math.abs(told[id] - (w.resets ?? 0)) < 3600_000)) hits.push({ id, r, w, used })
    }
  return { hits, seen }
}
// "Claude Code · 5-hour limit at 92% · resets 5:00 PM": the account named when the agent has several
export function limitText({ r, w, used }: LimitHit, rows: AgentUsage[], now = Date.now()) {
  const who = [AGENT_NAMES[r.agent as Agent] ?? r.agent, rows.filter(x => x.agent === r.agent).length > 1 && r.name].filter(Boolean).join(' · ')
  const at = w.resets && new Date(w.resets)
  const when = at && at.toLocaleString([], { ...(at.toDateString() === new Date(now).toDateString() ? {} : { weekday: 'short' as const }), hour: 'numeric', minute: '2-digit', ...hc() })
  return `${who} · ${w.label} limit at ${used}%${when ? ` · resets ${when}` : ''}`
}

// a delayed start in words (wsNew startAt): Starts Fri 09:00, Starts at the limit reset ~14:20, or why it didn't
export function pendingWords(p: PendingView, long = false) {
  if (p.failed) return `Didn't start: ${p.failed}`
  if (p.limit) return `Starts at the limit reset${p.at ? ` ~${clock(p.at)}` : ''}`
  return p.at ? `Starts ${new Date(p.at).toLocaleString([], { weekday: 'short', ...(long && { day: 'numeric', month: 'short' }), hour: '2-digit', minute: '2-digit', ...hc() })}` : 'Starts later'
}
// the Words sidebar style (Settings' SIDE_STYLES 'words'): a row's second line says the one thing that matters most,
// the first of these that applies; its first line one PR pill (prPill) instead of the marks. The palette and the peek
// card can say the same (ROW_WORDS)
export const ROW_WORDS = { asks: 'Asks', pick: 'Asks you to pick', ci: 'CI failing', conflict: 'Conflicts with', changes: 'Changes requested by', working: 'Working', background: 'Working in the background', done: 'Done', unseen: 'not looked at', ready: 'Ready to merge' }
export type RowTone = 'waiting' | 'error' | 'running' | 'done' | 'muted'
export type RowFact = { kind: 'asks' | 'gitop' | 'ci' | 'conflict' | 'changes' | 'working' | 'done' | 'ready' | 'later' | 'branch'; text: string; tone: RowTone; since?: number; note?: string } // since: a turn's start, its time after the words; note: the agent's progress after that
export function rowFact(w: { branch?: string; base?: string; pr?: PR; stat?: Stat; pending?: PendingView; gitOp?: GitOp }, tabs: TabView[]): RowFact {
  const agents = tabs.filter(t => t.kind === 'agent' || t.runs)
  const asks = agents.find(t => t.status === 'waiting')
  if (asks) return { kind: 'asks', text: asks.ask?.question ? `${ROW_WORDS.asks}: ${asks.ask.question}` : ROW_WORDS.pick, tone: 'waiting' }
  if (w.gitOp) return { kind: 'gitop', text: `${opWords(w.gitOp)} · ${opLeft(w.gitOp)}`, tone: w.gitOp.conflicts.length ? 'error' : 'waiting' }
  const pr = w.pr?.state === 'OPEN' ? w.pr : undefined
  if (pr?.checks === 'fail') return { kind: 'ci', text: (c => (c ? `${pr.failedOptional ? 'Optional failed' : ROW_WORDS.ci} · ${c}` : ROW_WORDS.ci))(pr.list?.find(c => c.state === 'fail')?.name), tone: pr.failedOptional ? 'waiting' : 'error' }
  if (pr?.conflict) return { kind: 'conflict', text: `${ROW_WORDS.conflict} ${pr.base || w.base || 'its base'}`, tone: 'error' }
  if (pr?.review === 'CHANGES_REQUESTED' || pr?.changes?.length) return { kind: 'changes', text: `${ROW_WORDS.changes} ${pr.changes?.join(', ') || 'a reviewer'}`, tone: 'error' }
  const working = agents.find(t => t.status === 'running')
  if (working) {
    const p = working.progress
    return { kind: 'working', text: ROW_WORDS.working, tone: 'running', since: working.runAt, ...(p && { note: p.note || `${p.pct}%` }) }
  }
  const bg = agents.find(bgNow)
  if (bg) return { kind: 'working', text: ROW_WORDS.background, tone: 'running', since: bg.bgHold }
  if (agents.some(t => t.done && t.status === 'idle')) {
    const stat = w.stat && (w.stat.add || w.stat.del) ? `+${w.stat.add} −${w.stat.del}` : ''
    return { kind: 'done', text: [ROW_WORDS.done, stat, ROW_WORDS.unseen].filter(Boolean).join(' · '), tone: 'done' }
  }
  if (pr && !pr.draft && pr.checks !== 'pending' && pr.checks !== 'cancelled' && (pr.review === 'APPROVED' || (!pr.review && !!pr.approved?.length))) return { kind: 'ready', text: ROW_WORDS.ready, tone: 'done' }
  if (w.pending) return { kind: 'later', text: pendingWords(w.pending), tone: w.pending.failed ? 'error' : 'muted' }
  return { kind: 'branch', text: w.branch || 'folder', tone: 'muted' }
}
// a PR's number as its forge writes it (a GitLab MR's !n), and its name: PR #n, MR !n
export const prNo = (pr: Pick<PR, 'number' | 'forge'>) => (pr.forge === 'gitlab' ? `!${pr.number}` : `#${pr.number}`)
export const prName = (pr: Pick<PR, 'number' | 'forge'>) => `${pr.forge === 'gitlab' ? 'MR' : 'PR'} ${prNo(pr)}`
export const forgeName = (pr?: Pick<PR, 'forge'>) => (pr?.forge === 'gitlab' ? 'GitLab' : 'GitHub')
// the Words style's one PR pill: #n and how it stands
export function prPill(pr: PR): { text: string; tone: RowTone | 'merged' } {
  const n = prNo(pr)
  if (pr.state === 'MERGED') return { text: `${n} merged`, tone: 'merged' }
  if (pr.state !== 'OPEN') return { text: `${n} closed`, tone: 'muted' }
  if (pr.draft) return { text: `${n} draft`, tone: 'muted' }
  if (pr.queued) return { text: `${n} queued`, tone: 'running' } // R231: GitHub's own
  if (pr.conflict) return { text: `${n} ⚠`, tone: 'error' }
  if (pr.checks === 'fail') return pr.failedOptional ? { text: `${n} !`, tone: 'waiting' } : { text: `${n} ✕`, tone: 'error' }
  if (pr.checks === 'pass') return { text: `${n} ✓`, tone: 'done' }
  return { text: n, tone: pr.checks === 'pending' ? 'running' : 'muted' }
}

// fuzzy: the query's characters in order; contiguous runs and word starts score higher
export function fuzzy(q: string, s: string): number {
  q = q.toLowerCase()
  s = s.toLowerCase()
  if (!q) return 1
  let score = 0
  let j = 0
  let prev = -2
  for (let i = 0; i < s.length && j < q.length; i++) {
    if (s[i] !== q[j]) continue
    score += 1 + (i === prev + 1 ? 2 : 0) + (i === 0 || /[\s/\-_.]/.test(s[i - 1]) ? 3 : 0)
    prev = i
    j++
  }
  return j === q.length ? score - s.length * 0.01 : 0
}

// the palette's groups (⌘K), each under a heading: with nothing typed, what the focused workspace needs next (for),
// every other tab that needs you, the last few picked, then workspaces, tabs and actions as given; typing matches
// everything as before (fuzzy over the label and hint, a recent pick a little ahead), the suggestions first when they
// match, then each kind under its heading, the best match's group first. A PR or issue link pasted matches only the items
// whose find has that link (a workspace's PR, issue and related ones), its /files or #comment tail aside
export type PalKind = 'for' | 'needs' | 'ws' | 'tab' | 'place' | 'action' | 'setting' // place (F79): a project's page, a scheduled task, a workflow, by name: only as you type
const PAL_HEADS: Record<Exclude<PalKind, 'for'>, string> = { needs: 'Needs you', ws: 'Workspaces', tab: 'Tabs', place: 'Go to', action: 'Actions', setting: 'Settings' }
export const PAL_RECENT = 30 // laki.recent's length
export const linkKey = (s: string) => /^\s*(https?:\/\/\S+?\/(?:pull|issues|merge_requests|pull-requests)\/\d+)(?:[/?#]\S*)?\s*$/i.exec(s)?.[1].toLowerCase() // GitHub's, GitLab's, Bitbucket's
// visits: workspaces by when you last opened one (from anywhere: the sidebar, ⌘J, a link), newest first, the one you're in
// left out: Recent's workspaces in that order, ahead of what ⌘K ran last; typed, a close call goes to the newer visit
export function paletteGroups<T extends { label: string; hint?: string; kind?: PalKind; find?: string[]; ws?: string }>(items: T[], q: string, recent: string[], forName = 'this workspace', recentMax = 8, visits: string[] = []): { head: string; items: T[] }[] {
  const kind = (x: T): PalKind => x.kind ?? 'action'
  const head = (k: PalKind) => (k === 'for' ? `For ${forName}` : PAL_HEADS[k])
  const of = (k: PalKind, xs: T[]) => ({ head: head(k), items: xs.filter(x => kind(x) === k) })
  const top = (x: T) => kind(x) === 'for' || kind(x) === 'needs'
  const visit = (x: T) => (kind(x) === 'ws' && x.ws ? visits.indexOf(x.ws) : -1)
  if (!q.trim()) {
    const been = visits.flatMap(id => items.filter(x => kind(x) === 'ws' && x.ws === id).slice(0, 1))
    const rec = [...been, ...recent.flatMap(l => items.filter(x => x.label === l && !top(x) && !(visits.length && kind(x) === 'ws')).slice(0, 1))].slice(0, recentMax)
    const rest = items.filter(x => !rec.includes(x))
    return [of('for', items), of('needs', items), { head: 'Recent', items: rec }, of('ws', rest), of('tab', rest), of('action', rest)].filter(g => g.items.length)
  }
  const score = new Map<T, number>()
  const link = linkKey(q)
  const name = q.trim().toLowerCase()
  for (const x of items) {
    if (kind(x) === 'setting') {
      if (!link) score.set(x, x.label.toLowerCase() === name ? 100 : fuzzy(q, x.label) / 2) // F61: found by its words already (paletteSettings.ts); its group after an action that fits as well
      continue
    }
    if (link) {
      if (x.find?.some(u => linkKey(u) === link)) score.set(x, 1)
      continue
    }
    const all = `${x.label} ${x.hint ?? ''}`
    const s = fuzzy(q, all) && fuzzy(q, x.label) + 0.5 * fuzzy(q, all)
    const r = recent.indexOf(x.label)
    const v = visit(x)
    const named = (kind(x) === 'place' ? x.label.slice(x.label.indexOf(': ') + 2) : x.label.split(': ')[0]).toLowerCase() === name // its name as typed: Board, not onboarding-screens; a place's is after its word (Project: shop)
    if (s > 0) score.set(x, s + Math.max(r < 0 ? 0 : PAL_RECENT - r, v < 0 ? 0 : PAL_RECENT - v) * 0.1 + (named ? 100 : 0)) // a recent one wins a close call, not a much better match
  }
  const hits = [...score.keys()].sort((a, b) => score.get(b)! - score.get(a)!)
  // the best match's group first (Enter picks it); the suggestions ahead of an equal one
  return (['for', 'needs', 'ws', 'tab', 'place', 'action', 'setting'] as const).map(k => of(k, hits)).filter(g => g.items.length).sort((a, b) => score.get(b.items[0])! - score.get(a.items[0])!)
}

// q's characters in order in s, case aside: a score (contiguous runs and word starts count more) and
// where they matched; null when they don't
function fileMatch(q: string, s: string) {
  const ls = s.toLowerCase()
  const hits: number[] = []
  let score = 0
  let j = 0
  for (const c of q) {
    j = ls.indexOf(c, j)
    if (j < 0) return null
    const start = j === 0 || '/_-. '.includes(s[j - 1]) || (s[j] !== ls[j] && s[j - 1] === ls[j - 1])
    score += 1 + (hits.at(-1) === j - 1 ? 3 : 0) + (start ? 2 : 0)
    hits.push(j++)
  }
  return { score, hits }
}

// the files matching q best: its letters in the file name first, else anywhere in the path
// ponytail: greedy first match per letter, not the best alignment; fine for picking files
export function findFiles(q: string, files: string[], max = 60, budgetMs = Infinity) {
  q = q.toLowerCase().replace(/\s+/g, '')
  if (!q) return files.slice(0, max).map(path => ({ path, hits: [] as number[] }))
  const out: { path: string; hits: number[]; score: number }[] = []
  const t0 = performance.now()
  for (let i = 0; i < files.length; i++) {
    if (!(i & 511) && i && performance.now() - t0 > budgetMs) break // a big repo's every key: what it has by then
    const path = files[i]
    const at = path.lastIndexOf('/') + 1
    const b = fileMatch(q, path.slice(at))
    const m = b ? { score: b.score * 2 + 10, hits: b.hits.map(h => h + at) } : fileMatch(q, path)
    if (m) out.push({ path, hits: m.hits, score: m.score - path.length * 0.02 })
  }
  return out.sort((a, b) => b.score - a.score).slice(0, max)
}

// U185: the Files tab's search: ⌘P's ranking, what git ignores after the rest; total: how many match, none known once its
// time ran out (a big repo's: what it has by then)
export function searchFiles(q: string, files: string[], ignored: string[], max = 200, budgetMs = 40) {
  const end = performance.now() + budgetMs
  const all = [files, ignored].flatMap((l, i) => findFiles(q, l, Infinity, end - performance.now()).map(f => ({ ...f, ign: i === 1 })))
  return { found: all.slice(0, max), total: performance.now() > end ? undefined : all.length }
}

// T17: a box's @: findFiles with the matched characters as [from, to) runs to bold, 50 ms at most per key
export const fuzzyFiles = (paths: string[], query: string, max = 8, budgetMs = 50) =>
  findFiles(query, paths, max, budgetMs).map(f => ({ path: f.path, ranges: f.hits.reduce<[number, number][]>((r, h) => ((l => (l && l[1] === h ? (l[1] = h + 1) : r.push([h, h + 1])))(r.at(-1)), r), []) }))
// the folders above some files, each with its slash (src/, src/ui/): a box's @ offers them too
// kept per list (a box's files stay one array between keys): 20,000 paths aren't split again at each one
const folders = new WeakMap<readonly string[], string[]>()
export function foldersOf(paths: readonly string[]) {
  let f = folders.get(paths)
  if (!f) folders.set(paths, (f = [...new Set(paths.flatMap(p => p.split('/').slice(0, -1).map((_, i, a) => `${a.slice(0, i + 1).join('/')}/`)))]))
  return f
}

// @ in Reader's box: one of your workspaces or projects by its id (the one it's in left out; Terminals and Browsers
// have none). As it's sent, a line for each @id in the text tells the agent what it is and how to reach it: context,
// nothing started
export type Mention = { token: string; label: string; sub: string; line: string; off?: string /* U14: a bot can't act there: why */; id?: string /* U21: the exact one when token is a handle */ }
export function mentionsOf(v: Pick<View, 'workspaces' | 'projects' | 'tabs'> | null | undefined, here?: string): Mention[] {
  if (!v) return []
  const projects = v.projects.filter(p => !p.kind && !p.archived)
  const ws = v.workspaces.filter(w => !w.archived && !w.term && w.id !== here && projects.some(p => p.id === w.project))
  const where = (path: string, host?: string) => `folder ${host ? `${host}:` : ''}${path}`
  return [
    ...ws.map(w => {
      const p = projects.find(p => p.id === w.project)!
      const agents = v.tabs.filter(t => t.workspace === w.id && t.kind === 'agent').map(t => t.name)
      const name = w.name && w.name !== w.id ? `"${w.name}", ` : ''
      return { token: w.id, label: w.name || w.id, sub: `workspace · ${p.name}`, line: `[Laki workspace @${w.id}: ${name}project ${p.name}, ${where(w.path, w.host)}${w.branch ? `, branch ${w.branch}` : ''}${agents.length ? `, agents ${agents.join(', ')}` : ''}. Context only: message its agent with laki send ${w.id} "…", see its changes with laki diff ${w.id}]` }
    }),
    ...projects.map(p => {
      const its = ws.filter(w => w.project === p.id).map(w => w.id)
      return { token: p.id, label: p.name, sub: 'project', line: `[Laki project @${p.id}: ${p.name}, ${where(p.path, p.host)}${its.length ? `, workspaces ${its.slice(0, 12).join(', ')}${its.length > 12 ? '…' : ''}` : ''}. Context only]` }
    }),
  ]
}
// U14: @ in a bot's chat: another bot, a project or a workspace by its exact id, bots first; sent with a Mentioned: block
// at the end (each one's kind, name and id; a workspace's branch and project), so it acts on that one, never a guess by
// name. off: a project, or a workspace's, outside its ticked Projects (it can't act there). A bot named is context only:
// never messaged by it
// U21: its handle is its name, lowercase, its letters and digits (any script: Cyrillic too) joined by -; taken already:
// its id when that reads as words (a workspace's fix-login-2), else the name and its id's first 4; the Mentioned: line
// keeps the exact id
export const slugOf = (name: string) => (name.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join('-')
export function mentionSlug(name: string, id: string, used: Set<string>) {
  const base = slugOf(name) || id.toLowerCase()
  const s = [base, ...(/^[\p{L}\p{N}]+(-[\p{L}\p{N}]+)+$/u.test(id) ? [id.toLowerCase()] : []), `${base}-${id.slice(0, 4).toLowerCase()}`, `${base}-${id.toLowerCase()}`].find(x => !used.has(x))!
  used.add(s)
  return s
}
export function botMentionsOf(v: Pick<View, 'workspaces' | 'projects' | 'bots'> | null | undefined, bot: { id: string; projects?: string[] }): Mention[] {
  if (!v) return []
  const projects = v.projects.filter(p => !p.kind && !p.archived)
  const off = (p: string) => (bot.projects?.length && !bot.projects.includes(p) ? 'outside its Projects: it can\'t act there' : undefined)
  const ws = v.workspaces.filter(w => !w.archived && !w.term && projects.some(p => p.id === w.project))
  const used = new Set<string>()
  return [
    ...(v.bots ?? []).filter(x => x.id !== bot.id).map(x => ({ token: mentionSlug(x.name, x.id, used), id: x.id, label: x.name, sub: 'bot', line: `- bot "${x.name}" (id ${x.id})` })),
    ...projects.map(p => ({ token: mentionSlug(p.name, p.id, used), id: p.id, label: p.name, sub: 'project', line: `- project "${p.name}" (id ${p.id})`, ...(off(p.id) && { off: off(p.id) }) })),
    ...ws.map(w => {
      const p = projects.find(p => p.id === w.project)!
      return { token: mentionSlug(w.name || w.id, w.id, used), id: w.id, label: w.name || w.id, sub: `workspace · ${p.name}`, line: `- workspace "${w.name || w.id}" (id ${w.id}${w.branch ? `, branch ${w.branch}` : ''}, project ${p.id})`, ...(off(p.id) && { off: off(p.id) }) }
    }),
  ]
}
// the @handles a text names (any script), lowercase, a trailing . or - (a sentence's) off
const handlesIn = (text: string) => new Set([...text.matchAll(/(?:^|\s)@([\p{L}\p{N}._-]+)/gu)].map(m => m[1].replace(/[.-]+$/, '').toLowerCase()))
// U21: the ones a text names, once each: by handle, by exact id or by its name typed as one (@Dashcraft-Maintainer), a
// name never standing for another's handle
export const mentionsIn = (text: string, ms: Mention[]) =>
  (named => (tokens => ms.filter((m, i) => (named.has(m.token.toLowerCase()) || (!!m.id && named.has(m.id.toLowerCase())) || (named.has(slugOf(m.label)) && !tokens.has(slugOf(m.label)))) && ms.findIndex(x => x.token === m.token) === i))(new Set(ms.map(m => m.token.toLowerCase()))))(handlesIn(text)) // a name's slug only when no handle is it (that one's)
export function withBotMentions(text: string, ms: Mention[]) {
  const named = mentionsIn(text, ms)
  return named.length ? `${text}\n\nMentioned:\n${named.map(m => m.line).join('\n')}` : text
}
// the text as sent: a line for each @id it names (a workspace's and a project's when they share one), once each
export function withMentions(text: string, ms: Mention[]) {
  const named = handlesIn(text)
  const lines = [...new Set(ms.filter(m => named.has(m.token.toLowerCase())).map(m => m.line))]
  return lines.length ? `${text}\n\n${lines.join('\n')}` : text
}

// the prompt boxes' completion (PromptInput's complete): @ a file, # a PR or issue, after the start or a space; / a
// prompt template at the start of a line. The trigger the caret is in, its word so far and where it starts
export type Trigger = { ch: '@' | '#' | '/'; q: string; from: number }
// ms (U21: a box of mentions): an @ stays open past a space while its words still match a name (@Dashcraft M); its
// words after the last @ on the line, 60 characters at most
const spaced = (before: string, ms: Pick<Mention, 'label' | 'token'>[]) => {
  const at = before.lastIndexOf('@')
  const q = at < 0 ? '' : before.slice(at + 1)
  return (at === 0 || /\s/.test(before[at - 1] ?? '')) && q.length <= 60 && /\s/.test(q) && q.trim() && !/[\n#]/.test(q) && ms.some(x => mentionHit(x, q.toLowerCase())) ? ['', '', '@', q] : null
}
// a file's lines after its name, @src/app.ts#10-25 or #42 (a box of files only): the words before it, and the range, its
// smaller number first; # alone, none yet
export function lineRange(q: string): { q: string; from?: number; to?: number } | undefined {
  const m = /#(\d*)(?:-(\d*))?$/.exec(q)
  const [a, b] = m ? [Number(m[1]), Number(m[2] ?? 0)].filter(Boolean).sort((x, y) => x - y) : []
  return m ? { q: q.slice(0, m.index), ...(a && { from: a, to: b ?? a }) } : undefined
}
// files: a box that has files beside its mentions (the Reader's): a file's lines there too
export function triggerAt(v: string, caret: number, ms?: Pick<Mention, 'label' | 'token'>[], files = !ms): Trigger | null {
  const before = v.slice(0, caret)
  const m = /(^|\s)([@#])([^\s@#]*)$/.exec(before) ?? (ms && spaced(before, ms)) ?? (files ? /(^|\s)(@)([^\s@#]+#\d*(?:-\d*)?)$/.exec(before) : null)
  // T17: not inside `code` or a ``` block (an odd count of backticks before it), where an @ is the text's own
  if (m && m[2] === '@' && (before.match(/`/g)?.length ?? 0) % 2) return null
  if (m) return { ch: m[2] as '@' | '#', q: m[3], from: caret - m[3].length - 1 }
  const s = /(^|\n)\/([^\s/]*)$/.exec(before)
  return s ? { ch: '/', q: s[2], from: caret - s[2].length - 1 } : null
}
export type Ref = { closed?: true; n: number; title: string; url: string; kind: 'PR' | 'issue'; assignees?: string[]; prs?: { number: number; state: string }[]; repo?: string; blocked?: number; in?: string /* A195: the workspace started from it */ } // repo: owner/name, when the project has several GitHub remotes; blocked: the open issues it waits on
// an issue's row: its repo (several remotes: upstream's #42 isn't origin's), who has it and the PRs that close it (#12
// draft), so you don't start what someone already does
// C63: a Browsers page lent to an agent: whose it is now and till when (the view's lends)
export const untilSay = (u?: 'turn' | 'none' | number) => (u === 'none' ? 'until you take it back' : typeof u === 'number' ? `until ${new Date(u).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, each step moves it` : 'until its turn ends')
export const lentTo = (view: Pick<View, 'lends' | 'workspaces'> | null, browser: string) =>
  (l => l && ((name: string) => ({ ws: l.ws, name, says: `used by ${name}`, tip: `${name} is using this page ${untilSay(l.until)}` }))((w => (w ? wsShown(w) : l.ws))(view!.workspaces.find(x => x.id === l.ws))))(view?.lends?.find(x => x.browser === browser))
// the bots that may work in a project: on, with every project or this one (Give to bot…, C61's Send to bot)
export const botsFor = (view: Pick<View, 'bots' | 'settings'> | null, project: string) => (view && botsOn(view.settings) ? (view.bots ?? []).filter(b => !b.off && (!b.projects?.length || b.projects.includes(project))) : [])
const refSub = (r: Ref) => [r.repo, r.kind, r.closed && 'closed', r.in && `in ${r.in}`, r.assignees?.length ? r.assignees.map(a => `@${a}`).join(', ') : '', r.prs?.length ? r.prs.map(q => `#${q.number} ${q.state}`).join(', ') : ''].filter(Boolean).join(' · ')
// the rows a trigger offers, 8 at most: files (changed ones first when nothing is typed), refs by number or title words,
// templates by name
// U21: a mention's name or handle has the words typed (a space in them: a - in the handle)
const mentionHit = (m: Pick<Mention, 'label' | 'token'>, q: string) => m.label.toLowerCase().includes(q) || m.token.toLowerCase().includes(q.trim().replace(/\s+/g, '-'))
// U21: @'s rows: by kind (Bots, Projects, Workspaces: a head over each), names starting with the words first; each kind
// gets 4 of the max before the rest fill it (projects never hide the bots); off: its pill, before it's picked
function mentionRows(ms: Mention[], q: string, max: number) {
  const group = (m: Mention) => (m.sub === 'bot' ? 'Bots' : m.sub === 'project' ? 'Projects' : 'Workspaces')
  const order = ['Bots', 'Projects', 'Workspaces']
  const starts = (m: Mention) => (m.label.toLowerCase().startsWith(q.trim()) || m.token.toLowerCase().startsWith(q.trim().replace(/\s+/g, '-')) ? 0 : 1)
  const hits = ms.filter(m => mentionHit(m, q)).map((m, i) => ({ m, i })).sort((a, b) => order.indexOf(group(a.m)) - order.indexOf(group(b.m)) || starts(a.m) - starts(b.m) || a.i - b.i).map(x => x.m)
  const keep = new Set(order.flatMap(g => hits.filter(m => group(m) === g).slice(0, 4)))
  for (const m of hits) if (keep.size < max) keep.add(m)
  return hits.filter(m => keep.has(m)).map(m => ({ label: m.label, sub: `${m.sub} · @${m.token}`, value: `@${m.token}`, group: group(m), ...(m.off && { off: m.off }) }))
}
export type AgentCommand = { name: string; sub: string; skill?: boolean; plugin?: string; builtin?: boolean } // the daemon's agentCommands: /name (codex's skills $name)
export function completions(t: Trigger, o: { files?: string[]; changed?: string[]; refs?: Ref[]; older?: Ref[] /* F120: GitHub's search for its words: under the ones already here */; templates?: Template[]; commands?: AgentCommand[]; mentions?: Mention[]; secret?: boolean; lines?: Record<string, number> /* files' line counts, the ones read */ }, max = 8): { label: string; hits?: number[]; sub?: string; value: string; template?: Template; group?: string; off?: string; blocked?: number; secret?: true; file?: string /* with a line range: the file's path alone */; range?: string; past?: number /* its lines: the range starts after them, left out */ }[] {
  const q = t.q.toLowerCase()
  // Reader's: workspaces and projects; a bot's chat's and Laki AI's: bots too. U173: with files, those first (6 at most)
  const named = t.ch === '@' && o.mentions ? mentionRows(o.mentions, q, Math.max(max, 12)) : undefined
  if (named && !o.files && !o.changed) return named
  if (t.ch === '@') {
    const changed = new Set(o.changed ?? [])
    const at = lineRange(q)
    const all = [...(o.changed ?? []).filter(f => (o.files ?? []).includes(f) || !o.files), ...(o.files ?? []).filter(f => !changed.has(f)), ...(q && !at ? foldersOf(o.files ?? []) : [])] // T17: folders too, once something's typed (a folder has no lines)
    const rows = findFiles(at?.q ?? q, all, named ? 6 : max, 50).map(f => ({ hits: f.hits.filter(h => h >= f.path.slice(0, -1).lastIndexOf('/') + 1).map(h => h - f.path.slice(0, -1).lastIndexOf('/') - 1), label: f.path.slice(f.path.slice(0, -1).lastIndexOf('/') + 1), sub: `${f.path.slice(0, -1).includes('/') ? f.path.slice(0, f.path.slice(0, -1).lastIndexOf('/')) : ''}${changed.has(f.path) ? (f.path.includes('/') ? ' · changed' : 'changed') : ''}`, value: f.path, ...(at?.from && inLines(f.path, at.from, at.to!, o.lines?.[f.path])) }))
    return named ? [...rows.map(r => ({ ...r, group: 'Files' })), ...named] : rows
  }
  if (t.ch === '#') {
    const words = q.replace(/^#/, '').split(/\s+/).filter(Boolean)
    const row = (r: Ref) => ({ label: `#${r.n} ${r.title}`, sub: refSub(r), value: r.url, ...(r.blocked && { blocked: r.blocked }) })
    const here = (o.refs ?? []).filter(r => words.every(w => String(r.n).startsWith(w) || r.title.toLowerCase().includes(w) || !!r.repo?.toLowerCase().includes(w))).slice(0, max) // its repo's name too: #upstream 42
    return [...here.map(row), ...(o.older ?? []).filter(r => !here.some(h => h.url === r.url)).slice(0, max - here.length).map(r => ({ ...row(r), group: 'Older' }))]
  }
  // #1: Laki's own /secret first (a box that attaches secrets), then your templates, then the agent's own commands and
  // skills (picked: /name as typed for the agent to run)
  const own = o.secret && 'secret'.startsWith(q) ? [{ label: '/secret', sub: 'Attach a secret: its value hidden, the agent gets a file’s path', value: '/secret', secret: true as const }] : []
  const tpl = (o.templates ?? []).filter(x => x.name.toLowerCase().includes(q)).map(x => ({ label: `/${x.name}`, sub: `${x.repo ? 'repo · ' : ''}${x.text.split('\n')[0].slice(0, 60)}`, value: x.text, template: x }))
  const cmd = (o.commands ?? []).filter(c => c.name.toLowerCase().replace(/^\$/, '').includes(q)).map(c => (n => ({ label: n, sub: [c.builtin ? 'built-in' : c.plugin ? `${c.plugin} plugin${c.skill ? ' skill' : ''}` : c.skill ? 'skill' : 'command', c.sub].filter(Boolean).join(' · '), value: n }))(c.name.startsWith('$') ? c.name : `/${c.name}`))
  return [...own, ...tpl, ...cmd].slice(0, max)
}
// the path with its range as answers write one (src/app.ts:10-25), no further than the file's end (n: its lines, read);
// one that starts past it: the path alone
function inLines(path: string, from: number, to: number, n = Infinity) {
  if (from > n) return { file: path, past: n }
  const range = from === Math.min(to, n) ? `:${from}` : `:${from}-${Math.min(to, n)}`
  return { file: path, range, value: `${path}${range}` }
}
// a pick put in: the trigger's word replaced by a path or URL and a space, or by a template's text, the caret where
// its {{prompt}} was (else at its end)
export function completeInto(v: string, t: Trigger, caret: number, value: string, template?: boolean) {
  if (!template) return { value: `${v.slice(0, t.from)}${value}${/^\s/.test(v.slice(caret)) ? '' : ' '}${v.slice(caret)}`, caret: t.from + value.length + 1 } // a space after it (one there already: past it)
  const at = value.search(/\{\{\s*prompt\s*\}\}/)
  const [a, b] = at < 0 ? [fillTemplate(value, {}), ''] : [fillTemplate(value.slice(0, at), {}), fillTemplate(value.slice(at).replace(/^\{\{\s*prompt\s*\}\}/, ''), {})]
  return { value: `${v.slice(0, t.from)}${a}${b}${v.slice(caret)}`, caret: t.from + a.length }
}

// menus' keys (ui.tsx Menu)
// a key per item: its own, else a free initial of its words, else any free letter of its label; an own key an earlier
// item has (Rename with AI's and Run workflow's W) is taken as none, so both answer a key
export function menuKeys(acts: { key?: string; label: string }[]) {
  const used = new Set<string | undefined>()
  const own = acts.map(a => (k => (k && !used.has(k) ? (used.add(k), k) : undefined))(a.key?.toLowerCase()))
  return acts.map((a, i) => {
    if (own[i]) return own[i]
    const l = a.label.toLowerCase()
    const k = [...l.split(/[^a-z0-9]+/).map(w => w[0]), ...l].find(c => c && /[a-z0-9]/.test(c) && !used.has(c))
    if (k) used.add(k)
    return k
  })
}

// what Delete or Archive comes to, over its facts (App's rmFacts): bad when uncommitted files are lost, warn when
// something needs minding (commits not pushed, a PR not merged, agents at work, artifacts deleted), ok when its PR is
// merged or it has nothing of its own (a worktree with no changes or commits); unknown counts (an older daemon's) say nothing,
// a merged PR's worktree included (its uncommitted files weren't counted); unseen (R145): wsPeek couldn't look, or was too
// slow, so never Safe. saved: an archived one with files Archive kept (the trash keeps those on, when it's on)
// cs: a codespace archived (stopped: its files stay until GitHub deletes it, after its retention period)
export type RmState = { queued?: number /* R183: your messages still in its agents' queues */; archive?: boolean; kids?: number /* stacked workspaces on top of it */; trash?: number /* delete: days its files are kept to undo (wsTrash.ts) */; cs?: boolean; worktree: boolean; dirty?: number; subs?: number; ignored?: number; op?: string /* R128: a merge or a rebase paused in it: an archive refuses, a delete loses it */; unseen?: boolean; saved?: boolean; ahead?: number; unpushed?: number; lost?: boolean; kept?: boolean; pr?: { number: number; state: string }; busy: number; artifacts: number; keptArts: boolean } // kept: an archive that keeps uncommitted files for Restore (R2: a local worktree's)
const blind = (s: RmState) => s.worktree && s.lost && s.unseen
export function rmVerdict(s: RmState): { tone: 'ok' | 'warn' | 'bad'; text: string } | undefined {
  const n = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`
  const merged = s.pr?.state === 'MERGED'
  const open = !!s.pr && !merged && s.pr.state !== 'CLOSED'
  // subs, ignored: what git status doesn't count (wsPeek's): submodules with uncommitted or unpushed work, ignored files of its own
  const lost = (s.lost ? [s.dirty && !s.kept && `${n(s.dirty, 'uncommitted file')} ${s.dirty === 1 ? 'is' : 'are'} lost`, s.subs && `work in ${n(s.subs, 'submodule')} is lost`, s.ignored && `${n(s.ignored, 'ignored file')} ${s.ignored === 1 ? 'is' : 'are'} lost`, s.op && (s.archive ? `continue or abort the ${s.op} paused in it` : `the ${s.op} paused in it is lost`)] : []).filter(Boolean) as string[]
  const cs = s.cs && [s.dirty && n(s.dirty, 'uncommitted file'), s.unpushed && n(s.unpushed, 'unpushed commit')].filter(Boolean).join(' and ')
  const mind = [
    cs && `${cs} stay only while the codespace does: GitHub deletes a stopped one after its retention period (30 days by default)`,
    s.lost && s.kept && s.dirty && (s.trash ? `${n(s.dirty, 'uncommitted file')} ${s.dirty === 1 ? 'is' : 'are'} kept ${s.trash} days (Undo brings ${s.dirty === 1 ? 'it' : 'them'} back)` : `${n(s.dirty, 'uncommitted file')} ${s.dirty === 1 ? 'comes' : 'come'} back with Restore (gone once the archive is deleted)`),
    blind(s) && "what's in it couldn't be checked",
    s.saved && `what Archive kept ${s.trash ? `stays ${s.trash} days (Undo brings it back)` : 'goes'}`,
    s.unpushed && !s.cs && `${n(s.unpushed, 'commit')} not pushed (kept on the branch here)`,
    open && `PR #${s.pr!.number} isn't merged yet`,
    s.kids && `${n(s.kids, 'workspace')} ${s.kids === 1 ? 'is' : 'are'} on top of it`,
    s.busy && `${n(s.busy, 'agent')} at work ${s.busy === 1 ? 'stops' : 'stop'}`,
    s.queued && `${n(s.queued, 'message')} of yours still in a queue ${s.queued === 1 ? "isn't" : "aren't"} sent`,
    s.artifacts && !s.keptArts && `${n(s.artifacts, 'artifact')} ${s.artifacts === 1 ? 'goes' : 'go'}`,
  ].filter(Boolean) as string[]
  if (lost.length) return { tone: 'bad', text: `Check first: ${[...lost, ...mind].join('; ')}` }
  if (mind.length) return { tone: 'warn', text: `Mind: ${mind.join('; ')}` }
  const safe = merged && (s.dirty !== undefined || !s.worktree || !s.lost) ? `PR #${s.pr!.number} is merged${s.dirty === 0 ? ', nothing uncommitted' : ''}${s.ahead && !s.unpushed ? ', all pushed' : ''}` : s.worktree && s.dirty === 0 && !s.ahead ? 'nothing of its own: no changes, no commits' : ''
  return safe ? { tone: 'ok', text: `Safe to ${s.archive ? 'archive' : 'delete'}: ${safe}` } : undefined
}

// R110: the toast's tail for commits a removed worktree had on no branch (keepDetached): N commits kept on <branch>
export const detachedSaid = (l: ({ branch: string; commits: number } | undefined)[]) => l.flatMap(d => (d ? [`; ${d.commits} commit${d.commits === 1 ? '' : 's'} kept on ${d.branch}`] : [])).join('')

// R121: folders a delete or an archive couldn't remove whole (another user's file in it), and where their files are
export const leftSaid = (l: (string | undefined)[], back: string) => (at => (at.length ? `; still there, remove ${at.length === 1 ? 'it' : 'them'} yourself: ${at.join(', ')} (${back})` : ''))(l.flatMap(p => (p ? [shortPath(p)] : [])))

// U29/U30: several at once (a bulk Delete or Archive): what they come to together, over their rows (wsRow.ts); risky:
// the rows (by index) whose own verdict isn't Safe, for Untick risky ones. Lost work first (uncommitted files that go,
// commits not pushed, submodules, ignored files), then what to mind (open PRs, agents at work, what's kept to undo)
export function bulkRisk(states: RmState[], archive: boolean): { tone: 'ok' | 'warn' | 'bad'; text: string; risky: number[] } {
  const n = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`
  const v = states.map(rmVerdict)
  const risky = v.flatMap((x, i) => (x && x.tone !== 'ok' ? [i] : []))
  const sum = (f: (s: RmState) => number | false | undefined) => states.reduce((a, s) => a + (f(s) || 0), 0)
  const gone = (s: RmState) => s.lost && !s.kept && !s.cs && s.dirty // uncommitted files that go: not kept for Restore or Undo, nor in a stopped codespace
  const losers = states.filter(s => gone(s) || s.unpushed || s.subs || s.ignored).length
  const lost = [[sum(gone), 'uncommitted file', ''], [sum(s => s.unpushed), 'commit', ' not pushed'], [sum(s => s.subs), 'submodule', ' with changes'], [sum(s => s.ignored), 'ignored file', '']] as const
  const kept = sum(s => s.kept && !s.cs && s.dirty)
  const open = states.filter(s => s.pr && s.pr.state !== 'MERGED' && s.pr.state !== 'CLOSED').length
  const busy = sum(s => s.busy)
  const cs = states.filter(s => s.cs && (s.dirty || s.unpushed)).length
  const [unseen, saved] = [states.filter(blind).length, states.filter(s => s.saved).length]
  const mind = [unseen && `${n(unseen, 'workspace')} couldn't be checked`, saved && `what Archive kept of ${saved} goes${states.every(s => !s.saved || s.trash) ? ' to Deleted workspaces' : ''}`, open && `${n(open, 'PR')} still open`, busy && `${n(busy, 'agent')} at work ${busy === 1 ? 'stops' : 'stop'}`, kept && `${n(kept, 'uncommitted file')} kept ${archive ? 'for Restore' : 'in Deleted workspaces'}`, cs && `${n(cs, 'codespace')} keep${cs === 1 ? 's' : ''} its work only until GitHub deletes it`].filter(Boolean)
  const tone = v.some(x => x?.tone === 'bad') ? 'bad' : v.some(x => x?.tone === 'warn') || losers ? 'warn' : 'ok'
  const text = losers
    ? `${losers} of ${states.length} lose work: ${lost.filter(([k]) => k).map(([k, one, end]) => `${n(k, one)}${end}`).join(', ')}${mind.length ? `; ${mind.join('; ')}` : ''}`
    : mind.length ? `Mind: ${mind.join('; ')}` : `Safe to ${archive ? 'archive' : 'delete'}: nothing of their own is lost`
  return { tone, text, risky }
}

// claude waiting out an API error this turn (meters.ts' retry: one from before the turn began is stale), and in words:
// its try, the wait left, why. The Reader's line under the chat, the tab bar's Retrying…
// the status bar's Background card: a tab's finished ones since Clear, which kept their count by chat (a /clear's new
// chat, or a count below it, starts from 0 again)
export type BgCleared = Record<string, { chat?: string; n: number }>
export const bgDoneOf = (t: Pick<TabView, 'id' | 'resumeId' | 'background'>, c: BgCleared) =>
  (done => done - (x => (x && x.chat === t.resumeId && x.n <= done ? x.n : 0))(c[t.id]))(t.background?.done ?? 0)
export const retrying = (t: Pick<TabView, 'status' | 'retry' | 'runAt'>) => t.status === 'running' && !!t.retry && t.retry.at >= (t.runAt ?? 0)
export function retryText(r: NonNullable<TabView['retry']>, now = Date.now()) {
  const left = Math.ceil((r.until - now) / 1000)
  return [`Waiting out an API error${r.n ? `: try ${r.n}${r.max ? ` of ${r.max}` : ''}` : ''}`, left > 0 ? `next in ${left >= 60 ? `${Math.floor(left / 60)}m ${left % 60}s` : `${left}s`}` : 'retrying now', r.why].filter(Boolean).join(' · ')
}

// which lines of a Reader chat show with Settings › Appearance › Tool calls in the Reader (tools): all (none); ok: a
// run of tool calls shows only when one of them failed; final: your messages and each turn's last answer (an answer
// right before your next message, a new session, or the end). The last line while it runs, and a run you stopped, show
// either way. fold (V90, what an unset one is): the turn at work whole (running: it asks you something too); a finished one
// its last answer, what you stopped and its subagents' launches
export type ReaderTools = 'ok' | 'final' | 'fold'
// #2: a codex subagent's launch (the daemon's share.ts Kid): its task, its steps, its report, how it ended (none: at work)
export type ReaderKid = { id: string; task: string; steps: string[]; more?: number; report?: string; end?: 'done' | 'failed' | 'stopped' }
// C11: the pictures a tool line names (Read: shot.png, Bash: screencapture -x a/b.webp): png, jpeg and webp paths, each
// once, 4 at most; the daemon's toolPic decides which it serves (this workspace's only)
export const picsIn = (text: string) => [...new Set([...text.matchAll(/(?:^|[\s'"`(=:])((?:~|\.{1,2})?\/?(?:[\w.@+-]+\/)*[\w.@+-]+\.(?:png|jpe?g|webp))(?=$|[\s'"`),:;])/gim)].map(m => m[1]))].slice(0, 4)
export type ReaderLine = { who: 'you' | 'agent' | 'tool' | 'screen' | 'new' | 'think'; text: string; took?: number /* think: ms */; kid?: ReaderKid; found?: Found[] /* #10: its search steps' results */; shown?: SaidShow[] /* F39: what it showed you */; ids?: string[] /* C31: a tool run's, each line's call */; bad?: number[] /* the lines that failed */; fail?: number; stopped?: true; mid?: true /* U132: yours, typed into a running turn */; at?: number; end?: number; cost?: number }
// where a turn starts: your message, not one typed into a running turn; a new session
const startsTurn = (x: ReaderLine) => x.who === 'new' || (x.who === 'you' && !x.mid)
// a turn's cost, about: $0.21, a small one $0.0040; none: nothing
const usd = (n?: number) => (n ? (n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`) : '')
// F6: a message's time: today's as 14:02, an older one's with its day (9 Nov 14:02; another year's with the year)
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function saidTime(at: number, now = Date.now()) {
  const [d, n] = [new Date(at), new Date(now)]
  const time = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
  if (d.toDateString() === n.toDateString()) return time
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() === n.getFullYear() ? '' : ` ${d.getFullYear()}`} ${time}`
}
// #8: your prompts in a Reader's chat for its list (Reader's PromptPeek), newest first: each one's line (i), when, its
// words on one line and the start of the agent's reply to it (its first answer before your next prompt); q: the ones
// with every word typed, in the prompt or the reply
export function promptsOf(said: ReaderLine[], q = '') {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const out: { i: number; at?: number; text: string; reply: string }[] = []
  let reply = ''
  for (let i = said.length - 1; i >= 0; i--) {
    const x = said[i]
    if (x.who === 'agent') reply = x.text
    if (x.who === 'new') reply = '' // a new session: what follows answered nothing before it
    if (x.who !== 'you') continue
    const row = { i, at: x.at, text: typedOf(x.text).replace(/\s+/g, ' ').trim().slice(0, 300), reply: plainLine(reply, 160) }
    reply = ''
    if (words.every(w => `${row.text} ${row.reply}`.toLowerCase().includes(w))) out.push(row)
  }
  return out
}
// the Reader at its chat's end, scrolled: still at it? near enough, or shifted down by the browser as the chat or the box
// under it grew; never by you, through something you opened there (opened), nor up
export const keepsEnd = (o: { left: number; pinned: boolean; up: boolean; opened: boolean; resized: boolean }) => o.left < 40 || (o.pinned && !o.up && (!o.opened || o.resized))
// F57: a prompt of that list put back in the box, whole: alone in an empty one, else after what's there, a blank line between
export const reusePrompt = (was: string, prompt: string) => (was.trim() ? `${was.trimEnd()}\n\n${prompt}` : prompt)
// F6: the small line under a Reader's message, by its index: under yours, when you sent it; under a finished turn's
// last line, when it ended, how long the turn took (from your message) and what it cost when known. Not under the
// turn at work, nor lines with no time (a transcript without timestamps)
export function readerTimes(said: ReaderLine[], running: boolean, now = Date.now()) {
  const out: (string | undefined)[] = said.map(x => (x.who === 'you' && x.at ? saidTime(x.at, now) : undefined))
  let you: ReaderLine | undefined
  let cost: number | undefined // the turn's: its message's, and each one's typed into it
  said.forEach((x, i) => {
    if (startsTurn(x)) (you = x.who === 'you' ? x : undefined), (cost = undefined)
    if (x.cost !== undefined) cost = (cost ?? 0) + x.cost
    if (x.who === 'you' || x.who === 'new') return
    const next = said[i + 1]
    const end = x.end ?? x.at
    if ((next ? !startsTurn(next) : running) || !end) return
    const took = you?.at && end > you.at ? tookText(end - you.at) : ''
    out[i] = [saidTime(end, now), took, usd(cost)].filter(Boolean).join(' · ')
  })
  return out
}
// F1: a kept turn in a line (TurnStrip's tip and menu head): `#3 · change a, add b · 2 files +2 −0 · 14:02 · 1m 4s · $0.21`
type TurnLine = { n: number; prompt?: string; count: number; add: number; del: number; started?: number; ended: number; cost?: number }
export const turnWords = (t: TurnLine, now = Date.now()) => [`#${t.n}`, t.prompt, turnFacts(t, now)].filter(Boolean).join(' · ')
// its facts alone (the status bar's Turns: under its number and prompt): `2 files +2 −0 · 14:02 · 1m 4s · $0.21`
export const turnFacts = (t: TurnLine, now = Date.now()) =>
  [`${t.count} file${t.count === 1 ? '' : 's'} +${t.add} −${t.del}`, saidTime(t.ended, now), t.started ? tookText(t.ended - t.started) : '', usd(t.cost)].filter(Boolean).join(' · ')
// F6: a fenced block the Reader offers Run on: a shell's, with something in it and no hidden character (bidi marks,
// zero-width ones, controls: what runs wouldn't be what's read; then Copy only)
// A plain block (no language, text) too when it reads as commands (Laki AI and bots fence one as text): up to
// PLAIN_MAX lines, each starting as a command does (lowercase, ./ ~ / $) and none ending as a sentence does.
// ponytail: a guess by its look (Run only types it: a wrong one costs a click, nothing runs)
const SHELLS = new Set(['sh', 'bash', 'zsh', 'shell', 'console'])
const PLAIN = new Set(['', 'text', 'txt', 'plaintext'])
const PLAIN_MAX = 3
const looksRun = (text: string) => (ls => ls.length <= PLAIN_MAX && ls.every(l => /^\s*[a-z.~/$_]/.test(l) && !/[.!?]\s*$/.test(l)))(text.trim().split('\n').filter(l => l.trim()))
export const canRun = (lang: string | undefined, text: string) =>
  (SHELLS.has((lang ?? '').toLowerCase()) || (PLAIN.has((lang ?? '').toLowerCase()) && looksRun(text))) && !!runText(text).trim() && !HIDDEN.test(text)
// what Run types of a block: no prompt at a line's start (as GitHub's Copy leaves them out), no blank end. A session's
// block (a `$ ` line and lines without one): its `$ ` lines only, what they printed left out, npm's `> name@1 build`
// lines too; a command goes on while its line ends in a backslash (the shell's `> ` before the next one taken off).
// No `$ ` line: as written (a line may start with a redirect, `> out.log`), unless every line has a `> ` prompt.
// ponytail: a heredoc's body, or a line continued by a quote or a pipe, reads as output in a session's block
export function runText(text: string) {
  const lines = text.replace(/\n+$/, '').split('\n')
  const cmd = /^\s*\$ /
  const quoted = /^\s*> /
  if (!lines.some(l => cmd.test(l))) return lines.every(l => !l.trim() || quoted.test(l)) ? lines.map(l => l.replace(quoted, '')).join('\n') : lines.join('\n')
  let more = false // the line before was a command ending in a backslash
  return lines.flatMap(l => ((keep, cont) => ((more = keep && l.endsWith('\\')), keep ? [cont ? l.replace(/^> /, '') : l.replace(cmd, '')] : []))(more || cmd.test(l), more)).join('\n')
}
// U112: the open button in a file preview's head: a document's own app (a .docx in an editor is bytes), else the editor;
// none on a phone (both open on the Mac)
export const headOpen = (path: string, mac: boolean, label = 'Open in editor') => (!mac ? undefined : /\.(doc[xm]|ppt[xm]|xls[xm]|pdf)$/i.test(path) ? { label: 'Open', own: true } : { label, own: false })
export const isPage = (path: string) => /\.html?$/i.test(path) // View as page: an HTML file
// U102: where the chat ended as you scrolled up in the Reader: how many messages (the ones not loaded counted too), and the
// last one's length, as an agent's next words join its last message
export type LeftAt = { n: number; len: number }
export const leftAt = (said: ReaderLine[], total: number): LeftAt => ({ n: total, len: said.at(-1)?.text.length ?? 0 })
// its way back to the end: nothing at it (left: null), New reply once the agent said something since, else Latest
export function latestSays(left: LeftAt | null, said: ReaderLine[], total: number) {
  if (!left) return ''
  const next = Math.max(0, said.length - total + left.n) // the first one since
  const last = said[next - 1]
  return said.slice(next).some(x => x.who === 'agent') || (last?.who === 'agent' && last.text.length > left.len) ? 'New reply' : 'Latest'
}
// F82: Tell the agent, in the failed setup's strip: what it says, its output quoted as data
export const setupSaid = (f: SetupFail) => `This worktree's setup script ended with code ${f.code}, so what it installs or makes may be missing. Find out why, fix it, then go on with your task.${f.lines.length ? ` Its last lines, from ${untrusted('the script')}\n${fenced(f.lines.join('\n'))}` : ''}`
// R153: Review's files whose diff you loaded by itself (paths), as the changes moved: the ones still there and left out
// (out), each shown as it was till it's read again. Which of them moved can't be told from their rows: a new file past the
// first 100 has no counts, and an edit may leave the counts as they were
export const loadedNow = (paths: string[], now: { path: string }[], out: Set<string>) => paths.filter(p => out.has(p) && now.some(r => r.path === p))
// U104: a message that wasn't sent, back in the box before what you typed meanwhile
export const unsentInto = (unsent: string, now: string) => (!now.trim() ? unsent : !unsent.trim() ? now : `${unsent.trimEnd()}\n\n${now}`)
// what you send takes the Reader to its end, unless Settings turned that off: you stay where you were reading
export const sendsToEnd = (look: { scroll?: boolean }) => look.scroll !== false
export function readerShown(said: ReaderLine[], tools: ReaderTools | undefined, running: boolean) {
  if (tools === 'fold') {
    let live = running
    let answered = false
    return said.toReversed().map(x => {
      const mine = startsTurn(x) // what's before it is another turn's
      const show = live || mine || x.who === 'you' || x.who === 'screen' || !!x.stopped || !!x.kid || (x.who === 'agent' && !answered)
      answered = !mine && (answered || x.who === 'agent')
      if (mine) live = false
      return show
    }).reverse()
  }
  return said.map((x, i) => {
    if (!tools || x.who === 'you' || x.who === 'new' || x.who === 'screen' || (running && i === said.length - 1)) return true
    if (x.who === 'think') return false // a thought goes with its steps; the last one, at work, shows (above)
    if (x.who === 'tool') return (tools === 'ok' && !!x.fail) || !!x.stopped || !!x.kid // stopped: its Stopped line with it; kid: a subagent's launch, always
    const next = said[i + 1]
    return tools === 'ok' || !next || startsTurn(next)
  })
}

// the sidebar filter's project chips (appCtx Find.projects): a click keeps only that one (again: all), Shift (click or
// ⏎) adds it or takes it out
export const pickProject = (on: string[] = [], id: string, more: boolean) => (more ? (on.includes(id) ? on.filter(x => x !== id) : [...on, id]) : on.length === 1 && on[0] === id ? [] : [id])

// F5: an element the Preview's Pick returned (SidePanel.tsx pickElement): its selector, opening tag, text, size, id and
// classes, its HTML (cut) and computed CSS (what isn't a default), where it is (CSS pixels; vw: the page's width), the page
export type Picked = { selector: string; tag: string; text: string; size: string; url: string; id?: string; classes?: string[]; html?: string; css?: string; rect?: { x: number; y: number; w: number; h: number }; vw?: number }
// what's said to the agent: your words, then the element as the page has it (its own text: fenced, data), the
// screenshot's path (as a pasted picture's), and the likely source files (sourceGuess)
export const pickPrompt = (said: string, p: Picked, shot?: string, files: string[] = []) =>
  [
    said.trim() || 'Change this element of the page.',
    '',
    untrusted(`The element I picked in the preview (${p.url}), as the page has it. It's the page's own text`),
    fenced(
      [
        `selector: ${p.selector}`,
        `tag: ${p.tag}`,
        p.id && `id: ${p.id}`,
        p.classes?.length && `classes: ${p.classes.join(' ')}`,
        p.text && `text: ${p.text}`,
        `box: ${p.size}${p.rect ? ` at ${Math.round(p.rect.x)},${Math.round(p.rect.y)} of a ${p.vw}px wide page` : ''}`,
        p.css && `styles: ${p.css}`,
      ]
        .filter(Boolean)
        .join('\n'),
    ),
    shot ? `A screenshot of it: ${shot}` : '',
    files.length ? `Likely source: ${files.join(', ')}` : '',
  ]
    .filter((x, i) => x || i === 1)
    .join('\n') + '\n'
// the words to look for in the worktree: its id, its classes that look hand-written, its text's start
export const pickWords = (p: Picked) => [p.id, ...(p.classes ?? []).filter(c => c.length >= 4 && !/\d{2}|^(css|sc|jsx|svelte|emotion|chakra|tw)-/.test(c)), p.text.slice(0, 40).replace(/…$/, '')].filter((w): w is string => !!w && w.length >= 3)

// a deleted line and the added line that replaced it, word by word (Diff.tsx DiffRows' marks): each side as spans of
// [text, changed], by the longest common run of tokens (words and numbers, a punctuation mark, a run of spaces). None when
// over 60% of the tokens changed (a different line: marks would be noise) or a line is over 500 characters
export type WordSpans = [string, boolean][]
const TOKENS = /\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu
export function wordDiff(oldLine: string, newLine: string): { old: WordSpans; new: WordSpans } | undefined {
  if (oldLine.length > 500 || newLine.length > 500) return
  const a = oldLine.match(TOKENS) ?? []
  const b = newLine.match(TOKENS) ?? []
  // lcs[i][j]: the common run of a[i..] and b[j..] (500 characters: 500 tokens a side at most, a 251k-cell table)
  const lcs = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
  const same = lcs[0][0]
  if (a.length + b.length && (a.length + b.length - 2 * same) / (a.length + b.length) > 0.6) return
  const keepA = new Array<boolean>(a.length).fill(false)
  const keepB = new Array<boolean>(b.length).fill(false)
  for (let i = 0, j = 0; i < a.length && j < b.length; )
    if (a[i] === b[j]) (keepA[i++] = true), (keepB[j++] = true)
    else if (lcs[i + 1][j] >= lcs[i][j + 1]) i++
    else j++
  const spans = (t: string[], keep: boolean[]): WordSpans => {
    const out: WordSpans = []
    t.forEach((x, i) => (out.length && out[out.length - 1][1] === !keep[i] ? (out[out.length - 1][0] += x) : out.push([x, !keep[i]])))
    return out
  }
  return { old: spans(a, keepA), new: spans(b, keepB) }
}

// V38: a conflict's two sides line by line: the lines both have (same), and where they part, each line with its words
// against the one like it on the other side (wordDiff; a line alone there: none). Over SIDES_MAX lines a side: by place
// in order alone (the table below is their product)
const SIDES_MAX = 400
export type SideLine = { text: string; same?: true; words?: WordSpans }
export function pairSides(mine: string, theirs: string): { mine: SideLine[]; theirs: SideLine[] } {
  const split = (t: string) => (t ? t.replace(/\r?\n$/, '').split(/\r?\n/) : [])
  const [a, b] = [split(mine), split(theirs)]
  const out: { mine: SideLine[]; theirs: SideLine[] } = { mine: [], theirs: [] }
  let tries = SIDES_MAX
  const part = (x: string[], y: string[]) => {
    const marks = { x: new Map<number, WordSpans>(), y: new Map<number, WordSpans>() }
    let from = 0 // each line with the one most like it among the other side's next few
    x.forEach((l, i) => {
      let best: { w: NonNullable<ReturnType<typeof wordDiff>>; k: number; like: number } | undefined
      for (let k = from; k < Math.min(y.length, from + 4) && tries-- > 0; k++) {
        const w = wordDiff(l, y[k])
        const like = w ? w.old.reduce((n, [t, on]) => n + (on ? 0 : t.trim().length), 0) / Math.max(l.length, y[k].length) : 0
        if (w && like > (best?.like ?? 0)) best = { w, k, like }
      }
      if (best) marks.x.set(i, best.w.old), marks.y.set(best.k, best.w.new), (from = best.k + 1)
    })
    out.mine.push(...x.map((text, i) => ({ text, ...(marks.x.has(i) && { words: marks.x.get(i)! }) })))
    out.theirs.push(...y.map((text, i) => ({ text, ...(marks.y.has(i) && { words: marks.y.get(i)! }) })))
  }
  if (a.length > SIDES_MAX || b.length > SIDES_MAX) return part(a, b), out
  const lcs = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
  let [i, j, i0, j0] = [0, 0, 0, 0] // i0, j0: where the lines not shared since begin
  while (i < a.length && j < b.length)
    if (a[i] === b[j]) {
      part(a.slice(i0, i), b.slice(j0, j))
      out.mine.push({ text: a[i], same: true }), out.theirs.push({ text: b[j], same: true })
      ;[i0, j0] = [++i, ++j]
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) i++
    else j++
  part(a.slice(i0), b.slice(j0))
  return out
}
// a line's colored tokens cut where its word marks begin and end: [class, text, marked]
export function markTokens(toks: readonly (readonly [string, string])[], words?: WordSpans): [string, string, boolean][] {
  if (!words) return toks.map(([c, t]) => [c, t, false])
  const out: [string, string, boolean][] = []
  let [k, used] = [0, 0]
  for (const [c, t] of toks)
    for (let at = 0; at < t.length; ) {
      const [w, on] = words[k] ?? [t.slice(at), false]
      const n = Math.min(t.length - at, w.length - used)
      if (n <= 0) (k++, (used = 0))
      else out.push([c, t.slice(at, at + n), on]), (at += n), (used += n)
    }
  return out
}

// a chat search's hit (shared/types ChatHit) among the Reader's messages: the newest one by who said it whose time span
// holds the hit's and whose words hold its excerpt (spaces as one), else by the words alone; -1: not among them (yet)
export function saidAt(said: { who: string; text: string; at?: number; end?: number }[], hit: { who: string; text: string; at?: number }): number {
  const core = hit.text.replace(/^…|…$/g, '').toLowerCase()
  const has = (s: { text: string }) => s.text.replace(/\s+/g, ' ').toLowerCase().includes(core)
  const timed = (s: { at?: number; end?: number }) => !!hit.at && !!s.at && s.at <= hit.at && hit.at <= (s.end ?? s.at)
  const i = said.findLastIndex(s => s.who === hit.who && timed(s) && has(s))
  return i >= 0 ? i : said.findLastIndex(s => s.who === hit.who && has(s))
}

// U303: a jump to a message the Reader hasn't read yet: twice as many lines each time, up to READ_MAX (the daemon's most,
// meters.ts), then it's gone. i: where it is among them (saidAt); one sent before the first line read is above, whatever
// has its words below
export const READ_MAX = 4000
export function jumpStep(o: { i: number; read: number; earlier: number; at?: number; from?: number }): 'go' | 'gone' | { widen: number } {
  const above = !!o.at && !!o.from && o.at < o.from
  if (o.i >= 0 && !(above && o.earlier > 0 && o.read < READ_MAX)) return 'go'
  return o.earlier > 0 && o.read < READ_MAX ? { widen: Math.min(READ_MAX, Math.max(800, o.read * 2)) } : 'gone'
}

// U307: a menu's filter: every word in the item's line, or in all of what it stands for (find: a whole prompt, lower case).
// One only there: the line under it starts with the piece around it. undefined: no match
export function menuFind(it: { label: string; sub?: string; find?: string }, words: string[]): { sub?: string } | undefined {
  const line = `${it.label} ${it.sub ?? ''}`.toLowerCase()
  const past = words.find(w => !line.includes(w))
  if (past === undefined) return { sub: it.sub }
  if (!it.find || !words.every(w => line.includes(w) || it.find!.includes(w))) return
  const i = it.find.indexOf(past)
  const from = Math.max(0, i - 30)
  return { sub: [`${from ? '…' : ''}${it.find.slice(from, from + 80).trim()}${from + 80 < it.find.length ? '…' : ''}`, it.sub].filter(Boolean).join(' · ') }
}

// a resize edge's soft snap points (Panes.tsx' handles, ui.tsx Edge): the nearest point within threshold px, else px.
// A point of 1 or less is that part of total (1/3, 1/2, 2/3 of the room), else px; ⌥ for none is the caller's
export function snap(px: number, total: number, points: number[], threshold = 8): number {
  let best = px
  let d = Infinity
  for (const p of points) {
    const at = p <= 1 ? p * total : p
    const off = Math.abs(at - px)
    if (off <= threshold && off < d) (best = at), (d = off) // a tie: the first
  }
  return best
}

// the change map beside a diff (Diff.tsx ChangeMap): what's in the scroller (each hunk, with what it adds, takes out or
// both; each comment and thread: its top and height there, of total px), drawn in a strip height px tall. A mark is at
// least 2px; marks of one lane closer than 2px are one (an adding and a taking-out hunk together: both, drawn as two
// halves). Comments and threads are lanes of their own, beside the hunks'
export type MapKind = 'add' | 'del' | 'note' | 'thread'
export type MapMark = { y: number; h: number; kind: MapKind | 'both' }
// MAP_MAX marks at most (plain elements: a tall screen's three lanes could pass it): past it, each lane's marks merge
// two by two (one mark from the first's top to the second's bottom), again until it fits
export const MAP_MAX = 400
export function marksOf(spans: { top: number; h: number; kind: MapKind | 'both' }[], total: number, height: number): MapMark[] {
  if (total <= 0 || height <= 0) return []
  const k = height / total
  const lane = (m: MapKind | 'both') => (m === 'note' || m === 'thread' ? m : 'hunk')
  const out: MapMark[] = []
  const last = new Map<string, MapMark>()
  for (const s of [...spans].sort((a, b) => a.top - b.top)) {
    const y = Math.max(0, Math.min(height - 2, s.top * k))
    const h = Math.max(2, Math.min(height - y, s.h * k))
    const at = last.get(lane(s.kind))
    if (at && y - (at.y + at.h) < 2) {
      at.h = Math.max(at.y + at.h, y + h) - at.y
      if (at.kind !== s.kind && lane(s.kind) === 'hunk') at.kind = 'both'
      continue
    }
    const m = { y, h, kind: s.kind }
    out.push(m)
    last.set(lane(s.kind), m)
  }
  let marks = out
  while (marks.length > MAP_MAX) {
    const lanes = new Map<string, MapMark[]>()
    for (const m of marks) lanes.set(lane(m.kind), [...(lanes.get(lane(m.kind)) ?? []), m])
    marks = [...lanes.values()].flatMap(ms => ms.flatMap((m, i) => (i % 2 ? [] : [((n): MapMark => (n ? { y: m.y, h: n.y + n.h - m.y, kind: m.kind === n.kind ? m.kind : 'both' } : m))(ms[i + 1])])))
  }
  return marks
}

// a name too long for its room, cut in the middle so both ends stay readable ("fix-cart…total"): max characters at
// most, the … one of them; at its separators when whole segments show most of it, else 60/40, never under 3 a side;
// counted by code point (an emoji is one). One that fits comes back as it is
export function midCut(name: string, max: number): string {
  const cps = [...name]
  const n = cps.length
  if (!(max < n)) return name
  if (max < 4) return `${cps.slice(0, Math.max(1, max - 1)).join('')}…`
  const room = max - 1
  if (max < 7) return `${cps.slice(0, room - Math.floor(room / 2)).join('')}…${cps.slice(n - Math.floor(room / 2)).join('')}` // no room for 3 and 3
  // whole segments first: a head that ends before a separator (- _ / . or a space) or a camelCase step, a tail that
  // starts after one, each 3 or more; the pair that shows the most, the longer head on a tie, when it shows 60% of the room
  const sep = (c: string) => /[-\s._/]/.test(c)
  const camel = (i: number) => /\p{Ll}/u.test(cps[i - 1]) && /\p{Lu}/u.test(cps[i])
  const heads: number[] = []
  const tails: number[] = []
  for (let i = 3; i <= n - 3; i++) {
    if (sep(cps[i]) || camel(i)) heads.push(i)
    if (sep(cps[i - 1]) || camel(i)) tails.push(i)
  }
  let best: [number, number] | undefined
  const shows = (h: number, t: number) => h + n - t
  for (const h of heads) for (const t of tails) if (t >= h && shows(h, t) <= room && (!best || shows(h, t) > shows(...best) || (shows(h, t) === shows(...best) && h > best[0]))) best = [h, t]
  if (best && shows(...best) >= room * 0.6) return `${cps.slice(0, best[0]).join('')}…${cps.slice(best[1]).join('')}`
  // none: 60/40, the head longer, never under 3 a side
  const tail = Math.max(3, Math.floor(room * 0.4))
  return `${cps.slice(0, room - tail).join('')}…${cps.slice(n - tail).join('')}`
}

// a click's call that may fail, said: its error in a toast (the daemon's words are written for people), what before
// them. The sink is the window's (useToasts' fail, AppParts.tsx). App's call says its own failure: never said() around it
let saidSink: (text: string) => void = () => {}
export const saidTo = (f: (text: string) => void) => void (saidSink = f)
export const said = (p: Promise<unknown>, what?: string) => p.catch((e: unknown) => saidSink(`${what ? `${what}: ` : ''}${e instanceof Error ? e.message : String(e)}`))

// in-window toasts' order, the front first (ui.tsx Toasts): errors, then those with an action that would be lost (Undo
// with its deadline), then the rest; the newest first within each
export function stackOrder<T extends { at: number; err?: boolean; undo?: unknown }>(toasts: T[]): T[] {
  const rank = (t: T) => (t.err ? 0 : t.undo ? 1 : 2)
  return [...toasts].sort((a, b) => rank(a) - rank(b) || b.at - a.at)
}

// a submenu's safe triangle (ui.tsx Menu): cur inside the triangle from prev to the submenu's near edge's two corners
// (side: the submenu's side of its menu, right, or left where it flipped by the window's edge); a flat rect: none
export function inAim(prev: [number, number], cur: [number, number], rect: { left: number; right: number; top: number; bottom: number }, side: 'left' | 'right'): boolean {
  if (!(rect.right - rect.left > 0 && rect.bottom - rect.top > 0)) return false
  const x = side === 'right' ? rect.left : rect.right
  const [a, b, c] = [prev, [x, rect.top], [x, rect.bottom]] as const
  const cross = (p: readonly number[], q: readonly number[], r: readonly number[]) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
  const d1 = cross(a, b, cur), d2 = cross(b, c, cur), d3 = cross(c, a, cur)
  const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0
  return !(neg && pos) && !(cur[0] === prev[0] && cur[1] === prev[1])
}

// a tooltip's wait (ui.tsx Tips): TIP_WAIT ms, none within TIP_WARM of the last one going (macOS's warm-up: moving along
// a toolbar, each shows at once)
export const TIP_WAIT = 350
export const TIP_WARM = 1000
export const tipDelay = (now: number, lastShown: number) => (now - lastShown < TIP_WARM ? 0 : TIP_WAIT)
// a card tip's lines (ui.tsx tipCard): "Label: value" lines are rows ([label, value]; a label of 32 characters at most, no
// colon); a last other line the foot (the hints), a first other one the title (a name with only its hints: both), any
// other a section's head
const TIP_ROW = /^([^:\n]{1,32}?): (.+)$/
export const tipName = (s: string) => s.replace(/: /g, ':\u00a0') // a name in a card tip: never read as a row
export function tipParts(text: string) {
  const all = text.split('\n').filter(l => l.trim())
  const row = (l: string) => TIP_ROW.test(l)
  const foot = all.length > 1 && !row(all[all.length - 1]) ? all.pop() : undefined
  const title = all.length > (foot ? 0 : 1) && !row(all[0]) ? all.shift() : undefined
  const lines = all.map(l => (m => (m ? ([m[1], m[2]] as [string, string]) : l))(TIP_ROW.exec(l)))
  return { title, lines, foot }
}

// ⌘F with text selected (Find.tsx' FindBar, Diff.tsx' DiffFind): what it starts with. One line, 1,000 characters at most,
// trimmed; else nothing (the query stays)
export const seedOf = (sel?: string) => (s => (s && s.length <= 1000 && !/[\n\r]/.test(s) ? s : ''))(sel?.trim())

// the Ship sheet's primary button (⌘↵ too), from the workspace's PR as the view has it: none (or not open) Open PR; one
// open with something to commit or push (todo) Push to PR; nothing to send, green, mergeable, not a draft, merging
// allowed: Merge (App's prAct, as ⌘K's); checks running and Merge when green allowed and off: Merge when green (its
// switch); else Push to PR (nothing to push: off). Pure: test/units-more.test.ts
export type ShipPrimary = { label: string; act: 'pr' | 'push' | 'merge' | 'land' }
export function shipPrimary(pr: Pick<PR, 'state' | 'checks' | 'draft' | 'conflict' | 'ready' | 'queued'> | undefined, todo: boolean, can: { merge: boolean; land: boolean }, landOn = false): ShipPrimary {
  if (!pr || pr.state !== 'OPEN') return { label: 'Open PR', act: 'pr' }
  if (todo) return { label: 'Push to PR', act: 'push' }
  if (pr.queued) return { label: 'Push to PR', act: 'push' } // R231: in GitHub's queue already
  if (!pr.draft && !pr.conflict && (pr.checks === 'pass' || (pr.checks === '' && pr.ready === true)) && pr.ready !== false && can.merge) return { label: 'Merge', act: 'merge' } // no checks at all (a repo without CI): GitHub's ready says
  if (!pr.draft && !pr.conflict && pr.checks === 'pending' && can.land && !landOn) return { label: 'Merge when green', act: 'land' }
  return { label: 'Push to PR', act: 'push' }
}

// a run of tool calls (the Reader's folded row; share.ts' toolLine: "Read: /a/b.ts") in a few words: each tool once, in
// order, with how many or, alone, its file's name or what it ran ("Read 2 files · Edit auth.ts · Bash npm test"), three
// at most then +n more; an MCP tool by its own name
const FILE_TOOLS = new Set(['Read', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'apply_patch'])
export function toolSummary(text: string) {
  const by = new Map<string, string[]>()
  for (const l of text.split('\n')) {
    const m = /^([\w.-]+)(?::\s*(.*))?$/.exec(l.trim())
    if (!m) continue
    const name = m[1].replace(/^mcp__[^_]+(?:_[^_]+)*?__/, '')
    by.set(name, [...(by.get(name) ?? []), m[2] ?? ''])
  }
  const one = (name: string, what: string) => {
    const w = FILE_TOOLS.has(name) ? what.split(/[\\/]/).pop()! : what
    return w ? `${name} ${w.length > 28 ? `${w.slice(0, 27)}…` : w}` : name
  }
  const parts = [...by].map(([name, ws]) => (ws.length === 1 ? one(name, ws[0]) : `${name} ${ws.length} ${FILE_TOOLS.has(name) ? 'files' : 'times'}`))
  return parts.length > 3 ? `${parts.slice(0, 3).join(' · ')} · +${parts.length - 3} more` : parts.join(' · ')
}

// #23 (the Reader's quiet strip): seconds since its last line once past SILENT_S, else 0; this turn's last step (the
// tool calls after your last message) in a few words
export const SILENT_S = 15
export const silentFor = (since: number, now: number) => (s => (s >= SILENT_S ? s : 0))(Math.floor((now - since) / 1000))
export function lastStep(said?: ReaderLine[]) {
  for (let i = (said?.length ?? 0) - 1; i >= 0; i--) {
    const l = said![i]
    if (l.who === 'you' || l.who === 'new') return
    if (l.who === 'tool') return toolSummary(l.text)
  }
}

// ui.tsx Num's columns: the old and the new string right-aligned (a number grows on its left), each position's old and
// new character and whether it rolls: a digit to another, one coming or going; a dot, a sign or a currency mark (or a
// digit becoming one) swaps in place
export function rollCols(from: string, to: string) {
  const n = Math.max(from.length, to.length)
  const [a, b] = [from.padStart(n, ' '), to.padStart(n, ' ')]
  const d = (c: string) => c >= '0' && c <= '9'
  return [...b].map((c, i) => ({ from: a[i], to: c, rolls: a[i] !== c && (d(a[i]) || a[i] === ' ') && (d(c) || c === ' ') }))
}

// U147: xterm's own accessible tree and announcements (screenReaderMode), off by itself: its text is a canvas. os: a screen
// reader is on, main's word; undefined: nobody says (remote access, a phone), so auto is off
export const screenReaderOn = (v?: 'auto' | 'on' | 'off', os?: boolean) => v === 'on' || (v !== 'off' && os === true)

// Settings › Terminal › Smooth scrolling (termSmooth, on unless false): xterm's smoothScrollDuration, its glide for your
// scrolling (a wheel, ⇞ ⇟, a jump to the end). Output at the bottom follows at once either way: xterm 6 syncs the
// viewport to new lines without the animation (Viewport._sync). None with Motion: None or the system's Reduce motion
export const SMOOTH_MS = 90
export const smoothMs = (on: unknown, motion: unknown, reduced: boolean) => (on !== false && motion !== 'none' && !reduced ? SMOOTH_MS : 0)

// a dragged item's lift (ui.tsx liftCopy): where in it the pointer holds it, inside its box (a press on its border
// rounds in), so the copy hangs from the same spot
export const liftAt = (box: { left: number; top: number; width: number; height: number }, x: number, y: number) => ({
  x: Math.round(Math.min(Math.max(x - box.left, 0), box.width)),
  y: Math.round(Math.min(Math.max(y - box.top, 0), box.height)),
})

// a phone's bottom bar (Phone.tsx): folded to its icons once the page has scrolled BAR_FOLD_AT px down since it last
// went up; any scroll up, the top, or a focus inside the bar unfolds it
export const BAR_FOLD_AT = 24
export type BarFold = { y: number; down: number; folded: boolean }
export function barFold(s: BarFold, e: { y: number } | 'focus'): BarFold {
  if (e === 'focus') return { ...s, down: 0, folded: false }
  if (e.y <= 0 || e.y < s.y) return { y: Math.max(0, e.y), down: 0, folded: false }
  const down = s.down + (e.y - s.y)
  return { y: e.y, down, folded: s.folded || down >= BAR_FOLD_AT }
}

// Labs › HDR glow (settings.hdrGlow, off unless true): the newest Needs you card's ring and the window's edge glow drawn
// brighter than white on a display with more range; never on one without it, nor with Reduce motion or Reduce
// transparency (then they're as they always are)
export const hdrOn = (setting: unknown, high: boolean, reducedMotion: boolean, reducedTransparency: boolean) => setting === true && high && !reducedMotion && !reducedTransparency

// a whole page (a doctype or an <html> first), not a snippet
export const wholePage = (s: string) => /^\s*(<!doctype html|<html[\s>])/i.test(s)
// the page with a CSP first in its head: nothing loaded (no fetch, no picture, no font from the web) but what it holds;
// the frame's sandbox runs no script; a link opens a new window (the base's target), a popup the sandbox blocks: none
// followed. The parser puts a <meta> after a doctype or <html> in a head
// scripts: its own inline scripts run too (a PR artifact's report draws itself), still nothing from the network, in a frame
// sandboxed to allow-scripts alone (an opaque origin)
export const sealed = (s: string, scripts = false) =>
  s.replace(/http-equiv\s*=\s*(["']?)refresh\1/gi, 'data-refresh').replace(/(<(?:a|area|form)\b[^>]*?\s)target\s*=/gi, '$1data-target=').replace(/<!doctype html[^>]*>|<html[^>]*>|<head[^>]*>/i, m => `${m}<meta http-equiv="Content-Security-Policy" content="default-src 'none';${scripts ? " script-src 'unsafe-inline';" : ''} style-src 'unsafe-inline'; img-src data:; font-src data:"><base target="_blank">`)

// C32: a page that asks for more than it holds: a picture, a style, a script or a frame of a path or an address, none of
// which the sealed frame loads (a data: URL and an #id do)
export const pageAsks = (s: string) => /<(?:img|script|iframe|video|audio|source|embed)\b[^>]*?\ssrc\s*=\s*(?!["']?\s*data:)["']?[^"'\s>]|<link\b(?=[^>]*\brel\s*=\s*["']?(?:stylesheet|preload|modulepreload))[^>]*?\shref\s*=\s*["']?(?!data:)[^"'\s>]|url\(\s*["']?(?!data:|#|["'])[^)\s]|@import\b/i.test(s)
// the two ways the Files viewer shows a file (SidePanel's FileView): drawn or as its source, the last one picked kept by
// kind (key); first: what it opens as until one is picked (a page's frame loads only once Page is picked)
export type ViewModes = { kind: 'md' | 'csv' | 'json' | 'jsonl' | 'html'; key: string; shown: string; source: string; first: 'raw' | 'rendered' }
export function viewModes(path: string): ViewModes | undefined {
  const ext = /\.(\w+)$/.exec(path)?.[1].toLowerCase() ?? ''
  if (['md', 'markdown', 'mdx'].includes(ext)) return { kind: 'md', key: 'laki.md', shown: 'Rendered', source: 'Raw', first: 'rendered' }
  if (ext === 'csv' || ext === 'tsv') return { kind: 'csv', key: 'laki.csv', shown: 'Table', source: 'Raw', first: 'rendered' }
  if (ext === 'json') return { kind: 'json', key: 'laki.json', shown: 'Tree', source: 'Raw', first: 'rendered' }
  if (ext === 'jsonl' || ext === 'ndjson') return { kind: 'jsonl', key: 'laki.json', shown: 'Table', source: 'Raw', first: 'rendered' }
  if (ext === 'html' || ext === 'htm') return { kind: 'html', key: 'laki.html', shown: 'Page', source: 'Source', first: 'raw' }
}

// #8: a file's path as an agent writes it: src/app.ts, ./a/b.md, src/app.ts:42 (:42:7), src/app.ts#L42, an absolute
// one (/Users/me/app/src/a.ts: the Reader maps it into the workspace); a bare name only with an extension (app.ts).
// Not a URL, a flag or a sentence
export function pathAt(s: string): { path: string; line?: number } | undefined {
  const m = /^(?:\.\/)?(\/?(?:[\w@.+-]+\/)*[\w@+-][\w@.+-]*?)(?::(\d+)(?::\d+|-\d+)?|#L(\d+)(?:-L?\d+)?)?$/.exec(s.trim())
  if (!m || /^\.+$/.test(m[1]) || (!m[1].includes('/') && !/\.\w{1,8}$/.test(m[1]))) return undefined
  const line = Number(m[2] ?? m[3]) || undefined
  return { path: m[1], ...(line && { line }) }
}
// a bare path in prose: a / in it (an absolute one too), ending in a letter or digit (a sentence's full stop after it
// isn't the path's); never inside a URL
export const BARE_PATH = /(?<![\w/.:@-])(?:\.\/|\/)?[\w@.+-]+(?:\/[\w@.+-]+)+(?::\d+(?::\d+|-\d+)?)?(?<=[\w])(?![\w/])/g
// #5: each project's badge letters, distinct across them: a picked one first, then the name's first two letters or
// digits (orca: OR), else its first with a later one (OC, OA), else with any (OB…); upper case
export function badgeLetters(ps: { id: string; name: string; letters?: string }[]) {
  const out = new Map<string, string>()
  const taken = new Set<string>()
  for (const p of ps) if (p.letters) out.set(p.id, p.letters), taken.add(p.letters)
  for (const p of ps) {
    if (out.has(p.id)) continue
    const w = p.name.toUpperCase().match(/[\p{L}\p{N}]/gu) ?? ['P']
    const tries = [w.slice(0, 2).join(''), ...w.slice(2).map(c => w[0] + c), ...[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].map(c => w[0] + c)]
    const l = tries.find(x => x.length === 2 && !taken.has(x)) ?? w[0]
    out.set(p.id, l)
    taken.add(l)
  }
  return out
}
// a project's color when none is picked: one of the bright ones by its id, never grey (or brown)
export const autoColor = (id: string, colors: readonly string[]) => (c => c[[...id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % c.length])(colors.filter(c => c !== 'gray' && c !== 'brown'))
// a PR's checks counted (shared/types tallyOf): what holds it up, "1 failing · 5 running" ('' for neither), and the
// hover's breakdown, "3 passed · 1 failed · 5 running · 2 skipped"
export const ciShort = (t: CheckTally) => [t.fail && `${t.fail} failing`, t.pending && `${t.pending} running`].filter(Boolean).join(' · ')
const CI_WORDS = [['pass', 'passed'], ['fail', 'failed'], ['pending', 'running'], ['skip', 'skipped'], ['cancelled', 'cancelled']] as const
export const ciBreak = (t: CheckTally) => CI_WORDS.filter(([k]) => t[k]).map(([k, w]) => `${t[k]} ${w}`).join(' · ')

// ⌘K's box: what a key does. ⇥ opens the picked item's actions (its menu deeper in a menu) wherever the preview is; with
// no actions it goes to the preview's buttons (wide windows); → at the end of the typed text goes there too; ⇧⇥ back
export type PaletteKey = 'down' | 'up' | 'enter' | 'back' | 'actions' | 'deeper' | 'pane'
export function paletteKey(key: string, shift: boolean, o: { step: boolean; more: boolean; pane: boolean; atEnd: boolean }): PaletteKey | undefined {
  if (key === 'ArrowDown') return 'down'
  if (key === 'ArrowUp') return 'up'
  if (key === 'Enter') return 'enter'
  if (key === 'Tab' && shift) return 'back'
  if (key === 'Tab') return o.step ? 'deeper' : !o.more && o.pane ? 'pane' : 'actions' // none: kept in the box
  if (key === 'ArrowRight' && o.pane && !o.step && o.atEnd) return 'pane'
  if (key === 'Escape' && o.step) return 'back'
}

// U2: whether a diff opens on the PR's (Diff.tsx useScope), till you pick (whole: yours, PR or not): for a workspace that
// only links its PR or changed nothing of its own (shown), unless it has work the PR hasn't (local: uncommitted files or
// commits past the PR's head), as Ship would push it: then its Branch
export const prFirst = (pr: boolean, whole: boolean | null, shown: boolean, local = false) => pr && (whole ?? (shown && !local))

// U9: a bot's column on the Bots Board: Needs you (it asks, its last turn failed, past its spend a day), Working,
// Waiting (the rest of the on ones); off ones apart
export type BoardColumn = 'needs' | 'working' | 'waiting' | 'off'
export const boardColumn = (b: { state: string; failed?: true; over?: true; off?: true }): BoardColumn => (b.off ? 'off' : b.state === 'asks' || b.failed || b.over ? 'needs' : b.state === 'working' ? 'working' : 'waiting')

// U12: a bot's line in While you were away: what it did (merged, shipped, archived, the rest of its Activity), how many
// turns failed, its dollars; nothing done: 'nothing on its own', unless its Done: lines (under it) say what it did
export function digestLine(r: { merged: number; shipped: number; archived: number; other: number; failed: number; spend: number; guess?: true; done?: unknown[] }) {
  const n = (k: number, w: string) => (k ? [`${w} ${k}`] : [])
  const parts = [...n(r.merged, 'merged'), ...n(r.shipped, 'shipped'), ...n(r.archived, 'archived'), ...(r.other ? [`${r.other} more`] : []), ...(r.failed ? [`${r.failed} failed`] : [])]
  return [parts.join(' · ') || (r.done?.length ? '' : 'nothing on its own'), ...(r.spend ? [`${r.guess ? '~' : ''}$${r.spend.toFixed(2)}`] : [])].filter(Boolean).join(' · ')
}

// U357: its rows as drawn: without the bots and Done: lines you closed for that since (another since: none are), each with
// its line. A bot whose last line you closed stays while it did anything else
export type DigestHid = { since: number; bots: string[]; lines: string[] /* lineKey */ }
export const lineKey = (bot: string, line: string) => `${bot}\n${line}`
// A197: a line is its thread's too (thread, title); an older daemon's are words alone
const doneOf = (l: BotDigestDone | string): BotDigestDone => (typeof l === 'string' ? { text: l } : l)
export const doneKey = (bot: string, l: BotDigestDone) => lineKey(bot, l.thread ? `${l.thread}\n${l.text}` : l.text)
export const digestRows = <R extends Omit<Parameters<typeof digestLine>[0], 'done'> & { id: string; done: (BotDigestDone | string)[] }>(rows: R[], since: number, hid?: DigestHid): (Omit<R, 'done'> & { done: BotDigestDone[]; line: string })[] => {
  const h = hid?.since === since ? hid : undefined
  return rows.flatMap(r => {
    const [line, done] = [digestLine(r), r.done.map(doneOf).filter(l => !h?.lines.includes(doneKey(r.id, l)))]
    return h?.bots.includes(r.id) || (!line && !done.length) ? [] : [{ ...r, done, line }]
  })
}

// V5: a sheet's drag (Ship.tsx grabMove): its height past either end on a rubber band (a quarter of the way); the
// detent nearest a height; where a let-go heads, its height 200 ms on at v px/ms (down positive: smaller)
export const dragHeight = (h: number, lo: number, hi: number) => (h > hi ? hi + (h - hi) * 0.25 : h < lo ? lo - (lo - h) * 0.25 : h)
export const nearestOf = <K extends string>(h: number, hs: Record<K, number>) => (Object.keys(hs) as K[]).reduce((m, x) => (Math.abs(hs[x] - h) < Math.abs(hs[m] - h) ? x : m))
export const flickTo = <K extends string>(h: number, v: number, hs: Record<K, number>) => nearestOf(h - v * 200, hs)


// V14: a bot's face (ui.tsx BotFace): off, idle; at work or asking, so; V16: its last turn failed or past its Spend a
// day, failed (never the smile), before unread's done
export type Face = Partial<Pick<BotView, 'state' | 'unread' | 'off' | 'failed' | 'over'>>
export const faceOf = (b: Face) => (b.off ? 'idle' : b.state === 'working' ? 'working' : b.state === 'asks' ? 'asks' : b.failed || b.over ? 'failed' : b.unread ? 'done' : 'idle')

// U23: a page's button on the rail (its More, a phone's bottom bar): its page, or, on it already, the page as it is
// (the bot, spec, note or section open), never back to Projects (Projects' own button, Esc or Close do that). With
// the rail off, its foot buttons and ⌘, have no Projects beside them: they still toggle (pageToggle)
export type PageKey = 'board' | 'schedules' | 'specs' | 'workflows' | 'desk' | 'notes' | 'todos' | 'glance' | 'calendar' | 'bots' | 'ai' | 'settings'
const holds = (d: Dialog, k: string) => !!d && typeof d === 'object' && k in d
export const PAGES: Record<PageKey, [on: (d: Dialog) => boolean, open: Dialog]> = {
  board: [d => d === 'board', 'board'],
  schedules: [d => d === 'schedules' || holds(d, 'schedules'), 'schedules'],
  specs: [d => holds(d, 'specs'), { specs: '' }],
  workflows: [d => holds(d, 'workflows'), { workflows: '' }],
  desk: [d => d === 'desk', 'desk'],
  notes: [d => holds(d, 'note'), { note: '' }],
  todos: [d => d === 'todos', 'todos'],
  glance: [d => d === 'glance', 'glance'],
  calendar: [d => d === 'calendar', 'calendar'],
  bots: [d => holds(d, 'bots'), { bots: '' }],
  ai: [d => d === 'ai', 'ai'],
  settings: [d => d === 'settings' || holds(d, 'settings') || holds(d, 'section'), 'settings'],
}
export const railPage = (d: Dialog, to: PageKey | 'projects'): Dialog => (to === 'projects' ? null : PAGES[to][0](d) ? d : PAGES[to][1])
// U172: Escape, × and ⌘, in Settings: the last place before it in the window's history (at, i: where it is now) that isn't
// Settings and is still there; -1: none, the workspace. Pure
export const settingsBack = <P extends { d: Dialog }>(at: readonly P[], i: number, gone: (p: P) => boolean) => at.slice(0, i).findLastIndex(p => !PAGES.settings[0](p.d) && !gone(p))
export const pageToggle = (d: Dialog, to: PageKey): Dialog => (PAGES[to][0](d) ? null : PAGES[to][1])

// the Bots page as it opens, so that back and forward (App's hist) go to what was on screen: the Board (asked for, or
// left on it), else the bot asked for, the one you had last, the first, or with none New bot's form. Its own answer again
// for what it gave: App settles the dialog on it, so another window's pick (the same storage) doesn't move this one's
export const botsPlace = (d: { bots: string; thread?: string; tab?: BotTab; board?: boolean }, bots: { id: string }[], last: { board: boolean; id: string }): { bots: string; thread?: string; tab?: BotTab; board?: boolean } =>
  (d.board ?? (!d.bots && last.board)) ? { bots: '', board: true } : { bots: d.bots || (bots.find(b => b.id === last.id) ?? bots[0])?.id || 'new', ...(d.thread && { thread: d.thread }), ...(d.tab && d.tab !== 'chat' && d.bots && d.bots !== 'new' && { tab: d.tab }) }

// the first of a chat's groups (Ai.tsx turns: a message, or a run of tool lines) that came after you last read it, not
// your own words: where its New line goes; -1: none
export const newFromOf = (groups: ({ role: string; at: number } | { role: string; at: number }[])[], seen: number) => groups.findIndex(g => (m => m.at > seen && m.role !== 'user')(Array.isArray(g) ? g[0] : g))

// a typed command as its words, quotes as a shell reads them ("a b", --flag="a b"), and back (Settings › Tools of a bot)
// ponytail: no backslashes or variables; a word with both kinds of quotes doesn't come back as it was
export const cmdWords = (line: string) => (line.match(/(?:"[^"]*"|'[^']*'|\S)+/g) ?? []).map(w => w.replace(/"([^"]*)"|'([^']*)'/g, (_, a, b) => a ?? b))
export const cmdLine = (words: string[]) => words.map(w => (!w || /[\s"']/.test(w) ? (w.includes("'") ? `"${w}"` : `'${w}'`) : w)).join(' ')
// R78: files added one at a time, each on its own: one that fails doesn't stop the rest. What the row says after: nothing
// when all went, else '<n> added · <m> failed: <names>' (each its reason in the title, not here)
export async function addEach<F extends { name: string }>(files: readonly F[], add: (f: F) => Promise<unknown>) {
  const added: string[] = []
  const failed: { name: string; why: string }[] = []
  for (const f of files)
    try {
      await add(f)
      added.push(f.name)
    } catch (e) {
      failed.push({ name: f.name, why: (e as Error).message })
    }
  return { added, failed, says: failed.length ? `${added.length} added · ${failed.length} failed: ${failed.map(x => x.name).join(', ')}` : '' }
}

// U82: a bot's Activity by kind (its chips): All, and these four; the rest (a tab closed, an archive, a message, a
// file) under All only
// U88: a hidden workspace's badge in the sidebar's Hidden group: when it comes back (its clock time, a weekday first
// past today), or asks: back when one of its agents asks you something
export const hiddenBadge = (h: { till?: number; untilAsk?: true } | undefined, now = Date.now()) => {
  if (h?.untilAsk) return 'asks'
  if (!h?.till) return ''
  const d = new Date(h.till)
  const t = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return d.toDateString() === new Date(now).toDateString() ? t : `${d.toLocaleDateString([], { weekday: 'short' })} ${t}`
}
export const ACT_CHIPS = ['All', 'Answers', 'PRs', 'Requests', 'Tasks'] as const
export type ActChip = (typeof ACT_CHIPS)[number]
const CHIP_OF: Partial<Record<BotAct['kind'], ActChip>> = { answer: 'Answers', merge: 'PRs', ship: 'PRs', 'vault-http': 'Requests', task: 'Tasks', routine: 'Tasks' }
export const actIn = (chip: ActChip, kind: BotAct['kind']) => chip === 'All' || CHIP_OF[kind] === chip
// U84: a followed workspace's line in a bot's Work tab: its wakes and idle ones, warned one idle wake-up before it
// stops (tip says so); stopped, why: you paused it, its idle limit, its wake limit (else Done: or Stop)
export function followWords(fb: { wakes?: number; idle?: number; stopped?: true; unfollowed?: true }, max: number, wakeMax: number): { text: string; warn?: true; tip?: string } {
  const [wakes, idle] = [fb.wakes ?? 0, fb.idle ?? 0]
  if (fb.unfollowed) return { text: 'paused by you' }
  if (fb.stopped) return { text: idle >= max ? 'stopped: idle limit' : wakes >= wakeMax ? 'stopped: wake limit' : 'stopped' }
  const near = max >= 2 && idle >= max - 1
  return { text: `${wakes} wakes, ${idle} idle of ${max}`, ...(near && { warn: true as const, tip: 'stops after 1 more idle wake-up' }) }
}
// a workspace with no tabs (panels.tsx Ready): how many of its Reopen cards to show, the newest first: 3 at most, none
// closed over a day ago (⇧⌘T, the + menu and ⌘K keep every one)
export const READY_REOPEN = 3
export const readyReopens = (closed: { at: number }[] = [], now = Date.now()) => closed.slice(0, READY_REOPEN).filter(c => now - c.at < 864e5).length

// U103: what you changed in the Ship sheet, by workspace, laid over the next draft as it's opened again (Ship.tsx): only
// the fields that differ from the draft they were typed on; off: files left out. Never what let a secret or a changed hook
// through: asked each time. In memory, gone with a window reload. tab: shipped with, by that tab: dropped once it went well
// (shipDone); proof: the Done check's section in the body as it was then
export type ShipFields = { message: string; title: string; body: string; base: string; reviewers: string; draft: boolean; off: string[] }
export type ShipKept = { fields: Partial<ShipFields>; tab?: string; proof?: string; project?: string /* U188: shipped as a new PR of this project's: its reviewers kept to suggest */ }
export const shipKept = new Map<string, ShipKept>()
export const shipEdited = (now: ShipFields, fresh: ShipFields) =>
  Object.fromEntries(Object.entries(now).filter(([k, v]) => String(v) !== String(fresh[k as keyof ShipFields]))) as Partial<ShipFields>
// a file that's gone or new meanwhile: as the draft says (gone, or ticked)
export function shipOver(fresh: ShipFields, kept: Partial<ShipFields>, files: string[]): ShipFields {
  return { ...fresh, ...kept, off: (kept.off ?? fresh.off).filter(p => files.includes(p)) }
}
// the view's tabs, as they come (Dialogs): a ship's that ended well takes its words along; one that failed keeps them, also
// once you close its tab
export function shipDone(tabs: { id: string; code?: number }[], kept = shipKept, good?: (project: string, reviewers: string) => void) {
  for (const [ws, k] of kept) if (k.tab && tabs.some(t => t.id === k.tab && t.code === 0)) k.project && k.fields.reviewers && good?.(k.project, k.fields.reviewers), kept.delete(ws)
}
// a kept body's old Done check section swapped for the one that's current now, or taken out: a PR never says more than was checked
export const proofRenewed = (body: string, was: string, now?: string) => (now ? body.replace(was, () => now) : body.replace(was, '').trimEnd())
// R136: gh signed out, on this Mac or an SSH host: the bar's and the notification's
export const ghOutWords = (host: string) => `gh isn't signed in${host && ` on ${host}`}`
// V88: New Workspace › Existing branch as it's typed: the branches with it in their name, the free ones first, then the ones
// it starts (⏎ picks the first)
export function branchesLike(branches: string[], typed: string, out: Record<string, unknown> = {}): string[] {
  const q = typed.trim().toLowerCase()
  const at = (b: string) => b.toLowerCase().indexOf(q)
  return branches.filter(b => at(b) >= 0).sort((a, b) => Number(!!out[a]) - Number(!!out[b]) || Number(at(a) > 0) - Number(at(b) > 0))
}
// the line under that field. done: you left it, or asked to create: only then is a branch that isn't there a warning
export function branchLine(o: { typed: string; branches: string[]; out: Record<string, { ws?: string; path: string }>; done: boolean; project: string; base: string; ahead?: number; nameOf: (ws: string) => string }): { kind: 'free' | 'taken' | 'like' | 'none'; warn?: true; text: string } {
  const b = o.typed.trim()
  const has = o.out[b]
  if (has) return { kind: 'taken', warn: true, text: has.ws ? `${b} is checked out in ${o.nameOf(has.ws)}.` : `${b} is checked out in ${has.path}: switch that folder to another branch first.` }
  if (o.branches.includes(b)) return { kind: 'free', text: `Reuses ${b}${o.ahead !== undefined ? ` (${o.ahead} commit${o.ahead === 1 ? '' : 's'} ahead of ${o.base})` : ''}. No new branch.` }
  if (o.done) return { kind: 'none', warn: true, text: `No local branch ${b} in ${o.project}.` }
  const n = branchesLike(o.branches, b).length
  return { kind: 'like', text: n ? `${n} ${n === 1 ? 'branch matches' : 'branches match'}` : 'No branch matches' }
}
// F73: Needs you › Suggested: the open tasks agents suggested, in workspaces you haven't muted
export type Suggested = { w: WorkspaceView; s: SuggestedTask }
export const suggestedIn = (ws: WorkspaceView[]): Suggested[] => ws.flatMap(w => (w.archived || w.muted ? [] : (w.suggests ?? []).filter(s => !s.answered).map(s => ({ w, s }))))

// how a file pasted or dropped in is attached (PromptInput's keepFile): a picture (ext) and any other file kept by the
// daemon, one too big or a folder (U135: never read) by its own path when the agent can reach it (at), else why not
const PIC_EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' }
export function keepHow(f: { type: string; size: number; dir?: boolean }, o: { files: boolean; at: () => string | undefined }): { ext?: string; at?: string; no?: string } {
  if (f.dir) return (at => (at ? { at } : { no: 'a folder goes in by its path, in the app on this Mac only' }))(o.at())
  const ext = PIC_EXT[f.type]
  if (!ext && !o.files) return { no: 'PNG, JPEG, GIF or WebP only' }
  if (f.size <= (ext ? 20 << 20 : FILE_MAX)) return { ext }
  return (at => (at ? { at } : { no: `over ${ext ? 20 : 25} MB` }))(o.at())
}

// what the Ship sheet says first (V94), a chip each: what's in the way, what still runs, what's fine; act: the button in it
export type ShipCheck = { key: 'check' | 'overlaps' | 'pull' | 'base' | 'body' | 'split'; tone: 'bad' | 'warn' | 'run' | 'plain' | 'ok'; text: string; act?: string }
const TONES = ['bad', 'warn', 'run', 'plain', 'ok']
export function shipChecks(o: { migration?: string /* F121: two that clash, in words */; remote?: number /* F100 */; check?: string; overlaps: number; behind: number; base: string; grown?: { was: { files: number; lines: number }; now: { files: number; lines: number } }; files?: number /* set: enough of them to split */ }): ShipCheck[] {
  const { check: c, grown: g } = o
  const s = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
  const all: ShipCheck[] = [
    ...(c ? [{ key: 'check', ...(c === 'passed' ? { tone: 'ok', text: 'Done check passed' } : c === 'checking' ? { tone: 'run', text: 'Done check running' } : c === 'known' ? { tone: 'warn', text: 'Done check red, not by this branch' } : c === 'unchecked' ? { tone: 'warn', text: "Done check didn't run" } : { tone: 'bad', text: 'Done check failed' }) } as ShipCheck] : []),
    o.migration ? { key: 'overlaps', tone: 'warn', text: o.migration, act: 'See them' } : o.overlaps ? { key: 'overlaps', tone: 'warn', text: `${s(o.overlaps, 'overlap')} with other work`, act: 'See them' } : { key: 'overlaps', tone: 'ok', text: 'No overlaps' },
    ...(o.remote ? [{ key: 'pull', tone: 'warn', text: `${s(o.remote, 'commit')} on its PR's branch not here`, act: 'Pull first' } as ShipCheck] : []),
    o.behind ? { key: 'base', tone: 'warn', text: `${s(o.behind, 'commit')} behind ${o.base}`, act: `Update from ${o.base}` } : { key: 'base', tone: 'ok', text: `Up to date with ${o.base}` },
    ...(g ? [{ key: 'body', tone: 'warn', text: `PR description written at ${s(g.was.files, 'file')}, ${s(g.was.lines, 'line')}; now ${g.now.files}, ${g.now.lines}`, act: 'Update description' } as ShipCheck] : []),
    ...(o.files ? [{ key: 'split', tone: 'plain', text: `${o.files} files in one PR`, act: 'Split into stack…' } as ShipCheck] : []),
  ]
  return all.sort((a, b) => TONES.indexOf(a.tone) - TONES.indexOf(b.tone))
}

// F100: what its PR's branch on GitHub has and the worktree hasn't
export const aheadWords = (a: { n: number; by: string; subject: string }) => `${a.n} commit${a.n === 1 ? '' : 's'} on its PR's branch ${a.n === 1 ? "isn't" : "aren't"} here: “${plainLine(a.subject, 80)}”, by ${plainLine(a.by, 40)}.`
// how soon a run is: in 5 min, in 3 h, in 2 days
export const soon = (t: number, now = Date.now()) => {
  const m = Math.max(0, Math.round((t - now) / 60000))
  const h = Math.round(m / 60)
  const d = Math.round(m / 60 / 24)
  return m < 1 ? 'now' : m < 60 ? `in ${m} min` : h < 24 ? `in ${h} h` : d === 1 ? 'in a day' : `in ${d} days`
}
// a scheduled task's name: its own, else its extension's action's, else its prompt's start
export const schedName = (s: { name?: string; prompt: string; widget?: string; action?: string }, widgets?: readonly { id: string; name: string }[]) =>
  s.name || (s.widget && !s.prompt ? `${widgets?.find(w => w.id === s.widget)?.name ?? s.widget}: ${s.action || 'fetch'}` : s.prompt.slice(0, 40))

// U180: a toast's time: ms it has, from (when it began to run), left once it stood still. held (the pointer or the focus on the
// toasts, the window hidden): none runs, and let go each has 2 s at least; one under way (no ms) has none
export type ToastTime = { id: number; ms?: number; from?: number; left?: number }
export const TOAST_LEAST = 2000
export const toastsHold = <T extends ToastTime>(l: T[], now: number): T[] => l.map(t => (t.ms === undefined || t.left !== undefined ? t : { ...t, left: Math.max(0, (t.from ?? now) + t.ms - now) }))
export const toastsGo = <T extends ToastTime>(l: T[], now: number): T[] => l.map(t => (t.left === undefined ? t : { ...t, ms: Math.max(TOAST_LEAST, t.left), from: now, left: undefined }))
// those over, and how long till the next (none runs: undefined)
export const toastsDue = (l: ToastTime[], now: number) => (run => ({ due: run.filter(t => (t.from ?? now) + t.ms! <= now).map(t => t.id), next: run.filter(t => (t.from ?? now) + t.ms! > now).reduce<number | undefined>((m, t) => Math.min(m ?? Infinity, (t.from ?? now) + t.ms! - now), undefined) }))(l.filter(t => t.ms !== undefined && t.left === undefined))

// V111: what you typed in the Reader, its code apart from its words: ``` and ~~~ blocks and `code` in a line, nothing else (a #,
// a * or a table stays as typed). A block never closed is text, one in a > quote too. ponytail: a fence indented past
// three spaces is text, as in Markdown outside a list
export type UserPart = { text: string } | { code: string; inline: true } | { code: string; lang: string }
export function userParts(text: string): UserPart[] {
  const out: UserPart[] = []
  let words: string[] = []
  const flush = () => {
    const t = words.join('\n')
    let at = 0
    for (const m of t.matchAll(/(?<!`)`([^`\n]+)`(?!`)/g)) {
      if (m.index > at) out.push({ text: t.slice(at, m.index) })
      out.push({ code: m[1], inline: true })
      at = m.index + m[0].length
    }
    if (at < t.length) out.push({ text: t.slice(at) })
    words = []
  }
  const lines = text.split('\n')
  const open: Record<string, number> = {} // a fence with no end below: none as long or longer has one either (a long log is read once)
  for (let i = 0; i < lines.length; i++) {
    const [, f, info] = /^ {0,3}(`{3,}|~{3,})([^`]*)$/.exec(lines[i]) ?? []
    let end = -1
    if (f && !(f.length >= open[f[0]])) {
      const shut = new RegExp(`^ {0,3}\\${f[0]}{${f.length},}\\s*$`)
      for (end = i + 1; end < lines.length && !shut.test(lines[end]); ) end++
      if (end === lines.length) (end = -1), (open[f[0]] = f.length)
    }
    if (end < 0) {
      words.push(lines[i])
      continue
    }
    flush()
    out.push({ code: lines.slice(i + 1, end).join('\n'), lang: info.trim().split(/\s/)[0] })
    i = end
  }
  flush()
  return out
}
