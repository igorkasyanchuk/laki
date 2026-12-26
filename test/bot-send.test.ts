// A106: a bot's message for its agents goes to agents only: several at once (laki_send's targets), each found before
// anything is typed; one with no agent is said, never a shell; laki_run is for commands, and what's meant for an agent
// typed in a shell goes in only while it's there
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { skillTools, tools } from '../src/shared/tools.ts'
import { type Rig, fresh, openrouter, reply, sleep, until } from './helpers.ts'

const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
// the bot's model: what an ask says to call, then a word; a wake-up of its own (an agent's turn ended): nothing
const model = (body: any) => ((m, j) => (m.role === 'user' && j ? call(j.name, j.args) : reply({ content: m.role === 'tool' ? 'Told.' : 'Nothing new' })))(body.messages.at(-1), ((x: string) => (x ? JSON.parse(x) : undefined))(/CALL (\{.*\})$/m.exec(text(body.messages.at(-1)))?.[1] ?? ''))
const text = (m: any) => (typeof m.content === 'string' ? m.content : m.content.map((x: any) => x.text).join(''))
const tabsIn = async (rig: Rig, ws: string) => (await rig.rpc('state')).tabs.filter((t: any) => t.workspace === ws)
const times = (s: string, words: string) => s.split(words).length - 1

test('laki_send to two agents: each gets it once, the shells beside them nothing, no tab opened; one with no agent and one ended are said first; laki_run on such a workspace is refused, no card', async t => {
  const or = await openrouter(t, [], model)
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Runner', projects: [p.id] })
  // a call of its own on your word: what the tool answered
  const does = async (name: string, args: object) => {
    let n = 0
    // its own wake-up may start at any moment (A120: it reads what changed first): asked once that's over
    await until(() => ((n = or.hits.length), rig.rpc('botAsk', { id: bot.id, text: `CALL ${JSON.stringify({ name, args })}` }).then(() => true, (e: Error) => { if (!/still on the last ask/.test(e.message)) throw e })), 'its own wake-up over')
    return text(or.hits.slice(n).map(h => h.body.messages.at(-1)).find((m: any) => m.role === 'tool'))
  }
  const made = async (name: string, preset = 'claude') => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset, name })
    const agent = preset === 'claude' ? await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), `${name}'s claude up`) : undefined
    const sh = await rig.rpc('tabNew', { ws: ws.id, preset: 'shell' })
    await until(async () => (await rig.screen(sh.id)).trimEnd().endsWith('$'), 'its prompt')
    return { id: ws.id, agent: agent?.id, sh: sh.id }
  }
  const [one, two, gone] = await Promise.all([made('one'), made('two'), made('gone')])
  const bare = await made('bare', 'none')
  await rig.rpc('tabFocus', { tab: one.sh })
  const tabs = async () => (await rig.rpc('state')).tabs.map((x: any) => x.id).sort()
  const was = await tabs()
  const shells = () => Promise.all([one, two, gone, bare].map(x => rig.screen(x.sh)))
  const before = await shells()
  const tell = (words: string, args: object) => does('laki_send', { text: words, ...args })
  // Never ask me off, then on
  for (const never of [false, true]) {
    await rig.rpc('botSet', { id: bot.id, never })
    const words = `Please also update the changelog ${never ? 'again' : 'once'}`
    const r = JSON.parse(await tell(words, { targets: [one.id, two.id] }))
    assert.deepEqual(r.targets.map((x: any) => [x.target, x.tab]), [[one.id, one.agent], [two.id, two.agent]])
    assert.equal(r.note, undefined)
    for (const x of [one, two]) await until(async () => (await rig.tab(x.id)).last === `answer: ${words}`, 'its agent answered it')
    for (const x of [one, two]) assert.equal(times(await rig.screen(x.agent!), `> ${words}`), 1, 'once')
  }
  // one closed, one with no agent running, one fine
  await rig.rpc('tabClose', { id: gone.agent })
  const three = JSON.parse(await tell('third', { targets: [bare.id, gone.id, one.id] }))
  assert.equal(three.note, '2 of 3 got nothing: say so')
  assert.deepEqual(three.targets.map((x: any) => x.error ?? x.target), [`${bare.id} has no agent running: nothing was sent`, `${gone.id} has no agent running: nothing was sent`, one.id])
  await until(async () => (await rig.tab(one.id)).last === 'answer: third', 'the fine one got it')
  assert.match(await tell('x', { target: bare.id }), /failed: bare has no agent running: nothing was sent/)
  // laki_run: a workspace with an agent is refused, nothing asked nor typed
  assert.deepEqual(JSON.parse(await does('laki_run', { tabs: [one.id, two.id], text: 'Please also update the changelog' })).map((x: any) => x.error), Array(2).fill("that workspace has an agent: laki_send for a message, or name its shell's tab id for a command"))
  assert.ok(!(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat.some((m: any) => m.ask), 'no card')
  assert.deepEqual(await shells(), before, 'nothing in any shell')
  assert.deepEqual(await tabs(), was.filter((x: string) => x !== gone.agent), 'no tab opened')
})

