// U167: a bot's line: what it does now, did last or waits for (shared/botDoing.ts), from a closed list of its tool calls:
// nothing of a call's arguments, results or text is ever in the record or the line
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { botLine, DOING_KEYS, DOING_TOOLS, type DoingRec, doingKey, doingLine, doingSays, doingTip, type DoingView, waitingLine, workingLine } from '../src/shared/botDoing.ts'
import { BOT_KEY, fresh, openrouter, reply, until } from './helpers.ts'

const view = (o: Partial<DoingView> = {}): DoingView => ({ workspaces: [{ id: 'w1', name: 'fix-cart', project: 'p', pr: { number: 26, state: 'OPEN' } as never }], tabs: [], ...o })
const bot = <T extends object>(o: T = {} as T) => ({ id: 'b1', about: 'Fixes small things.\nMore', state: 'idle' as const, ...o })
const plain = (s: string) => s

test('U167: the list: every key has both words; an unknown tool, another server\'s, and an object\'s own names say nothing', () => {
  for (const k of DOING_KEYS) assert.ok(doingSays(k)![0] && doingSays(k)![1] && doingSays(k)![0] !== doingSays(k)![1], k)
  for (const t of DOING_TOOLS) assert.ok(doingSays(doingKey(t)!), t)
  assert.deepEqual(['laki_nothing', 'mcp__other__laki_diff', 'constructor', '__proto__', 'toString', '', undefined, 7].map(n => doingKey(n)), Array(8).fill(undefined))
  assert.deepEqual([doingKey('mcp__laki__laki_diff'), doingKey('Bash')], ['diff', 'run'])
  assert.deepEqual([{ rerun: true }, { comment: 'hi' }, {}, { rerun: 'yes' }].map(a => doingKey('laki_pr', a)), ['rerun', 'comment', 'pr', 'pr'])
  assert.deepEqual(['add', 'give', 'list', 'x; rm -rf'].map(op => doingKey('laki_bot_tasks', { op })), ['tasks', 'give', 'tasksRead', 'tasksRead'])
  assert.equal(doingSays('constructor'), undefined)
  assert.equal(doingLine({ key: 'constructor', at: 1 }, view()), '')
})

test('U167: the line: a PR\'s number and a workspace\'s name come from the view, masked, cut by letters; a hidden one gives the words alone', () => {
  const l = (r: Partial<DoingRec>, v = view()) => doingLine({ key: 'pr', at: 1, ...r }, v)
  assert.deepEqual([l({ ws: 'w1' }), l({ ws: 'w1', end: 2 }), l({}), l({ ws: 'gone' })], ['Checking PR #26', 'Checked PR #26', 'Checking a PR', 'Checking a PR'])
  assert.deepEqual([l({ key: 'diff', ws: 'w1' }), l({ key: 'diff', ws: 'hid' }), l({ key: 'merge', ws: 'w1', end: 3 })], ['Reading the changes in fix-cart', 'Reading the changes', 'Merged PR #26'])
  const key = `sk-${'a1B2'.repeat(8)}`
  assert.ok(!l({ key: 'diff', ws: 'w1' }, view({ workspaces: [{ id: 'w1', name: `try ${key}` }] })).includes(key))
  const long = l({ key: 'diff', ws: 'w1' }, view({ workspaces: [{ id: 'w1', name: `${'a'.repeat(58)}🛠🛠🛠` }] }))
  assert.ok(long.endsWith(`${'a'.repeat(58)}🛠…`), long)
  assert.equal(doingTip({ doing: { last: [{ key: 'pr', ws: 'w1', at: 1, end: 5 }, { key: 'run', at: 1, end: 4, failed: true }] } }, view(), () => '3s ago'), '✓ Checked PR #26 · 3s ago\n✗ Ran a command, didn’t work · 3s ago')
})

