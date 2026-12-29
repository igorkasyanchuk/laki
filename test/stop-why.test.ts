// LIMITS (daemon/stopWhy.ts): a turn Laki stops says who and why in its tab: a spend cap (which, how much, Continue, Remove
// limit), an agent's or your message, Stop; gone as its next turn begins. No spend cap is on till you set one
import assert from 'node:assert/strict'
import { appendFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type { TabStop, View } from '../src/shared/types.ts'
import { fresh, until } from './helpers.ts'

const usage = (id: string, output: number) => `${JSON.stringify({ type: 'assistant', timestamp: new Date().toISOString(), message: { id, model: 'claude-opus-4-6', usage: { input_tokens: 0, output_tokens: output } } })}\n` // $25 a million

async function world(t: TestContext) {
  const rig = await fresh(t, { env: { LAKI_METER_MS: '200' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  let n = 0
  const agent = async (name: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name, noSetup: true })
    const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
    const chat = `chat-${++n}`
    const file = join(dir, `${chat}.jsonl`)
    writeFileSync(file, usage(`${chat}-0`, 4000)) // $0.10
    await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: chat } })
    const now = async () => (await rig.rpc('state')).tabs.find((x: { id: string }) => x.id === tab.id) as View['tabs'][number]
    return {
      ws: ws.id as string, tab: tab.id as string, now,
      spend: (usd: number) => appendFileSync(file, usage(`${chat}-${Math.random()}`, usd * 40_000)),
      work: async (text = 'slow work') => (await rig.rpc('send', { target: tab.id, text }), await until(async () => /esc to interrupt/.test(await rig.screen(tab.id)) && (await now()).status === 'running', 'its turn'), await new Promise(r => setTimeout(r, 250))), // its keys read (raw mode)
      stopped: async (what = 'stopped, and why') => (await until(async () => (x => x.status === 'idle' && x.stopped)(await now()), what)) as TabStop,
      goes: async () => {
        const said = async () => (await rig.screen(tab.id)).split('answer: Continue').length
        const was = await said()
        await rig.rpc('stopGo', { tab: tab.id, go: true })
        assert.equal((await now()).stopped, undefined, 'its strip gone')
        await until(async () => (await said()) > was && (await now()).status === 'idle', 'it went on')
      },
    }
  }
  return { rig, p, agent }
}

test('LIMITS: a workspace’s cap, the 10 minutes’ and the day’s say which and how much; Continue, Remove limit; over a restart', async t => {
  const { rig, agent } = await world(t)
  const a = await agent('checkout')
  // a fresh install stops nothing by money
  await a.work()
  a.spend(500)
  await until(async () => ((await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === a.ws)?.cost?.usd ?? 0) > 500, 'priced')
  await new Promise(r => setTimeout(r, 1000)) // five meter ticks
  assert.deepEqual([(await a.now()).status, (await a.now()).stopped, (await rig.rpc('state')).burn], ['running', undefined, undefined])
  await rig.rpc('input', { tab: a.tab, data: '\x1b' })
  await until(async () => (await a.now()).status === 'idle', 'your own Esc')
  assert.equal((await a.now()).stopped, undefined, 'your Esc is yours: no words')

  // its own
  await a.work()
  await rig.rpc('wsSet', { id: a.ws, cap: '$100' })
  const one = await a.stopped()
  assert.equal(one.why, "this workspace's spend cap")
  assert.deepEqual([one.cap!.of, one.cap!.max, one.cap!.link], ['ws', '$100', undefined])
  assert.match(one.cap!.spent, /^\$500\.\d\d$/)
  await assert.rejects(rig.rpc('stopGo', { tab: a.tab, go: true, from: { ws: a.ws, tab: a.tab } }), /an agent can't answer for a turn Laki stopped/)
  await rig.stop()
  await rig.start()
  assert.equal((await a.now()).stopped?.why, one.why, 'kept over a restart')
  await until(async () => ['idle', 'exited'].includes((await a.now()).status), 'settled')
  await a.goes()
  assert.deepEqual((await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === a.ws).cap, { usd: 600 }, 'as much again, till past what it spent')

  // the 10 minutes', once you turn it on; Remove limit: as the strip does it
  await a.work()
  await rig.rpc('settingsSet', { burnCap: 30 })
  a.spend(80) // a running turn alone: at twice it
  const burn = await a.stopped()
  assert.deepEqual([burn.why, burn.cap!.of, burn.cap!.max], ['your spend cap for 10 minutes', '10min', '$30'])
  assert.match(burn.cap!.link!, /^laki:\/\/settings\/notifications/)
  await rig.rpc('wsSet', { id: a.ws, cap: null })
  await rig.rpc('settingsSet', { burnCap: null })
  await a.goes()

  // the day's; its × leaves it stopped
  await a.work()
  await rig.rpc('settingsSet', { dayCap: 30 })
  const day = await a.stopped()
  assert.deepEqual([day.why, day.cap!.of, day.cap!.max], ['your daily spend cap', 'day', '$30'])
  await rig.rpc('stopGo', { tab: a.tab })
  assert.equal((await a.now()).stopped, undefined)
  assert.ok((await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === a.ws).capOver, 'still over')
})

test('LIMITS: an agent’s message, yours, Stop and Send now each say who; a stop for a message is shown through the turn it starts', async t => {
  const { rig, agent } = await world(t)
  const a = await agent('api')
  const b = await rig.rpc('tabNew', { ws: a.ws, preset: 'claude', name: 'helper' })
  const from = { ws: a.ws, tab: b.id }
  await a.work()
  const [seen] = await Promise.all([until(async () => (await a.now()).stopped, 'whose message'), rig.rpc('send', { target: a.tab, text: 'hello', mode: 'interrupt', from })]) // its answer is quick: looked at from before
  assert.match((seen as TabStop).why, /^the agent helper in api, to send it a message$/)
  await until(async () => (await a.now()).status === 'idle', 'answered')
  await a.work()
  await rig.rpc('send', { target: a.tab, text: 'slow again', mode: 'interrupt' })
  const s = (await until(async () => (x => x.status === 'running' && x.stopped?.began && x.stopped)(await a.now()), 'its next turn began')) as TabStop
  assert.deepEqual([s.why, s.sent, s.cap], ['you, to send it a message', true, undefined])
  await new Promise(r => setTimeout(r, 250))
  await rig.rpc('stopAll', { tab: a.tab })
  assert.equal((await a.stopped()).why, 'you')
  await a.work()
  await rig.rpc('stopAll')
  assert.equal((await a.stopped()).why, 'you: Stop all agents')
  await a.work()
  await until(async () => !(await a.now()).stopped, 'a turn of its own: gone')
  await rig.rpc('send', { target: a.tab, text: 'next one', whenIdle: true })
  await rig.rpc('queueNow', { tab: a.tab })
  await until(async () => (await a.now()).last === 'answer: next one', 'sent')
  await until(async () => !(await a.now()).stopped, 'gone as that turn ended')
  await assert.rejects(rig.rpc('stopGo', { tab: a.tab, go: true }), /goes on already/)
})

test('LIMITS: every Esc of the daemon goes through stopWhy.ts, so none is left without a reason', () => {
  const dir = join(import.meta.dirname, '../src/daemon')
  const bare = readdirSync(dir).filter(f => f.endsWith('.ts') && f !== 'stopWhy.ts').flatMap(f => readFileSync(join(dir, f), 'utf8').split('\n').filter(l => /\b(core)?[iI]nput\([^)]*'\\x1b'\)/.test(l)).map(l => `${f}: ${l.trim().slice(0, 120)}`))
  assert.deepEqual(bare, [])
})
