// R175: the pty host dies (a SIGTERM, a kill): its tabs come back by themselves, a shell in its folder under its old
// text, an agent in its chat with its queue; a typed exit still closes a shell; a second death in a minute starts nothing
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fresh, seen, sleep, until } from './helpers.ts'

async function world(t: TestContext, env: Record<string, string> = {}, config?: object) {
  const rig = await fresh(t, { config, env: { LAKI_SHELL_CWDS_MS: '200', ...env } })
  await until(() => existsSync(join(rig.data, 'pty.sock')), 'the pty host')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'ag' })
  const tabs = async () => (await rig.rpc('state')).tabs.filter((x: any) => x.workspace === w.id)
  const agent = await until(async () => (await tabs()).find((x: any) => x.kind === 'agent'), 'an agent')
  await until(async () => (await rig.screen(`${w.id}/${agent.id}`)).includes('> '), 'its prompt')
  const shell = await rig.rpc('tabNew', { ws: w.id, kind: 'shell' })
  const host = async () => Number(/## Pty host\non; running, pid (\d+)/.exec(await rig.rpc('diagnostics'))?.[1]) || 0
  const say = (tab: string, data: string) => rig.rpc('input', { tab, data })
  const screen = (tab: string) => rig.screen(`${w.id}/${tab}`)
  return { rig, w, tabs, agent, shell, host, say, screen }
}

