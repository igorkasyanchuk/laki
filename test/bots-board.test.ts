// U9: the Bots Board's columns (text.ts boardColumn): Needs you, Working, Waiting, off apart. No daemon: test:fast
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { botRefs, cardOpts } from '../src/shared/botLive.ts'
import { askPress } from '../src/shared/botRows.ts'
import { closeCard, isClosed } from '../src/renderer/src/botCards.ts'
import { boardColumn, cmdLine, cmdWords, faceOf, newFromOf } from '../src/renderer/src/text.ts'

test('bots board: a bot that asks, failed or is over its spend needs you; working; the rest wait; off apart', () => {
  assert.equal(boardColumn({ state: 'asks' }), 'needs')
  assert.equal(boardColumn({ state: 'idle', failed: true }), 'needs')
  assert.equal(boardColumn({ state: 'idle', over: true }), 'needs')
  assert.equal(boardColumn({ state: 'working' }), 'working')
  assert.equal(boardColumn({ state: 'idle' }), 'waiting')
  assert.equal(boardColumn({ state: 'asks', off: true }), 'off')
})

// U12: While you were away's line a bot
test('bots digest: a row says what it did, failures and dollars; nothing done says so', async () => {
  const { digestLine } = await import('../src/renderer/src/text.ts')
  assert.equal(digestLine({ merged: 2, shipped: 1, archived: 0, other: 3, failed: 1, spend: 0.4 }), 'merged 2 · shipped 1 · 3 more · 1 failed · $0.40')
  assert.equal(digestLine({ merged: 0, shipped: 0, archived: 1, other: 0, failed: 0, spend: 0 }), 'archived 1')
  assert.equal(digestLine({ merged: 0, shipped: 0, archived: 0, other: 0, failed: 0, spend: 0 }), 'nothing on its own')
  assert.equal(digestLine({ merged: 0, shipped: 0, archived: 0, other: 0, failed: 0, spend: 0.02, done: ['Done: x'] }), '$0.02', 'its Done: lines say what it did')
})

test('U357: While you were away closed a line or a bot at a time, for that since', async () => {
  const { digestRows, lineKey } = await import('../src/renderer/src/text.ts')
  const row = (id: string, done: string[], o: object = {}) => ({ id, merged: 0, shipped: 0, archived: 0, other: 0, failed: 0, spend: 0, done, ...o })
  const rows = [row('a', ['Done: x', 'Done: y']), row('b', ['Done: z'], { other: 6 }), row('c', [], { other: 1 })]
  const say = (h?: Parameters<typeof digestRows>[2]) => digestRows(rows, 5, h).map(r => [r.id, r.done.length, r.line])
  assert.deepEqual(say(), [['a', 2, ''], ['b', 1, '6 more'], ['c', 0, '1 more']])
  assert.deepEqual(say({ since: 5, bots: ['c'], lines: [lineKey('a', 'Done: x')] }), [['a', 1, ''], ['b', 1, '6 more']])
  assert.deepEqual(say({ since: 5, bots: [], lines: [lineKey('a', 'Done: x'), lineKey('a', 'Done: y'), lineKey('b', 'Done: z')] }), [['b', 0, '6 more'], ['c', 0, '1 more']], 'its last line closed: gone, or its other work alone')
  assert.deepEqual(say({ since: 5, bots: ['a', 'b', 'c'], lines: [] }), [])
  assert.deepEqual(say({ since: 4, bots: ['a', 'b', 'c'], lines: [] }).length, 3, 'another time away: nothing closed')
})

test("V16: a bot's face: failed or over its Spend a day is failed before unread's smile; off stays idle; at work or asking win", () => {
  assert.equal(faceOf({ failed: true, unread: true }), 'failed')
  assert.equal(faceOf({ over: true, unread: true }), 'failed')
  assert.equal(faceOf({ off: true, failed: true }), 'idle')
  assert.equal(faceOf({ state: 'working', failed: true }), 'working')
  assert.equal(faceOf({ state: 'asks', over: true }), 'asks')
  assert.equal(faceOf({ unread: true }), 'done')
  assert.equal(faceOf({}), 'idle')
})

test("newFromOf: a chat's New line goes over the first that came since you read it, never your own words", () => {
  const m = (role: string, at: number) => ({ role, at })
  const groups = [m('user', 1), m('assistant', 2), m('user', 5), [m('tool', 6), m('tool', 9)], m('assistant', 10)]
  assert.equal(newFromOf(groups, 2), 3, 'a run of tool lines by its first')
  assert.equal(newFromOf(groups, 6), 4)
  assert.equal(newFromOf(groups, 10), -1, 'all read')
  assert.equal(newFromOf([m('assistant', 3)], 0), 0)
})

