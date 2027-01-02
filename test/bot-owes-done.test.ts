// R383: a bot that asked another hears "isn't done: its workspace was archived" only when nothing of it ever reached it:
// not after the result came as an answer, a message or a Done: of another workspace's. The paths in this process, no
// daemon; then the message and the answer for real
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import type { Bot, Workspace } from '../src/shared/types.ts'
import { fresh, openrouter, reply, until } from './helpers.ts'
import { tmp } from './tmp.ts'

const home = tmp({ after: (f?: unknown) => void process.on('exit', f as () => void) } as Parameters<typeof tmp>[0], 'owes')
Object.assign(process.env, { HOME: home, LAKI_HOME: join(home, 'data') }) // core reads them as it loads: never yours
mkdirSync(join(home, 'data'))
const core = await import('../src/daemon/core.ts')
core.load()
const { state } = core
const { botOwes, botsWire, botTurnEnd, joinTick, owedHeard } = await import('../src/daemon/bots.ts')

const events = () => {
  try {
    return (JSON.parse(readFileSync(join(home, 'data', 'bots', 'a', 'events.json'), 'utf8')) as { text: string }[]).map(e => e.text)
  } catch {
    return []
  }
}
const isnt = () => events().filter(x => /isn't done/.test(x)).length
const ws = (id: string, name = id) => ({ id, name, project: 'p', kind: 'worktree', path: home, branch: id, base: 'main', created: 1, port: 0, fromBot: { id: 'b', name: 'Beta' } }) as unknown as Workspace
const world = (...list: Workspace[]) => Object.assign(state, { settings: { bots: true, ai: { on: true } }, projects: [{ id: 'p', name: 'shop', path: home }], workspaces: list, tabs: [], bots: [{ id: 'a', name: 'Alpha', about: '' }, { id: 'b', name: 'Beta', about: '' }] as Bot[] })
const beta = () => state.bots!.find(x => x.id === 'b')!
const asks = (...ids: string[]) => ids.forEach(id => botOwes('b', { bot: 'a', name: 'Alpha' }, id))
const owed = () => beta().owes?.map(x => x.ws) ?? []

test('R383: a Done: on any line, of the workspace it names or the only one owed, ends the debt; its archive then says nothing', () => {
  const [w1, w2] = [ws('w1', 'login'), ws('w2', 'cart')]
  world(w1, w2)
  asks('w1')
  const n = isnt()
  owedHeard('b', 'a', 'All checks are green, so I merged it.\n\n**Done:** PR #51 is in.')
  assert.deepEqual(owed(), [], 'not the first line, the only one owed')
  w1.archived = true
  joinTick(Date.now())
  assert.equal(isnt(), n)
  // two owed: the one it names, or its turn is about; the other still is
  delete w1.archived
  asks('w1', 'w2')
  owedHeard('b', 'a', 'Done: cart has its new menu')
  assert.deepEqual(owed(), ['w1'])
  asks('w2')
  owedHeard('b', 'a', 'Done: the form is fixed', ['w1'])
  assert.deepEqual(owed(), ['w2'])
  // a wake-up's Done: about another workspace, the owed one archived in it
  asks('w1')
  w2.archived = true
  owedHeard('b', 'a', 'Done: everything you asked for is in')
  assert.deepEqual(owed(), ['w1'])
  // an answer reached one thread of its: what another asked for is still owed
  botOwes('b', { bot: 'a', name: 'Alpha', thread: 't1' }, 'w1')
  owedHeard('b', 'a', 'Done: 42 tests pass in login', [], { thread: undefined })
  assert.deepEqual(beta().owes, [{ ws: 'w1', bot: 'a', thread: 't1' }])
  owedHeard('b', 'a', 'Done: login has its form', [], { thread: 't1' })
  assert.deepEqual(owed(), [])
  asks('w1')
  // to another bot: not this one's
  owedHeard('b', 'c', 'Done: login')
  assert.deepEqual(owed(), ['w1'])
})

test('R383: other words keep the debt; then merged and archived: silent; archived with nothing merged: said once; merged with no word: said as it is', () => {
  const w = ws('w3', 'menu')
  world(w)
  asks('w3')
  owedHeard('b', 'a', 'Started: about an hour')
  assert.deepEqual(beta().owes, [{ ws: 'w3', bot: 'a' }], 'no result yet')
  w.archived = true
  const n = isnt()
  joinTick(Date.now()), joinTick(Date.now())
  assert.equal(isnt(), n + 1, 'nothing of it came: once')
  assert.match(events().at(-1)!, /What you asked Beta for \("menu"\) isn't done: its workspace was archived/)

  const x = ws('w4', 'form')
  world(x)
  asks('w4')
  x.capOver = 1
  owedHeard('b', 'a', 'Done: PR #51 is up')
  assert.deepEqual(beta().owes, [{ ws: 'w4', bot: 'a', heard: true }], 'its cap still holds it: owed, its result heard')
  Object.assign(x, { archived: true, merged: true })
  const all = events().length
  joinTick(Date.now())
  assert.deepEqual([events().length, owed()], [all, []], 'merged after its result: silent')
  // words that are no result: the merge is news, said once as it is
  for (const [i, [text, silent]] of ([['Started: about an hour', false], ['PR #51 is open, it will be merged once it is green', false], ["It isn't merged yet", false], ['PR #51 merged', true]] as const).entries()) {
    const v = ws(`v${i}`, `try ${i}`)
    world(v)
    asks(v.id)
    owedHeard('b', 'a', text)
    Object.assign(v, { archived: true, merged: true })
    const was = events().length
    joinTick(Date.now()), joinTick(Date.now())
    assert.equal(events().length, was + (silent ? 0 : 1), text)
    if (!silent) assert.match(events().at(-1)!, / is merged and its workspace archived/)
  }
  const y = ws('w5', 'search')
  world(y)
  asks('w5')
  Object.assign(y, { archived: true, mergedAt: 5 })
  joinTick(Date.now())
  assert.equal(isnt(), n + 1)
  assert.match(events().at(-1)!, /What you asked Beta for \("search"\) is merged and its workspace archived/)
})

test('R383: archived in a turn of its own: nothing is said till the turn ends, and its Done: then is the word', () => {
  const w = ws('w6', 'footer')
  world(w)
  let at = 1
  botsWire({ any: () => at > 0, turns: () => at, busy: () => at > 0, msgs: () => [], full: () => true, waits: () => false, room: () => 0, active: () => undefined, memo: () => undefined, ask: () => new Promise(() => {}), say: () => {}, note: () => {}, stop: () => {}, end: () => {} })
  asks('w6')
  w.archived = true
  const all = events().length
  joinTick(Date.now())
  assert.equal(events().length, all, 'its turn goes on')
  at = 0
  botTurnEnd('bot:b', 'Done: merged and archived', false, { own: false, tg: false, hops: 0, by: 'a', woken: false })
  owedHeard('b', 'a', 'Done: merged and archived') // as its answer reaches the one that asked (answerSaid)
  joinTick(Date.now())
  assert.equal(events().length, all)
  assert.deepEqual(owed(), [])
})

test('R383: its result sent with laki_bot_message, then the workspace archived: the bot that asked hears no "isn\'t done"', async t => {
  const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
  const text = (m: any) => (typeof m.content === 'string' ? m.content : m.content.map((x: any) => x.text ?? '').join(''))
  const last = (b: any) => text(b.messages.findLast((m: any) => m.role === 'user'))
  let project = ''
  const or = await openrouter(t, [], (b: any) => {
    const tool = b.messages.at(-1).role === 'tool'
    if (/You are Alpha/.test(JSON.stringify(b.messages[0]))) return /own\.\]\nget login/.test(last(b)) && !tool ? call('laki_bot_message', { to: 'Beta', text: 'fix the login' }) : reply({ content: 'Noted.' })
    if (/fix the login/.test(last(b))) return tool ? reply({ content: 'Started a workspace.' }) : call('laki_new_workspace', { project, name: 'login', prompt: 'hush: fix it', preset: 'claude' })
    if (/tell Alpha/.test(last(b)) && !tool) return call('laki_bot_message', { to: 'Alpha', text: 'The login form is fixed.\n\nDone: PR #17 merged.' })
    return reply({ content: 'Noted.' })
  })
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  mkdirSync(rig.env.FAKE_GH)
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found')
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  project = (await rig.rpc('projectAdd', { path: rig.repo })).id
  const [a, b] = [await rig.rpc('botAdd', { name: 'Alpha' }), await rig.rpc('botAdd', { name: 'Beta' })]
  const its = async () => (await rig.rpc('state')).bots.find((x: any) => x.id === b.id)
  const idle = (id: string) => until(async () => !(await rig.rpc('aiState', { chat: `bot:${id}` })).busy, 'its turn over')
  await rig.rpc('botAsk', { id: a.id, text: 'get login fixed' })
  const w = await until(async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === 'login'), 'its workspace')
  await until(async () => (await its()).owes?.length === 1, 'owed')
  const tab = await until(() => rig.tab(w.id), 'its agent')
  await idle(b.id)
  await rig.rpc('botFollow', { id: b.id, ws: w.id, on: true })
  await rig.rpc('hook', { tab: tab.id, state: 'done', payload: { last_assistant_message: 'Merged.' } })
  await idle(b.id)
  await rig.rpc('botAsk', { id: b.id, text: 'tell Alpha how it went' })
  await until(async () => !(await its()).owes, 'owed no more')
  await idle(b.id)
  await rig.rpc('wsArchive', { id: w.id })
  await rig.rpc('scheduleTick', { now: Date.now() + 1000 })
  await idle(a.id)
  const heard = (await rig.rpc('aiState', { chat: `bot:${a.id}` })).chat.map((m: any) => m.text as string).join('\n')
  assert.match(heard, /Done: PR #17 merged/)
  assert.doesNotMatch(heard, /isn't done/)
})
