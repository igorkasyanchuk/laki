// K1–K10, the bot kit: quick prompts, quiet hours (a routine skipped, quietTill), notifications, the wake-up model
// (a routine's turn on it, yours on the main one), a search of its chats, Export, Import (a profile and a project not
// here left out, routines off) and Duplicate (with your memory lines)
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { quietTill, restTill } from '../src/shared/types.ts'
import { fileSafe } from '../src/daemon/botKit.ts'
import { BOT_KEY, fresh, openrouter, reply, sleep, until } from './helpers.ts'

test('quietTill: inside, outside, past midnight, unset or the same', () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 14, h, m).getTime()
  assert.equal(quietTill({ from: '22:00', to: '08:00' }, at(23)), '08:00')
  assert.equal(quietTill({ from: '22:00', to: '08:00' }, at(7, 59)), '08:00')
  assert.equal(quietTill({ from: '22:00', to: '08:00' }, at(8)), undefined)
  assert.equal(quietTill({ from: '12:00', to: '13:30' }, at(13, 10)), '13:30')
  assert.equal(quietTill({ from: '12:00', to: '13:30' }, at(11)), undefined)
  assert.equal(quietTill({ from: '12:00', to: '12:00' }, at(12)), undefined)
  assert.equal(quietTill(undefined, at(12)), undefined)
})

test('restTill: a snooze ahead wins (another day: its weekday), a past one falls back to quiet hours', () => {
  const at = (h: number, m = 0, day = 14) => new Date(2026, 11, day, h, m).getTime()
  assert.equal(restTill({ snooze: at(17, 39) }, at(15)), '17:39')
  assert.equal(restTill({ snooze: at(9, 0, 15) }, at(15)), 'Tue 09:00')
  assert.equal(restTill({ snooze: at(14), quiet: { from: '22:00', to: '07:00' } }, at(15)), undefined, 'past, outside quiet hours')
  assert.equal(restTill({ snooze: at(14), quiet: { from: '12:00', to: '18:00' } }, at(15)), '18:00', 'past: quiet hours count')
  assert.equal(restTill({ snooze: at(16), quiet: { from: '12:00', to: '18:00' } }, at(15)), '16:00', 'a snooze ahead says its own time')
})

