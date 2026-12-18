// The macOS wrapper sandbox (a profile's wrap, shared/wrap.ts; S13: bubblewrap on Linux): moved out of core.ts as it was (test/docs.test.ts
// CORE_MAX); core re-exports what other modules import from it. In core's cycle: nothing here reads another module's
// binding as it loads (test/load-order.test.ts).
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, realpathSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { ptySock } from '../ptyhost/proto.ts'
import { type Agent, isAccountAgent, isAgent, netList, netPorts, type Tab, type Workspace } from '../shared/types.ts'
import { writeAtomic } from '../shared/conn.ts'
import { bwrapArgv, ownBoxOn, type WrapIn, wrapProfile, wrapRefused } from '../shared/wrap.ts'
import { accountEnv, accountFor } from './accounts.ts'
import { changed, claudePlugin, gitWrites, hookFiles, localHooks, presetOf, q, rtOf, runDir, sandboxed, state } from './core.ts'
import { dir, inRig } from './dir.ts'
import { statusDir, statusSh } from './meters.ts'
import { proxyFor, proxyPort, proxyUp } from './netProxy.ts'
import { peerOn } from './callers.ts'
import { daemonPort } from './remote.ts'
import { ownPorts } from './netAddr.ts'
import { secretsDirOf } from './secrets.ts'
import { piDir } from './share.ts'
import { sharedFor as skillsShared, shareOn } from './shareSkills.ts'

// S12, P0: a tab's start's keys (its hooks' LAKI_HOOK, its laki calls' LAKI_TAB_TOKEN) in 0600 files of a folder of its
// own, <data>/tabkeys/<tab>/, only their paths in its env (LAKI_HOOK_FILE, LAKI_TAB_TOKEN_FILE). An environment is any
// process's of yours to read (sysctl's KERN_PROCARGS2, ps eww: a sandboxed tab read a sibling's token, then called as
// it), and no Seatbelt rule stops that (process-info* doesn't cover it, and it breaks lsof); a file in Laki's data folder
// is no sandboxed tab's to read but its own (wrapCmd's allowRead; claude's denyRead). Written each start, gone with the
// tab (core's tabFilesGone), a folder for no tab there gone as the daemon starts. ponytail: codex's workspace-write
// sandbox reads every file, these too
export const keysDir = (tab: string) => join(dir, 'tabkeys', tab.replace(/[^\w.-]/g, ''))
export function tabKeysPut(tab: string, hook: string, token: string): Record<string, string> {
  const put = (name: string, v: string) => (f => (writeAtomic(f, v, 0o600), f))(join(keysDir(tab), name))
  return { LAKI_HOOK_FILE: put('hook', hook), ...(token && { LAKI_TAB_TOKEN_FILE: put('token', token) }) }
}
export function tabKeysTidy(tabs: Set<string>) {
  let names: string[] = []
  try {
    names = readdirSync(join(dir, 'tabkeys'))
  } catch {}
  for (const n of names) if (![...tabs].some(t => keysDir(t).endsWith(`/${n}`))) rmSync(join(dir, 'tabkeys', n), { recursive: true, force: true })
}

// the agent's command under sandbox-exec, its
// profile made for this tab's worktree, every path realpath-ed and passed as a -D parameter (the line names env vars
// only: "$LAKI_SB_…", never a path or the profile). Not on an SSH host, never with the agent's own sandbox on (sandboxed,
// ownBoxOn: one can't nest), not for a tab restarted without it (tab.wrap false: tabUnbox)
export function wrapped(tab: Tab) {
  const pr = presetOf(tab)
  const ws = state.workspaces.find(w => w.id === tab.workspace)
  return (process.platform === 'darwin' || process.platform === 'linux') && tab.kind === 'agent' && pr?.wrap === 'macos' && tab.wrap !== false && isAgent(tab.preset ?? '') && !!ws && !ws.host && !sandboxed(tab) && !ownBoxOn(tab.preset!, pr.args, pr.env)
}
// sandbox-exec as PATH has it (/usr/bin/sandbox-exec; a test's fake first)
export const sandboxBin = () => (inRig() && process.env.LAKI_TEST_NO_SANDBOX_EXEC === '1' ? undefined : (process.env.PATH ?? '').split(':').filter(Boolean).map(d => join(d, 'sandbox-exec')).find(f => existsSync(f))) // a test's Mac without it
// S13: the wrapper's own, sandbox-exec on a Mac, bubblewrap's bwrap on Linux (PATH's, else /usr/bin's; found once)
let bwrapAt: string | undefined
const bwrapBin = () => (inRig() && process.env.LAKI_TEST_NO_SANDBOX_EXEC === '1' ? undefined : (bwrapAt ??= [...(process.env.PATH ?? '').split(':').filter(Boolean), '/usr/bin'].map(d => join(d, 'bwrap')).find(f => existsSync(f))))
export const wrapBin = () => (process.platform === 'linux' ? bwrapBin() : sandboxBin())
export const WRAP_MISSING =
  process.platform === 'linux'
    ? "bubblewrap (bwrap) isn't on this computer: the profile's wrapper sandbox can't start, so the agent doesn't (install it: sudo apt install bubblewrap, sudo dnf install bubblewrap or sudo pacman -S bubblewrap; or turn the wrapper off in its profile)"
    : "macOS's sandbox-exec (/usr/bin/sandbox-exec) isn't on this Mac: the profile's wrapper sandbox can't start, so the agent doesn't (turn it off in its profile to run it without)"
