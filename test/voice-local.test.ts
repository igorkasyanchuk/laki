// B3: Local Whisper's warm whisper-server: started at the first recording beside whisper-cli, on 127.0.0.1, used again,
// stopped when idle; one that doesn't start: the program, nothing said
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

// a fake whisper.cpp whisper-server: its args and each call in FAKE_LOG, its text with its pid
const SERVER = `#!/usr/bin/env node
const fs = require('fs')
const args = process.argv.slice(2)
const at = k => args[args.indexOf(k) + 1]
fs.appendFileSync(process.env.FAKE_LOG, 'whisper-server start ' + JSON.stringify({ pid: process.pid, args }) + '\\n')
require('http').createServer((req, res) => {
  let n = 0
  req.on('data', d => (n += d.length)).on('end', () => {
    fs.appendFileSync(process.env.FAKE_LOG, 'whisper-server call ' + JSON.stringify({ pid: process.pid, url: req.url, n }) + '\\n')
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ text: 'ship the warm build' }))
  })
}).listen(Number(at('--port')), at('--host'))
`

test('B3: a whisper-server beside whisper-cli: started at the first recording on 127.0.0.1, used again, stopped when idle; one that fails: the program', async t => {
  const rig = await fresh(t, { env: { LAKI_WHISPER_IDLE_MS: '1500' } })
  const dir = join(rig.home, 'wbin')
  mkdirSync(dir)
  copyFileSync(join(import.meta.dirname, 'fakes', 'whisper-cli'), join(dir, 'whisper-cli'))
  writeFileSync(join(dir, 'whisper-server'), SERVER, { mode: 0o755 })
  const model = join(rig.home, 'ggml-base.bin')
  writeFileSync(model, 'fake model')
  await rig.rpc('settingsSet', { voice: { engine: 'local', localCmd: join(dir, 'whisper-cli'), localModel: model } })
  const wav = Buffer.from('RIFF fake wav').toString('base64')
  const lines = (k: string) => readFileSync(join(rig.home, 'fake.log'), 'utf8').split('\n').filter(l => l.startsWith(`${k} `)).map(l => JSON.parse(l.slice(k.length + 1)))
  const gone = (pid: number) => { try { process.kill(pid, 0); return false } catch { return true } }

  assert.equal((await rig.rpc('voiceText', { audio: wav })).text, 'ship the warm build')
  assert.equal((await rig.rpc('voiceText', { audio: wav })).text, 'ship the warm build')
  const [start] = lines('whisper-server start')
  assert.equal(lines('whisper-server start').length, 1, 'started once, used again')
  assert.deepEqual(start.args.slice(0, 4), ['-m', model, '--host', '127.0.0.1'], 'its model, 127.0.0.1 only')
  assert.deepEqual(lines('whisper-server call').map(c => [c.pid, c.url]), [[start.pid, '/inference'], [start.pid, '/inference']])
  assert.equal(lines('whisper-cli').length, 0, 'the program not run')
  await until(() => gone(start.pid), 'stopped when idle', 10000)
  assert.equal((await rig.rpc('voiceText', { audio: wav })).text, 'ship the warm build')
  assert.equal(lines('whisper-server start').length, 2, 'started again at the next recording')

  // a whisper-server that ends at once (another model: the warm one stopped): the program, nothing said
  writeFileSync(join(dir, 'whisper-server'), '#!/bin/sh\nexit 3\n', { mode: 0o755 })
  const other = join(rig.home, 'ggml-small.bin')
  writeFileSync(other, 'fake model')
  await rig.rpc('settingsSet', { voice: { engine: 'local', localCmd: join(dir, 'whisper-cli'), localModel: other } })
  assert.equal((await rig.rpc('voiceText', { audio: wav })).text, 'deploy the checkout flow to staging')
  assert.equal(lines('whisper-cli').length, 1, 'the program instead')
  await until(() => gone(lines('whisper-server start')[1].pid), 'the warm one for the other model stopped')
})

