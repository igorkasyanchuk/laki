// A188: a bot's check-in on a fact Laki reads itself (laki_bot_wake when): its words (shared/botWhen.ts), and no model's
// turn until it's so (daemon/botWhen.ts)
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { parseWhen, whenSays } from '../src/shared/botWhen.ts'
import { BOT_KEY, fresh, openrouter, reply, sleep, until } from './helpers.ts'

test('A188: what it waits for, in its words and in ours', () => {
  const pr = 'https://github.com/acme/shop/pull/812'
  assert.deepEqual(parseWhen(`pr ${pr} merged`), { kind: 'pr', ref: pr, is: 'merged' })
  assert.deepEqual(parseWhen(`PR ${pr}/files`), { kind: 'pr', ref: pr, is: 'merged' })
  assert.deepEqual(parseWhen(`pr ${pr} closed`).is, 'closed')
  assert.deepEqual(parseWhen('issue https://github.com/acme/shop/issues/7 closed'), { kind: 'issue', ref: 'https://github.com/acme/shop/issues/7', is: 'closed' })
  assert.deepEqual(parseWhen(`issue ${pr}`), { kind: 'pr', ref: pr, is: 'merged' }, "a PR's link is a PR")
  assert.deepEqual(parseWhen('release v1.2.0 out'), { kind: 'release', ref: '1.2.0', is: 'out' })
  assert.deepEqual(parseWhen('release acme/shop 1.2.0'), { kind: 'release', ref: '1.2.0', is: 'out', repo: 'acme/shop' })
  assert.deepEqual(parseWhen('workspace fix-cart done'), { kind: 'workspace', ref: 'fix-cart', is: 'done' })
  assert.deepEqual(parseWhen('release run'), { kind: 'run', ref: '', is: 'over' })
  assert.deepEqual(parseWhen('check fix-cart over'), { kind: 'check', ref: 'fix-cart', is: 'over' })
  for (const x of ['', 'pr 812 merged', 'pr https://example.com/x merged', 'the build is green', 'time 23:30', 'release']) assert.throws(() => parseWhen(x), /^Error: when: /, x)
  assert.equal(whenSays(parseWhen(`pr ${pr}`)), 'PR #812 (acme/shop) merged')
  assert.equal(whenSays(parseWhen('release acme/shop 1.2.0')), 'release 1.2.0 of acme/shop out')
})

