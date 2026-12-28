// A9: the agents' CLIs (Settings › Agents & profiles' Versions): each one installed, its version and the newest, how it
// was installed (npm, bun, pnpm, Homebrew, its own installer) and so how it updates; an update runs in a terminal tab
// you can watch (workspace "update agents"), its end (the tab's exit code) says how it went. The newest come from npm's
// registry (an agent's package there), looked at every 6 hours at most; `outdated` is the view's agentUpdates (a dot on
// Settings). Tests: LAKI_NPM_REGISTRY, a fake registry; none in the rig: no newest (no network)
import { randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { realpathSync, statSync } from 'node:fs'
import { join, sep } from 'node:path'
import { AGENT_NAMES, type AgentCli, agentOn, type Tab } from '../shared/types.ts'
import { isCopilot, isCursor } from '../shared/install.ts'
import { cursorReady } from '../shared/cursorHook.ts'
import { changed, log, presetOf, quickNew, run, save, sessions, spawnTab, state } from './core.ts'
import { inRig } from './dir.ts'
import { newerThanTested, older } from '../shared/agentTested.ts'

// each CLI: its command, the npm package that carries it (its newest version; an npm install's update), its own
// updater (installed by its own script: claude update…)
export const CLIS: { id: string; name: string; cmd: string; npm?: string; self?: string; ver?: string[] }[] = [
  { id: 'claude', name: AGENT_NAMES.claude, cmd: 'claude', npm: '@anthropic-ai/claude-code', self: 'claude update' },
  { id: 'codex', name: AGENT_NAMES.codex, cmd: 'codex', npm: '@openai/codex' },
  { id: 'gemini', name: AGENT_NAMES.gemini, cmd: 'agy', self: 'agy update' }, // Antigravity CLI: its install script's binary, not on npm (ponytail: no newest shown; agy update says)
  { id: 'grok', name: AGENT_NAMES.grok, cmd: 'grok' }, // ponytail: several CLIs carry the name: its package only from an npm install
  { id: 'opencode', name: AGENT_NAMES.opencode, cmd: 'opencode', npm: 'opencode-ai', self: 'opencode upgrade' },
  { id: 'pi', name: AGENT_NAMES.pi, cmd: 'pi', npm: '@mariozechner/pi-coding-agent', self: 'pi update self' },
  { id: 'cursor', name: 'Cursor', cmd: 'cursor-agent', self: 'cursor-agent update' },
  { id: 'copilot', name: 'Copilot', cmd: 'copilot', npm: '@github/copilot', self: 'copilot update', ver: ['version'] }, // its docs name `copilot version`, not --version
]

const pathOf = (cmd: string) => (process.env.PATH ?? '').split(':').map(d => d && join(d, cmd)).find(p => p && realOk(p))
const realOk = (p: string) => {
  try {
    return !!realpathSync(p)
  } catch {
    return false
  }
}
// whether this Mac's claude takes --append-system-prompt-file (core's agentCmd and Laki AI: Laki's note and your memory
// in a 0600 file, not on argv, which ps shows to every account): its --help, read per binary (its real path and
// mtime: an update is read again). Its help names the flag as --append-system-prompt[-file]. None found, or it
// couldn't say: the text flag, as before. ponytail: the daemon's PATH's claude; a shell alias's own binary isn't read
// R67: asked on the side, never in the daemon's own time (execFile): probesReady, which a new workspace, a new tab and a
// daemon's start wait on; what asks before an answer gets the last one this command gave, else no. An answer is kept as long
// as the binary; one that failed or ran out of time is asked again a minute later (a slow first start of the Mac)
const PROBE_AGAIN = Number(process.env.LAKI_PROBE_AGAIN_MS) || 60_000
const PROBES: Record<'claude' | 'codex' | 'codex-help' | 'codex-exec-help' | 'cursor-agent' | 'grok', { bin?: string; args: string[]; read: (out: string) => Set<string> }> = {
  claude: { args: ['--help'], read: (out: string) => new Set([...(/--append-system-prompt(-file|\[-file\])/.test(out) ? ['note-file'] : []), ...(/--max-budget-usd\b/.test(out) ? ['budget'] : [])]) },
  codex: { args: ['features', 'list'], read: (out: string) => new Set([...out.matchAll(/^([a-z0-9_]+)\s{2,}/gm)].map(m => m[1])) },
  // A86: codex 0.179 calls -c deprecated: the dedicated flags its --help has (--enable, --disable, --add-dir) go instead
  'codex-help': { bin: 'codex', args: ['--help'], read: (out: string) => new Set(['enable', 'disable', 'add-dir'].filter(f => new RegExp(`--${f} <`).test(out))) },
  // C45: codex exec 0.180's --web-search <MODE>, when disabled is one of the modes its help lists
  'codex-exec-help': { bin: 'codex', args: ['exec', '--help'], read: (out: string) => new Set(/--web-search <(?:(?!\n *-)[^])*?possible values:[^\]]*\bdisabled\b/.test(out) ? ['web-search'] : []) },
  'cursor-agent': { args: ['--help'], read: (out: string) => new Set(cursorReady(out) ? ['plugin-dir'] : []) },
  grok: { args: ['--help'], read: (out: string) => new Set(/--permission-mode </.test(out) ? ['permission-mode'] : []) }, // A166
}
type Probe = { key: string; value: Set<string>; ok: boolean; at: number; asking?: Promise<void> }
const probes = new Map<string, Probe>()
function probe(cmd: keyof typeof PROBES): Probe | undefined {
  let real: string, key: string
  try {
    real = realpathSync(pathOf(PROBES[cmd].bin ?? cmd) ?? '')
    key = `${real}:${statSync(real).mtimeMs}`
  } catch {
    return undefined
  }
  const was = probes.get(cmd)
  if (was?.key === key && (was.asking || was.ok || Date.now() - was.at < PROBE_AGAIN)) return was
  const p: Probe = { key, value: was?.value ?? new Set(), ok: false, at: Date.now() }
  p.asking = new Promise(done => {
    const c = execFile(real, PROBES[cmd].args, { encoding: 'utf8', timeout: 5000 }, (e, out) => {
      p.asking = undefined
      p.at = Date.now()
      if (e) log(`${cmd} ${PROBES[cmd].args.join(' ')}: ${e.killed ? 'no answer in 5 s' : (e.message.split('\n')[0] ?? '')}: asked again later`)
      else (p.ok = true), (p.value = PROBES[cmd].read(out))
      done()
    })
    c.stdin?.end()
  })
  probes.set(cmd, p)
  return p
}
// once each has answered, or had its 5 s: before an agent starts where that can wait (a tab, a workspace, a call of Laki AI)
export const probesReady = async () => void (await Promise.all([probe('claude')?.asking, probe('codex')?.asking, probe('codex-help')?.asking, probe('codex-exec-help')?.asking, probe('cursor-agent')?.asking, probe('grok')?.asking]))
// A86: whether this Mac's codex has a dedicated flag (--enable, --disable, --add-dir) in place of a -c key: an older one
// keeps -c
export const codexFlag = (name: 'enable' | 'disable' | 'add-dir'): boolean => !!probe('codex-help')?.value.has(name)
// C45: codex exec's flag for one call with its web search off; none: this Mac's codex has none
export const codexWebOff = (): string[] | undefined => (probe('codex-exec-help')?.value.has('web-search') ? ['--web-search', 'disabled'] : undefined)
export const NO_WEB_OFF = "this Mac's codex can't turn web search off for one call: codex 0.180 or newer does"
// a cursor-agent too old for Laki's flags (--trust, --plugin-dir): only once its --help answered without them
export const cursorTooOld = (): boolean => (p => !!p?.ok && !p.value.has('plugin-dir'))(probe('cursor-agent'))
// A166: a grok whose --help answered without --permission-mode: started without a mode of Laki's (said in the tab's log)
export const grokModes = (): boolean => (p => !p?.ok || p.value.has('permission-mode'))(probe('grok'))
export const claudeBudget = (): boolean => !!probe('claude')?.value.has('budget') // A332: claude -p's --max-budget-usd
export const claudeNoteFile = (): boolean => !!probe('claude')?.value.has('note-file')
// whether this Mac's codex lists a feature (`codex features list`: its name, stage and whether it's on), asked as
// claudeNoteFile's: a `-c features.<name>` it doesn't know stops it with an error, so one it doesn't list is never
// passed. None found, too old for the command, or it couldn't say: no
export const codexFeature = (name: string): boolean => !!probe('codex')?.value.has(name)
// how it was installed, from where its command really is: a global node_modules (npm's, bun's, pnpm's: its package),
// Homebrew's Cellar (a formula) or Caskroom (a cask); else its own installer
// version: the exact one to install (the one Versions shows), else latest
export function howOf(real: string, self?: string, version = 'latest'): { how: string; pkg?: string; cmd?: string } {
  const nm = real.lastIndexOf(`${sep}node_modules${sep}`)
  if (nm >= 0) {
    const [a, b] = real.slice(nm + 14).split(sep)
    const pkg = a.startsWith('@') && b ? `${a}/${b}` : a
    const how = /[/\\]\.bun[/\\]/.test(real) ? 'bun' : /[/\\]pnpm[/\\]/.test(real) ? 'pnpm' : 'npm'
    const at = `${pkg}@${version}`
    return { how, pkg, cmd: how === 'bun' ? `bun add -g ${at}` : how === 'pnpm' ? `pnpm add -g ${at}` : `npm install -g ${at}` }
  }
  const brew = /[/\\](Cellar|Caskroom)[/\\]([^/\\]+)[/\\]/.exec(real)
  if (brew) return { how: 'Homebrew', cmd: `brew upgrade ${brew[1] === 'Caskroom' ? '--cask ' : ''}${brew[2]}` }
  return { how: 'its installer', cmd: self }
}

