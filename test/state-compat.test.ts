// E46: a state.json of an earlier release opens here with nothing of it lost: each file of test/fixtures/state
// (scripts/state-fixture.ts makes one a release), read by this daemon, saved, compared
import assert from 'node:assert/strict'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, sleep, until } from './helpers.ts'
import { lost } from './stateDiff.ts'

// what a newer Laki takes out on purpose, by its path without ids, and why
const MEANT: [RegExp, string][] = [
]

test('E46: the diff: an added key passes; a lost one, a renamed one and a shortened list fail by their path', () => {
  const was = { v: 2, tabs: [{ id: 'a', name: 'x', queue: ['1', '2'] }, { id: 'b' }], settings: { theme: 'laki' } }
  assert.deepEqual(lost(was, { ...was, more: 1, tabs: [{ id: 'b' }, { id: 'a', name: 'y', queue: ['1', '3'], add: 1 }] }), [])
  assert.deepEqual(lost(was, { v: 2, tabs: [{ id: 'a', title: 'x', queue: ['1'] }], settings: {} }), ['tabs[a].name', 'tabs[a].queue[1]', 'tabs[b]', 'settings.theme'])
  assert.deepEqual(lost(was, { ...was, tabs: {} }), ['tabs'])
})

const dir = join(import.meta.dirname, 'fixtures/state')
for (const f of readdirSync(dir))
  test(`E46: ${f}: every project, workspace, tab, bot and schedule is there, and nothing is lost as it's saved`, async t => {
    const rig = await fresh(t)
    await rig.stop()
    // its folders are there, empty: what this Laki does with a state, not with a repo that's gone
    const was = JSON.parse(readFileSync(join(dir, f), 'utf8').replaceAll('/demo/', `${rig.home}/demo/`))
    was.tabs = was.tabs.filter((x: any) => x.kind !== 'setup') // one a stop cut off runs again, and closes as it ends well
    for (const x of [...was.projects, ...was.workspaces]) mkdirSync(x.path, { recursive: true })
    writeFileSync(join(rig.data, 'state.json'), JSON.stringify(was))
    await rig.start()
    const v = await rig.rpc('state')
    for (const k of ['projects', 'workspaces', 'tabs', 'bots', 'schedules']) assert.deepEqual(was[k].map((x: any) => x.id).filter((id: string) => !v[k].some((x: any) => x.id === id)), [], `${k} in the view`)
    await rig.rpc('settingsSet', { labs: true }) // a save
    const now = () => JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8'))
    await until(() => now().settings.labs === true, 'saved')
    await sleep(300)
    await rig.stop()
    const gone = lost(was, now()).filter(p => !MEANT.some(([re]) => re.test(p.replace(/\[[^\]]*\]/g, '[]'))))
    assert.deepEqual(gone, [], 'a field an earlier release wrote is gone: keep it, or name it in MEANT and why')
  })
