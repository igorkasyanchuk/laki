// Ship's PR body from the repo's own template (core.ts prTemplate finds it): pure
// where each forge keeps it, the first that's there wins
export const PR_TEMPLATES = ['.github/pull_request_template.md', '.github/PULL_REQUEST_TEMPLATE.md', 'docs/pull_request_template.md', 'docs/PULL_REQUEST_TEMPLATE.md', 'pull_request_template.md', 'PULL_REQUEST_TEMPLATE.md']
export const MR_TEMPLATES = ['.gitlab/merge_request_templates/Default.md']
export const TEMPLATE_MAX = 20 * 1024

// the template with its HTML comments gone and the summary under its first heading that reads like a description
// (What, Summary, Description, Changes), else before its first heading; its checklists as they are (unticked)
export function fillTemplate(template: string, summary: string): string {
  const lines = template
    .replace(/<!--[\s\S]*?(-->|$)/g, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
  const said = summary.trim()
  if (said) {
    const heading = (l: string) => /^\s{0,3}#{1,6}\s/.test(l)
    const at = lines.findIndex(l => heading(l) && /\b(what|summary|description|changes)\b/i.test(l))
    if (at >= 0) lines.splice(at + 1, 0, '', said)
    else {
      const first = lines.findIndex(heading)
      lines.splice(first < 0 ? 0 : first, 0, said, '')
    }
  }
  return lines
    .map(l => l.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

// a PR that closes the workspace's issue when merged (GitHub's and GitLab's keyword): its body's last line, Closes #n,
// after one blank line; a body that already says it (close, closes, closed, fix, fixes, fixed, resolve… #n) as it is
export const closesSaid = (body: string, n: number) => new RegExp(`\\b(close[sd]?|fix(e[sd])?|resolve[sd]?):?\\s+#${n}(?!\\d)`, 'i').test(body)
export const withCloses = (body: string, n: number) => (closesSaid(body, n) ? body : `${body.trimEnd()}${body.trim() ? '\n\n' : ''}Closes #${n}`)
// the issue's repo is one of these remotes' (as git reads it, as set): host and whole path alike (a GitLab subgroup's
// too), any case. ponytail: an SSH alias (git@github-work:o/r) isn't its host: no match, no Closes
const remoteAt = (u: string) => (m => m && `${m[1]}/${m[2]}`.toLowerCase())(/^(?:[a-z][\w+.-]*:\/\/)?(?:[^@/\s]+@)?([^/:\s]+)(?::\d+)?[:/]\/?(.+?)(?:\.git)?\/?$/i.exec(u.trim()))
export const issueOfRemote = (issueUrl: string, remotes: string[]) => (is => !!is && remotes.some(u => remoteAt(u) === `${is[1]}/${is[2]}`.toLowerCase()))(/^https?:\/\/([^/]+)\/(.+?)\/(?:-\/)?issues\/\d+\/?$/i.exec(issueUrl))
export const withoutCloses = (body: string, n: number) => body.replace(new RegExp(`(\\n\\n)?^Closes #${n}[ \\t]*$`, 'm'), '') // the sheet's tick off: the line it put there, wherever it is now (Add what Laki checked goes after it)

// commit trailers (a project's Commit trailers, .laki.json's trailers): Token: value lines, five at most; a value may
// have {{…}} agent variables (types.ts AGENT_VARS, {{agent}}: its display name), filled as Ship commits
export const TRAILER = /^[A-Za-z][A-Za-z0-9-]{0,59}: \S[^\n\r]{0,499}$/
export const TRAILERS_MAX = 5
// projectSet's: the lines as kept (none: undefined), else why not
export function trailersOk(v: unknown) {
  if (v === undefined || v === null) return
  if (!Array.isArray(v)) throw new Error('trailers: a list of Token: value lines')
  const l = v.map(x => String(x).trim()).filter(Boolean)
  const bad = l.find(x => !TRAILER.test(x))
  if (bad !== undefined) throw new Error(`commit trailer ${JSON.stringify(bad.slice(0, 80))}? one line, Token: value (Signed-off-by: Ana <ana@example.com>)`)
  if (l.length > TRAILERS_MAX) throw new Error(`commit trailers: ${TRAILERS_MAX} at most`)
  return l.length ? [...new Set(l)] : undefined
}
// the lines a message gets: each one whose token it hasn't already with that value (any case for the token)
const trailerKey = (l: string) => (i => `${l.slice(0, i).trim().toLowerCase()}:${l.slice(i + 1).trim()}`)(l.indexOf(':'))
export const trailersToAdd = (message: string, lines: string[]) => (has => [...new Set(lines)].filter(l => !has.has(trailerKey(l))))(new Set(message.split('\n').filter(l => l.includes(':')).map(trailerKey)))
// the message with them at its end: in its last paragraph when that is trailers already, else after one blank line
// (git's own place; git commit --trailer needs 2.32, and Laki asks for no git version)
export function withTrailers(message: string, lines: string[]) {
  const add = trailersToAdd(message, lines)
  if (!add.length) return message
  const m = message.trimEnd()
  const last = m.split(/\n\s*\n/)
  return `${m}${last.length > 1 && last.at(-1)!.split('\n').every(l => /^[A-Za-z][\w-]*: /.test(l)) ? '\n' : '\n\n'}${add.join('\n')}`
}
// U189: a commit's message in two: its subject (the first line) and its body, a blank line between them as git has it
export function msgParts(text: string): { subject: string; body: string } {
  const [subject, ...rest] = text.replace(/\r\n?/g, '\n').split('\n')
  return { subject, body: rest.join('\n').replace(/^\n+/, '') }
}
export const msgOf = (subject: string, body: string) => (body.trim() ? `${subject}\n\n${body}` : subject)