test('U167: what a row says, in order: off, its spend, quiet, a question, failed, its action, the last one, an unread answer, what it waits for, its last words', () => {
  const doing = { now: [{ key: 'pr', ws: 'w1', at: 7 }], last: [{ key: 'tasks', at: 1, end: 5 }] }
  const say = (o: object, v = view()) => (x => [x.kind, x.text])(botLine(bot(o), v, plain, '☾ Quiet till 9:00'))
  const all = { off: true, over: true, quietTill: '9:00', state: 'working', failed: true, last: 'Done it.', doing }
  assert.deepEqual(say(all), ['off', 'off'])
  assert.deepEqual(say({ ...all, off: false }), ['off', 'over its spend a day'])
  assert.deepEqual(say({ ...all, off: false, over: undefined }), ['off', '☾ Quiet till 9:00'])
  assert.deepEqual(say({ state: 'asks', last: 'Merge it?', doing }), ['asks', 'Merge it?'])
  assert.deepEqual(say({ failed: true, last: 'no key' }), ['failed', 'failed: no key'])
  assert.deepEqual(say({ state: 'working', failed: true, doing }), ['doing', 'Checking PR #26'], 'at work again: not its old failure')
  assert.deepEqual(say({ state: 'working', doing: { last: doing.last } }), ['working', 'Working · last: updated its tasks'])
  assert.deepEqual(say({ state: 'working' }), ['working', 'Working…'], 'an older daemon says no doing')
  assert.deepEqual(say({ state: 'working', doing: { last: [{ ...doing.last[0], failed: true }] } }), ['working', 'Working…'], 'a failed one is no "last"')
  const waits = view({ tabs: [{ id: 't1', workspace: 'w1', name: 'claude', kind: 'agent', preset: 'claude', status: 'running', runAt: 4, last: 'SECRET words', follows: [{ id: 'f', bot: 'b1', name: 'B', state: 'armed', at: 1 }] }], workspaces: [{ id: 'w1', name: 'fix-cart', fromBot: { id: 'b1', name: 'B' } }] })
  assert.deepEqual(say({ last: 'Started it.' }, waits), ['waiting', 'Waiting for fix-cart / claude'])
  assert.deepEqual(say({ last: 'Started it.', unread: true }, waits), ['text', 'Started it.'])
  assert.deepEqual([say({ last: 'Hi.' }), say({})], [['text', 'Hi.'], ['text', 'Fixes small things.']])
  // two chats at work: each chat's line has its own action alone
  const two = bot({ state: 'working', doing: { now: [{ key: 'diff', at: 9, thread: 't' }, { key: 'pr', ws: 'w1', at: 7 }] } })
  assert.deepEqual([workingLine(two, view(), '')?.text, workingLine(two, view(), 't')?.text, workingLine(two, view(), 'other')], ['Checking PR #26', 'Reading the changes', undefined])
})