// S18: a sandbox's rules for a process Laki spawns itself (a bot's CLI, a shared MCP server), never in argv where ps shows
// every process its text and your secrets' paths: in a 0600 file of run/ (in Laki's data folder, which the sandbox
// denies), sandbox-exec's profile with its -D parameters written in (SBPL's strings escape as JSON's do: \" and \\), or
// bwrap's arguments NUL-separated (its --args). The caller removes it as the process ends; the daemon's start sweeps run/
export function sbFile(p: { text: string; params: string[] }, name: string) {
  const vals = new Map<string, string>()
  for (let i = 0; i + 1 < p.params.length; i += 2) (([k, ...v]) => vals.set(k, v.join('=')))(p.params[i + 1].split('='))
  const file = join(runDir, `${name}-${randomBytes(8).toString('hex')}.sb`)
  writeAtomic(file, p.text.replace(/\(param "(P\d+)"\)/g, (_, k: string) => JSON.stringify(vals.get(k) ?? '')), 0o600)
  return file
}
export function argsFile(argv: string[], name: string) {
  const file = join(runDir, `${name}-${randomBytes(8).toString('hex')}.args`)
  writeAtomic(file, `${argv.join('\0')}\0`, 0o600)
  return file
}
// a command under bwrap with its arguments from a file: a shell opens it on fd 3 and execs bwrap (its argv: no path)
export const bwrapRun = (bin: string, file: string, cmd: string, args: string[]) => ({ cmd: '/bin/sh', args: ['-c', 'f=$1; shift; exec "$0" --args 3 "$@" 3<"$f"', bin, file, cmd, ...args] })
// a path as the sandbox sees it: its realpath, or its nearest folder's and the rest (one not made yet)
export function realOf(p: string): string {
  try {
    return realpathSync(p)
  } catch {
    const up = dirname(p)
    return up === p ? p : join(realOf(up), basename(p))
  }
}
// what a wrapped agent and its hooks read in the data folder: claude's settings and plugin, opencode's
// config folder, the status line's script, laki hook's tool-gates (S11: its failClosed). Pasted pictures and files: its
// own workspace's (core's keepIn: images/<ws>/, files/<ws>/), and the ones with none (_global: a new workspace's or a
// to-do's, pasted before it was there) its first prompt names, each alone (keptNamed; a secret's in ws-secrets/_new too). ponytail: one sent later from
// _global (Laki AI's, a scheduled task's) isn't readable; the sender passing its ws is the fix
const wrapReads = () => [...new Set([...Object.keys(hookFiles(localHooks)), ...Object.keys(claudePlugin())].map(f => f.split('/')[0]))].map(f => join(dir, f)).concat(statusSh, join(dir, 'tool-gates'))
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export const keptNamed = (env: Record<string, string>) => {
  const re = new RegExp(`${esc(join(dir, 'images', '_global'))}/\\d{10,}-[\\da-f]{6}\\.[A-Za-z]+|${esc(join(dir, 'files', '_global'))}/\\d{10,}-[\\da-f]{6}(?=/)|${esc(secretsDirOf('_new'))}/[a-z0-9-]+-[\\da-f]{6}(?![\\w-])`, 'g')
  return [...new Set(Object.entries(env).flatMap(([k, v]) => (k.startsWith('LAKI_ARG_') ? (v.match(re) ?? []) : [])))]
}
export function wrapCmd(tab: Tab, line: string, env: Record<string, string>): { cmd: string; env: Record<string, string> } {
  const bin = wrapBin()
  if (!bin) throw new Error(WRAP_MISSING)
  const linux = process.platform === 'linux'
  const ws = state.workspaces.find(w => w.id === tab.workspace)!
  const account = isAccountAgent(tab.preset ?? '') ? Object.values(accountEnv(accountFor(tab, presetOf(tab)?.account)))[0] : undefined // another of your accounts: its folder, in Laki's data folder
  // R22: its hook spool's folder (laki hook's <tab>/events.jsonl), made first: bubblewrap binds what's there, and the
  // folder, not the file, so the daemon taking the file (a rename) never leaves the tab's later lines on the taken one
  const late = join(dir, 'hooks-late', tab.id.replace(/[^\w.-]/g, ''))
  mkdirSync(late, { recursive: true, mode: 0o700 })
  mkdirSync(secretsDirOf(ws.id), { recursive: true, mode: 0o700 }) // S25: read only, made first too: a secret given later shows in what's bound
  const o: WrapIn = {
    agent: tab.preset as Agent,
    worktree: realOf(ws.path),
    home: realOf(homedir()),
    gitDirs: gitWrites(ws.path, true).map(realOf), // the files git commit writes, never a worktree's whole git folder (its config.worktree: a program Laki's own git runs)
    tmp: linux ? [...new Set([realOf('/tmp'), realOf(tmpdir())])] : [realOf('/tmp'), dirname(realOf(tmpdir()))], // a Mac's $TMPDIR is …/T: its folder's
    write: [realOf(late), ...(ws.storage ? [realOf(ws.storage)] : []), ...(tab.preset === 'claude' ? [realOf(statusDir)] : []), ...(account ? [realOf(account)] : []), ...(tab.preset === 'pi' && env.PI_CODING_AGENT_DIR ? [realOf(piDir(env))] : [])], // Pi's agent folder where its profile or Settings put it (~/.pi's: AGENT_WRITES)
    data: realOf(dir), // S6: the whole folder, never a list of its secrets (one added later: trusted clients' tokens)
    allowRead: [...wrapReads(), join(dir, 'images', ws.id), join(dir, 'files', ws.id), secretsDirOf(ws.id), ...keptNamed(env), join(dir, 'mcp', `${tab.id}.json`), keysDir(tab.id), ...['claude', 'codex', 'grok'].map(a => join(dir, a, 'notes', `${tab.id.replace(/[^\w.-]/g, '')}.md`)), ...(account ? [account] : []), ...(p => (p && !p.kind && p.git !== false && p.path !== ws.path ? [p.path] : []))(state.projects.find(p => p.id === ws.project))].map(realOf), // its project's checkout: a repo in the data folder (the sample) has its git config there (S34: a repo's alone: No project's path is every one of its workspaces'); its own --mcp-config (mcpFile) and Laki's note (core's memoryFile: claude's --append-system-prompt-file, codex's memory)
    net: presetOf(tab)?.net,
    ...(presetOf(tab)?.net === 'list' && !linux && (np => np.length > 0 && { ports: [...ownPorts(), ws.port, ...np].filter((p): p is number => typeof p === 'number' && p > 0) })(netPorts(netList(f => existsSync(join(ws.path, f)), tab.preset ?? '', state.projects.find(p => p.id === ws.project)?.netAllow)))), // F41: a list that names localhost:<port>: those, Laki's own (the daemon's, hooks', the proxies') and $PORT, never this Mac's every port
    skills: shareOn() ? skillsShared(tab.preset ?? '').map(s => realOf(s.path)) : [], // #5: Share my skills' folders (another agent's: denied otherwise)
    ptySock: realOf(ptySock()),
  }
  const via = presetOf(tab)?.net === 'list' ? proxyFor(tab.id) : undefined // its hosts through Laki's proxy (netProxy.ts), nothing else out
  const proxy: Record<string, string> = via ? { HTTPS_PROXY: via, HTTP_PROXY: via, https_proxy: via, http_proxy: via, NO_PROXY: 'localhost,127.0.0.1', no_proxy: 'localhost,127.0.0.1' } : {}
  // S9: the profile in a 0600 file of the tab's keys (gone with them), never its argv (ps aux) nor its env; its paths stay
  // -D parameters (sandbox-exec -f takes them as -p does), so no path is ever spliced into the profile's text
  if (linux) {
    // S13: bwrap's arguments NUL-separated in a 0600 file of the tab's keys, read on fd 3 (--args): never its argv
    const f = join(keysDir(tab.id), 'bwrap.args')
    writeAtomic(f, `${bwrapArgv(o, existsSync).join('\0')}\0`, 0o600)
    return { cmd: `${q(bin)} --args 3 /bin/sh -c "$LAKI_SB_CMD" 3<"$LAKI_SB_FILE"`, env: { ...env, ...proxy, LAKI_SB_FILE: f, LAKI_SB_CMD: line, ...(daemonPort && { LAKI_DAEMON_PORT: String(daemonPort) }) } }
  }
  const { text, params } = wrapProfile(o)
  const sb = join(keysDir(tab.id), 'sandbox.sb')
  writeAtomic(sb, text, 0o600)
  const out: Record<string, string> = { ...env, ...proxy, LAKI_SB_FILE: sb, LAKI_SB_CMD: line, ...(daemonPort && { LAKI_DAEMON_PORT: String(daemonPort) }) }
  const ds: string[] = []
  for (let i = 1; i < params.length; i += 2) (out[`LAKI_SB_D${ds.length}`] = params[i]), ds.push(`-D "$LAKI_SB_D${ds.length}"`)
  return { cmd: `${q(bin)} -f "$LAKI_SB_FILE" ${ds.join(' ')} /bin/sh -c "$LAKI_SB_CMD"`, env: out }
}
// S27: a consult's agent CLI (laki_consult: ai.ts aiOnce's box) in the wrapper sandbox, read only: it writes temp
// folders, its agent's own config and its account's folder, nothing of the workspace; it reads the workspace and its
// repo's git, no other workspace's or project's files (on this Mac), nothing of Laki's data folder but the call's own
// files (read), none of SECRET_HOME. No sandbox on this computer: undefined (rpcGates' boxNo refuses a sandboxed
// caller's consult then; anyone else's runs as it did). The rules in a 0600 file of run/, gone with done (as a bot's)
export function consultBox(ws: Workspace, agent: Agent, write: string[] = []) {
  const bin = wrapBin()
  if (!bin) return undefined
  const linux = process.platform === 'linux'
  const tmp = linux ? [...new Set([realOf('/tmp'), realOf(tmpdir())])] : [realOf('/tmp'), dirname(realOf(tmpdir()))]
  const proj = state.projects.find(p => p.id === ws.project)
  const repoGit = proj?.path && proj.path !== ws.path ? [join(proj.path, '.git')] : []
  // S34: No project's folder is left out: it holds this workspace, and Laki's data folder, hidden whole, holds it
  const others = [...state.projects.filter(p => !p.host && p.path && p.kind !== 'scratch'), ...state.workspaces.filter(w => w.id !== ws.id && !w.host && w.path)].map(x => realOf(x.path))
  const o: WrapIn = { agent, worktree: tmp[0], home: realOf(homedir()), tmp, write: write.map(realOf), data: realOf(dir), allowRead: [ws.path, ...repoGit].map(realOf), denyRead: others, ptySock: realOf(ptySock()) }
  return (cmd: string, args: string[], read: string[] = []) => {
    const w = { ...o, allowRead: [...o.allowRead!, ...read.map(realOf)] }
    const file = linux ? argsFile(bwrapArgv(w, existsSync), 'consult') : sbFile(wrapProfile(w), 'consult')
    return { ...(linux ? bwrapRun(bin, file, cmd, args) : { cmd: bin, args: ['-f', file, cmd, ...args] }), done: () => rmSync(file, { force: true }) }
  }
}
// a write the wrapper refused, as the tab printed it (Operation not permitted for a path out of where it works): the
// tab's boxed, its card's Restart without the wrapper
export function wrapSeen(tab: Tab, data: string) {
  if (!/not permitted|read-only file system/i.test(data) || !wrapped(tab)) return
  const path = wrapRefused(data)
  const ws = state.workspaces.find(w => w.id === tab.workspace)
  if (!path || !ws || path.startsWith(`${realOf(ws.path)}/`) || path.startsWith(`${ws.path}/`)) return
  const r = rtOf(tab.id)
  if (r.boxed?.cmd === path) return
  r.boxed = { cmd: path, why: `The wrapper sandbox refused ${path}: it writes only in its worktree, its git folder, temp folders and its own config`, wrap: true }
  changed()
}

