// Accounts: claude's and codex's other sign-ins (Settings › Agents & profiles). Each is a folder Laki makes in
// <data>/accounts, given to the agent as CLAUDE_CONFIG_DIR or CODEX_HOME. What the agent keeps there besides its
// sign-in links to its own folder (SHARED: settings, skills, plugins, chats), so a chat resumes on any account. The
// agent's own sign-in is HOME_ACCOUNT: no env at all (CLAUDE_CONFIG_DIR set to ~/.claude would read another Keychain
// item).
import { execFile } from 'node:child_process'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { readJson, writeAtomic } from '../shared/conn.ts'
import { claudeNames, modelLines, piModels } from '../shared/modelParse.ts'
import { MODEL_IDS } from '../shared/ctxWindow.ts'
import { cursorModels } from '../shared/cursorHook.ts'
import { homedir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { type Account, ACCOUNT_AGENTS, agentOn, accountMark, TAB_COLORS, type AgentModel, type AccountAgent, type AccountView, AGENT_NAMES, HOME_ACCOUNT, isAccountAgent, neverKey, type Preset, QUOTA_MAX, type QuotaSource, type Tab } from '../shared/types.ts'
import { priceOf } from '../shared/prices.ts'
import { keyFiles, keyRead, keySave, keyWrite } from './keychain.ts'
import { localUrl } from './netAddr.ts'
import { changed, log, opencodeEnv, opencodeModels, presetNamed, presetOf, presets, q, rt, save, state, watchLimits } from './core.ts'
import { modelsUsed } from './meters.ts'
import { dir } from './dir.ts'
import { isLive } from './resources.ts'
import { asked, claudeCred, codexUseReset, keychainService, othersWho, quotaForget, usageFresh, type Who } from './usage.ts'
import { alertShow } from './alerts.ts'
import { older, tooOld } from './limits.ts'
import { ACP_VERSION, acpModels } from './acp.ts'
import { ACP_CMD, ACP_LIST, type AcpBackend, isAcp } from './aiAcp.ts'

export const ENV: Record<AccountAgent, string> = { claude: 'CLAUDE_CONFIG_DIR', codex: 'CODEX_HOME' }
// the agent's own folder: what a session without an account's env uses
export const homeDir = (agent: AccountAgent) => process.env[ENV[agent]] || join(homedir(), agent === 'claude' ? '.claude' : '.codex')

// what an account shares with the agent's own folder: folders (made there when missing, so both write to one) and
// files (linked once they're there). Claude: chats (projects: --resume) and what goes with them, settings, skills,
// plugins, commands, agents, hooks, CLAUDE.md; Codex: chats (sessions: resume), config.toml, skills, prompts, AGENTS.md.
// ponytail: claude's history.jsonl (the ↑ prompt history) can't be a link (its reader refuses one): per account
const SHARED: Record<AccountAgent, { dirs: string[]; files: string[] }> = {
  claude: { dirs: ['projects', 'file-history', 'todos', 'plans', 'skills', 'plugins', 'commands', 'agents', 'hooks', 'output-styles'], files: ['settings.json', 'CLAUDE.md', 'keybindings.json'] },
  codex: { dirs: ['sessions', 'archived_sessions', 'skills', 'prompts'], files: ['config.toml', 'AGENTS.md'] },
}

const there = (p: string) => !!lstatSync(p, { throwIfNoEntry: false }) // a link too, even a broken one

// links what's shared into an account's folder: at its making, and at each start (a file made at home since). Claude's
// missing folders are made in ~/.claude first (both write to one); ~/.codex is never written (AGENTS.md): only what's there
function linkShared(a: Account) {
  const home = homeDir(a.agent)
  const { dirs, files } = SHARED[a.agent]
  for (const n of [...dirs, ...files]) {
    const to = join(home, n)
    const at = join(a.dir, n)
    if (there(at)) continue // its own (a file the agent made before it was shared), or linked already
    if (dirs.includes(n) && a.agent === 'claude') mkdirSync(to, { recursive: true })
    else if (!existsSync(to)) continue
    try {
      symlinkSync(to, at)
    } catch {} // ponytail: two starts at once: the other one linked it
  }
}

export const accounts = (agent?: AccountAgent): Account[] => (state.settings?.accounts ?? []).filter(a => !agent || a.agent === agent)
export const accountNamed = (id?: string) => accounts().find(a => a.id === id)
const ok = (agent: AccountAgent, id?: string) => (id && (id === HOME_ACCOUNT || accountNamed(id)?.agent === agent) ? id : undefined)

// the account a tab starts on: its own (kept from its first start), else its profile's, else the agent's default;
// one removed since: the agent's own. Not claude or codex: none
export function accountFor(t: Tab, profile?: string) {
  const agent = t.preset
  if (!isAccountAgent(agent)) return undefined
  return ok(agent, t.account) ?? ok(agent, profile) ?? ok(agent, state.settings?.accountUse?.[agent]) ?? HOME_ACCOUNT
}

// R379: an account set to Never switch: Auto fallback (a plan limit, signed out) leaves its chats on it and moves none
// there. lead: the tab of the agent that starts another of its kind: from such an account, that one's too
export const neverSwitch = (agent: string, id?: string) => !!id && !!state.settings?.neverSwitch?.includes(neverKey(agent, id))
export const leadAccount = (lead: Tab | undefined, preset?: string) => (id => (lead && lead.preset === preset && neverSwitch(lead.preset!, id) ? id : undefined))(lead && isAccountAgent(lead.preset) ? (lead.account ?? HOME_ACCOUNT) : undefined)

// what a session on that account gets: its folder as the agent's config folder
export function accountEnv(id?: string): Record<string, string> {
  const a = accountNamed(id)
  if (!a) return {}
  mkdirSync(a.dir, { recursive: true, mode: 0o700 })
  linkShared(a)
  return { [ENV[a.agent]]: a.dir }
}

export function accountAdd(p: { agent?: string; name?: string }): Account {
  if (!isAccountAgent(p.agent)) throw new Error('accounts are for claude or codex')
  const name = String(p.name ?? '').trim().slice(0, 40) || `${AGENT_NAMES[p.agent]} ${accounts(p.agent).length + 2}`
  const id = randomBytes(4).toString('hex')
  const a: Account = { id, agent: p.agent, name, dir: join(dir, 'accounts', `${p.agent}-${id}`) }
  a.color = accountMark(a, [...accounts(p.agent), a]).color // #9: kept, so that it stays as others come and go
  mkdirSync(a.dir, { recursive: true, mode: 0o700 })
  linkShared(a)
  // Claude's first start in a new folder asks for a theme and walks through its intro: done already, in your theme
  // (.claude.json is per account: its sign-in's name is there too)
  if (a.agent === 'claude') writeFileSync(join(a.dir, '.claude.json'), JSON.stringify({ hasCompletedOnboarding: true, ...(typeof ownClaude()?.theme === 'string' && { theme: ownClaude().theme }) }), { mode: 0o600, flag: 'wx' })
  state.settings = { ...state.settings, accounts: [...accounts(), a] }
  save()
  changed()
  return a
}

// #9: letters and color: its badge's (shared accountMark), '' back to picked
export function accountSet(p: { id: string; name?: string; letters?: string; color?: string }) {
  const a = accountNamed(p.id)
  if (!a) throw new Error(`no account ${p.id}`)
  const letters = typeof p.letters === 'string' ? p.letters.trim().toUpperCase() : undefined
  if (letters && !/^[\p{L}\p{N}]{1,2}$/u.test(letters)) throw new Error('letters: one or two letters or digits')
  if (typeof p.color === 'string' && p.color && !TAB_COLORS.includes(p.color)) throw new Error(`color: one of ${TAB_COLORS.join(', ')}`)
  if (typeof p.name === 'string' && p.name.trim()) a.name = p.name.trim().slice(0, 40)
  if (letters !== undefined) a.letters = letters || undefined
  if (typeof p.color === 'string') a.color = p.color || undefined
  save()
  changed()
  return a
}

// gone from the list, the profiles and the default; its folder (its sign-in and links: not what they point to) and
// Claude's Keychain item for it too. Tabs on it start on the agent's own next time (accountFor)
export function accountRm(p: { id: string }) {
  const a = accountNamed(p.id)
  if (!a) throw new Error(`no account ${p.id}`)
  // a session at work there would lose its folder and sign-in under it
  const on = state.tabs.filter(t => t.account === a.id && isLive(t))
  if (on.length) throw new Error(`${on.map(t => t.name).join(', ')} ${on.length > 1 ? 'run' : 'runs'} on ${a.name}: close ${on.length > 1 ? 'them' : 'it'} or restart ${on.length > 1 ? 'them' : 'it'} on another account first`)
  const s = state.settings!
  s.accounts = accounts().filter(x => x !== a)
  if (s.accountUse?.[a.agent] === a.id) delete s.accountUse[a.agent]
  for (const pr of s.presets ?? []) if (pr.account === a.id) delete pr.account
  const fb = s.limitFallback?.[a.agent]
  if (fb?.includes(a.id)) s.limitFallback![a.agent] = fb.filter(x => x !== a.id)
  if (s.limitFallbackPaused?.includes(a.id)) s.limitFallbackPaused = s.limitFallbackPaused.filter(x => x !== a.id)
  if (s.neverSwitch?.includes(a.id)) s.neverSwitch = s.neverSwitch.filter(x => x !== a.id)
  if (resolve(a.dir).startsWith(join(dir, 'accounts') + sep)) rmSync(a.dir, { recursive: true, force: true }) // only one Laki made
  if (a.agent === 'claude') execFile('security', ['delete-generic-password', '-s', keychainService(a.dir)], () => {}) // none: fine
  save()
  changed()
}

// ---------- who each signs in as

// the agent's own .claude.json: in CLAUDE_CONFIG_DIR when the daemon has one, else ~/.claude.json
const ownClaude = () => readJson(process.env.CLAUDE_CONFIG_DIR ? join(process.env.CLAUDE_CONFIG_DIR, '.claude.json') : join(homedir(), '.claude.json'))
// a JWT's payload (Codex's id_token): its email and plan, nothing checked (it's the agent's own file)
const jwt = (t: unknown) => {
  try {
    return JSON.parse(Buffer.from(String(t).split('.')[1], 'base64url').toString('utf8'))
  } catch {
    return undefined
  }
}

// the default account for new sessions: the one picked, unless removed since
export const accountUsed = (agent: AccountAgent) => ok(agent, state.settings?.accountUse?.[agent]) ?? HOME_ACCOUNT

// an account as the app shows it: who, which plan. Claude's from its .claude.json (the agent's own: ~/.claude.json),
// signed in when the usage reader finds its token; Codex's from auth.json
export async function accountView(agent: AccountAgent, id: string): Promise<AccountView> {
  const a = accountNamed(id)
  const d = a?.dir ?? homeDir(agent)
  const base = { id, agent, name: a?.name ?? 'Default', dir: d, default: accountUsed(agent) === id, ...(a && { letters: a.letters, color: a.color }) }
  if (agent === 'codex') {
    const auth = readJson(join(d, 'auth.json'))
    const claims = jwt(auth?.tokens?.id_token)
    const plan = claims?.['https://api.openai.com/auth']?.chatgpt_plan_type
    return { ...base, email: typeof claims?.email === 'string' ? claims.email : undefined, plan: typeof plan === 'string' ? plan : undefined, signedIn: !!(auth?.tokens?.access_token || auth?.OPENAI_API_KEY) }
  }
  const cfg = a ? readJson(join(d, '.claude.json')) : ownClaude()
  const cred = await claudeCred(a?.dir).catch(() => undefined)
  return { ...base, email: typeof cfg?.oauthAccount?.emailAddress === 'string' ? cfg.oauthAccount.emailAddress : undefined, plan: cred?.subscriptionType || undefined, signedIn: !!cred }
}
// whose limits the usage ring reads: every account, the agent's own first; then grok's and agy's own sign-in
export const usageWho = (): Who[] => [...ACCOUNT_AGENTS.flatMap(agent => accountIds(agent).map(id => ({ agent, account: id, name: accountNamed(id)?.name ?? 'Default', dir: accountNamed(id)?.dir, default: accountUsed(agent) === id }))), ...othersWho()]

// a reset used (accounts.ts usageReset): that account's tabs of the agent waiting at their limit go on now, as at the reset
export function limitLift(agent: string, account: string) {
  for (const t of state.tabs) (r => r?.limit && t.preset === agent && !state.workspaces.find(w => w.id === t.workspace)?.host && accountFor(t, presetOf(t)?.account) === account && (r.limit = 1))(rt.get(t.id))
  watchLimits()
}
// #1 Use reset: one of an account's plan-limit resets spent (Codex's own app server lists and spends them; codex signs in
// itself, Laki holds no token). Always on Laki's card first, the app's button and an agent's laki limits --use-reset
// alike (an agent's says it's that tab's): only your pick on this Mac spends one. key: the attempt's, kept till an answer says what became of it, so a
// retry after a timeout never spends two. A reset that took: that account's tabs at their limit go on (limitLift)
const resetKeys = new Map<string, string>()
const RESET_WAIT = Number(process.env.LAKI_RESET_WAIT_MS) || 90_000 // the card's: inside laki limits --use-reset's 150 s, with the reads and the spend
const OUTCOME: Record<string, string> = { nothingToReset: 'nothing to reset: its limits weren’t used up, so no reset was spent', noCredit: 'no reset left to use', alreadyRedeemed: 'that reset was already used' }
export async function usageReset(p: { agent?: unknown; account?: unknown; from?: { tab?: string; ws?: string } }) {
  const agent = String(p.agent ?? '')
  if (agent !== 'codex') throw new Error(agent === 'claude' ? "Claude Code has no way for Laki to use a reset: use it in Claude Code itself" : `use a reset of which agent? codex`)
  const want = typeof p.account === 'string' && p.account.trim() ? p.account.trim() : undefined
  const w = usageWho().find(x => x.agent === agent && (want ? x.account === want || x.name.toLowerCase() === want.toLowerCase() : x.default))
  if (!w) throw new Error(`no ${AGENT_NAMES[agent]} account ${want ?? ''}`.trim())
  const u = await usageFresh(w, state.settings?.usage)
  if (u.error) throw new Error(`${AGENT_NAMES[agent]} (${w.name}): couldn't read its resets now (${u.error})`) // the last read's would be stale
  if (!u.resets?.n) throw new Error(`${AGENT_NAMES[agent]} (${w.name}): no reset to use`)
  const r = u.resets
  const full = u.windows.filter(x => x.used >= 100).map(x => x.label)
  const text = `${r.title ?? 'A limit reset'} for ${AGENT_NAMES[agent]} (${w.name}): ${r.about ?? `its limits start over now${full.length ? ` (${full.join(', ')} at 100%)` : ''}`}. ${r.n} available${r.expires ? `, this one expires ${new Date(r.expires).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}.`
  let late = false
  const a = (await alertShow({ title: 'Use a plan-limit reset?', text, choices: ['Cancel', 'Use reset'], gone: new Promise(ok => setTimeout(() => ok((late = true)), RESET_WAIT).unref()), from: p.from }, 'alert', p.from?.tab ? undefined : 'Laki', p.from?.tab ?? 'usageReset', ['Use reset'])) as { choice?: string; opened?: true }
  if (a.choice !== 'Use reset') throw new Error(`${a.choice ? 'you said no' : a.opened ? 'the user opened this tab instead of picking (ask them here)' : late ? `no answer on the card in ${RESET_WAIT / 1000} s` : 'the card was closed'}: no reset used`)
  const k = `${agent}:${w.account}`
  const key = resetKeys.get(k) ?? (resetKeys.set(k, randomUUID()), resetKeys.get(k)!)
  const outcome = await codexUseReset(w.dir, key, r.id) // throws (a timeout, an error): the key stays for the next try
  resetKeys.delete(k)
  log(`reset ${agent} ${w.account}: ${outcome}`)
  if (outcome === 'reset') limitLift(agent, w.account)
  const now = await usageFresh(w, state.settings?.usage).catch(() => undefined)
  changed()
  return { outcome, account: w.account, name: w.name, said: outcome === 'reset' ? `reset: ${AGENT_NAMES[agent]} (${w.name})'s limits start over` : OUTCOME[outcome] ?? outcome, ...(now && { left: now.resets?.n ?? 0, windows: now.windows }) }
}

export const accountViews = () => Promise.all(ACCOUNT_AGENTS.flatMap(agent => accountIds(agent).map(id => accountView(agent, id))))

// every account of claude and codex, the agent's own first
export const accountIds = (agent: AccountAgent) => [HOME_ACCOUNT, ...accounts(agent).map(a => a.id)]

// the command that signs an account in, typed into a new terminal: the agent's own login, in its folder
export function loginCmd(id: string, agent: AccountAgent) {
  const a = accountNamed(id)
  const login = agent === 'claude' ? 'claude auth login' : 'codex login'
  return a ? `${ENV[a.agent]}=${q(a.dir)} ${login}` : login
}

// The models an agent says it has, for the model menus (the new-workspace page's, Settings' profiles, Laki AI's and a
// bot's model): claude's initialize handshake (stream-json, no prompt: nothing goes to a model, its hooks off, no session
// kept) and codex's app-server model/list (each page, MODEL_PAGES at most), each with its efforts; a gateway's or custom
// models come with them. agy, grok, opencode, pi and cursor: their own CLI's list (A16: `agy models`, `grok models`, `opencode
// models`, `pi --list-models`, modelParse.ts), run only once its --help names it (an older one could take the word for
// a prompt); none: agy's, grok's and opencode's ACP session/new (acpRaw). Per account or profile env (the profile's, else
// the one in use), kept a day, and on disk (<data>/models-cache.json, 0600: each one's last good list, so a cold start's
// menu isn't empty): one older than that answers at once and is asked again behind it. None said, or a failure (not
// installed, an older version, signed out): asked again after MODELS_RETRY, not at every menu (each ask starts the agent,
// 20 s at most; an error it says fails at once); the last good list meanwhile, else the models its profiles, Laki AI and
// its chats used (sub: recently used). refresh: asked now, whatever was kept: one that fails or names none says why, never
// the list it had (that one stays for a menu that isn't a refresh). The renderer's fixed list when none. A
// model's efforts [] : it takes none
const MODELS_KEPT = 24 * 3600_000
const MODELS_RETRY = Number(process.env.LAKI_MODELS_RETRY_MS) || 5 * 60_000 // the env: tests'
const MODEL_PAGES = 5
// a profile's env in a cache key (models-cache.json is on disk): its hash, never its values (an API key)
const envKey = (env?: Record<string, string>) => createHash('sha256').update(JSON.stringify(env ?? {})).digest('hex').slice(0, 16)
type Seen = { at: number; list: Promise<AgentModel[]>; short?: boolean; good?: AgentModel[] }
const modelsSeen = new Map<string, Seen>()
const cacheFile = join(dir, 'models-cache.json')
let disk: Record<string, { at: number; list: AgentModel[] }> | undefined
const diskNow = () => (disk ??= (o => (o && typeof o === 'object' && !Array.isArray(o) ? o : {}))(readJson<Record<string, { at: number; list: AgentModel[] }>>(cacheFile)))
function diskKeep(key: string, list: AgentModel[]) {
  diskNow()[key] = { at: Date.now(), list }
  try {
    writeAtomic(cacheFile, JSON.stringify(disk), 0o600)
  } catch (e) {
    log(`models cache: ${(e as Error).message}`)
  }
}
// A16: the models an agent was used with here: its profiles', Laki AI's, its chats' (meters.ts), marked as such
function usedModels(agent: string): AgentModel[] {
  const ids = [...presets().filter(p => p.agent === agent).map(p => p.model?.trim()), (state.settings?.ai?.models as Record<string, string> | undefined)?.[agent]?.trim(), ...modelsUsed(agent)]
  return [...new Set(ids.filter((x): x is string => !!x))].map(id => ({ id, name: id, sub: 'recently used' }))
}
function kept(key: string, agent: string, refresh: boolean | undefined, ask: () => Promise<AgentModel[]>): Promise<AgentModel[]> {
  let had = modelsSeen.get(key)
  const d = had ? undefined : diskNow()[key]
  if (d && Array.isArray(d.list) && d.list.length) modelsSeen.set(key, (had = { at: Number(d.at) || 0, list: Promise.resolve(d.list), good: d.list }))
  if (had && !refresh && Date.now() - had.at < (had.short ? MODELS_RETRY : MODELS_KEPT)) return had.list
  const good = had?.good
  const seen: Seen = { at: Date.now(), list: Promise.resolve([]), ...(good && { good }) }
  const none = (e?: unknown) => (good ? good : (u => (u.length || !e ? u : Promise.reject(e)))(usedModels(agent)))
  const got = ask()
  seen.list = got.then(
    l => ((seen.at = Date.now()), (seen.short = !l.length), l.length ? ((seen.good = l), diskKeep(key, l), l) : none()),
    e => ((seen.short = true), (seen.at = Date.now()), none(e)),
  )
  modelsSeen.set(key, seen)
  if (refresh) return seen.list.then(() => got, () => got).then(l => (l.length ? l : Promise.reject(new Error(`${agent} named no models: check its sign-in`))))
  return good && !refresh ? Promise.resolve(good) : seen.list // a stale list now, the new one next time
}
// A19: what agentModels last heard, by agent and account, without asking (botBatch.ts' recommendations): none yet, []
const known = new Map<string, AgentModel[]>()
export const modelsKnown = (agent: string, preset?: string) => (isAccountAgent(agent) ? known.get(`${agent}:${presetNamed(preset)?.account ?? accountUsed(agent)}`) : undefined) ?? []
export const effortsSaid = new Map<string, Set<string>>() // by agent: every effort its models named (core's modelCheck takes them too: codex's max, ultra)
const saidEfforts = (agent: string) => (l: AgentModel[]) => (l.forEach(m => m.efforts?.forEach(e => (effortsSaid.get(agent) ?? effortsSaid.set(agent, new Set()).get(agent)!).add(e))), l)
// C43: each with its API price, as Usage counts it (your own prices over the table's); the kept lists stay without
export const agentModels = (o: { agent?: string; preset?: string; refresh?: boolean }): Promise<AgentModel[]> => modelsOf(o).then(l => l.map(m => (p => (p ? { ...m, price: { in: p.in, out: p.out } } : m))(priceOf(m.id))))
function modelsOf(o: { agent?: string; preset?: string; refresh?: boolean }): Promise<AgentModel[]> {
  const agent = o.agent
  if (!agentOn(state.settings, agent)) return Promise.resolve([]) // turned off: never asked
  if (agent === 'command' || agent === 'acp') return acpAsk(presetNamed(o.preset), o.refresh)
  if (isAcp(agent) || agent === 'pi' || agent === 'cursor') return builtIn(agent, presetNamed(o.preset), o.refresh).then(saidEfforts(agent)) // a bot's effort may be one of them (bots.ts)
  if (agent !== 'claude' && agent !== 'codex') return Promise.resolve([])
  const pre = presetNamed(o.preset)
  const acct = pre?.account ?? accountUsed(agent)
  const key = `${agent}:${acct}`
  const env = { ...process.env, ...state.settings?.env, ...pre?.env, ...accountEnv(acct) } as NodeJS.ProcessEnv
  const list = kept(key, agent, o.refresh, () =>
    agent === 'claude'
      ? asked('claude', ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--settings', '{"disableAllHooks":true}'], env, [{ type: 'control_request', request_id: 'laki', request: { subtype: 'initialize' } }], m =>
          m?.type === 'control_response' && Array.isArray(m.response?.response?.models)
            ? (m.response.response.models as { value: string; resolvedModel?: string; displayName?: string; description?: string; supportedEffortLevels?: string[] }[]).filter(x => x.value && x.value !== 'default').map(x => ({ id: x.value, name: x.displayName ?? x.value, ...((s => s && { sub: s })([x.resolvedModel && x.resolvedModel !== x.value && `now ${x.resolvedModel}`, x.description].filter(Boolean).join(' · '))), ...(Array.isArray(x.supportedEffortLevels) && { efforts: x.supportedEffortLevels }) }))
            : undefined,
        )
      : asked('codex', ['app-server'], env, [{ jsonrpc: '2.0', id: 1, method: 'initialize', params: { clientInfo: { name: 'laki', title: 'Laki', version: '1' } } }, { jsonrpc: '2.0', method: 'initialized' }, { jsonrpc: '2.0', id: 2, method: 'model/list', params: {} }], codexPages()),
  ).then(l => (known.set(key, l), saidEfforts(agent)(l)))
  return agent === 'claude' ? list.then(l => claudeHas(o.refresh).then(() => (l.length ? claudeNames(l, MODEL_IDS, usedModels('claude')) : l).filter(m => !needsNewer(m.id)))) : list // one the installed claude is too old for: out (modelNeeds)
}
// codex's model/list, page by page (nextCursor), MODEL_PAGES at most; an error it says (initialize's, a page's) fails at once
function codexPages() {
  const all: AgentModel[] = []
  let page = 2
  return (raw: unknown, write: (o: object) => void): AgentModel[] | undefined => {
    const m = raw as { id?: number; error?: { message?: string }; result?: { data?: unknown; nextCursor?: unknown } } | undefined
    if ((m?.id === 1 || m?.id === page) && m.error) throw new Error(`codex: ${String(m.error.message ?? 'refused').slice(0, 200)}`)
    if (m?.id !== page || !Array.isArray(m.result?.data)) return undefined
    all.push(...(m.result.data as { model: string; displayName?: string; description?: string; hidden?: boolean; isDefault?: boolean; supportedReasoningEfforts?: { reasoningEffort: string }[] }[]).filter(x => x.model && !x.hidden).map(x => ({ id: x.model, name: x.displayName ?? x.model, ...(x.description && { sub: x.description }), ...(Array.isArray(x.supportedReasoningEfforts) && { efforts: x.supportedReasoningEfforts.map(e => e.reasoningEffort) }), ...(x.isDefault && { def: true }) })))
    const next = m.result.nextCursor
    if (typeof next === 'string' && next && page < MODEL_PAGES + 1) return void write({ jsonrpc: '2.0', id: ++page, method: 'model/list', params: { cursor: next } })
    return all
  }
}

// C6: an ACP profile's models (Cursor's): its initialize and a session/new in the home folder, the models that answer
// offers (acp.ts acpModels), kept as claude's and codex's are. ponytail: the session it opens stays in the agent's history
function acpAsk(pre?: Preset, refresh?: boolean): Promise<AgentModel[]> {
  if (!pre?.acp || !pre.cmd) return Promise.resolve([])
  return kept(`acp:${pre.cmd}:${envKey(pre.env)}`, 'acp', refresh, () => acpRaw(process.env.SHELL || '/bin/sh', ['-lc', pre.cmd!], pre.env))
}
// A16: agy, grok, opencode and pi: their own CLI's list, else (agy, grok, opencode) the ACP one Laki AI speaks (aiAcp.ts
// ACP_CMD). ponytail: agy's ACP session/new is a conversation in its history; only an agy without `agy models` gets one
const NATIVE = {
  gemini: { cmd: 'agy', args: ['models'], help: /^\s*models\b/m, parse: modelLines },
  grok: { cmd: 'grok', args: ['models'], help: /^\s*models\b/m, parse: modelLines },
  pi: { cmd: 'pi', args: ['--list-models'], help: /--list-models\b/, parse: piModels },
  cursor: { cmd: 'cursor-agent', args: ['models'], help: /^\s*models\b/m, parse: cursorModels }, // "id - Its Name"
} as const
const helps = new Map<string, { at: number; has: Promise<boolean> }>()
function helpSays(cmd: string, re: RegExp, env: NodeJS.ProcessEnv) {
  const had = helps.get(cmd)
  if (had && Date.now() - had.at < MODELS_KEPT) return had.has
  const has = new Promise<boolean>(ok => execFile(cmd, ['--help'], { env, cwd: homedir(), timeout: 10_000, maxBuffer: 1 << 20 }, (_e, so, se) => ok(re.test(`${so}\n${se}`))))
  helps.set(cmd, { at: Date.now(), has })
  return has
}
function builtIn(agent: AcpBackend | 'pi' | 'cursor', pre: Preset | undefined, refresh?: boolean) {
  const env = (agent === 'opencode' ? opencodeEnv(pre?.env) : { ...process.env, ...state.settings?.env, ...pre?.env }) as NodeJS.ProcessEnv
  const own = async (): Promise<AgentModel[]> => {
    if (agent === 'opencode') return opencodeModels(homedir(), env)
    const n = NATIVE[agent]
    if (!(await helpSays(n.cmd, n.help, env))) return []
    return new Promise((ok, no) => execFile(n.cmd, [...n.args], { env, cwd: homedir(), timeout: 20_000, maxBuffer: 4 << 20 }, (e, so) => (e ? no(new Error(`${n.cmd} ${n.args.join(' ')}: ${e.message.split('\n')[0]}`)) : ok(n.parse(so)))))
  }
  return kept(`models:${agent}:${envKey(pre?.env)}`, agent, refresh, () =>
    own().then(
      l => (l.length || agent === 'pi' || agent === 'cursor' ? l : acpRaw(ACP_CMD[agent], ACP_LIST[agent], pre?.env)),
      e => (agent === 'pi' || agent === 'cursor' ? Promise.reject(e) : acpRaw(ACP_CMD[agent], ACP_LIST[agent], pre?.env)),
    ),
  )
}
// an ACP agent's models: initialize and session/new in the home folder; an error initialize says fails at once
function acpRaw(cmd: string, args: string[], more?: Record<string, string>): Promise<AgentModel[]> {
  const env = { ...process.env, ...state.settings?.env, ...more } as NodeJS.ProcessEnv
  return asked(cmd, args, env, [{ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: ACP_VERSION, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false }, clientInfo: { name: 'laki', title: 'Laki', version: '1' } } }, { jsonrpc: '2.0', id: 2, method: 'session/new', params: { cwd: homedir(), mcpServers: [] } }], m => {
    if (m?.id === 1 && m.error) throw new Error(`${cmd}: ${String(m.error.message ?? 'refused').slice(0, 200)}`)
    return m?.id === 2 ? (m.error ? [] : acpModels(m.result)) : undefined
  })
}

