// Continue after the Mac wakes (daemon/wakeOffer.ts): a turn at work as the Mac slept, its chat quiet since it woke,
// gets one offer on its tab (TabView.woke); Dismiss takes it away, and a turn that ended or was never at work gets none
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, sleep, until } from './helpers.ts'

test('a turn left quiet by the Mac\'s sleep: Continue offered once; Dismiss, an idle tab, or no sleep: none', async t => {
  const rig = await fresh(t, { env: { LAKI_WAKE_QUIET_MS: '600' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'nap' })
  const a = (await until(async () => (x => x?.status === 'idle' && x)(await rig.tab(ws.id)), 'agent'))!
  const b = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === b.id)?.status === 'idle', 'agent B')
  const view = async (id: string) => (await rig.rpc('state')).tabs.find((x: any) => x.id === id)
  // its chat's transcript, where claude keeps it: what tells a quiet chat from a busy one (B has none: never offered)
  const tid = (await until(async () => (await view(a.id)).resumeId, 'its chat id')) as string
  mkdirSync(join(rig.env.HOME, '.claude', 'projects', 'x'), { recursive: true })
  writeFileSync(join(rig.env.HOME, '.claude', 'projects', 'x', `${tid}.jsonl`), '{"type":"user"}\n')
  await rig.rpc('hook', { tab: a.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'long job' } })
  await rig.rpc('presence', { idle: 0 }) // awake all along: nothing
  await sleep(1500)
  assert.equal((await view(a.id)).woke, undefined, 'no sleep, no offer')
  await rig.rpc('presence', { idle: 0, slept: Date.now() - 3600_000 }) // A at work, B idle as the Mac woke
  await until(async () => (await view(a.id)).woke === true, 'offered after its quiet spell')
  assert.equal((await view(b.id)).woke, undefined, 'an idle tab: none')
  await rig.rpc('wakeDismiss', { tab: a.id })
  await until(async () => (await view(a.id)).woke === undefined, 'dismissed')
  // again: its chat writing, then its turn's end, take it away
  await rig.rpc('hook', { tab: a.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'more' } })
  await rig.rpc('presence', { idle: 0, slept: Date.now() - 600_000 })
  await until(async () => (await view(a.id)).woke === true, 'offered again after another sleep')
  // its chat writing again takes it away
  await new Promise(ok => setTimeout(ok, 20))
  writeFileSync(join(rig.env.HOME, '.claude', 'projects', 'x', `${tid}.jsonl`), '{"type":"user"}\n{"type":"user"}\n')
  await until(async () => (await view(a.id)).woke === undefined, 'it wrote: gone')
  await rig.rpc('hook', { tab: a.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'go on' } }) // the fake's screen ends a quiet turn by itself (sweepRunning): a new one
  await rig.rpc('presence', { idle: 0, slept: Date.now() - 60_000 })
  await until(async () => (await view(a.id)).woke === true, 'and again')
  await rig.rpc('hook', { tab: a.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
  await until(async () => (await view(a.id)).woke === undefined, 'its turn ended: gone')
})
