// F115: the commit a squash (or a merge commit) leaves in the base for good, from its PR: the title and number, then the
// description's prose without what was for its reviewers (checklists, HTML comments, Laki's own parts), then the project's
// trailers, once each. Pure (test/units-more.test.ts); daemon/pr.ts merge gives it to gh or glab, the merge box shows it first
import { withTrailers } from './prTemplate.ts'
import { PROOF_HEAD } from './proof.ts'
import { WALK_HEAD } from './walk.ts'

export type MergeText = { subject: string; body: string }
export const MERGE_BODY = 2000
// a part of the body by its heading, up to the next of its level or higher
const without = (s: string, head: string) => {
  const lines = s.split('\n')
  const i = lines.findIndex(l => l.trim() === head)
  if (i < 0) return s
  const j = lines.findIndex((l, n) => n > i && /^#{1,2} /.test(l))
  return [...lines.slice(0, i), ...(j < 0 ? [] : lines.slice(j))].join('\n')
}
export function mergeText(pr: { number: number; title?: string; body?: string; forge?: string }, trailers: string[] = []): MergeText {
  const no = `(${pr.forge === 'gitlab' ? '!' : '#'}${pr.number})`
  const title = (pr.title ?? '').replace(/\s+/g, ' ').trim()
  // ponytail: a squash of several people's commits loses the Co-authored-by lines GitHub writes itself: Use GitHub's text keeps them
  let s = (pr.body ?? '').replace(/\r\n?/g, '\n').replace(/<!--[\s\S]*?(-->|$)/g, '')
  for (const h of [PROOF_HEAD, WALK_HEAD]) s = without(s, h)
  s = s.replace(/^[ \t]*[-*+] \[[ xX]\] .*\n?/gm, '')
  // a heading with nothing left under it goes too
  for (let was = ''; was !== s; ) (was = s), (s = s.replace(/^#{1,6} .*\n+(?=#{1,6} |\s*$(?![\s\S]))/gm, ''))
  s = s.replace(/^#{1,6} [^\n]*$(?![\s\S])/m, '').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim()
  if (s.length > MERGE_BODY) s = (cut => cut.slice(0, Math.max(cut.lastIndexOf('\n\n'), cut.lastIndexOf('\n'), 0) || cut.length).trimEnd())(s.slice(0, MERGE_BODY)) // at a paragraph's end, or a line's
  return { subject: title.endsWith(no) ? title : `${title} ${no}`.trim(), body: withTrailers(s, trailers).trim() }
}
// as a caller gave it: one line, and a body
export function mergeTextOk(v: unknown): MergeText | undefined {
  if (!v || typeof v !== 'object') return undefined
  const { subject, body } = v as Record<string, unknown>
  const s = typeof subject === 'string' ? subject.replace(/\s+/g, ' ').trim().slice(0, 300) : ''
  return s ? { subject: s, body: typeof body === 'string' ? body.replace(/\r\n?/g, '\n').trim().slice(0, 20_000) : '' } : undefined
}