// the wrapper's network proxy (netProxy.ts), up before tabs start again (main.ts): a wrapped tab on a list gets its
// project's hosts now (netList, the card's Allow this domain at once), a refused one its card (boxed, with the host)
export const netProxyUp = () =>
  proxyUp(join(dir, 'net-proxy.json'), {
    list: id => {
      if (id.startsWith('bot-')) return state.bots?.find(x => `bot-${x.id}` === id && x.level)?.net // a bot's sandbox (bots.ts botBox)
      const t = state.tabs.find(x => x.id === id)
      const ws = t && state.workspaces.find(w => w.id === t.workspace)
      if (!t || !ws || !wrapped(t) || presetOf(t)?.net !== 'list') return
      return netList(f => existsSync(join(ws.path, f)), t.preset ?? '', state.projects.find(p => p.id === ws.project)?.netAllow)
    },
    ports: ownPorts, // localhost's, through the proxy: never one of Laki's own (S18: netAddr.ts ownPorts, not the daemon's alone)
    // S9: the password's own tab's process (a sibling's that read it with ps eww: refused); a bot's: under the daemon, in no tab
    verifyPeer: async (port, id) => (p => (id.startsWith('bot-') ? p.own : p.tab?.id === id))(await peerOn(port, proxyPort() ?? 0)),
    refused: (id, host) => {
      const r = rtOf(id)
      if (r.boxed?.host === host) return
      r.boxed = { cmd: host, why: `The wrapper sandbox's network refused ${host}: it reaches only this profile's listed hosts`, host, wrap: true }
      changed()
    },
  })
