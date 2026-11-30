import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { exciseClaudeJsonl, heavyOf, STUB } from '../src/daemon/excise.ts'

// a Claude Code chat: a user prompt, two tool calls (a big Read, a small Bash), their results, a reply, a line that isn't JSON
const OLD = 'old-session'
const big = 'x'.repeat(50_000)
const lines = [
  { type: 'user', uuid: 'u1', parentUuid: null, sessionId: OLD, message: { role: 'user', content: 'read it' } },
  { type: 'assistant', uuid: 'a1', parentUuid: 'u1', sessionId: OLD, message: { role: 'assistant', content: [{ type: 'tool_use', id: 'toolu_big', name: 'Read', input: { file_path: '/repo/big.log' } }, { type: 'tool_use', id: 'toolu_small', name: 'Bash', input: { command: 'ls' } }] } },
  { type: 'user', uuid: 'u2', parentUuid: 'a1', sessionId: OLD, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_big', content: big }] }, toolUseResult: { file: { content: big } } },
  { type: 'user', uuid: 'u3', parentUuid: 'u2', sessionId: OLD, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_small', content: 'a\nb' }] }, toolUseResult: { stdout: 'a\nb' } },
  { type: 'assistant', uuid: 'a2', parentUuid: 'u3', sessionId: OLD, message: { role: 'assistant', content: [{ type: 'text', text: 'done' }] } },
]
const sample = () => {
  const dir = mkdtempSync(join(tmpdir(), 'laki-excise-'))
  const src = join(dir, `${OLD}.jsonl`)
  writeFileSync(src, `${lines.map(l => JSON.stringify(l)).join('\n')}\nnot json\n`)
  return { dir, src }
}

test('Context Surgery: a fork without the picked tool output, the chat itself as it was', async t => {
  const { dir, src } = sample()
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const before = readFileSync(src)
  const r = await exciseClaudeJsonl(src, new Set(['toolu_big']), 'new-session')
  assert.equal(r.path, join(dir, 'new-session.jsonl'))
  assert.deepEqual(readFileSync(src), before, 'the original is never written')
  assert.equal(statSync(r.path).mode & 0o777, 0o600)
  assert.equal(r.trimmed, 1)
  assert.ok(r.removed > 99_000 && statSync(r.path).size < 2_000, `the two copies of the output went: ${r.removed}`)
  const out = readFileSync(r.path, 'utf8').trimEnd().split('\n')
  assert.equal(out.at(-1), 'not json', 'a line that is not JSON stays as it is')
  const js = out.slice(0, -1).map(l => JSON.parse(l))
  assert.deepEqual(js.map(j => [j.uuid, j.parentUuid]), lines.map(l => [l.uuid, l.parentUuid]), 'the tree is the same')
  assert.ok(js.every(j => j.sessionId === 'new-session'))
  assert.equal(js[2].message.content[0].content, STUB(Buffer.byteLength(JSON.stringify(big))))
  assert.match(js[2].toolUseResult, /^\[Trimmed by Laki Context Surgery: \d+ bytes removed\]$/)
  assert.deepEqual(js[3], { ...lines[3], sessionId: 'new-session' }, 'one not picked is as it was')
  await assert.rejects(exciseClaudeJsonl(src, new Set(['toolu_big']), 'new-session'), /EEXIST/, 'never over a file that is there')
  await assert.rejects(exciseClaudeJsonl(src, new Set(['toolu_big']), '../x'), /never a path/)
})

test("Context Surgery's list: tool outputs of 2 KB and up, biggest first, with what they were called on", async t => {
  const { dir, src } = sample()
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const h = await heavyOf(src)
  assert.deepEqual(h, [{ id: 'toolu_big', tool: 'Read', what: '/repo/big.log', bytes: Buffer.byteLength(JSON.stringify(big)) }])
})
