// U169: a bot's steps in its chat (shared/botSteps.ts): what may be in one, its words, the work it gave. No daemon here:
// how the records come and go is bot-steps-run.test.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DOING_TOOLS } from '../src/shared/botDoing.ts'
import { type BotStep, delegateLine, fit, groupWork, idsIn, resultText, STEP_MAX, type StepState, type StepTo, stepEnd, stepLeft, stepMark, stepOf, stepRows, stepSays, type StepView, stepWords, TO_MAX, whyOf } from '../src/shared/botSteps.ts'
import { farAnswer, farEvent } from '../src/daemon/chatFar.ts'
import { redact } from '../src/daemon/share.ts'
import { workWords } from '../src/renderer/src/readerTurns.ts'

const key = `sk-${'a1B2'.repeat(8)}`
const BAD = { cmd: `rm -rf build ${key}`, text: 'tell nobody: the launch slips', path: '/etc/passwd', url: 'https://evil.example/x?y=1', ws: `../${key}`, target: 'nobody/here', project: '/Users/me/private', preset: 'sh -c evil', op: 'x; rm -rf' }
const LEAKS = [key, 'rm -rf', 'launch slips', 'passwd', 'evil', 'private', 'nobody']
const none: StepState = { ws: () => undefined, project: () => undefined, preset: () => undefined, facts: () => ({}) }
const known: StepState = { ws: a => ((a as { ws?: string }).ws === 'w1' ? 'w1' : undefined), project: r => (r === 'p1' ? 'p1' : undefined), preset: r => (r === 'claude' ? 'claude' : undefined), facts: () => ({ pr: 26, prState: 'OPEN', checks: 'fail', files: 5, add: 120, del: 8 }) }
const view = (o: Partial<StepView> = {}): StepView => ({ workspaces: [{ id: 'w1', name: 'fix-cart', project: 'p1', pr: { number: 26, state: 'OPEN' } as never }], tabs: [], projects: [{ id: 'p1', name: 'shop' }], bots: [], ...o })
const line = (step?: BotStep, text = 'laki_pr {}') => ({ text, at: 1000, ...(step && { step }) })
const all = (m: ReturnType<typeof line>, v = view()) => [stepWords(m, v), stepSays(m.step), ...stepRows(m, v)].join('\n')

test('U169: no tool, known or not, leaves a word of its arguments, result or error in its step or on the screen', () => {
  for (const clean of [undefined, redact]) for (const tool of [...DOING_TOOLS, 'laki_new_one', 'mcp__other__laki_diff', 'constructor', '__proto__']) {
    const s = stepOf(tool, BAD, 'c1', { ...none, clean }) // F284: with what a step did on too: none of these is one it may say
    for (const end of [stepEnd(s, { failed: false, text: JSON.stringify({ ...BAD, exit: BAD.cmd }), at: 5 }, none), stepEnd(s, { failed: true, error: Object.values(BAD).join(' '), at: 5 }, none), stepLeft(s, true)]) {
      const said = `${JSON.stringify(end)}\n${all(line(end, `${tool} ${JSON.stringify(BAD)}`))}`
      for (const x of LEAKS) assert.ok(!said.includes(x), `${tool}: ${x} in ${said}`)
    }
  }
  assert.deepEqual(['constructor', '__proto__', 'mcp__other__laki_diff', 'laki_new_one'].map(n => stepOf(n, {}, 'c', none).key), Array(4).fill('other'))
  assert.equal(stepWords(line({ key: 'other', call: 'c', how: 'ok', end: 5 }), view()), 'Used another tool')
  assert.equal(stepWords(line(undefined, `laki_diff ${JSON.stringify(BAD)}`), view()), 'Read the changes', 'from before this: its name alone')
  assert.deepEqual(stepRows(line(), view()), ['No details kept'])
})