test('laki_send to a workspace with two agents names both; the one picked gets it, whichever tab shows; laki_new_workspace names its agent', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const tool = (name: string): ((a: object) => Promise<any>) => [...tools(rig.rpc), ...skillTools(rig.rpc)].find(x => x.name === name)!.run
  const ws = await tool('laki_new_workspace')({ project: p.id, preset: 'claude', prompt: 'hello', name: 'pair' })
  const [a] = await until(async () => (l => l.some((x: any) => x.kind === 'agent' && x.status === 'idle') && l)(await tabsIn(rig, ws.id)), 'claude up')
  assert.equal(ws.agent_tab, a.id)
  assert.match(await tool('laki_send')({ target: ws.id, text: 'alone' }), /^(sent|queued)/)
  const b = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  await until(async () => (await tabsIn(rig, ws.id)).find((x: any) => x.id === b.id).resumeId, 'the second up')
  await assert.rejects(tool('laki_send')({ target: ws.id, text: 'which' }), new RegExp(`has 2 agents: name one, ${a.id} \\(.+\\) or ${b.id} \\(.+\\): nothing was sent`))
  await rig.rpc('tabFocus', { tab: a.id })
  await tool('laki_send')({ target: b.id, text: 'you' })
  await until(async () => (await tabsIn(rig, ws.id)).find((x: any) => x.id === b.id).last === 'answer: you', 'the second got it')
  assert.equal(times(await rig.screen(a.id), 'you'), 0)
})

test('an agent typed in a shell that ended since the last look: what was meant for it is refused, its shell runs nothing', async t => {
  const rig = await fresh(t)
  const app = await rig.connect() // shells are scanned while the app is open
  t.after(() => app.close())
  const sh = await rig.rpc('quickNew', { kind: 'shells' })
  const tab = (await until(async () => (await tabsIn(rig, sh.id))[0], 'its shell')).id
  await until(async () => (await rig.screen(tab)).trimEnd().endsWith('$'), 'its prompt')
  const bin = join(rig.home, 'shellbin')
  mkdirSync(bin)
  writeFileSync(join(bin, 'claude'), `#!/usr/bin/env node\nconsole.log('up')\nprocess.stdin.on('data', d => (console.log('heard: ' + d), /bye/.test(d) && process.exit()))\n`, { mode: 0o755 })
  await rig.rpc('send', { target: tab, text: join(bin, 'claude') })
  const runs = async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab).runs
  await until(async () => (await runs()) === 'claude', 'claude in it')
  const run = [...tools(rig.rpc), ...skillTools(rig.rpc)].find(x => x.name === 'laki_run')!.run as (a: object) => Promise<any>
  assert.equal((await run({ tab, text: 'hello there' })).sent, true)
  await until(async () => (await rig.screen(tab)).includes('heard: hello there'), 'it answers')
  await rig.rpc('input', { tab, data: 'bye\r' })
  await until(async () => (await rig.screen(tab)).trimEnd().endsWith('$'), 'back at its shell')
  await assert.rejects(rig.rpc('send', { target: tab, text: 'echo typed-into-shell', runs: true }), /'s agent has ended: nothing was sent/)
  await sleep(300)
  assert.ok(!(await rig.screen(tab)).includes('typed-into-shell'))
})

test('A124: two names of one agent in one laki_send or laki_run: sent once, said for each; two agents: once each', async () => {
  const sent: string[] = []
  const v = { tabs: ['aa', 'bb'].map(id => ({ id, kind: 'agent', status: 'running', name: id, workspace: id === 'aa' ? 'w' : 'z', ...(id === 'aa' && { alias: 'fixer' }) })), workspaces: [{ id: 'w', name: 'w' }, { id: 'z', name: 'z' }] }
  const rpc = (async (m: string, p: { target: string }) => (m === 'state' ? v : m === 'send' ? (sent.push(p.target), { tab: p.target, queued: 1 }) : {})) as never
  const run = (name: string, args: object) => [...tools(rpc, ''), ...skillTools(rpc)].find(x => x.name === name)!.run(args)
  const took = () => sent.splice(0)
  const r = (await run('laki_send', { targets: ['w', 'w/aa', 'nope/x'], text: 'hi' })) as { targets: { target: string; tab: string }[] }
  assert.deepEqual([took(), r.targets.map(x => [x.target, x.tab])], [['aa', 'nope/x'], [['w', 'aa'], ['w/aa', 'aa'], ['nope/x', 'nope/x']]])
  await run('laki_send', { targets: ['@Fixer', 'w', 'w/1', '@nobody', 'w/9'], text: 'hi' })
  assert.deepEqual(took(), ['aa', '@nobody', 'w/9'], 'its @name and its number: the same one')
  const many = (await run('laki_run', { tabs: ['aa', 'w/aa', 'gone'], text: 'hi' })) as { tab: string; error?: string }[]
  assert.deepEqual([took(), many.map(x => [x.tab, x.error])], [['aa'], [['aa', undefined], ['aa', undefined], ['gone', 'no such tab']]])
  await run('laki_send', { targets: ['w', 'z'], text: 'hi' })
  await run('laki_run', { tabs: ['aa', 'z/bb'], text: 'hi' })
  assert.deepEqual(took(), ['aa', 'bb', 'aa', 'bb'])
})

