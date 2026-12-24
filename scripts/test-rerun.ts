// npm run test:release (scripts/release.sh's): npm test, then each test file that failed in it run once more, alone
// (npm run test:one, one after another): a file that fails under a full run's load and passes alone doesn't stop a
// release. Exit 0 only when every rerun passes, with "flaky: <file>" for each; the ones that failed twice are listed and
// it exits 1. A rerun's line in .test-history.jsonl says rerun: true (test-history.ts), which test:report counts.
// --said=<file>: those last lines into it too (release.sh lists them in a release's report)
import { execFileSync, spawnSync } from 'node:child_process'
import { readdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { historyText, parse, type Run } from './test-report.ts'

// the files to run again: this run's that failed (its sha, ended since it began; not a rerun's), each once, and those of
// all with no line in it: one that didn't load or was killed leaves none, nor does one a cut run never got to. No line
// at all: nothing ran (the build failed), so none
export function toRerun(runs: Run[], sha: string, since: string, all: string[] = []) {
  const mine = runs.filter(r => r.sha === sha && r.date >= since && !r.rerun)
  const ended = new Set(mine.map(r => r.file))
  return [...new Set([...mine.filter(r => !r.pass).map(r => r.file), ...(mine.length ? all.filter(f => !ended.has(f)) : [])])]
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const sha = (() => {
    try {
      return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim() // test-history.ts' own
    } catch {
      return '?'
    }
  })()
  const since = new Date().toISOString()
  if (spawnSync('npm', ['test'], { stdio: 'inherit' }).status === 0) process.exit(0)
  const files = toRerun(parse(historyText()), sha, since, readdirSync('test').filter(f => f.endsWith('.test.ts')).map(f => `test/${f}`)) // test-run.ts' own
  if (!files.length) {
    console.error('\nnpm test failed, and no test file in the test history says it did: nothing to run again')
    process.exit(1)
  }
  const flaky: string[] = []
  const twice: string[] = []
  for (const f of files) {
    console.log(`\n${f} failed: once more, alone`)
    const ok = spawnSync('npm', ['run', 'test:one', '--', f], { stdio: 'inherit', env: { ...process.env, LAKI_TEST_RERUN: '1' } }).status === 0
    ;(ok ? flaky : twice).push(f)
  }
  const said = process.argv.find(a => a.startsWith('--said='))?.slice(7)
  if (said) writeFileSync(said, [...flaky.map(f => `flaky: ${f}`), ...(twice.length ? [`failed twice: ${twice.join(' ')}`] : []), ''].join('\n'))
  console.log('')
  for (const f of flaky) console.log(`flaky: ${f}`)
  if (twice.length) console.error(`failed twice: ${twice.join(' ')}`)
  process.exit(twice.length ? 1 : 0)
}
