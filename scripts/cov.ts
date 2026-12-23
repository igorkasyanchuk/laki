// npm run test:cov [-- test/x.test.ts …]: the tests (all, or the files named) with node's coverage of src/daemon and
// src/shared, then the 10 least-covered files. The daemons the tests start count too: NODE_V8_COVERAGE, which the
// runner sets, reaches them, and each writes its coverage as it exits (one killed doesn't). Not a gate (E3). Each test
// file runs on its own, 4 at a time, into a coverage folder of its own: what it ran goes to .git/laki/test-map.json too
// (E13: test-map.ts)
import './leave-tab.ts'
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { mapOf, mapPath, mergeMap, ran, type TestMap } from './test-map.ts'

const named = process.argv.slice(2)
const files = named.length ? named : readdirSync('test').filter(f => f.endsWith('.test.ts')).map(f => `test/${f}`)
mkdirSync('dist', { recursive: true })
const tmp = mkdtempSync(join(tmpdir(), 'laki-cov-'))
const lines = new Map<string, Map<number, number>>() // file → line → times run
const tests: Parameters<typeof mapOf>[0] = []
const failed: string[] = []
// a test file's V8 output, read as it ends and removed (the daemons' of a big one: 100 MB)
function read(dir: string, file: string, ms: number) {
  const all = new Map<string, Set<number>>()
  for (const f of readdirSync(dir).filter(f => f.endsWith('.json')))
    try {
      for (const [src, at] of ran(JSON.parse(readFileSync(join(dir, f), 'utf8')).result, process.cwd())) for (const n of at) (all.get(src) ?? all.set(src, new Set()).get(src)!).add(n)
    } catch {} // one cut short as its process was killed
  tests.push({ test: file, ms, ran: all })
}
function lcov(file: string) {
  for (const rec of readFileSync(file, 'utf8').split('end_of_record')) {
    const f = /^SF:(.+)$/m.exec(rec)?.[1]
    if (!f) continue
    const at = lines.get(f) ?? lines.set(f, new Map()).get(f)!
    for (const m of rec.matchAll(/^DA:(\d+),(\d+)/gm)) at.set(Number(m[1]), (at.get(Number(m[1])) ?? 0) + Number(m[2]))
  }
}
const one = (file: string, i: number) =>
  new Promise<void>(done => {
    const [v8, out, at] = [join(tmp, `v8-${i}`), join(tmp, `${i}.lcov`), Date.now()]
    const c = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', '--test', '--experimental-test-coverage', '--test-coverage-include=src/daemon/**', '--test-coverage-include=src/shared/**', '--test-reporter=dot', '--test-reporter-destination=stdout', '--test-reporter=lcov', `--test-reporter-destination=${out}`, file], { stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, LAKI_TEST_SRC: '1', NODE_V8_COVERAGE: v8 } }) // the rig's daemon from source: coverage of src, not of the build
    c.on('close', code => {
      if (code) failed.push(file)
      try {
        read(v8, file, Date.now() - at)
        lcov(out)
      } catch (e) {
        console.error(`${file}: ${(e as Error).message}`)
      }
      rmSync(v8, { recursive: true, force: true })
      done()
    })
  })
const left = files.map((f, i) => [f, i] as const)
await Promise.all(Array.from({ length: 4 }, async () => { for (let n = left.shift(); n; n = left.shift()) await one(...n) }))
rmSync(tmp, { recursive: true, force: true })

writeFileSync('dist/coverage.lcov', [...lines].map(([f, at]) => `SF:${f}\n${[...at].sort(([a], [b]) => a - b).map(([n, c]) => `DA:${n},${c}`).join('\n')}\nLF:${at.size}\nLH:${[...at.values()].filter(Boolean).length}\nend_of_record\n`).join(''))
const old = (() => { try { return JSON.parse(readFileSync(mapPath(), 'utf8')) as TestMap } catch { return {} } })()
const map = mergeMap(old, mapOf(tests), files)
writeFileSync(mapPath(), JSON.stringify(map, null, 1))
const rows = [...lines].map(([file, at]) => ({ file, found: at.size, hit: [...at.values()].filter(Boolean).length })).filter(x => x.found)
const all = rows.reduce((a, x) => ({ found: a.found + x.found, hit: a.hit + x.hit }), { found: 0, hit: 0 })
console.log(`\nlines covered: ${((100 * all.hit) / all.found).toFixed(1)}% of ${all.found} in ${rows.length} files (dist/coverage.lcov); ${Object.keys(map).length} files in test:changed's map\nleast covered:`)
for (const x of rows.sort((a, b) => a.hit / a.found - b.hit / b.found).slice(0, 10)) console.log(`  ${((100 * x.hit) / x.found).toFixed(1).padStart(5)}%  ${String(x.found - x.hit).padStart(5)} lines not run  ${relative(process.cwd(), x.file)}`)
if (failed.length) console.log(`failed: ${failed.join(', ')}`)
process.exit(failed.length ? 1 : 0)