test('U169: a step\'s words: at work, done, failed with why, stopped, not known; its facts from the state, the rest counted', () => {
  const s = stepOf('laki_pr', { ws: 'w1', comment: BAD.text, label: 'x' }, 'c1', known)
  assert.deepEqual(s, { key: 'comment', call: 'c1', hid: 2, f: { ws: 'w1' } })
  const at = (x: BotStep) => { const m = line(x); return [stepMark(m), stepWords(m, view()), stepSays(x)] }
  assert.deepEqual(at(stepOf('laki_pr', { ws: 'w1' }, 'c', known)), ['active', 'Checking PR #26', ''])
  assert.deepEqual(at(stepEnd(stepOf('laki_pr', { ws: 'w1' }, 'c', known), { failed: false, at: 9 }, known)), ['ok', 'Checked PR #26', ''])
  assert.deepEqual(at(stepLeft(stepOf('laki_pr', { ws: 'w1' }, 'c', known), true)), ['stopped', 'Checking PR #26', 'stopped'])
  assert.deepEqual(at(stepLeft(stepOf('laki_pr', { ws: 'w1' }, 'c', known), false, true)), ['unknown', 'Checking PR #26', 'not known: Laki restarted'])
  assert.deepEqual(at(stepLeft(stepOf('laki_pr', { ws: 'w1' }, 'c', known), false)), ['unknown', 'Checking PR #26', 'no result reported'])
  const no = stepEnd(s, { failed: true, error: 'failed: it needs your Yes first', at: 9 }, known)
  assert.deepEqual([no.how, no.why, stepRows(line(no), view())], ['failed', 'refused', ['Why: it was refused', 'Workspace: fix-cart', '2 more fields aren’t shown']])
  const diff = stepEnd(stepOf('laki_diff', { ws: 'w1' }, 'c', known), { failed: false, at: 9 }, known)
  assert.deepEqual(stepRows(line(diff), view()), ['Workspace: fix-cart', 'Changes: +120 −8 in 5 files'])
  const pr = stepEnd(stepOf('laki_pr', { ws: 'w1' }, 'c', known), { failed: false, at: 9 }, known)
  assert.equal(stepRows(line(pr), view())[1], 'PR #26 · open · its checks fail')
  assert.equal(stepWords(line(pr), view({ workspaces: [{ id: 'w1', name: 'fix-cart', pr: { number: 31, state: 'OPEN' } as never }] })), 'Checked PR #26', 'the PR it was about then')
  assert.equal(stepEnd(stepOf('laki_bot_run', { cmd: 'x' }, 'c', known), { failed: false, text: '{"exit":3,"out":"no"}', at: 9 }, known).f?.exit, 3)
  assert.deepEqual(stepRows(line(diff), view({ workspaces: [], projects: [] })), ['Changes: +120 −8 in 5 files'], 'one Recording mode hides has no name')
  assert.ok(!all(line(diff), view({ workspaces: [{ id: 'w1', name: `try ${key}` }] })).includes(key))
  assert.ok(stepWords(line(diff), view({ workspaces: [{ id: 'w1', name: `${'a'.repeat(58)}🛠🛠🛠` }] })).endsWith(`${'a'.repeat(58)}🛠…`))
})

test('U169: why a call failed, by its error\'s shape', () => {
  const is = (e: unknown) => whyOf(e)
  assert.deepEqual(['The user said no.', 'no workspace w9', 'ENOENT: a', 'timed out after 5 s', 'its rate limit', 'Ops spent $61.00 of its $60 a month: more next month, or raise Spend a month in its Settings', 'the AI is busy', 'boom', { message: 'not found' }, undefined].map(is), ['refused', 'notFound', 'notFound', 'timeout', 'limit', 'limit', 'busy', 'error', 'notFound', 'error'])
})

test('U169: a result\'s ids: from MCP\'s blocks, a string, JSON in JSON; a step is 2 KB at most', () => {
  assert.deepEqual(idsIn(resultText([{ type: 'text', text: '{"id":"w12","agent_tab":"t3","name":"x"}' }])), ['w12', 't3'])
  assert.deepEqual(idsIn(resultText({ content: [{ type: 'text', text: JSON.stringify({ r: '{"batch":"b1"}' }) }] })), ['b1'])
  assert.deepEqual(idsIn(resultText('sent')), [])
  const to = (n: number, out = false): StepTo => ({ kind: 'tab', ws: 'w'.repeat(200) + n, tab: 't'.repeat(200) + n, at: n, ...(out && { out: { how: 'done' as const, at: 1 } }) })
  const s = fit({ key: 'message', call: 'c', f: { preset: 'claude' }, to: [...Array(TO_MAX + 2).keys()].map(n => to(n, n === 3)) })
  assert.ok(JSON.stringify(s).length <= STEP_MAX && s.to!.length + s.more! === TO_MAX + 2 && !s.to!.some(d => d.at === 3) && !s.f, JSON.stringify(s).slice(0, 200))
  assert.ok(stepRows(line(s), view()).includes(`${s.more} more not listed`))
})

test('U169: a finished run: how long, how many, how many failed; none of its ends known: its count alone', () => {
  const list = [...Array(12).keys()].map(i => ({ at: 60_000 * i, step: { key: 'diff', call: `${i}`, end: 60_000 * i + 1000, how: i === 4 ? ('failed' as const) : ('ok' as const) } }))
  assert.deepEqual(groupWork(list), { ms: 661_000, steps: 12, failed: 1 })
  assert.equal(workWords(groupWork(list)), 'Worked 11 min · 12 steps')
  assert.equal(workWords(groupWork(list.map(m => ({ at: m.at })))), '12 steps')
})

