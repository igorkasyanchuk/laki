// R304: Done checks in line (daemon/checkLine.ts): so many workspaces' scripts at once, the rest in turn; a stopped or archived
// one leaves it, Check now goes past it, one out of time beside others runs once more alone; a project's own minutes
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { checkOk } from '../src/shared/types.ts'
import { fresh, until } from './helpers.ts'
import { tmp } from './tmp.ts'

// n workspaces whose test script writes "+<ws>" to a log, waits for a file go-<ws> (or go) and writes "-<ws>"
async function world(t: TestContext, n: number, env = {}, body = '') {
  const dir = tmp(t, 'check-line')
  const rig = await fresh(t, { env })
  const script = join(dir, 'check.sh')
  writeFileSync(script, body || `echo "+$LAKI_WORKSPACE" >> ${dir}/log; until [ -e ${dir}/go ] || [ -e ${dir}/go-$LAKI_WORKSPACE ]; do sleep 0.05; done; echo "-$LAKI_WORKSPACE" >> ${dir}/log\n`)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { test: `sh ${script}`, check: { steps: ['test'] } } })
  const ids: string[] = []
  for (let i = 0; i < n; i++) {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
    await until(async () => (await rig.tab(ws.id))?.status === 'idle', 'its agent')
    writeFileSync(join(ws.path, 'x.txt'), `${i}\n`)
    ids.push(ws.id)
  }
  const check = async (id: string) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === id)?.check
  const log = () => (existsSync(join(dir, 'log')) ? readFileSync(join(dir, 'log'), 'utf8').trim().split('\n') : [])
  const go = (id = '') => writeFileSync(join(dir, id ? `go-${id}` : 'go'), '')
  return { rig, dir, p, ids, check, log, go, start: (id: string) => rig.rpc('checkAgain', { ws: id }) }
}

test('R304: six checks at once: two at a time, the rest numbered in line; stopped and archived leave it, Check now goes past; all end', async t => {
  const { rig, ids, check, log, go, start } = await world(t, 6)
  const [a, b, c, d, e, f] = ids
  await start(a)
  await start(b)
  await until(() => log().length === 2, 'two run')
  for (const id of [c, d, e, f]) await start(id), await until(async () => (await check(id)).line, 'in line')
  // yours go ahead of those that wait: the last asked for is first
  assert.deepEqual(await Promise.all([f, e, d, c].map(async id => [(await check(id)).status, (await check(id)).line])), [1, 2, 3, 4].map(n => ['checking', n]))
  assert.equal(log().length, 2)
  await rig.rpc('checkStop', { ws: f })
  await until(async () => (await check(f)).status !== 'checking', 'stopped in line')
  assert.deepEqual([(await check(f)).status, (await check(f)).tries, (await check(f)).steps[0].state], ['unchecked', 0, 'skip'], 'nothing ran, so nothing failed')
  assert.equal((await check(e)).line, 1)
  await rig.rpc('checkAgain', { ws: c, now: true })
  await until(() => log().includes(`+${c}`), 'Check now: a third at once')
  assert.equal((await check(c)).line, undefined)
  await rig.rpc('wsArchive', { id: e, force: true })
  go(a)
  go(b)
  await until(() => log().includes(`+${d}`), 'the next one')
  go()
  for (const id of [a, b, c, d]) await until(async () => (await check(id)).status === 'passed', `${id} passed`)
  assert.ok(!log().some(l => l.includes(e) || l.includes(f)), 'neither ran')
})

test('R304: out of time beside another check: once more by itself, no try spent; late again, told as out of time', async t => {
  const dir = tmp(t, 'check-late')
  const mode = (m: string) => writeFileSync(join(dir, 'mode'), m)
  mode('once')
  // the first run of the workspace in who hangs; with mode always, each one
  const body = `echo "+$LAKI_WORKSPACE" >> ${dir}/log
[ "$LAKI_WORKSPACE" = "$(cat ${dir}/who)" ] || { until [ -e ${dir}/go ]; do sleep 0.05; done; exit 0; }
if [ "$(cat ${dir}/mode)" = always ] || [ ! -e ${dir}/ran ]; then touch ${dir}/ran; sleep 60; fi\n`
  const { rig, ids: [a, b], check, start } = await world(t, 2, { LAKI_CHECK_MIN: '0.05' }, body)
  writeFileSync(join(dir, 'who'), b)
  const runs = () => readFileSync(join(dir, 'log'), 'utf8').split('\n').filter(l => l === `+${b}`).length
  await start(a)
  await start(b)
  await until(() => existsSync(join(dir, 'ran')), 'it hangs')
  await until(async () => (await check(b)).line === 1 || (await check(b)).status === 'passed', 'it waits to be alone')
  writeFileSync(join(dir, 'go'), '')
  const done = await until(async () => (x => x.status !== 'checking' && x)(await check(b)), 'its end') as any
  assert.deepEqual([done.status, done.tries, runs()], ['passed', 0, 2])
  // alone from the start and late: no second run, said as time
  mode('always')
  await start(b)
  const late = await until(async () => (x => x.status === 'failed' && x)(await check(b)), 'late') as any
  assert.deepEqual([late.tries, runs()], [1, 3])
  await until(async () => (await rig.screen((await rig.tab(b)).id)).includes('ran out of time'), 'its agent told why')
})

test("R304: a project's own minutes: 1 to 60, else 10", () => {
  assert.equal(checkOk({ steps: ['test'], minutes: 15 })?.minutes, 15)
  for (const minutes of [0, 61, '15', NaN]) assert.equal(checkOk({ steps: ['test'], minutes })?.minutes, undefined)
})
