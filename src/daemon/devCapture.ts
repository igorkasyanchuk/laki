// laki dev capture <ws>/<tab> <state> (a developer's, the user's alone): a tab's screen as shared/screens.ts' matchers
// read it (its title, then its last 15 lines), into test/fixtures/screens/<agent>-<state>-<version>.txt under two lines
// of header (its agent and the CLI's version, the date), for test/screens.test.ts. Only from source (a dev run) or in
// the rig, whose captures go to its data folder unless LAKI_SCREENS_DIR says where: an installed app has no repo
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { type Agent, agentBin, isAgent } from '../shared/types.ts'
import { resolveTarget, run, sessions, state } from './core.ts'
import { dir, inRig } from './dir.ts'

const here = fileURLToPath(import.meta.url)
export async function devCapture(p: { target?: unknown; state?: unknown }) {
  const rig = inRig()
  if (!here.endsWith('.ts') && !rig) throw new Error("laki dev capture: only Laki from source (a dev run) writes the repo's screen fixtures")
  const name = String(p.state ?? '')
  if (!/^[a-z][a-z0-9-]{0,39}$/.test(name)) throw new Error('a state: lowercase words joined by dashes (interrupted, chat-gone, neutral)')
  const tab = resolveTarget(String(p.target ?? ''))
  const s = sessions.get(tab.id)
  if (!s) throw new Error(`${p.target}: no terminal running`)
  const agent = tab.kind === 'agent' && isAgent(tab.preset) ? tab.preset : 'shell'
  const version = agent === 'shell' ? '0' : await run(agentBin(agent as Agent), ['--version'], { timeout: 8000, env: { ...process.env, ...state.settings?.env } }).then(r => /\d+\.\d+\.\d+[\w.+-]*/.exec(r.stdout)?.[0] ?? '0', () => '0')
  await s.flushed()
  const to = process.env.LAKI_SCREENS_DIR || (rig ? join(dir, 'screens-captured') : join(dirname(here), '../../test/fixtures/screens')) // src/daemon or out/main: the repo two up
  mkdirSync(to, { recursive: true })
  const file = join(to, `${agent}-${name}-${version}.txt`)
  writeFileSync(file, `# ${agent} ${version}\n# captured ${new Date().toISOString().slice(0, 10)}\n${s.title ?? ''}\n${s.screenText(15)}\n`)
  return { file }
}
