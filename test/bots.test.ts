import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, openrouter, reply, until } from './helpers.ts'

const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] }, { prompt_tokens: 100, completion_tokens: 10, cost: 0.02 })

// Bots (Labs, bots.ts): a Laki AI chat of its own with its About in the system prompt; its tools kept to its projects;
// what it starts says so; its spend a day, off, Bots off and Laki AI off each refuse an ask; the user's only; deleted:
// its folder to the Trash, its workspaces kept
test("bots: a bot is a Laki AI chat of its own: its About, its projects, Created by; its spend a day and off; the user's only; deleted to the Trash", async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  const a = await rig.rpc('projectAdd', { path: rig.repo })
  const other = join(rig.home, 'other')
  execFileSync('git', ['init', '-q', '-b', 'main', other], { env: rig.env })
  writeFileSync(join(other, 'x.txt'), 'x\n')
  execFileSync('git', ['add', '-A'], { cwd: other, env: rig.env })
  execFileSync('git', ['commit', '-qm', 'x'], { cwd: other, env: rig.env })
  const b2 = await rig.rpc('projectAdd', { path: other })

  await assert.rejects(rig.rpc('botAdd', { name: 'Helper' }), /Bots are off: Settings › General › Pages/)
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: ' Helper ', about: 'I fix small things, one workspace each.', icon: '🛠', projects: [a.id] })
  assert.deepEqual([bot.name, bot.icon, bot.projects], ['Helper', '🛠', [a.id]])
  assert.equal(statSync(join(rig.data, 'bots', bot.id)).mode & 0o777, 0o700)
  const two = await rig.rpc('botAdd', { name: 'helper' })
  assert.equal(two.name, 'helper 2', 'a name of its own')
  await assert.rejects(rig.rpc('botSet', { id: bot.id, color: 'mauve', name: 'Renamed' }), /a color: red/)
  assert.equal((await rig.rpc('state')).bots.find((b: any) => b.id === bot.id).name, 'Helper', 'one bad value changes none')
  await assert.rejects(rig.rpc('botSet', { id: bot.id, cap: 5000 }), /0\.01 to 1000 dollars/)

  // its tool calls (bot: its id): another project's refused; one it starts is Created by it; an agent's bot is dropped
  await assert.rejects(rig.rpc('wsNew', { project: b2.id, preset: 'none', name: 'nope', bot: bot.id }), /Helper works in repo only, not in other: its Settings › Projects/)
  const mine = await rig.rpc('wsNew', { project: a.id, preset: 'claude', name: 'mine', bot: bot.id })
  assert.deepEqual((await rig.rpc('state')).workspaces.find((w: any) => w.id === mine.id).fromBot, { id: bot.id, name: 'Helper' })
  const tab = await until(() => rig.tab(mine.id), 'its agent')
  const theirs = await rig.rpc('wsNew', { project: b2.id, preset: 'none', name: 'theirs', bot: bot.id, from: { ws: mine.id, tab: tab.id } })
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === theirs.id).fromBot, undefined, "an agent's: no bot of its own")
  await assert.rejects(rig.rpc('botAsk', { id: bot.id, text: 'hi', from: { ws: mine.id, tab: tab.id } }), /give one of the user's bots a task/)
  await assert.rejects(rig.rpc('botAdd', { name: 'Mine', from: { ws: mine.id, tab: tab.id } }), /make a bot/)

  // an ask: its system prompt says who it is; the tool runs as the bot (another project: the tool's error back to it)
  or.answers.push(call('laki_new_workspace', { project: b2.id, prompt: 'look', preset: 'none', name: 'look' }), call('laki_new_workspace', { project: a.id, prompt: 'fix the typo', preset: 'none', name: 'typo' }), reply({ content: 'Started typo in repo.' }, { prompt_tokens: 100, completion_tokens: 10, cost: 0.02 }))
  assert.deepEqual(await rig.rpc('botAsk', { id: bot.id, text: 'fix the typo' }), { text: 'Started typo in repo.' })
  const sys = or.hits[0].body.messages[0]
  const sysText = typeof sys.content === 'string' ? sys.content : sys.content[0].text
  assert.match(sysText, /You are Helper, one of the user's bots in Laki/)
  assert.match(sysText, /I fix small things, one workspace each\./)
  assert.match(sysText, /You may act only in these projects: repo\./)
  assert.match(or.hits[1].body.messages.at(-1).content, /Helper works in repo only, not in other/)
  const typo = (await rig.rpc('state')).workspaces.find((w: any) => w.id === 'typo')
  assert.deepEqual(typo.fromBot, { id: bot.id, name: 'Helper' })
  const chat = await rig.rpc('aiState', { chat: `bot:${bot.id}` })
  assert.deepEqual(chat.chat.filter((m: any) => m.role !== 'tool').map((m: any) => [m.role, m.text]), [['user', 'fix the typo'], ['ai', 'Started typo in repo.']])
  assert.equal(chat.calls[0].from, 'bots')
  assert.ok(existsSync(join(rig.data, 'bots', bot.id, 'chat.json')), 'its chat in its own folder')
  assert.equal((await rig.rpc('aiState')).chat.length, 0, "the AI page's chat: none of it")
  let v = (await rig.rpc('state')).bots.find((b: any) => b.id === bot.id)
  assert.deepEqual([v.state, v.last, v.unread], ['idle', 'Started typo in repo.', true])
  await rig.rpc('botSet', { id: bot.id, seen: Date.now() })
  v = (await rig.rpc('state')).bots.find((b: any) => b.id === bot.id)
  assert.equal(v.unread, undefined, 'read')
  assert.ok(Math.abs(v.spent.usd - 0.06) < 1e-9, "today's spend")

  // its spend a day, off, Bots off, Laki AI off: refused before anything goes
  await rig.rpc('botSet', { id: bot.id, cap: 0.05 })
  await assert.rejects(rig.rpc('botAsk', { id: bot.id, text: 'again' }), /Helper spent \$0\.06 of its \$0\.05 a day/)
  await rig.rpc('botSet', { id: bot.id, cap: null, off: true })
  await assert.rejects(rig.rpc('botAsk', { id: bot.id, text: 'again' }), /Helper is off/)
  await rig.rpc('botSet', { id: bot.id, off: false })
  await rig.rpc('settingsSet', { ai: { on: false } })
  await assert.rejects(rig.rpc('botAsk', { id: bot.id, text: 'again' }), /Laki AI is off/)
  assert.equal((await rig.rpc('state')).bots, undefined, 'none in the view')
  await rig.rpc('settingsSet', { ai: { on: true }, bots: false })
  await assert.rejects(rig.rpc('botAsk', { id: bot.id, text: 'again' }), /Bots are off/)
  assert.equal(or.hits.length, 3, 'nothing went')
  await rig.rpc('settingsSet', { bots: true })

  // deleted: its folder to the Trash, its chat gone with it, the workspace it started still says so
  await rig.rpc('botRm', { id: bot.id })
  assert.ok(!existsSync(join(rig.data, 'bots', bot.id)))
  const trash = process.platform === 'darwin' ? join(rig.home, '.Trash') : join(rig.data, 'trash')
  assert.ok(trash.startsWith(rig.home) && !trash.startsWith(homedir() + '/.Trash'), "the rig's, never yours")
  const kept = readdirSync(trash).find(n => n.startsWith('bot-Helper-'))
  assert.ok(kept && existsSync(join(trash, kept, bot.id, 'chat.json')), 'its folder in the Trash')
  assert.deepEqual((await rig.rpc('state')).bots.map((b: any) => b.id), [two.id])
  assert.deepEqual((await rig.rpc('state')).workspaces.find((w: any) => w.id === typo.id).fromBot, { id: bot.id, name: 'Helper' })
  await assert.rejects(rig.rpc('aiState', { chat: `bot:${bot.id}` }), /no bot/)
})