test("F85: a bot starts a workspace and a tab with files: copies its first prompt names; a link, its vault, one outside its folders and no prompt refused, no workspace made; an agent's own dropped", async t => {
  const or = await openrouter(t, [], model)
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Runner', projects: [p.id] })
  const does = async (name: string, args: object) => {
    let n = 0
    await until(() => ((n = or.hits.length), rig.rpc('botAsk', { id: bot.id, text: `CALL ${JSON.stringify({ name, args })}` }).then(() => true, (e: Error) => { if (!/still on the last ask/.test(e.message)) throw e })), 'the bot free', 30000)
    return text(or.hits.slice(n).map(h => h.body.messages.at(-1)).find((m: any) => m.role === 'tool'))
  }
  const art = join(rig.data, 'bots', bot.id, 'artifacts')
  mkdirSync(art, { recursive: true })
  mkdirSync(join(art, '../.vault'), { recursive: true })
  writeFileSync(join(art, 'bug.txt'), 'the button is gone')
  writeFileSync(join(art, 'b c.csv'), '1,2')
  writeFileSync(join(art, '../.vault/key'), 'fake-secret')
  writeFileSync(join(rig.home, 'mine.txt'), 'private')
  symlinkSync(join(rig.home, 'mine.txt'), join(art, 'link.txt'))
  const all = async () => (await rig.rpc('state')).workspaces.length
  const none = await all()
  for (const [files, prompt] of [[['artifacts/link.txt'], 'go'], [['.vault/key'], 'go'], [[join(rig.home, 'mine.txt')], 'go'], [['artifacts/bug.txt', 'artifacts/gone.txt'], 'go'], [['artifacts/bug.txt'], ' ']] as const) assert.match(await does('laki_new_workspace', { project: p.id, preset: 'claude', prompt, files }), /failed: /, files[0])
  assert.equal(await all(), none, 'none made')

  assert.match(await does('laki_new_workspace', { project: p.id, preset: 'claude', name: 'fix', prompt: 'Fix what it shows', files: ['artifacts/bug.txt', 'artifacts/b c.csv'] }), /agent_tab/)
  const ws = await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.name === 'fix' || w.id === 'fix'), 'made')
  const heard = () => rig.fakeLog().filter(l => l.bin === 'claude').map(l => l.args.at(-1) ?? '').find(x => x.includes('Fix what it shows') && x.includes('Files (copies):'))
  const first = await until(heard, 'its first prompt')
  const paths = [...first.matchAll(/^- (.+)$/gm)].map(m => m[1])
  assert.deepEqual(paths.map(f => readFileSync(f, 'utf8')), ['the button is gone', '1,2'])
  assert.match(paths[0], /\/files\/_global\/\d{10,}-[\da-f]{6}\/[a-z0-9]+-bug\.txt$/, 'where a sandboxed agent may read what its prompt names')

  await does('laki_new_tab', { ws: ws.id, preset: 'claude', prompt: 'Review it', files: ['artifacts/bug.txt'] })
  const second = await until(() => rig.fakeLog().filter(l => l.bin === 'claude').map(l => l.args.at(-1) ?? '').find(x => x.includes('Review it') && x.includes('Files (copies):')), "the tab's")
  assert.ok(second.includes(`/files/${ws.id}/`))

  // an agent's own call: its files dropped, never read
  const tab = await rig.tab(ws.id)
  await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', prompt: 'mine alone', files: [join(rig.home, 'mine.txt')], from: { ws: ws.id, tab: tab.id }, agent: 'agent' })
  const own = await until(() => rig.fakeLog().filter(l => l.bin === 'claude').map(l => l.args.at(-1) ?? '').find(x => x.includes('mine alone')), "the agent's")
  assert.ok(!own.includes('Files (copies)') && !own.includes('mine.txt'))
})
