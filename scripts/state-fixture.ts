// E46: a release's state.json for test/state-compat.test.ts: the rich demo world (scripts/demo.ts) with a bot, its task
// and two schedules, stopped, its state written to test/fixtures/state/<version>.json: the demo's names alone, its
// temp folder as /demo, nothing of this Mac's in it. The five newest stay.
//   node --experimental-strip-types scripts/state-fixture.ts [checkout]     another release's: a clone at its tag, built
import './leave-tab.ts'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, hostname, userInfo } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { secretsIn } from '../src/shared/secrets.ts'

const here = fileURLToPath(new URL('..', import.meta.url))
const from = resolve(process.argv[2] ?? here)
const { version } = JSON.parse(readFileSync(join(from, 'package.json'), 'utf8')) as { version: string }
const [me, mac, mine] = [userInfo().username, hostname().replace(/\..*$/, ''), homedir()]
const home = mkdtempSync('/tmp/laki-state-')
const env: NodeJS.ProcessEnv = { ...process.env, HOME: home, LAKI_HOME: join(home, 'data'), LAKI_DEMO_RICH: '1' }
const node = (...a: string[]) => execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', ...a], { cwd: from, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], timeout: 180_000 })
try {
  const demo = JSON.parse(node('scripts/demo.ts', home).trim().split('\n').pop()!) as { token?: string }
  Object.assign(process.env, { HOME: home, LAKI_HOME: env.LAKI_HOME, ...(demo.token && { LAKI_APP_TOKEN: demo.token }) })
  const { rpc } = (await import(pathToFileURL(join(from, 'src/shared/conn.ts')).href)) as { rpc: <T>(method: string, params?: object) => Promise<T> }
  const project = (await rpc<{ projects: { id: string; kind?: string }[] }>('state')).projects.find(p => !p.kind)!.id
  await rpc('settingsSet', { bots: true })
  const bot = await rpc<{ id: string }>('botAdd', { name: 'Coordinator', about: 'Watches the shop', projects: [project] })
  await rpc('botSet', { id: bot.id, tasks: [{ text: 'Review the open PRs' }] })
  await rpc('scheduleSet', { askBot: bot.id, prompt: 'Check my PRs', when: 'every day at 9am', name: 'PR sweep' })
  await rpc('scheduleSet', { project, preset: 'claude', prompt: 'Bump the dependencies', when: 'every monday at 8am', name: 'Bumps' })
  env.LAKI_APP_TOKEN = demo.token
  node('bin/laki.js', 'stop')
  for (let n = 0; n < 100 && existsSync(join(home, 'data/daemon.json')); n++) await new Promise(r => setTimeout(r, 100))
  const text = [realpathSync(home), home].reduce((s, p) => s.replaceAll(p, '/demo'), readFileSync(join(home, 'data/state.json'), 'utf8'))
  const found = secretsIn(text)
  if (found.length) throw new Error(`a secret in it: ${found.map(f => f.kind).join(', ')}`)
  for (const [what, s] of [['home folder', mine], ['user name', me], ['Mac name', mac]]) if (s.length > 2 && text.includes(s)) throw new Error(`this Mac's ${what} is in it`)
  const dir = join(here, 'test/fixtures/state')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, `${version}.json`), `${JSON.stringify(JSON.parse(text), null, 1)}\n`)
  const old = readdirSync(dir).filter(f => /^\d+\.\d+\.\d+\.json$/.test(f)).sort((a, b) => b.localeCompare(a, 'en', { numeric: true })).slice(5)
  for (const f of old) rmSync(join(dir, f))
  console.log(`test/fixtures/state/${version}.json: ${(text.length / 1024).toFixed(0)} KB${old.length ? `; gone: ${old.join(', ')}` : ''}`)
} finally {
  // failed midway: its own daemon, by the pid in its own temp folder, its terminals with it (conn.ts stopAllMark)
  const at = join(home, 'data/daemon.json')
  if (existsSync(at)) {
    const { pid } = JSON.parse(readFileSync(at, 'utf8')) as { pid: number }
    writeFileSync(join(home, 'data/stop-all'), String(pid))
    process.kill(pid, 'SIGTERM')
    await new Promise(r => setTimeout(r, 3000))
  }
  rmSync(home, { recursive: true, force: true })
}
