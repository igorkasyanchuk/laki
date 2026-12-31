// A361: a project's rules an agent doesn't read to the end. Only where its own documentation says how much it reads:
// Codex, project_doc_max_bytes of its config.toml (32 KiB unless set), its project files together, the repo's root first.
// Pure: test/rule-limit.test.ts
export const CODEX_DOC_MAX = 32 << 10
// the limit a config.toml sets, at its top (before any [table]); not set, or not a number: Codex's own
export function codexDocMax(toml: string): number {
  const top = toml.split(/^\s*\[/m)[0]
  const n = /^\s*project_doc_max_bytes\s*=\s*([\d_]+)\s*(?:#.*)?$/m.exec(top)?.[1]
  return n ? Number(n.replaceAll('_', '')) : CODEX_DOC_MAX
}
export type RuleCut = { path: string; at: string; size: number /* all of them together */; limit: number; heading?: string /* the first one past the limit, in the file it falls in or a later one */ }
// the first Markdown heading that starts at or past byte `from`, one in a code fence aside
export function headingPast(text: string, from: number): string | undefined {
  let at = 0
  let fence = false
  for (const line of text.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence
    else if (!fence && at >= from && /^#{1,6}\s+\S/.test(line)) return line.replace(/^#+\s+/, '').replace(/\s*#*\s*$/, '').slice(0, 80)
    at += Buffer.byteLength(line) + 1
  }
}
// files: in the order it reads them. undefined: all of it is read
export function ruleCut(files: { path: string; at: string; size: number }[], limit: number, read: (path: string) => string): RuleCut | undefined {
  const size = files.reduce((n, f) => n + f.size, 0)
  if (size <= limit) return
  let left = limit
  const i = files.findIndex(f => (f.size > left ? true : ((left -= f.size), false)))
  const heading = files.slice(i).reduce<string | undefined>((h, f, n) => h ?? headingPast(read(f.path), n ? 0 : left), undefined)
  return { path: files[i].path, at: files[i].at, size, limit, ...(heading && { heading }) }
}
const kb = (n: number) => `${Math.round(n / 1024)} KB`
export const cutSays = (c: RuleCut) => `Codex reads the first ${kb(c.limit)} of these ${kb(c.size)}${c.heading ? `: nothing from “${c.heading}” on` : ''}`
export const shortenAsk = (c: RuleCut) => `Shorten ${c.at}: Codex reads the first ${kb(c.limit)} of a project's rules and they are ${kb(c.size)} now${c.heading ? `, so everything from “${c.heading}” on is never read` : ''}. Keep every rule that changes what an agent does, drop what repeats or what the code already says, and move long reference parts to files of their own that it names. Show me the diff before you commit.`
