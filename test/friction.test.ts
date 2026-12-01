// scripts/friction.ts: your corrections to agents in one project's chats, grouped, no model. Against a rig's world with
// fake Claude Code transcripts in its own HOME (never the real ~/.claude): what counts (a correction right after an
// answer, in the last 30 days), the groups, Ukrainian openers, and nothing that looks like a secret in what it prints
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, realpathSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { corrections, CORRECTION, groups, words } from '../scripts/friction.ts'
import { fresh } from './helpers.ts'

test('friction: openers, words, groups (pure)', () => {
  for (const t of ['No, use pnpm', "don't touch it", 'Do not rename', 'I said tabs', 'use pnpm instead', 'ні, не так', 'не так зовсім', 'я ж казав коротше', 'не чіпай тести'])
    assert.ok(CORRECTION.test(t), t)
  for (const t of ['Nobody asked', 'great, thanks', 'Notice the bug', 'нічого']) assert.ok(!CORRECTION.test(t), t)
  assert.deepEqual(words('No, use `pnpm i` in src/app/x.ts 3 times!'), ['use', 'times'])
  assert.deepEqual(corrections([{ who: 'you', text: 'No, first' }, { who: 'agent', text: 'ok' }, { who: 'tool', text: 'Bash' }, { who: 'you', text: 'No, again' }, { who: 'you', text: 'no, twice' }]), ['No, again'])
  const g = groups(['no, use pnpm not npm', 'use pnpm instead of npm', 'don’t touch the tests', 'nothing'])
  assert.equal(g[0].n, 2)
})

test('friction: a project’s fake transcripts, the last 30 days, grouped; secrets never printed', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'tidy' })
  const line = (type: 'user' | 'assistant', text: string) => JSON.stringify({ type, timestamp: new Date().toISOString(), message: { role: type, content: type === 'user' ? text : [{ type: 'text', text }] } })
  const chat = (dir: string, name: string, turns: [string, string][], age = 0) => {
    const d = join(rig.home, '.claude', 'projects', dir.replace(/[^A-Za-z0-9]/g, '-'))
    mkdirSync(d, { recursive: true })
    const f = join(d, `${name}.jsonl`)
    writeFileSync(f, turns.flatMap(([you, agent]) => [line('user', you), line('assistant', agent)]).join('\n') + '\n')
    if (age) utimesSync(f, new Date(Date.now() - age * 864e5), new Date(Date.now() - age * 864e5))
  }
  chat(realpathSync(rig.repo), 'a', [['Set up the build', 'Done with npm'], ['No, use pnpm instead of npm', 'Switched'], ["don't touch the tests in test/cart.test.ts", 'Ok'], ['thanks', 'Anytime']])
  chat(ws.path, 'b', [['Add a lint step', 'Added with npm run lint'], ['use pnpm instead of npm here too', 'Done'], ['Do not touch the tests 2 times', 'Sorry'], ['ні, не так: відповідай коротше', 'Добре'], ['no, the key is AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYzEXAMPLEKEY', 'Noted']])
  chat(rig.repo, 'old', [['Start', 'Started'], ['No, use yarn instead of npm', 'Ok']], 40) // past 30 days
  chat('/somewhere/else', 'other', [['Go', 'Went'], ['No, use pnpm instead', 'Ok']]) // another project's
  const script = fileURLToPath(new URL('../scripts/friction.ts', import.meta.url))
  const out = execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', script, p.id, '--json'], { env: rig.env, encoding: 'utf8' })
  const r = JSON.parse(out)
  assert.equal(r.chats, 2, out)
  assert.equal(r.corrections, 6, out) // 2 in a, 4 in b (thanks isn't one; the old chat and the other project's aren't read)
  assert.deepEqual(r.groups.map((g: any) => g.n), [2, 2, 1, 1], out)
  assert.ok(r.groups.some((g: any) => g.words.includes('pnpm') && g.n === 2), out)
  assert.ok(r.groups.some((g: any) => g.words.includes('touch') && g.n === 2), out)
  assert.ok(r.groups.some((g: any) => /коротше/.test(g.example)), out)
  assert.doesNotMatch(out, /wJalrXUtnFEMI/, 'a secret never printed')
  // as text: the count, then each group's words and example
  const text = execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', script, p.id], { env: rig.env, encoding: 'utf8' })
  assert.match(text, /^6 corrections in 2 chats, the last 30 days\n {3}2 {2}/)
})
