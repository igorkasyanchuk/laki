// E47: a test's temp folder, gone after it; and what earlier runs left there (scripts/test-run.ts, at the end)
import { lstatSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { TestContext } from 'node:test'

// kept, its path printed, when the test failed or with LAKI_KEEP_TMP=1
export function tmp(t: Pick<TestContext, 'after'> & { passed?: boolean }, name: string): string {
  const dir = mkdtempSync(join(tmpdir(), `laki-test-${name}-`))
  t.after(() => {
    if (process.env.LAKI_KEEP_TMP === '1' || t.passed === false) return console.log(`kept ${dir}`)
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
  })
  return dir
}

// tmp()'s, and the names tests had before it. Not the app's own (laki-db-, laki-mcp-, laki-event-)
const LEFT = /^laki-(?:test-[a-z0-9-]+|cask|tidy|sheets|awake|base|run|npm|model|share|lines)-[A-Za-z0-9]{6}$/
const DAY = 864e5
const sizeOf = (p: string): number => {
  const s = lstatSync(p, { throwIfNoEntry: false })
  return !s ? 0 : s.isDirectory() ? readdirSync(p).reduce((n, f) => n + sizeOf(join(p, f)), 0) : s.size
}
// real folders of this user's over a day old, by those names; how many and their size
export function sweepOld(dir = tmpdir(), now = Date.now()): { n: number; bytes: number } {
  const got = { n: 0, bytes: 0 }
  for (const f of readdirSync(dir)) {
    if (!LEFT.test(f)) continue
    const p = join(dir, f)
    try {
      const s = lstatSync(p)
      if (!s.isDirectory() || s.uid !== process.getuid?.() || now - s.mtimeMs < DAY) continue
      const bytes = sizeOf(p)
      rmSync(p, { recursive: true, force: true })
      got.n++, (got.bytes += bytes)
    } catch {} // another run took it, or it can't be removed: left
  }
  return got
}
