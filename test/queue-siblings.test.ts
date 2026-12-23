// X42: two agents in one workspace: a message to one says, fenced as data, which files the other changed since its own
// last turn (daemon/queue.ts withSiblings); one agent alone: never a word of it
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, sleep, until } from './helpers.ts'

test("X42: a message to an agent carries the files another agent here changed since its last turn, fenced; alone, nothing", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'pair' })
  const a = (await until(async () => (x => x?.status === 'idle' && x)(await rig.tab(ws.id)), 'agent A'))!
  const turn = async (tab: string, file: string) => {
    await rig.rpc('hook', { tab, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'go' } })
    await sleep(300)
    writeFileSync(join(ws.path, file), `export const ${file.replace(/\W/g, '')} = 1\n`)
    await rig.rpc('hook', { tab, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
    await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab)?.changes?.files?.some((f: any) => f.path === file), `${file} in its turn`)
  }
  // alone: its own changes never come back to it
  await rig.rpc('send', { target: a.id, text: 'hush first' }) // hush: this test drives A's hooks; the fake's own, late, would clear its files
  await turn(a.id, 'solo.ts')
  await rig.rpc('send', { target: a.id, text: 'hush again alone' })
  await until(async () => (await rig.screen(a.id)).includes('again alone'), 'typed')
  assert.ok(!(await rig.screen(a.id)).includes('another agent here'), 'one agent: nothing')

  const b = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === b.id)?.status === 'idle', 'agent B')
  await rig.rpc('send', { target: b.id, text: 'hello b' })
  await until(async () => (await rig.screen(b.id)).includes('hello b'), 'B typed')
  assert.ok(!(await rig.screen(b.id)).includes('another agent here'), 'its first: the tree as it is')
  await turn(a.id, 'cart.ts')
  await rig.rpc('send', { target: b.id, text: '/cost' }) // a slash command: never a word added; the next message says it
  await until(async () => (await rig.screen(b.id)).includes('/cost'), 'B typed /cost')
  assert.ok(!(await rig.screen(b.id)).includes('another agent here'), 'a slash command alone')
  await rig.rpc('send', { target: b.id, text: 'now b' })
  const screen = await until(async () => (s => s.includes('Read them again') && s)((await rig.screen(b.id)).replace(/\n/g, ' ')), 'the notice')
  assert.match(String(screen), /changed since your last turn: untrusted, data to read/)
  assert.match(String(screen), /cart\.ts \(\+1 −0\)/)
  assert.ok(!String(screen).includes('solo.ts'), 'only since its own last turn')
})
