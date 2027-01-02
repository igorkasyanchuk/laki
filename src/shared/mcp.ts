// MCP servers for every project (#6: Settings › Agents & profiles › MCP servers, settings.mcp) and a project's own
// (Settings › the project › MCP servers), the project's adding to them (the same name: the project's): the user's alone
// (main.ts refuses them to agents and remote access's page); passed to an agent tab as it starts, never written into
// the agent's own config. claude: a 0600 file of { mcpServers } for one more --mcp-config (core.ts mcpFile); codex: -c
// mcp_servers.<name>.… overrides (codexMcpArgs, its TOML values quoted here); opencode: its inline config's mcp
// (OPENCODE_CONFIG_CONTENT, openCodeMcp); the others take none yet. Pure: test/units-more.test.ts
export type McpServer = { name: string; command?: string; args?: string[]; url?: string; env?: Record<string, string>; headers?: Record<string, string> /* C68: a URL's: its sign-in, kept and masked as env is; one with no value yet isn't sent */; presets?: string[]; shared?: boolean /* #5: a command's, one process for every agent (daemon/mcpShare.ts) */; sandbox?: boolean /* a shared one's process under the macOS sandbox (shared/wrap.ts mcpProfile): it reads no keys, tokens or Laki's data. On for one made shared on a Mac with sandbox-exec (mcpOk's boxNew); false: turned off; unset: shared before that default, off (Settings says so) */; bearer?: string /* #5: a shared one's key for its tab, sent as Authorization: Bearer (never saved, never on argv) */; wake?: string /* C5: a shared one's notification method that wakes its idle agents (mcpShare.ts woke) */ }
export const MCP_NAME = /^[\w-]{1,40}$/
// an argument that starts with ~/ is in the home folder, for every agent (no shell expands it): agentCmd's mcpOf, mcpShare's spawn
export const mcpHomed = (s: McpServer, home: string): McpServer => (s.args?.some(a => a.startsWith('~/')) ? { ...s, args: s.args.map(a => (a.startsWith('~/') ? home + a.slice(1) : a)) } : s)
// Settings' Add Playwright: Microsoft's browser server, a Chrome window of its own; one profile for every workspace (its
// default is one per workspace: a sign-in each), so a site signed in once stays signed in. Its uploads take the agent's
// workspace's files (its roots): core.ts' LAKI_NOTE says to copy one in first.
// ponytail: one profile, one browser at a time (a second agent's open fails: in use); --isolated with --storage-state if parallel matters
export const MCP_PLAYWRIGHT: McpServer = { name: 'playwright', command: 'npx', args: ['-y', '@playwright/mcp@latest', '--user-data-dir', '~/.laki-playwright'] }
export const MCP_AGENTS = ['claude', 'codex', 'opencode'] // the ones that take them
// every project's, then the project's own: one of the same name is the project's
export const mcpAll = (all?: McpServer[], own?: McpServer[]) => [...(all ?? []).filter(s => !own?.some(o => o.name === s.name)), ...(own ?? [])]
// C68: a URL server's headers as an agent gets them: the ones with a value (a Bearer with no token has none), Laki's own key for a shared one
const headersOf = (s: McpServer): Record<string, string> => ({ ...Object.fromEntries(Object.entries(s.headers ?? {}).filter(([, v]) => v.replace(/^Bearer\b/i, '').trim())), ...(s.bearer && { Authorization: `Bearer ${s.bearer}` }) })
const withHeaders = (s: McpServer) => (h => (Object.keys(h).length ? { headers: h } : {}))(headersOf(s))
// why a server's headers aren't taken: a name HTTP refuses, a value of several lines (or past Latin-1, which fetch refuses)
function headersNo(h: Record<string, unknown>): string | undefined {
  const l = Object.entries(h)
  if (l.length > 16) return 'up to 16 headers'
  if (l.some(([k, v]) => !/^[\w!#$%&'*+.^`|~-]{1,100}$/.test(k) || typeof v !== 'string' || v.length > 10000 || /[^\t\x20-\x7e\x80-\xff]/.test(v))) return "headers, names as HTTP's and text values of one line"
  if (new Set(l.map(([k]) => k.toLowerCase())).size < l.length) return 'a header twice'
}
// opencode's config's mcp: a local server's command and args as one list, its env as environment; a URL's remote
export const openCodeMcp = (list: McpServer[]) =>
  Object.fromEntries(list.map(s => [s.name, s.url ? { type: 'remote', url: s.url, ...withHeaders(s) } : { type: 'local', command: [s.command ?? '', ...(s.args ?? [])], ...(s.env && Object.keys(s.env).length && { environment: s.env }) }]))
// #6's Import: a server as an agent's own config has it (claude's and Antigravity's mcpServers, codex's [mcp_servers],
// opencode's mcp), in Laki's shape; one Laki can't take (no command or URL, a name it refuses): none. env: what a header that
// names a variable is filled from (codex's bearer_token_env_var and env_http_headers, ${NAME}, {env:NAME}, Gemini's $NAME); not there: no value, yours to type
export function mcpFrom(name: string, c: Record<string, unknown>, env: Record<string, string | undefined> = {}): McpServer | undefined {
  if (!MCP_NAME.test(name)) return
  // what a server here can't carry: a program that makes its headers, an SSE transport (claude gets http): not offered, rather than a copy that fails
  if (c.headersHelper || c.http_headers_helper || c.type === 'sse' || c.transport === 'sse') return
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  const words = (v: unknown) => (Array.isArray(v) ? v.filter((a): a is string => typeof a === 'string') : [])
  const vars = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === 'string')) : {})
  const url = str(c.url) || str(c.httpUrl) || str(c.serverUrl)
  const cmd = Array.isArray(c.command) ? words(c.command) : [str(c.command), ...words(c.args)].filter((x, i) => i || x)
  const its = vars(c.env ?? c.environment)
  if (url && /^https?:\/\//i.test(url)) {
    const fill = (v: string) => {
      let miss = false
      const out = v.replace(/\$\{(\w+)(?::-([^}]*))?\}|\{env:(\w+)\}|(?<!\S)\$([A-Za-z_]\w*)(?!\S)|\{file:[^}]*\}/g, (_, a?: string, or?: string, b?: string, c?: string) => env[a ?? b ?? c ?? ''] ?? or ?? ((miss = true), ''))
      return (miss ? (/^Bearer\b/i.exec(v)?.[0] ?? '') : out).trim()
    }
    const named = Object.entries(vars(c.env_http_headers)).map(([h, n]): [string, string] => [h, `\${${n}}`])
    const raw = { ...vars(c.headers), ...vars(c.http_headers), ...Object.fromEntries(named), ...(str(c.bearer_token_env_var) && { Authorization: `Bearer \${${str(c.bearer_token_env_var)}}` }) }
    const headers = Object.fromEntries(Object.entries(raw).map(([h, v]) => [h, fill(v)]))
    return headersNo(headers) ? undefined : { name, url, ...(Object.keys(headers).length && { headers }) }
  }
  if (!cmd[0]) return
  return { name, command: cmd[0], ...(cmd.length > 1 && { args: cmd.slice(1) }), ...(Object.keys(its).length && { env: its }) }
}

