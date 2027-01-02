// C52: a project's own GitHub account (Project.ghAccount), one of those gh is signed in to on this Mac: its gh and its git
// over HTTPS run with that account's token, and its tabs get it as GH_TOKEN. The token is asked of gh as it's needed and
// kept in memory ten minutes: never in a file, a log or the view. SSH hosts and codespaces have their own gh: as they were.
// ponytail: github.com alone (GitHub Enterprise's gh takes another variable); the PR scan's quota check and a hovered
// link's card stay with the account gh uses; a tab has the token of its start: one gh has swapped since is dead there till
// the tab starts again (a gh of Laki's own in its PATH would ask each time)
import { execFileSync } from 'node:child_process'
import type { Workspace } from '../shared/types.ts'
import { type At, projectConfig, state, wsLog } from './core.ts'
import { run } from './toolStop.ts'

type Opts = { cwd?: string; timeout?: number; maxBuffer?: number; env?: NodeJS.ProcessEnv }
const KEEP = 10 * 60_000
type Kept = { at: number; token?: string; p: Promise<string> }
const kept = new Map<string, Kept>()
// gh's own auth commands may be swapping an old token for a new one: ended midway they can lose the account (gh auth token
// --help), so a time limit or a Stop here ends the shell that waits, and gh finishes by itself
const whole = (...args: string[]) => ['-c', 'gh "$@" & wait $!', 'gh', 'auth', ...args]
const tokenOf = (login: string) => whole('token', '--hostname', 'github.com', ...(login ? ['--user', login] : [])) // '': the one gh uses
const waits = (ms: number) => Number(process.env.LAKI_GH_TOKEN_MS) || ms // tests' shorter
export const outAs = (login: string) => `gh isn't signed in as ${login}: gh auth login`
export const GH_AS_OUT = /gh isn't signed in as [\w-]+: gh auth login/
const refused = (login: string) => Object.assign(new Error(outAs(login)), { stderr: outAs(login) })
// gh's own accounts: a token in the environment would answer for all of them
const own = () => {
  const env = { ...process.env }
  delete env.GH_TOKEN
  delete env.GITHUB_TOKEN
  return env
}

// the account of a project's or its workspace's own gh calls (undefined: the one gh uses)
export function ghAs(at: At): string | undefined {
  if (at.host) return
  const { id, project = id } = at as Partial<Workspace>
  return project === undefined ? undefined : state.projects.find(p => p.id === project)?.ghAccount
}
// the logins gh is signed in to here, by gh auth status (it exits 1 when one of them has a problem)
export async function ghAccounts(): Promise<string[]> {
  const said = await run('/bin/sh', whole('status'), { timeout: 8000, env: own() }).then(r => r, (e: { stdout?: unknown; stderr?: unknown }) => e)
  return [...new Set([...`${said.stdout ?? ''}\n${said.stderr ?? ''}`.matchAll(/Logged in to github\.com account ([\w-]+)/g)].map(m => m[1]))]
}
export const ghAccountOk = (v: unknown) => (typeof v === 'string' && /^[A-Za-z0-9][\w-]{0,99}$/.test(v) ? v : undefined)

const fresh = (login: string) => (had => (had && Date.now() - had.at < KEEP ? had : undefined))(kept.get(login))
function tokenFor(login: string): Promise<string> {
  const k = fresh(login)
  if (k) return k.p
  const p = run('/bin/sh', tokenOf(login), { timeout: waits(10_000), env: own() }).then(
    r => String(r.stdout).trim() || Promise.reject(refused(login)),
    e => Promise.reject(e.code === 127 ? Object.assign(e, { code: 'ENOENT' }) : typeof e.code === 'number' ? refused(login) : e), // gh missing (the shell's 127); gh's no; else too slow
  )
  const now: Kept = { at: Date.now(), p }
  kept.set(login, now)
  p.then(t => (now.token = t), () => kept.get(login) === now && kept.delete(login))
  return p
}
export const ghEnv = async (login: string) => ({ GH_TOKEN: await tokenFor(login) })
// for a tab's env (core's lakiEnv), which can't wait: the one kept, else asked now.
// ponytail: holds the daemon while gh answers (under 0.1 s, 5 s at most), once in ten minutes a login
function tokenNow(login: string): string {
  const had = fresh(login)?.token
  if (had) return had
  const token = execFileSync('/bin/sh', tokenOf(login), { encoding: 'utf8', timeout: waits(5000), env: own(), stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  if (!token) throw refused(login)
  kept.set(login, { at: Date.now(), token, p: Promise.resolve(token) })
  return token
}
// F302: a sandboxed extension's (widgetBox.ts), at each run of it: a no is kept a minute, so a gh that hangs never holds the daemon at every one
// again: asked anyway (your Retry, once you signed in)
const boxNo = new Map<string, number>()
export function ghBox(login = '', again = false): string {
  if (!again && Date.now() - (boxNo.get(login) ?? 0) < 60_000) throw refused(login)
  try {
    return tokenNow(login)
  } catch (e) {
    boxNo.set(login, Date.now())
    throw e
  }
}
export function ghTab(ws: Workspace): { GH_TOKEN?: string } {
  const login = ghAs(ws)
  const env = projectConfig(ws).env
  if (!login || env?.GH_TOKEN || env?.GITHUB_TOKEN) return {} // yours, set for the project
  try {
    return { GH_TOKEN: tokenNow(login) }
  } catch {
    wsLog(ws, `${outAs(login)} (its new tabs have the account gh uses)`)
    return {}
  }
}

// git asks gh for its password over HTTPS when gh is its credential helper: these ask one
const NET = ['push', 'fetch', 'pull', 'ls-remote']
const asks = (cmd: string, args: string[]) => cmd === 'gh' || (cmd === 'git' && NET.includes(args.find((a, i) => !a.startsWith('-') && !/^-[cC]$/.test(args[i - 1] ?? '')) ?? ''))
// GitHub's no to the token itself
const dead = (cmd: string, said: string) => (cmd === 'gh' ? /HTTP 401|Bad credentials/i : /Authentication failed/i).test(said)
// run, as the account of the project it's for: core's exec, and the gh calls that go around it. again: once more, with a
// newer token: gh swaps an expiring one at any call of its own, and the one kept here is dead from then on
export async function ghRun(at: At, cmd: string, args: string[], o: Opts = {}, again = false): Promise<{ stdout: string; stderr: string }> {
  const login = asks(cmd, args) ? ghAs(at) : undefined
  if (!login) return run(cmd, args, o)
  const as = await (cmd === 'gh' ? ghEnv(login) : ghEnv(login).catch(() => undefined)) // git may need none (SSH, a public repo): it says so itself
  if (!as) return run(cmd, args, o)
  return run(cmd, args, { ...o, env: { ...(o.env ?? process.env), ...as } }).catch(async e => {
    for (const k of ['message', 'stderr', 'stdout'] as const) if (typeof e[k] === 'string') e[k] = e[k].replaceAll(as.GH_TOKEN, '••••')
    if (!dead(cmd, String(e.stderr ?? ''))) throw e
    if (kept.get(login)?.token === as.GH_TOKEN) kept.delete(login)
    const now = again ? undefined : await tokenFor(login).catch(() => undefined)
    if (now && now !== as.GH_TOKEN) return ghRun(at, cmd, args, o, true)
    throw cmd === 'gh' ? refused(login) : e
  })
}
