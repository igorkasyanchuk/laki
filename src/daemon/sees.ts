// F6: what an agent sees in a project, read only: the rule files it loads (in load order, with their sizes; Claude
// Code's CLAUDE.md files and their @imports, Codex's AGENTS.md files), Laki's own memory it gets, and the MCP servers
// its own config files give it (env values and tokens masked). Nothing here writes: a change goes through the agent's
// own CLI, typed in a terminal for the user to run (the page's Add a server… and Remove…). Never ~/.claude or ~/.codex
// written (AGENTS.md)
import { type McpServer, mcpAll, mcpFor, mcpFrom, npxLoose } from '../shared/mcp.ts'
import { createHash } from 'node:crypto'
import { closeSync, constants, existsSync, fstatSync, openSync, readdirSync, readFileSync, readSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve, relative } from 'node:path'
import { type AgentContext, type AgentRule, type AgentServer, type AgentSkill, HOME_ACCOUNT, type Memory } from '../shared/types.ts'
import { lineDiff } from '../shared/ask.ts'
import { codexDocMax, ruleCut, type RuleCut } from '../shared/ruleLimit.ts'
import { findProject, memoryNote, memoryOf, openPath, plainEnv, rt, save, state, heldWhyFrom, presets, settingsSet } from './core.ts'
import { accountNamed, accountUsed, homeDir } from './accounts.ts'
import { piDir, redact } from './share.ts'

const MAX_READ = 1 << 20 // a rule file read for its @imports: its first MB
const tilde = (p: string) => (p === homedir() || p.startsWith(`${homedir()}/`) ? `~${p.slice(homedir().length)}` : p)
const sizeOf = (p: string) => {
  try {
    const st = statSync(p)
    return st.isFile() ? st.size : undefined
  } catch {
    return undefined
  }
}
const real = (p: string) => {
  try {
    return realpathSync(p)
  } catch {
    return p
  }
}
// the agent's own folder as new sessions use it: the default account's (Settings › Agents & profiles), else its own
const configDir = (agent: 'claude' | 'codex') => (id => (id !== HOME_ACCOUNT && accountNamed(id)?.dir) || homeDir(agent))(accountUsed(agent))
// a folder and its parents to the top, the top first; none above the root (/ itself never)
const chain = (from: string) => {
  const out: string[] = []
  for (let d = resolve(from); dirname(d) !== d; d = dirname(d)) out.unshift(d)
  return out
}

// Claude Code's @path imports (outside code spans and fences), each file once, 5 deep as Claude Code reads them
function withImports(out: AgentRule[], p: string, scope: AgentRule['scope'], from?: string, depth = 0) {
  const size = sizeOf(p)
  if (size === undefined || out.some(r => real(r.path) === real(p))) return // once, by where it really is (~/.claude/CLAUDE.md is a project's parent's too)
  out.push({ path: p, at: tilde(p), scope, size, ...(from && { from: tilde(from) }) })
  if (depth >= 5) return
  let text = ''
  try {
    text = readFileSync(p, 'utf8').slice(0, MAX_READ).replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '')
  } catch {
    return
  }
  for (const m of text.matchAll(/(?:^|\s)@((?:~\/|\.{0,2}\/)?[\w.\-/]+)/g)) {
    const ref = m[1]
    if (!/[/.]/.test(ref)) continue // @someone, not a file
    const to = ref.startsWith('~/') ? join(homedir(), ref.slice(2)) : isAbsolute(ref) ? ref : resolve(dirname(p), ref)
    withImports(out, to, scope, p, depth + 1)
  }
}
const mdIn = (d: string) => {
  try {
    return readdirSync(d).filter(f => f.endsWith('.md')).sort().map(f => join(d, f))
  } catch {
    return []
  }
}
function claudeRules(path?: string): AgentRule[] {
  const out: AgentRule[] = []
  const managed = process.platform === 'darwin' ? '/Library/Application Support/ClaudeCode/CLAUDE.md' : '/etc/claude-code/CLAUDE.md'
  withImports(out, managed, 'managed')
  const cfg = configDir('claude')
  withImports(out, join(cfg, 'CLAUDE.md'), 'user')
  for (const f of mdIn(join(cfg, 'rules'))) withImports(out, f, 'user')
  if (path)
    for (const d of chain(path)) {
      for (const f of [join(d, 'CLAUDE.md'), join(d, '.claude', 'CLAUDE.md')]) withImports(out, f, 'project')
      if (d === resolve(path)) for (const f of mdIn(join(d, '.claude', 'rules'))) withImports(out, f, 'project')
      withImports(out, join(d, 'CLAUDE.local.md'), 'local')
    }
  return out
}
// Codex: its folder's AGENTS.override.md or AGENTS.md, then one per folder from the repo's root down to where it runs
function codexRules(path?: string): AgentRule[] {
  const one = (d: string, scope: AgentRule['scope']): AgentRule[] => {
    for (const n of ['AGENTS.override.md', 'AGENTS.md']) {
      const p = join(d, n)
      const size = sizeOf(p)
      if (size !== undefined) return [{ path: p, at: tilde(p), scope, size }]
    }
    return []
  }
  const out = one(configDir('codex'), 'user')
  if (!path) return out
  const dirs = chain(path)
  const root = dirs.findLastIndex(d => existsSync(join(d, '.git')))
  return [...out, ...dirs.slice(root >= 0 ? root : dirs.length - 1).flatMap(d => one(d, 'project'))]
}