test('A188: a PR waited for: no turn while it is open, over a restart too; merged: one wake-up; closed without merging said so; its time first: not yet; so already: at once; gh signed out; a repo not its own', async t => {
  const or = await openrouter(t, [], () => reply({ content: 'Ok.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  execFileSync('git', ['remote', 'add', 'origin', 'https://github.com/acme/shop.git'], { cwd: rig.repo, env: rig.env })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Waiter', projects: [p.id] })
  const url = (n: number) => `https://github.com/acme/shop/pull/${n}`
  const pr = (n: number, state: string, title = 'Cart totals') => writeFileSync(join(rig.env.FAKE_GH, `pr-${url(n).replace(/\//g, '_')}.json`), typeof state === 'string' && state.startsWith('!') ? state.slice(1) : JSON.stringify({ number: n, title, state, url: url(n) }))
  const wake = (o: object) => rig.rpc('botWake', { bot: bot.id, botKey: BOT_KEY, ...o })
  const wakes = async () => ((await rig.rpc('state')).bots[0].wakes ?? []) as any[]
  const lakis = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat.filter((m: any) => m.laki).map((m: any) => m.text) as string[]
  const looks = () => rig.fakeLog().filter((l: any) => l.bin === 'gh' && JSON.stringify(l).includes('/pull/')).length
  const MIN = 60_000
  let now = Date.now()
  const tick = (min: number) => rig.rpc('scheduleTick', { now: (now += min * MIN) })

  pr(812, 'OPEN')
  const set = await wake({ when: `pr ${url(812)} merged`, note: 'update the branch' })
  assert.deepEqual([set.now, set.wake.when.kind, Math.round((set.wake.at - Date.now()) / 3_600_000)], ['PR #812 is open', 'pr', 24])
  for (const m of [1, 5, 5]) await tick(m), await sleep(200)
  await rig.stop()
  await rig.start()
  await tick(5), await sleep(300)
  assert.equal(or.hits.length, 0, 'no turn')
  assert.equal((await wakes())[0].seen.now, 'PR #812 is open')
  pr(812, 'MERGED')
  await tick(5)
  await until(async () => (await lakis()).length === 1, 'woken')
  assert.match((await lakis())[0], /PR #812 is merged: you waited for PR #812 \(acme\/shop\) merged\. Your note: update the branch\. Its title:\n```text\nCart totals\n```/)
  await tick(5), await tick(5), await sleep(300)
  assert.deepEqual([(await lakis()).length, await wakes()], [1, []], 'once')

  // closed without merging
  pr(813, 'OPEN')
  await wake({ when: `pr ${url(813)} merged` })
  pr(813, 'CLOSED')
  await tick(5)
  await until(async () => /PR #813 was closed without merging/.test((await lakis()).at(-1)!), 'told so')
  // its time first
  pr(814, 'OPEN')
  await wake({ when: `pr ${url(814)} merged`, by: '30m', note: 'look yourself' })
  await tick(5), await sleep(200)
  await tick(40)
  await until(async () => /Not yet: you waited for PR #814 \(acme\/shop\) merged, and PR #814 is open \(looked at \d\d:\d\d\)\. Your note: look yourself/.test((await lakis()).at(-1)!), 'not yet')
  assert.deepEqual(await wakes(), [])
  // so already: nothing set, no turn
  const n = or.hits.length
  assert.equal((await wake({ when: `pr ${url(812)} merged` })).already, 'PR #812 is merged')
  assert.deepEqual([await wakes(), or.hits.length], [[], n])
  // gh signed out: said, and its time still stands
  pr(815, '!gh: To get started with GitHub CLI, please run: gh auth login')
  const out = await wake({ when: `pr ${url(815)} merged`, by: '2h' })
  assert.match(out.now, /^can’t look: /)
  await tick(125)
  await until(async () => /Laki couldn’t look at its deadline .*you waited for PR #815/.test((await lakis()).at(-1)!), 'its time')
  // not its repo; too far; a bad one
  const before = looks()
  await assert.rejects(wake({ when: 'pr https://github.com/other/repo/pull/1 merged' }), /other\/repo is in none of your projects/)
  await assert.rejects(wake({ when: `pr ${url(1)} merged`, by: '9d' }), /within 7 days/)
  await assert.rejects(wake({ when: 'when it is green' }), /when: "pr <url> merged"/)
  assert.equal(looks(), before, 'not asked of GitHub')
})

test('A188: a workspace done and a release out; a hidden project never', async t => {
  const or = await openrouter(t, [], () => reply({ content: 'Ok.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  execFileSync('git', ['remote', 'add', 'origin', 'https://github.com/acme/shop.git'], { cwd: rig.repo, env: rig.env })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Waiter' })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'mine' })
  const tab = await until(async () => (x => x?.status === 'idle' && x)(await rig.tab(ws.id)), 'its agent') as any
  const wake = (o: object) => rig.rpc('botWake', { bot: bot.id, botKey: BOT_KEY, ...o })
  const last = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat.filter((m: any) => m.laki).at(-1)?.text ?? ''
  let now = Date.now()
  const tick = () => rig.rpc('scheduleTick', { now: (now += 6 * 60_000) })
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  assert.equal((await wake({ when: `workspace ${ws.id} done` })).now, 'an agent works in mine')
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'x' } })
  await tick()
  await until(async () => /Nothing works in mine/.test(await last()), 'told')
  assert.equal((await wake({ when: 'release 1.2.0 out' })).now, 'release 1.2.0 isn’t published')
  writeFileSync(join(rig.env.FAKE_GH, 'release-tag.json'), '{"draft":false}')
  await tick()
  await until(async () => /Release 1\.2\.0 is published/.test(await last()), 'told')
  await rig.rpc('projectSet', { id: p.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  await assert.rejects(wake({ when: 'pr https://github.com/acme/shop/pull/1 merged' }), /acme\/shop is hidden/)
  await assert.rejects(wake({ when: `workspace ${ws.id} done` }), /no workspace mine/)
})

test("A188: the PR of a workspace archived since is looked at on GitHub: the PR scan leaves it as it was", async t => {
  const rig = await fresh(t)
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  execFileSync('git', ['remote', 'add', 'origin', 'https://github.com/acme/shop.git'], { cwd: rig.repo, env: rig.env })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Waiter', projects: [p.id] })
  const url = 'https://github.com/acme/shop/pull/812'
  const pr = (state: string) => JSON.stringify({ number: 812, title: 'Cart totals', state, url, headRefOid: 'h1' })
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), pr('OPEN'))
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'cart' })
  await rig.rpc('prRefresh', { ws: ws.id })
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id)?.pr?.state === 'OPEN', 'its PR')
  await rig.rpc('wsArchive', { id: ws.id })
  writeFileSync(join(rig.env.FAKE_GH, `pr-${url.replace(/\//g, '_')}.json`), pr('MERGED'))
  assert.equal((await rig.rpc('botWake', { bot: bot.id, botKey: BOT_KEY, when: `pr ${url} merged` })).already, 'PR #812 is merged')
})

test('A188: with PR checks on their own off, a PR of its own workspace is looked at on GitHub', async t => {
  const rig = await fresh(t)
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  execFileSync('git', ['remote', 'add', 'origin', 'https://github.com/acme/shop.git'], { cwd: rig.repo, env: rig.env })
  await rig.rpc('settingsSet', { bots: true, bgRefresh: false })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Waiter', projects: [p.id] })
  const url = 'https://github.com/acme/shop/pull/812'
  const pr = (state: string) => JSON.stringify({ number: 812, title: 'Cart totals', state, url, headRefOid: 'h1' })
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), pr('OPEN'))
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'cart' })
  await rig.rpc('prRefresh', { ws: ws.id })
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id)?.pr?.state === 'OPEN', 'its PR')
  writeFileSync(join(rig.env.FAKE_GH, `pr-${url.replace(/\//g, '_')}.json`), pr('MERGED'))
  assert.equal((await rig.rpc('botWake', { bot: bot.id, botKey: BOT_KEY, when: `pr ${url} merged` })).already, 'PR #812 is merged')
})

