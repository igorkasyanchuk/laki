// Second opinion (daemon/verify.ts runSecondOpinion): another agent's review of a diff, read back as findings. Its
// answer is asked for a line per problem, "<high|medium|low> <file>:<line> <what is wrong>"; a model drifts (a bullet,
// bold, backticks, no severity, no place), so each line is read loosely: what it can't place is kept as text alone
export type Finding = { severity: 'high' | 'medium' | 'low'; file?: string; line?: number; text: string }

const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+/
const SEV = /^\**\s*(high|medium|low)\s*\**\s*[:—–-]?\s*/i
// a path (a folder in it or an extension) and a line; a range's first line
const AT = /^`?((?:[\w.@+-]+\/)*[\w.@+-]+\.[\w]+|(?:[\w.@+-]+\/)+[\w.@+-]+):(\d+)(?:[-–]\d+)?`?\s*[:—–-]?\s*/

export function findingsOf(note: string): Finding[] {
  const out: Finding[] = []
  for (const raw of note.split('\n')) {
    let l = raw.replace(BULLET, '').trim()
    if (!l || /^\W*LGTM\W*$/i.test(l)) continue
    const sev = SEV.exec(l)
    if (sev) l = l.slice(sev[0].length)
    const at = AT.exec(l)
    if (at) l = l.slice(at[0].length)
    if (!l.trim()) continue
    out.push({ severity: (sev?.[1].toLowerCase() as Finding['severity']) ?? 'medium', ...(at && { file: at[1], line: Number(at[2]) }), text: l.trim() })
  }
  return out
}

// U373: up to AREAS_MAX things you name for one run ("who may delete a project"), a conclusion each; says none: the reviewer
// gave none, or said so: shown as Not verified, never as fine
export type OpinionArea = { area: string; says?: string }
export const AREAS_MAX = 5
export const areaList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map(x => x.replace(/\s+/g, ' ').trim().slice(0, 200)).filter(Boolean).slice(0, AREAS_MAX) : [])
export const areasAsk = (areas: string[]) =>
  areas.length ? ` The user also wants these checked: ${areas.map((a, i) => `(${i + 1}) ${a}`).join('; ')}. End with one line for each, LGTM or not: AREA <its number>: <what you conclude, in a sentence>. If the diff you see doesn't show it, write exactly: AREA <its number>: not verified. A problem you find there gets its own line above too.` : ''
const AREA = /^[\s*_#>•-]*area\s*#?(\d+)[\s*_)]*[:—–-][\s*_]*(.*?)[\s*_]*$/i
// a reply a part of the diff: their AREA lines taken out, each area's conclusions (one a part that had one) put together
export function areasOf(notes: string[], areas: string[]): { notes: string[]; areas: OpinionArea[] } {
  const says = areas.map(() => [] as string[])
  const rest = notes.map(n => n.split('\n').filter(l => {
    const m = AREA.exec(l)
    const to = m && says[Number(m[1]) - 1]
    if (!to) return true
    if (/\p{L}/u.test(m[2]) && !/^\W*not (?:verified|checked)\b/i.test(m[2]) && !to.includes(m[2])) to.push(m[2].slice(0, 600))
  }).join('\n').trim())
  return { notes: rest, areas: areas.map((area, i) => ({ area, ...(says[i].length && { says: says[i].join(' ') }) })) }
}

// what goes to the workspace's agent when you send the ones you picked
export const findingsText = (agent: string, fs: Finding[]) =>
  [`A second opinion (${agent}, read-only) on your diff found:`, ...fs.map(f => `- ${f.severity}${f.file ? ` ${f.file}${f.line ? `:${f.line}` : ''}` : ''}: ${f.text}`), 'Check each; fix the real ones, and say which you left and why.'].join('\n')

// whose opinion, unless you pick: an installed one (a preset of it, not off) the workspace's agent tabs aren't, else
// any installed, else codex (its not being there is aiOnce's to say)
type P = { name: string; agent?: string; off?: boolean }
export function opinionAgent(presets: P[], tabs: { workspace: string; kind?: string; preset?: string }[], ws: string): 'claude' | 'codex' {
  const own = tabs.filter(t => t.workspace === ws && t.kind === 'agent').map(t => presets.find(p => p.name === t.preset)?.agent ?? t.preset)
  const have = (['claude', 'codex'] as const).filter(a => presets.some(p => p.agent === a && !p.off))
  return have.find(a => !own.includes(a)) ?? have[0] ?? 'codex'
}
