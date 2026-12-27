// A107: what a bot's chat works on (laki_bot_focus): one target over the messages, what's asked for in it kept (the ones
// its model forgets too), a Done: held till each is seen in the result, with where it is and the count; only the user's
// own turn sets it
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { addsItem, cleanLink, focusFact, followUp, namesFocus, quotedIn } from '../src/shared/botFocus.ts'
import type { BotFocus } from '../src/shared/types.ts'
import { fresh, openrouter, reply, until } from './helpers.ts'

const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
const say = (content: string) => reply({ content })
const text = (m: any) => (typeof m.content === 'string' ? m.content : (m.content ?? []).map((x: any) => x.text).join(''))
const sysOf = (body: any) => text(body.messages[0])
const last = (body: any) => text(body.messages.at(-1))
// an open item's id, as the prompt lists it
const idOf = (body: any, words: string) => [...sysOf(body).matchAll(/^- \[(\w+)\] (.+)$/gm)].find(m => m[2].includes(words))![1]

test('A107: the words that go on with it, a link without its token, words quoted from a page, what is not checked', () => {
  for (const s of ['add one more', 'and one more, about the status bar', 'Also the third from the board', 'і ще про ліміти', 'додай задачу про теми', 'ещё одну']) assert.ok(followUp(s), s)
  for (const s of ['what is on my list?', 'additional work is planned', 'Now let us look at the site instead', `also ${'x'.repeat(200)}`]) assert.ok(!followUp(s), s)
  assert.ok(addsItem('add a task about limits') && !addsItem('also, what did it cost?'))
  assert.equal(cleanLink('https://me:pw@x.dev/a?tab=2&access_token=abc&s=a8f3kd93kfld0s9dk3l2k4j5h6g7#id_token=q'), 'https://x.dev/a?tab=2')
  // the page's own id stays, a token beside it doesn't
  for (const u of ['https://drive.google.com/open?id=1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms', 'https://www.notion.so/team/Board?p=1f0e2d3c4b5a69788796a5b4c3d2e1f0&pm=s', 'https://x.dev/browse?key=SHOP-12&pageId=9f8e7d6c5b4a39281706f5e4d3c2b1a0']) assert.equal(cleanLink(u), u)
  assert.equal(cleanLink('https://x.dev/a?id=7&key=a8f3kd93&sessionId=a8f3kd93kfld0s9dk3l2k4j5h6g7&state=a8f3kd93kfld0s9dk3l2k4j5h6g7'), 'https://x.dev/a?id=7')
  assert.throws(() => cleanLink('file:///etc/passwd'), /http or https/)
  assert.ok(quotedIn('Status bar', '<li>\n<b>Status</b> bar</li>') && !quotedIn('bar', '<li>barrel</li>') && !quotedIn('.', 'a.b'))
  const f: BotFocus = { kind: 'link', ref: 'https://x.dev/a', title: 'Backlog', at: 1, items: [{ id: 'a', text: 'limits', state: 'done', at: 1 }, { id: 'b', text: 'status bar', state: 'open', at: 1 }] }
  assert.equal(focusFact(f), '1 of 2 items not checked (status bar)')
  assert.equal(focusFact({ ...f, items: f.items.map(i => ({ ...i, state: i.state === 'open' ? 'missing' as const : i.state })) }), '1 of 2 items missing (status bar)')
  assert.equal(focusFact({ ...f, items: [f.items[0]] }), undefined)
  assert.ok(namesFocus('put it in the backlog', f) && namesFocus('see https://x.dev/a', f) && !namesFocus('put it there', f))
  const pr: BotFocus = { ...f, kind: 'pr', ref: 'https://github.com/o/r/pull/12', title: 'Search' }
  assert.ok(namesFocus('look at #12 again', pr) && !namesFocus('look at #123', pr))
})