const NEWEST_KEPT = 6 * 3600e3
type Newest = { version: string; at?: number } // at: when the registry says it was published (none: unknown)
let newest: { at: number; v: Record<string, Newest | undefined> } = { at: 0, v: {} }
// the package's document (one request): its latest tag and that version's time
async function latest(pkg: string): Promise<Newest | undefined> {
  const registry = process.env.LAKI_NPM_REGISTRY || (inRig() ? '' : 'https://registry.npmjs.org')
  if (!registry) return undefined
  const r = await fetch(`${registry}/${pkg.replace('/', '%2f')}`, { signal: AbortSignal.timeout(45000), redirect: 'error' }).catch(() => null) // the whole document (its versions' times)
  return newestOf(r?.ok ? await r.text().catch(() => '') : '')
}
// its latest tag and that version's time out of the document's text, without parsing all of it: codex's and
// opencode's are 20 MB and more (every version's manifest), a parse of them a pause and a heap that size each 6 hours.
// dist-tags comes before the versions, time after them (the last "time" object: a version's own package.json could
// have one; a readme's quotes are escaped)
export function newestOf(text: string): Newest | undefined {
  const json = (s?: string) => {
    try {
      return s ? (JSON.parse(s) as Record<string, unknown>) : undefined
    } catch {
      return undefined
    }
  }
  const v = json(/"dist-tags"\s*:\s*(\{[^{}]*\})/.exec(text)?.[1])?.latest
  if (!(typeof v === 'string' && /^\d+\.\d+\.\d+[\w.+-]*$/.test(v) && v.length < 40)) return undefined
  const t = [...text.matchAll(/"time"\s*:\s*(?=\{)/g)].at(-1)
  const from = t ? t.index + t[0].length : -1
  const time = from < 0 ? undefined : json(text.slice(from, text.indexOf('}', from) + 1))
  const at = Date.parse(String(time?.[v] ?? ''))
  return { version: v, ...(Number.isFinite(at) && { at }) }
}
// #A9b: Settings › General's Update delay for the agents' CLIs too: a version is offered once it's that many days old
// (unset or 0: at once; with a delay, one without a date never, until it has one); a CLI with its own updater (or
// Homebrew's) updates to whatever that gives: the delay doesn't apply there
const DAY = 86400e3
const delayDays = () => Math.max(0, Number(state.settings?.updateDelay) || 0)
export const offerAt = (n: Newest, days = delayDays()) => (!days ? 0 : n.at === undefined ? Infinity : n.at + days * DAY) // when it's offered
// updates: the last update tab of each CLI (its own until the next)
const updates = new Map<string, { tab: string; ws: string }>()
export let outdated: string[] = [] // the view's agentUpdates: the names of the CLIs with a newer version out

export async function agentVersions(p: { fresh?: boolean } = {}): Promise<AgentCli[]> {
  type Found = { c: (typeof CLIS)[number]; off?: true; path?: string; version?: string; how?: string; pkg?: string; cmd?: string }
  const found = await Promise.all(
    CLIS.map(async (c): Promise<Found> => {
      if (!agentOn(state.settings, c.id)) return { c, off: true } // turned off: not looked at
      const path = pathOf(c.cmd)
      if (!path) return { c }
      const real = realpathSync(path)
      const version = await run(c.cmd, c.ver ?? ['--version'], { timeout: 8000, env: { ...process.env, ...state.settings?.env } }).then(r => /\d+\.\d+\.\d+[\w.+-]*/.exec(`${r.stdout}`)?.[0], () => undefined)
      return { c, path, version, ...howOf(real, c.self) }
    }),
  )
  if (p.fresh || Date.now() - newest.at > NEWEST_KEPT) {
    const v: Record<string, Newest | undefined> = {}
    await Promise.all(found.map(async f => (f.path && (f.pkg ?? f.c.npm) ? (v[f.c.id] = await latest((f.pkg ?? f.c.npm)!).catch(() => undefined)) : undefined))) // none on npm (Cursor's): no newest
    newest = { at: Date.now(), v: (f => (Object.values(f).some(Boolean) ? f : newest.v))(v) } // offline: the last ones kept
  }
  const out = found.map(f => {
    const u = updates.get(f.c.id)
    const t = u && state.tabs.find(x => x.id === u.tab)
    const s = t && sessions.get(t.id)
    const update = u && t ? { tab: t.id, ws: u.ws, state: !s || !s.exited ? 'running' : s.exitCode === 0 ? 'done' : 'failed', ...(s?.exited && { code: s.exitCode ?? undefined }) } as AgentCli['update'] : undefined
    const running = state.tabs.filter(x => x.kind === 'agent' && (f.c.id === 'cursor' || f.c.id === 'copilot' ? (x.preset === 'acp' && (f.c.id === 'cursor' ? isCursor : isCopilot)(presetOf(x) ?? { cmd: x.cmd, acp: true })) || x.preset === f.c.id : x.preset === f.c.id) && sessions.get(x.id) && !sessions.get(x.id)!.exited).length
    const nv = newest.v[f.c.id]
    const pinned = !!f.pkg // npm, bun, pnpm: the exact version; else its own updater's (no delay)
    const offer = nv && pinned ? offerAt(nv) : 0
    const cmd = pinned && nv ? (() => { try { return howOf(realpathSync(f.path!), f.c.self, nv.version).cmd } catch { return f.cmd } })() : f.cmd // gone since the scan: the scan's
    return { id: f.c.id, name: f.c.name, ...(f.off && { off: true as const }), ...(f.path && { path: f.path, version: f.version, how: f.how, cmd }), ...(f.path && newerThanTested(f.c.id, f.version) && { untested: true }), ...(nv && { newest: nv.version, ...(nv.at !== undefined && { newestAt: nv.at }) }), ...(offer > Date.now() && { offerAt: offer === Infinity ? -1 : offer }), ...(f.path && !pinned && delayDays() > 0 && { noDelay: true }), ...(running && { running }), ...(update && { update }) } as AgentCli
  })
  const was = outdated.join()
  outdated = out.filter(a => a.version && a.newest && older(a.version, a.newest) && !a.offerAt && a.update?.state !== 'running').map(a => a.name) // too young for the delay: listed, not counted
  if (outdated.join() !== was) changed()
  return out
}
// the 6-hourly look (main.ts' ticks), for the dot on Settings; none in the rig without a fake registry
export const agentVersionsTick = () => (!inRig() || process.env.LAKI_NPM_REGISTRY ? agentVersions().catch(e => (log(`agent versions: ${(e as Error).message}`), [])) : Promise.resolve([]))

// Update (Settings' Versions, the new-workspace page's warning on a model too new for claude): its command in a tab of
// the "update agents" terminal workspace (made once, kept until you close it); one at a time per CLI
export async function agentUpdate(p: { agent: string }) {
  const c = CLIS.find(x => x.id === p.agent)
  if (!c) throw new Error(`no agent CLI ${p.agent}: ${CLIS.map(x => x.id).join(', ')}`)
  const path = pathOf(c.cmd)
  if (!path) throw new Error(`${c.name} isn't installed (${c.cmd} isn't on PATH)`)
  const real = realpathSync(path)
  const nv = newest.v[c.id]
  const { cmd } = howOf(real, c.self, howOf(real).pkg && nv ? nv.version : 'latest') // the exact version Versions showed
  if (!cmd) throw new Error(`${c.name}: Laki doesn't know how it was installed: update it the way you installed it`)
  const was = updates.get(c.id)
  const s = was && sessions.get(was.tab)
  if (s && !s.exited) throw new Error(`${c.name} is updating already`)
  let ws = state.workspaces.find(w => w.id === was?.ws && !w.archived) ?? state.workspaces.find(w => w.name === 'update agents' && w.term && !w.archived)
  if (!ws) {
    ws = await quickNew({ kind: 'shells' })
    ws.name = 'update agents'
  }
  // a script tab: it stays when its command ends, with its output and its exit code (a shell's would close)
  const t: Tab = { id: randomUUID().slice(0, 8), workspace: ws.id, name: `update ${c.name}`, kind: 'script', cmd }
  state.tabs.push(t)
  save()
  spawnTab(t, { cmd })
  updates.set(c.id, { tab: t.id, ws: ws.id })
  outdated = outdated.filter(n => n !== c.name)
  changed()
  return { ws: ws.id, tab: t.id, cmd }
}
