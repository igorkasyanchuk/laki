// F283: Glance (Labs): cards bots and agents keep on one page: put, list with your ticks, remove (its own), limits,
// secrets masked, over a restart; off: nothing in the view, and the tool says so
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import type { GlanceCard } from '../src/shared/types.ts'
import { tools } from '../src/shared/tools.ts'
import { BOT_KEY, fresh, type Rig, until } from './helpers.ts'

type Rpc = Parameters<typeof tools>[0]
const FAKE = ['ghp', 'fakesecret'.repeat(4).slice(0, 36)].join('_') // a token's shape, made here
const run = (rig: Rig, from: object) => (a: object) => tools(((m: string, p: object) => rig.rpc(m, { ...p, from })) as Rpc, undefined).find(x => x.name === 'laki_glance')!.run(a as never) as Promise<{ cards: { key: string; checks?: { text: string; ticked: boolean }[] }[] }>
async function world(t: Parameters<typeof fresh>[0]) {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const [a, b] = [await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'alpha' }), await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'beta' })]
  const [ta, tb] = [await until(() => rig.tab(a.id), 'A'), await until(() => rig.tab(b.id), 'B')]
  return { rig, p, a, fa: { ws: a.id, tab: ta.id }, fb: { ws: b.id, tab: tb.id } }
}