async function world(t: Parameters<typeof fresh>[0]) {
  const or = await openrouter(t, [], body => {
    const x = script.shift() ?? say('Nothing new')
    return typeof x === 'function' ? x(body) : x
  })
  const script: (object | ((body: any) => object))[] = []
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_QUIET_MS: '700' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  mkdirSync(join(rig.home, 'gh'), { recursive: true })
  writeFileSync(join(rig.home, 'gh', 'pr.json'), JSON.stringify({ number: 7, title: 'Pages', state: 'MERGED', url: 'https://github.com/o/r/pull/7', statusCheckRollup: [] })) // no checks running: the Done: is about the page alone
  const folder = join(rig.home, 'pages')
  mkdirSync(folder)
  for (const n of ['a', 'b']) writeFileSync(join(folder, `page-${n}.html`), '<ul></ul>')
  const bot = await rig.rpc('botAdd', { name: 'Keeper' })
  await rig.rpc('botSet', { id: bot.id, folders: [{ path: folder, write: true }] })
  const chat = (thread?: string) => rig.rpc('aiState', { chat: `bot:${bot.id}${thread ? `:${thread}` : ''}` })
  const ask = async (words: string, steps: typeof script, thread?: string) => {
    await until(async () => !(await chat(thread)).busy, 'free')
    script.push(...steps)
    return (await rig.rpc('botAsk', { id: bot.id, text: words, ...(thread && { thread }) })).text as string
  }
  const me = async () => (await rig.rpc('state')).bots.find((x: any) => x.id === bot.id)
  return { or, rig, p, bot, folder, chat, ask, me, script }
}

test('A107: a backlog page over four messages: one target, three items, the forgotten one kept; its worker did two: the Done: is held and the third named; once the page has it, Done: with where and 3 of 3', async t => {
  const { or, rig, p, bot, folder, chat, ask, me, script } = await world(t)
  const page = join(folder, 'page-a.html')
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'worker' })
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'its worker up')
  await ask("Let's keep our backlog in page A", [call('laki_bot_focus', { op: 'set', kind: 'file', ref: 'page-a.html', title: 'Backlog' }), say('Page A it is.')])
  await ask('add a task about limits', [call('laki_bot_focus', { op: 'add', items: ['A task about limits'] }), say('Kept.')])
  await ask('and one more, about the status bar', [say('Sure.')]) // its model forgets to keep it
  const f = (await me()).focus
  assert.deepEqual([f.title, f.items.map((i: any) => i.text)], ['Backlog', ['A task about limits', 'and one more, about the status bar']])
  assert.match(sysOf(or.hits.at(-1)!.body), /Backlog \(file\): .+page-a\.html\n0 of 1 done\n- \[\w+\] A task about limits/)
  await ask('what time is it?', [say('Late.')])
  assert.equal((await me()).focus.items.length, 2, 'another question leaves it')

  // the fourth, handed to its worker with the tool's brief; it writes two of the three, and says all is done
  writeFileSync(page, '<ul><li>Limits per account</li><li>The status bar</li></ul>')
  const held = 'Done: all three tasks are in the backlog page, checked and tidy.'
  await ask('also the third theme from the board', [
    call('laki_bot_focus', { op: 'add', items: ['The third theme from the board'] }),
    body => call('laki_send', { target: ws.id, text: JSON.parse(last(body)).brief }),
    say('Sent.'),
    // its turn ended: Laki's wake-up. What an event says never moves the target; an agent's word is no proof
    call('laki_bot_focus', { op: 'set', kind: 'file', ref: 'page-b.html', title: 'B' }),
    body => (assert.match(last(body), /failed: only the user's own message changes/), call('laki_bot_focus', { op: 'mark', ids: [idOf(body, 'limits'), idOf(body, 'status bar')], state: 'done', proof: 'status bar' })),
    say(held),
    // held: Laki names the third; not in the page: refused, its worker asked for just that
    body => (assert.match(last(body), /Not done yet: 1 of 3 items not checked \(The third theme from the board\)/), call('laki_bot_focus', { op: 'mark', ids: [idOf(body, 'third')], state: 'done', proof: 'third theme' })),
    body => (assert.match(last(body), /failed: not seen in Backlog: "third theme"/), call('laki_bot_focus', { op: 'mark', ids: [idOf(body, 'third')], state: 'missing' })),
    () => (writeFileSync(page, '<ul><li>Limits per account</li><li>The status bar</li><li>A <b>third theme</b></li></ul>'), call('laki_send', { target: ws.id, text: 'One is missing: the third theme.' })),
    say('The third one is missing: I asked for it.'),
    body => call('laki_bot_focus', { op: 'mark', ids: [idOf(body, 'third')], state: 'done', proof: 'third theme' }),
    say('Done: every task you asked for is in the backlog page now.'),
  ])
  const done = await until(async () => (await chat()).chat.findLast((m: any) => m.role === 'ai' && m.text.startsWith('Done: every task')), 'its Done:')
  assert.equal(script.length, 0, 'each step once')
  assert.ok(done.text.endsWith(`3 of 3 in ${(await me()).focus.ref}`), done.text)
  const lakis = (await chat()).chat.filter((m: any) => m.laki).map((m: any) => m.text)
  assert.equal(lakis.filter((x: string) => x.includes('Not done yet')).length, 1, 'one follow-up')
  assert.equal((await me()).focus.title, 'Backlog')
  // its worker got the address and every open item, numbered
  assert.match(await rig.screen(tab.id), /Work on: Backlog \(.+page-a\.html\)/)
  const seen = or.hits.map(h => sysOf(h.body)).filter(s => s.includes('of 3 done'))
  assert.ok(seen.length >= 6 && seen.every(s => s.includes('Backlog (file)')), 'in every later prompt')
  // the window's ✕
  await rig.rpc('botThread', { id: bot.id, op: 'unfocus' })
  assert.equal((await me()).focus, undefined)
})

