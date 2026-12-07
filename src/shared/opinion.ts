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
