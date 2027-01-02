// The macOS wrapper sandbox (a profile's wrap: 'macos'; S13: on Linux, bubblewrap's bwrap: bwrapArgv): an agent whose
// own sandbox is off or that has none runs under /usr/bin/sandbox-exec with a profile made here. Each agent's own
// sandbox, as its documentation says (Nov 2026):
// - Claude Code: its own (settings' sandbox: Seatbelt on macOS, for its Bash commands); Laki's profile Sandbox switch.
// - Codex: its own (-s workspace-write: Seatbelt on macOS); Laki's profile Sandbox switch.
// - Antigravity CLI (agy, the gemini agent): its own, off by default (--sandbox: terminal restrictions); Laki doesn't
//   turn it on (agy --help).
// - Grok Build: its own, off by default (--sandbox workspace, GROK_SANDBOX, [sandbox] profile in ~/.grok/config.toml:
//   Seatbelt on macOS); Laki doesn't turn it on (docs.x.ai/build/features/sandbox).
// - OpenCode: none; permission rules only, its shell "runs with the host user's … authority" (opencode.ai/docs/permissions).
// - Pi: none, and no permission prompts (its README: "No permission popups"); every tool runs as you.
// So the wrapper is for OpenCode and Pi, and Antigravity, Grok, Claude or Codex with their own off (one sandbox inside another:
// sandbox-exec can't nest). Pure: the daemon (core.ts wrapCmd) realpaths every path first and passes them as -D
// parameters: a path is never written into the profile's text
import type { Agent } from './types.ts'

// an agent's own sandbox, turned on by its profile's flags or env (Laki's switch for claude and codex: core's sandboxed)
const OWN: Partial<Record<Agent, { args: RegExp; env?: string }>> = {
  gemini: { args: /(^|\s)--sandbox(?=[\s=]|$)(?![\s=]+(false|off)\b)/ }, // agy's: a flag only
  grok: { args: /(^|\s)--sandbox[\s=]+(?!off\b)\S/, env: 'GROK_SANDBOX' },
}
export const ownBoxOn = (agent: string, args = '', env: Record<string, string> = {}) => (o => !!o && (o.args.test(args) || (!!o.env && !!env[o.env] && !/^(0|false|off)$/i.test(env[o.env]))))(OWN[agent as Agent])
// the folders under home an agent writes as it runs (its docs: Claude Code's ~/.claude and ~/.claude.json, Codex's
// CODEX_HOME ~/.codex, agy's ~/.gemini (antigravity-cli, config), Grok's ~/.grok "stays writable … so sessions can persist", OpenCode's
// ~/.local/share/opencode (its log and database), ~/.local/state/opencode, ~/.config/opencode, ~/.opencode/plan)
export const AGENT_WRITES: Record<Agent, string[]> = {
  claude: ['.claude', '.claude.json'],
  codex: ['.codex'],
  gemini: ['.gemini'],
  grok: ['.grok'],
  opencode: ['.local/share/opencode', '.local/state/opencode', '.config/opencode', '.opencode'],
  pi: ['.pi'], // its sessions, settings and sign-ins: ~/.pi/agent (PI_CODING_AGENT_DIR)
  cursor: ['.cursor', '.local/share/cursor-agent'], // its chats, projects' transcripts, cli-config.json; its versions (cursor-agent update)
}
// what no wrapped agent (nor a shared MCP server) reads: keys and tokens, the Keychains, clouds' and clusters' sign-ins,
// browsers' cookies and profiles (each a folder: a subpath rule); every other agent's config (AGENT_WRITES)
export const SECRET_HOME = [
  '.ssh', '.aws', '.gnupg', '.config/gh', 'Library/Keychains',
  '.kube', '.config/gcloud', '.azure', '.terraform.d', '.config/op',
  'Library/Cookies', 'Library/Safari', 'Library/Containers/com.apple.Safari',
  'Library/Application Support/Google/Chrome', 'Library/Application Support/Arc', 'Library/Application Support/BraveSoftware', 'Library/Application Support/Microsoft Edge', 'Library/Application Support/Firefox',
]
// …and these files (a literal rule each): registries' and git's passwords, docker's sign-ins. npm without ~/.npmrc uses
// the public registry (a private one's config goes in the project's own .npmrc); a git credential store or a .netrc
// isn't there for git push over https (its gh or ssh sign-in is the agent's own: SECURITY.md)
export const SECRET_FILES = ['.netrc', '.npmrc', '.pypirc', '.git-credentials', '.gem/credentials', '.cargo/credentials.toml', '.docker/config.json']
// a home path's rule: a file's literal (a secret file, an agent's .claude.json), else a folder's subpath
const kindOf = (rel: string) => (SECRET_FILES.includes(rel) || rel === '.claude.json' ? 'literal' : 'subpath')