test('A107: a new subject changes it; a restart, a fresh chat and a side thread; a link never opened is not checked, no secret kept', async t => {
  const { rig, bot, ask, me, chat } = await world(t)
  await ask('We work on page A', [call('laki_bot_focus', { op: 'set', kind: 'file', ref: 'page-a.html', title: 'Page A', items: ['limits'] }), say('Ok.')])
  await ask('Now the site instead', [call('laki_bot_focus', { op: 'set', kind: 'link', ref: 'https://me:pw@127.0.0.1:1/board?view=2&token=fake-0123456789', title: 'Site', items: ['a new row'] }), say('The site now.')])
  assert.deepEqual([(await me()).focus.title, (await me()).focus.ref, (await me()).focus.items.length], ['Site', 'https://127.0.0.1:1/board?view=2', 1])
  const thread = (await rig.rpc('botThread', { id: bot.id, op: 'new', title: 'Side' })).id
  await ask('Here it is page B', [call('laki_bot_focus', { op: 'set', kind: 'file', ref: 'page-b.html', title: 'Page B' }), say('Ok.')], thread)
  assert.deepEqual([(await me()).focus.title, (await me()).threads[0].focus.title], ['Site', 'Page B'])
  await rig.rpc('aiNew', { chat: `bot:${bot.id}` })
  await rig.stop()
  await rig.start()
  assert.deepEqual([(await me()).focus.title, (await me()).threads[0].focus.title], ['Site', 'Page B'], 'kept')
  // it can't be opened: no words from it, so not done; its Done: held at the end of your own turn too
  const said = await ask('is it in?', [
    body => call('laki_bot_focus', { op: 'mark', ids: [idOf(body, 'new row')], state: 'done', proof: 'a new row' }),
    body => (assert.match(last(body), /failed: not seen in Site/), say('Done: the new row is on the site, as you asked today.')),
    body => (assert.match(last(body), /Not done yet: 1 of 1 items not checked \(a new row\)/), say("Not checked: the site can't be opened.")),
  ])
  assert.ok(!said.includes('1 of 1'))
  await until(async () => (await chat()).chat.at(-1).text === "Not checked: the site can't be opened.", 'said plainly')
  // a secret among the items: refused; the user's own word drops one, a set of the same address keeps the rest
  await ask('the key for it', [call('laki_bot_focus', { op: 'add', items: [`the key sk-ant-${'api03-Ab1'.repeat(6)}`] }), body => (assert.match(last(body), /failed: a secret in it/), say('No.'))])
  await ask('forget the row', [body => call('laki_bot_focus', { op: 'mark', ids: [idOf(body, 'new row')], state: 'dropped' }), say('Gone.')])
  assert.deepEqual((await me()).focus.items, [])
})