test('B42: a recording the cloud failed on: the same one sent again is written down; by the Whisper here for that call alone; never kept by the daemon', async t => {
  const got: string[] = []
  const cloud = createServer((q, r) => {
    let body = ''
    q.on('data', c => (body += c)).on('end', () => {
      got.push(JSON.parse(body).input_audio.data)
      r.writeHead(got.length === 1 ? 402 : 200, { 'content-type': 'application/json' }).end(JSON.stringify(got.length === 1 ? { error: { message: 'out of credits' } } : { text: 'ship it' }))
    })
  }).listen(0, '127.0.0.1')
  await new Promise(ok => cloud.once('listening', ok))
  t.after(() => void cloud.close())
  const rig = await fresh(t, { env: { LAKI_AI_API: `http://127.0.0.1:${(cloud.address() as AddressInfo).port}` } })
  await rig.rpc('aiKey', { key: ['fake', 'key'].join('-') })
  const model = join(rig.home, 'ggml-base.bin')
  writeFileSync(model, 'fake model')
  await rig.rpc('settingsSet', { voice: { engine: 'cloud', localCmd: join(import.meta.dirname, 'fakes', 'whisper-cli'), localModel: model } })
  const wav = Buffer.from('RIFF fake wav of B42').toString('base64')
  await assert.rejects(rig.rpc('voiceText', { audio: wav }), /out of credits/)
  assert.equal((await rig.rpc('voiceText', { audio: wav })).text, 'ship it')
  assert.deepEqual(got, [wav, wav], 'the same recording')
  assert.equal((await rig.rpc('voiceLocalFind')).need, undefined)
  assert.equal((await rig.rpc('voiceText', { audio: wav, engine: 'local' })).text, 'deploy the checkout flow to staging')
  assert.equal(got.length, 2, 'the cloud not asked')
  assert.equal((await rig.rpc('state')).settings.voice.engine, 'cloud')
})

// S29: another program on the port Laki found free for it, there first (the fake one starts it, then ends as a bind that
// failed does, a moment later): no recording goes to it, the program writes it down
test("S29: another program on whisper-server's port never gets a recording: the program instead", async t => {
  const rig = await fresh(t)
  const dir = join(rig.home, 'wbin')
  mkdirSync(dir)
  copyFileSync(join(import.meta.dirname, 'fakes', 'whisper-cli'), join(dir, 'whisper-cli'))
  writeFileSync(join(dir, 'squatter.cjs'), SERVER.replaceAll("'whisper-server ", "'squatter "), { mode: 0o755 })
  writeFileSync(
    join(dir, 'whisper-server'),
    `#!/usr/bin/env node
const p = require('child_process').spawn(process.execPath, [${JSON.stringify(join(dir, 'squatter.cjs'))}, ...process.argv.slice(2)], { stdio: 'ignore', detached: true })
p.unref()
setTimeout(() => process.exit(1), 2500)
`,
    { mode: 0o755 },
  )
  const model = join(rig.home, 'ggml-base.bin')
  writeFileSync(model, 'fake model')
  const lines = (k: string) => readFileSync(join(rig.home, 'fake.log'), 'utf8').split('\n').filter(l => l.startsWith(`${k} `))
  await rig.rpc('settingsSet', { voice: { engine: 'local', localCmd: join(dir, 'whisper-cli'), localModel: model } })
  const { text } = await rig.rpc('voiceText', { audio: Buffer.from('RIFF fake wav').toString('base64') })
  for (const l of lines('squatter start')) process.kill(JSON.parse(l.slice('squatter start '.length)).pid)
  assert.equal(text, 'deploy the checkout flow to staging')
  assert.equal(lines('squatter start').length, 1, 'it took the port')
  assert.deepEqual(lines('squatter call'), [], 'and got no recording')
  assert.match(rig.out, /whisper-server: port \d+ is another program's: the program instead/)
})