// a wrapped profile's network (its net): all, or its listed hosts through Laki's proxy
export const WRAP_NET: ('all' | 'list')[] = ['all', 'list']
export type WrapIn = {
  agent: Agent
  worktree: string
  home: string
  gitDirs?: string[] // what git commit writes for this worktree (a worktree's live in the main repo's .git)
  tmp: string[] // the system's temp folders (/private/tmp, $TMPDIR's)
  write?: string[] // more it may write: its storage folder, its account's folder, Laki's status line folder
  data?: string // Laki's data folder: no file in it read, nor its folders listed (its secrets, ones made later too), but
  // walked through (a stat, a realpath of its worktree in it), so file-read-data only: file-read* breaks the path to them
  allowRead?: string[] // read back out of it, never written: its hook and plugin files, pasted pictures (what it writes too)
  denyRead?: string[] // S27: folders whose files it may not read (a consult's: other workspaces and projects), walked through as the data folder is; allowRead's inside them read back, then theirs inside those hidden again. Never one that holds the home folder or the data folder (its CLI and config there)
  skills?: string[] // Share my skills' folders (daemon/shareSkills.ts), real paths: read though another agent's folder holds them; never one in a secret or Laki's data, nor one that holds a denied folder (~, ~/.claude)
  net?: 'all' | 'list' | 'off' // list: no network but this Mac's (the daemon, Laki's proxy: daemon/netProxy.ts, its HTTPS_PROXY); all, unset: as it is
  ports?: number[] // F41: with net list, this Mac's ports it may reach, none else (a list that names localhost:<port>): the daemon's, the proxy's, $PORT, the listed ones; unset: every one. ponytail: macOS only, bwrap shares the host's loopback as before
  sockets?: string[] // unix sockets it may reach whatever its net (a bot's laki mcp: daemon/ai.ts mcpBridge)
  ptySock?: string // the pty host's socket (proto.ts' ptySock: in the temp folder when the data folder's path is long)
}
// SBPL's last matching rule wins, of rules for the same operation (one for file-read-data wins over file-read*'s, as
// macOS 26 runs it): everything allowed, then writes denied but where it works, then the data folder's files, then what
// it works in and reads of it back, then reads denied of secrets (each a -D parameter: subpath for a folder, literal for
// a file name: .claude.json); a worktree that holds ~/.ssh still can't read it. net list: every connection out denied
// (a unix socket's too: DNS, ssh-agent) but to this Mac's loopback, so a host is reached through Laki's proxy or not at all.
// Whatever its net: no unix socket in the data folder (the pty host's: every terminal) nor the pty host's own, last so it wins.
// No process-info rule: none covers another process's environment (sysctl's KERN_PROCARGS2: macOS 27, a deny-default
// profile read it), and (deny process-info* (target others)) breaks lsof; a tab's keys are files instead (daemon/wrapBox.ts)
// S29: signals to its own sandbox's processes only (itself, its children, a job it left behind; Ctrl-C is the kernel's),
// as bwrap's --unshare-pid does on Linux: never whisper-server, the daemon or another tab's. (deny signal (target others))
// alone stops nothing on macOS 27, and (target pgrp) or (target children) lets it out: checked with sandbox-exec
const OWN_SIGNALS = ['(deny signal)', '(allow signal (target same-sandbox))']
// R97: no window of macOS's from in here: with the Keychain's files unreadable, a write to it asks authd for a new one,
// and authd shows "Keychain Not Found", whose Reset To Defaults empties your real one. Refused, the write fails at once.
// The names a live sandbox-exec probe on macOS 27 hit (authd, for the client: the dialog is SecurityAgent's); never
// trustd.agent (TLS certificates), nor securityd and secd: not needed
const NO_DIALOG = `(deny mach-lookup\n  ${['com.apple.authd', 'com.apple.SecurityAgent', 'com.apple.security.agent'].map(n => `(global-name "${n}")`).join(' ')})`
export function wrapProfile(o: WrapIn): { text: string; params: string[] } {
  const params: string[] = []
  const ref = (path: string, kind: 'subpath' | 'literal' | 'path-literal' = 'subpath') => {
    const k = `P${params.length / 2}`
    params.push('-D', `${k}=${path}`)
    return `(${kind} (param "${k}"))`
  }
  const h = (rel: string) => `${o.home.replace(/\/+$/, '')}/${rel}`
  const own = AGENT_WRITES[o.agent].map(rel => ref(h(rel), kindOf(rel)))
  const writes = [o.worktree, ...o.tmp, ...(o.write ?? [])].map(p => ref(p))
  const git = (o.gitDirs ?? []).map(p => ref(p))
  const others = (Object.keys(AGENT_WRITES) as Agent[]).filter(a => a !== o.agent).flatMap(a => AGENT_WRITES[a]).filter(rel => !AGENT_WRITES[o.agent].includes(rel))
  const reads = [...SECRET_HOME, ...SECRET_FILES, ...others].map(rel => ref(h(rel), kindOf(rel)))
  const data = o.data ? ref(o.data) : undefined
  // only what's in it: a worktree that holds the data folder (a project at ~) doesn't read it all back
  const back = data ? [o.worktree, ...(o.gitDirs ?? []), ...(o.write ?? []), ...(o.allowRead ?? [])].filter(p => p.startsWith(`${o.data!.replace(/\/+$/, '')}/`)).map(p => ref(p)) : []
  const trim = (p: string) => p.replace(/\/+$/, '')
  const within = (p: string, d: string) => p === d || p.startsWith(`${d}/`)
  const shut = [...SECRET_HOME.map(h), ...SECRET_FILES.map(h), ...(o.data ? [o.data] : [])].map(trim)
  const deny = [...shut, ...others.map(h)].map(trim)
  const skills = [...new Set((o.skills ?? []).map(trim))].filter(p => p.startsWith('/') && !p.includes('\0') && !shut.some(d => within(p, d)) && !deny.some(d => within(d, p))).map(p => ref(p))
  const hid = hidden(o)
  const text = [
    '(version 1)',
    '(allow default)',
    ...OWN_SIGNALS,
    NO_DIALOG,
    '(deny file-write*)',
    `(allow file-write*\n  ${[...writes, ...own].join('\n  ')}\n  (literal "/dev/null") (literal "/dev/zero") (literal "/dev/dtracehelper") (literal "/dev/ptmx")\n  (regex #"^/dev/tty") (regex #"^/dev/fd/"))`,
    // its .git (a worktree's file, a checkout's folder) isn't its to write: it names the git folder and the config that
    // Laki's own git reads outside the sandbox (a program to run). What git commit writes there allowed back (gitDirs)
    `(deny file-write* ${ref(`${o.worktree.replace(/\/+$/, '')}/.git`)})`,
    ...(git.length ? [`(allow file-write*\n  ${git.join('\n  ')})`] : []),
    ...(hid.hide.length ? [`(deny file-read-data\n  ${hid.hide.map(p => ref(p)).join('\n  ')})`] : []), // S27: before the data folder's and the secrets' rules, so theirs win
    ...(hid.open.length ? [`(allow file-read-data\n  ${hid.open.map(p => ref(p)).join('\n  ')})`] : []),
    ...(hid.nested.length ? [`(deny file-read-data\n  ${hid.nested.map(p => ref(p)).join('\n  ')})`] : []),
    ...(data ? [`(deny file-read-data ${data})`] : []),
    ...(back.length ? [`(allow file-read-data\n  ${back.join('\n  ')})`] : []), // never one with none: that allows every read
    `(deny file-read*\n  ${reads.join('\n  ')})`,
    ...(data ? [`(deny file-read-data\n  ${reads.join('\n  ')})`] : []), // file-read* never wins over a file-read-data rule, before it or after
    ...(skills.length ? [`(allow file-read*\n  ${skills.join('\n  ')})`, `(allow file-read-data\n  ${skills.join('\n  ')})`] : []), // shared skills: after the denies, so they win
    ...(o.net === 'list' ? ['(deny network-outbound)', ...(o.ports?.length ? [...new Set(o.ports)].filter(p => Number.isInteger(p) && p > 0 && p < 65536).map(p => `(allow network-outbound (remote ip "localhost:${p}"))`) : ['(allow network-outbound (remote ip "localhost:*"))'])] : []),
    ...(o.sockets?.length ? [`(allow network-outbound\n  ${o.sockets.map(s => `(remote unix-socket ${ref(s, 'path-literal')})`).join('\n  ')})`] : []),
    ...(data ? [`(deny network-outbound (remote unix-socket ${data}))`] : []),
    ...(o.ptySock ? [`(deny network-outbound (remote unix-socket ${ref(o.ptySock, 'path-literal')}))`] : []),
    '',
  ].join('\n')
  return { text, params }
}
// S27: denyRead as the rules take it: the folders hidden (none that holds the home folder or the data folder), what of
// allowRead lies inside them (read back), and the hidden ones inside that again
function hidden(o: Pick<WrapIn, 'denyRead' | 'allowRead' | 'home' | 'data'>) {
  const trim = (p: string) => p.replace(/\/+$/, '') || '/'
  const within = (p: string, d: string) => p === d || p.startsWith(`${d}/`)
  const keep = [trim(o.home), ...(o.data ? [trim(o.data)] : [])]
  const hide = [...new Set((o.denyRead ?? []).map(trim))].filter(p => p.startsWith('/') && !p.includes('\0') && !keep.some(k => within(k, p)))
  const open = [...new Set((o.allowRead ?? []).map(trim))].filter(p => hide.some(d => within(p, d)))
  return { hide, open, nested: hide.filter(d => open.some(p => d !== p && within(d, p))) }
}
// #5: a shared MCP server's process (McpServer.sandbox; daemon/mcpShare.ts): one process every agent's calls go
// through, so a wrapped agent's tab can't reach past its own sandbox by it. It reads none of SECRET_HOME and SECRET_FILES (keys, tokens,
// the Keychains), no other agent's settings and no file in Laki's data folder (its token, each tab's key; walked
// through: file-read-data only, as wrapProfile's), nor reaches a unix socket there; it writes as it would (its caches).
// Paths as -D parameters, realpathed by the caller
export function mcpProfile(o: { home: string; data: string; ptySock?: string }): { text: string; params: string[] } {
  const params: string[] = []
  const ref = (path: string, kind: 'subpath' | 'literal' | 'path-literal' = 'subpath') => (k => (params.push('-D', `${k}=${path}`), `(${kind} (param "${k}"))`))(`P${params.length / 2}`)
  const h = (rel: string) => `${o.home.replace(/\/+$/, '')}/${rel}`
  const reads = [...SECRET_HOME, ...SECRET_FILES, ...Object.values(AGENT_WRITES).flat()].map(rel => ref(h(rel), kindOf(rel)))
  const data = ref(o.data)
  const text = ['(version 1)', '(allow default)', ...OWN_SIGNALS, NO_DIALOG, `(deny file-read-data ${data})`, `(deny file-read*\n  ${reads.join('\n  ')})`, `(deny file-read-data\n  ${reads.join('\n  ')})`, `(deny network-outbound (remote unix-socket ${data}))`, ...(o.ptySock ? [`(deny network-outbound (remote unix-socket ${ref(o.ptySock, 'path-literal')}))`] : []), ''].join('\n')
  return { text, params }
}
// F302: an extension's commands (daemon/widgetBox.ts): mcpProfile's reads, and its writes too: only its folder (dir), the temp
// folders, its store (a prefix: its lock and the file it's renamed from sit beside it) and its instances (write). The data folder after
// the temp ones, as it may be in one (a rig's), then what's its own there read back: dir only when it's in there (one that
// holds the data folder or ~ would open them again). Laki opens its store and instances by name, outside the sandbox: no link
// may take their place, nor its instances' folder be swapped for one. What macOS would start for it starts outside: no job of launchd's,
// no app opened (open), none driven (osascript). socks: unix sockets it never reaches (your ssh-agent's)
export type ExtBox = { home: string; data: string; ptySock?: string; socks?: string[]; tmp: string[]; dir: string; store: string; write: string[]; read: string[] }
// a socket in a folder it can't read is still reached by its path: gpg-agent's in ~/.gnupg, ssh's open connections in ~/.ssh; launchd's ssh-agent
// too when $SSH_AUTH_SOCK names another
const LAUNCHD_SSH = '(deny network-outbound (remote unix-socket (path-regex #"^/private/(tmp|var/run)/com\\.apple\\.launchd\\.")))'
const inData = (o: ExtBox) => o.dir.startsWith(`${o.data}/`)
export function extProfile(o: ExtBox): { text: string; params: string[] } {
  const params: string[] = []
  const ref = (path: string, kind: 'subpath' | 'literal' | 'path-literal' | 'prefix' = 'subpath') => (k => (params.push('-D', `${k}=${path}`), `(${kind} (param "${k}"))`))(`P${params.length / 2}`)
  const h = (rel: string) => `${o.home.replace(/\/+$/, '')}/${rel}`
  const reads = [...SECRET_HOME, ...SECRET_FILES, ...Object.values(AGENT_WRITES).flat()].map(rel => ref(h(rel), kindOf(rel)))
  const data = ref(o.data)
  const its = [ref(o.store, 'prefix'), ...o.write.map(p => ref(p))].join('\n  ')
  const own = `${inData(o) ? `${ref(o.dir)}\n  ` : ''}${its}`
  const dev = '(literal "/dev/null") (literal "/dev/zero") (literal "/dev/dtracehelper") (literal "/dev/ptmx")\n  (regex #"^/dev/tty") (regex #"^/dev/fd/")'
  const text = [
    '(version 1)', '(allow default)', ...OWN_SIGNALS, NO_DIALOG,
    '(deny job-creation)', '(deny lsopen)', '(deny appleevent-send)',
    '(deny file-write*)', `(allow file-write*\n  ${[...o.tmp, ...(inData(o) ? [] : [o.dir])].map(p => ref(p)).join('\n  ')}\n  ${dev})`, `(deny file-write* ${data})`,
    `(deny file-write*\n  ${reads.join('\n  ')})`, `(allow file-write*\n  ${own})`,
    ...o.write.map(p => `(deny file-write* ${ref(p, 'literal')})`), `(deny file-write-create (require-all (vnode-type SYMLINK) (require-any\n  ${its})))`,
    `(deny file-read-data ${data})`, `(allow file-read-data\n  ${own}\n  ${o.read.map(p => ref(p)).join('\n  ')})`,
    `(deny file-read*\n  ${reads.join('\n  ')})`, `(deny file-read-data\n  ${reads.join('\n  ')})`,
    `(deny network-outbound (remote unix-socket ${data}))`, LAUNCHD_SSH, ...[...SECRET_HOME, ...Object.values(AGENT_WRITES).flat()].filter(rel => kindOf(rel) === 'subpath').map(rel => `(deny network-outbound (remote unix-socket ${ref(h(rel))}))`), ...[o.ptySock, ...(o.socks ?? [])].flatMap(s => (s ? [`(deny network-outbound (remote unix-socket ${ref(s, 'path-literal')}))`] : [])), '',
  ].join('\n')
  return { text, params }
}
// S13: the Linux wrapper (a profile's wrap there): bubblewrap's arguments for the same rules, its mounts in order (a
// later one on top): the system read-only, a fresh /dev and /proc (its own processes only: --unshare-pid); Laki's data
// folder emptied (a tmpfs), then what it reads of it bound back read-only; what it writes bound writable (the worktree,
// temp folders, its storage, its own settings: -try, one not there skipped); its .git read-only, what git commit writes
// writable again; then every secret (SECRET_HOME, LINUX_SECRET_HOME, SECRET_FILES, other agents' settings) hidden, a
// folder under a tmpfs, a file under /dev/null, only those there (a mount needs its point: there); shared skills and its
// sockets after; the pty host's socket hidden. Pure: test/wrap.test.ts.
// ponytail: net list isn't enforced on Linux, only its proxy in the environment (a network namespace would cut the
// daemon and Laki's proxy, both on the host's loopback); net off neither, as on a Mac (it's codex's own flag, for its
// commands: --unshare-net would cut codex itself off its model); no --new-session (a TUI needs its terminal: TIOCSTI is the
// kernel's to refuse, 6.2's dev.tty.legacy_tiocsti)
export const LINUX_SECRET_HOME = ['.local/share/keyrings', '.password-store', '.config/google-chrome', '.config/chromium', '.config/BraveSoftware', '.config/microsoft-edge', '.mozilla']
export function bwrapArgv(o: WrapIn, there: (path: string) => boolean = () => true): string[] {
  const trim = (p: string) => p.replace(/\/+$/, '') || '/'
  const h = (rel: string) => `${trim(o.home)}/${rel}`
  const within = (p: string, d: string) => p === d || p.startsWith(`${d}/`)
  const data = o.data ? trim(o.data) : undefined
  const mine = AGENT_WRITES[o.agent]
  const others = (Object.keys(AGENT_WRITES) as Agent[]).filter(a => a !== o.agent).flatMap(a => AGENT_WRITES[a]).filter(rel => !mine.includes(rel))
  const secrets = [...SECRET_HOME, ...LINUX_SECRET_HOME, ...SECRET_FILES]
  const shut = [...secrets.map(h), ...(data ? [data] : [])]
  const deny = [...shut, ...others.map(h)]
  const skills = [...new Set((o.skills ?? []).map(trim))].filter(p => p.startsWith('/') && !p.includes('\0') && !shut.some(d => within(p, d)) && !deny.some(d => within(d, p)))
  const git = `${trim(o.worktree)}/.git`
  const pty = o.ptySock && there(o.ptySock) && !(data && within(o.ptySock, data)) ? o.ptySock : undefined
  return [
    ...['--die-with-parent', '--unshare-pid', '--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc'],
    ...(data && there(data) ? ['--tmpfs', data] : []),
    ...(data ? (o.allowRead ?? []).map(trim).filter(p => within(p, data)) : []).flatMap(p => ['--ro-bind-try', p, p]),
    ...[o.worktree, ...o.tmp, ...(o.write ?? []), ...mine.map(h)].map(trim).flatMap(p => ['--bind-try', p, p]),
    // S27: after the binds, so one in /tmp isn't mounted back over its tmpfs
    ...(h => [...h.hide.filter(there).flatMap(p => ['--tmpfs', p]), ...h.open.flatMap(p => ['--ro-bind-try', p, p]), ...h.nested.filter(there).flatMap(p => ['--tmpfs', p])])(hidden(o)),
    ...(there(git) ? ['--ro-bind', git, git] : []),
    ...(o.gitDirs ?? []).map(trim).flatMap(p => ['--bind-try', p, p]),
    ...[...secrets, ...others].filter(rel => there(h(rel))).flatMap(rel => (kindOf(rel) === 'literal' ? ['--ro-bind', '/dev/null', h(rel)] : ['--tmpfs', h(rel)])),
    ...skills.flatMap(p => ['--ro-bind-try', p, p]),
    ...(o.sockets ?? []).flatMap(p => ['--bind-try', p, p]),
    ...(pty ? ['--ro-bind', '/dev/null', pty] : []),
  ]
}
// S18: mcpProfile's rules under bubblewrap (a shared MCP server's process on Linux): everything as it is and writable (its
// caches), its own processes only, Laki's data folder emptied (its token, each tab's key, the sockets there), every
// secret and every agent's settings hidden as bwrapArgv hides them (only those there), the pty host's socket under /dev/null
export function mcpBwrapArgv(o: { home: string; data: string; ptySock?: string }, there: (path: string) => boolean = () => true): string[] {
  const trim = (p: string) => p.replace(/\/+$/, '') || '/'
  const h = (rel: string) => `${trim(o.home)}/${rel}`
  const data = trim(o.data)
  const pty = o.ptySock && there(o.ptySock) && o.ptySock !== data && !o.ptySock.startsWith(`${data}/`) ? o.ptySock : undefined
  const hide = [...new Set([...SECRET_HOME, ...LINUX_SECRET_HOME, ...SECRET_FILES, ...Object.values(AGENT_WRITES).flat()])]
  return [
    ...['--die-with-parent', '--unshare-pid', '--bind', '/', '/', '--dev', '/dev', '--proc', '/proc'],
    ...(there(data) ? ['--tmpfs', data] : []),
    ...hide.filter(rel => there(h(rel))).flatMap(rel => (kindOf(rel) === 'literal' ? ['--ro-bind', '/dev/null', h(rel)] : ['--tmpfs', h(rel)])),
    ...(pty ? ['--ro-bind', '/dev/null', pty] : []),
  ]
}
// F302: extProfile's rules under bubblewrap: the system read-only, the temp folders writable, the data folder emptied, then its own there
// bound back (only what's there: a mount needs its point), then every secret hidden as mcpBwrapArgv hides them
export function extBwrapArgv(o: ExtBox, there: (path: string) => boolean = () => true): string[] {
  const h = (rel: string) => `${o.home.replace(/\/+$/, '')}/${rel}`
  const hide = [...new Set([...SECRET_HOME, ...LINUX_SECRET_HOME, ...SECRET_FILES, ...Object.values(AGENT_WRITES).flat()])]
  const socks = [o.ptySock, ...(o.socks ?? [])].filter((s): s is string => !!s && there(s) && !s.startsWith(`${o.data}/`))
  return [
    ...['--die-with-parent', '--unshare-pid', '--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc'],
    ...[...o.tmp, ...(inData(o) ? [] : [o.dir])].flatMap(p => ['--bind-try', p, p]),
    ...(there(o.data) ? ['--tmpfs', o.data] : []),
    ...o.read.flatMap(p => ['--ro-bind-try', p, p]),
    ...[...(inData(o) ? [o.dir] : []), o.store, ...o.write].flatMap(p => ['--bind-try', p, p]),
    ...hide.filter(rel => there(h(rel))).flatMap(rel => (kindOf(rel) === 'literal' ? ['--ro-bind', '/dev/null', h(rel)] : ['--tmpfs', h(rel)])),
    ...socks.flatMap(s => ['--ro-bind', '/dev/null', s]),
  ]
}
// a refused write in what a wrapped tab printed: the path, when the line says Operation not permitted (macOS's EPERM)
// or Read-only file system (Linux's: bubblewrap's read-only mounts, EROFS)
export function wrapRefused(out: string): string | undefined {
  const t = out.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '')
  const m = /(\/[^\s'":]+)['"]?:?\s*(?:Operation not permitted|Read-only file system)/i.exec(t) ?? /(?:operation not permitted|read-only file system),? \w+ ['"](\/[^'"]+)['"]/i.exec(t)
  return m?.[1]
}
