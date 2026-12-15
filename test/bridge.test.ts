// mcpBridge.ts: a bot's laki mcp through the turn's unix socket, for the turn's nonce only. A process that finds the
// socket, before the bot's CLI or while it's held, gets nothing (closed, no server started); the bot's own wrapper
// (`{ cat <file>; cat; } | nc -U`) gets MCP answers; the folder, socket and nonce file gone at close
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { mcpBridge } from '../src/daemon/mcpBridge.ts'

// a fake laki mcp: each JSON-RPC line answered with its id and the tools it has
const FAKE = `require('readline').createInterface({ input: process.stdin }).on('line', l => { const m = JSON.parse(l); process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { tools: [{ name: 'laki_bot_run' }] } }) + '\\n') })`
// what a connection gets back: every byte until the bridge closes it (or ms pass)
const talk = (path: string, send: string, ms = 4000) =>
  new Promise<{ got: string; closed: boolean }>(ok => {
    let got = ''
    const s = connect(path, () => s.write(send))
    const end = setTimeout(() => (s.destroy(), ok({ got, closed: false })), ms)
    s.on('data', d => {
      got += d
      if (got.includes('\n')) (clearTimeout(end), s.destroy(), ok({ got, closed: false }))
    })
    s.on('close', () => (clearTimeout(end), ok({ got, closed: true })))
    s.on('error', () => {})
  })

test('mcpBridge: the nonce first, or nothing: closed before its laki mcp starts; the bot\'s wrapper gets answers; all gone at close', async t => {
  const home = mkdtempSync(join(tmpdir(), 'laki-bridge-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  let started = 0
  const b = await mcpBridge({ command: process.execPath, args: ['-e', FAKE], env: {} }, nonce => (p => (writeFileSync(p, nonce, { mode: 0o600 }), p))(join(home, 'nonce')), () => started++)
  t.after(() => b.close())
  assert.equal(statSync(dirname(b.path)).mode & 0o777, 0o700, 'its folder: 0700')
  assert.equal(statSync(b.key).mode & 0o777, 0o600)
  const nonce = readFileSync(b.key, 'utf8').trim()
  assert.match(nonce, /^[0-9a-f]{64}$/)
  const init = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) + '\n'

  // before the bot: a wrong line, a line too long, nothing at all (FIRST_MS): each closed, no tools, nothing started
  for (const send of [init, `${'0'.repeat(64)}\n${init}`, 'x'.repeat(200)]) assert.deepEqual(await talk(b.path, send), { got: '', closed: true }, send.slice(0, 40))
  const quiet = talk(b.path, '', 5000)
  // its nonce: answers (and one that waits for its line doesn't hold the bot out)
  const ok = await talk(b.path, `${nonce}\n${init}`)
  assert.match(ok.got, /"id":1[^]*laki_bot_run/)
  assert.deepEqual(await quiet, { got: '', closed: true }, 'silent: closed in FIRST_MS')
  assert.equal(started, 1)

  // the bot's own wrapper, as its MCP config runs it; another with the nonce while it's held: nothing
  if (existsSync('/usr/bin/nc')) {
    const c = spawn(b.server.command, b.server.args, { stdio: ['pipe', 'pipe', 'ignore'] })
    const got = new Promise<string>(ok => c.stdout.on('data', d => String(d).includes('\n') && ok(String(d))))
    c.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'tools/list' }) + '\n')
    assert.match(await got, /"id":7[^]*laki_bot_run/)
    assert.deepEqual(await talk(b.path, `${nonce}\n${init}`), { got: '', closed: true }, 'one at a time')
    c.kill()
  }
  b.close()
  assert.ok(!existsSync(dirname(b.path)) && !existsSync(b.key), 'its folder, socket and nonce file gone')
})

// R36: its command is often a wrapper (npx, sh -c): the whole group ends, a child deaf to stdin's end too
test('mcpBridge: close ends the wrapper and what it started; so does a connection that ends', async t => {
  const home = mkdtempSync(join(tmpdir(), 'laki-bridge-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const pids = join(home, 'pids')
  const b = await mcpBridge({ command: '/bin/sh', args: ['-c', 'sleep 600 < /dev/null & echo "$$ $!" >> "$1"; echo up; cat > /dev/null; wait', 'mcp', pids], env: {} }, nonce => (p => (writeFileSync(p, nonce, { mode: 0o600 }), p))(join(home, 'nonce')))
  t.after(() => b.close())
  const alive = (pid: number) => {
    try {
      return process.kill(pid, 0)
    } catch {
      return false
    }
  }
  const last = () => readFileSync(pids, 'utf8').trim().split('\n').at(-1)!.split(' ').map(Number)
  const ended = async (what: string) => {
    const two = last()
    assert.equal(two.length, 2)
    for (let i = 0; i < 250 && two.some(alive); i++) await new Promise(r => setTimeout(r, 20))
    assert.deepEqual(two.map(alive), [false, false], what)
  }
  const nonce = readFileSync(b.key, 'utf8')
  assert.match((await talk(b.path, nonce)).got, /up/) // then it hangs up
  await ended('its connection ended: both')
  const s = connect(b.path, () => s.write(nonce))
  t.after(() => s.destroy())
  await new Promise(r => s.once('data', r))
  assert.deepEqual(last().map(alive), [true, true])
  b.close()
  await ended('closed: both')
})
