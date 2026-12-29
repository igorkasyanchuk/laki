// A permission card's words (ai.ts aiPermission): what it shows of the tool's input, why it asks, and what Always for this
// bot covers. Pure: test/bot-powers.test.ts
import { fenced } from '../shared/fence.ts'
import { secretsIn } from '../shared/secrets.ts'
import { codesOf, HIDDEN } from '../shared/types.ts'

// what a permission card shows of a tool's input, so what's allowed is what's read: what it's on (a file, a command, an
// address) in its line, again whole below when the line can't hold it as it is (long, several lines, a backtick); its
// other fields as JSON (an MCP tool's, Bash's timeout); a body (a comment it would post) as it goes. Each block up to
// BODY_SHOWN, what's past it counted. A shell command's folder (cwd) and that it stays running (S38) are said in words,
// on the card's first line, so the Board's has them too
const PERM_ON = ['file_path', 'path', 'command', 'url', 'pattern']
const PERM_LINE = 300
// S44: what a card wouldn't show you (a direction override, a zero-width character): shown as its code point
const HIDDEN_ALL = new RegExp(HIDDEN, 'gu')
export const unhide = (s: string) => s.replace(HIDDEN_ALL, c => `<${codesOf(c)}>`)
export const hasHidden = (x: unknown): boolean => (typeof x === 'string' ? HIDDEN.test(x) : !!x && typeof x === 'object' && Object.entries(x).some(([k, v]) => HIDDEN.test(k) || hasHidden(v)))
const flat = (s: string) => s.replace(/`/g, "'").replace(/[\r\n]+/g, ' ')
const inBack = (i: Record<string, unknown>) => i.background === true || i.run_in_background === true // botShell's, claude's
export function permShows(i: Record<string, unknown>, tool = '') {
  const block = (s: string) => `\n\n${fenced(s.slice(0, BODY_SHOWN))}${s.length > BODY_SHOWN ? `\n(${s.length - BODY_SHOWN} more characters)` : ''}`
  const body = typeof i.body === 'string' && i.body.trim() ? unhide(i.body.replace(/\r\n/g, '\n')) : ''
  const key = PERM_ON.find(k => typeof i[k] === 'string' && i[k])
  const cwd = key === 'command' && typeof i.cwd === 'string' ? unhide(i.cwd) : ''
  const back = key === 'command' && inBack(i)
  const rest = Object.fromEntries(Object.entries(i).filter(([k, v]) => k !== key && !(k === 'body' && body) && v !== undefined && !(k === 'cwd' && cwd) && !(key === 'command' && k === 'movesOn') && !(back && /^(run_in_)?background$/.test(k))))
  const some = Object.keys(rest).length > 0
  const on = unhide(key ? String(i[key]) : some ? JSON.stringify(rest) : '')
  const whole = on.length <= PERM_LINE && !/[\r\n`]/.test(on)
  const json = some && (key || !whole) ? block(unhide(JSON.stringify(rest, null, 2))) : ''
  return { what: whole ? on : `${flat(on.slice(0, PERM_LINE))}…`, more: `${hasHidden([tool, i]) ? ' **Has hidden characters**, each shown here as its code.' : ''}${cwd ? ` Folder: \`${flat(cwd)}\`.` : ''}${back ? ' Stays running after the reply.' : key === 'command' && typeof i.movesOn === 'string' ? ` Past ${i.movesOn} it goes on in the background.` : ''}${key && !whole ? block(on) : ''}${json}${body ? block(body) : ''}` }
}
export const PERM_WHY = 'It needs your OK: Laki AI may use only its laki tools unasked.'
export const LAKI_OP = /^laki_[a-z]+ [a-z]+$/ // L1's asks: a tool and its op (tools.ts allowed)
export const LAKI_WHY = 'It reaches outside Laki or changes something of yours, so it needs your OK.' // L1's asks
export const BODY_SHOWN = 4000 // a permission card's body, whole up to here (tools.ts allowed refuses a longer one)
// Always for this bot's entry (S37): a tool's name; a shell command's program and subcommand in Claude Code's style
// (Bash(gh pr:*)); or the command word for word (Bash(rm -rf build)) when those two don't say what it does: a program that
// runs, changes or sends whatever it's told (EXACT; EXACT_PAIRS: a program and its subcommand, npm run), an option or nothing in the second word (git -c …), a first word that
// isn't a plain name (A=1 git …). One that chains, substitutes or redirects (; && | ` $( < > and a new line), or has a
// secret in it, is asked each time, and so is anything with hidden characters in it (S44). One left running in the background (botShell's, claude's run_in_background) has
// entries of its own: BashBackground(…)
const CHAINED = /[;&|`\n<>]|\$\(/
const EXACT = new Set(['rm', 'node', 'python', 'bash', 'sh', 'zsh', 'ruby', 'perl', 'curl', 'wget', 'nc', 'ssh', 'scp', 'fish', 'dash', 'php', 'bun', 'deno', 'osascript', 'awk', 'find', 'xargs', 'env', 'sudo', 'exec', 'eval', 'command', 'nohup', 'time', 'rsync', 'sftp', 'mv', 'cp', 'ln', 'dd', 'tee', 'chmod', 'chown', 'kill', 'pkill', 'killall', 'open', 'source', 'tsx', 'ts-node'])
// S41: two words that still don't say what it does: they run, send, change or delete whatever comes after them
const EXACT_PAIRS = new Set(['npm run', 'npm run-script', 'npm exec', 'npm x', 'pnpm run', 'pnpm exec', 'pnpm dlx', 'yarn run', 'yarn exec', 'yarn dlx', 'cargo run', 'go run', 'uv run', 'poetry run', 'docker run', 'docker exec', 'docker container', 'docker compose', 'kubectl exec', 'kubectl delete', 'kubectl apply', 'kubectl run', 'kubectl create', 'kubectl replace', 'kubectl patch', 'uv tool', 'pipx run', 'gh api', 'git config', 'git push', 'git reset', 'git clean', 'git submodule', 'git bisect', 'git rebase', 'git filter-branch', 'git difftool', 'git send-email'])
// S45: git's options that run a program or write a file, whatever the subcommand: git fetch --upload-pack=…, grep -O…,
// log --output=…, clone -c … (and -u, --upload-pack's short; -o, archive's and format-patch's --output). By any prefix git takes (--upload-p, --e) or longer name
// (--output-directory), in a cluster (-nO), quoted; what the shell would still turn into one ($X, {a,b}) counts too.
// ponytail: -c and -O that only count or order (git grep -c) are asked too: exact, never with the rest of their kind
const GIT_RUNS = ['--upload-pack', '--receive-pack', '--exec', '--open-files-in-pager', '--output', '--ext-diff', '--textconv', '--config', '--template']
const gitRuns = (cmd: string) => /\$|\{[^}]*(,|\.\.)/.test(cmd) || cmd.replace(/["'\\]/g, '').split(/\s+/).some((w, _, all) => {
  const name = w.split('=')[0]
  return /^-[a-zA-Z0-9]*[cO]/.test(w) || (all[1] === 'clone' && /^-[a-zA-Z0-9]*u/.test(w)) || (/^(archive|format-patch)$/.test(all[1]) && /^-[a-zA-Z0-9]*o/.test(w)) || (name.length > 2 && GIT_RUNS.some(o => o.startsWith(name) || name.startsWith(o)))
})
const cmdOf = (i: Record<string, unknown>) => String(i.command ?? '').trim()
const shellOf = (i: Record<string, unknown>) => (inBack(i) ? 'BashBackground' : 'Bash')
// its first two words, when every command that starts with them is of one kind
function kindOf(cmd: string) {
  const [prog = '', sub = ''] = cmd.split(/\s+/)
  const name = prog.split('/').pop()!.replace(/[\d.]+$/, '').toLowerCase() // /bin/rm, python3.12, RM (a Mac's disk finds it); '' for . (source)
  const kind = `${prog} ${sub}`
  if (name === 'git' && gitRuns(cmd)) return undefined
  return /^[\w./+-]+$/.test(prog) && name && !EXACT.has(name) && !EXACT_PAIRS.has(`${name} ${sub.toLowerCase()}`) && sub && !sub.startsWith('-') && kind.length <= 60 /* its button's */ ? kind : undefined
}
// A54: an MCP tool's Always narrowed to one argument (server__tool(repo:acme/*)): the first of MCP_ARGS it has as a
// short one-line string, kept up to its last / then * (acme/app: acme/*), else as it is; none of them: the whole tool,
// as before. A call whose argument the pattern misses is asked again. The argument is matched, never read as words
const MCP_ARGS = ['repo', 'repository', 'owner', 'org', 'project', 'channel', 'path', 'file_path', 'url', 'branch']
const MCP_KEY = /^([\w.-]+__[\w.-]+)\((\w+):(.+)\)$/
const globOk = (pat: string, v: string) => new RegExp(`^${pat.split('*').map(x => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`, 's').test(v)
function mcpKey(tool: string, i: Record<string, unknown>) {
  const a = MCP_ARGS.find(k => typeof i[k] === 'string' && i[k] !== '' && (i[k] as string).length <= 200 && !/[\r\n*()]/.test(i[k] as string))
  if (!a) return tool
  const v = i[a] as string
  const cut = v.lastIndexOf('/')
  return `${tool}(${a}:${cut > 0 && cut < v.length - 1 ? `${v.slice(0, cut + 1)}*` : v})`
}
// undefined: nothing to keep, asked each time
export function toolKey(tool: string, i: Record<string, unknown>): string | undefined {
  if (hasHidden([tool, i])) return undefined
  if (tool !== 'Bash') return tool.includes('__') ? mcpKey(tool, i) : tool
  const c = cmdOf(i)
  if (!c || CHAINED.test(c) || secretsIn(c).length) return undefined
  const kind = kindOf(c)
  return `${shellOf(i)}(${kind ? `${kind}:*` : c})`
}
// an entry's words on the card's button and in Settings
export function toolKeyLabel(key: string) {
  const mcp = MCP_KEY.exec(key)
  if (mcp) return `${mcp[1].slice(mcp[1].indexOf('__') + 2)} · ${mcp[2]} ${mcp[3]}` // create_pull_request · repo acme/*
  const m = SHELL_KEY.exec(key)
  if (!m) return key
  return `${m[2].endsWith(':*') ? `${m[2].slice(0, -2)} …` : 'exact command'}${m[1] === 'Bash' ? '' : ', in the background'}`
}
const SHELL_KEY = /^(Bash|BashBackground)\((.+)\)$/
export function toolOk(key: string, tool: string, i: Record<string, unknown>) {
  const mcp = MCP_KEY.exec(key)
  if (mcp) return mcp[1] === tool && typeof i[mcp[2]] === 'string' && !hasHidden(i[mcp[2]]) && !/(^|[/\\])\.\.([/\\]|$)/.test(i[mcp[2]] as string) && globOk(mcp[3], i[mcp[2]] as string) // a .. segment: out of what the pattern names, asked
  if (tool !== 'Bash') return key === tool
  const m = SHELL_KEY.exec(key)
  const c = cmdOf(i)
  if (!m || m[1] !== shellOf(i) || !c || CHAINED.test(c) || HIDDEN.test(c)) return false
  if (!m[2].endsWith(':*')) return c === m[2]
  return kindOf(c) === m[2].slice(0, -2) // none for a broad one kept before S37 (Bash(rm -rf:*)), nor a git option that runs a program (S45): asked again
}
