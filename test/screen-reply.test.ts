// laki screen --reply (reply.ts): an agent's whole last answer from its chat, however long, where its screen (24 rows)
// shows only its end; a tab with no chat to read: its screen, marked source pty
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { BOT_KEY, fresh, openrouter, reply, until } from './helpers.ts'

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

// A1: an agent whose chat Laki doesn't read (grok): the turn as the terminal's mirror kept it, from the message that
// began it (source turn-buffer), on the normal screen (the scrollback) and on a full-screen TUI's (the rows it scrolled
// off its top, each frame compared with the one before), its frame and prompt off, the earlier turn's rows left out
test('laki screen --reply: an agent with no chat to read: its whole turn from the terminal, a full-screen one too', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'grok', name: 'grok' })
  const ws = await until(async () => (x => x?.status === 'idle' && x)(await rig.tab(w.id)), 'grok idle', 15000) // its tab: the target below
  const all = (n: number) => Array.from({ length: n }, (_, i) => `line ${i + 1} of the answer`).join('\n')
  const said = async (text: string, last: string) => {
    await rig.rpc('send', { target: ws.id, text })
    await until(async () => (await rig.rpc('screen', { target: ws.id, lines: 40 })).includes(last), `${text}: its answer`, 15000)
  }

  await said('long 150', 'line 150 of')
  assert.ok(!(await rig.rpc('screen', { target: ws.id, lines: 30 })).includes('line 1 of the answer'), 'its screen has only the end')
  const r = await rig.rpc('screen', { target: ws.id, reply: true })
  assert.equal(r.source, 'turn-buffer')
  assert.equal(r.text, all(150), 'every line, the prompt off its end')

  // a full-screen TUI: a 121-line answer under a 30-row screen, its earlier rows scrolled off and gone from the mirror
  await said('tui', '╭─')
  await said('long 121', 'line 121 of')
  const f = await rig.rpc('screen', { target: ws.id, reply: true })
  assert.equal(f.source, 'turn-buffer')
  assert.equal(f.text, `fake grok tui\n> long 121\n${all(121)}`.split('\n').slice(1).join('\n'), 'the prompt, then every line in order; its title row and input box off')
  const cli = await rig.cli('screen', ws.id, '--reply')
  assert.equal(cli.code, 0, cli.err)
  assert.match(cli.out, /^> long 121\nline 1 of the answer\n[\s\S]*\nline 121 of the answer\n?$/)
})

test('A43: 300 KB: its last 20 KB, said; --full all of it, --offset a part; a turn’s answer kept 0600, secrets out; Grok asleep, then woken: the last one; what a bot hears: its start and its end', async t => {
  const or = await openrouter(t, [], () => reply({ content: 'Seen.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_QUIET_MS: '700' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'long' })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  const big = `The start.\n${'це рядок\n'.repeat(20_000)}The end.` // two bytes a letter: a cut may fall inside one
  const size = Buffer.byteLength(big)
  assert.ok(size > 300 << 10)
  writeFileSync(join(dir, 'big-s.jsonl'), [{ type: 'user', message: { content: 'go' } }, { type: 'assistant', message: { content: [{ type: 'text', text: big }] } }].map(x => `${JSON.stringify(x)}\n`).join(''))
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: 'big-s' } })
  await until(async () => !!(await rig.rpc('chatRead', { tab: tab.id })).said?.some((x: any) => x.text.includes('The end.')), 'its chat read')
  const ask = (o: object = {}, target = ws.id) => rig.rpc('screen', { target, reply: true, ...o })
  const r = await ask()
  assert.equal(r.source, 'transcript')
  assert.match(r.text, new RegExp(`^\\[shown last 20 KB of ${Math.ceil(size / 1024)} KB\\]\\n`))
  assert.ok(r.text.endsWith('це рядок\nThe end.') && !r.text.includes('\uFFFD') && Buffer.byteLength(r.text) < 21 << 10)
  assert.equal((await ask({ full: true })).text, big)
  assert.match((await ask({ offset: 0 })).text, new RegExp(`^\\[shown bytes 0-20480 of ${size}\\]\\nThe start\\.\\nце рядок`))
  assert.match((await rig.cli('screen', ws.id, '--reply')).out, /^\[shown last 20 KB of /)
  assert.equal((await rig.cli('screen', ws.id, '--reply', '--full')).out.trim(), big)
  // what its turn's end leaves in run/<tab>.last
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('hook', { tab: tab.id, state: 'done', payload: { last_assistant_message: `Done with ghp_${'a'.repeat(36)}.` } })
  const file = (id: string) => join(rig.data, 'run', `${id}.last`)
  assert.equal(statSync(file(tab.id)).mode & 0o777, 0o600)
  assert.match(readFileSync(file(tab.id), 'utf8'), /^Done with (?!ghp_a)/)

  // grok: no hooks, no chat; a bot waits on it
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  const as = { bot: bot.id, botKey: BOT_KEY }
  const heard = (n: number) => until(async () => (x => x.length >= n && (x.at(-1).text as string))((await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat.filter((m: any) => m.laki)), `${n} heard`)
  const g = await rig.rpc('wsNew', { project: p.id, preset: 'grok', name: 'grok' })
  const gt = await until(async () => (x => x?.status === 'idle' && x)(await rig.tab(g.id)), 'grok idle', 15000)
  await rig.rpc('send', { target: gt.id, text: 'long 150', mode: 'queue', ...as })
  const said = (await heard(1)) as string
  assert.match(said, /grok ended its turn · no file changed\. Its last answer:\n```text\nline 1 of the answer\n[^]*\n\[… \d+ characters …\]\n[^]*line 150 of the answer\n```/)
  assert.ok(!said.includes('> long 150') && !said.includes('line 60 of'), 'its start and its end alone')
  const all = Array.from({ length: 150 }, (_, i) => `line ${i + 1} of the answer`).join('\n')
  assert.equal(readFileSync(file(gt.id), 'utf8'), all)
  await until(() => rig.rpc('tabSleep', { tab: gt.id }).catch(() => false), 'asleep', 15000)
  assert.deepEqual(await ask({}, gt.id), { text: all, source: 'kept' })
  await rig.rpc('tabWake', { tab: gt.id }).catch(() => rig.rpc('screen', { target: gt.id }))
  await until(async () => !(await rig.rpc('state')).tabs.find((x: any) => x.id === gt.id).asleep, 'woken')
  assert.deepEqual(await ask({}, gt.id), { text: all, source: 'kept' }, 'no turn since')
  await rig.rpc('send', { target: gt.id, text: 'long 3' })
  await until(async () => /line 3 of the answer$/.test((await ask({}, gt.id)).text), 'the new one')
  // claude's: the same cut
  await rig.rpc('send', { target: tab.id, text: 'hush: go', mode: 'queue', ...as })
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('hook', { tab: tab.id, state: 'done', payload: { last_assistant_message: `Begin.${'m'.repeat(2000)}What is left: the docs.` } })
  assert.match((await heard(2)) as string, /```text\nBegin\.m{194}\n\[… 1229 characters …\]\nm{577}What is left: the docs\.\n```/)
})