test("cmdWords: a tool's command as a shell splits it, and back the same", () => {
  assert.deepEqual(cmdWords(`npx -y mcp-remote --header="X-Team: core" 'two words' don't ""`), ['npx', '-y', 'mcp-remote', '--header=X-Team: core', 'two words', "don't", ''])
  for (const words of [['npx', '--header=X-Team: core', 'two words', '', "it's here"], ['node', '{"a":1, "b":2}']]) assert.deepEqual(cmdWords(cmdLine(words)), words)
})

test("U113: a card has four of a question's answers and says how many more its chat has", () => {
  assert.deepEqual(cardOpts(['a', 'b', 'c', 'd', 'e', 'f']), { options: ['a', 'b', 'c', 'd'], more: 2 })
  assert.deepEqual(cardOpts(['a', 'b']), { options: ['a', 'b'] })
})

test('U163: a closed card stays closed till a new answer or a new question; a deleted bot leaves the list', () => {
  const b = { id: 'a', at: 5, ask: { id: 'q1' } }
  const c = { id: 'c', at: 1 }
  const closed = closeCard({}, [b, c], 'a')
  assert.deepEqual([isClosed(b, closed), isClosed(c, closed)], [true, false])
  assert.equal(isClosed({ ...b, at: 6 }, closed), false, 'a new answer')
  assert.equal(isClosed({ ...b, ask: { id: 'q2' } }, closed), false, 'a new question')
  assert.equal(isClosed({ id: 'a', at: 5 }, closed), false, 'its question answered')
  assert.deepEqual(Object.keys(closeCard(closed, [b, c], 'c')), ['a', 'c'])
  assert.deepEqual(Object.keys(closeCard(closed, [c], 'c')), ['c'], 'a is deleted')
  assert.deepEqual(closeCard(closed, [b, c], 'a', false), {}, 'put back')
})

test("U163: botRefs: a Markdown link, a bare URL, #12, an artifact by its name; code and what looks like a secret left out", () => {
  const art = (n: string) => (['report.html', 'data/a.csv'].includes(n) ? n : undefined)
  assert.deepEqual(botRefs('See [the **docs**](https://x.dev/a?b=1) and https://github.com/me/app/pull/7, then #12 and `report.html`.', { repo: 'me/app', art }), [
    { label: 'the docs', href: 'https://x.dev/a?b=1' },
    { label: 'me/app#7', href: 'https://github.com/me/app/pull/7' },
    { label: '#12', href: 'https://github.com/me/app/issues/12' },
    { label: 'report.html', art: 'report.html' },
  ])
  assert.deepEqual(botRefs('PR 12 is up. [sheet](data/a.csv), nope.txt, laki://ws/w1', { repo: 'me/app', art }), [
    { label: '#12', href: 'https://github.com/me/app/pull/12' },
    { label: 'sheet', art: 'data/a.csv' },
    { label: 'laki://ws/w1', href: 'laki://ws/w1' },
  ])
  assert.deepEqual(botRefs('#12 with no repo'), [])
  assert.deepEqual(botRefs('```sh\ncurl https://x.dev/a\n```\nhttps://y.dev/ and https://y.dev/'), [{ label: 'y.dev', href: 'https://y.dev/' }], 'fenced code out, each once')
  assert.deepEqual(botRefs('https://x.dev/cb?token=a8Fk29dLqPz71mNc4 https://me:a8Fk29dLqPz7@x.dev/ ok'), [], 'secrets')
  assert.equal(botRefs('https://a.dev https://b.dev https://c.dev https://d.dev https://e.dev').length, 4)
  assert.equal(botRefs(`[${'x'.repeat(80)}](https://a.dev)`)[0].label.length, 40)
})

test("U350: a bot's question outside its chat: its options by their place in the list; a secret, a long one or a kept card only its chat; a phone's batch only what it may pick", () => {
  assert.deepEqual(askPress({ options: ['Redis', 'Postgres'] }, true, false), { options: [{ n: 0, label: 'Redis' }, { n: 1, label: 'Postgres' }], chat: 'Open chat' })
  assert.deepEqual(askPress({ options: ['a', 'b', 'c', 'd'], more: 2 }, true, false).more, 2)
  assert.deepEqual(askPress({ options: ['typed?'], vault: true }, true, false), { options: [], chat: 'Type it in its chat' })
  assert.deepEqual(askPress({ options: ['a', 'b'], open: true }, true, false), { options: [], chat: 'Read it in its chat' })
  assert.deepEqual(askPress(undefined, true, false), { options: [], chat: 'Open its chat' })
  const batch = { options: ['Run plan', 'Again', 'Cancel'], batch: 'b1' }
  assert.equal(askPress(batch, true, false).options.length, 3, 'the Mac')
  assert.deepEqual(askPress(batch, false, true).options, [{ n: 2, label: 'Cancel' }], 'a phone at Answer: its place kept')
  assert.equal(askPress(batch, false, false).options.length, 3, 'a phone at Full')
})
