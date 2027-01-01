// What an agent's environment holds back (settings.hideSecrets): variables in the daemon's own environment (where Laki
// was started: a shell's exports, a launchd job's) whose name looks like a secret's, or whose value is one (a password
// in a URL, a key's shape: secretValue), each with why; a value is never shown or logged. Pure: test/units-more.test.ts.
// Settings' env, the project's and the profile's always pass (the user put them there), and so does the agent's own
// sign-in key (AGENT_KEY_ENV); a profile's envAllow lets more through by name.
import { secretsIn } from './secrets.ts'

// Not caught: a secret under a plain name in no known shape (a random password alone, an in-house token format)
// S116: TOKEN, SECRET, PASSWORD or CREDENTIAL anywhere in a name, KEY as a word of it
export const SECRET_ENV: RegExp[] = [/TOKEN/i, /SECRET/i, /PASSW(OR)?D/i, /CREDENTIAL/i, /(^|_)KEYS?(_|$)/i, /^AWS_SESSION/i, /_PAT$/i]
// a form's field (secretField) or one in a synced file (settingsSync.ts: an extension's "key": "Alt+Cmd+E" is none): its
// own words say more than a variable's name, so only the usual ends
export const SECRET_FIELD: RegExp[] = [/_TOKEN$/i, /AUTH_?TOKEN/i, /_SECRET/i, /^SECRET_/i, /_PASSWORD$/i, /_PASSWD$/i, /_KEY$/i, /^AWS_(SECRET|SESSION)/i, /_CREDENTIALS?$/i, /^NPM_TOKEN$/, /^GH_TOKEN$/, /^GITHUB_TOKEN$/, /^GITLAB_TOKEN$/, /_API_KEY$/i, /_PAT$/i]
// what looks like one but isn't: an agent's socket, a key's id, a file or folder that holds one, a count of a model's
// tokens (MAX_MCP_OUTPUT_TOKENS), a tokenizer's switch, a keyboard's key
const HARMLESS: RegExp[] = [/_SOCK$/i, /(^|_)KEY_?ID$/i, /(TOKEN|SECRETS?|PASSWORD|CREDENTIALS?|(^|_)KEYS?)_(\w+_)?(FILE|PATH|DIR)$/i, /(^|_)(MAX|MIN|NUM|TOTAL)_(\w+_)?TOKENS$/i, /(^|_)TOKENS?_(LIMIT|COUNT|BUDGET)$/i, /TOKENIZER/i, /(^|_)KEY_(REPEAT|DELAY|LAYOUT|MAP|BINDINGS?)$/i]
// the key each agent signs in with, from the environment: its own stays (a profile on an API key keeps working)
export const AGENT_KEY_ENV: Record<string, string[]> = {
  claude: ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'AWS_BEARER_TOKEN_BEDROCK'],
  codex: ['OPENAI_API_KEY', 'CODEX_API_KEY'],
  gemini: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'],
  grok: ['XAI_API_KEY', 'GROK_API_KEY'],
  opencode: ['OPENCODE_API_KEY'],
  cursor: ['CURSOR_API_KEY'],
  pi: ['ANTHROPIC_API_KEY', 'ANTHROPIC_OAUTH_TOKEN', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY', 'XAI_API_KEY', 'DEEPSEEK_API_KEY', 'GROQ_API_KEY', 'MISTRAL_API_KEY', 'ZAI_API_KEY', 'MINIMAX_API_KEY'], // pi --help's: each provider's
}
const looks = (name: string, by: RegExp[]) => by.some(r => r.test(name)) && !HARMLESS.some(r => r.test(name))
export const secretLooking = (name: string) => looks(name, SECRET_ENV)
// A45: a form's field that asks for one, by its name or the words over it: password, apiKey, GitHub token, API key
const NO_SECRET = /_(project|issue|primary|foreign|sort|partition|cache|shortcut)_keys?$/i // a key that opens nothing
export const secretField = (name: string) => (n => !NO_SECRET.test(`_${n}`) && (looks(`_${n}`, SECRET_FIELD) || /_(passphrase|pass_?code|api_?key)$/i.test(`_${n}`)))(name.trim().replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^\p{L}\p{N}]+/gu, '_').replace(/_+$/, ''))
// a value that is a secret whatever its name: a URL with a password in it (DATABASE_URL=postgres://user:pass@host/db),
// or one of secrets.ts' shapes (a token, a key)
export const URL_CREDS = /[a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:[^/\s@]+@/i
export const secretValue = (v: string) => URL_CREDS.test(v) || secretsIn(v).length > 0
// what a program that isn't the user's agent gets of this Mac's environment (a bot's shell, its own MCP servers'
// commands): these names, and the ones the user lists (more), whatever else is set (S39: DATABASE_URL, KUBECONFIG…);
// never a value that is a secret
const ENV_KEEP = ['PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'LC_ALL', 'TMPDIR', 'TERM']
export const keptEnv = (env: Record<string, string | undefined>, more: readonly string[] = []) => Object.fromEntries([...ENV_KEEP, ...more].flatMap(k => (v => (v && !secretValue(v) ? [[k, v] as const] : []))(env[k])))
// why a value is one (the words Settings shows beside its name): a URL's password, else the shape secretsIn found
export const secretWhy = (v: string) => (URL_CREDS.test(v) ? 'a password in a URL' : (k => (k ? `looks like ${/^(an?|the) /i.test(k) ? k : `${/^[aeiou]/i.test(k) ? 'an' : 'a'} ${k}`}` : ''))(secretsIn(v)[0]?.kind))
// pass: what goes on; held: the names kept back, sorted; why: each one's reason (its name, or its value's shape). A
// name let through (allow: the agent's own sign-in key, a profile's Let through) passes whatever its value
export function envSplit(env: Record<string, string | undefined>, allow: readonly string[] = []): { pass: Record<string, string>; held: string[]; why: Record<string, string> } {
  const pass: Record<string, string> = {}
  const why: Record<string, string> = {}
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) continue
    const w = allow.includes(k) ? '' : secretLooking(k) ? 'its name' : v.length < 20000 ? secretWhy(v) : ''
    if (w) why[k] = w
    else pass[k] = v
  }
  return { pass, held: Object.keys(why).sort(), why }
}
// what a profile's agent lets through: its own sign-in key and the profile's envAllow
export const envAllowOf = (agent: string | undefined, envAllow?: readonly string[]) => [...(AGENT_KEY_ENV[agent ?? ''] ?? []), ...(envAllow ?? [])]

