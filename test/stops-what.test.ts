// R186: Quit Completely and laki stop name what they cut off, and ask only when there is something
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawn } from '@lydell/node-pty'
import { fileURLToPath } from 'node:url'
import { quitAsk, stopCount, stopLines, stopsWhat } from '../src/shared/stopsWhat.ts'
import { fresh, until } from './helpers.ts'

const tab = (o: object) => ({ id: 'a', workspace: 'w', kind: 'agent', name: 'claude', status: 'idle', ...o })
const view = (o: object = {}) => ({ projects: [{ id: 'p' }, { id: 's', private: true }], workspaces: [{ id: 'w', project: 'p', name: 'login' }, { id: 'x', project: 's', name: 'hush' }], tabs: [], settings: {}, ...o }) as unknown as Parameters<typeof stopsWhat>[0]

test('stopsWhat: a row for each kind, none for idle ones; a private workspace unnamed in Recording mode; the terminals in the daemon marked', () => {
  assert.deepEqual(stopsWhat(view({ tabs: [tab({}), tab({ kind: 'shell', name: 'zsh' })], bots: [{ name: 'Helper', state: 'idle' }], flows: [{ name: 'Old', status: 'done' }] })), [])
  assert.deepEqual(stopsWhat(view({ tabs: [tab({ kind: 'shell', name: 'zsh', status: 'waiting', front: 'npm' })] })).map(r => [r.kind, r.what]), [['command', 'npm']], 'U378: one that asks [y/N] still runs')
  const v = view({
    tabs: [tab({ status: 'running', runAt: 1 }), tab({ kind: 'shell', name: 'zsh', status: 'running', front: 'rake', inDaemon: true }), tab({ kind: 'script', name: 'dev', status: 'running', workspace: 'x' }), tab({ kind: 'shell', runs: 'codex', name: 'codex', status: 'running' })],
    bots: [{ name: 'Helper', state: 'working' }],
    flows: [{ name: 'Nightly', status: 'waiting', ws: 'w', project: 'p', started: 5 }],
  })
  const rows = stopsWhat(v)
  assert.deepEqual(rows.map(r => [r.kind, r.what, r.where, r.ends]), [['agent', 'codex', 'login', undefined], ['agent', 'claude', 'login', undefined], ['command', 'rake', 'login', true], ['server', 'dev', 'hush', undefined], ['bot', 'Helper', undefined, true], ['flow', 'Nightly', 'login', true]])
  assert.equal(stopCount(rows), '2 agents, 1 command, 1 script, 1 bot, 1 workflow')
  assert.deepEqual(stopsWhat({ ...v, settings: { recording: true } } as typeof v)[3], { kind: 'server', what: 'A script', where: 'a private workspace' })
  assert.equal(stopLines(rows, true)[2], 'rake (command, login): ends either way')
  assert.equal(stopLines([...rows, ...rows]).at(-1), 'and 4 more')
  // a Run tab, a setup and Ship's read idle while they run (statusOf); an ended one, or one not started yet, isn't cut off
  const scripts = [tab({ kind: 'dev', name: 'run' }), tab({ kind: 'setup', name: 'setup' }), tab({ kind: 'ship', name: 'ship' }), tab({ kind: 'dev', status: 'exited' }), tab({ kind: 'dev', asleep: true })]
  assert.deepEqual(stopsWhat(view({ tabs: scripts })).map(r => [r.kind, r.what]), [['server', 'run'], ['server', 'setup'], ['server', 'ship']])
})

test("quitAsk: nothing cut off: no question; the terminals kept is an answer only with the pty host; no answer from the daemon: it says so", () => {
  assert.equal(quitAsk('Laki', [], true), undefined)
  const row = { kind: 'agent' as const, what: 'claude' }
  assert.deepEqual(quitAsk('Laki', [row], true)?.does, ['keep', 'stop', undefined])
  assert.deepEqual(quitAsk('Laki', [row], false)?.does, ['stop', undefined])
  assert.match(quitAsk('Laki', undefined, false)!.detail, /couldn't see what's running/)
})

test('laki stop: on a terminal it says what it ends, the program without its arguments, and stops only after y; off one it asks nothing', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'long' })
  const sh = await until(async () => (await rig.rpc('state')).tabs.find((t: any) => t.workspace === w.id), 'its shell') as any
  await rig.rpc('input', { tab: sh.id, data: 'sleep 300 # --token=fake-secret\r' })
  await until(async () => (await rig.rpc('state', { shells: true })).tabs.find((t: any) => t.id === sh.id).front === 'sleep', 'the view says what runs')
  const cli = [process.execPath, '--experimental-strip-types', '--no-warnings', fileURLToPath(new URL('../src/cli/main.ts', import.meta.url))]
  const stop = async (say?: string, args = 'stop') => {
    let out = ''
    const p = spawn('/bin/sh', ['-c', `"$0" "$@" ${args}`, ...cli], { env: { ...Object.fromEntries(Object.entries(rig.env).filter(([k]) => !/^LAKI_(TAB|WORKSPACE)/.test(k))), ...(rig.app && { LAKI_APP_TOKEN: rig.app }) } as Record<string, string>, cols: 120, rows: 30 })
    p.onData(d => (out += d))
    const code = new Promise<number>(r => p.onExit(e => r(e.exitCode)))
    if (say) await until(() => out.includes('[y/N]'), 'it asks').catch(e => assert.fail(`${e.message}: ${out}`)), p.write(`${say}\r`)
    return { code: await code, out }
  }
  const no = await stop('n')
  assert.match(no.out, /Stopping ends 1 command:\s+sleep \(command, long/)
  assert.ok(!no.out.includes('fake-secret'))
  assert.match(no.out, /Nothing stopped/)
  assert.ok(await rig.rpc('state'), 'still up')
  // --keep with no pty host keeps nothing: asked all the same
  await rig.rpc('settingsSet', { ptyHost: false })
  assert.match((await stop('n', 'stop --keep')).out, /Stopping ends 1 command:/)
  let { pid } = rig.info()
  // its output elsewhere: a question nobody would see isn't asked
  assert.equal((await stop(undefined, 'stop > /dev/null 2>&1')).code, 0)
  await until(() => { try { return process.kill(pid, 0) && false } catch { return true } }, 'stopped, unasked')
  await rig.start()
  ;({ pid } = rig.info())
  assert.equal((await rig.cli('stop')).code, 0)
  await until(() => { try { return process.kill(pid, 0) && false } catch { return true } }, 'a script stops it at once')
})
