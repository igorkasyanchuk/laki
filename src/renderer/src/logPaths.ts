// V109: the files a log's line names (CiLog.tsx): src/cart.ts:12:5, src/cart.ts(12,5), at x (/home/runner/work/shop/shop/src/a.js:3). Each from where its word starts alone: a log's base64 lines took 10 ms each
export type LogPath = { at: number; len: number; path: string; line?: number }
const PATH = /(?<![\w@.+/-])(?:[\w@.+-]*\/)*[\w@.+-]+\.[A-Za-z]\w{0,9}(?:(?::|\()(\d{1,7})(?:[:,]\d+)?\)?)?/g
export const logPaths = (l: string): LogPath[] => {
  const s = l.length > 2000 ? l.slice(0, 2000) : l
  return [...s.matchAll(PATH)].map(m => ({ at: m.index, len: m[0].length, path: m[0].replace(/(?::|\()\d.*$/, ''), ...(m[1] && { line: Number(m[1]) }) }))
}
// one of the workspace's files: as it's said, else its end is (a runner's own folder before it); a bare name only as it's said
export function fileIn(files: ReadonlySet<string>, path: string): string | undefined {
  const parts = path.replace(/^(?:\.\/)+/, '').split('/').filter(Boolean)
  for (let i = 0; i < Math.max(1, parts.length - 1); i++) if (files.has(parts.slice(i).join('/'))) return parts.slice(i).join('/')
}
