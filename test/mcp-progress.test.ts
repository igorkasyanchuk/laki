// C36: a long MCP call's progress, as its server says it, on the view of the tab that waits on it (mcpShare.ts far, shared/mcpNow.ts)
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { mcpNowOf, mcpNowText } from '../src/shared/mcpNow.ts'
import { shared, until } from './helpers.ts'

const world = shared()
// a call answers once the file it's given is there; says: its progress notifications first
const SERVER = `const fs = require('fs'); let buf = ''
process.stdin.setEncoding('utf8').on('data', d => { buf += d; let i; while ((i = buf.indexOf('\\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (!l.trim()) continue; const m = JSON.parse(l)
  const out = r => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...r }) + '\\n')
  if (m.method === 'initialize') out({ id: m.id, result: { protocolVersion: '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'slow', version: '1' } } })
  else if (m.method === 'tools/call') {
    const { says, go } = m.params.arguments
    for (const s of says) out({ method: 'notifications/progress', params: { progressToken: m.params._meta.progressToken, ...s } })
    const t = setInterval(() => fs.existsSync(go) && (clearInterval(t), out({ id: m.id, result: { content: [{ type: 'text', text: 'found' }] } })), 20)
  } else if (m.id !== undefined) out({ id: m.id, error: { code: -32601, message: 'no' } }) } })`

test('C36: the words: the tool, how far, its message as one plain line; nothing said: none', () => {
  assert.equal(mcpNowText(mcpNowOf('linear_search', { progress: 62, total: 80, message: 'searching\n  open \x1b[31missues\x1b[0m' })!), 'linear_search · 62 of 80 · searching open issues')
  assert.equal(mcpNowText(mcpNowOf('x', { progress: 1.26 })!), 'x · 1.3')
  assert.equal(mcpNowText(mcpNowOf('x', { message: 'hm' })!), 'x · hm')
  assert.equal(mcpNowOf('x', { message: 'a'.repeat(500) })!.say!.length, 120)
  for (const p of [undefined, {}, { progress: 'half' }, { progress: NaN, message: 7 }]) assert.equal(mcpNowOf('x', p), undefined)
})

test('C36: a call’s progress is on its tab’s view while it runs, its last word, and goes with its answer; a server that says none leaves it as it was', async t => {
  const rig = await world(t)
  const server = join(rig.home, 'slow-mcp.cjs')
  writeFileSync(server, SERVER)
  await rig.rpc('settingsSet', { mcp: [{ name: 'slow', command: process.execPath, args: [server], shared: true }] })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'slow one', noSetup: true })
  const run = await until(() => rig.fakeLog().find(l => l.bin === 'claude' && l.args.includes('--mcp-config')), 'claude up')
  const { url, headers } = JSON.parse(readFileSync(run.args[run.args.indexOf('--mcp-config') + 1], 'utf8')).mcpServers.slow
  await until(async () => (await rig.tab(ws.id))?.status === 'running', 'its turn runs')
  const now = async () => (await rig.tab(ws.id)).mcpNow
  const call = (id: number, says: object[], go: string) =>
    fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers }, body: JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'linear_search', arguments: { says, go }, _meta: { progressToken: 't' } } }) }).then(r => r.text())
  const a = join(rig.home, 'go-a')
  const one = call(1, [...Array.from({ length: 30 }, (_, i) => ({ progress: i, total: 80 })), { progress: 62, total: 80, message: 'searching open issues' }], a)
  await until(async () => (await now())?.n === 62, 'its last word')
  assert.deepEqual(await now(), { tool: 'linear_search', say: 'searching open issues', n: 62, of: 80 })
  writeFileSync(a, '')
  assert.match(await one, /"progress":29[\s\S]*found/, 'the agent gets every one of them, and the answer')
  assert.equal(await now(), undefined)
  // says nothing: the line as ever
  const b = join(rig.home, 'go-b')
  const two = call(2, [], b)
  await new Promise(r => setTimeout(r, 400))
  assert.equal(await now(), undefined)
  writeFileSync(b, '')
  await two
  assert.ok(existsSync(b))
})