for (const [sig, env] of [['SIGTERM', {}], ['SIGKILL', {}], ['SIGTERM', { LAKI_PTY_MUTE: '1' }]] as const)
  test(`the pty host ended with ${sig}${'LAKI_PTY_MUTE' in env ? ' (one from before R175)' : ''}: a shell and an agent come back, the folder, the old text, the chat and the queue kept`, async t => {
    const { rig, w, tabs, agent, shell, host, say, screen } = await world(t, env)
    const sub = join(rig.home, 'sub')
    mkdirSync(sub)
    await say(shell.id, `cd ${sub}; echo old-text-$((40+2))\r`)
    await until(async () => (await screen(shell.id)).includes('old-text-42'), 'its text')
    await until(() => JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).tabs.find((x: any) => x.id === shell.id)?.again?.cwd === realpathSync(sub), 'its folder kept')
    await rig.rpc('hook', { tab: agent.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x', session_id: 'chat-1' } })
    await rig.rpc('send', { target: `${w.id}/${agent.id}`, text: 'kept-in-the-queue', whenIdle: true, mode: 'queue' })
    assert.equal((await tabs()).find((x: any) => x.id === agent.id).queue.length, 1)
    const app = await rig.connect()
    const was = await host()
    process.kill(was, sig)
    if (sig === 'SIGTERM' && !('LAKI_PTY_MUTE' in env)) await sleep(200), process.kill(was, sig) // R176: a stray one isn't taken
    const n = await seen(app, (e: any) => e.ev === 'notice' && /terminals' process stopped/.test(e.title), 'its notice', 20000)
    assert.match(n.text, /^2 terminals came back/)
    app.close()
    assert.ok((h => h && h !== was)(await host()), 'another host')
    assert.deepEqual((await tabs()).map((x: any) => x.id).sort(), [agent.id, shell.id].sort())
    await say(shell.id, 'echo in-$PWD-$((1+1))\r')
    const s = (await until(async () => (x => x.includes('/sub-2') && x)((await screen(shell.id)).replace(/\n/g, '')), 'its folder')) as string
    assert.ok(s.indexOf('old-text-42') >= 0 && s.indexOf('old-text-42') < s.indexOf('before the restart') && s.indexOf('before the restart') < s.indexOf('/sub-2'), s)
    await until(async () => /--resume/.test(await screen(agent.id)), 'its chat resumed')
    assert.deepEqual((await tabs()).find((x: any) => x.id === agent.id).queue, ['kept-in-the-queue'], 'as a restart leaves it')
    // one terminal's own end is still its own
    await say(shell.id, 'exit\r')
    await until(async () => !(await tabs()).some((x: any) => x.id === shell.id), 'a typed exit closes it')
  })

test('with its host a Run tab comes back; a script tab stays ended, never run twice', async t => {
  const { rig, w, tabs, host } = await world(t, {}, { run: 'echo ran >> ran.txt; sleep 60', test: 'echo once >> once.txt; sleep 60' })
  const lines = (f: string) => (existsSync(join(w.path, f)) ? readFileSync(join(w.path, f), 'utf8').trim().split('\n').length : 0)
  await rig.rpc('run', { ws: w.id, anyway: true })
  await rig.rpc('run', { ws: w.id, script: 'test' })
  await until(() => lines('ran.txt') === 1 && lines('once.txt') === 1, 'both running')
  await until(() => JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).tabs.some((x: any) => x.kind === 'dev' && x.again?.run), 'the Run tab kept')
  const app = await rig.connect()
  const h = await host()
  process.kill(h, 'SIGTERM')
  await sleep(200)
  process.kill(h, 'SIGTERM')
  await seen(app, (e: any) => e.ev === 'notice' && /came back/.test(e.text), 'back', 20000)
  app.close()
  await until(() => lines('ran.txt') === 2, 'the Run tab started again')
  await sleep(500)
  assert.equal(lines('once.txt'), 1)
  assert.equal((await tabs()).find((x: any) => x.kind === 'script')?.status, 'exited')
})

test('a second death within a minute starts nothing: the tabs and their screens stay, Enter starts one', async t => {
  const { rig, tabs, agent, shell, host, say, screen } = await world(t)
  await say(shell.id, 'echo first-$((40+2))\r')
  await until(async () => (await screen(shell.id)).includes('first-42'), 'its text')
  const app = await rig.connect()
  const one = await host()
  process.kill(one, 'SIGKILL')
  await seen(app, (e: any) => e.ev === 'notice' && /came back/.test(e.text), 'back once', 20000)
  const two = await until(async () => (h => h !== one && h)(await host()), 'another host')
  await until(async () => (await tabs()).every((x: any) => x.status !== 'asleep' && x.status !== 'exited'), 'both back')
  process.kill(Number(two), 'SIGKILL')
  await seen(app, (e: any) => e.ev === 'notice' && /twice in a minute/.test(e.text), 'its notice', 20000)
  app.close()
  await sleep(1500)
  assert.deepEqual((await tabs()).map((x: any) => [x.id, x.status]).sort(), [[agent.id, 'exited'], [shell.id, 'exited']].sort())
  assert.match(await screen(shell.id), /first-42[\s\S]*press Enter to start it again/)
  await say(shell.id, '\r')
  await until(async () => (await tabs()).find((x: any) => x.id === shell.id)?.status !== 'exited', 'started by Enter')
  await until(async () => (await screen(shell.id)).includes('before the restart'), 'under its old text')
  assert.match(await screen(shell.id), /first-42/)
})

test('R176: a stray SIGTERM ends no terminal: the host logs it and stays, the daemon leaves them to the next one; laki stop ends them', async t => {
  const { rig, shell, host, say, screen } = await world(t)
  await say(shell.id, 'echo pid=$$=\r')
  const pid = Number(/pid=(\d+)=/.exec((await until(async () => (s => /pid=\d+=/.test(s) && s)(await screen(shell.id)), 'its pid')) as string)![1])
  const running = (p: number) => { try { return process.kill(p, 0) } catch { return false } }
  const h = await host()
  process.kill(h, 'SIGTERM')
  const log = () => readFileSync(join(rig.data, 'ptyhost.log'), 'utf8')
  await until(() => /SIGTERM: not taken, 2 terminals at work[\s\S]*its sender/.test(log()), 'said in its log')
  await sleep(500)
  assert.deepEqual([running(h), running(pid)], [true, true])
  const d = rig.info().pid
  process.kill(d, 'SIGTERM')
  await until(() => !running(d), 'the daemon stopped')
  assert.ok(running(pid), 'its shell goes on')
  await rig.start()
  await say(shell.id, 'echo same=$$=\r')
  await until(async () => (await screen(shell.id)).includes(`same=${pid}=`), 'the same shell under the next daemon')
  assert.equal((await rig.cli('stop')).code, 0)
  await until(() => !running(pid) && !existsSync(join(rig.data, 'pty.sock')), 'laki stop ends them')
})

test("S89: a terminal an agent typed into is still the agent's under the next daemon, till you type there; one kept by an older Laki beside an agent too; a new start frees it", async t => {
  const { rig, w, agent, shell, say, host } = await world(t)
  const asks = () => rig.rpc('stopAll', { from: { tab: shell.id, ws: w.id } }).then(() => 'yours', (e: Error) => (/agent|you/i.test(e.message) ? "the agent's" : e.message))
  assert.equal(await asks(), 'yours')
  await rig.rpc('send', { target: shell.id, text: 'sleep 300', from: { tab: agent.id, ws: w.id } })
  assert.equal(await asks(), "the agent's")
  const file = join(rig.data, 'pty.json')
  const kept = () => JSON.parse(readFileSync(file, 'utf8'))[shell.id]
  assert.deepEqual([kept().agent, kept().v], [true, 1])
  const again = async (change?: (k: any) => void) => {
    assert.equal((await rig.cli('stop', '--keep')).code, 0)
    await until(() => !existsSync(join(rig.data, 'daemon.json')), 'the daemon stopped')
    if (change) {
      const all = JSON.parse(readFileSync(file, 'utf8'))
      change(all[shell.id])
      writeFileSync(file, JSON.stringify(all), { mode: 0o600 })
    }
    await rig.start()
  }
  await again()
  assert.equal(await asks(), "the agent's", 'after a restart')
  await say(shell.id, 'x')
  assert.deepEqual([await asks(), kept().agent], ['yours', undefined], 'you typed there')
  await again()
  assert.equal(await asks(), 'yours')
  await again(k => (delete k.v, delete k.agent))
  assert.equal(await asks(), "the agent's", "an older Laki's entry, beside an agent")
  process.kill(await host(), 'SIGKILL')
  await until(async () => (await asks()) === 'yours', 'a new shell in its tab')
})
