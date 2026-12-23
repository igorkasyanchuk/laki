// B24: Settings › Voice's Fix with Laki AI: an answer far from what was heard (by length) is not taken, and says so
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, openrouter, reply } from './helpers.ts'

test('B24: a Laki AI fix three times longer keeps the heard text and sets aiSkipped; a close one is taken', async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { voice: { aiFix: true, words: 'Kubernetes' } })
  const heard = 'deploy it to cooper netties now'
  or.answers.push(reply({ content: heard.repeat(3) }))
  assert.deepEqual(await rig.rpc('voiceText', { text: heard }), { text: heard, aiSkipped: 'too different' })
  or.answers.push(reply({ content: 'deploy it to Kubernetes now' }))
  assert.deepEqual(await rig.rpc('voiceText', { text: heard }), { text: 'deploy it to Kubernetes now', fixed: ['Laki AI'] })
})

test('B33: the vocabulary is of the workspace spoken to: its changed files, by its id or a tab of it, over the one in front; a hidden one never', async t => {
  const rig = await fresh(t)
  await rig.rpc('settingsSet', { voice: { on: true } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const [a, b] = [await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'front' }), await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'spoken' })]
  writeFileSync(join(a.path, 'checkoutFlow.ts'), 'x')
  writeFileSync(join(b.path, 'ledgerSync.ts'), 'x')
  for (const w of [a, b]) execFileSync('git', ['-C', w.path, 'add', '-A'])
  const tab = await rig.tab(b.id)
  const c = await rig.connect()
  const terms = async (o = {}) => (await rig.rpc('voiceWords', o)).terms as string[]
  const has = (l: string[]) => ['checkoutFlow', 'ledgerSync'].map(x => l.includes(x))
  await c.call('view', { ws: a.id, focused: true })
  assert.deepEqual(has(await terms()), [true, false], "the one in front's")
  assert.deepEqual(has(await terms({ ws: b.id })), [false, true])
  assert.deepEqual(has(await terms({ ws: tab.id })), [false, true], "by its tab")
  assert.deepEqual(has(await terms({ ws: 'gone' })), [true, false], 'not one: as before')
  assert.equal((await rig.rpc('voiceText', { text: 'open ledger sync', ws: b.id })).text, 'open ledgerSync')
  assert.equal((await rig.rpc('voiceText', { text: 'open ledger sync' })).text, 'open ledger sync')
  await rig.rpc('wsSet', { id: b.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  assert.deepEqual(has(await terms({ ws: b.id })), [true, false], 'hidden: none of it')
  assert.equal((await rig.rpc('voiceText', { text: 'open ledger sync', ws: tab.id })).text, 'open ledger sync')
})
