// The login shell's PATH, XDG_CONFIG_HOME and agent aliases, read as the daemon starts (main.ts), out of core.ts (E3)
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { writeAtomic } from '../shared/conn.ts'
import { aliasFlags, type Doctor, neverAsks, permInArgs } from '../shared/types.ts'
import { dir, inRig } from './dir.ts'
import { log, shell } from './core.ts'

// A Finder-launched app has a bare PATH: take the login shell's (path), so git/gh/claude are found; its
// XDG_CONFIG_HOME too, unless one is set (where OpenCode, run from that shell, reads its skills: skill.ts homeOf). And
// always the agents' aliases there (aliasOf), as the daemon starts
// where PATH came from (the doctor's row): your login shell (ms), the one kept from its last good read (it failed or
// was too slow this time: why), the bare one (it failed and none was kept), or the environment the daemon was started in
export let pathFrom: NonNullable<Doctor['path']> = { from: 'start' }
const keptPath = () => join(dir, 'login-path') // 0600: the last PATH read from the login shell (state.json loads later)
const LOGIN_MS = () => (inRig() && Number(process.env.LAKI_LOGIN_MS)) || 5000 // tests' knob
export function adoptLoginPath(path = true) {
  const t0 = Date.now()
  try {
    const out = execFileSync(shell, ['-lic', 'printf "__LAKI__%s__LAKI__%s__LAKI__\\n" "$PATH" "$XDG_CONFIG_HOME"; alias'], { encoding: 'utf8', timeout: LOGIN_MS(), stdio: ['ignore', 'pipe', 'ignore'] })
    const ms = Date.now() - t0
    if (ms > 1000) log(`login shell ${shell}: read in ${(ms / 1000).toFixed(1)} s (PATH, aliases)`)
    const m = out.match(/__LAKI__(.*)__LAKI__(.*)__LAKI__/)
    if (path && m?.[1]) {
      process.env.PATH = m[1]
      pathFrom = { from: 'shell', ms }
      let had = ''
      try {
        had = readFileSync(keptPath(), 'utf8')
      } catch {}
      if (had !== m[1])
        try {
          writeAtomic(keptPath(), m[1], 0o600)
        } catch (e) {
          log(`login shell's PATH not kept: ${(e as Error).message}`)
        }
    }
    if (path && m?.[2] && isAbsolute(m[2]) && !process.env.XDG_CONFIG_HOME) process.env.XDG_CONFIG_HOME = m[2]
    Object.assign(aliasOf, aliasFlags(m ? out.slice(out.indexOf(m[0]) + m[0].length) : ''))
  } catch (e) {
    const ms = Date.now() - t0
    const x = e as { code?: string; status?: number | null; signal?: string | null }
    const why = x.code === 'ETIMEDOUT' ? `timed out after ${(ms / 1000).toFixed(1)} s` : `failed after ${ms} ms${x.status != null ? ` (exit ${x.status})` : x.code ? ` (${x.code})` : ''}`
    let kept = ''
    try {
      kept = path ? readFileSync(keptPath(), 'utf8').trim() : ''
    } catch {}
    if (kept) (process.env.PATH = kept), (pathFrom = { from: 'kept', why })
    else if (path) pathFrom = { from: 'bare', why }
    log(`login shell ${shell} ${why}${!path ? '' : kept ? ': using the PATH kept from its last good read' : ": PATH is the daemon's own (none kept yet)"}`)
  }
}
// the flags your shell's alias for an agent's command adds (adoptLoginPath, types.ts aliasFlags): agents run in an
// interactive login shell, so an alias's flags go in beside Laki's. Ones that set how freely it acts count as the
// profile's own (ownArgs): Laki adds no mode beside them (codex refuses --approve-for-me beside an alias's
// --dangerously-bypass-approvals-and-sandbox) and its never-asks checks see them; such flags (aliasPermOf) are said in its
// terminal as it starts and as a chip in Reader. ponytail: the default shell's, read as the daemon starts; a tab's own
// shell (tab.shell) and a host's aren't read
export const aliasOf: Record<string, string> = {}
export const ownArgs = (agent?: string, args?: string) => [args?.trim(), aliasOf[agent ?? '']].filter(Boolean).join(' ') || undefined
export const aliasPermOf = (agent?: string) => (a => (a && (permInArgs(agent, a) || neverAsks(agent, undefined, a)) ? a : undefined))(aliasOf[agent ?? ''])
