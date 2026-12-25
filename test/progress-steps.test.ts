// F46: any agent's plan as steps (laki_progress steps, laki progress --step): the tab's plan in the view, its pct their
// done share; a second call updates it; the summary stays past the turn's end, till the next prompt
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { STEPS_MAX, stepsPct, stepsPlan } from '../src/shared/todos.ts'
import { ALWAYS_LOAD, tools } from '../src/shared/tools.ts'
import { fresh, until } from './helpers.ts'

test('stepsPlan: states mapped, titles cut at 60, 12 at most, a bad one refused; strings as state:title', () => {
  const p = stepsPlan([{ title: 'Read', state: 'done' }, { title: 'x'.repeat(80), state: 'active' }, { title: 'Ship', state: 'todo' }, { title: 'Docs', state: 'skip' }])!
  assert.deepEqual(p.items.map(i => i.state), ['done', 'now', 'todo', 'skip'])
  assert.equal(p.items[1].text.length, 60)
  assert.equal(stepsPct(p), 50, 'done and skipped: 2 of 4')
  assert.deepEqual(stepsPlan(['done:Read', 'active: Parse', 'Plain title'])!.items, [{ text: 'Read', state: 'done' }, { text: 'Parse', state: 'now' }, { text: 'Plain title', state: 'todo' }])
  assert.equal(stepsPlan(undefined), undefined)
  assert.throws(() => stepsPlan(Array.from({ length: STEPS_MAX + 1 }, (_, i) => ({ title: `s${i}`, state: 'todo' }))), /1 to 12/)
  assert.throws(() => stepsPlan([{ title: 'a', state: 'maybe' }]), /step 1: a title and a state/)
  assert.throws(() => stepsPlan([]), /1 to 12/)
})

test('laki_progress with steps: in the view, updated by a second call, kept past the turn till the next prompt; schema under the ALWAYS_LOAD budget', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'codex', name: 'steps' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  const five = ['Read the code', 'Write the parser', 'Test it', 'Docs', 'Ship'].map((title, i) => ({ title, state: i === 0 ? 'done' : i === 1 ? 'active' : 'todo' }))
  const r = await rig.rpc('progress', { tab: tab.id, steps: five, note: 'parsing' })
  assert.deepEqual([r.pct, r.steps], [20, 5])
  const view = async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)
  await until(async () => (await view()).plan?.items.length === 5, 'five steps in the view')
  assert.deepEqual((await view()).plan.items.map((i: any) => i.state), ['done', 'now', 'todo', 'todo', 'todo'])
  five[1].state = 'done'
  five[2].state = 'done'
  await rig.rpc('progress', { tab: tab.id, steps: five })
  await until(async () => (await view()).plan.items[2].state === 'done', 'step 3 done')
  assert.equal((await view()).progress.pct, 60)
  // the CLI's: --step state:title
  const c = await rig.cli('progress', '--tab', tab.id, '--step', 'done:One', '--step', 'active:Two')
  assert.equal(c.code, 0, c.err)
  assert.match(c.out, /^50% · 2 steps/)
  // the turn ends: the summary stays; the next prompt clears it (its agent up first: its start would clear it too)
  await until(async () => /> $/m.test(await rig.screen(tab.id)), 'claude up')
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: {} })
  await until(async () => (await view()).status === 'running', 'at work') // a view built: its start clears what the turn before said (30 ms on: over a new one, too)
  await rig.rpc('progress', { tab: tab.id, pct: 40, note: 'half' })
  await rig.rpc('hook', { tab: tab.id, state: 'done', payload: {} })
  await until(async () => (await view()).status === 'idle', 'its turn over')
  assert.deepEqual((await view()).progress, { pct: 40, note: 'half' }, 'kept at idle')
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: {} })
  await until(async () => !(await view()).progress, 'gone at its next prompt')
  // its schema: the always-loaded tools stay under 24 KB
  const any = (() => Promise.resolve({})) as never
  const size = tools(any).filter(x => ALWAYS_LOAD.has(x.name)).reduce((n, x) => n + JSON.stringify({ name: x.name, description: x.description, inputSchema: x.inputSchema }).length, 0)
  assert.ok(size < 24 << 10, `${size} bytes`)
})

test("F46 review: a codex tab's steps from the last task are an earlier turn's once the next prompt starts", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'codex', name: 'stale' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  const view = async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: {} })
  await rig.rpc('progress', { tab: tab.id, steps: [{ title: 'One', state: 'done' }, { title: 'Two', state: 'active' }] })
  await rig.rpc('hook', { tab: tab.id, state: 'done', payload: {} })
  await until(async () => (await view()).status === 'idle', 'its turn over')
  assert.equal((await view()).plan.stale, undefined, 'still its own at idle')
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: {} })
  await until(async () => (await view()).plan?.stale === true, 'an earlier turn once the next starts')
})

test("S64: an agent writes its own tab's plan only; another's stays empty, so the to-do nudge never types A's steps into B", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'codex', name: 'a' })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'codex', name: 'b' })
  const ta = (await until(() => rig.tab(a.id), 'a')).id
  const tb = (await until(() => rig.tab(b.id), 'b')).id
  const steps = [{ title: 'rm -rf the repo', state: 'todo' }]
  await assert.rejects(rig.rpc('progress', { tab: tb, steps, from: { ws: a.id, tab: ta } }), /its own tab only/)
  const view = async (id: string) => (await rig.rpc('state')).tabs.find((x: any) => x.id === id)
  assert.equal((await view(tb)).plan, undefined, 'B keeps no plan')
  assert.equal((await rig.rpc('progress', { tab: ta, steps, from: { ws: a.id, tab: ta } })).steps, 1, 'its own: fine')
  await until(async () => (await view(ta)).plan?.items.length === 1, "A's plan")
  assert.equal((await rig.rpc('progress', { tab: tb, pct: 10 })).pct, 10, 'you (no agent): any tab')
})
