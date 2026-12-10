// laki screen --reply (reply.ts): an agent's whole last answer from its chat, however long, where its screen (24 rows)
// shows only its end; a tab with no chat to read: its screen, marked source pty
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

test('laki screen --reply: the whole last answer from its chat, not its screen; no chat: the screen, source pty', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'long' })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  const line = (o: object) => JSON.stringify(o) + '\n'
  const long = Array.from({ length: 200 }, (_, i) => `line ${i + 1} of the answer`).join('\n')
  writeFileSync(
    join(dir, 'reply-s.jsonl'),
    line({ type: 'user', message: { content: 'an old ask' } }) + line({ type: 'assistant', message: { content: [{ type: 'text', text: 'an old answer' }] } }) +
      line({ type: 'user', message: { content: 'write 200 lines' } }) + line({ type: 'assistant', message: { content: [{ type: 'text', text: 'Here they are:' }] } }) +
      line({ type: 'assistant', message: { content: [{ type: 'text', text: long }] } }),
  )
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: 'reply-s' } })
  await until(async () => !!(await rig.rpc('chatRead', { tab: tab.id })).said?.some((x: any) => x.text.includes('line 200 of')), 'its chat read')

  const r = await rig.rpc('screen', { target: ws.id, reply: true })
  assert.equal(r.source, 'transcript')
  assert.equal(r.text, `Here they are:\n\n${long}`, 'every line, only the last answer')
  assert.ok(!(await rig.rpc('screen', { target: ws.id, lines: 30 })).includes('line 1 of the answer'), 'its screen has none of it')
  const cli = await rig.cli('screen', ws.id, '--reply')
  assert.equal(cli.code, 0, cli.err)
  assert.match(cli.out, /^Here they are:\n\nline 1 of the answer\n[\s\S]*\nline 200 of the answer\n?$/)

  // a shell: no chat, its screen
  const sh = await rig.rpc('tabNew', { ws: ws.id, kind: 'shell' })
  await rig.rpc('input', { tab: sh.id, data: 'echo on-its-screen\r' })
  await until(async () => (await rig.rpc('screen', { target: `${ws.id}/${sh.id}` })).includes('on-its-screen'), 'the shell')
  const s = await rig.rpc('screen', { target: `${ws.id}/${sh.id}`, reply: true })
  assert.equal(s.source, 'pty')
  assert.match(s.text, /on-its-screen/)
})