test('A346: its deadline looks once more: merged since the last look is said as merged; no look possible said so with what was seen; an hour that can’t look told once, again after one that could', async t => {
  const or = await openrouter(t, [], () => reply({ content: 'Ok.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  execFileSync('git', ['remote', 'add', 'origin', 'https://github.com/acme/shop.git'], { cwd: rig.repo, env: rig.env })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Waiter', projects: [p.id] })
  const url = (n: number) => `https://github.com/acme/shop/pull/${n}`
  const pr = (n: number, state: string) => writeFileSync(join(rig.env.FAKE_GH, `pr-${url(n).replace(/\//g, '_')}.json`), state.startsWith('!') ? state.slice(1) : JSON.stringify({ number: n, state, title: 'Cart', url: url(n) }))
  const wake = (n: number, by: string) => rig.rpc('botWake', { bot: bot.id, botKey: BOT_KEY, when: `pr ${url(n)} merged`, by })
  const wakes = async () => ((await rig.rpc('state')).bots[0].wakes ?? []) as any[]
  const lakis = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat.filter((m: any) => m.laki).map((m: any) => m.text) as string[]
  let now = Date.now()
  const tick = (min: number) => rig.rpc('scheduleTick', { now: (now += min * 60_000) })
  // merged between the last look and its time
  pr(1, 'OPEN')
  await wake(1, '7m')
  await tick(5), await sleep(200)
  pr(1, 'MERGED')
  await tick(3), await tick(0) // the second meanwhile: told once
  await until(async () => (await lakis()).length === 1, 'told')
  assert.match((await lakis())[0], /PR #1 is merged: you waited for PR #1/)
  // gh fails at its time: the last fact, and why
  const secret = ['ghp', 'x'.repeat(36)].join('_')
  pr(2, 'OPEN')
  await wake(2, '7m')
  pr(2, `!error connecting to https://x:${secret}@api.github.com`)
  await tick(8)
  await until(async () => (await lakis()).length === 2, 'told')
  assert.match((await lakis())[1], /Laki couldn’t look at its deadline \(.+\): you waited for PR #2 .*\. Last seen, at \d\d:\d\d: PR #2 is open/)
  assert.doesNotMatch((await lakis())[1], /Not yet|xxxxxxxx/)
  assert.deepEqual(await wakes(), [])
  // an hour of looks that can't: once, kept on disk
  pr(3, `!error connecting to https://x:${secret}@api.github.com`)
  await wake(3, '5h')
  for (let i = 0; i < 16; i++) await tick(5), await sleep(60)
  await until(async () => (await lakis()).length === 3, 'told it can’t')
  await tick(5), await sleep(200)
  assert.equal((await lakis()).length, 3, 'once')
  assert.match((await lakis())[2], /Laki can’t look since \d\d:\d\d: .+\. You wait for PR #3/)
  assert.doesNotMatch((await lakis())[2], /xxxxxxxx/)
  const kept = JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).bots[0].wakes[0]
  assert.ok(kept.seen.blind && kept.blindTold)
  // one that can: over; blind again for an hour: told again
  pr(3, 'OPEN')
  await tick(5)
  await until(async () => (await wakes())[0].seen.now === 'PR #3 is open', 'it looks again')
  assert.deepEqual([(await wakes())[0].seen.blind, (await wakes())[0].blindTold], [undefined, undefined])
  pr(3, '!HTTP 502')
  for (let i = 0; i < 16; i++) await tick(5), await sleep(60)
  await until(async () => (await lakis()).length === 4, 'told a second time')
})

const FAKE_KEY = ['sk', 'or', 'v1', 'fake'].join('-') // looks like none in the source

test("A356: a shell's command waited on: one wake-up with its exit code and none of what it printed; no marks: its code unknown; nothing running: said at once", async t => {
  const or = await openrouter(t, [], () => reply({ content: 'Ok.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: FAKE_KEY })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'cart' })
  const bot = await rig.rpc('botAdd', { name: 'Waiter', projects: [p.id] })
  const sh = await rig.rpc('tabNew', { ws: ws.id, preset: 'shell', name: 'release' })
  const wake = (o: object) => rig.rpc('botWake', { bot: bot.id, botKey: BOT_KEY, ...o })
  const joins = async () => ((await rig.rpc('state')).bots[0].joins ?? []) as any[]
  const lakis = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat.filter((m: any) => m.laki).map((m: any) => m.text) as string[]
  const tab = `${ws.id}/release`
  assert.match((await wake({ tabs: [tab] })).met[0], /^"release" in "cart" \(repo\): nothing runs in it$/)
  // its marks (OSC 133), as a shell with them prints
  await rig.rpc('input', { tab: sh.id, data: "printf '\\033]133;A\\007$ \\033]133;B\\007make\\r\\n\\033]133;C\\007'; sleep 1.5; printf 'SECRET-OUTPUT\\r\\n\\033]133;D;1\\007'\r" })
  await sleep(500) // it runs
  const j = (await wake({ tabs: [tab], note: 'the release' })).join
  assert.deepEqual(j.also, [{ id: `cmd:${sh.id}`, name: '"release" in "cart" (repo)' }])
  assert.equal(Math.round((j.by - j.at) / 3_600_000), 24, 'a day at most')
  await assert.rejects(wake({ tabs: [tab] }), /you wait on release already/)
  await until(async () => (await lakis()).length === 1, 'woken')
  assert.match((await lakis())[0], /"release" in "cart" \(repo\): exit 1, after \d s/)
  assert.doesNotMatch((await lakis())[0], /SECRET-OUTPUT/)
  assert.deepEqual(await joins(), [])
  assert.match((await wake({ tabs: [tab] })).met[0], /nothing runs in it; its last command: exit 1$/)
  // a shell with no marks: over as the program in front is gone
  await rig.rpc('tabNew', { ws: ws.id, preset: 'shell', name: 'plain' }).then(x => rig.rpc('input', { tab: x.id, data: 'sleep 4\r' }))
  await sleep(700)
  await wake({ tabs: [`${ws.id}/plain`] })
  assert.equal((await joins()).length, 1, 'it runs: waited on')
  await until(async () => (await rig.rpc('scheduleTick', {}), (await lakis()).length === 2), 'woken again, with no window open', 20000)
  assert.match((await lakis())[1], /"plain" in "cart" \(repo\): over, its exit code unknown/)
  await sleep(300)
  assert.equal((await lakis()).length, 2, 'once each')
  // Stop following its workspace, or the shell closed by the bot itself: waited on no more, and no wake-up
  const own = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'mine', bot: bot.id, botKey: BOT_KEY })
  const work = async (name: string) => {
    const x = await rig.rpc('tabNew', { ws: own.id, preset: 'shell', name, bot: bot.id, botKey: BOT_KEY })
    await rig.rpc('input', { tab: x.id, data: 'sleep 100\r' })
    await sleep(700)
    assert.ok((await wake({ tabs: [`${own.id}/${name}`] })).join)
    return x.id as string
  }
  await rig.rpc('tabClose', { id: await work('one'), bot: bot.id, botKey: BOT_KEY })
  assert.deepEqual(await joins(), [], 'its own shell closed')
  await work('two')
  await rig.rpc('botFollow', { id: bot.id, ws: own.id, on: false })
  assert.deepEqual(await joins(), [], 'followed no more')
  await sleep(500)
  assert.equal((await lakis()).length, 2, 'no word of either')
})

test('A356: a command still at work is never said over: one that printed past the scrollback, one with no marks once Laki restarted with no window', async t => {
  const or = await openrouter(t, [], () => reply({ content: 'Ok.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: FAKE_KEY })
  await rig.rpc('settingsSet', { bots: true, ptyHost: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'cart' })
  const bot = await rig.rpc('botAdd', { name: 'Waiter', projects: [p.id] })
  const wake = (tab: string) => rig.rpc('botWake', { bot: bot.id, botKey: BOT_KEY, tabs: [`${ws.id}/${tab}`] })
  const runs = async (name: string, data: string) => rig.rpc('input', { tab: (await rig.rpc('tabNew', { ws: ws.id, preset: 'shell', name })).id, data })
  await runs('build', "printf '\\033]133;A\\007$ \\033]133;B\\007make\\r\\n\\033]133;C\\007'; seq 1 7000; echo printed; sleep 100\r")
  await until(async () => /^printed$/m.test(await rig.screen(`${ws.id}/build`)), 'all of it printed')
  assert.ok((await wake('build')).join, 'its rows are gone, it runs')
  await runs('plain', 'sleep 100\r')
  await sleep(700)
  assert.ok((await wake('plain')).join)
  assert.equal((await rig.cli('stop', '--keep')).code, 0)
  await until(() => !existsSync(join(rig.data, 'daemon.json')), 'stopped')
  await rig.start()
  for (let i = 0; i < 4; i++) await rig.rpc('scheduleTick', {}), await sleep(2500) // two looks 5 s apart, and more
  assert.equal((await rig.rpc('state')).bots[0].joins.length, 2, 'both waited on still')
})

test('A356: a release run waited on: a line at each stage, one that asks, the end; none twice, over a restart; another project’s never', async t => {
  const or = await openrouter(t, [], () => reply({ content: 'Ok.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: FAKE_KEY })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Waiter', projects: [p.id] })
  const wake = (o: object) => rig.rpc('botWake', { bot: bot.id, botKey: BOT_KEY, ...o })
  const lakis = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat.filter((m: any) => m.laki).map((m: any) => m.text) as string[]
  const run = join(rig.home, '.laki-release/runs/r1')
  mkdirSync(run, { recursive: true })
  const at = (stage: string, o: object = {}) =>
    writeFileSync(join(run, 'run.json'), JSON.stringify({ v: 1, id: 'r1', status: 'running', repo: p.path, pid: process.pid, version: '1.2.0', startedAt: 1, stages: ['checks', 'build', 'window'].map((id, i, l) => ({ id, state: id === stage ? 'run' : i < l.indexOf(stage) ? 'done' : 'todo' })), ...o }))
  let now = Date.now()
  const tick = async () => (await rig.rpc('scheduleTick', { now: (now += 20_000) }), await sleep(300))
  await assert.rejects(wake({ when: 'release run' }), /no release run of your projects is under way/)
  at('checks', { repo: '/elsewhere' })
  await assert.rejects(wake({ when: 'release run' }), /no release run of your projects/)
  at('checks')
  const set = await wake({ when: 'release run' })
  assert.deepEqual([set.now, set.wake.when], ['the release of 1.2.0: stage checks (1 of 3)', { kind: 'run', ref: 'r1', is: 'over' }])
  await tick(), await tick()
  assert.deepEqual(await lakis(), [], 'nothing changed')
  at('build')
  await tick(), await tick()
  assert.equal((await lakis()).length, 1)
  assert.match((await lakis())[0], /The release of 1\.2\.0: stage build \(2 of 3\)/)
  await rig.stop()
  await rig.start()
  await tick()
  at('window')
  await tick(), await tick()
  assert.deepEqual([(await lakis()).length, /stage window \(3 of 3\)/.test((await lakis())[1])], [2, true], 'none again after the restart')
  at('window', { ask: 'Upload 1.2.0 to a draft?' })
  await tick(), await tick()
  assert.match((await lakis())[2], /waits for the user's answer: Upload 1\.2\.0 to a draft\?/)
  at('', { status: 'failed', error: 'exit 1', stages: [{ id: 'checks', state: 'done' }, { id: 'build', state: 'fail' }] })
  await tick(), await tick()
  assert.match((await lakis())[3], /The release of 1\.2\.0: failed in stage build \(exit 1\)/)
  assert.equal((await rig.rpc('state')).bots[0].wakes, undefined, 'over: gone')
  assert.equal((await lakis()).length, 4)
})
