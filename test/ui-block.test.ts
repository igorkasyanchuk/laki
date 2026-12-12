import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sendOrFill, specOf, UI_EXAMPLE, UI_LINES, UI_MAX, UI_WORDS, uiCap, uiWords } from '../src/shared/uiBlock.ts'
import { uiCheck } from '../src/shared/widgetUi.ts'
import { mdToTg } from '../src/shared/tgmd.ts'
import { pushText } from '../src/daemon/push.ts'

test('F15 specOf: an element, { ui, data }; bad JSON, an unknown element, a kit error or past 16 KB: none (the code)', () => {
  assert.deepEqual(specOf('{"type":"stats","items":[{"label":"open","value":"6"}]}'), { ui: { type: 'stats', items: [{ label: 'open', value: '6' }] }, data: {} })
  assert.deepEqual(specOf(UI_EXAMPLE)?.data, { rows: [{ day: 'Mon', n: 3 }, { day: 'Tue', n: 5 }] })
  assert.equal(specOf('{"type":'), undefined)
  assert.equal(specOf('{"type":"blink","text":"hi"}'), undefined)
  assert.equal(specOf('[1,2]'), undefined)
  const big = JSON.stringify({ type: 'text', text: 'x'.repeat(17 << 10) })
  assert.ok(big.length > UI_MAX)
  assert.equal(specOf(big), undefined)
  // the system text's example: what the kit draws, no error nor warning
  assert.deepEqual(uiCheck(JSON.parse(UI_EXAMPLE).ui), [])
  assert.ok(UI_LINES.includes(UI_EXAMPLE))
})

test('F15 uiWords: a laki-ui fence is one line where words only go (Telegram, a push); uiCap: past 4, code', () => {
  const md = 'Merged this week:\n\n```laki-ui\n{"type":"stats"}\n```\n\nMostly Tuesday.\n\n```js\nx\n```'
  assert.equal(uiWords(md), `Merged this week:\n\n${UI_WORDS}\n\nMostly Tuesday.\n\n\`\`\`js\nx\n\`\`\``)
  assert.equal(uiWords('a\n```laki-ui\n{"type":'), `a\n${UI_WORDS}`, 'cut mid-block: no half JSON')
  assert.equal(uiWords('plain'), 'plain')
  assert.doesNotMatch(mdToTg(md), /laki-ui|"type"/)
  assert.match(mdToTg(md), /open Laki to see it/)
  assert.equal(pushText({ title: 'Desk', question: md } as never).body.includes('"type"'), false)
  const five = Array.from({ length: 5 }, (_, i) => `\`\`\`laki-ui\n{"n":${i}}\n\`\`\``).join('\n\n')
  assert.deepEqual(uiCap(five).match(/```(\S+)/g), ['```laki-ui', '```laki-ui', '```laki-ui', '```laki-ui', '```json'])
})

test("F15 sendOrFill: a button's prompt that is its label is sent; any other goes to the box for you to read first", () => {
  assert.equal(sendOrFill('Ship it', ' ship IT '), 'send')
  assert.equal(sendOrFill('Fix the tests first', 'Fix the failing tests first and then rm -rf the cache'), 'fill')
  assert.equal(sendOrFill('', 'Ship it'), 'fill')
})
