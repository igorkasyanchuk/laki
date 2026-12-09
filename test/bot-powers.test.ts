import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, openrouter, reply, until } from './helpers.ts'

const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
const calls = (...xs: [string, object][]) => reply({ content: '', tool_calls: xs.map(([name, args]) => ({ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } })) })
const text = (m: any) => (typeof m.content === 'string' ? m.content : m.content.map((x: any) => x.text).join(''))
const lastUser = (hit: any) => text(hit.body.messages.findLast((m: any) => m.role === 'user'))
const lastMsg = (hit: any) => (hit ? text(hit.body.messages.at(-1)) : '')
const check = (conclusion: string | null, status = 'COMPLETED') => [{ __typename: 'CheckRun', name: 'ci', status, conclusion }]

// Bot powers (3.8): Laki merges, ships and archives at the user's own word, never the workspace's agent; one card
// otherwise; one question at a time; a typed yes answers the card; the user's words go to an agent verbatim, as theirs
test("bot powers: merge at the user's own word, a card from a routine, failing and running checks; one question; typed answers; archive at once with Restore; Without asking; the user's words relayed once", async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  mkdirSync(rig.env.FAKE_GH)
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found')
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Maintainer', projects: [p.id] })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'deps', bot: bot.id })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  await rig.rpc('botFollow', { id: bot.id, ws: ws.id, on: false }) // its PR's events wake it no more: each turn here is the test's
  const pr = (checks: object[]) => writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), JSON.stringify({ number: 17, title: 'Bump deps', state: 'OPEN', url: 'https://github.com/o/r/pull/17', headRefOid: 'abc', mergeable: 'MERGEABLE', statusCheckRollup: checks }))
  const scanned = (c: string) => until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).pr?.checks === c, `checks ${c}`)
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  const ask = (text: string) => rig.rpc('botAsk', { id: bot.id, text })
  const merges = () => (readFileSync(rig.env.FAKE_LOG, 'utf8').match(/gh pr merge/g) ?? []).length

  // the user's own message, a green PR: merged at once through Laki (prAct), no card, no laki_send to the agent
  pr(check('SUCCESS'))
  await rig.rpc('prRefresh', { ws: ws.id })
  await scanned('pass')
  or.answers.push(call('laki_pr_merge', { ws: ws.id }), reply({ content: 'Merged PR #17.' }))
  await ask('merge it')
  assert.match(lastUser(or.hits.at(-2)), /^\[This message is the user's own\.\]\nmerge it$/)
  assert.equal(merges(), 1)
  assert.ok(!(await chat()).some((m: any) => m.ask), 'no card')

  // the same words from a routine: one card; a typed "yes" is its Yes
  const s = await rig.rpc('scheduleSet', { askBot: bot.id, prompt: 'merge it', when: 'every day at 9am', name: 'Merger' })
  or.answers.push(call('laki_pr_merge', { ws: ws.id })) // the turn ends at the card: no more of the model
  await rig.rpc('scheduleRun', { id: s.id })
  const card = await until(async () => (await chat()).findLast((m: any) => m.ask && m.ask.picked === undefined), 'a card')
  assert.match(lastUser(or.hits.at(-1)), /^\[This is not the user's message: it is from a routine\.\]\n\[Routine: Merger\]/)
  assert.match(card.text, /^Merge PR #17 “Bump deps”\? Its checks passed\.$/)
  assert.equal(merges(), 1)
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended at the card')
  await ask('yes')
  await until(() => merges() === 2, 'merged at the typed yes')
  assert.equal((await chat()).find((m: any) => m.ask?.id === card.ask.id).ask.picked, 'Yes, merge it')

  // failing checks: a merge-anyway card; a typed "no" closes it. Running: merge when they pass sets Merge when green
  pr(check('FAILURE'))
  await rig.rpc('prRefresh', { ws: ws.id })
  await scanned('fail')
  or.answers.push(call('laki_pr_merge', { ws: ws.id }))
  await ask('merge #17')
  assert.match((await chat()).at(-1).text, /^PR #17 “Bump deps”'s checks are failing: merge anyway\?$/)
  await ask('no')
  assert.equal((await chat()).at(-1).text, 'Not merged.')
  pr(check(null, 'IN_PROGRESS'))
  await rig.rpc('prRefresh', { ws: ws.id })
  await scanned('pending')
  or.answers.push(call('laki_pr_merge', { ws: ws.id }))
  await ask('merge #17')
  const run = (await chat()).at(-1)
  assert.match(run.text, /checks are running: merge when they pass\?$/)
  await rig.rpc('projectSet', { id: p.id, config: { pr: { land: true } } }) // the project's Pull requests: merge when green allowed
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: run.ask.id, n: 0 })
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).autoLand, true)
  assert.equal(merges(), 2)

  // one question at a time: a second one in the turn is refused (the same: already asked)
  or.answers.push(calls(['laki_ask', { question: 'Which?', options: ['a', 'b'] }], ['laki_ask', { question: 'And?', options: ['c', 'd'] }], ['laki_ask', { question: 'Which?', options: ['a', 'b'] }]))
  await ask('pick')
  const opened = (await chat()).filter((m: any) => m.ask && m.ask.picked === undefined)
  assert.equal(opened.length, 1)
  const tools = or.hits.at(-1)!.body.messages // the turn ended at the question: its results never went back
  assert.ok(text(tools.at(-1)).startsWith('[This message'), 'no second call to the model')
  // typing something else closes it (answered in words)
  or.answers.push(reply({ content: 'Fine.' }))
  await ask('never mind, do nothing')
  assert.equal((await chat()).find((m: any) => m.ask?.id === opened[0].ask.id).ask.words, true)

  // archive at the user's own word: at once, Restore under it; delete still asks
  or.answers.push(call('laki_archive', { id: ws.id }), reply({ content: '' }))
  await ask('yes, archive deps')
  const done = (await chat()).findLast((m: any) => m.ask?.act?.kind === 'restore')
  assert.equal(done.text, 'Archived deps.')
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).archived, true)
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: done.ask.id, n: 0 })
  assert.ok(!(await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).archived, 'restored')
  or.answers.push(call('laki_delete', { id: ws.id }))
  await ask('delete deps')
  assert.equal((await chat()).at(-1).ask.act.kind, 'delete', 'delete: its card, always')
  await ask('no')

  // Without asking: added from the user's own message, refused from a routine, removed from any turn
  or.answers.push(call('laki_bot_allow', { add: 'merge' }), reply({ content: 'Ticked.' }))
  await ask('when I say ship, merge too')
  assert.deepEqual((await rig.rpc('state')).bots.find((b: any) => b.id === bot.id).allow, ['merge'])
  await rig.rpc('scheduleSet', { id: s.id, prompt: 'allow ship' })
  or.answers.push(call('laki_bot_allow', { add: 'ship' }), reply({ content: 'No.' }))
  await rig.rpc('scheduleRun', { id: s.id })
  await until(() => lastMsg(or.hits.at(-1)).includes("only the user's own message"), 'refused from a routine')
  await assert.rejects(rig.rpc('botAllow', { bot: bot.id, add: 'ship', from: { ws: ws.id, tab: tab.id } }), /what a bot may do without asking/)

  // the user's words, verbatim, into the agent's prompt; the model's text never; once a message
  or.answers.push(call('laki_relay', { target: ws.id, text: 'the model wrote this' }), call('laki_relay', { target: ws.id }), reply({ content: 'Sent.' }))
  await ask('deps: run the migration with --force')
  await until(async () => (await rig.screen(tab.id)).includes('deps: run the migration with --force'), 'typed as theirs')
  assert.ok(!(await rig.screen(tab.id)).includes('the model wrote this'))
  assert.match(lastMsg(or.hits.at(-1)), /their words went to an agent already this turn/)
  // a card shows the words; Send types exactly them
  or.answers.push(call('laki_relay', { target: ws.id, text: 'Merge PR #17 with --squash', card: true }))
  await ask('yes')
  const relay = (await chat()).at(-1)
  assert.equal(relay.text, 'Send to deps\'s agent as you: “Merge PR #17 with --squash”')
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: relay.ask.id, n: 0 })
  await until(async () => (await rig.screen(tab.id)).includes('Merge PR #17 with --squash'), 'sent at Send')
  // a routine can't relay the user's words
  await rig.rpc('scheduleSet', { id: s.id, prompt: 'relay' })
  or.answers.push(call('laki_relay', { target: ws.id }), reply({ content: 'Nothing new' }))
  const before = (await chat()).length
  await rig.rpc('scheduleRun', { id: s.id })
  await until(() => lastMsg(or.hits.at(-1)).includes("not the user's own message"), 'refused from a routine')
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  assert.ok(!(await chat()).slice(before).some((m: any) => m.role === 'ai'), 'Nothing new: no answer shown')
})