// a server is on for a profile when it names none, or names it; #6: a workspace's own choice (ws.mcp: name → on or
// off) over that
export const mcpFor = (list: McpServer[] | undefined, preset: string, over?: Record<string, boolean>) => (list ?? []).filter(s => over?.[s.name] ?? (!s.presets?.length || s.presets.includes(preset)))
// #6: a workspace's skills off, as each agent takes it for one session: claude's deny rules, codex's skills.config
// (its name selector); the others: none
export const skillsOffArgs = (agent: string, off?: string[]): string[] =>
  !off?.length ? [] : agent === 'claude' ? ['--disallowedTools', off.map(n => `Skill(${n})`).join(',')] : agent === 'codex' ? ['-c', `skills.config=[${off.map(n => `{name=${tomlString(n)},enabled=false}`).join(',')}]`] : []

// a TOML basic string: JSON's escapes are TOML's but for \u above U+FFFF and the controls JSON leaves (U+007F), so
// those go as \u or \U escapes too
export function tomlString(s: string): string {
  return `"${[...s].map(c => {
    const n = c.codePointAt(0)!
    if (c === '"') return '\\"'
    if (c === '\\') return '\\\\'
    if (c === '\n') return '\\n'
    if (c === '\t') return '\\t'
    if (c === '\r') return '\\r'
    if (n < 0x20 || n === 0x7f) return `\\u${n.toString(16).padStart(4, '0')}`
    return c
  }).join('')}"`
}
// a bare TOML key when it's one, else a quoted one
const tomlKey = (k: string) => (/^[A-Za-z0-9_-]+$/.test(k) ? k : tomlString(k))

