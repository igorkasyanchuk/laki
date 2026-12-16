// The new side's path of a "diff --git a/… b/…" line, as the file is named: one with " b/" in it, one git writes quoted
// (a quote, a backslash, a tab: "b/it\"s.ts", octal bytes) read too. Pure: test/walk.test.ts
// ponytail: a rename whose old name has " b/" in it is read wrong: nothing in that line tells the two apart
const ESC: Record<string, number> = { a: 7, b: 8, t: 9, n: 10, v: 11, f: 12, r: 13, '"': 34, '\\': 92 }
const unquoted = (s: string) =>
  new TextDecoder().decode(new Uint8Array(Array.from(s.matchAll(/\\([0-7]{3}|.)|[^\\]+/g)).flatMap(m => (m[1] === undefined ? Array.from(new TextEncoder().encode(m[0])) : [m[1].length === 3 ? parseInt(m[1], 8) : (ESC[m[1]] ?? m[1].charCodeAt(0))]))))
export function diffPath(line: string): string | undefined {
  const s = line.replace(/^diff --git /, '')
  const q = /(?:^| )"b\/((?:[^"\\]|\\.)*)"$/.exec(s)
  if (q) return unquoted(q[1])
  const n = (s.length - 5) / 2 // a/<name> b/<name>: the same name twice, unless it's a rename
  if (n > 0 && Number.isInteger(n) && s.slice(2 + n, 5 + n) === ' b/' && s.slice(2, 2 + n) === s.slice(5 + n)) return s.slice(5 + n)
  return / b\/(.*)$/.exec(s)?.[1]
}
