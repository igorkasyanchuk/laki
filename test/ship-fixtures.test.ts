import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { BOT_KEY, fresh, openrouter, reply, until } from './helpers.ts'
import { tmp } from './tmp.ts'

// S92: put together here: nothing of a key's shape is in this file
const GH = `gh${'p_'}${'a1B2'.repeat(9)}`
const OLD = 'hunter2-old-fixture'
const made = (n: number) => ['put', 'together', 'here', n].join('-') // E152: a value nobody has yet, told apart by its number
const [IN_SRC, MORE, THIRD] = [made(1), made(2), made(3)]
const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })

test("S92: Ship passes over templates, reserved hosts and what origin's tests have, in test files; a real key stops it; one card for the rest, the user's alone", async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  const g = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env: rig.env, encoding: 'utf8' })
  const put = (d: string, f: string, s: string) => (mkdirSync(dirname(join(d, f)), { recursive: true }), writeFileSync(join(d, f), s))
  const origin = join(tmp(t, 'fixture-origin'), 'o.git')
  g(rig.repo, 'init', '-q', '--bare', origin)
  put(rig.repo, 'test/old.test.ts', `const x = { DB_PASSWORD: '${OLD}' }\n`)
  put(rig.repo, 'src/old.ts', `const y = { DB_PASSWORD: '${IN_SRC}' }\n`)
  g(rig.repo, 'add', '-A')
  g(rig.repo, 'commit', '-qm', 'old')
  g(rig.repo, 'remote', 'add', 'origin', origin)
  g(rig.repo, 'push', '-q', '-u', 'origin', 'HEAD')
  g(rig.repo, 'fetch', '-q', 'origin')
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found')
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Shipper', projects: [p.id] })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'fix', bot: bot.id, botKey: BOT_KEY })
  const { path } = (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id)
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  await rig.rpc('botFollow', { id: bot.id, ws: ws.id, on: false })
  const found = async () => (await rig.rpc('shipDraft', { ws: ws.id })).secrets.map((f: any) => [f.file, f.line, !!f.test])

  // the card's own examples: none of them stops it in a test file
  const fine = ['const a = `API_TOKEN=${tok}`', 'const b = "DB_PASSWORD=••••"', 'const c = { TOKEN: tabToken() }', 'const d = `https://bot:${pass}@git.acme.test/x`', "const e = 'postgres://ann:hunter@db.acme.test'", `const f = { DB_PASSWORD: '${OLD}' }`]
  put(path, 'test/new.test.ts', `${fine.join('\n')}\n`)
  assert.deepEqual(await found(), [])
  // outside the tests: a template or a call still isn't one, a password is, reserved host or not
  put(path, 'src/new.ts', `${fine.join('\n')}\n`)
  assert.deepEqual(await found(), [['src/new.ts', 5, false], ['src/new.ts', 6, false]])
  put(path, 'src/new.ts', 'export {}\n')
  // in the tests: a real-looking key always stops it, and a value origin has in src alone
  put(path, 'test/new.test.ts', `const k = '${GH}'\nconst y = { DB_PASSWORD: '${IN_SRC}' }\n`)
  assert.deepEqual(await found(), [['test/new.test.ts', 1, true], ['test/new.test.ts', 2, true]])

  // a bot's ship at the user's own word: one card with both, the values masked
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  const open = async () => (await chat()).filter((m: any) => m.ask?.act?.kind === 'ship' && m.ask.picked === undefined)
  or.answers.push(call('laki_ship', { ws: ws.id, message: 'Tests' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'ship it' })
  const [card] = await until(async () => (o => o.length === 1 && o)(await open()), 'the card')
  assert.match(card.text, /^fix isn't shipped: 2 lines in test files look like a key: test\/new\.test\.ts:1 ghp_••••; test\/new\.test\.ts:2 DB_PASSWORD: ••••\. Test fixtures\?$/)
  assert.ok(!JSON.stringify(await chat()).includes(GH) && !JSON.stringify(or.hits.map((h: any) => h.body)).includes(GH), 'never the key')
  // an agent can't say so
  await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'x', allowSecrets: card.ask.act.hash.split(','), from: { tab: tab.id } }), /an agent can't ship past the secret check/)
  // a new one since the card: the Yes asks again, with it
  put(path, 'test/more.test.ts', `const k = { API_TOKEN: '${MORE}' }\n`)
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  const [again] = await open()
  assert.match(again.text, /1 line in a test file looks like a key: test\/more\.test\.ts:1/)
  const pushes = () => g(origin, 'log', '--all', '--format=%s').split('\n').filter(l => l === 'Tests').length
  assert.equal(pushes(), 0)
  // its Yes ships, once
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: again.ask.id, n: 0 })
  await until(() => pushes() === 1, 'shipped')

  // never ask: a card all the same
  put(path, 'test/third.test.ts', `const k = { API_TOKEN: '${THIRD}' }\n`)
  or.answers.push(call('laki_bot_allow', { never: true }), reply({ content: 'On.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'never ask me' })
  or.answers.push(call('laki_ship', { ws: ws.id, message: 'More' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'ship it' })
  assert.equal((await open()).length, 1, 'still open: the yes is the user’s')
})
