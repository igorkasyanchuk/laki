// npm test: every test file, 4 at a time (LAKI_TEST_CONCURRENCY: 1 to 16), the longest first (test-order.ts), through node:test's run(), which keeps
// the order it's given (node --test sorts its files by name); the spec reporter and test-history.ts' on stdout, as
// the CLI's flags gave them. Files named: those only, in that order. Exit 1 on a failure
import './leave-tab.ts'
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { run } from 'node:test'
import { spec } from 'node:test/reporters'
import history from './test-history.ts'
import { order } from './test-order.ts'
import { historyText, parse } from './test-report.ts'
import { STARTER_ENV } from '../src/shared/env.ts'
import { sweepOld } from '../test/tmp.ts'

// what started npm test (a terminal's GIT_CONFIG_PARAMETERS, GIT_DIR, npm_*) never reaches a test file's git: its
// process.env is this one's. The colors' stay: the reporters' own (FORCE_COLOR, NO_COLOR)
for (const k of Object.keys(process.env)) if (STARTER_ENV.test(k) && k !== 'FORCE_COLOR' && k !== 'NO_COLOR') delete process.env[k]
const named = process.argv.slice(2)
const all = readdirSync('test').filter(f => f.endsWith('.test.ts')).map(f => `test/${f}`)
const files = named.length ? named : order(all, parse(historyText()))
const at = Math.min(16, Math.max(1, Math.floor(Number(process.env.LAKI_TEST_CONCURRENCY)) || 4)) // 4: 6 was no quicker on an 8-core Mac
const s = run({ files: files.map(f => resolve(f)), concurrency: at, execArgv: ['--experimental-strip-types', '--no-warnings'] })
s.on('test:fail', e => void (e.todo === undefined || e.todo === false ? (process.exitCode = 1) : 0)) // a todo test's failure fails nothing, as with node --test
s.compose(spec).pipe(process.stdout)
s.compose(history).pipe(process.stdout)
s.on('end', () => (l => l.n && console.log(`Removed ${l.n} temp folder${l.n === 1 ? '' : 's'} older runs left (${Math.round(l.bytes / 1e6)} MB)`))(sweepOld())) // E47
