import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { BOT_KEY, fresh, openrouter, reply, until } from './helpers.ts'

const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })

test("A198: a merged, clean workspace: build leftovers don't hold its archive, other ignored files are named before the Yes; its idle agent sleeps after 30 minutes", async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  const gh = rig.env.FAKE_GH
  mkdirSync(gh, { recursive: true })
  writeFileSync(join(gh, 'pr.json'), 'no pull requests found')
  const git = (...a: string[]) => execFileSync('git', a, { cwd: rig.repo, env: rig.env, encoding: 'utf8' }).trim()
  writeFileSync(join(rig.repo, '.gitignore'), 'out/\nnode_modules/\n*.log\n.env\n.claude/\n')
  git('add', '-A')
  git('commit', '-qm', 'ignores')
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true, ai: { on: true } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Tidy', projects: [p.id] })
  const wsOf = async (id: string) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === id)
  const make = async (name: string, files: string[], n: number, state = 'MERGED') => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name, bot: bot.id, botKey: BOT_KEY })
    const { path, branch } = await wsOf(ws.id)
    await rig.rpc('botFollow', { id: bot.id, ws: ws.id, on: false })
    for (const f of files) mkdirSync(join(path, f, '..'), { recursive: true }), writeFileSync(join(path, f), 'x')
    writeFileSync(join(gh, `pr-${branch.replace(/\//g, '_')}.json`), JSON.stringify({ number: n, title: name, state, url: `https://github.com/o/r/pull/${n}`, headRefOid: git('rev-parse', branch), ...(state === 'MERGED' && { mergedAt: new Date(Date.now() + 1000).toISOString() }), statusCheckRollup: [] }))
    await rig.rpc('prRefresh', { ws: ws.id })
    await until(async () => (await wsOf(ws.id)).pr?.state === state, `${name}'s PR`)
    return { id: ws.id, path }
  }
  const BUILT = ['node_modules/a.js', 'out/main.js', 'npm.log']
  const built = await make('built', BUILT, 1)
  const open = await make('open', BUILT, 2, 'OPEN')
  const kept = await make('kept', [...BUILT, '.env', '.claude/settings.local.json'], 3)

  assert.equal((await rig.rpc('wsPeek', { id: built.id })).ignored, undefined, 'all of it made again by a build')
  assert.deepEqual((await rig.rpc('wsPeek', { id: open.id })).ignored.sort(), ['npm.log', 'out'], 'not merged: as before')
  assert.deepEqual((await rig.rpc('wsPeek', { id: kept.id })).ignored.sort(), ['.claude', '.env'])

  // Laki AI: the card names them first; its Yes archives; one that came since: not
  const ask = async (id: string, text = 'archive it') => {
    or.answers.push(call('laki_archive', { id }))
    await rig.rpc('aiAsk', { text })
    return (await rig.rpc('aiState')).chat.at(-1)
  }
  const one = await ask(built.id)
  assert.match(one.text, /^Archive the workspace “built”\? Its PR is merged\. Its agents/)
  await rig.rpc('aiAnswer', { id: one.ask.id, n: 0 })
  assert.equal((await wsOf(built.id)).archived, true, 'one Yes')
  const two = await ask(kept.id)
  assert.match(two.text, /Its PR is merged\. Goes for good: 2 ignored files[^.]*\.(?:claude|env)/)
  writeFileSync(join(kept.path, 'out', '.env'), 'x') // in a build folder: not looked in, as with dist
  mkdirSync(join(kept.path, 'sub'))
  writeFileSync(join(kept.path, 'sub', '.env'), 'new')
  await assert.rejects(rig.rpc('aiAnswer', { id: two.ask.id, n: 0 }), /1 ignored file that archiving would lose/)
  assert.ok(!(await wsOf(kept.id)).archived)

  // a bot: at its own turn or with never ask the workspace stays, at your word a card names them
  const s = await rig.rpc('scheduleSet', { askBot: bot.id, prompt: 'tidy', when: 'every day at 9am', name: 'Tidy' })
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  or.answers.push(call('laki_archive', { id: kept.id }), reply({ content: 'It stays.' }))
  await rig.rpc('scheduleRun', { id: s.id })
  await until(async () => (await chat()).some((m: any) => m.text === 'It stays.'), 'its own turn')
  assert.ok(!(await wsOf(kept.id)).archived && !(await chat()).some((m: any) => m.ask))
  or.answers.push(call('laki_archive', { id: kept.id }))
  await rig.rpc('botAsk', { id: bot.id, text: 'archive kept' })
  const card = await until(async () => (await chat()).find((m: any) => m.ask && m.ask.picked === undefined), 'the card')
  assert.match(card.text, /Goes for good: 3 ignored files/)
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  assert.equal((await wsOf(kept.id)).archived, true)

  // asks first, with never ask on: a card in the Inbox that names them too, and its Yes takes them
  const boxed = await make('boxed', ['.env'], 5)
  await rig.rpc('botSet', { id: bot.id, never: true, acts: { archive: 'ask' } })
  or.answers.push(call('laki_archive', { id: boxed.id }), reply({ content: 'Asked.' }))
  await rig.rpc('scheduleRun', { id: s.id })
  const inbox = await until(async () => (await chat()).find((m: any) => m.ask?.inbox && m.ask.picked === undefined), 'the Inbox card')
  assert.match(inbox.text, /Goes for good: 1 ignored file \(\.env\)/)
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn over')
  or.answers.push(reply({ content: 'Good.' }))
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: inbox.ask.id, n: 0 })
  assert.equal((await wsOf(boxed.id)).archived, true)
  await rig.rpc('botSet', { id: bot.id, never: null, acts: null })

  // sleep: 30 minutes after its last turn in a merged workspace, 8 hours in another; off is off
  const quiet = await make('quiet', [], 4)
  for (const id of [open.id, quiet.id]) {
    const tab = await until(() => rig.tab(id), 'its agent')
    await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
    await rig.rpc('hook', { tab: tab.id, state: 'done', payload: { last_assistant_message: 'done' } })
    await until(async () => ((x: any) => x?.status === 'idle' && x.resumeId)(await rig.tab(id)), 'idle with a chat')
  }
  const tick = (min: number) => rig.rpc('sleepTick', { now: Date.now() + min * 60e3 })
  assert.deepEqual(await tick(28), [])
  await rig.rpc('settingsSet', { sleepAfter: 0 })
  assert.deepEqual(await tick(31), [], 'off: never')
  await rig.rpc('settingsSet', { sleepAfter: 480 })
  const its = (await rig.tab(quiet.id)).id
  assert.deepEqual(await tick(31), [its])
  // F277: Low memory mode: at once
  await rig.rpc('send', { target: its, text: 'more' })
  await until(async () => (await rig.screen(its)).includes('answer: more') && (await rig.tab(quiet.id)).status === 'idle', 'awake again', 15000)
  assert.deepEqual(await tick(0.5), [])
  await rig.rpc('settingsSet', { lowMemory: true })
  assert.deepEqual(await tick(0.5), [its])
})