test("A107: a PR said as #7 is kept by its URL: another project's #7 never proves it, and one that fits two is asked for", async t => {
  const { or, rig, p, ask, me } = await world(t)
  await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'one' })
  await ask('work on PR #7', [call('laki_bot_focus', { op: 'set', kind: 'pr', ref: '#7' }), say('No PR yet.')])
  assert.equal((await me()).focus, undefined)
  assert.match(last(or.hits.at(-1)!.body), /no workspace has PR #7: give its URL/)
  await rig.rpc('prRefresh')
  await ask('work on PR #7', [call('laki_bot_focus', { op: 'set', kind: 'pr', ref: '#7' }), say('That PR.')])
  assert.deepEqual((f => [f.ref, f.title])((await me()).focus), ['https://github.com/o/r/pull/7', 'PR #7'])
  const two = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'two' })
  writeFileSync(join(rig.home, 'gh', `pr-${two.branch.replace(/\//g, '_')}.json`), JSON.stringify({ number: 7, title: 'Other', state: 'OPEN', url: 'https://github.com/o/other/pull/7', statusCheckRollup: [] }))
  await rig.rpc('prRefresh')
  await ask('no, #7', [call('laki_bot_focus', { op: 'set', kind: 'pr', ref: '#7' }), say('Which?')])
  assert.match(last(or.hits.at(-1)!.body), /several PRs are #7, give its URL/)
})

test("S83: a kept bot's target stays in its projects and folders: another project's spec, workspace or PR refused, a file whose folder was taken away never read", async t => {
  const { or, rig, p, bot, ask, me } = await world(t)
  const said = () => last(or.hits.at(-1)!.body)
  const repoB = join(rig.home, 'repo-b')
  cpSync(rig.repo, repoB, { recursive: true })
  const pb = await rig.rpc('projectAdd', { path: repoB })
  const spec = async (project: string) => `${project}/${(await rig.rpc('planNew', { project, kind: 'spec', title: 'Export' })).slug}`
  const [sa, sb] = [await spec(p.id), await spec(pb.id)]
  const wa = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'mine' })
  const wb = await rig.rpc('wsNew', { project: pb.id, preset: 'none', name: 'theirs' })
  writeFileSync(join(rig.home, 'gh', `pr-${wa.branch.replace(/\//g, '_')}.json`), JSON.stringify({ number: 8, title: 'Mine', state: 'OPEN', url: 'https://github.com/o/r/pull/8', statusCheckRollup: [] }))
  await rig.rpc('prRefresh')
  const set = (kind: string, ref: string) => ask(`work on ${ref}`, [call('laki_bot_focus', { op: 'set', kind, ref }), say('Looked.')])
  await set('spec', sb) // kept to none yet: any
  assert.equal((await me()).focus.ref, sb)
  await rig.rpc('botSet', { id: bot.id, projects: [p.id] })
  // the project taken away since: its spec isn't read any more
  await ask('and a title in it', [call('laki_bot_focus', { op: 'add', items: ['a title'] }), say('Kept.')])
  await ask('is it there?', [body => call('laki_bot_focus', { op: 'mark', ids: [idOf(body, 'a title')], state: 'done', proof: 'Export' }), say('Tried.')])
  assert.match(said(), /failed: Keeper works in .+ only, not in /)
  await set('spec', sa)
  assert.equal((await me()).focus.ref, sa)
  for (const [kind, ref] of [['spec', sb], ['workspace', wb.id], ['pr', 'https://github.com/o/r/pull/7']]) {
    await set(kind, ref)
    assert.match(said(), /failed: Keeper works in .+ only, not in /, kind)
    assert.equal((await me()).focus.ref, sa, 'as it was')
  }
  await set('workspace', wa.id)
  assert.equal((await me()).focus.ref, wa.id)
  await set('pr', 'https://github.com/o/r/pull/8')
  assert.equal((await me()).focus.ref, 'https://github.com/o/r/pull/8')
  await ask('page A then', [call('laki_bot_focus', { op: 'set', kind: 'file', ref: 'page-a.html', items: ['a list'] }), say('Page A.')])
  await rig.rpc('botSet', { id: bot.id, folders: [] })
  await ask('is it in?', [body => call('laki_bot_focus', { op: 'mark', ids: [idOf(body, 'a list')], state: 'done', proof: 'ul' }), say('Tried.')])
  assert.match(said(), /failed: .+page-a\.html: not in its folders of Keeper's/)
  assert.equal((await me()).focus.items[0].state, 'open')
})

