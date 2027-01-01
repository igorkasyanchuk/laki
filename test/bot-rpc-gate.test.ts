// A bot's own tools (main.ts BOT_OWN: botWrite, botRead, botShell, botHttp…) take `bot` only from that bot's own turn:
// Laki AI's tool calls in the daemon (aiRpcOf), or its laki mcp's with its key (bots.ts botKey); never a phone's (remote
// access, Answer only), a call of yours with no key or a wrong one, nor any call while its chat is idle
import assert from 'node:assert/strict'
import { symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { farFetch, fresh, openrouter, reply, tokenOf, until } from './helpers.ts'

const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
const OWN: [string, object][] = [
  ['botWrite', { path: 'x.md', text: 'x' }],
  ['botRead', { path: 'x.md' }],
  ['botShell', { cmd: 'touch /tmp/laki-bot-gate' }],
  ['botHttp', { url: 'https://api.github.com/user' }],
]

test("bot tools: `bot` only from its own turn (in the daemon, or its laki mcp's key); never a phone's, yours or a wrong key's", async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_TEST_BOT_KEY: '' } }) // no rig key: only the real ways in
  const { port } = rig.info()
  const at = `http://127.0.0.1:${port}`
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const a = await rig.rpc('botAdd', { name: 'Alpha' })
  const tasks = async () => ((await rig.rpc('state')).bots.find((b: any) => b.id === a.id).tasks ?? []).map((x: any) => x.text)

  // a call of yours on this Mac: no key, a wrong one, its chat idle
  for (const [m, p] of OWN) {
    await assert.rejects(rig.rpc(m, { ...p, bot: a.id }), /only in a bot's chat/, `${m}: no key`)
    await assert.rejects(rig.rpc(m, { ...p, bot: a.id, botKey: 'not-its-key' }), /only in a bot's chat/, `${m}: a wrong key`)
  }

  // S112: its vault's log is the window's: no CLI, no agent, no bot, no phone (below)
  const ownCli = (params: object) => fetch(`${at}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${rig.info().token}` }, body: JSON.stringify({ method: 'botVaultLog', params }) }).then(r => r.json())
  for (const p of [{ id: a.id }, { id: a.id, bot: a.id }, { id: a.id, from: { ws: 'x', tab: 'y' } }]) assert.match((await ownCli(p)).error ?? '', /only Laki's window/)
  assert.deepEqual((await rig.rpc('botVaultLog', { id: a.id })).rows, [])

  // a phone at Answer only: refused, whatever it says
  symlinkSync(join(import.meta.dirname, 'cloudflared'), join(rig.home, 'bin/cloudflared'))
  await rig.rpc('settingsSet', { remoteMail: 'me@x.dev', remoteLevel: 'answer' })
  const on = await rig.rpc('remoteStart', { hours: 1 })
  const url = `https://fake-${port}.trycloudflare.com`
  const tok = (await fetch(`${at}/pin`, { method: 'POST', headers: { origin: url }, body: JSON.stringify({ token: tokenOf(on.link) }) }).then(r => r.json())).token
  const far = (method: string, params = {}) => farFetch(`${at}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${tok}`, origin: url }, body: JSON.stringify({ method, params }) }).then(r => r.json())
  for (const [m, p] of OWN) assert.match((await far(m, { ...p, bot: a.id, botKey: 'x' })).error ?? '', /only in a bot's chat/, `${m} from the phone`)
  assert.match((await far('botTasks', { op: 'add', text: 'from the phone', bot: a.id })).error ?? '', /only in a bot's chat/)
  assert.match((await far('botVaultLog', { id: a.id })).error ?? '', /remote access/)

  // while its turn works, still no call of yours without its key
  or.answers.push({ slow: true })
  const asked = rig.rpc('botAsk', { id: a.id, text: 'wait' }).catch(() => undefined)
  await until(async () => (await rig.rpc('aiState', { chat: `bot:${a.id}` })).busy, 'its turn works')
  for (const [m, p] of OWN) await assert.rejects(rig.rpc(m, { ...p, bot: a.id }), /only in a bot's chat/, `${m} in its turn`)
  await rig.rpc('aiStop', { chat: `bot:${a.id}` })
  await asked
  assert.deepEqual(await tasks(), [])

  // its own turn: in the daemon (OpenRouter's tool call), and through its claude's laki mcp (its key)
  or.answers.push(call('laki_bot_tasks', { op: 'add', text: 'in the daemon' }), reply({ content: 'Added.' }))
  await rig.rpc('botAsk', { id: a.id, text: 'add it' })
  await until(async () => (await tasks()).includes('in the daemon'), 'its own tool, in the daemon')
  await rig.rpc('botSet', { id: a.id, backend: 'claude' })
  const r = await rig.rpc('botAsk', { id: a.id, text: `tool laki_bot_tasks ${JSON.stringify({ op: 'add', text: 'through laki mcp' })}` })
  assert.match(String(r.text), /through laki mcp/, String(r.text))
  assert.deepEqual(await tasks(), ['in the daemon', 'through laki mcp'])
})