test('U167: waiting: agents it messaged or joined, checks; gone once the tab ends; several counted; never its last words; a hidden workspace unnamed', () => {
  const tab = (id: string, o: object = {}) => ({ id, workspace: 'w1', name: 'claude', kind: 'agent' as const, preset: 'claude', status: 'running' as const, last: 'SECRET', ...o })
  const ws = { id: 'w1', name: 'fix-cart', fromBot: { id: 'b1', name: 'B' } }
  const joined = bot({ joins: [{ id: 'j', at: 1, by: 2, tabs: [{ id: 't1', name: 'a', agent: 'claude', ws: 'w1' }, { id: 't2', name: 'b', agent: 'claude', ws: 'w1' }], done: ['t2'] }] })
  assert.equal(waitingLine(joined, view({ workspaces: [ws], tabs: [tab('t1'), tab('t2')] }))?.text, 'Waiting for fix-cart / claude')
  assert.equal(waitingLine({ ...joined, joins: [{ ...joined.joins[0], done: [] }] }, view({ workspaces: [ws], tabs: [tab('t1'), tab('t2')] }))?.text, 'Waiting for 2 agents')
  assert.equal(waitingLine(joined, view({ workspaces: [ws], tabs: [tab('t1', { status: 'idle' })] })), undefined)
  assert.equal(waitingLine(bot(), view({ workspaces: [ws], tabs: [tab('t1', { follows: [{ id: 'f', bot: 'b1', name: 'B', state: 'told', at: 1 }] })] })), undefined)
  assert.equal(waitingLine(bot(), view({ workspaces: [{ ...ws, check: { tab: 't', status: 'checking', steps: [] } as never }] }))?.text, 'Waiting for checks in fix-cart')
  // whose checks: who follows it now (given on, unfollowed, its Done: said, out of its projects)
  const checks = (o: object, b: object = {}) => waitingLine(bot(b), view({ workspaces: [{ ...ws, project: 'p', check: { tab: 't', status: 'checking', steps: [] } as never, ...o }] }))?.text
  assert.equal(checks({ fromBot: { id: 'b0', name: 'A', unfollowed: true }, keptBy: { id: 'b1', name: 'B' } }), 'Waiting for checks in fix-cart', 'given to it after the one that started it was stopped')
  assert.deepEqual([checks({ keptBy: { id: 'b2', name: 'C' } }), checks({ fromBot: { ...ws.fromBot, unfollowed: true } }), checks({ fromBot: { ...ws.fromBot, stopped: true } }), checks({}, { projects: ['other'] })], [undefined, undefined, undefined, undefined])
  assert.equal(waitingLine(joined, view({ workspaces: [], tabs: [tab('t1')] })), undefined, 'hidden: nothing of it said')
})

test('U167: the record: a call\'s start and end, its workspace only when it is one of the bot\'s; an argument, a result or a name never in it; a turn\'s end drops what had none', async t => {
  const usage = { prompt_tokens: 10, completion_tokens: 2, cost: 0 }
  const tool = (...calls: [string, object][]) => reply({ content: '', tool_calls: calls.map(([name, args], i) => ({ id: `c${i}${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } })) }, usage)
  const next: ReturnType<typeof reply>[] = []
  const or = await openrouter(t, [], () => next.shift() ?? reply({ content: 'Seen.' }, usage))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const b = await rig.rpc('botAdd', { name: 'Helper', projects: [p.id] })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'secret-plan', bot: b.id, botKey: BOT_KEY })
  const doing = async () => (await rig.rpc('state')).bots[0].doing
  assert.equal(await doing(), undefined)
  const words = 'fake-secret /etc/passwd https://evil.example rm -rf build'
  next.push(tool(['laki_diff', { ws: w.id, note: words }]), tool(['laki_bot_tasks', { op: 'add', text: words }], ['laki_diff', { ws: `../${words}` }], ['laki_help', { q: words }]))
  await rig.rpc('botAsk', { id: b.id, text: 'look' })
  const d = await until(doing, 'its last')
  assert.equal(d.now, undefined, 'its turn is over')
  assert.deepEqual(d.last.map((r: DoingRec) => [r.key, r.ws, !!r.failed]).toSorted(), [['diff', undefined, true], ['diff', w.id, false], ['tasks', undefined, false]])
  assert.ok(d.last.every((r: DoingRec) => Object.keys(r).every(k => ['key', 'ws', 'at', 'end', 'failed'].includes(k)) && r.end! >= r.at))
  assert.ok(!/fake-secret|passwd|evil|rm -rf/.test(JSON.stringify(d)))
  // at work: active, then a Stop: nothing active, the unfinished one not called finished
  next.push(tool(['laki_wait', { target: w.id, minutes: 5 }]))
  const asked = rig.rpc('botAsk', { id: b.id, text: 'wait' }).then(() => {}, () => {})
  const at = await until(async () => (await doing())?.now?.[0], 'at it', 20_000).catch(() => undefined)
  if (at) assert.equal(at.key, 'wait') // laki_wait on a workspace with no agent answers at once: seen only if it holds
  await rig.rpc('botStop', { id: b.id })
  await asked
  assert.equal((await doing()).now, undefined)
})
