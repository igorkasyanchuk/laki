// release.sh's test stamp (node_modules/.laki-tests-ok, as .laki-lock-sha): test:release passed on this clean tree
// (git's tree of HEAD, nothing uncommitted) with this node, so a rerun of the release on that very tree (its version
// bump undone on a failure) skips their 8 minutes, loudly; --retest runs them. stampSkip is pure (test/release.test.ts).
//   node scripts/test-stamp.ts check <tree> <node> [dirty] [retest]   exit 0 and the line to say: skip; 1: run them
//   node scripts/test-stamp.ts write <tree> <node>
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const STAMP = 'node_modules/.laki-tests-ok'
export function stampSkip(stamp: string | undefined, now: { tree: string; node: string; dirty?: boolean; retest?: boolean }): string | undefined {
  if (now.retest || now.dirty || !stamp || !now.tree) return undefined
  let s: { tree?: string; node?: string; at?: string }
  try {
    s = JSON.parse(stamp)
  } catch {
    return undefined
  }
  if (s.tree !== now.tree || s.node !== now.node || !s.at) return undefined
  return `tests: passed on this tree at ${s.at}, skipped (--retest runs them)`
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [op, tree, node, ...more] = process.argv.slice(2)
  if (op === 'write') writeFileSync(STAMP, JSON.stringify({ tree, node, at: new Date().toISOString() }) + '\n')
  else if (op === 'check') {
    const said = stampSkip((() => { try { return readFileSync(STAMP, 'utf8') } catch { return undefined } })(), { tree, node, dirty: more.includes('dirty'), retest: more.includes('retest') })
    if (said) console.log(said)
    process.exitCode = said ? 0 : 1
  } else (console.error('usage: test-stamp.ts check|write <tree> <node> [dirty] [retest]'), (process.exitCode = 2))
}