// ---------- models the installed claude is too old for: the API refuses one (claude_code_version_too_old) and names the
// version it needs (a failed turn's error: core's turn). Kept by model in state.modelNeeds while the installed claude is
// older: the model menus leave it out, the new-workspace page warns on one typed or a profile's; an update drops it
// the installed claude's version (claude --version), looked at every 10 minutes at most (now: at once, Refresh models'; tests: MODELS_RETRY's env);
// undefined: not known yet
const HAS_KEPT = Number(process.env.LAKI_MODELS_RETRY_MS) || 10 * 60_000
let has: { v?: string; at: number; asking?: Promise<string | undefined> } = { at: 0 }
export function claudeHas(now?: boolean): Promise<string | undefined> {
  if (has.asking) return has.asking
  if (!now && Date.now() - has.at < HAS_KEPT) return Promise.resolve(has.v)
  has.asking = new Promise<string | undefined>(ok => execFile('claude', ['--version'], { timeout: 10_000, env: { ...process.env, ...state.settings?.env } }, (e, out) => ok(e ? undefined : /\d+\.\d+\.\d+/.exec(String(out))?.[0]))).then(v => {
    const was = has.v
    has = { v, at: Date.now() }
    if (v && v !== was && Object.keys(state.modelNeeds ?? {}).length) {
      // updated: what it can run now goes from the list
      const left = Object.fromEntries(Object.entries(state.modelNeeds!).filter(([, need]) => older(v, need)))
      if (Object.keys(left).length !== Object.keys(state.modelNeeds!).length) ((state.modelNeeds = left), save(), changed())
    }
    return v
  })
  return has.asking
}
export const needsNewer = (model?: string) => !!model && !!state.modelNeeds?.[model] && (!has.v || older(has.v, state.modelNeeds[model]))
// a failed claude turn's error: a model it's too old for, kept; its words for the turn's end (the notification)
export function modelRefused(model: string | undefined, text: string): string | undefined {
  const t = tooOld(text)
  const m = model || t?.model // the one you picked: the new-workspace page warns by it
  if (!t || !m) return
  state.modelNeeds = { ...state.modelNeeds, [m]: t.need }
  save()
  changed()
  void claudeHas()
  return `${(v => (v ? `Claude Code ${v}` : 'This Claude Code'))(t.have ?? has.v)} can't run ${m}: it needs ${t.need} or newer. Update it (claude update), or pick another model.`
}
// the view's: each model a newer claude is needed for, by model
// (its version not looked at yet since the daemon started: asked now, so a claude updated meanwhile drops the warning)
export const modelNeedsView = () => (state.modelNeeds && Object.keys(state.modelNeeds).length ? (!has.at && void claudeHas(), Object.fromEntries(Object.entries(state.modelNeeds).filter(([m]) => needsNewer(m)))) : undefined)
export const claudeVersion = () => has.v

