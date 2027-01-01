// F173: why a CI job failed (shared/ciWhy.ts): its runner, the network while installing, a known flaky test; anything in doubt is the code
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ciWhy, ciWhyAll } from '../src/shared/ciWhy.ts'

const group = (script: string) => `##[group]Run ${script.split('\n')[0]}\n${script}\nshell: /usr/bin/bash -e {0}\n##[endgroup]`
const END = '##[error]Process completed with exit code 1.'
const kind = (log: string, flakes?: { name: string; file?: string }[]) => ciWhy(log, flakes).kind

test('F173: a runner that stopped, was lost or has no room', () => {
  assert.deepEqual(ciWhy(`▸ Run npm test\n${group('npm test')}\n✔ adds (1ms)\n##[error]The runner has received a shutdown signal. This can happen when the runner service is stopped.\n##[error]Process completed with exit code 143.`), { kind: 'runner', said: 'its runner was shut down' })
  assert.equal(kind('##[error]The self-hosted runner: box-3 lost communication with the server. Verify the machine is running.'), 'runner')
  assert.equal(kind(`▸ Build\ntar: ./x: Cannot write: No space left on device\n${END}`), 'runner')
  assert.equal(kind(`▸ Build\nthe docs say: No space left on device\n${END}`), 'code')
})

test('F173: the network counts only in a step that installs or fetches, and only where it gave up', () => {
  const npm = (l: string) => `▸ Run npm ci\n${group('npm ci')}\n${l}\n${END}`
  assert.deepEqual(ciWhy(npm('npm error code ECONNRESET\nnpm error network aborted')), { kind: 'network', said: 'the network, ECONNRESET while installing' })
  for (const l of ['npm ERR! code ETIMEDOUT', 'npm error code EAI_AGAIN', 'npm ERR! code E429', 'npm error 503 Service Unavailable - GET https://registry.npmjs.org/x']) assert.equal(kind(npm(l)), 'network', l)
  assert.equal(kind(`▸ Install tools\ncurl: (22) The requested URL returned error: 503\n${END}`), 'network')
  assert.equal(kind(`$ npm ci\nnpm ERR! code ECONNRESET\nERROR: Job failed: exit code 1`), 'network', "GitLab's")
  assert.equal(kind(npm('npm warn network ETIMEDOUT, retrying\nnpm error code ERESOLVE')), 'code', 'a try it got over')
  assert.equal(kind(npm('added 503 packages in 9s\nnpm error code E404')), 'code', 'a number is no status')
  // a test that prints it, a script that installs and tests, a step Laki can't tell, another step's own error
  assert.equal(kind(`▸ Run npm test\n${group('npm test')}\nError: connect ETIMEDOUT 10.0.0.1:443\n${END}`), 'code')
  assert.equal(kind(`▸ Run npm ci\n${group('npm ci\nnpm test')}\nError: read ECONNRESET\n${END}`), 'code')
  assert.equal(kind(`▸ Deploy\nError: read ECONNRESET\n${END}`), 'code')
  assert.equal(kind(`${npm('npm error code ECONNRESET')}\n▸ Typecheck\nsrc/a.ts(1,1): error TS2322: no`), 'code')
})

test('F173: flaky only when every failed test is one the project knows', () => {
  const log = (...names: string[]) => `▸ Run npm test\n✖ failing tests:\n\n${names.map(n => `test at test/cart.test.ts:3:1\n✖ ${n} (1.2ms)\n  Error: read ETIMEDOUT`).join('\n\n')}\n${END}`
  const flakes = [{ name: 'adds', file: 'test/cart.test.ts' }, { name: 'pays' }]
  const r = ciWhy(log('adds'), flakes)
  assert.deepEqual([r.kind, r.said, r.tests?.map(t => t.name)], ['flaky', 'a known flaky test', ['adds']])
  assert.equal(kind(log('adds', 'rounds'), flakes), 'code')
  assert.equal(kind(log('adds')), 'code')
  assert.equal(kind(log('pays'), flakes), 'code', 'the same name in another file')
})

test('F173: several jobs: every one of them; a log that says nothing: code', () => {
  const net = { kind: 'network', said: 'n' } as const
  const run = { kind: 'runner', said: 'r' } as const
  assert.deepEqual(ciWhyAll([net, run, net]), { kind: 'network', said: 'n, r' })
  assert.equal(ciWhyAll([net, ciWhy('')]).kind, 'code')
  assert.equal(ciWhyAll([]).kind, 'code')
})
