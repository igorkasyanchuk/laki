// U130: a bot's Settings as cards of fields (botFields.ts BOT_CARDS): each field in one card, named, none lost
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { BOT_CARDS } from '../src/renderer/src/botFields.ts'

// the fields each part had before the cards (0.107.0), On aside: it's over the parts
const WAS = {
  general: ['about', 'alerts', 'answerAgents', 'color', 'goal', 'group', 'inbox', 'instructions', 'muteWs', 'name', 'never', 'notify', 'prompts', 'quiet', 'rotate', 'router', 'talk', 'tasks'],
  runs: ['claudeToken', 'fallbacks', 'model', 'wakeModel'],
  limits: ['burnCap', 'cap', 'cost', 'idleMax', 'projects', 'storage', 'wip'],
}

test('a bot’s Settings: every field it had, each in one card, with a name', () => {
  for (const [part, was] of Object.entries(WAS)) {
    const cards = BOT_CARDS[part as keyof typeof BOT_CARDS]
    const fields = cards.flatMap(c => Object.entries(c.fields) as [string, string][])
    assert.deepEqual(fields.map(f => f[0]).sort(), was, part) // sorted, twice shows too
    for (const [k, name] of fields) assert.ok(name.trim(), `${part} ${k} has a name`)
    assert.equal(new Set(cards.map(c => c.title)).size, cards.length, `${part}: each card its own heading`)
  }
  const ids = Object.values(BOT_CARDS).flatMap(cs => cs.flatMap(c => Object.keys(c.fields)))
  assert.equal(new Set(ids).size, ids.length, 'a field in one part only')
})

test('a bot’s Settings: a control for each field, over the same RPC', () => {
  const src = readFileSync(new URL('../src/renderer/src/Bots.tsx', import.meta.url), 'utf8') + readFileSync(new URL('../src/renderer/src/BotTabs.tsx', import.meta.url), 'utf8')
  for (const k of ['off', 'icon', 'face', 'name', 'color', 'group', 'about', 'goal', 'instructions', 'prompts', 'never', 'alerts', 'notify', 'quiet', 'answerAgents', 'muteWs', 'router', 'routes', 'inbox', 'talk', 'rotate', 'backend', 'model', 'effort', 'wakeModel', 'fallbacks', 'projects', 'cap', 'idleMax', 'wip'])
    assert.match(src, new RegExp(`(\\bset\\((b, )?\\{ ${k}|\\{ backend: v\\.backend \\?\\? null, .*${k}|(blur|num)\\('${k}')`), `${k} saved`)
})