// Settings › Usage › Add a quota source (usage.ts quotaUsage): its name, URL (https; http only on this Mac, a local hub)
// and token, kept by keychain.ts as quota-<id> (the Keychain, else a 0600 file), never in state.json, a log or the view
// (settings.quotaSources' token: true, one kept); token '' removes it, none keeps it. The user's only (gates.ts)
const quotaKey = (id: string) => [`quota-${id}`, join(dir, `quota-${id}.key`)] as const
keyFiles(() => readdirSync(dir).flatMap(f => (m => (m ? [[...quotaKey(m[1])] as [string, string]] : []))(/^quota-(q[0-9a-f]{8})\.key$/.exec(f)))) // keychain.ts keySweep's
export const quotaNames = (st?: { settings?: { quotaSources?: { id: string }[] } }) => (Array.isArray(st?.settings?.quotaSources) ? st.settings.quotaSources : []).map(q => quotaKey(String(q?.id))[0]) // R2: main.ts' kcWarm (state.json as read: never a throw at start)
export const quotaToken = (id: string) => (/^q[0-9a-f]{8}$/.test(id) ? keyRead(...quotaKey(id)).trim() : '')
export function quotaSourceSet(p: { id?: unknown; name?: unknown; url?: unknown; token?: unknown }): QuotaSource {
  const list = state.settings?.quotaSources ?? []
  const was = p.id === undefined ? undefined : list.find(s => s.id === p.id)
  if (p.id !== undefined && !was) throw new Error('no such quota source')
  if (!was && list.length >= QUOTA_MAX) throw new Error(`${QUOTA_MAX} quota sources at most`)
  const name = String(p.name ?? was?.name ?? '').trim().slice(0, 60)
  if (!name) throw new Error("a quota source's name")
  const raw = String(p.url ?? was?.url ?? '').trim()
  if (!URL.canParse(raw)) throw new Error('its URL, as https://host/path')
  const u = new URL(raw)
  if (u.username || u.password) throw new Error('no user or password in its URL: the token has a field of its own')
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && localUrl(raw))) throw new Error('its URL: https, or http on this Mac only')
  const id = was?.id ?? `q${randomBytes(4).toString('hex')}`
  let token = !!was?.token
  if (typeof p.token === 'string') {
    const t = p.token.trim()
    if (t.length > 4096 || /[\r\n]/.test(t)) throw new Error('its token: one line')
    t ? keySave(...quotaKey(id), t) : keyWrite(...quotaKey(id), '') // wrapped first (keyWriteSafe); '' deletes it
    token = !!t
  }
  const s: QuotaSource = { id, name, url: u.href, ...(token && { token: true as const }) }
  state.settings = { ...state.settings, quotaSources: was ? list.map(x => (x.id === id ? s : x)) : [...list, s] }
  quotaForget(id)
  save()
  changed()
  return s
}
export function quotaSourceRm(p: { id?: unknown }) {
  const list = state.settings?.quotaSources ?? []
  const s = list.find(x => x.id === p.id)
  if (!s) throw new Error('no such quota source')
  keyWrite(...quotaKey(s.id), '')
  state.settings = { ...state.settings, quotaSources: list.filter(x => x !== s) }
  quotaForget(s.id)
  save()
  changed()
}
