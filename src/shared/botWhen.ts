// A188: what a bot's check-in waits for that Laki reads itself, no model asked (laki_bot_wake when): "pr <url> merged"
// (or closed), "issue <url> closed", "release 1.2.0 out" (or "release owner/repo 1.2.0 out"), "workspace <id> done",
// "check <id> over". A356: "release run", a release of Laki's own under way (scripts/release-run.ts): a line at each of its
// stages, till it's over. daemon/botWhen.ts looks. Pure: test/bot-when.test.ts
import { skipOn } from './runStart.ts'
import { GH_LINK } from './types.ts'

export type WakeWhen = { kind: 'pr' | 'issue' | 'release' | 'workspace' | 'check' | 'run'; ref: string /* a PR's or issue's URL, a release run's id ('': the one under way), else as skipOn has it */; is: 'merged' | 'closed' | 'out' | 'done' | 'over'; repo?: string /* a release's, when said */ }
const END = { release: ['out', /\s+(?:out|published)$/i], workspace: ['done', /\s+done$/i], check: ['over', /\s+(?:over|done)$/i] } as const
export function parseWhen(v: unknown): WakeWhen {
  const t = String(v ?? '').trim()
  const link = /^(pr|issue)\s+(\S+)(?:\s+(merged|closed))?$/i.exec(t)
  if (link) {
    const m = GH_LINK.exec(link[2])
    if (!m) throw new Error(`when: ${link[1]} takes its GitHub link: ${link[1]} https://github.com/owner/repo/${link[1] === 'issue' ? 'issues' : 'pull'}/812 ${link[1] === 'issue' ? 'closed' : 'merged'}`)
    const kind = m[3] === 'pull' ? 'pr' : 'issue'
    return { kind, ref: `https://github.com/${m[1]}/${m[2]}/${m[3]}/${m[4]}`, is: kind === 'issue' || /closed/i.test(link[3] ?? '') ? 'closed' : 'merged' }
  }
  if (/^release\s+run$/i.test(t)) return { kind: 'run', ref: '', is: 'over' }
  const kind = (['release', 'workspace', 'check'] as const).find(k => t.toLowerCase().startsWith(`${k} `))
  const rest = kind && t.replace(END[kind][1], '')
  const repo = kind === 'release' ? /^release\s+([\w.-]+\/[\w.-]+)[\s@]+/i.exec(rest!)?.[1] : undefined
  const on = rest && skipOn(repo ? `release ${rest.slice(rest.indexOf(repo) + repo.length + 1).trim()}` : rest)
  if (!kind || !on) throw new Error('when: "pr <url> merged", "issue <url> closed", "release 1.2.0 out", "release run", "workspace <id> done" or "check <id> over"')
  return { kind, ref: on.ref, is: END[kind][0], ...(repo && { repo }) }
}
// in words: PR #812 merged
export const whenSays = (w: WakeWhen) =>
  w.kind === 'run' ? 'the release run, told at each stage' : w.kind === 'pr' || w.kind === 'issue' ? `${w.kind === 'pr' ? 'PR' : 'issue'} #${w.ref.split('/').pop()} (${w.ref.split('/').slice(3, 5).join('/')}) ${w.is}` : w.kind === 'release' ? `release ${w.ref}${w.repo ? ` of ${w.repo}` : ''} out` : w.kind === 'workspace' ? `nothing at work in ${w.ref}` : `${w.ref}’s checks over`
