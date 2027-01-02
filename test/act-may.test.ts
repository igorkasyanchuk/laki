import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { actGate, actsOk, actsSay, BOT_ACTS } from '../src/shared/actMay.ts'
import { BOT_KEY, fresh, openrouter, reply, until } from './helpers.ts'

test('A189: what a bot merges, ships and archives by itself: the gate, the kept value and the prompt say the same', () => {
  const g = (acts: object | undefined, o: object = {}, never = false) => (x => (typeof x === 'object' ? 'no' : x))(actGate('merge', { acts, ...(never && { never: true as const }) }, { own: false, other: false, handed: false, what: 'PR #1', ...o }))
  assert.equal(g(undefined), 'go')
  assert.equal(g(undefined, { bare: true }), 'card')
  assert.equal(g(undefined, { bare: true }, true), 'no')
  assert.equal(g({ merge: 'self' }, { bare: true }), 'go')
  assert.equal(g({ merge: 'ask' }), 'card')
  assert.equal(g({ merge: 'ask' }, {}, true), 'inbox')
  assert.equal(g({ merge: 'ask' }, { handed: true }, true), 'inbox', 'a hand-off is no way past it')
  assert.equal(g({ merge: 'self' }, { handed: true }), 'card')
  assert.equal(g({ merge: 'self' }, { other: true }), 'card')
  assert.equal(g({ merge: 'never' }, { other: true }), 'no')
  assert.equal(g({ merge: 'never' }, { own: true }), 'go', 'your own word')
  assert.deepEqual(actsOk({ merge: 'ask', ship: 'nope', x: 'self' }), { merge: 'ask' })
  assert.equal(actsOk({ merge: null }), undefined)
  assert.match(actsSay(), /^Merge a green PR, ship or archive on your own .*no checks at all is the user's Yes \(they can allow it: your Settings › Permissions › On its own work › Merge: By itself, checks or not\)$/)
  assert.equal(actsSay({ merge: 'never', ship: 'ask', archive: 'ask' }), "the user's setting: to ship or archive you ask first, by Laki's card (call the tool: it puts it up); the user's setting: never merge a green PR by yourself, only when their own message says so")
})

test('A365: Also when another bot asks: every combination; an agent’s ask, a workspace it didn’t start and a PR without checks stay cards', () => {
  const on = { handed: { merge: true as const, archive: true as const } }
  for (const kind of BOT_ACTS)
    for (const set of [undefined, 'self', 'ask', 'never'] as const)
      for (const ticked of [false, true])
        for (const byBot of [false, true])
          for (const other of [false, true]) {
            const acts = { ...(set && { [kind]: set }), ...(ticked && on) }
            const g = actGate(kind, { acts }, { own: false, other, handed: true, byBot, what: 'PR #1' })
            const want = set === 'never' ? 'no' : ticked && byBot && !other && kind !== 'ship' && set !== 'ask' ? 'go' : 'card'
            assert.equal(typeof g === 'object' ? 'no' : g, want, JSON.stringify({ kind, set, ticked, byBot, other }))
          }
  const merge = (acts: object, bare: boolean) => actGate('merge', { acts }, { own: false, other: false, handed: true, byBot: true, bare, what: 'PR #1' })
  assert.deepEqual([merge(on, true), merge({ ...on, merge: 'self' }, true)], ['card', 'go'], 'no checks: only with checks or not')
  const no = actGate('merge', { never: true }, { own: false, other: false, handed: false, bare: true, what: 'PR #51' }) as { no: string }
  assert.match(no.no, /^PR #51 has no checks at all .*Settings › Permissions › On its own work › Merge: By itself, checks or not$/, 'it says where to allow it')
  assert.deepEqual(actsOk({ handed: { merge: true, ship: true, archive: 'yes' } }), { handed: { merge: true } })
  assert.match(actsSay(on), /another bot may ask you to merge or archive a workspace you started too/)
  assert.doesNotMatch(actsSay({ ...on, merge: 'ask', archive: 'never' }), /another bot may/)
})

const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
test("A189: a routine's merge by the bot's Permissions: no checks asks, by itself merges, never refuses, asks me with Never ask on is a card in the Inbox; your own word merges; only the window sets it", async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  mkdirSync(rig.env.FAKE_GH)
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found')
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Maintainer', projects: [p.id] })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'deps', bot: bot.id, botKey: BOT_KEY })
  await until(() => rig.tab(ws.id), 'its agent')
  await rig.rpc('botFollow', { id: bot.id, ws: ws.id, on: false })
  const pr = async (checks: object[], is: string) => {
    writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), JSON.stringify({ number: 40, title: 'Cart', state: 'OPEN', url: 'https://github.com/o/r/pull/40', headRefOid: 'abc', mergeable: 'MERGEABLE', statusCheckRollup: checks }))
    await rig.rpc('prRefresh', { ws: ws.id })
    await until(async () => (x => x?.number === 40 && (x.checks ?? '') === is)((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).pr), `checks ${is}`)
  }
  const chat = async () => rig.rpc('aiState', { chat: `bot:${bot.id}` })
  const open = async () => (await chat()).chat.filter((m: any) => m.ask && m.ask.picked === undefined)
  const merges = () => (readFileSync(rig.env.FAKE_LOG, 'utf8').match(/gh pr merge/g) ?? []).length
  const s = await rig.rpc('scheduleSet', { askBot: bot.id, prompt: 'merge it', when: 'every day at 9am', name: 'Merger' })
  const next = (...a: object[]) => (or.answers.length = or.hits.length, or.answers.push(...a)) // answers go by the call's number
  const round = async (say = 'ok') => {
    const asked = async () => (await chat()).chat.filter((m: any) => m.role === 'user' && m.text.startsWith('[Routine')).length
    const n = await asked()
    next(call('laki_pr_merge', { ws: ws.id }), reply({ content: say }))
    await rig.rpc('scheduleRun', { id: s.id })
    await until(async () => (await asked()) > n && !(await chat()).busy, 'its turn')
  }
  await pr([], '')
  await round()
  assert.deepEqual([(await open()).map((m: any) => m.text), merges()], [['Merge PR #40 “Cart”? It has no checks.'], 0])
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: (await open())[0].ask.id, n: 1 })
  await rig.rpc('botSet', { id: bot.id, acts: { merge: 'self' } })
  await round()
  assert.equal(merges(), 1, 'by itself, checks or not')
  // never: refused in a sentence, from your own message it goes
  await rig.rpc('botSet', { id: bot.id, acts: { merge: 'never' } })
  await pr([{ __typename: 'CheckRun', name: 'ci', status: 'COMPLETED', conclusion: 'SUCCESS' }], 'pass')
  await round()
  assert.deepEqual([merges(), (await open()).length], [1, 0])
  assert.match(JSON.stringify(or.hits.at(-1)!.body), /you never merge by yourself, only when their own message says so: PR #40 not merged/)
  assert.match(JSON.stringify(or.hits.at(-1)!.body.messages[0]), /never merge a green PR by yourself/, 'its prompt says it')
  next(call('laki_pr_merge', { ws: ws.id }), reply({ content: 'Merged.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'merge it' })
  assert.equal(merges(), 2, 'your word')
  // a ship kept for the Inbox: not done over an agent that began to work there since, the card stays
  await rig.rpc('botSet', { id: bot.id, never: true, acts: { ship: 'ask' } })
  writeFileSync(join(ws.path, 'done.txt'), 'x\n')
  next(call('laki_ship', { ws: ws.id, message: 'Deps' }), reply({ content: 'Asked.' }))
  await rig.rpc('scheduleRun', { id: s.id })
  const ship = await until(async () => (await rig.rpc('state')).bots[0].cards?.[0], 'its card') as any
  await until(async () => !(await chat()).busy, 'its turn over')
  const agent = (await rig.tab(ws.id)) as any
  await rig.rpc('hook', { tab: agent.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'refactor it' } })
  await assert.rejects(rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: ship.id, n: 0 }), /not shipped: an agent started working there since/)
  assert.equal((await rig.rpc('state')).bots[0].cards?.[0]?.id, ship.id, 'it stays')
  await rig.rpc('hook', { tab: agent.id, state: 'done', payload: { last_assistant_message: 'done' } })
  next(reply({ content: 'Fine.' }))
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: ship.id, n: 1 })
  await until(async () => !(await chat()).busy, 'it heard')
  // asks me, with Never ask on: a card in the Inbox, nothing by itself; red meanwhile: not merged, the card stays
  await rig.rpc('botSet', { id: bot.id, never: true, acts: { merge: 'ask' } })
  await round()
  const card = (await rig.rpc('state')).bots[0].cards?.[0]
  assert.match(card?.text ?? '', /Merge PR #40/)
  assert.equal(merges(), 2)
  await pr([{ __typename: 'CheckRun', name: 'ci', status: 'COMPLETED', conclusion: 'FAILURE' }], 'fail')
  await assert.rejects(rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.id, n: 0 }), /checks fail now: not merged/)
  await pr([{ __typename: 'CheckRun', name: 'ci', status: 'IN_PROGRESS' }], 'pending')
  await assert.rejects(rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.id, n: 0 }), /checks are running again: not merged/)
  await pr([{ __typename: 'CheckRun', name: 'ci', status: 'COMPLETED', conclusion: 'SUCCESS' }], 'pass')
  next(reply({ content: 'Good.' }))
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.id, n: 0 })
  await until(() => merges() === 3, 'your Yes')
})

