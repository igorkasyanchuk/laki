// C42: a shared chat longer than one read has its start left out: its Markdown says so at its top. In this process, on a data
// folder of its own, with a read of 400 bytes at most
import assert from 'node:assert/strict'
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const home = mkdtempSync(join(tmpdir(), 'laki-omitted-'))
Object.assign(process.env, { HOME: home, LAKI_HOME: join(home, 'data'), LAKI_SHARE_READ: '400' }) // before the daemon's modules load: never yours
const { tailOf } = await import('../src/daemon/meters.ts')
const { shareMd } = await import('../src/daemon/share.ts')

test('C42: a transcript past one read: the notice on top; a short one, one that grew after it was read whole, and a chat written anew: none', t => {
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const file = join(home, 'chat-1.jsonl')
  const line = (n: number) => `${JSON.stringify({ n, text: 'x'.repeat(60) })}\n`
  const tab = { id: 't', workspace: 'w', kind: 'agent', preset: 'claude', name: 't', resumeId: 'chat-1' } as Parameters<typeof tailOf>[0]
  const share = (): Parameters<typeof tailOf>[1] => ({ file, for: 'chat-1', since: Date.now(), looked: Date.now(), pos: 0 })
  const read = (s: Parameters<typeof tailOf>[1]) => (tailOf(tab, s, () => {}), shareMd('My chat', 'Claude', [{ who: 'you', text: 'hi' }], s.skipped).split('\n\n').slice(0, 2))
  writeFileSync(file, line(1) + line(2))
  const s = share()
  assert.deepEqual(read(s), ['# My chat', '**You**'])
  appendFileSync(file, line(3) + line(4))
  assert.deepEqual(read(s), ['# My chat', '**You**'], 'read on from where it was')
  for (let i = 5; i < 20; i++) appendFileSync(file, line(i))
  const late = share()
  assert.match(read(late)[1], /^\*The earlier part of this chat is not in this share/)
  appendFileSync(file, line(20))
  assert.match(read(late)[1], /earlier part/, 'as long as it is shared')
  writeFileSync(file, line(1))
  assert.deepEqual(read(late), ['# My chat', '**You**'], 'written anew')
})
