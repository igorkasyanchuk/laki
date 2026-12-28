// R366: a setup's, teardown's, suspend's or resume's failed run is kept with development mode off too, its secrets masked,
// and a failed teardown or resume is told to the window once
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { connect, fresh, sleep, until } from './helpers.ts'

test('R366: a failed teardown: the workspace goes all the same, its output is kept, masked, and told; one that went well is not kept without development mode', async t => {
  const key = ['ghp', '_', 'x1Y2'.repeat(9)].join('') // no real one
  const rig = await fresh(t, { config: { setup: 'echo ready', teardown: `echo no; echo key ${key}; test -e ok || exit 3` } })
  const app = await connect(rig)
  const told = () => app.events.filter((e: any) => e.ev === 'scriptFailed').map((e: any) => [e.ws, e.name, e.kind, e.code])
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const make = async (name: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name })
    await until(async () => !(await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).setup, 'its setup done')
    return ws
  }
  const good = await make('good')
  const bad = await make('bad')
  await rig.rpc('fileNew', { ws: good.id, path: 'ok' })
  await rig.rpc('wsArchive', { id: good.id, allowLose: true })
  assert.deepEqual([await rig.rpc('scriptLogs'), (await rig.rpc('state')).scriptRuns, told()], [[], undefined, []])
  await rig.rpc('wsArchive', { id: bad.id })
  assert.equal(existsSync(bad.path), false, 'archived all the same')
  const runs = await rig.rpc('scriptLogs')
  assert.deepEqual(runs.map((r: any) => [r.ws, r.kind, r.code]), [[bad.id, 'teardown', 3]])
  assert.match(runs[0].text, /^no\nkey /)
  assert.ok(!readFileSync(join(rig.data, 'script-logs', `${bad.id}.jsonl`), 'utf8').includes(key), 'the key in neither its output nor its command')
  assert.equal((await rig.rpc('state')).scriptRuns, true)
  await until(() => told().length, 'told')
  assert.deepEqual(told(), [[bad.id, 'bad', 'teardown', 3]])
  assert.match(rig.out, /teardown bad: exit 3/)
})

test('R366: kept: a failed run and a stopped one; not one that went well, nor a setup you closed; all in development mode. A resume told once till one goes well', async t => {
  const rig = await fresh(t, { config: { setup: 'echo at it; sleep 30' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'closed' })
  const tab = await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.workspace === ws.id && x.kind === 'setup'), 'its setup')
  await until(async () => (await rig.screen(tab.id)).includes('at it'), 'at work')
  await rig.rpc('tabClose', { id: tab.id })
  await sleep(500)
  assert.deepEqual(await rig.rpc('scriptLogs'), [], 'a setup you closed is no failure')

  // the function itself, in this process: its own data folder and state
  const { execFileSync } = await import('node:child_process')
  const src = `
    const { state } = await import(${JSON.stringify(join(import.meta.dirname, '../src/daemon/core.ts'))})
    const { scriptLogs, scriptRan } = await import(${JSON.stringify(join(import.meta.dirname, '../src/daemon/scriptLogs.ts'))})
    const ws = { id: 'w', name: 'w', project: 'p' }
    const kept = async () => (await scriptLogs()).map(r => r.code).reverse()
    state.settings = {}
    const said = []
    const { log } = console
    console.error = console.log = (...a) => said.push(a.join(' '))
    let at = 1
    for (const code of [0, 1, null, 0, 2]) scriptRan(ws, 'resume', 'up', at++, code, 'out')
    const off = await kept()
    state.settings = { devMode: true }
    scriptRan(ws, 'suspend', 'down', at++, 0, 'out')
    log(JSON.stringify({ off, on: await kept(), said: said.flatMap(l => l.match(/resume w: .*/g) ?? []) }))
    process.exit(0)`
  const got = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', src], { env: { ...rig.env, LAKI_HOME: join(rig.home, 'alone') }, encoding: 'utf8' }).trim().split('\n').at(-1)!)
  assert.deepEqual([got.off, got.on], [[1, null, 2], [1, null, 2, 0]])
  assert.deepEqual(got.said, ['resume w: exit 1: up', 'resume w: exit 2: up'], 'told once, again after one that went well')
})