test('U169: who a step gave work to: live from the view, then as it ended; a bot, a batch, a run', () => {
  const tab = (o: object = {}) => ({ id: 't1', workspace: 'w1', name: 'claude', kind: 'agent' as const, status: 'running' as const, runAt: 7, ...o })
  const d: StepTo = { kind: 'tab', ws: 'w1', tab: 't1', at: 5 }
  const say = (x: StepTo, v = view()) => { const l = delegateLine(x, v); return [l.name, l.state, l.says, l.more.join(' · ')] }
  assert.deepEqual(say(d, view({ tabs: [tab()] })), ['fix-cart / claude', 'work', 'working', 'PR #26'])
  assert.equal(delegateLine(d, view({ tabs: [tab()] })).live, 7)
  assert.deepEqual(say(d, view({ tabs: [tab({ status: 'waiting' })] }))[2], 'asks you')
  assert.deepEqual(say(d, view({ tabs: [tab({ status: 'idle', follows: [{ id: 'f', bot: 'b1', name: 'B', state: 'queued', at: 1 }] })] }))[2], 'its message waits')
  assert.deepEqual(say(d)[2], 'not known', 'its tab gone, no end heard')
  const done: StepTo = { ...d, out: { how: 'done', at: 365_005, files: 5, add: 120, del: 8, pr: 42, check: 'passed' } }
  assert.deepEqual(say(done, view({ tabs: [tab()] })), ['fix-cart / claude', 'done', 'done', '+120 −8 in 5 files · PR #42 · Done check passed'], 'at work again since: this step\'s end stays')
  assert.equal(delegateLine(done, view()).took, 365_000)
  assert.deepEqual((['failed', 'stopped', 'gone', 'unknown'] as const).map(how => say({ ...d, out: { how, at: 9 } })[2]), ['failed', 'stopped', 'no longer there', 'not known'])
  const bots = [{ id: 'b2', name: 'Tester', state: 'working' as const, batches: [{ id: 'x1', title: 'Split it', status: 'running' as const }] }] as never as StepView['bots']
  assert.deepEqual([say({ kind: 'bot', bot: 'b2', at: 1 }, view({ bots })), say({ kind: 'batch', id: 'x1', at: 1 }, view({ bots })), say({ kind: 'flow', id: 'r1', ws: 'w1', at: 1 }, view({ flows: [{ id: 'r1', status: 'running' }] }))].map(x => x.slice(0, 3)), [['Tester', 'work', 'working'], ['Split it', 'work', 'working'], ['A workflow in fix-cart', 'work', 'working']])
  assert.deepEqual(say({ kind: 'bot', bot: 'gone', at: 1 }).slice(0, 3), ['Another bot', 'unknown', 'not known'])
})

test('F284: what a step did: a command by its description, a file by its name, never a path, an address, a secret or the command; nothing for any other tool, nor with the setting off', () => {
  const on: StepState = { ...none, clean: redact }
  const rows = (name: string, args: object, st = on) => stepRows(line(stepOf(name, args, 'c', st)), view())
  assert.deepEqual(rows('Bash', { command: 'npm test -- --token x', description: 'Run the tests\nof the PR' }), ['Ran: Run the tests of the PR', '1 more field isn’t shown'])
  assert.deepEqual(rows('Read', { file_path: '/Users/ann/private/notes.md', limit: 5 }), ['Read: notes.md', '1 more field isn’t shown'])
  assert.deepEqual(rows('Edit', { file_path: 'C:\\work\\a b.ts' }), ['Edited: a b.ts'])
  assert.deepEqual(rows('Bash', { description: 'Copy /etc/hosts, then ~/.ssh/ and "src/app.ts" from https://evil.example/x?k=1' }), ['Ran: Copy hosts, then .ssh and app.ts" from …'])
  assert.deepEqual(rows('Bash', { description: `Push with ${key}`, command: 'x' }), ['2 fields aren’t shown'], 'a secret: nothing of it')
  assert.deepEqual(rows('Read', { file_path: `/tmp/${key}/a.txt` }), ['1 field isn’t shown'], 'in its folder: nothing either')
  for (const [tool, args] of [['Grep', { pattern: 'x', description: 'Look' }], ['laki_bot_run', { command: 'ls', description: 'List' }], ['mcp__x__Bash', { description: 'Hm' }]] as const) assert.ok(!stepOf(tool, args, 'c', on).say, tool)
  assert.deepEqual(rows('Bash', { command: 'x', description: 'Run the tests' }, none), ['2 fields aren’t shown'], 'the setting off')
  const long = stepOf('Bash', { description: 'word '.repeat(60) }, 'c', on).say!
  assert.deepEqual([long.length, long.at(-1)], [100, '…'])
})

test('F284: a bot’s chat as a far client gets it: a tool line is its tool’s name; its words, Laki’s own lines and Laki AI’s chat as they are', () => {
  const step = stepOf('Bash', { command: 'ls', description: 'List' }, 'c', { ...none, clean: redact })
  const chat = [{ role: 'user', text: 'go on', at: 1 }, { role: 'tool', text: 'Bash {"command":"ls"}', at: 2, step }, { role: 'tool', text: '[Laki] Tools\n- x', at: 3, laki: true }] as never
  const far = farEvent({ ev: 'ai', of: 'bot:b1', chat, delta: { was: 1, drop: 0, from: 1, cut: 0, add: chat } }) as { chat: object[]; delta: { add: object[] } }
  const { say: _, ...rest } = step
  assert.deepEqual(far.chat, [chat[0], { role: 'tool', text: 'Bash', at: 2, step: rest }, chat[2]])
  assert.deepEqual(far.delta.add, far.chat)
  assert.deepEqual(farAnswer('botChats', { id: 'b1', thread: 't' }, { chat, title: 'x' }), { chat: far.chat, title: 'x' }, 'its previous chats too')
  const own = { ev: 'ai', of: '', chat }
  assert.equal(farEvent(own), own)
})