// A361: the part of a project's rules Codex doesn't read (shared/ruleLimit.ts); its own folder's file isn't in that count
export function codexCut(path?: string): RuleCut | undefined {
  const files = codexRules(path).filter(r => r.scope === 'project').map(r => ({ ...r, at: relative(path!, r.path) })) // from the project: a new workspace has its own copy
  const read = (p: string) => {
    try {
      return readFileSync(p, 'utf8').slice(0, 4 << 20)
    } catch {
      return ''
    }
  }
  return files.length ? ruleCut(files, codexDocMax(read(join(configDir('codex'), 'config.toml'))), read) : undefined
}

// Pi: its agent folder's AGENTS.md (or CLAUDE.md), then one per folder from the filesystem's root down to where it runs,
// the same name first (its README: "All matching files are concatenated")
function piRules(path?: string): AgentRule[] {
  const one = (d: string, scope: AgentRule['scope']): AgentRule[] => {
    for (const n of ['AGENTS.md', 'CLAUDE.md']) {
      const p = join(d, n)
      const size = sizeOf(p)
      if (size !== undefined) return [{ path: p, at: tilde(p), scope, size }]
    }
    return []
  }
  return [...one(piDir({ ...process.env, ...state.settings?.env }), 'user'), ...(path ? chain(path).flatMap(d => one(d, 'project')) : [])]
}

// env values and headers as their names only; a token-shaped string, a URL's password or a value after a --token,
// --api-key… masked (share.ts' redact)
const MASK = '••••'
const SECRET_FLAG = /^--?[\w-]*(?:token|key|secret|password|auth)[\w-]*$/i
// NAME=value (-e API_TOKEN=…, docker's and env's) and --api-key=… by a secret's name; the rest by share.ts' shapes
const SECRET_SET = /^(--?)?([\w.-]*(?:token|key|secret|pass|auth|cred)[\w.-]*)=/i
const maskArgs = (args: unknown) =>
  Array.isArray(args) ? args.map(String).map((a, i, all) => (i && SECRET_FLAG.test(all[i - 1]) ? MASK : SECRET_SET.test(a) ? `${a.split('=')[0]}=${MASK}` : redact(a))) : undefined