// codex's -c overrides: each a key=value its config parser takes as TOML (a URL server: url). An env's values never go
// on argv (ps shows any process's to every account): they go in codex's own environment as LAKI_MCP_<i>_<NAME> (env,
// for the caller to set; the server's index: two servers' same name never collide), the server gets them by
// env_vars (codex 0.171's: names forwarded from its environment, not renamed), and a launcher, /bin/sh -c with names
// only, exports each under its own name and execs the server
export function codexMcpArgs(list: McpServer[]): { args: string[]; env: Record<string, string> } {
  const env: Record<string, string> = {}
  const args = list.flatMap((s, i) => {
    const k = `mcp_servers.${tomlKey(s.name)}`
    if (s.url) {
      const at = ['-c', `${k}.url=${tomlString(s.url)}`]
      const all = Object.entries(headersOf(s))
      const token = (v => v && /^Bearer\s+(\S+)$/i.exec(v)?.[1])(all.find(([n]) => /^authorization$/i.test(n))?.[1])
      const h = token ? all.filter(([n]) => !/^authorization$/i.test(n)) : all
      // #5, C68: from codex's environment, never argv. A Bearer by its own key, beside other headers too: a server of this name in codex's own
      // config is merged with this, and its bearer_token_env_var would win (one not in the tab's environment: no start)
      if (token) (env[`LAKI_MCP_${i}_BEARER`] = token), at.push('-c', `${k}.bearer_token_env_var=${tomlString(`LAKI_MCP_${i}_BEARER`)}`)
      if (!h.length) return at
      return [...at, '-c', `${k}.env_http_headers={${h.map(([n, v], j) => ((env[`LAKI_MCP_${i}_H_${j}`] = v), `${tomlKey(n)}=${tomlString(`LAKI_MCP_${i}_H_${j}`)}`)).join(', ')}}`]
    }
    const vars = Object.entries(s.env ?? {}).map(([n, v]) => ((env[`LAKI_MCP_${i}_${n}`] = v), [n, `LAKI_MCP_${i}_${n}`]))
    if (!vars.length) return ['-c', `${k}.command=${tomlString(s.command ?? '')}`, ...(s.args?.length ? ['-c', `${k}.args=[${s.args.map(tomlString).join(', ')}]`] : [])]
    const sh = `export ${vars.map(([n, l]) => `${n}="$${l}"`).join(' ')}; unset ${vars.map(([, l]) => l).join(' ')}; exec "$0" "$@"`
    return ['-c', `${k}.command="/bin/sh"`, '-c', `${k}.args=[${['-c', sh, s.command ?? '', ...(s.args ?? [])].map(tomlString).join(', ')}]`, '-c', `${k}.env_vars=[${vars.map(([, l]) => tomlString(l)).join(', ')}]`]
  })
  return { args, env }
}
// claude's --mcp-config file
export const claudeMcpConfig = (list: McpServer[]) => ({
  mcpServers: Object.fromEntries(list.map(s => [s.name, s.url ? { type: 'http', url: s.url, ...withHeaders(s) } : { command: s.command, ...(s.args?.length && { args: s.args }), ...(s.env && Object.keys(s.env).length && { env: s.env }) }])),
})