test('bot kit: prompts, quiet hours, notify, wake-up model, search, export, import, duplicate', async t => {
  const or = await openrouter(t, [], () => reply({ content: 'Hi there, the needle is here.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_RUN_ENDED_MS: '200' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Helper', projects: [p.id], prompts: [{ label: 'Status', text: 'Where do my tasks stand?' }] })
  assert.deepEqual(bot.prompts, [{ label: 'Status', text: 'Where do my tasks stand?' }])
  const runs = async (id: string) => ((await rig.rpc('state')).runs ?? []).filter((r: any) => r.schedule === id)
  const idle = () => until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')

  // checked: 8 prompts at most, each with its text; quiet as HH:MM, not the same; notify one of three
  await assert.rejects(rig.rpc('botSet', { id: bot.id, prompts: Array.from({ length: 9 }, (_, i) => ({ label: `p${i}`, text: 'x' })) }), /8 quick prompts at most/)
  await assert.rejects(rig.rpc('botSet', { id: bot.id, prompts: [{ label: 'empty', text: ' ' }] }), /its text/)
  await assert.rejects(rig.rpc('botSet', { id: bot.id, quiet: { from: '25:00', to: '08:00' } }), /HH:MM/)
  await assert.rejects(rig.rpc('botSet', { id: bot.id, quiet: { from: '08:00', to: '08:00' } }), /not the same/)
  await assert.rejects(rig.rpc('botSet', { id: bot.id, notify: 'loud' }), /all, asks or off/)
  const set = await rig.rpc('botSet', { id: bot.id, notify: 'asks', model: 'main/model', wakeModel: 'cheap/model', prompts: [{ text: 'Review the open PRs and tell me what you found' }] })
  assert.equal(set.notify, 'asks')
  assert.equal(set.prompts[0].label, 'Review the open PRs and tell') // no label: its first words
  assert.equal((await rig.rpc('botSet', { id: bot.id, notify: 'all' })).notify, undefined)

  // the wake-up model: your message on its main model, a routine's turn on the wake-up one
  await rig.rpc('botAsk', { id: bot.id, text: 'hello, find the needle' })
  assert.equal(or.hits.at(-1)!.body.model, 'main/model')
  const s = await rig.rpc('scheduleSet', { askBot: bot.id, prompt: 'check in', when: 'every day at 9am', name: 'Morning', project: p.id })
  await rig.rpc('scheduleRun', { id: s.id })
  await until(() => or.hits.length === 2, 'the routine asked')
  assert.equal(or.hits.at(-1)!.body.model, 'cheap/model')
  await idle()

  // search: your words and its answers, any case; two letters at least
  const hits = await rig.rpc('botSearch', { id: bot.id, q: 'NEEDLE' })
  assert.ok(hits.some((h: any) => h.where === 'chat' && h.role === 'user' && /find the needle/.test(h.text)), 'your message')
  assert.ok(hits.some((h: any) => h.role === 'ai' && /the needle is here/.test(h.text)), 'its answer')
  assert.deepEqual(await rig.rpc('botSearch', { id: bot.id, q: 'nowhere to be found' }), [])
  await assert.rejects(rig.rpc('botSearch', { id: bot.id, q: 'x' }), /two letters/)

  // quiet hours now: a routine skipped, saying why; the view says till when
  const hm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const q = { from: hm(new Date(Date.now() - 3600e3)), to: hm(new Date(Date.now() + 3600e3)) }
  await rig.rpc('botSet', { id: bot.id, quiet: q })
  assert.equal((await rig.rpc('state')).bots.find((b: any) => b.id === bot.id).quietTill, q.to)
  const before = or.hits.length
  await rig.rpc('scheduleRun', { id: s.id })
  const skipped = await until(async () => (await runs(s.id)).find((r: any) => r.skipped), 'skipped')
  assert.match(skipped.what, /its quiet hours, till/)
  assert.equal(or.hits.length, before, 'no ask')

  // Export: its setup, its projects and routines by name; never its level; your memory only when asked
  await rig.rpc('botSet', { id: bot.id, never: true, capMonth: 60, memoryAdd: 'likes short reports' }) // Remember this: added to the list as it is
  await assert.rejects(rig.rpc('botSet', { id: bot.id, memoryAdd: ' ' }), /a line to remember/)
  const file = await rig.rpc('botExport', { id: bot.id })
  assert.equal(file.laki, 'bot')
  assert.equal(file.bot.name, 'Helper')
  assert.deepEqual(file.bot.quiet, q)
  assert.equal(file.bot.wakeModel, 'cheap/model')
  assert.equal(file.bot.level, undefined)
  assert.equal(file.bot.capMonth, 60)
  assert.equal(file.bot.never, undefined, 'Never ask me: set in the app')
  assert.deepEqual(file.projects, [p.name])
  assert.deepEqual(file.routines, [{ name: 'Morning', prompt: 'check in', when: 'every day at 9am', project: p.name }])
  assert.equal(file.memory, undefined)

  // Duplicate: a new name, the same setup, your memory line, its routine off
  const copy = await rig.rpc('botCopy', { id: bot.id })
  assert.equal(copy.name, 'Helper 2')
  const st = await rig.rpc('state')
  const made = st.bots.find((b: any) => b.id === copy.id)
  assert.deepEqual(made.projects, [p.id])
  assert.deepEqual([made.wakeModel, made.capMonth], ['cheap/model', 60])
  assert.deepEqual(made.memory.map((m: any) => m.text), ['likes short reports'])
  const its = st.schedules.filter((x: any) => x.askBot === copy.id)
  assert.equal(its.length, 1)
  assert.equal(its[0].on, false)

  // Import from its JSON: a profile and a project this Mac lacks left out, said; a file that isn't one refused
  const other = { ...file, bot: { ...file.bot, name: 'Visitor', preset: 'gone profile' }, projects: [p.name, 'Nope'] }
  const r = await rig.rpc('botImport', { file: JSON.stringify(other) })
  assert.equal(r.name, 'Visitor')
  assert.deepEqual(r.missed, ['Nope', 'the profile gone profile'])
  assert.equal(r.routines, 1)
  await assert.rejects(rig.rpc('botImport', { file: { laki: 'settings' } }), /isn't a bot file/)
  await assert.rejects(rig.rpc('botImport', { file: { laki: 'bot', v: 1, bot: { about: 'no name' } } }), /a name for the bot/)
  await assert.rejects(rig.rpc('botImport', { file: { laki: 'bot', v: 1, bot: { name: 'X' }, projects: 'web' } }), /its projects: a list/)
})

test('bot files: snooze, add files, storage, a quick prompt added, spend in the view, the CLI', async t => {
  const or = await openrouter(t, [], () => reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Keeper' })
  const view = async () => (await rig.rpc('state')).bots.find((b: any) => b.id === bot.id)

  // L7: snooze: a time ahead, a week at most; resting shows in the view; null ends it
  await assert.rejects(rig.rpc('botSet', { id: bot.id, snooze: Date.now() - 1000 }), /a time ahead/)
  await assert.rejects(rig.rpc('botSet', { id: bot.id, snooze: Date.now() + 8 * 86400e3 }), /a week at most/)
  await assert.rejects(rig.rpc('botSet', { id: bot.id, snooze: '2h' }), /a time ahead/)
  await rig.rpc('botSet', { id: bot.id, snooze: Date.now() + 3600e3 })
  assert.match((await view()).quietTill, /^\d\d:\d\d$|^\w{3} \d\d:\d\d$/)
  await rig.rpc('botSet', { id: bot.id, snooze: null })
  assert.equal((await view()).quietTill, undefined)
  assert.equal((await view()).snooze, undefined)

  // L6: promptAdd: one more, onto what it has; 8 at most
  await rig.rpc('botSet', { id: bot.id, promptAdd: { label: 'Status', text: 'Where do we stand?' } })
  assert.deepEqual((await rig.rpc('botSet', { id: bot.id, promptAdd: { label: '', text: 'Check the inbox' } })).prompts.map((x: any) => x.label), ['Status', 'Check the inbox'])

  // L9: your files into its artifacts, from/you/<day>; a taken name gets -2; L8: the CLI's add
  const a = await rig.rpc('botFileAdd', { id: bot.id, name: '../notes.md', data: Buffer.from('# hi').toString('base64') })
  assert.match(a.saved, /artifacts\/from\/you\/\d{4}-\d\d-\d\d\/notes\.md$/)
  const b = await rig.rpc('botFileAdd', { id: bot.id, name: 'notes.md', data: Buffer.from('# again').toString('base64') })
  assert.match(b.saved, /notes-2\.md$/)
  await assert.rejects(rig.rpc('botFileAdd', { id: bot.id, name: 'x' }), /a file up to 25 MB/)
  const arts = await rig.rpc('botArtifacts', { id: bot.id })
  assert.ok(arts.some((x: any) => x.path === a.saved), 'listed in its Artifacts tab')
  const f = join(rig.repo, 'brief.txt')
  writeFileSync(f, 'the brief')
  const add = await rig.cli('bot', 'artifacts', 'Keeper', 'add', f)
  assert.equal(add.code, 0, add.err)
  assert.match(add.out, /added .*brief\.txt/)

  // L10: its folder by part
  const d = await rig.rpc('botDisk', { id: bot.id })
  assert.ok(d.artifacts >= 'the brief'.length + 4 + 7, 'the files added count')
  assert.ok(d.total >= d.artifacts + d.chat)

  // L1-L3: the CLI's memory, chat, search, cost and set's new flags
  assert.equal((await rig.cli('bot', 'memory', 'Keeper', 'add', 'Ship', 'on', 'Fridays')).code, 0)
  assert.match((await rig.cli('bot', 'memory', 'Keeper')).out, /^- Ship on Fridays$/m)
  await rig.rpc('botAsk', { id: bot.id, text: 'remember the falcon' })
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  const chat = await rig.cli('bot', 'chat', 'Keeper', '--last', '2')
  assert.match(chat.out, /You: remember the falcon\n\nKeeper: Noted\./)
  assert.match((await rig.cli('bot', 'search', 'Keeper', 'falcon')).out, /you: remember the falcon/)
  assert.match((await rig.cli('bot', 'cost', 'Keeper')).out, /^today: \$/m)
  const set = await rig.cli('bot', 'set', 'Keeper', '--quiet', '22:00-07:00', '--notify', 'asks', '--cap', '3', '--snooze', '2h')
  assert.equal(set.code, 0, set.err)
  const v = await view()
  assert.deepEqual(v.quiet, { from: '22:00', to: '07:00' })
  assert.equal(v.notify, 'asks')
  assert.equal(v.cap, 3)
  assert.equal(v.capDay, 3, 'its spend a day, in the view')
  assert.ok(v.snooze > Date.now() + 3500e3)
  assert.match((await rig.cli('bot', 'set', 'Keeper', '--quiet', '22-7')).err, /--quiet 22:00-08:00/)
  assert.match((await rig.cli('bot', 'set', 'Keeper', '--snooze', '0h')).err, /--snooze 2h, 30m, or off/)
  for (const k of ['--cap', '--cap-month']) assert.match((await rig.cli('bot', 'set', 'Keeper', k, '80usd')).err, /dollars, as 5, or off/)
  assert.equal((await rig.rpc('state')).bots.find((b: any) => b.name === 'Keeper').cap, 3, 'a slip takes no limit away')
  assert.equal((await rig.cli('bot', 'set', 'Keeper', '--quiet', 'off', '--snooze', 'off', '--cap', 'off')).code, 0)
  const w = await view()
  assert.equal(w.quiet, undefined)
  assert.equal(w.snooze, undefined)
  assert.equal(w.capDay, undefined)
})

test("A95: a bot's files named in any script keep their names; two that clean to one name are two files; the same name again replaces it", async t => {
  // Cyrillic; Japanese; accented, decomposed as macOS hands it; Thai with its marks; out of the folder, hidden
  for (const [asked, got] of [['\u0417\u0432\u0456\u0442.md', '\u0417\u0432\u0456\u0442.md'], ['\u5831\u544a.html', '\u5831\u544a.html'], ['re\u0301sume\u0301.md', 'r\u00e9sum\u00e9.md'], ['\u0e17\u0e35\u0e48.txt', '\u0e17\u0e35\u0e48.txt'], ['../x', 'x'], ['.hidden', 'hidden'], ['a:b?.md', 'a-b-.md'], ['..', '']]) assert.equal(fileSafe(asked), got)
  const rig = await fresh(t)
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  const save = async (name: string, text: string) => (await rig.rpc('botArtifact', { bot: bot.id, botKey: BOT_KEY, name, text })).saved.split('/').at(-1)
  const files = [['\u0417\u0432\u0456\u0442.md', 'one'], ['\u041e\u0433\u043b\u044f\u0434.md', 'two'], ['Q1: plan.md', 'three'], ['Q1? plan.md', 'four']]
  const saved: string[] = []
  for (const [name, text] of files) saved.push(await save(name, text))
  assert.deepEqual(saved, ['\u0417\u0432\u0456\u0442.md', '\u041e\u0433\u043b\u044f\u0434.md', 'Q1- plan.md', 'Q1- plan-2.md'])
  const dir = join(rig.data, 'bots', bot.id, 'artifacts')
  assert.deepEqual(saved.map(f => readFileSync(join(dir, f), 'utf8')), files.map(f => f[1]), 'each its own text')
  assert.equal(await save(files[0][0], 'again'), saved[0])
  assert.equal(readFileSync(join(dir, saved[0]), 'utf8'), 'again')
  assert.equal(readdirSync(dir).filter(f => f.endsWith('.md')).length, 4)
  await assert.rejects(save('inbox', 'x'), /not its inbox/)
})

// F74: tasks by the first of their ids, an ask in a thread, from stdin and not waited for, Stop; an agent's refused
test('laki bot from the terminal: tasks add, done and give, ask - --thread --no-wait, chat --thread, stop', async t => {
  let slow = 0
  const or = await openrouter(t, [], () => ({ ...reply({ content: 'Noted.' }), ...(slow && { delay: slow }) }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Keeper' })
  const other = await rig.rpc('botAdd', { name: 'Second' })
  const view = async (id = bot.id) => (await rig.rpc('state')).bots.find((b: any) => b.id === id)
  const cli = (...a: string[]) => rig.cli('bot', ...a)
  const ok = async (...a: string[]) => (r => (assert.equal(r.code, 0, r.err), r.out.trim()))(await cli(...a))

  assert.match(await ok('tasks', 'Keeper', 'add', 'Ship the login', '--pri', 'high'), /^added \w{4}: Ship the login$/)
  await ok('tasks', 'Keeper', 'add', 'Then the docs')
  const [a, b] = (await view()).tasks
  assert.deepEqual([a.text, a.pri, b.pri], ['Ship the login', 'high', undefined])
  await rig.rpc('botTasks', { bot: bot.id, botKey: BOT_KEY, op: 'set', id: b.id, state: 'waiting', waitOn: 'ci', waitNote: 'the nightly', after: [a.id] })
  const rows = (await ok('tasks', 'Keeper')).split('\n')
  assert.equal(rows[0], `${a.id.slice(0, 4)} [ ] (high) Ship the login`)
  assert.match(rows[1], new RegExp(`^${b.id.slice(0, 4)} \\[…\\] Then the docs  waits on CI for .+: the nightly  after ${a.id.slice(0, 4)}$`))
  assert.match((await cli('tasks', 'Keeper', 'done', 'zz')).err, /which task\?.*none starts with zz/)
  assert.match((await cli('tasks', 'Keeper', 'add', 'x', '--pri', 'soon')).err, /pri: high, normal or low/)
  assert.match((await cli('tasks', 'Keeper', 'add', 'x', '--due', 'one day')).err, /due: /) // A342: its value, never the task's words
  await ok('tasks', 'Keeper', 'done', a.id.slice(0, 4))
  assert.equal((await view()).tasks.find((x: any) => x.id === a.id).state, 'done')
  await ok('tasks', 'Keeper', 'give', b.id.slice(0, 4), 'second')
  assert.deepEqual([(await view()).tasks.at(-1).gave.bot, (await view(other.id)).tasks[0].text], [other.id, 'Then the docs']) // A186: it stays, with that bot

  // two ids that start the same: told apart, and a short one refused
  await rig.stop()
  const file = join(rig.data, 'state.json')
  const st = JSON.parse(readFileSync(file, 'utf8'))
  st.bots.find((x: any) => x.id === bot.id).tasks = [['abcd1111', 'One'], ['abcd2222', 'Two']].map(([id, text]) => ({ id, text, state: 'open', at: 1 }))
  writeFileSync(file, JSON.stringify(st))
  await rig.start()
  assert.equal(await ok('tasks', 'Keeper'), 'abcd1 [ ] One\nabcd2 [ ] Two')
  assert.match((await cli('tasks', 'Keeper', 'done', 'abcd')).err, /abcd is 2 tasks: abcd1, abcd2/)

  // a thread by its title, the text on stdin
  await ok('ask', 'Keeper', 'hello')
  const at = (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat.find((m: any) => m.role === 'user').at
  const th = await rig.rpc('botThread', { id: bot.id, op: 'new', title: 'Login work', from: at })
  assert.match((await cli('ask', 'Keeper', 'x', '--thread', 'login work')).err, /no open thread “login work” of Keeper\. Open:\n +t\w+ +Login work/)
  const piped = await rig.cliIn('line one\nline two\n', 'bot', 'ask', 'Keeper', '-', '--thread', 'Login work')
  assert.deepEqual([piped.code, piped.out.trim()], [0, 'Noted.'], piped.err)
  assert.match(await ok('chat', 'Keeper', '--thread', th.id), /You: line one\nline two\n\nKeeper: Noted\./)

  // not waited for: back while the model still thinks; the next one queues; Stop ends it
  slow = 60_000
  assert.match(await ok('ask', 'Keeper', 'think long', '--no-wait'), /^asked in its chat: laki bot chat Keeper$/)
  const busy = () => rig.rpc('aiState', { chat: `bot:${bot.id}` }).then((s: any) => s.busy)
  assert.ok(await busy(), 'still answering')
  assert.match(await ok('ask', 'Keeper', 'and this', '--no-wait'), /^queued in its chat \(1 waiting\)/)
  await rig.rpc('aiUnqueue', { chat: `bot:${bot.id}`, i: 0 })
  await ok('stop', 'Keeper')
  await until(async () => !(await busy()), 'stopped')

  // an agent asks for its workspace, and no more
  slow = 0
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const from = { ws: ws.id, tab: (await rig.tab(ws.id)).id }
  await assert.rejects(rig.rpc('botTask', { id: bot.id, op: 'add', text: 'x', from }), /an agent can't change the tasks/)
  await assert.rejects(rig.rpc('botStop', { id: bot.id, from }), /an agent can't stop/)
  await assert.rejects(rig.rpc('botAsk', { id: bot.id, text: 'x', thread: th.id, from }), /an agent can't pick one of Keeper's threads/)
  assert.equal((await rig.rpc('botAsk', { id: bot.id, text: 'x', from })).text, 'Noted.')
})

// A191: a deleted bot is kept 30 days, whole but for its secrets, and comes back the same, off
test('A191: a deleted bot comes back with its id, instructions, memory, tasks, threads and routines, off; no secret kept; a taken name; past 30 days to the Trash; a bad key, an agent or a bot refused', async t => {
  const rig = await fresh(t)
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Keeper', instructions: 'Short reports, links first.', projects: [p.id] })
  const helper = await rig.rpc('botAdd', { name: 'Hand' })
  await rig.rpc('botSet', { id: helper.id, under: bot.id })
  await rig.rpc('botSet', { id: bot.id, memoryAdd: 'I like tea' })
  const as = { bot: bot.id, botKey: BOT_KEY }
  const task = (await rig.rpc('botTasks', { ...as, op: 'add', text: 'Watch the PRs' })).task
  const th = await rig.rpc('botThread', { id: bot.id, op: 'new', title: 'cart' })
  const secret = ['not', 'a', 'real', 'value'].join('-')
  await rig.rpc('botVaultSet', { id: bot.id, name: 'SHOP_KEY', value: secret, sites: ['shop.example'] })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'yours' })
  await rig.rpc('botKeepWs', { id: bot.id, ws: ws.id })
  const daily = await rig.rpc('scheduleSet', { askBot: bot.id, prompt: 'look', when: 'every day at 9am', name: 'Daily' })
  const off = await rig.rpc('scheduleSet', { askBot: bot.id, prompt: 'look', when: 'every day at 9am', name: 'Rested' })
  await rig.rpc('scheduleSet', { id: off.id, on: false })
  const its = async () => (await rig.rpc('state')).bots.find((x: any) => x.id === bot.id)
  const was = await its()

  await rig.rpc('botRm', { id: bot.id })
  assert.equal(await its(), undefined)
  const l = await rig.rpc('botTrashList')
  assert.deepEqual([l.days, l.bots.map((x: any) => [x.name, x.secrets])], [30, [['Keeper', 1]]])
  const kept = join(rig.data, 'bots-deleted', l.bots[0].key)
  assert.deepEqual([statSync(kept).mode & 0o777, statSync(join(kept, 'bot.json')).mode & 0o777], [0o700, 0o600])
  for (const f of readdirSync(kept, { recursive: true, encoding: 'utf8' }).filter(f => statSync(join(kept, f)).isFile())) assert.ok(!readFileSync(join(kept, f), 'utf8').includes(secret), f)
  const rows = async () => Object.fromEntries((await rig.rpc('state')).schedules.map((s: any) => [s.name, [s.on, s.pausedWhy]]))
  assert.deepEqual(await rows(), { Daily: [false, 'its bot is gone'], Rested: [false, 'its bot is gone'] })
  for (const key of ['../bots', `${l.bots[0].key}/..`, 'x', '', `${bot.id}-1`]) await assert.rejects(rig.rpc('botRestore', { key }), /no such deleted bot/, key)
  const from = { ws: ws.id, tab: (await until(() => rig.tab(ws.id), 'its agent')).id }
  await assert.rejects(rig.rpc('botRestore', { key: l.bots[0].key, from }), /can't bring back one of the user's bots/)
  await assert.rejects(rig.rpc('botTrashList', { from }), /can't list the user's deleted bots/)

  // its name taken meanwhile: a number; the rest as it was
  await rig.rpc('botAdd', { name: 'keeper' })
  const r = await rig.rpc('botRestore', { key: l.bots[0].key })
  assert.deepEqual([r.id, r.name, r.routines, r.secrets], [bot.id, 'Keeper 2', 1, ['SHOP_KEY']])
  const now = await its()
  assert.deepEqual([now.off, now.instructions, now.memory.map((m: any) => m.text), now.tasks.map((x: any) => x.id), now.threads.map((x: any) => x.id)], [true, was.instructions, ['I like tea'], [task.id], [th.id]])
  assert.deepEqual(await rows(), { Daily: [true, undefined], Rested: [false, undefined] })
  assert.ok((await rig.rpc('state')).schedules.find((s: any) => s.id === daily.id).next > Date.now())
  assert.equal((await rig.rpc('state')).bots.find((x: any) => x.id === helper.id).under, bot.id)
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).keptBy.id, bot.id)
  assert.deepEqual((await rig.rpc('botTrashList')).bots, [])

  // deleted again from the terminal, back by name; then past its 30 days: the Trash
  assert.match((await rig.cli('bot', 'rm', 'Keeper 2')).out, /laki bot restore "Keeper 2"/)
  assert.match((await rig.cli('bot', 'restore', 'Keeper 2')).out, /Keeper 2 is back, off/)
  await rig.rpc('botRm', { id: bot.id })
  await rig.rpc('scheduleTick', { now: Date.now() + 29 * 86400e3 })
  assert.equal((await rig.rpc('botTrashList')).bots.length, 1)
  await rig.rpc('scheduleTick', { now: Date.now() + 31 * 86400e3 })
  assert.deepEqual((await rig.rpc('botTrashList')).bots, [])
  const trash = process.platform === 'darwin' ? join(rig.home, '.Trash') : join(rig.data, 'trash')
  assert.ok(readdirSync(trash).some(n => /^bot-Keeper-2-\d+$/.test(n) && existsSync(join(trash, n, bot.id, 'bot.json'))))
})

test('A191: a bot deleted while it answers comes back too; a task it gave away and that ended meanwhile is done; what waited to be asked of it is not asked again', async t => {
  const or = await openrouter(t, [], body => (/slow one/.test(JSON.stringify(body.messages.at(-1))) ? { slow: true } : reply({ content: 'Ok.' })))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Keeper' })
  const other = await rig.rpc('botAdd', { name: 'Hand' })
  const task = (await rig.rpc('botTask', { id: bot.id, op: 'add', text: 'Watch the PRs' })).task
  await rig.rpc('botTaskGive', { id: bot.id, task: task.id, to: other.id })
  const s = await rig.rpc('scheduleSet', { askBot: bot.id, prompt: 'look', when: 'every day at 9am', name: 'Daily' })
  const ask = rig.rpc('botAsk', { id: bot.id, text: 'a slow one' }).catch(() => {})
  await until(async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'at work')
  await rig.rpc('scheduleRun', { id: s.id })
  const at = join(rig.data, 'bots', bot.id)
  await until(() => existsSync(join(at, 'asks.json')), 'the routine waits in its line')
  await rig.rpc('botRm', { id: bot.id })
  await ask
  await sleep(300)
  const row = (await rig.rpc('state')).bots.find((b: any) => b.id === other.id).tasks[0]
  await rig.rpc('botTask', { id: other.id, op: 'done', task: row.id })
  await rig.rpc('botRestore', { key: (await rig.rpc('botTrashList')).bots[0].key })
  const back = (await rig.rpc('state')).bots.find((b: any) => b.id === bot.id)
  assert.deepEqual([back.name, back.tasks[0].state, back.tasks[0].gave], ['Keeper', 'done', undefined])
  assert.match(readFileSync(join(at, 'chat.json'), 'utf8'), /a slow one/)
  assert.ok(!existsSync(join(at, 'asks.json')))
})
