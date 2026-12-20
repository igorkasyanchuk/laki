// B24: Settings › Voice's Fix with Laki AI: an answer far from what was heard (by length) is not taken, and says so
import assert from 'node:assert/strict'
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