// what a daemon must not keep of its starter's environment (daemon/starterEnv.ts drops them as it starts): a git hook's
// or a tool's git (another repo's GIT_DIR, its index, -c's), node --test's and npm run's (FORCE_COLOR, npm_*, INIT_CWD),
// a CI's. Not PATH, HOME, SSH_AUTH_SOCK, LANG, proxies or anything a profile sets on purpose
export const STARTER_ENV = /^(GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|COMMON_DIR|PREFIX|CONFIG_PARAMETERS|CONFIG_COUNT|CONFIG_KEY_\d+|CONFIG_VALUE_\d+)|FORCE_COLOR|NO_COLOR|CI|INIT_CWD|npm_.*)$/

// what Laki gives a tab's programs (core.ts lakiEnv, isolation.ts), but LAKI_HOME: a process that starts a Laki of its
// own from one (npm test, the demo world, a build opened from an agent's tab) is no tab's. With LAKI_TAB left in,
// ensureDaemon starts no daemon (S4). Nothing is dropped outside a tab: a PORT there is yours. true: it was in one
export const TAB_ENV = /^(LAKI_(APP|WORKSPACE|TAB|TAB_TOKEN|TAB_TOKEN_FILE|HOOK|HOOK_FILE|URL|SLOT|DB_SUFFIX|PROJECT_PATH|STORAGE_FOLDER|PROGRESS|STATUSLINE_DIR|STATUSLINE_CMD|DAEMON_PORT)|PORT(_[1-9])?|COMPOSE_PROJECT_NAME|OPENCODE_CONFIG_DIR)$/
export function leaveTab(env: Record<string, string | undefined>) {
  if (!('LAKI_TAB' in env)) return false
  for (const k of Object.keys(env)) if (TAB_ENV.test(k)) delete env[k]
  return true
}

// a key-store name (envKeys.ts, keychain.ts) as you'd read it: the variable and where it's set, or what the secret is.
// Names only, never a value (the view's secretsLocked, secretsHeld; alerts.ts lockedNotice)
const KEY_NAMES: Record<string, string> = { openrouter: "Laki AI's OpenRouter key", endpoint: "Laki AI's endpoint key", telegram: "the Telegram bot's token", 'push:url': "the phone push's URL", 'push:replyTopic': "the phone push's reply topic", 'proxy:out': 'the outbound proxy', 'widget-secrets': "the extensions' secrets", 'remote:e2e': "remote access's secret" }
export function secretLabel(n: string, project: (id: string) => string = id => id, bots?: readonly { id: string; name: string }[]) {
  if (KEY_NAMES[n]) return KEY_NAMES[n]
  const v = /^bot:([^:]+):(.+)$/.exec(n) // W119: a bot's vault's
  if (v) return `${v[2]} (${bots?.find(b => b.id === v[1])?.name ?? 'a bot'}'s vault)`
  const m = /^env:(?:project:([^:]+):)?(?:(profile|mcp):([^:]+):)?(.+)$/.exec(n)
  if (!m) return n.startsWith('quota-') ? "a plan limit source's token" : n.replace(/^secret:/, '')
  const where = [m[2] && `${m[2] === 'mcp' ? 'MCP server' : 'profile'} ${m[3]}`, m[1] && `project ${project(m[1])}`].filter(Boolean).join(', ')
  return where ? `${m[4]} (${where})` : m[4]
}
