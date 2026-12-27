// E47: test/tmp.ts: a test's temp folder and the sweep of what older runs left
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { test } from 'node:test'
import { sweepOld, tmp } from './tmp.ts'

test('tmp: gone after a test that passed, kept after one that failed or with LAKI_KEEP_TMP=1', t => {
  const run = (passed: boolean, keep?: string) => {
    let after = () => {}
    const dir = tmp({ passed, after: (f: () => void) => void (after = f) }, 'unit')
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    assert.match(basename(dir), /^laki-test-unit-/)
    const [log, was] = [console.log, process.env.LAKI_KEEP_TMP]
    let said = ''
    console.log = (x: string) => void (said = x)
    keep ? (process.env.LAKI_KEEP_TMP = keep) : delete process.env.LAKI_KEEP_TMP
    after()
    console.log = log
    was === undefined ? delete process.env.LAKI_KEEP_TMP : (process.env.LAKI_KEEP_TMP = was)
    return [existsSync(dir), said.includes(dir)]
  }
  assert.deepEqual([run(true), run(false), run(true, '1')], [[false, false], [true, true], [true, true]])
})

test('sweepOld: a known name over a day old goes; a new one, a link, a file, an unknown name and the app\'s own stay', t => {
  const dir = tmp(t, 'sweep')
  const old = (Date.now() - 2 * 864e5) / 1000
  const make = (name: string, at?: number) => (mkdirSync(join(dir, name)), writeFileSync(join(dir, name, 'f'), 'x'.repeat(100)), at && utimesSync(join(dir, name), at, at))
  make('laki-cask-AbC123', old), make('laki-test-web-AbC123', old)
  make('laki-tidy-AbC123'), make('laki-db-AbC123', old), make('laki-mcp-AbC123', old), make('other-cask-AbC123', old), make('laki-share-with-me', old)
  symlinkSync(join(dir, 'other-cask-AbC123'), join(dir, 'laki-run-AbC123'))
  writeFileSync(join(dir, 'laki-base-AbC123'), ''), utimesSync(join(dir, 'laki-base-AbC123'), old, old)
  assert.deepEqual(sweepOld(dir), { n: 2, bytes: 200 })
  assert.deepEqual(readdirSync(dir).sort(), ['laki-base-AbC123', 'laki-db-AbC123', 'laki-mcp-AbC123', 'laki-run-AbC123', 'laki-share-with-me', 'laki-tidy-AbC123', 'other-cask-AbC123'])
})