// a URL's password, and a query value by a secret's name (?api_key=…, &sig=…)
const maskUrl = (u: string) => redact(u).replace(/(\/\/)[^/@\s]+@/, `$1${MASK}@`).replace(/([?&][^=&#]*(?:token|key|secret|pass|auth|sig|cred)[^=&#]*=)[^&#]+/gi, `$1${MASK}`)
const names = (o: unknown) => (o && typeof o === 'object' && !Array.isArray(o) ? Object.keys(o) : undefined)
function server(name: string, c: Record<string, unknown>, scope: AgentServer['scope'], file: string): AgentServer {
  const url = typeof c.url === 'string' ? maskUrl(c.url) : undefined
  const env = names(c.env)
  const headers = names(c.headers ?? c.http_headers)
  return {
    name,
    scope,
    file: tilde(file),
    transport: typeof c.type === 'string' ? c.type : url ? 'http' : 'stdio',
    ...(typeof c.command === 'string' && { command: redact(c.command) }),
    ...((a => a?.length && { args: a })(maskArgs(c.args))),
    ...(url && { url }),
    ...(env?.length && { env }),
    ...(headers?.length && { headers }),
    ...(c.enabled === false || c.disabled === true ? { off: true } : {}),
  }
}
const servers = (o: unknown, scope: AgentServer['scope'], file: string): AgentServer[] =>
  o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o as Record<string, unknown>).filter(([, c]) => c && typeof c === 'object').map(([n, c]) => server(n, c as Record<string, unknown>, scope, file)) : []
const json = (p: string) => {
  try {
    return JSON.parse(readFileSync(p, 'utf8'))
  } catch {
    return undefined // missing or broken: none from it (read only: never set aside, it's the agent's)
  }
}
// Claude Code's: ~/.claude.json's (its CLAUDE_CONFIG_DIR's .claude.json for an account) user servers and this
// project's local ones, the project's .mcp.json. ponytail: plugins' and managed-mcp.json's servers aren't listed
function claudeServers(path?: string): AgentServer[] {
  const cfg = configDir('claude')
  const file = cfg === join(homedir(), '.claude') && !process.env.CLAUDE_CONFIG_DIR ? join(homedir(), '.claude.json') : join(cfg, '.claude.json')
  const j = json(file)
  const local = path ? [resolve(path), real(path)].map(p => j?.projects?.[p]?.mcpServers).find(Boolean) : undefined
  return [...servers(local, 'local', file), ...(path ? servers(json(join(path, '.mcp.json'))?.mcpServers, 'project', join(path, '.mcp.json')) : []), ...servers(j?.mcpServers, 'user', file)]
}
// Codex's: config.toml's [mcp_servers.<name>] tables, its folder's and a project's .codex/config.toml
function codexServers(path?: string): AgentServer[] {
  const files: [string, AgentServer['scope']][] = [[join(configDir('codex'), 'config.toml'), 'user'], ...(path ? [[join(path, '.codex', 'config.toml'), 'project'] as [string, AgentServer['scope']]] : [])]
  return files.flatMap(([f, scope]) => {
    let text = ''
    try {
      text = readFileSync(f, 'utf8')
    } catch {
      return []
    }
    return servers(tomlServers(text), scope, f)
  })
}
// the [mcp_servers.<name>] and [mcp_servers.<name>.env] (.http_headers, .env_http_headers) tables of a config.toml: key = a string, a number, a boolean, an
// array or an inline table (one over several lines too). ponytail: a TOML subset, enough for MCP servers; dotted keys
// in a table are skipped
export function tomlServers(text: string): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {}
  let cur: Record<string, unknown> | undefined
  const lines = text.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim()
    if (!l || l.startsWith('#')) continue
    const h = /^\[\s*mcp_servers\.(?:"([^"]+)"|([\w-]+))\.?(env|http_headers|env_http_headers)?\s*\]\s*(?:#.*)?$/.exec(l)
    if (h) {
      const s = (out[h[1] ?? h[2]] ??= {})
      cur = h[3] ? ((s[h[3]] ??= {}) as Record<string, unknown>) : s
      continue
    }
    if (l.startsWith('[')) {
      cur = undefined
      continue
    }
    const kv = /^(?:"([^"]+)"|([\w-]+))\s*=\s*(.*)$/.exec(l)
    if (!cur || !kv) continue
    let v = kv[3]
    while (/^[[{]/.test(v) && !balanced(v) && i + 1 < lines.length) v += `\n${lines[++i]}`
    cur[kv[1] ?? kv[2]] = tomlValue(v)
  }
  return out
}
const balanced = (v: string) => {
  let n = 0
  let q = ''
  for (const ch of v) {
    if (q) q = ch === q ? '' : q
    else if (ch === '"' || ch === "'") q = ch
    else if (ch === '[' || ch === '{') n++
    else if (ch === ']' || ch === '}') n--
  }
  return n <= 0
}
function tomlValue(v: string): unknown {
  const s = v.replace(/("(?:[^"\\]|\\.)*"|'[^']*')|#[^\n]*/g, (_m, str) => str ?? '').trim() // comments out, strings kept
  try {
    return JSON.parse(s.replace(/'([^']*)'/g, (_, x) => JSON.stringify(x)).replace(/([{,]\s*)(?:"([^"]+)"|([\w-]+))\s*=/g, (_, pre, a, b) => `${pre}${JSON.stringify(a ?? b)}:`).replace(/,(\s*[\]}])/g, '$1'))
  } catch {
    return s
  }
}

// held: hideSecrets' names kept from this agent's profile (p.profile, else its agent's first): names only
// the skills every agent loads (read only): skills/<name>/SKILL.md in each agent's folder (claude's and codex's the
// account's they use) and a project's .claude/skills and .codex/skills, 100 at most a folder (a cap over all would hide the
// later agents' and mark the first one's 'only'); a plain file only (O_NOFOLLOW, a
// folder that's a link skipped), its first 256 KB read for its frontmatter
const SKILL_HOMES: Record<string, string> = { gemini: '.gemini/config', grok: '.grok', opencode: '.config/opencode' } // skill.ts' AGENTS' homes
const SKILLS_MAX = 100
export function skillsAudit(project?: string): AgentSkill[] {
  return skillFiles(project).map(({ text: _, ...s }) => s)
}
function skillFiles(project?: string): (AgentSkill & { text: string })[] {
  const out: (AgentSkill & { text: string })[] = []
  const scan = (agent: string, dir: string, scope: AgentSkill['scope']) => {
    const from = out.length
    let names: import('node:fs').Dirent[]
    try {
      names = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const d of names.sort((a, b) => a.name.localeCompare(b.name))) {
      if (out.length - from >= SKILLS_MAX) return
      if (!d.isDirectory()) continue
      const path = join(dir, d.name, 'SKILL.md')
      let fd: number
      try {
        fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK) // a FIFO never blocks the daemon (fstat then skips it)
      } catch {
        continue
      }
      try {
        const st = fstatSync(fd)
        if (!st.isFile()) continue
        const buf = Buffer.alloc(Math.min(st.size, 256 << 10))
        const text = buf.subarray(0, readSync(fd, buf, 0, buf.length, 0)).toString('utf8')
        const fm = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/.exec(text)?.[0] ?? ''
        const name = /^name:\s*(.+)$/m.exec(fm)?.[1]?.trim().replace(/^["']|["']$/g, '') || d.name
        out.push({ name, agent, path, at: tilde(path), scope, bytes: st.size, approxTokens: Math.ceil(st.size / 4), frontmatterBytes: Buffer.byteLength(fm), hash: createHash('sha256').update(text.replace(/\r\n/g, '\n').trimEnd()).update(st.size > buf.length ? String(st.size) : '').digest('hex').slice(0, 16), text })
      } finally {
        closeSync(fd)
      }
    }
  }
  for (const agent of ['claude', 'codex'] as const) scan(agent, join(configDir(agent), 'skills'), 'home')
  for (const [agent, rel] of Object.entries(SKILL_HOMES)) scan(agent, join(homedir(), rel, 'skills'), 'home')
  scan('pi', join(piDir({ ...process.env, ...state.settings?.env }), 'skills'), 'home') // ~/.pi/agent/skills (its ~/.agents/skills: Codex's too, listed there)
  if (project) for (const agent of ['claude', 'codex']) scan(agent, join(project, `.${agent}`, 'skills'), 'project')
  return out
}

// F296: two copies of a skill, what differs: each one in the list above (never another file), a secret's shape masked,
// the changed lines with two around them. Read only
export function skillCompare(p: { project?: string; path?: string; with?: string }) {
  const proj = p.project ? findProject(p.project) : undefined
  const all = skillFiles(proj && !proj.kind && !proj.host ? proj.path : undefined)
  const [a, b] = [p.path, p.with].map(x => all.find(s => s.path === x))
  if (!a || !b || a.name !== b.name) throw new Error('two copies of one skill, from the list')
  const said = (s: string) => redact(s.replace(/\r\n/g, '\n').trimEnd())
  // the ends alike aside (but a line): past 300 lines each, lineDiff says all of both
  const [x, y] = [said(a.text).split('\n'), said(b.text).split('\n')]
  const n = Math.min(x.length, y.length)
  let s = 0
  while (s < n && x[s] === y[s]) s++
  if (s) s--
  let e = 0
  while (e < n - s - 1 && x.at(-1 - e) === y.at(-1 - e)) e++
  const mid = (l: string[]) => l.slice(s, l.length - e).join('\n')
  const same = (l: string[]) => l.map(t => ` ${t}`)
  const lines = [...same(x.slice(0, s)), ...lineDiff(mid(x), mid(y)), ...same(x.slice(x.length - e))]
  const near = lines.map((_, i) => lines.slice(Math.max(0, i - 2), i + 3).some(l => l[0] !== ' '))
  const diff = lines.flatMap((l, i) => (near[i] ? [...(i && !near[i - 1] ? ['…'] : []), l] : [])).slice(0, 2000).join('\n')
  const of = (s: AgentSkill) => ({ agent: s.agent, at: s.at })
  return { a: of(a), b: of(b), diff }
}

export function agentContext(p: { agent?: string; project?: string; profile?: string }): AgentContext {
  const agent = p.agent
  if (agent !== 'claude' && agent !== 'codex' && agent !== 'pi') throw new Error('agent: claude, codex or pi')
  const proj = p.project ? findProject(p.project) : undefined
  if (proj?.host) throw new Error(`${proj.name} is on ${proj.host}: what an agent sees there is read there`)
  const path = proj && !proj.kind ? proj.path : undefined // a project's folder (Terminals' and Browsers' are none)
  const mem = (l: Memory[] | undefined, auto: boolean) => (Array.isArray(l) ? l.filter(m => m && typeof m.text === 'string' && !!m.auto === auto).length : 0)
  const note = memoryNote(proj)
  const list = memoryOf(proj) // B6: the repo's, when it's there
  // the servers a live tab of this agent in this project says need a sign-in (mcpAuth.ts' band)
  const waiting = new Set(state.tabs.filter(t => t.preset === agent && (!proj || state.workspaces.find(w => w.id === t.workspace)?.project === proj.id)).flatMap(t => rt.get(t.id)?.mcpAuth?.names ?? []))
  return {
    agent,
    ...(proj && { project: proj.id, path: tilde(proj.path) }),
    rules: agent === 'claude' ? claudeRules(path) : agent === 'pi' ? piRules(path) : codexRules(path),
    ...(agent === 'codex' && (cut => cut && { cut })(codexCut(path))),
    memory: { global: mem(state.settings?.memory, false), mine: mem(list, false), learned: mem(list, true), bytes: Buffer.byteLength(note) },
    servers: agent === 'pi' ? [] /* Pi has no MCP */ : [...mcpFor(mcpAll(state.settings?.mcp, proj?.config?.mcp), p.profile ?? agent).map(s => server(s.name, s, 'laki', proj?.config?.mcp?.some(o => o.name === s.name) ? "Laki: the project's settings" : "Laki: Settings' MCP servers")), ...(agent === 'claude' ? claudeServers(path) : codexServers(path))].map(s => (waiting.has(s.name) ? { ...s, signIn: true as const } : s)), // Laki's: passed by flags (shared/mcp.ts); waiting: mcpAuth.ts'
    ...(prof => ({ ...(prof && { profile: prof, envAllow: presets().find(x => x.name === prof)?.envAllow ?? [] }), held: Object.keys(heldWhyFrom(agent, prof, proj?.id)).sort(), heldWhy: heldWhyFrom(agent, prof, proj?.id) }))(p.profile ?? presets().find(x => x.agent === agent)?.name),
    skills: skillsAudit(path),
  }
}

// #6: Import: the servers the agents' own configs have for every project (Claude Code's ~/.claude.json user ones, Codex's
// config.toml, Antigravity's ~/.gemini/settings.json, OpenCode's opencode.json), read only: copied into Settings' MCP
// servers, never moved or written back (AGENTS.md: ~/.claude/settings.json and ~/.codex are never written). Listed first
// as the view would show them (masked: sees' server), then the picked ones (agent:name) copied whole by the daemon, so
// their env values never reach a window; envKeys.ts keeps a secret's out of state.json
type Found = { agent: string; name: string; server: McpServer; file: string }
function agentServers(): Found[] {
  const vars = { ...plainEnv(), ...state.settings?.env } // C68: a token its header names by a variable
  const from = (agent: string, file: string, o: unknown): Found[] => {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return []
    return Object.entries(o as Record<string, unknown>).flatMap(([n, c]) => {
      const server = c && typeof c === 'object' ? mcpFrom(n, c as Record<string, unknown>, vars) : undefined
      return server ? [{ agent, name: n, server, file }] : []
    })
  }
  const cfg = configDir('claude')
  const claude = cfg === join(homedir(), '.claude') && !process.env.CLAUDE_CONFIG_DIR ? join(homedir(), '.claude.json') : join(cfg, '.claude.json')
  const codex = join(configDir('codex'), 'config.toml')
  let toml = ''
  try {
    toml = readFileSync(codex, 'utf8')
  } catch {}
  const oc = join(isAbsolute(process.env.XDG_CONFIG_HOME ?? '') ? process.env.XDG_CONFIG_HOME! : join(homedir(), '.config'), 'opencode', 'opencode.json')
  const agy = join(homedir(), '.gemini', 'settings.json')
  return [...from('claude', claude, json(claude)?.mcpServers), ...from('codex', codex, tomlServers(toml)), ...from('gemini', agy, json(agy)?.mcpServers), ...from('opencode', oc, json(oc)?.mcp)].filter(f => f.name !== 'laki') // Laki's own: every agent gets it from Laki already
}
export function mcpImport(p: { pick?: unknown }) {
  const found = agentServers()
  const have = new Set((state.settings?.mcp ?? []).map(s => s.name))
  if (!Array.isArray(p.pick)) return { found: found.map(f => ({ agent: f.agent, name: f.name, file: tilde(f.file), what: (s => s.url ?? [s.command, ...(s.args ?? [])].join(' '))(server(f.name, f.server, 'user', f.file)), env: Object.keys(f.server.env ?? {}), headers: Object.keys(f.server.headers ?? {}), has: have.has(f.name) })) }
  const picked = found.filter(f => (p.pick as unknown[]).includes(`${f.agent}:${f.name}`) && !have.has(f.name))
  const add = picked.filter((f, i) => picked.findIndex(x => x.name === f.name) === i).map(f => f.server) // two agents' of one name: the first
  if (add.length) settingsSet({ mcp: [...(state.settings?.mcp ?? []), ...add] })
  return { added: add.map(s => s.name) }
}

// Open file: one of the rule files agentContext lists for it (no other path), in the user's editor
export async function agentContextOpen(p: { agent?: string; project?: string; path?: string }) {
  const c = agentContext(p)
  const r = c.rules.find(x => x.path === p.path) ?? c.skills?.find(x => x.path === p.path)
  if (!r) throw new Error('not one of its rule files or skills')
  await openPath(r.path, 'editor', c.project)
}

// A58: the MCP servers an agent would start with (agentContext's: Laki's flags and its own config files, a repo's
// .mcp.json too), each as you last confirmed it (Project.mcpSeen: by agent, scope and name, a fingerprint of its scope,
// name, command, args and URL as sees shows them, secrets masked: never env). New workspace asks once before it starts
// (mcpCheck's ask, then mcpConfirm): npx -y of a package with no @version, or a command that changed since. One seen
// first and pinned is its baseline, kept silently. ponytail: New workspace's start only; a tab, a schedule's run or
// laki new start as they are
export const mcpPrint = (s: Pick<AgentServer, 'scope' | 'name' | 'command' | 'args' | 'url'>) => createHash('sha256').update(JSON.stringify([s.scope, s.name, s.command ?? '', s.args ?? [], s.url ?? ''])).digest('hex').slice(0, 16)
export function mcpCheck(p: { agent?: unknown; project?: unknown; profile?: unknown }) {
  if (p.agent !== 'claude' && p.agent !== 'codex') return { ask: [] }
  const proj = findProject(String(p.project ?? ''))
  if (proj.host || proj.kind) return { ask: [] }
  const ctx = agentContext({ agent: p.agent, project: proj.id, ...(typeof p.profile === 'string' && { profile: p.profile }) })
  const seen = { ...proj.mcpSeen }
  const ask: { key: string; fp: string; name: string; scope: string; line: string; why: 'unpinned' | 'changed' }[] = []
  let kept = false
  for (const s of ctx.servers.filter(x => !x.off)) {
    const key = `${p.agent}:${s.scope}:${s.name}`
    const fp = mcpPrint(s)
    if (seen[key] === fp) continue
    const loose = npxLoose(s.command, s.args)
    if (seen[key] === undefined && !loose) (seen[key] = fp), (kept = true)
    else ask.push({ key, fp, name: s.name, scope: s.scope, line: [s.command, ...(s.args ?? [])].filter(Boolean).join(' ') || s.url || '', why: seen[key] === undefined ? 'unpinned' : 'changed' })
  }
  if (kept) (proj.mcpSeen = seen), save()
  return { ask }
}
export function mcpConfirm(p: { project?: unknown; keys?: unknown }) {
  const proj = findProject(String(p.project ?? ''))
  const keys = (Array.isArray(p.keys) ? p.keys : []).filter((k): k is { key: string; fp: string } => !!k && typeof k.key === 'string' && /^[\w-]+:\w+:.{1,200}$/.test(k.key) && typeof k.fp === 'string' && /^[0-9a-f]{16}$/.test(k.fp))
  proj.mcpSeen = { ...proj.mcpSeen, ...Object.fromEntries(keys.map(k => [k.key, k.fp])) }
  save()
  return { kept: keys.length }
}
