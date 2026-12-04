// CODEOWNERS, GitHub's (ship.ts' reviewers to suggest): a line is a pattern and its owners (@login, @org/team, an email),
// # a comment. The last line that matches a path wins; one with no owners: nobody. Patterns as GitHub documents them
// (gitignore's, mostly): a leading / anchors at the repo's root, so does a / in the middle, else it matches at any depth;
// a trailing / is a folder (everything under it); * any run but /, ** any folders, ? one character; a pattern that names
// a folder owns what's under it, but one whose last part has a wildcard (docs/*) only matches files there, not deeper.
// Not GitHub's either: ! negation, [ ] ranges (such a line is skipped). Pure: test/codeowners.test.ts
export type OwnerRule = { re: RegExp; owners: string[] }
export const CODEOWNERS_AT = ['.github/CODEOWNERS', 'CODEOWNERS', 'docs/CODEOWNERS'] // the first there is the one

const glob = (p: string) => {
  let out = ''
  for (let i = 0; i < p.length; i++) {
    const c = p[i]
    if (c === '*' && p[i + 1] === '*') {
      if (p[i + 2] === '/') (out += '(?:.*/)?'), (i += 2)
      else (out += '.*'), (i += 1)
    } else if (c === '*') out += '[^/]*'
    else if (c === '?') out += '[^/]'
    else out += c.replace(/[.+^${}()|\\]/g, '\\$&')
  }
  return out
}

export function codeowners(text: string): OwnerRule[] {
  const rules: OwnerRule[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const words = line.split(/\s+/)
    let pat = words[0].replace(/^\\#/, '#')
    const owners: string[] = []
    for (const w of words.slice(1)) {
      if (w.startsWith('#')) break // a comment after the owners
      if (/^@[\w.-]+(\/[\w.-]+)?$/.test(w)) owners.push(w.slice(1)) // a login or org/team: gh's --reviewer takes both
    } // an email: no reviewer gh can request by it
    if (pat.startsWith('!') || /[[\]]/.test(pat)) continue
    const dir = pat.endsWith('/')
    if (dir) pat = pat.slice(0, -1)
    const anchored = pat.includes('/')
    pat = pat.replace(/^\/+/, '')
    if (!pat) {
      rules.push({ re: /^/, owners }) // `/`: the whole repo
      continue
    }
    const last = pat.slice(pat.lastIndexOf('/') + 1)
    const end = dir ? '/' : /[*?]/.test(last) && last !== '**' ? '$' : '(?:/|$)'
    rules.push({ re: new RegExp(`^${anchored ? '' : '(?:.*/)?'}${glob(pat)}${end}`), owners })
  }
  return rules
}

// every owner of any of these paths (the last matching rule's each), each once, in the order found
export function ownersOf(rules: OwnerRule[], paths: string[]): string[] {
  const out = new Set<string>()
  for (const p of paths) {
    const path = p.replace(/^\/+/, '')
    for (let i = rules.length - 1; i >= 0; i--) if (rules[i].re.test(path)) {
      for (const o of rules[i].owners) out.add(o)
      break
    }
  }
  return [...out]
}