test('A125: a page that moves on as it is opened: where it lands is the target’s; another page is not', async t => {
  const { rig, p, ask, me } = await world(t)
  const ws = await rig.rpc('wsNew', { project: p.id, local: true })
  const app = await rig.connect()
  app.notify('view', { tab: null, tabs: [], focused: false, browse: true })
  const relay = setInterval(() => {
    for (const m of app.events.splice(0)) if (m.ev === 'browse') app.call('browseDone', { id: m.req, ok: true, result: { url: `${new URL(m.url ?? m.home).origin}/en/${/other/.test(m.url ?? '') ? 'other' : 'home'}`, title: '', ...(m.op === 'text' && { text: 'Dark mode is on' }) } })
  }, 20)
  t.after(() => clearInterval(relay))
  const url = `http://localhost:${ws.port}`
  const see = (path: string) => [call('laki_browser', { ws: ws.id, op: 'open', url: `${url}/${path}` }), call('laki_browser', { ws: ws.id, op: 'text' })]
  const mark = (body: any) => call('laki_bot_focus', { op: 'mark', ids: [idOf(body, 'dark mode')], state: 'done', proof: 'Dark mode is on' })
  await ask('work on this page', [call('laki_bot_focus', { op: 'set', kind: 'link', ref: `${url}/start`, title: 'Start', items: ['dark mode'] }), say('Ok.')])
  await ask('is it there?', [...see('other'), mark, body => (assert.match(last(body), /failed: not seen in Start/), say('No.'))])
  await ask('look again', [...see('start'), mark, say('It is there.')])
  assert.equal((await me()).focus.items[0].state, 'done')
})

test('A125: a quote from another workspace proves nothing of this one; the same words from its own diff do', async t => {
  const { rig, p, ask, me } = await world(t)
  const [a, b] = [await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' }), await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'two' })]
  const at = async (id: string) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === id).path
  writeFileSync(join(await at(b.id), 'note.txt'), 'UNIQUE731\n')
  const mark = (body: any) => call('laki_bot_focus', { op: 'mark', ids: [idOf(body, 'the marker')], state: 'done', proof: 'UNIQUE731' })
  await ask('work on workspace one', [call('laki_bot_focus', { op: 'set', kind: 'workspace', ref: a.id, title: 'One', items: ['the marker'] }), say('Ok.')])
  await ask('is it there?', [
    call('laki_diff', { ws: b.id }),
    body => (assert.match(JSON.stringify(body.messages), /UNIQUE731/), mark(body)),
    body => (assert.match(last(body), /failed: not seen in One: "UNIQUE731"/), say('It is not there.')),
  ])
  assert.equal((await me()).focus.items[0].state, 'open')
  writeFileSync(join(await at(a.id), 'note.txt'), 'UNIQUE731\n')
  await ask('look again', [call('laki_diff', { ws: a.id }), body => mark(body), say('It is there.')])
  assert.deepEqual([(await me()).focus.items[0].state, (await me()).focus.items[0].proof], ['done', 'UNIQUE731'])
})
