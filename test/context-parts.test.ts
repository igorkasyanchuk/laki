// What fills a claude tab's context (daemon/contextParts.ts partsOf): /context's own figures when the chat ran it since
// its last compact, else estimates from its transcript scaled to what the meter says is in use
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contextSaid, partsOf } from '../src/daemon/contextParts.ts'

const line = (o: object) => JSON.stringify(o)
const user = (content: unknown, more = {}) => line({ type: 'user', message: { role: 'user', content }, ...more })
const said = (content: unknown, usage?: object) => line({ type: 'assistant', message: { role: 'assistant', content, ...(usage && { usage }) } })

test("context parts: estimates from the chat since its last compact, scaled to the tokens in use; a picture's, a skill's", () => {
  const lines = [
    user('old chat before the compact '.repeat(500)),
    line({ type: 'system', subtype: 'compact_boundary' }),
    user('fix the cart'),
    said([{ type: 'text', text: 'Looking.' }], { input_tokens: 10, cache_creation_input_tokens: 15000, cache_read_input_tokens: 3 }),
    said([{ type: 'tool_use', id: 's1', name: 'Skill', input: { skill: 'review' } }]),
    user([{ type: 'tool_result', tool_use_id: 's1', content: 'Launching skill: review' }]),
    user([{ type: 'text', text: `Base directory for this skill: /x\n${'rules '.repeat(2000)}` }]),
    user([{ type: 'image', source: { type: 'base64', data: 'AAAA' } }, { type: 'text', text: 'this screen' }]),
    said([{ type: 'text', text: 'done '.repeat(4000) }]),
  ]
  const p = partsOf(lines, 40000, 200000)
  assert.equal(p.est, true)
  const by = Object.fromEntries(p.parts.map(x => [x.name, x.tokens]))
  assert.equal(by['System prompt and tools'], 15013 - 3) // the first answer's input, less your first message (12 chars / 4)
  assert.equal(by.Attachments, 1600)
  assert.ok(by.Skills > 2000 && by.Skills < by.Conversation, JSON.stringify(by))
  assert.equal(p.parts.reduce((n, x) => n + x.tokens, 0), 40000, 'the parts add up to what is in use')
})

test("context parts: /context's own figures when the chat ran it after its last compact, Free left to the bar", () => {
  const out = '<local-command-stdout>\x1b[1mContext Usage\x1b[22m\n ⛁ ⛀   claude-opus · 68k/200k tokens (34%)\n ⛁ System prompt: 2.9k tokens (1.5%)\n ⛁ System tools: 11.4k tokens (5.7%)\n ⛁ MCP tools: 5,200 tokens (2.6%)\n ⛁ Messages: 47.6k tokens (23.8%)\n ⛶ Free space: 132k (66.0%)\n</local-command-stdout>'
  assert.deepEqual(contextSaid(out).map(x => x.name), ['System prompt', 'System tools', 'MCP tools', 'Messages', 'Free space'])
  const p = partsOf([user('hi'), said([{ type: 'text', text: 'hello' }], { input_tokens: 9000 }), user(out, { timestamp: '2026-12-18T10:42:00Z' })], 68000, 200000)
  assert.deepEqual([p.est, p.at, p.parts.map(x => [x.name, x.tokens])], [false, '2026-12-18T10:42:00Z', [['System prompt', 2900], ['System tools', 11400], ['MCP tools', 5200], ['Messages', 47600]]])
  // a compact after it: estimates again
  assert.equal(partsOf([user(out), line({ type: 'system', subtype: 'compact_boundary' }), user('go on')], 5000, 200000).est, true)
})
