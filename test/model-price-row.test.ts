// C43: the model menu's price beside the context window (accounts.ts agentModels: priceOf)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { priceOf } from '../src/shared/prices.ts'
import { fresh } from './helpers.ts'

test('C43: agentModels has the price of a model Laki knows one for, yours over the table\'s; an unknown one none', async t => {
  const rig = await fresh(t)
  const list = async () => Object.fromEntries((await rig.rpc('agentModels', { agent: 'claude' })).filter((m: any) => m.sub !== 'by its full name' /* Laki's own rows */).map((m: any) => [m.id, m.price]))
  assert.deepEqual(await list(), { opus: undefined, 'gw/custom-1': undefined })
  await rig.rpc('settingsSet', { prices: { 'gw/custom-1': { in: 1.5, out: 7 }, opus: { as: 'claude-opus-4-8' } } })
  const p = priceOf('claude-opus-4-8')!
  assert.deepEqual(await list(), { opus: { in: p.in, out: p.out }, 'gw/custom-1': { in: 1.5, out: 7 } }, 'the kept list, priced as asked')
  assert.ok(p.in > 0 && p.out > p.in)
})