test('F283: off, no page and the tool says so; on: a put shows in list and the view, the same key updates it, your tick comes back, over a restart', async t => {
  const { rig, p, a, fa, fb } = await world(t)
  await assert.rejects(run(rig, fa)({ op: 'put', key: 'k', title: 'T' }), /Glance is off/)
  await assert.rejects(run(rig, fa)({ op: 'list' }), /Glance is off/)
  assert.equal((await rig.rpc('state')).glance, undefined)
  await rig.rpc('settingsSet', { glance: true })
  assert.deepEqual((await rig.rpc('state')).glance, { n: 0, fresh: 0, at: 0 })
  await run(rig, fa)({ op: 'put', key: 'release', title: 'Release 0.9', md: `3 of 5 steps\n${FAKE}`, checks: ['Check the PR', 'Read the notes'], links: [{ label: 'Notes', url: `laki://ws/${a.id}` }], ui: { type: 'text', text: 'hi' } })
  const all = async () => (await rig.rpc('glanceList')).cards as GlanceCard[]
  const [c] = await all()
  assert.deepEqual([c.key, c.title, c.project, c.byName, c.checks?.length, c.links?.[0].label], ['release', 'Release 0.9', p.id, 'alpha', 2, 'Notes'])
  assert.ok(!JSON.stringify(c).includes(FAKE), 'a secret masked')
  assert.ok(!readFileSync(join(rig.data, 'glance.json'), 'utf8').includes(FAKE))
  assert.equal(statSync(join(rig.data, 'glance.json')).mode & 0o777, 0o600)
  assert.equal((await rig.rpc('state')).glance.fresh, 1)
  await rig.rpc('glanceMark', { id: c.id, tick: { text: 'Check the PR', on: true }, pin: true })
  assert.equal((await rig.rpc('state')).glance.fresh, 0)
  assert.deepEqual((await run(rig, fa)({ op: 'list' })).cards[0].checks, [{ text: 'Check the PR', ticked: true }, { text: 'Read the notes', ticked: false }])
  // the same key: the card again, its tick and pin kept, new; the same words: nothing changes
  const again = { op: 'put', key: 'release', title: 'Release 0.9', md: '4 of 5 steps', checks: ['Check the PR', 'Publish'] }
  await run(rig, fa)(again)
  const at = (await rig.rpc('state')).glance
  assert.deepEqual([at.n, at.fresh], [1, 1])
  assert.equal((await run(rig, fa)(again) as unknown as { same?: true }).same, true)
  assert.equal((await rig.rpc('state')).glance.at, at.at)
  // another workspace's agent: not its card to see, to remove or to mark; its own card of the same key is another one
  assert.deepEqual((await run(rig, fb)({ op: 'list' })).cards, [])
  await assert.rejects(run(rig, fb)({ op: 'remove', key: 'release' }), /alpha's card: you remove your own only/)
  await assert.rejects(rig.rpc('glanceMark', { id: c.id, seen: true, from: fb }), /tick, pin or open/)
  await rig.stop()
  await rig.start()
  const [kept] = await all()
  assert.deepEqual([kept.id, kept.md, kept.pin, kept.checks?.map(k => !!k.on)], [c.id, '4 of 5 steps', true, [true, false]])
  // your remove, and its Undo
  await rig.rpc('glanceRemove', { id: c.id })
  assert.deepEqual(await all(), [])
  await rig.rpc('glanceMark', { id: c.id, back: true })
  assert.equal((await all())[0].id, c.id)
  await run(rig, fa)({ op: 'remove', key: 'release' })
  assert.deepEqual(await all(), [])
})

test('F283: laki glance: put from the CLI, list with ticks, rm; the limits and what a card may link to', async t => {
  const { rig, fa } = await world(t)
  await rig.rpc('settingsSet', { glance: true })
  assert.match((await rig.cli('glance', 'put', 'deps', '--title', 'Deps', '--check', 'Look', '--link', 'https://example.com/x', 'Two', 'are', 'old')).out, /deps: on Glance/)
  assert.match((await rig.cli('glance')).out, /deps {2}Deps {2}\(you, .*\n {2}\[ \] Look/)
  assert.match((await rig.cli('glance', 'rm', 'deps')).out, /removed deps/)
  const put = (o: object) => rig.rpc('glancePut', { key: 'k', title: 'T', from: fa, ...o })
  for (const [o, why] of [
    [{ md: 'x'.repeat(16385) }, /md: 16,385 characters/],
    [{ checks: Array.from({ length: 31 }, (_, i) => `c${i}`) }, /checks: 30 at most/],
    [{ links: ['laki://new?prompt=x'] }, /no https page nor/],
    [{ links: ['file:///etc/hosts'] }, /no https page nor/],
    [{ ui: { type: 'nope' } }, /not a laki-ui block/],
    [{ title: ' ' }, /title/],
    [{ key: '' }, /key/],
    [{ project: 'nowhere' }, /no project nowhere/],
  ] as const) await assert.rejects(put(o), why)
  for (let i = 0; i < 30; i++) await put({ key: `k${i}` })
  await assert.rejects(put({ key: 'one more' }), /30 cards of yours at most/)
  const { id, updated } = await put({ key: 'k3', title: 'New' })
  assert.equal(updated, true)
  // pinned, then opened: the same words still change nothing (it isn't new again)
  await rig.rpc('glanceMark', { id, pin: true })
  await rig.rpc('glanceMark', { id, seen: true })
  assert.equal((await put({ key: 'k3', title: 'New' })).same, true)
})

test("F283: a bot's cards are its own: listed and removed by it alone, one kept to a project can't name another", async t => {
  const { rig, p, fa } = await world(t)
  await rig.rpc('settingsSet', { glance: true, bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Scout', projects: [p.id] })
  const as = { bot: bot.id, botKey: BOT_KEY }
  await rig.rpc('glancePut', { key: 'deps', title: 'Deps', ...as })
  await rig.rpc('glancePut', { key: 'deps', title: "Alpha's", from: fa })
  const mine = (await rig.rpc('glanceList', as)).cards as GlanceCard[]
  assert.deepEqual(mine.map(c => [c.by, c.byName, c.project]), [[`bot:${bot.id}`, 'Scout', p.id]])
  await assert.rejects(rig.rpc('glanceRemove', { key: 'other', ...as }), /no card other/)
  await rig.rpc('glanceRemove', { key: 'deps', ...as })
  assert.deepEqual(((await rig.rpc('glanceList')).cards as GlanceCard[]).map(c => c.title), ["Alpha's"])
  // whose it is comes from Laki, never the caller
  await rig.rpc('glancePut', { key: 'x', title: 'X', from: fa, byBot: bot.id, byAi: true })
  assert.equal(((await rig.rpc('glanceList')).cards as GlanceCard[])[0].by, `ws:${fa.ws}`)
})
