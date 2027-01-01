// U130: a bot's Settings as cards of fields (botFields.ts BOT_CARDS): each field in one card, named, none lost
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { BOT_CARDS, monthLeft } from '../src/renderer/src/botFields.ts'

// the fields each part had before the cards (0.107.0), On aside: it's over the parts
const WAS = {
  general: ['about', 'alerts', 'answerAgents', 'color', 'goal', 'group', 'inbox', 'instructions', 'muteWs', 'name', 'never', 'notify', 'prompts', 'quiet', 'rotate', 'router', 'talk', 'tasks'],
  runs: ['claudeToken', 'fallbacks', 'model', 'wakeModel', 'wakeShort'],
  limits: ['burnCap', 'cap', 'capMonth' /* A143 */, 'cost', 'idleMax', 'projects', 'storage', 'wip'],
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
    assert.match(src, new RegExp(`(\\bset\\((b, )?\\{ ${k}|\\{ backend: v\\.backend \\?\\? null, .*${k}|(blur|num|text)\\('${k}')`), `${k} saved`)
})

test('A143 monthLeft: what is spent of its Spend a month, and how far the rest goes at its pace', () => {
  const at = (d: number, h = 0) => new Date(2026, 11, d, h)
  assert.equal(monthLeft(41, 60, at(11)), '$41.00 of $60 this month · at this pace until Dec 15')
  assert.equal(monthLeft(10, 60, at(16)), '$10.00 of $60 this month · at this pace it lasts the month')
  for (const [usd, d] of [[0, at(9)], [60, at(9)], [5, at(1, 9)]] as [number, Date][]) assert.doesNotMatch(monthLeft(usd, 60, d), /pace/)
})