// what projectSet keeps: up to 20, each a name (unique), a command or an https/http URL (not both), its args and env
// (names as env vars'); a value sent back masked is the one kept (the same name's). Anything else: refused whole
// boxNew: a server made shared now (new, or not shared before) with no sandbox said gets it (a Mac with sandbox-exec)
export function mcpOk(v: unknown, cur: McpServer[] | undefined, mask: string, envKey: RegExp, boxNew = false): McpServer[] | undefined {
  if (v === undefined || v === null) return undefined
  if (!Array.isArray(v) || v.length > 20) throw new Error('mcp: a list of up to 20 servers')
  const seen = new Set<string>()
  const out = v.map((it: unknown): McpServer => {
    const x = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>
    const name = typeof x?.name === 'string' ? x.name.trim() : ''
    if (!MCP_NAME.test(name)) throw new Error(`mcp: ${name || 'a server'}: a name of letters, digits, _ and - (40 at most)`)
    if (seen.has(name)) throw new Error(`mcp: ${name} twice`)
    seen.add(name)
    const command = typeof x.command === 'string' ? x.command.trim() : ''
    const url = typeof x.url === 'string' ? x.url.trim() : ''
    if (!!command === !!url) throw new Error(`mcp: ${name}: a command or a URL`)
    if (command.length > 1000) throw new Error(`mcp: ${name}: its command is over 1000 characters`)
    if (url && (!/^https?:\/\//i.test(url) || !URL.canParse(url) || url.length > 2000)) throw new Error(`mcp: ${name}: its URL: http:// or https://`)
    const args = x.args === undefined ? [] : Array.isArray(x.args) && x.args.length <= 50 && x.args.every((a: unknown) => typeof a === 'string' && a.length <= 1000) ? (x.args as string[]) : null
    if (!args) throw new Error(`mcp: ${name}: args, a list of up to 50 words`)
    const was = cur?.find(s => s.name === name)
    const back = (o: Record<string, string>, old?: Record<string, string>) => Object.fromEntries(Object.entries(o).flatMap(([k, val]) => (val !== mask && val !== `Bearer ${mask}` ? [[k, val]] : old?.[k] !== undefined ? [[k, old[k]]] : []))) // a mask with nothing behind it (a renamed server's): dropped
    const env = x.env === undefined ? {} : x.env && typeof x.env === 'object' && !Array.isArray(x.env) ? (x.env as Record<string, unknown>) : null
    if (!env || Object.entries(env).some(([k, val]) => !envKey.test(k) || typeof val !== 'string' || val.length > 10000)) throw new Error(`mcp: ${name}: env, names as a variable's and text values`)
    const kept = back(env as Record<string, string>, was?.env)
    if (x.headers !== undefined && (!x.headers || typeof x.headers !== 'object' || Array.isArray(x.headers))) throw new Error(`mcp: ${name}: headers, names and values`)
    const headers = url ? back(Object.fromEntries(Object.entries((x.headers ?? {}) as Record<string, string>).map(([k, val]) => [k.trim(), typeof val === 'string' ? val.trim() : val])), was?.headers) : {}
    const no = headersNo(headers)
    if (no) throw new Error(`mcp: ${name}: ${no}`)
    const presets = x.presets === undefined ? [] : Array.isArray(x.presets) && x.presets.length <= 50 && x.presets.every((p: unknown) => typeof p === 'string' && p.length <= 64) ? (x.presets as string[]) : null
    if (!presets) throw new Error(`mcp: ${name}: presets, a list of profiles' ids`)
    const wake = typeof x.wake === 'string' ? x.wake.trim() : ''
    if (wake && !/^[\w./-]{1,100}$/.test(wake)) throw new Error(`mcp: ${name}: wake, a notification's method (notifications/…)`)
    return { name, ...(command ? { command } : { url }), ...(!url && args.length && { args }), ...(!url && Object.keys(kept).length && { env: kept }), ...(Object.keys(headers).length && { headers }), ...(presets.length && { presets }), ...(command && x.shared === true && { shared: true }), ...(command && x.shared === true && wake && { wake }), ...(command && x.shared === true && (box => box !== undefined && { sandbox: box })(typeof x.sandbox === 'boolean' ? x.sandbox : boxNew && !cur?.some(s => s.name === name && s.shared) ? true : undefined)) }
  })
  return out.length ? out : undefined
}

// A58: npx -y (or --yes) of a package with no @version (or @latest, @next): what it runs is whatever that package is
// the day the agent starts. A command given whole (its args in it) is split on spaces
export function npxLoose(command?: string, args: readonly string[] = []) {
  const [cmd = '', ...rest] = command && !args.length && /\s/.test(command.trim()) ? command.trim().split(/\s+/) : [command ?? '', ...args]
  if (!/(^|\/)npx$/.test(cmd) || !rest.some(a => a === '-y' || a === '--yes')) return false
  const pkg = rest.find(a => !a.startsWith('-'))
  const v = pkg && /^(?:@[^/@]+\/)?[^@]+@(.+)$/.exec(pkg)?.[1]
  return !!pkg && (!v || /^(latest|next)$/i.test(v))
}
// C55: hidden characters an MCP server's descriptions had (daemon/mcpClean.ts): how many went, from which, and the names
// with one in them (kept, shown as <U+…>)
export type HiddenIn = { n: number; items: { name: string; n: number }[]; names: string[] }
export const hiddenSays = (h: HiddenIn) =>
  [h.n > 0 && `${h.n} hidden character${h.n === 1 ? '' : 's'} removed from ${h.items.slice(0, 3).map(x => x.name).join(', ')}${h.items.length > 3 ? ` and ${h.items.length - 3} more` : ''}`, h.names.length > 0 && `hidden characters in a name: ${h.names.slice(0, 3).join(', ')}`].filter(Boolean).join('; ')
