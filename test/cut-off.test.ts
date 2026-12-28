import assert from 'node:assert/strict'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, sleep, turnKept, until } from './helpers.ts'

test("R303: turns a restart cut off are offered to go on, with their ask and their changes; Continue sends one message each; a new prompt, a run of Laki's own or a kept terminal: none", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const make = async (name: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name })
    const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), `${name} up`) as any
    return { ws: ws.id, path: ws.path, tab: tab.id as string }
  }
  const [cart, docs, idle] = [await make('cart'), await make('docs'), await make('quiet')]
  const begin = async (x: { tab: string; path: string }, prompt: string, files: string[]) => {
    await rig.rpc('hook', { tab: x.tab, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt } })
    await turnKept(rig, x.tab)
    for (const f of files) writeFileSync(join(x.path, f), 'x\n')
  }
  await begin(cart, 'Fix the rounding\nand more', ['a.txt', 'b.txt'])
  await begin(docs, 'Update the guide', ['c.txt'])
  const tab = async (id: string) => (await rig.rpc('state')).tabs.find((x: any) => x.id === id)
  // its terminals outlive the daemon: the turn goes on, nothing to offer
  assert.equal((await rig.cli('stop', '--keep')).code, 0)
  await until(() => !existsSync(join(rig.data, 'daemon.json')), 'the daemon stopped')
  await rig.start()
  if ((await tab(cart.tab)).status === 'running') assert.equal((await tab(cart.tab)).cutOff, undefined, 'its terminal lived')
  // the whole of it gone, terminals too: as the Mac restarted
  await rig.stop()
  await rig.start()
  const cut = await until(async () => (x => x.cutOff && x.changes && x)(await tab(cart.tab)), 'offered') as any
  assert.deepEqual([cut.cutOff.asked, cut.changes.n], ['Fix the rounding', 2])
  assert.equal((await until(async () => (x => x.cutOff && x.changes && x)(await tab(docs.tab)), 'the other')).changes.n, 1)
  assert.equal((await tab(idle.tab)).cutOff, undefined, 'it was at rest')
  const sent = () => rig.fakeLog().filter((l: any) => /restarted in the middle of your last turn/.test(JSON.stringify(l))).length
  await sleep(300)
  assert.equal(sent(), 0, 'nothing by itself')
  await assert.rejects(rig.rpc('cutOffGo', { tabs: [cart.tab], go: true, from: { tab: docs.tab } }), /agent/)
  // Continue one, dismiss the other
  await rig.rpc('cutOffGo', { tabs: [cart.tab], go: true })
  await until(async () => (await rig.screen(cart.tab)).includes('Laki restarted in the middle'), 'its message')
  assert.equal((await tab(cart.tab)).cutOff, undefined)
  await rig.rpc('cutOffGo', { tabs: [docs.tab], go: false })
  assert.equal((await tab(docs.tab)).cutOff, undefined)
  assert.ok(!(await rig.screen(docs.tab)).includes('Laki restarted in the middle'))
  // a new prompt of yours takes it off; Undo turn puts the files back
  await begin(docs, 'Again', ['d.txt'])
  await rig.stop()
  await rig.start()
  await until(async () => (x => x.cutOff && x.changes)(await tab(docs.tab)), 'offered again')
  await rig.rpc('turnUndo', { tab: docs.tab })
  assert.ok(!existsSync(join(docs.path, 'd.txt')))
  await rig.rpc('hook', { tab: docs.tab, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'something else' } })
  await until(async () => !(await tab(docs.tab)).cutOff, 'your prompt')
})

test('R303: Continue on several: one that cannot be told keeps its offer, the ones after it go on', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const tabs: string[] = []
  for (const name of ['one', 'two']) {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name })
    const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), `${name} up`) as any
    await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: name } })
    await turnKept(rig, tab.id)
    tabs.push(tab.id)
  }
  await rig.stop()
  await rig.start()
  const tab = async (id: string) => (await rig.rpc('state')).tabs.find((x: any) => x.id === id)
  for (const id of tabs) await until(async () => (x => x.cutOff && x.status === 'idle')(await tab(id)), 'offered, up')
  await rig.rpc('input', { tab: tabs[0], data: '\x03' }) // it ends with an error: its tab stays
  await until(async () => (await tab(tabs[0])).status === 'exited', 'the first ended')
  await assert.rejects(rig.rpc('cutOffGo', { tabs, go: true }), /isn't running/)
  await until(async () => (await rig.screen(tabs[1])).includes('Laki restarted in the middle'), 'the second told')
  assert.deepEqual([!!(await tab(tabs[0])).cutOff, (await tab(tabs[1])).cutOff], [true, undefined])
})

test('R303: a turn you stopped with Esc before the restart is not offered; one still at work is', async t => {
  const rig = await fresh(t, { env: { FAKE_PROMPT_EVENT: '1' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const tab = async (id: string) => (await rig.rpc('state')).tabs.find((x: any) => x.id === id)
  const tabs: string[] = []
  for (const name of ['stopped', 'working']) {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name })
    const id = (await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), `${name} up`) as any).id
    await rig.rpc('send', { target: id, text: 'slow job' })
    await turnKept(rig, id)
    tabs.push(id)
  }
  await rig.rpc('input', { tab: tabs[0], data: '\x1b' })
  await until(async () => (await tab(tabs[0])).status === 'idle', 'stopped')
  await rig.stop()
  await rig.start()
  await until(async () => (await tab(tabs[1])).cutOff, 'the other one offered')
  assert.equal((await tab(tabs[0])).cutOff, undefined)
})

test("R303: a scheduled run's turn is told its own way, never offered", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const s = await rig.rpc('scheduleSet', { project: p.id, preset: 'claude', prompt: 'hush: report', when: 'every day at 9am', name: 'Report' })
  await rig.rpc('scheduleRun', { id: s.id })
  const run = await until(async () => (await rig.rpc('state')).runs?.find((r: any) => r.schedule === s.id && r.tab), 'its run') as any
  await until(async () => (x => x?.resumeId && ['running', 'idle'].includes(x.status))((await rig.rpc('state')).tabs.find((x: any) => x.id === run.tab)), 'its agent')
  await rig.rpc('hook', { tab: run.tab, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'report' } })
  await turnKept(rig, run.tab)
  await rig.stop()
  await rig.start()
  await sleep(500)
  assert.equal((await rig.rpc('state')).tabs.find((x: any) => x.id === run.tab)?.cutOff, undefined)
})