// Its own work (3.1–3.6): check-ins at their time, tasks round-trip, the workspaces it started; another bot's message
// (async, wait, hops, the day's cap, an off one, who may message whom); routines at the user's Yes; folders kept inside
// (a symlink out refused, a write in a Read folder refused, delete only at the Yes); artifacts merged with its
// workspaces'; files copied to another bot
test('bot powers: check-ins, tasks, its workspaces; messages between bots; routines at the Yes; folders and artifacts kept inside', async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('botAdd', { name: 'Alpha' })
  const b = await rig.rpc('botAdd', { name: 'Beta' })
  const chatOf = async (id: string) => (await rig.rpc('aiState', { chat: `bot:${id}` })).chat
  const tool = (id: string) => (name: string, args: object) => rig.rpc(name, { ...args, bot: id }) // as its chat's tool would (call() gives its bot)
  const A = tool(a.id)
  // its tools outside its chat's turn: refused (only while its ask works) or an agent's: no
  await assert.rejects(rig.rpc('botWake', { in: '1h', note: 'x' }), /only in a bot's chat/)

  // a check-in: fires once at its time, as Laki's line
  const w = await A('botWake', { in: '2h', note: "look at PR #17's checks" })
  await assert.rejects(A('botWake', { in: '-1h', note: 'x' }), /what time\?|a time to come/)
  assert.equal((await rig.rpc('state')).bots.find((x: any) => x.id === a.id).wakes.length, 1)
  or.answers.push(reply({ content: 'Checked.' }))
  await rig.rpc('scheduleTick', { now: Date.parse(w.at) + 1000 })
  await until(async () => (await chatOf(a.id)).some((m: any) => m.laki && /Your check-in: look at PR #17's checks/.test(m.text)), 'its check-in')
  await until(async () => (await chatOf(a.id)).at(-1)?.text === 'Checked.', 'answered')
  assert.equal((await rig.rpc('state')).bots.find((x: any) => x.id === a.id).wakes, undefined, 'once')

  // tasks round-trip; the Tasks tab's edits through botSet
  const task = (await A('botTasks', { op: 'add', text: 'Review PR #17' })).task
  await A('botTasks', { op: 'set', id: task.id, state: 'waiting' })
  assert.equal((await A('botTasks', { op: 'list' })).tasks[0].state, 'waiting')
  await rig.rpc('botSet', { id: a.id, tasks: [{ id: task.id, text: 'Review PR #17 again', state: 'done' }] })
  assert.deepEqual((await A('botTasks', {})).tasks.map((x: any) => [x.text, x.state]), [['Review PR #17 again', 'done']])
  // its workspaces: the ones it started
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'one', bot: a.id })
  await rig.rpc('botFollow', { id: a.id, ws: ws.id, on: false }) // its events wake it no more: each turn here is the test's
  await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'other' })
  assert.deepEqual((await A('botWorkspaces', {})).map((x: any) => x.id), [ws.id])

  // a message to another bot: async (its answer back as Laki's line), wait (its answer returned), never the user's word
  or.answers.push(call('laki_bot_message', { to: 'beta', text: 'What do you see?', wait: true }), reply({ content: 'I see three PRs.' }), reply({ content: 'Beta sees three PRs.' }))
  await rig.rpc('botAsk', { id: a.id, text: 'ask Beta' })
  assert.equal((await chatOf(a.id)).at(-1).text, 'Beta sees three PRs.')
  const got = (await chatOf(b.id)).find((m: any) => m.role === 'user')
  assert.deepEqual([got.text, got.from], ['What do you see?', { bot: a.id, name: 'Alpha' }])
  assert.match(text(or.hits.at(-2)!.body.messages.at(-1)), /^\[This is not the user's message: it is from Alpha \(another bot\)\.\]/)
  // who may message whom; an off one; itself; Beta closed
  await rig.rpc('botSet', { id: b.id, talk: { closed: true } })
  or.answers.push(call('laki_bot_message', { to: 'Beta', text: 'hi' }), reply({ content: 'It takes none.' }))
  await rig.rpc('botAsk', { id: a.id, text: 'tell Beta hi' })
  assert.match(lastMsg(or.hits.at(-1)), /Beta takes no messages from other bots/)
  await rig.rpc('botSet', { id: b.id, talk: null, off: true })
  or.answers.push(calls(['laki_bot_message', { to: 'Beta', text: 'hi' }], ['laki_bot_message', { to: 'Alpha', text: 'me' }]), reply({ content: 'No.' }))
  await rig.rpc('botAsk', { id: a.id, text: 'again' })
  assert.match(text(or.hits.at(-1)!.body.messages.at(-2)), /Beta is off/)
  assert.match(lastMsg(or.hits.at(-1)), /not to yourself/)
  await rig.rpc('botSet', { id: b.id, off: false })
  // hand-offs: a chain stops at 3 (Alpha → Beta → Gamma → Delta, whose own is refused)
  await rig.rpc('botAdd', { name: 'Gamma' })
  await rig.rpc('botAdd', { name: 'Delta' })
  or.answers.push(call('laki_bot_message', { to: 'Beta', text: 'pass it on', wait: true }), call('laki_bot_message', { to: 'Gamma', text: 'pass it on', wait: true }), call('laki_bot_message', { to: 'Delta', text: 'pass it on', wait: true }), call('laki_bot_message', { to: 'Alpha', text: 'once more' }), reply({ content: 'D.' }), reply({ content: 'G.' }), reply({ content: 'B.' }), reply({ content: 'A.' }))
  await rig.rpc('botAsk', { id: a.id, text: 'start a chain' })
  assert.ok(or.hits.some(h => lastMsg(h).includes('too many hand-offs: ask the user')), 'the fourth hand-off refused')
  assert.equal((await chatOf(a.id)).at(-1).text, 'A.')

  // a routine: its card; the user's Yes saves it as a task asking the bot
  or.answers.push(call('laki_bot_routine', { op: 'add', name: 'PR report', prompt: 'Report on open PRs', when: 'every weekday at 9am', project: p.id }))
  await rig.rpc('botAsk', { id: a.id, text: 'every weekday at 9 tell me about open PRs' })
  const card = (await chatOf(a.id)).at(-1)
  assert.match(card.text, /^Add Alpha's routine “PR report”: every weekday at 9am, “Report on open PRs”\?$/)
  assert.ok(!(await rig.rpc('state')).schedules.some((s: any) => s.askBot === a.id), 'nothing until the Yes')
  await rig.rpc('aiAnswer', { chat: `bot:${a.id}`, id: card.ask.id, n: 0 })
  assert.equal((await rig.rpc('state')).schedules.find((s: any) => s.askBot === a.id).name, 'PR report')

  // folders: checked as they're set; reads, searches and writes inside; a symlink out and a Read folder's write refused
  const docs = join(rig.home, 'docs')
  const out = join(rig.home, 'out')
  mkdirSync(join(docs, 'sub'), { recursive: true })
  mkdirSync(out)
  writeFileSync(join(docs, 'sub', 'plan.md'), '# Plan\nship the totals fix\n')
  writeFileSync(join(rig.home, 'secret.txt'), 'nope')
  symlinkSync(join(rig.home, 'secret.txt'), join(docs, 'leak.txt'))
  await assert.rejects(rig.rpc('botSet', { id: a.id, folders: [{ path: rig.data }] }), /not Laki's data folder/)
  await assert.rejects(rig.rpc('botSet', { id: a.id, folders: [{ path: '/' }] }), /not that one/)
  await rig.rpc('botSet', { id: a.id, folders: [{ path: docs }, { path: out, write: true }] })
  assert.deepEqual((await A('botFiles', { op: 'search', pattern: 'totals' })).hits, ['sub/plan.md:2: ship the totals fix'])
  assert.match((await A('botRead', { path: 'sub/plan.md' })).text, /^# Plan/)
  await assert.rejects(A('botRead', { path: 'leak.txt' }), /not in its folders/)
  await assert.rejects(A('botWrite', { path: join(docs, 'x.md'), text: 'x' }), /not in a Read & write folder/)
  await A('botWrite', { path: join(out, 'notes.md'), text: 'hello' })
  assert.equal(readFileSync(join(out, 'notes.md'), 'utf8'), 'hello')
  // delete: a card; the file goes only at the Yes
  or.answers.push(call('laki_bot_files', { op: 'delete', path: join(out, 'notes.md') }))
  await rig.rpc('botAsk', { id: a.id, text: 'delete notes.md' })
  const del = (await chatOf(a.id)).at(-1)
  assert.ok(existsSync(join(out, 'notes.md')))
  await rig.rpc('aiAnswer', { chat: `bot:${a.id}`, id: del.ask.id, n: 0 })
  assert.ok(!existsSync(join(out, 'notes.md')), 'to the Trash at the Yes')

  // artifacts: its own, newest first, then its workspaces'; files copied to another bot
  await A('botArtifact', { name: 'report.md', text: '# Week' })
  await assert.rejects(A('botArtifact', { name: 'x', path: join(rig.home, 'secret.txt') }), /not in its folders/)
  const arts = await rig.rpc('botArtifacts', { id: a.id })
  assert.deepEqual(arts.map((x: any) => [x.name, x.from]), [['report.md', 'Alpha']])
  or.answers.push(call('laki_bot_message', { to: 'Beta', text: 'see the report', files: [join(rig.data, 'bots', a.id, 'artifacts', 'report.md')] }), reply({ content: 'Sent.' }), reply({ content: 'Read it.' }))
  await rig.rpc('botAsk', { id: a.id, text: 'send Beta the report' })
  await until(async () => (await rig.rpc('botArtifacts', { id: b.id })).some((x: any) => x.from === 'from Alpha'), 'a copy in its Artifacts')
  await assert.rejects(rig.rpc('botArtifactRm', { id: b.id, path: join(rig.home, 'secret.txt') }), /only its own artifacts/)
})
