// #2: Keep tabs running when the connection drops: an SSH host's tab under tmux there; a lost connection says
// Reconnecting… and attaches again, the shell still there; closing the tab ends its session
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

const tmux = spawnSync('sh', ['-c', 'command -v tmux']).stdout?.toString().trim()
test('#2 keep running: a dropped connection reattaches to the same shell; Close ends it there', { skip: !tmux && 'no tmux here' }, async t => {
  const tmp = mkdtempSync(join(tmpdir(), 'lk-tmux-')) // its own tmux server's folder: never yours
  const env = { ...process.env, TMUX_TMPDIR: tmp }
  t.after(() => (spawnSync('tmux', ['-L', 'laki', 'kill-server'], { env }), rmSync(tmp, { recursive: true, force: true })))
  const rig = await fresh(t, { env: { FAKE_SSH_DROP: '1', TMUX_TMPDIR: tmp } })
  mkdirSync(join(rig.home, 'bin'), { recursive: true })
  symlinkSync(tmux!, join(rig.home, 'bin', 'tmux')) // on the rig's PATH: the host has tmux
  const p = await rig.rpc('projectAdd', { path: `devbox:${rig.repo}` })
  await rig.rpc('projectSet', { id: p.id, keepRunning: true })
  const ws = await rig.rpc('wsNew', { project: p.id, local: true })
  const tab = await rig.rpc('tabNew', { ws: ws.id })
  const has = () => spawnSync('tmux', ['-L', 'laki', 'has-session', '-t', `laki-${tab.id}`], { env }).status === 0
  await until(has, 'its tmux session there', 15000)
  const c = await rig.connect()
  t.after(() => c.close())
  await c.call('attach', { tab: tab.id, cols: 80, rows: 24 })
  c.notify('input', { tab: tab.id, data: 'export MARK=kept-42\r' })
  await new Promise(r => setTimeout(r, 500))
  // the connection drops: its ssh exits 255
  const ssh = execFileSync("pgrep", ["-f", `fakes/ssh .*new-session -s laki-${tab.id}`]).toString().trim().split('\n')
  for (const pid of ssh) spawnSync('kill', ['-USR1', pid])
  await until(async () => (await rig.screen(tab.id)).includes('Reconnecting'), 'Reconnecting…', 10000)
  assert.ok(has(), 'its session lives on there')
  c.notify('input', { tab: tab.id, data: 'echo "$MARK"\r' })
  await until(async () => (await rig.screen(tab.id)).includes('kept-42'), 'the same shell, attached again', 15000)
  await rig.rpc('tabClose', { id: tab.id })
  await until(() => !has(), 'its session ended with the tab', 10000)
})

// F42: an SSH host's answer: only a listener under an agent tab's own pid counts (ss's lines, or lsof -Fpn's)
test("F42: hostListens: the agent's tree's ports (ss or lsof), a stranger's dropped", async () => {
  const { hostListens } = await import('../src/shared/hostListens.ts')
  const head = 'T t1 100\nT t2 900\n---\n  100     1\n  101   100\n  102   101\n  500     1\n  900     1\n---\n'
  const ss = [
    'LISTEN 0      511          0.0.0.0:3000       0.0.0.0:*    users:(("node",pid=102,fd=21))',
    'LISTEN 0      128        127.0.0.1:5432       0.0.0.0:*    users:(("postgres",pid=500,fd=5))',
    'LISTEN 0      511             [::]:4000          [::]:*    users:(("vite",pid=101,fd=3),("vite",pid=102,fd=3))',
  ].join('\n')
  assert.deepEqual([...hostListens(head + ss)], [['t1', [3000, 4000]]])
  const lsof = 'p102\nf21\nn*:3000\np500\nf5\nn127.0.0.1:5432\np900\nf7\nn[::1]:8080\n'
  assert.deepEqual([...hostListens(head + lsof)], [['t1', [3000]], ['t2', [8080]]])
  assert.deepEqual([...hostListens('')], [])
})
