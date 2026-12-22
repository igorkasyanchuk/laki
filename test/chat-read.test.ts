// F39: a laki_show call in a chat as the Reader's card has it (share.ts showOf, showEnds): its title, its files, your answer,
// read a chunk at a time as a transcript grows
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readersOld } from '../src/daemon/meters.ts'
import { stepOut, trimmed } from '../src/daemon/stepOut.ts'
import { chatOf, type Said, sansThoughts, showOf } from '../src/daemon/share.ts'

const call = (id: string, input: object, name = 'mcp__laki__laki_show') => JSON.stringify({ type: 'assistant', timestamp: '2026-12-17T10:00:00Z', message: { id: `m${id}`, content: [{ type: 'tool_use', id, name, input }] } })
const result = (id: string, r: unknown, error = false) => JSON.stringify({ type: 'user', timestamp: '2026-12-17T10:01:00Z', message: { content: [{ type: 'tool_result', tool_use_id: id, content: [{ type: 'text', text: typeof r === 'string' ? r : JSON.stringify(r, null, 2) }], ...(error && { is_error: true }) }] } })
const read = (...lines: string[]) => chatOf('claude', lines.join('\n'))
const shown = (said: Said[]) => said.flatMap(x => x.shown ?? [])

test('F39: what it showed, and your answer: a choice, a form, a live page, closed, out of time', () => {
  const said = read(
    call('a', { title: 'Which blue?', files: ['shots/navy.png', 'shots/sky.png'], choices: ['Navy', 'Sky'] }), result('a', { id: '1a2b3c4d', choice: 'Sky' }),
    call('b', { title: 'Where to?', form: {} }), result('b', { id: 'b', values: { env: 'staging', copies: 2, key: 'sk-ant-api03-fakefakefakefakefakefakefakefake' } }),
    call('c', { html: '<p>' }), result('c', { id: 'c', value: { pick: [1, 2] } }),
    call('d', { title: 'Keep it?', choices: ['Yes'] }), result('d', { id: 'd', closed: true }),
    call('e', { title: 'Still there?', choices: ['Yes'] }), result('e', { id: 'e', timedOut: true }),
    call('f', { files: ['report.html'] }), result('f', { id: 'f', shown: true, mode: 'modal' }),
  )
  assert.equal(said.length, 1, 'one run of calls')
  const l = shown(said)
  assert.deepEqual(l[0], { title: 'Which blue?', files: ['shots/navy.png', 'shots/sky.png'], id: '1a2b3c4d', answer: 'Sky' })
  assert.match(l[1].answer!, /^env: staging, copies: 2, key: /)
  assert.doesNotMatch(l[1].answer!, /fakefake/, 'a secret masked')
  assert.deepEqual([l[2].title, l[2].answer], ['A window', '{"pick":[1,2]}'])
  assert.deepEqual([l[3].end, l[3].answer, l[4].end], ['closed', undefined, 'timedOut'])
  assert.deepEqual([l[5].title, l[5].end, l[5].answer, l[5].id], ['report.html', undefined, undefined, 'f'])
})
test('F39: nothing opened (several files match, refused, words for an answer): no card; a chat read in pieces; codex’s', () => {
  const l = shown(read(call('a', { files: ['cart'] }), result('a', { shown: false, ask: '2 files match', candidates: [] }), call('b', { files: ['.env'] }), result('b', 'not shown: an .env', true), call('c', {}), result('c', 'what should it show?')))
  assert.deepEqual(l.map(s => s.end), ['none', 'none', 'none'])
  // A46: one changed in place, or closed by its agent: its first call's card has it; one that brought an answer says it
  const live = shown(read(call('a', { title: 'Build', body: '10%' }), result('a', { id: 'q', shown: true }), call('b', { id: 'q', body: '20%' }), result('b', { id: 'q', shown: true, updated: true }), call('c', { id: 'q', title: 'Ship?', choices: ['Ship'] }), result('c', { id: 'q', choice: 'Ship' }), call('d', { id: 'q', close: true }), result('d', { id: 'q', closed: true })))
  assert.deepEqual(live.map(s => [s.title, s.answer, s.end]), [['Build', undefined, undefined], ['A window', undefined, 'none'], ['Ship?', 'Ship', undefined], ['A window', undefined, 'none']])
  const said = chatOf('claude', call('a', { title: 'Later', choices: ['A'] }))
  assert.deepEqual(shown(said), [{ title: 'Later', files: [] }], 'it waits')
  chatOf('claude', [call('x', { command: 'ls' }, 'Bash'), result('x', 'a b'), result('a', { id: 'z', choice: 'A' })].join('\n'), said)
  assert.equal(shown(said)[0].answer, 'A')
  const item = (payload: object) => JSON.stringify({ type: 'response_item', payload })
  const codex = chatOf('codex', [item({ type: 'function_call', name: 'mcp__laki__laki_show', call_id: 'q', arguments: JSON.stringify({ title: 'From codex', files: ['a.png'] }) }), item({ type: 'function_call_output', call_id: 'q', output: JSON.stringify({ id: 'q1', choice: 'Ship' }) })].join('\n'), [], undefined, new Map())
  assert.deepEqual(shown(codex), [{ title: 'From codex', files: ['a.png'], id: 'q1', answer: 'Ship' }])
  assert.deepEqual(shown(read(call('a', { title: 'x' }, 'mcp__other__laki_show_all'))), [], 'another server’s tool')
})
test('F39: hostile input: hidden characters, a wall of words, not strings; runs with a thought between keep both cards', () => {
  const s = showOf({ title: `a‮b\n${'x'.repeat(500)}`, files: [1, null, ' ', ...Array(30).fill('../../etc/passwd')] })
  assert.ok(s.title.length <= 80 && !/[‮\n]/.test(s.title))
  assert.equal(s.files.length, 12)
  assert.deepEqual(showOf(undefined), { title: 'A window', files: [] })
  const said: Said[] = [{ who: 'tool', text: 'a', shown: [{ title: '1', files: [] }] }, { who: 'think', text: 'hm' }, { who: 'tool', text: 'b', shown: [{ title: '2', files: [] }] }]
  assert.deepEqual(sansThoughts(said).map(x => x.shown?.map(s => s.title)), [['1', '2']])
})

