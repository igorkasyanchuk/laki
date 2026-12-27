// ⌘K's Drafts and laki drafts (drafts.ts): every tab's unsent box text, all live workspaces' or one's; sent (as a message
// to its agent, the draft emptied) or deleted, several at once, each said; the user's alone
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chatDraftRows, type Kept, putBack, REFUSED } from '../src/renderer/src/drafts.ts'
import { fresh, until } from './helpers.ts'

test("U35: the bots' and Laki AI's unsent text as rows: named, a thread's by its title; a removed bot's, an extension's chat and an empty one left out", () => {
  const bots = [{ id: 'b1', name: 'Ops', threads: [{ id: 't1', title: 'Release' }] }]
  const all = { 'ai:': { text: 'sum up\nthe week' }, 'bot:b1': { text: ' ', images: ['/x.png'] }, 'bot:b1:t1': { text: 'ship it?' }, 'bot:b1:gone': { text: 'x' }, 'bot:b9': { text: 'x' }, 'widget:a': { text: 'x' }, 'side:t': { text: '' } }
  assert.deepEqual(chatDraftRows(all, bots, true), [
    { key: 'ai:', text: 'sum up\nthe week', images: 0, label: 'Laki AI' },
    { key: 'bot:b1', text: ' ', images: 1, label: 'Bot · Ops', bot: 'b1' },
    { key: 'bot:b1:t1', text: 'ship it?', images: 0, label: 'Bot · Ops › Release', bot: 'b1', thread: 't1' },
  ])
  assert.deepEqual(chatDraftRows(all, [], false), [], 'both off')
})

test('drafts: listed per workspace or all, sent to the agent and emptied, deleted; none for an archived one; never an agent', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const [one, two] = [await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' }), await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'two' })]
  const [a, b] = [await until(() => rig.tab(one.id), 'its agent'), await until(() => rig.tab(two.id), 'its agent')]
  await until(async () => (await rig.rpc('screen', { target: a.id })).includes('> '), 'its prompt')
  await rig.rpc('tabDraft', { tab: a.id, text: 'also cover the refund path\nand the tests' })
  await rig.rpc('tabDraft', { tab: b.id, text: 'after this, update the README' })
  const list = await rig.rpc('draftList', {})
  assert.deepEqual(list.map((d: any) => [d.tab, d.ws, d.wsName, d.text]).sort(), [[a.id, one.id, 'one', 'also cover the refund path\nand the tests'], [b.id, two.id, 'two', 'after this, update the README']].sort())
  assert.ok(list.every((d: any) => typeof d.status === 'string' && d.name), 'its tab and state')
  assert.deepEqual((await rig.rpc('draftList', { ws: two.id })).map((d: any) => d.tab), [b.id])
  // an agent: never
  await assert.rejects(rig.rpc('draftList', { from: { ws: one.id, tab: a.id } }), /what the user is typing/)
  await assert.rejects(rig.rpc('draftSend', { tabs: [b.id], from: { ws: one.id, tab: a.id } }), /send the user's drafts/)
  // sent: to its agent, its draft emptied; a tab with none said so
  assert.deepEqual(await rig.rpc('draftSend', { tabs: [a.id, 'nope'] }), [{ tab: a.id, sent: true }, { tab: 'nope', error: (await rig.rpc('draftSend', { tabs: ['nope'] }))[0].error }])
  await until(async () => (await rig.rpc('screen', { target: a.id })).includes('also cover the refund path'), 'the draft at its agent')
  assert.deepEqual(await rig.rpc('tabDraft', { tab: a.id }), { text: '' })
  assert.match((await rig.rpc('draftSend', { tabs: [a.id] }))[0].error, /no draft/)
  // deleted
  assert.deepEqual(await rig.rpc('draftRm', { tabs: [b.id] }), [{ tab: b.id, deleted: true, text: 'after this, update the README' }])
  assert.deepEqual(await rig.rpc('draftList', {}), [])
  // U40: the CLI says what it was; Undo (drafts.ts putBack, as the sheet does) puts several back, none over new words
  await rig.rpc('tabDraft', { tab: b.id, text: 'two\nlines' })
  const gone = await rig.cli('drafts', 'delete', b.id)
  assert.match(gone.out, /deleted\. It said:\ntwo\nlines/)
  const box = { taken: async (d: Kept) => !!(await rig.rpc('tabDraft', { tab: d.key })).text?.trim(), put: (d: Kept) => rig.rpc('tabDraft', { tab: d.key, text: d.text }) }
  const was = [{ key: a.id, text: 'mine' }, { key: b.id, text: 'two\nlines' }, { key: 'nope', text: 'its tab closed' }]
  await rig.rpc('tabDraft', { tab: a.id, text: 'typed since' })
  assert.equal(await putBack(was, box), 2, 'new words and a closed tab: left out')
  assert.deepEqual((await rig.rpc('draftList', {})).map((d: any) => d.text).sort(), ['two\nlines', 'typed since'])
  await rig.rpc('draftRm', { tabs: [a.id, b.id] })
  assert.equal(await putBack(was.slice(0, 2), box), 0, 'both back')
  assert.deepEqual((await rig.rpc('draftList', {})).map((d: any) => d.text).sort(), ['mine', 'two\nlines'])
  await rig.rpc('draftRm', { tabs: [a.id, b.id] })
  // archived: not listed
  await rig.rpc('tabDraft', { tab: b.id, text: 'later' })
  await rig.rpc('wsArchive', { id: two.id })
  assert.deepEqual(await rig.rpc('draftList', {}), [])
  await assert.rejects(rig.rpc('draftSend', { tabs: [] }), /tabs: the drafts/)
})

test("U40: a chat's deleted draft back with its pictures, not over a new one; what a refused send says", async () => {
  const kept: Record<string, { text: string; images?: string[] }> = { 'ai:': { text: 'new words' }, 'bot:b2': { text: '', images: ['/new.png'] } }
  const was: Kept[] = [{ key: 'bot:b1', chat: true, text: 'look at this', images: ['/a.png', '/b.png'] }, { key: 'ai:', chat: true, text: 'old words' }, { key: 'bot:b2', chat: true, text: 'old' }]
  const left = await putBack(was, { taken: async d => !!(kept[d.key]?.text.trim() || kept[d.key]?.images?.length), put: async d => void (kept[d.key] = { text: d.text, images: d.images }) })
  assert.equal(left, 2)
  assert.deepEqual(kept, { 'ai:': { text: 'new words' }, 'bot:b2': { text: '', images: ['/new.png'] }, 'bot:b1': { text: 'look at this', images: ['/a.png', '/b.png'] } })
  for (const e of ['Ops is off: turn it on in its Settings', 'Laki AI is off: Settings › AI', '10 messages wait already: let it answer first', 'Ops spent $3.00 of its $3 a day (its asks and its workspaces\' agents): more tomorrow, or raise Spend a day in its Settings', 'Ops spent $61.00 of its $60 a month (its asks and its workspaces\' agents): more next month, from Jan 1, 00:00, or raise Spend a month in its Settings']) assert.match(e, REFUSED)
  assert.doesNotMatch('stopped', REFUSED)
})