test("A365: another bot's ask to merge is a card till you tick it; then merged, in its Activity with who asked; unticked: a card again; red never; no bot or agent can tick it", async t => {
  let wsId = ''
  const text = (m: any) => (typeof m.content === 'string' ? m.content : m.content.map((x: any) => x.text ?? '').join(''))
  const or = await openrouter(t, [], (b: any) => {
    const first = b.messages.at(-1).role === 'user', said = text(b.messages.findLast((m: any) => m.role === 'user'))
    if (/You are Coordinator/.test(JSON.stringify(b.messages[0]))) return /own\.\]\nhave it merged/.test(said) && first ? call('laki_bot_message', { to: 'Dev', text: 'merge #51' }) : reply({ content: 'Noted.' })
    return /merge #51/.test(said) && first ? call('laki_pr_merge', { ws: wsId }) : reply({ content: 'Ok.' })
  })
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  mkdirSync(rig.env.FAKE_GH)
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found')
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const [lead, dev] = [await rig.rpc('botAdd', { name: 'Coordinator' }), await rig.rpc('botAdd', { name: 'Dev', projects: [p.id] })]
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'deps', bot: dev.id, botKey: BOT_KEY })
  wsId = ws.id
  const tab = await until(() => rig.tab(ws.id), 'its agent') as any
  await rig.rpc('botFollow', { id: dev.id, ws: ws.id, on: false })
  const pr = async (conclusion: string, is: string) => {
    writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), JSON.stringify({ number: 51, title: 'Cart', state: 'OPEN', url: 'https://github.com/o/r/pull/51', headRefOid: 'abc', mergeable: 'MERGEABLE', statusCheckRollup: [{ __typename: 'CheckRun', name: 'ci', status: 'COMPLETED', conclusion }] }))
    await rig.rpc('prRefresh', { ws: ws.id })
    await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).pr?.checks === is, `checks ${is}`)
  }
  const merges = () => (readFileSync(rig.env.FAKE_LOG, 'utf8').match(/gh pr merge/g) ?? []).length
  const open = async () => (await rig.rpc('aiState', { chat: `bot:${dev.id}` })).chat.filter((m: any) => m.ask && m.ask.picked === undefined).map((m: any) => m.text)
  const idle = async () => { for (const b of [lead, dev]) await until(async () => !(await rig.rpc('aiState', { chat: `bot:${b.id}` })).busy, 'their turns') }
  const round = async () => {
    const n = (await rig.rpc('aiState', { chat: `bot:${dev.id}` })).chat.length
    await rig.rpc('botAsk', { id: lead.id, text: 'have it merged' })
    await until(async () => (await rig.rpc('aiState', { chat: `bot:${dev.id}` })).chat.length > n + 1, 'asked')
    await idle()
  }
  await pr('SUCCESS', 'pass')
  await round()
  assert.deepEqual([merges(), (await open()).length], [0, 1], 'a card, as ever')
  await rig.rpc('aiAnswer', { chat: `bot:${dev.id}`, id: (await rig.rpc('aiState', { chat: `bot:${dev.id}` })).chat.find((m: any) => m.ask && m.ask.picked === undefined).ask.id, n: 1 })
  await idle()
  await assert.rejects(rig.rpc('botSet', { id: dev.id, acts: { handed: { merge: true } }, from: { ws: ws.id, tab: tab.id } }), /change one of the user's bots/)
  await rig.rpc('botSet', { id: dev.id, acts: { handed: { merge: true } } })
  await pr('FAILURE', 'fail')
  await round()
  assert.equal(merges(), 0, 'never a red one')
  for (const m of (await rig.rpc('aiState', { chat: `bot:${dev.id}` })).chat.filter((m: any) => m.ask && m.ask.picked === undefined)) await rig.rpc('aiAnswer', { chat: `bot:${dev.id}`, id: m.ask.id, n: 1 })
  await idle()
  await pr('SUCCESS', 'pass')
  await round()
  assert.equal(merges(), 1)
  const act = (await rig.rpc('botActs', { id: dev.id })).acts[0]
  assert.deepEqual([act.kind, act.origin], ['merge', 'another bot: Coordinator'])
  await rig.rpc('botSet', { id: dev.id, acts: {} })
  await round()
  assert.deepEqual([merges(), (await open()).length], [1, 1], 'unticked: a card at once')
})