// C31: each step of a run has its call's id for the Reader (think) and which failed; its output from the chat's file
test('C31: a run\'s ids and failed lines, for the Reader alone; a step\'s output by its id: claude\'s, codex\'s, pi\'s', () => {
  const FAKE = 'sk-ant-' + 'fake0'.repeat(8)
  const use = (id: string, name: string, input: object) => ({ type: 'tool_use', id, name, input })
  const claude = [
    { type: 'assistant', message: { content: [use('t1', 'Bash', { command: 'npm test' }), use('t2', 'Read', { file_path: 'a.ts' })] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1', is_error: true, content: `exit 1\n\x1b[31mkey ${FAKE}\x1b[0m` }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't2', content: [{ type: 'text', text: 'one' }, { type: 'image', source: {} }] }] } },
    { type: 'assistant', message: { content: [use('t3', 'Bash', { command: 'sleep 9' })] } },
  ].map(x => JSON.stringify(x)).join('\n')
  const said = chatOf('claude', claude, [], undefined, new Map(), true)
  assert.deepEqual(said, [{ who: 'tool', text: 'Bash: npm test\nRead: a.ts\nBash: sleep 9', ids: ['t1', 't2', 't3'], fail: 1, bad: [0] }])
  assert.deepEqual(sansThoughts(said), [{ who: 'tool', text: 'Bash: npm test\nRead: a.ts\nBash: sleep 9', fail: 1 }])
  assert.equal(chatOf('claude', claude)[0].ids, undefined, 'a shared chat has none')
  const failed = stepOut('claude', claude, 't1')!
  assert.equal(failed.failed, true)
  assert.match(failed.text, /^exit 1\nkey /)
  assert.ok(!failed.text.includes(FAKE) && !failed.text.includes('\x1b'), failed.text)
  assert.deepEqual(stepOut('claude', claude, 't2'), { text: 'one\n[an image]' })
  assert.equal(stepOut('claude', claude, 't3'), undefined, 'still running')
  const codex = [
    { type: 'response_item', payload: { type: 'function_call', name: 'shell', call_id: 'c1', arguments: JSON.stringify({ command: ['ls'] }) } },
    { type: 'response_item', payload: { type: 'function_call_output', call_id: 'c1', output: JSON.stringify({ output: 'a.ts\nb.ts\n', metadata: { exit_code: 0 } }) } },
    { type: 'response_item', payload: { type: 'custom_tool_call_output', call_id: 'c2', output: 'Done!' } },
  ].map(x => JSON.stringify(x)).join('\n')
  assert.deepEqual(chatOf('codex', codex, [], undefined, new Map(), true)[0].ids, ['c1'])
  assert.deepEqual([stepOut('codex', codex, 'c1'), stepOut('codex', codex, 'c2')], [{ text: 'a.ts\nb.ts' }, { text: 'Done!' }])
  const pi = JSON.stringify({ type: 'message', message: { role: 'toolResult', toolCallId: 'p1', isError: true, content: [{ type: 'text', text: 'no such file' }] } })
  assert.deepEqual(stepOut('pi', pi, 'p1'), { text: 'no such file', failed: true })
  assert.equal(stepOut('claude', `not json t9\n${JSON.stringify({ type: 'user', message: { content: 'says t9' } })}`, 't9'), undefined, 'only a result')
})
test('C31: a long output: its start and its end, the middle left out and counted; long lines cut', () => {
  const r = trimmed(Array.from({ length: 1000 }, (_, i) => `line ${i}`).join('\n'), false)
  assert.deepEqual([r.cut, r.text.split('\n').length, r.text.split('\n')[100], r.text.split('\n').at(-1)], [800, 201, '… 800 lines left out …', 'line 999'])
  const wide = trimmed(Array.from({ length: 30 }, () => 'x'.repeat(5000)).join('\n'), false)
  assert.ok(Buffer.byteLength(wide.text) <= 21 << 10 && wide.cut! > 0, `${Buffer.byteLength(wide.text)} bytes`)
  assert.deepEqual(trimmed('', false), { text: '' })
})

test('R138: past 8 parsed chats the one read longest ago goes; one at rest after 10 minutes; never one with what its file cannot give back', () => {
  const at = Date.now()
  const r = (min: number, o: object = {}) => ({ at: at - min * 60_000, calls: new Map(), said: [] as Said[], ...o })
  const nine = new Map(Array.from({ length: 9 }, (_, i) => [`t${i}`, r(9 - i)] as const))
  assert.deepEqual(readersOld(nine, at, () => true), ['t0'])
  assert.deepEqual(readersOld(new Map([...nine].slice(1)), at, () => true), [])
  const some = new Map([['rest', r(11)], ['works', r(11)], ['shows', r(11, { said: [{ who: 'tool', text: 'x', shown: [{ id: 's' }] }] })], ['past', r(11, { past: [] })], ['mcp', r(11, { calls: new Map([['c', {}]]) })], ['new', r(9)]])
  assert.deepEqual(readersOld(some, at, id => id !== 'works'), ['rest'])
})
