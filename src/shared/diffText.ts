// A35: a workspace's diff as laki_diff and laki diff --stat say it: a line a file with its + and − (statText), and, for a
// model, the whole diff up to DIFF_SHOWN characters: past that the table first, so every file is named, then the start
// of it (diffText). One file's is always whole. Pure: test/lcov.test.ts
export const DIFF_SHOWN = 60 << 10
const FILES_SHOWN = 400
type File = { path: string; add: number; del: number; status: string }
const kb = (n: number) => `${Math.round(n / 1024).toLocaleString('en-US')} KB`

export function statText(files: readonly File[]): string {
  if (!files.length) return 'no changes'
  const sum = (k: 'add' | 'del') => files.reduce((n, f) => n + f[k], 0)
  const rows = files.slice(0, FILES_SHOWN).map(f => `${f.status[0] === '?' ? 'A' : f.status[0]}  ${f.path}  +${f.add} −${f.del}`)
  return [...rows, ...(files.length > FILES_SHOWN ? [`… ${files.length - FILES_SHOWN} more files`] : []), `${files.length} file${files.length === 1 ? '' : 's'} changed, +${sum('add')} −${sum('del')}`].join('\n')
}

export function diffText(d: { files: readonly File[]; diff: string }, o: { stat?: boolean; path?: string } = {}): string {
  if (!d.files.length && !d.diff) return o.path ? `no changes in ${o.path}` : 'no changes'
  if (o.stat) return statText(d.files)
  if (o.path || d.diff.length <= DIFF_SHOWN) return d.diff || 'no changes'
  return `${statText(d.files)}\n\nShowing ${kb(DIFF_SHOWN)} of ${kb(d.diff.length)} — call laki_diff with path to inspect a specific file.\n\n${d.diff.slice(0, DIFF_SHOWN)}`
}
