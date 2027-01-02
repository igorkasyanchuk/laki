// laki: the command line for the daemon. `laki hook <state>` is hook.ts: it never fails or blocks the agent for more
// than a second.
import { dayKey, daysBefore } from '../shared/day.ts'
import { askJson, schemaGiven } from '../shared/jsonSchema.ts'
import { logSummaryText } from '../shared/logSummary.ts'
import { execFileSync } from 'node:child_process'
import { chmodSync, closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, realpathSync, statSync, watch, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { StringDecoder } from 'node:string_decoder'
import { basename, dirname, extname, join, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { snoozeOf } from '../shared/botSlash.ts'
import { alive, daemonScript, dataDir, ensureDaemon, inTab, logTail, NO_START, rpc, rpcAny, stopAllMark } from '../shared/conn.ts'
import { diagRedact } from '../shared/secrets.ts'
import { fenced, oneLine, untrusted } from '../shared/fence.ts'
import { type Collision, overlapLines } from '../shared/overlap.ts'
import { statText } from '../shared/diffText.ts'
import { untestedText } from '../shared/lcov.ts'
import { FORK_HELD, type GlanceCard, type Later, laterWords, AI_BACKENDS, type BotTask, type BotView, type PrArtifact, jobOf, tallyOf, WS_TRASH_DAYS, type WsTrashed } from '../shared/types.ts'
import { AGENTS, API, type AgentContext, skillNotes, type AgentUsage, type AiCredits, type Doctor, doctorRows, doctorText, creatorOf, SECRET_WAIT, ALERT_WAIT, type AiBackendRow, type AiCall, type AiMsg, type AiTotals, browseSays, cellsOf, DEVICE_OPS, handOp, eventOk, type Memory, type Plan, placesOf, REMOTE, type Remote, type Schedule, type ScheduleRun, type DiskUsage, type EventSent, type GateHeld, type OmniHit, type OmniKind, type Preset, type SecretFound, type View, type WidgetLogLine, type WidgetRuns, type WidgetPlace, type WidgetSize, type WidgetView, type Workspace } from '../shared/types.ts'
import { stopCount, stopLines, stopsWhat } from '../shared/stopsWhat.ts'
import { skipSays } from '../shared/omniSays.ts'
import { SYNC_RISK } from '../shared/cloudFolder.ts'
import { busySays } from '../shared/portBusy.ts'
import { FLAGS, helpFor, nearest, nearFlag, subsOf, USAGE } from '../shared/usage.ts'
import { appOf } from '../shared/helper.ts'
import { hhmm } from '../shared/tray.ts'
import { BUILD, type BuildOf, BUILT_FROM, VERSION } from '../shared/version.ts'
import { nextRows, nextText } from './next.ts'
import { RECIPE_IDS, RECIPES, recipeOf, recipeText } from '../shared/clientRecipes.ts'
import type { Spend, TimeSpent } from '../shared/spend.ts'
import { completion } from './completion.ts'
import { checkCmd } from './check.ts'
import { answerCmd } from './answer.ts'
import { splitText } from '../shared/split.ts'
import { bulkDo, bulkText, bulkUpdate, overviewText } from '../shared/branches.ts'
import { sentLine } from '../shared/sent.ts'
import type { AskSaid, Facts, Past, UpdateDone } from '../shared/tools.ts'
import { flowSteps } from '../shared/browserRecord.ts'
import type { FixtureExpect, FlowRun, FlowView, WorkflowItem } from '../shared/workflow.ts'
import type { BotSpendBy, Recap } from '../shared/types.ts'
import { WHY_WORDS } from '../shared/botWhy.ts'
import { logSays } from '../shared/pageLog.ts'
import { atOrThrow, describe } from '../shared/when.ts'
import { resumeCmd } from '../shared/resume.ts'
import type { UiProblem, UiType } from '../shared/widgetUi.ts'

// F270: what most commands never need (the agents' tools, workflows, the UI kit, the MCP server) is read by the ones that
// do, never by an import at the top: test/cli-size.test.ts holds what every command loads
const lazyTools = () => import('../shared/tools.ts')
const lazyFlows = () => import('../shared/workflow.ts')

const argv = process.argv.slice(2)
const flags: Record<string, string | true> = {}
const args: string[] = []
const sets: string[] = [] // --set name=value, again and again: a workflow run's inputs
const answers: string[] = [] // --answer block=exit, again and again: a simulated run's ways (W7)
const envs: string[] = [] // laki preset's --env KEY=value, again and again
const tabs: string[] = [] // laki new's --tab, again and again: more tabs in the new workspace (an agent, agent:model, or a command)
const opens: string[] = [] // laki show's --open <folder|file|url>, again and again
const views: string[] = [] // F34: and its --view <file|name>
const choices: string[] = [] // laki alert's --choice, again and again
const fieldArgs: string[] = [] // laki secret's --field name[:plain], again and again (#7)
const shipFiles: string[] = [] // laki ship's --files a,b (again and again): only those committed
const steps: string[] = [] // F46: laki progress's --step state:title, again and again
const edgeArgs: string[] = [] // F50: laki canvas put's --edge from:to[:label], again and again
const cardChecks: string[] = [], cardLinks: string[] = [] // F283: laki glance put's --check and --link, again and again
const tellFiles: string[] = [] // A25: laki bot tell's --file (again and again): to its bot's inbox
const wsRefs: string[] = [] // laki events' --ws, again and again
// --subagents n: the most subagents the agent runs at once (claude, codex); the daemon checks the number
const subagentsFlag = (v: unknown) => (v === undefined ? undefined : Number(v))
const VALUED = new Set(['log' /* pr (A111) */, 'subagents', 'schema', 'about', 'instructions', 'goal', 'backend', 'profile', 'icon', 'on', 'away', 'report-to', 'bot', 'mcp', 'no-mcp', 'no-skill', 'why', 'withdraw', 'hook', 'hook-event', 'login', 'word', 'cap', 'after', 'project', 'scopes', 'projects', 'expires', 'limits', 'for', 'write', 'net', 'out', 'wait', 'base', 'preset', 'cmd', 'prompt', 'name', 'lines', 'm', 'message', 'when', 'where', 'model', 'effort', 'perm', 'template', 'action', 'group', 'issue', 'pr', 'link', 'fan', 'race', 'tab', 'image', 'ws', 'off', 'kind', 'dir', 'place', 'size', 'every', 'view', 'hide', 'seen', 'level', 'budget', 'at', 'expect-url', 'timeout', 'only-if', 'notify', 'missed', 'catch-until', 'on', 'branch', 'label', 'by', 'keep-runs', 'offset'])
const list = (v: unknown) => (typeof v === 'string' ? v.split(',').map(x => x.trim()).filter(Boolean) : []) // a flag's comma list (laki new --mcp a,b)
const BOOL = new Set(['anyway' /* run (F87) */, 'session', 'no-comments', 'today' /* usage (U90) */, 'no-project', 'quiet', 'reuse', 'update-body', 'replace', 'bind', 'apply', 'any', 'reply', 'dry-run', 'artifacts', 'checks' /* pr (A111) */, 'yes', 'data', 'worktrees', 'keep-artifacts', 'delete-artifacts', 'wrap', 'no-wrap', 'refused', 'simulate', 'bundle', 'keep', 'json', 'local', 'when-idle', 'queue', 'steer', 'interrupt', 'fresh', 'important', 'full', 'dry', 'mine', 'list', 'no-run', 'no-setup', 'merge', 'force', 'after-limit', 'uncommitted', 'stat', 'untested', 'fast', 'sandbox', 'no-sandbox', 'detach', 'keep-empty', 'allow-secrets', 'allow-hooks', 'no-hooks', 'disk', 'proof', 'no-proof', 'no-close', 'undo', 'walk', 'no-secrets', 'fix', 'time', 'summarize'])
// A4: an option the command doesn't have (USAGE's lines: usage.ts FLAGS) is refused with the nearest it has, before any
// daemon call: \`laki new app --promt x\` would start an agent with no prompt. A command whose words are free text takes
// options before its text only (TEXT_AFTER: the words before it); after "--" everything is text
const ALIAS: Record<string, string> = { ext: 'widget', exts: 'widget', widgets: 'widget', flows: 'flow', workflow: 'flow', presets: 'preset', plans: 'plan' }
const TEXT_AFTER: Record<string, number> = { suggest: 0, send: 1, ask: 1, consult: 1, alert: 0, notice: 0, remind: 1, ai: 0, show: 0, secret: 0, progress: 1, 'memory add': 1, 'widget log': 1 }
const EXTRA: Record<string, string[]> = { progress: ['--tab'], name: ['--tab'], diff: ['--message'], ship: ['--message'] } // not in USAGE: a tab's own by its id (tests, scripts), -m's long name
function optNo(a: string) {
  const cmd = ALIAS[args[0]] ?? args[0]
  const sub = (cmd === 'memory' && args[1] === 'add') || (cmd === 'widget' && args[1] === 'log') ? args[1] : ''
  const free = TEXT_AFTER[sub ? `${cmd} ${sub}` : cmd]
  if (free !== undefined && args.length - 1 - (sub ? 1 : 0) > free) return false // in its text: a word like any
  const name = a.split('=')[0]
  if (!FLAGS[cmd] || FLAGS[cmd].has(name) || EXTRA[cmd]?.includes(name)) return false // a command Laki doesn't know (main says so), or its own
  const near = nearFlag(cmd, name)
  console.error(`laki: unknown option ${name}${near ? ` (did you mean ${near}?)` : ''}${free !== undefined ? `. A text that starts with -- goes after --: laki ${cmd} … -- ${name}` : `: laki help ${cmd}`}`)
  process.exit(1)
}
// A6: a command or subcommand Laki doesn't know: two lines (the nearest, then where to look), or that command's own
// lines of USAGE; never all of it (348 lines in an agent's context for a typo)
function unknown(cmd: string, typed: string): never {
  const near = nearest(typed, cmd ? subsOf(cmd) : [...Object.keys(FLAGS), ...Object.keys(ALIAS)], 2)
  throw new Error(`unknown ${cmd ? `${cmd} command` : 'command'} ${typed}.${near.length ? ` Did you mean: ${near.join(', ')}?` : ''}\n${cmd ? helpFor(cmd, undefined, false) : 'laki help lists every command'}`)
}
// only known flags are flags (message text may start with "-"); after "--" everything is text
let textOnly = false
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]
  const k = a.replace(/^-+/, '')
  if (['widget', 'widgets'].includes(args[0]) && args[1] === 'log' && args.length > 3) textOnly = true // laki widget log's message: options only before it, then its words are its own
  if (!textOnly && a === '--') textOnly = true
  else if (!textOnly && args.length > 2 && ((args[0] === 'inbox' && args[1] === 'reply') || (args[0] === 'shared' && args[1] === 'set' && !['--ws', '--version', '--json', '--task', '--replace', '--if-free'].includes(a)))) args.push(a) // F76: a reply's words, a fact's value: a --force in them is theirs
  else if (!textOnly && !args.length && a === '--version') args.push('version') // A9: laki --version
  else if (!textOnly && args.length && args[0] !== 'hook' && /^--[a-z]/i.test(a) && optNo(a)) continue // never: optNo exits
  else if (!textOnly && ['flow', 'flows', 'workflow'].includes(args[0]) && (a === '--set' || a === '-set')) sets.push(argv[++i] ?? '') // flow run's only: elsewhere it's words
  else if (!textOnly && ['flow', 'flows', 'workflow'].includes(args[0]) && a === '--answer') answers.push(argv[++i] ?? '') // flow run --simulate's
  else if (!textOnly && ['flow', 'flows', 'workflow'].includes(args[0]) && a === '--from') flags.from = argv[++i] ?? '' // flow again's
  else if (!textOnly && ['flow', 'flows', 'workflow'].includes(args[0]) && a === '--event') flags.event = eventOk(argv[i + 1] ?? '') ? argv[++i] : true // flow run's: its name, optional (its on:)
  else if (!textOnly && ['flow', 'flows', 'workflow'].includes(args[0]) && a === '--event-json') flags['event-json'] = argv[++i] ?? '-'
  else if (!textOnly && args[0] === 'new' && a === '--tab') tabs.push(argv[++i] ?? '') // laki new's only
  else if (!textOnly && args[0] === 'pr' && ['--draft-reply', '--state', '--commit'].includes(a)) flags[k] = argv[++i] ?? '' // F102
  else if (!textOnly && args[0] === 'pr' && (a === '--draft' || a === '--ready')) flags[k] = true // laki pr's only
  else if (!textOnly && (args[0] === 'branches' || args[0] === 'update') && ['--behind', '--conflict', '--dirty'].includes(a)) flags[k] = true // F279
  else if (!textOnly && (args[0] === 'update' || args[0] === 'browser') && a === '--off') flags.off = true // laki update's and browser check's: no value
  else if (!textOnly && args[0] === 'restore' && a === '--to') flags.to = argv[++i] ?? '' // R260
  else if (!textOnly && args[0] === 'browser' && a === '--to') flags.to = argv[++i] ?? '' // laki browser scroll's (top, bottom)
  else if (!textOnly && args[0] === 'browser' && (a === '--id' || a === '--failed')) a === '--id' ? (flags.id = argv[++i] ?? '') : (flags.failed = true) // laki browser network's
  else if (!textOnly && args[0] === 'browser' && ['--text', '--url', '--for', '--status', '--body', '--clear', '--full', '--theme'].includes(a)) flags[k] = a === '--clear' || a === '--full' ? true : (argv[++i] ?? '') // A71: wait's and mock's
  else if (!textOnly && ['widget', 'widgets', 'ext'].includes(args[0]) && ['install', 'update', 'export'].includes(args[1]) && ['--id', '--out', '--all'].includes(a)) flags[k] = a === '--all' ? true : (argv[++i] ?? '') // F300
  else if (!textOnly && args[0] === 'browser' && (a === '--leave' || a === '--ref')) a === '--ref' ? (flags.ref = argv[++i] ?? '') : (flags.leave = true) // laki browser's: past a page that asks to stay; A6: an element by snapshot's ref
  else if (!textOnly && args[0] === 'ship' && ['--title', '--body', '--files', '--draft'].includes(a)) a === '--draft' ? (flags.draft = true) : a === '--files' ? shipFiles.push(...(argv[++i] ?? '').split(',').filter(Boolean)) : (flags[k] = argv[++i] ?? '') // laki ship's only
  else if (!textOnly && args[0] === 'glance' && ['--title', '--ui', '--check', '--link'].includes(a)) (a === '--check' ? (v: string) => cardChecks.push(v) : a === '--link' ? (v: string) => cardLinks.push(v) : (v: string) => (flags[k] = v))(argv[++i] ?? '') // F283
  else if (!textOnly && args[0] === 'progress' && a === '--step') steps.push(argv[++i] ?? '') // F46: laki progress's
  else if (!textOnly && args[0] === 'bot' && args[1] === 'tell' && a === '--file') tellFiles.push(argv[++i] ?? '') // A25: laki bot tell's, each one
  else if (!textOnly && args[0] === 'shared' && a === '--task') flags.task = true // W55
  else if (!textOnly && args[0] === 'shared' && (a === '--replace' || a === '--if-free')) flags[a.slice(2)] = true // A334
  else if (!textOnly && args[0] === 'shared' && a === '--version') flags.version = argv[++i] ?? '' // F76
  else if (!textOnly && args[0] === 'inbox' && args.length === 1 && a === '--all') flags.all = true // F76
  else if (!textOnly && args[0] === 'inbox' && args.length === 1 && a === '--before') flags.before = argv[++i] ?? '' // A289
  else if (!textOnly && args[0] === 'limits' && a === '--agent') flags.agent = argv[++i] ?? '' // laki limits' only
  else if (!textOnly && args[0] === 'limits' && a === '--use-reset') flags['use-reset'] = argv[i + 1] && !argv[i + 1].startsWith('-') ? argv[++i] : true // its account, else the default
  else if (!textOnly && args[0] === 'watch' && a === '--events') flags.events = argv[++i] ?? '' // laki watch's kinds
  else if (!textOnly && args[0] === 'events' && ['--ws', '--type', '--once'].includes(a)) a === '--ws' ? wsRefs.push(argv[++i] ?? '') : a === '--once' ? (flags.once = true) : (flags.type = argv[++i] ?? '') // laki events' only
  else if (!textOnly && args[0] === 'rename' && a === '--asked') flags.asked = true // laki rename's only: elsewhere it's a word
  else if (!textOnly && args[0] === 'wait-on' && (a === '--done' || a === '--until')) a === '--done' ? (flags.done = true) : (flags.until = argv[++i] ?? '') // laki wait-on's only
  else if (!textOnly && ['alert', 'notice'].includes(args[0]) && (a === '--choice' || a === '--title')) a === '--choice' ? choices.push(argv[++i] ?? '') : (flags.title = argv[++i] ?? '') // laki alert's and notice's only
  else if (!textOnly && args[0] === 'alert' && ['--image', '--progress', '--note'].includes(a)) flags[k] = a === '--note' ? true : (argv[++i] ?? '') // U57: laki alert's only
  else if (!textOnly && (args[0] === 'notice' || args[0] === 'send' || (args[0] === 'bot' && args[1] === 'tell' /* A288 */)) && a === '--to') flags.to = argv[++i] ?? '' // laki notice's, and laki send's workspaces
  else if (!textOnly && args[0] === 'send' && a === '--when') flags.when = argv[++i] ?? '' // F106
  else if (!textOnly && args[0] === 'send' && args.length === 1 && (a === '--later' || a === '--cancel')) flags[k] = a === '--later' ? true : (argv[++i] ?? '') // F92: with no target: later on they're words
  else if (!textOnly && (args[0] === 'backup' || args[0] === 'restore') && a === '--work') flags.work = true // R189
  else if (!textOnly && args[0] === 'secret' && a === '--field') fieldArgs.push(argv[++i] ?? '') // laki secret's only
  else if (!textOnly && args[0] === 'canvas' && a === '--title') flags.title = argv[++i] ?? '' // laki canvas put's
  else if (!textOnly && args[0] === 'canvas' && (a === '--path' || a === '--edge')) a === '--edge' ? edgeArgs.push(argv[++i] ?? '') : (flags.path = argv[++i] ?? '') // F50: a live route, arrows
  else if (!textOnly && args[0] === 'next' && (a === '--count' || a === '--project')) flags[k] = a === '--count' ? true : (argv[++i] ?? '') // F84: laki next's
  else if (!textOnly && args[0] === 'update' && (a === '--pull' || a === '--rebase')) flags[k] = true // F100, W53
  else if (!textOnly && args[0] === 'uninstall' && a === '--scratch') flags.scratch = true // R190
  else if (!textOnly && args[0] === 'check' && (a === '--wait' || a === '--tell')) flags[k] = true // F91: laki check's
  else if (!textOnly && args[0] === 'usage' && (a === '--from' || a === '--to')) flags[k] = argv[++i] ?? '' // laki usage's days
  else if (!textOnly && args[0] === 'bot' && args[1] === 'cost' && a === '--by') flags.by = true // A194
  else if (!textOnly && args[0] === 'bot' && a === '--fresh') flags.fresh = argv[++i] ?? '' // laki bot set's (R11): when, not laki tab's --fresh
  else if (!textOnly && args[0] === 'bot' && ['--quiet', '--notify', '--wake-model', '--cap', '--cap-month', '--snooze', '--last', '--thread', '--pri', '--due', '--no-wait'].includes(a)) flags[k] = a === '--no-wait' ? true : (argv[++i] ?? '') // L2, L3: laki bot set's and laki bot chat's; F74: ask's, tasks add's
  else if (!textOnly && args[0] === 'show' && ['--open', '--view', '--choice', '--title', '--form', '--id'].includes(a)) (a === '--title' || a === '--form' || a === '--id' ? (v: string) => (flags[k] = v) : (v: string) => (a === '--open' ? opens : a === '--view' ? views : choices).push(v))(argv[++i] ?? '') // laki show's only
  else if (!textOnly && args[0] === 'phone' && (a === '--caption' || a === '--as')) flags[k] = argv[++i] ?? '' // laki phone send's
  else if (!textOnly && args[0] === 'show' && (a === '--compare' || a === '--popover' || a === '--close')) flags[k] = true // F34, A46
  else if (!textOnly && ['preset', 'presets'].includes(args[0]) && ['--agent', '--args', '--account', '--env', '--system'].includes(a)) a === '--env' ? envs.push(argv[++i] ?? '') : (flags[k] = argv[++i] ?? '') // laki preset's only
  else if (!textOnly && ['widget', 'widgets'].includes(args[0]) && args[1] === 'logs' && (a === '-n' || a === '-f')) flags[k] = a === '-n' ? (argv[++i] ?? '') : true // laki widget logs' only: elsewhere they're words
  else if (!textOnly && args[0] === 'logs' && ['-n', '-f', '--app', '--grep'].includes(a)) flags[k] = a === '-n' || a === '--grep' ? (argv[++i] ?? '') : true // laki logs' only
  else if (!textOnly && args[0] === 'path' && a === '--storage') flags.storage = true // laki path's only
  else if (!textOnly && ['flow', 'flows', 'workflow'].includes(args[0]) && args[1] === 'check' && a === '--fixtures') flags.fixtures = true // W4: laki flow check's
  else if (!textOnly && args[0] === 'schedule' && (a === '--tz' || a === '--check' || a === '--soon')) flags[k] = argv[++i] ?? '' // laki schedule add's: elsewhere they're words
  else if (!textOnly && args[0] === 'search' && a === '--in') flags.in = argv[++i] ?? '' // laki search's kinds
  else if (!textOnly && args[0] === 'artifacts' && a === '--kind') flags.kind = argv[++i] ?? '' // A24: laki artifacts'
  else if (!textOnly && args[0] !== 'hook' && a.startsWith('-') && (VALUED.has(k) || BOOL.has(k))) flags[k] = VALUED.has(k) ? (argv[++i] ?? '') : true
  else args.push(!args.length && (a === 'ext' || a === 'exts') ? 'widget' : a) // U9: laki ext is laki widget
}
const json = !!flags.json
// all of stdin as text (decoded whole: a character split across chunks stays one)
const stdinText = () => new Promise<string>(r => { const b: Buffer[] = []; process.stdin.on('data', d => b.push(Buffer.from(d))).on('end', () => r(Buffer.concat(b).toString('utf8'))).on('error', () => r(Buffer.concat(b).toString('utf8'))) })
// a text given as '-' (laki send <ws> -, laki new --prompt -): all of stdin, its last newline off, 1 MB at most (said
// here, not as the daemon's 16 MB body). A terminal on stdin, or nothing on it: an error saying so
const TEXT_MAX = 1 << 20
async function dashText(what: string, none: string) {
  if (process.stdin.isTTY) throw new Error(`${what} -: nothing on stdin (pipe the text in)`)
  const t = (await stdinText()).replace(/\n+$/, '')
  if (!t.trim()) throw new Error(none)
  const n = Buffer.byteLength(t)
  if (n > TEXT_MAX) throw new Error(`${what} -: ${Math.ceil(n / 1024).toLocaleString('en')} KB on stdin, 1 MB (1,024 KB) at most (put it in a file and send its path)`)
  return t
}
const out = (v: unknown, text?: string) => console.log(json || text === undefined ? JSON.stringify(v, null, 2) : text)
// --schema (laki ask, laki consult): its file read as a schema (shared/jsonSchema.ts); the JSON that matched printed
// (--quiet: that alone), else its last answer and exit 1 with what's still wrong
const schemaFlag = () => (typeof flags.schema === 'string' ? schemaGiven(readFileSync(flags.schema, 'utf8')) : undefined)
const jsonOut = (j: { value?: unknown; errors: string[]; answer: string; first?: string[] }) => {
  if (j.errors.length) {
    if (!flags.quiet) console.log(j.answer)
    throw new Error(`its answer doesn't match the schema, a follow-up asked: ${j.errors.slice(0, 10).join('; ')}`)
  }
  if (j.first && !flags.quiet) console.error(`its first answer didn't match (${j.first.slice(0, 5).join('; ')}); the follow-up's did`)
  return out(j.value, JSON.stringify(j.value, null, 2))
}

// a new workspace's wait: the daemon's submodule checkout's limit (LAKI_SUBS_MS, 10 minutes) and its clone and copies
const MAKE_MS = 12 * 60_000

// laki logs: the end of <data>/daemon.log (--app: app.log, the app's own), each line redacted as Copy diagnostics is
// (shared/secrets.ts diagRedact); -n lines (100), --grep a word in them (any case), -f follows it (fs.watch on its folder
// and its size every second: a rotation starts it again from 0). Read from the file: no daemon needed, none started.
// Yours: an agent has no business in the daemon's log
async function logs() {
  if (inTab()) throw new Error("laki logs: the daemon's log is the user's, not from an agent's tab")
  const name = flags.app ? 'app.log' : 'daemon.log'
  const file = join(dataDir(), name)
  const n = Math.max(1, Math.min(10_000, Math.floor(Number(flags.n)) || 100))
  const word = typeof flags.grep === 'string' ? flags.grep.toLowerCase() : ''
  const homes = [...new Set([homedir(), (() => { try { return realpathSync(homedir()) } catch { return homedir() } })()])]
  const shown = (ls: string[]) => ls.filter(l => !word || l.toLowerCase().includes(word)).map(l => diagRedact(l, homes))
  const end = logTail(file, word ? 100_000 : n)
  if (/^\((none)\)$/.test(end) && !flags.f) throw new Error(`no ${name} yet in ${dataDir()}`)
  const first = /^\((none|empty)\)$/.test(end) ? [] : shown(end.split('\n')).slice(-n)
  if (first.length) console.log(first.join('\n'))
  if (!flags.f) return
  const st = () => statSync(file, { throwIfNoEntry: false })
  let ino = st()?.ino
  let at = st()?.size ?? 0
  let part = ''
  let dec = new StringDecoder('utf8') // a character cut between two reads: whole in the second
  const read = () => {
    const s = st()
    if (!s) return
    if (s.ino !== ino || s.size < at) (ino = s.ino), (at = 0), (part = ''), (dec = new StringDecoder('utf8')) // rotated or cut: its new start
    if (s.size === at) return
    const fd = openSync(file, 'r')
    try {
      const buf = Buffer.alloc(Math.min(s.size - at, 4 << 20))
      const n = readSync(fd, buf, 0, buf.length, at)
      at += n
      const ls = (part + dec.write(buf.subarray(0, n))).split('\n')
      part = ls.pop() ?? ''
      const out = shown(ls)
      if (out.length) console.log(out.join('\n'))
    } finally {
      closeSync(fd)
    }
  }
  try {
    watch(dataDir(), (_, f) => f === name && read())
  } catch {}
  setInterval(read, 1000)
  await new Promise(() => {}) // until Ctrl-C
}

// F92: a message for later's moment and tab, as you'd name them
const dayTime = (at: number) => new Date(at).toLocaleString('en', { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
const tabRef = (v: Pick<View, 'tabs' | 'workspaces'>, id: string) => (t => (t ? `${(w => w?.name ?? w?.id)(v.workspaces.find(w => w.id === t.workspace)) ?? t.workspace}/${t.name}` : id))(v.tabs.find(t => t.id === id))
// laki search <words> [--in chats,notes,specs,diffs,artifacts]: Search everywhere (the daemon's omniSearch), a line a hit: its
// kind, where, when or file:line, a few of its words, and a laki:// link where one opens it (a chat's tab, a diff's
// workspace). A kind cut by time is asked once more with the longer wait, as the window does. The user's: from an
// agent's tab the daemon refuses it (gates.ts), and that's said
async function search(q: string) {
  if (!q.trim()) throw new Error('usage: laki search <words> [--in chats,notes,specs,diffs,artifacts] [--json]')
  const KINDS: Record<string, OmniKind> = { chats: 'chat', chat: 'chat', notes: 'note', note: 'note', specs: 'spec', spec: 'spec', diffs: 'diff', diff: 'diff', artifacts: 'artifact', artifact: 'artifact' }
  const asked = list(flags.in)
  const bad = asked.filter(k => !KINDS[k])
  if (bad.length) throw new Error(`--in ${bad.join(',')}? chats, notes, specs, diffs or artifacts`)
  const kinds = asked.length ? [...new Set(asked.map(k => KINDS[k]))] : undefined
  let r = await rpc('omniSearch', { q, ...(kinds && { kinds }), from: caller() })
  if (r.late?.length) {
    const late = r.late
    const again = await rpc('omniSearch', { q, kinds: late, wait: 3000, from: caller() })
    r = { ...again, hits: [...r.hits.filter(h => !late.includes(h.kind)), ...again.hits], ...((s => s && { skipped: s })(again.skipped ?? r.skipped)), more: [...new Set([...(r.more ?? []), ...(again.more ?? [])])] }
  }
  if (json) return out(r)
  const v = await rpc('state', { pick: ['projects', 'workspaces'] })
  const wsName = (id: string) => (w => w?.name ?? w?.id ?? id)(v.workspaces.find(w => w.id === id))
  const day = (at?: number) => (at ? new Date(at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : '')
  const line = (h: OmniHit) =>
    h.kind === 'chat'
      ? [`chat  ${wsName(h.chat.ws)} › ${h.chat.name}  ${day(h.chat.at)}  ${h.chat.who}: ${h.chat.text}${h.chat.only ? ' (its last answer)' : ''}`, `laki://ws/${encodeURIComponent(h.chat.ws)}${h.chat.tab ? `?tab=${encodeURIComponent(h.chat.tab)}` : ''}`]
      : h.kind === 'note'
        ? [`note  ${h.title}  ${day(h.at)}  ${h.text}`]
        : h.kind === 'spec'
          ? [`spec  ${v.projects.find(p => p.id === h.project)?.name ?? h.project} › ${h.title}  ${day(h.at)}  ${h.text}`]
          : h.kind === 'artifact'
            ? [`artifact  ${h.name}${h.dir ? ' (deleted)' : ''}  ${h.path}${h.line ? `:${h.line}` : ''}  ${h.text}`, ...(h.dir ? [] : [`laki://ws/${encodeURIComponent(h.ws)}`])]
          : [`diff  ${wsName(h.ws)}  ${h.path}${h.line ? `:${h.line}` : ''}${h.gone ? ' (taken out)' : ''}  ${h.text}`, `laki://ws/${encodeURIComponent(h.ws)}`]
  const left = r.skipped?.length ? skipSays(r.skipped) : ''
  if (!r.hits.length) return console.log(`nothing found for ${q}${left && `\n${left}`}`)
  console.log(r.hits.map(h => line(h).map((x, i) => (i ? `  ${x}` : x.trimEnd())).join('\n')).join('\n'))
  if (r.more?.length) console.log(`more ${r.more.join(', ')} hits than shown: in the app, ⌥⌘F`)
  if (r.late?.length) console.log(`${r.late.join(', ')}: not all searched in time${r.diffs ? ` (${r.diffs.searched} of ${r.diffs.of} worktrees)` : ''}`)
  if (left) console.log(left)
}

// laki flow check [file.md… | folder]: each workflow file read and checked as Laki does (parse, then check), with no
// daemon, so a repo's hook or CI can run it; none given: ./.laki/workflows, a folder its *.md. Exit 1 on any problem.
// A `use:` action's slug and a preset's name aren't known here: not checked
async function flowCheck(paths: string[]) {
  const { boolTests, check, filesFinder, parse } = await lazyFlows()
  const files = (paths.length ? paths : ['.laki/workflows']).flatMap(p => {
    if (!existsSync(p)) throw new Error(`no ${p}${paths.length ? '' : ': give a workflow file or folder'}`)
    return statSync(p).isDirectory() ? readdirSync(p).filter(f => f.endsWith('.md')).sort().map(f => join(p, f)) : [p]
  })
  if (!files.length) throw new Error(`no workflows (*.md) in ${paths.join(', ') || '.laki/workflows'}`)
  const r = files.map(file => {
    const { workflow, problems } = parse(readFileSync(file, 'utf8'), basename(file, '.md'))
    // a call's workflow: one of the file's folder's, by id or name (its trust isn't known here: not checked)
    const d = dirname(file)
    const read = (id: string) => (existsSync(join(d, `${id}.md`)) ? readFileSync(join(d, `${id}.md`), 'utf8') : undefined)
    const find = filesFinder(() => readdirSync(d).filter(f => f.endsWith('.md')).map(f => f.slice(0, -3)), read)
    const bad = [...problems, ...check(workflow, { find })]
    return { file, name: workflow.name, problems: bad, ...((h => h.length && { warnings: h })(bad.length ? [] : boolTests(workflow)) || {}) } // W16: it runs as it is, said
  })
  out(r, r.map(x => [`${x.problems.length ? '✗' : '✓'} ${x.name}  ${x.file}`, ...x.problems.map(p => `  ${p}`), ...(x.warnings ?? []).map(p => `  warning: ${p}`)].join('\n')).join('\n'))
  if (r.some(x => x.problems.length)) process.exitCode = 1
}

// W4: laki flow check --fixtures [folder]: each fixture (<folder>/fixtures/*.json, ./.laki/workflows's by default) with
// an expect ({ workflow, path }, Simulate's Save as expected) through its workflow as shared simPath works it out: no
// daemon, command, request or model. A changed way (a model's pick where there was none too) fails it, exit 1, with
// where they part; one with no expect is skipped and counted. ponytail: Settings' workflow vars aren't known here
async function fixturesCheck(paths: string[]) {
  const { fixtureVars, parse, pathDiff, simPath } = await lazyFlows()
  const d = paths[0] ?? '.laki/workflows'
  const fxd = basename(d) === 'fixtures' ? d : join(d, 'fixtures')
  const wd = dirname(fxd)
  if (!existsSync(fxd)) throw new Error(`no ${fxd}: fixtures are <workflows>/fixtures/*.json`)
  const files = readdirSync(fxd).filter(f => f.endsWith('.json')).sort()
  const wfs = readdirSync(wd).filter(f => f.endsWith('.md')).map(f => parse(readFileSync(join(wd, f), 'utf8'), f.slice(0, -3)).workflow)
  const r: { fixture: string; workflow?: string; ok?: boolean; skipped?: true; why?: string; path?: string[] }[] = []
  for (const f of files) {
    const fixture = f.slice(0, -5)
    let fx: Record<string, unknown>
    try {
      fx = JSON.parse(readFileSync(join(fxd, f), 'utf8'))
    } catch (e) {
      r.push({ fixture, ok: false, why: `not JSON (${(e as Error).message})` })
      continue
    }
    const x = fx?.expect as FixtureExpect | undefined
    if (!x) {
      r.push({ fixture, skipped: true })
      continue
    }
    const wf = wfs.find(w => w.id === x.workflow || w.name === x.workflow)
    if (!wf || !Array.isArray(x.path)) {
      r.push({ fixture, workflow: String(x.workflow), ok: false, why: wf ? 'its expect: { workflow, path: [block ids] }' : `no workflow ${x.workflow} in ${wd}` })
      continue
    }
    const got = (await simPath(wf, fixtureVars(wf, fx))).path
    const why = pathDiff(x.path.map(String), got)
    r.push({ fixture, workflow: wf.id, ok: !why, path: got, ...(why && { why }) })
  }
  const skipped = r.filter(x => x.skipped).length
  out(r, [...r.filter(x => !x.skipped).map(x => `${x.ok ? '✓' : '✗'} ${x.fixture}  ${x.workflow ?? ''}${x.ok ? `  ${x.path!.join(' → ')}` : `\n  ${x.why}`}`), `${r.length - skipped} checked, ${skipped} without expect skipped`].join('\n'))
  if (r.some(x => x.ok === false)) process.exitCode = 1
}

// laki widget dev [folder]: your extension's folder (this one by default) linked, on and watched; then its fetches and
// actions as they run, a line each, until Ctrl-C (the link stays). --off <id|folder> unlinks, --list lists them
// who runs this (the daemon's agentCaller tells an agent's tab from yours): laki widget's action, on, dev, run and check
// a PR's checks in words, what holds it up first (laki pr --checks)
const CHECK_SAYS = [['fail', 'failed'], ['pending', 'running'], ['cancelled', 'cancelled'], ['skip', 'skipped'], ['pass', 'passed']] as const
// what the trash kept of a deleted workspace: 1 uncommitted file, 2 unpushed commits
const trashKept = (r: WsTrashed) => [r.dirty && `${r.dirty} uncommitted file${r.dirty === 1 ? '' : 's'}`, r.unpushed && `${r.unpushed} unpushed commit${r.unpushed === 1 ? '' : 's'}`].filter(Boolean).join(', ') || 'its files'
const caller = () => ({ ws: process.env.LAKI_WORKSPACE, tab: process.env.LAKI_TAB })
// laki branches' and laki update's which: a project, one filter
const only = () => ({ ...(typeof flags.project === 'string' && { project: flags.project }), ...((x => x && { only: x })((['conflict', 'dirty', 'behind'] as const).find(k => flags[k]))) })
// the workspace whose folder this runs in (the deepest one)
async function wsHere() {
  const real = (p: string) => { try { return realpathSync(p) } catch { return p } }
  const at = `${real(process.cwd())}${sep}`
  const w = (await rpc('state', { pick: ['workspaces'] })).workspaces.filter(w => !w.archived && w.path && at.startsWith(`${real(w.path)}${sep}`)).sort((a, b) => b.path.length - a.path.length)[0]
  if (!w) throw new Error("which workspace? --ws <ws>, or run it in a workspace's folder")
  return w.id
}
// laki restore's: a file that starts as gzip does (1f 8b), a backup not named .tgz; not any file named as a workspace is
// R256: what laki restore does while a big archive is read, on a terminal: its size and the seconds; the end: the line gone
const reading = (file?: string) => {
  if (!process.stderr.isTTY || flags.json) return () => {}
  const t0 = Date.now()
  const mb = file && statSync(file).size / 1e6
  const t = setInterval(() => process.stderr.write(`\r\x1b[KReading the backup${mb ? `, ${mb >= 1000 ? `${(mb / 1000).toFixed(1)} GB` : `${Math.ceil(mb)} MB`}` : ''}… ${Math.round((Date.now() - t0) / 1000)} s`), 1000)
  return () => (clearInterval(t), process.stderr.write('\r\x1b[K'))
}
const gzipped = (f: string) => {
  try {
    const fd = openSync(f, 'r')
    const b = Buffer.alloc(2)
    readSync(fd, b, 0, 2, 0)
    closeSync(fd)
    return b[0] === 0x1f && b[1] === 0x8b
  } catch {
    return false
  }
}
// laki watch's kinds: the events each takes in (shared/types.ts WIDGET_EVENTS)
const WATCH: Record<string, string[]> = { turn: ['turn.done', 'turn.failed', 'turn.long'], ask: ['turn.waiting'], pr: ['pr.opened', 'pr.new_commits', 'pr.checks.failed', 'pr.checks.passed', 'pr.review', 'pr.review_requested', 'pr.merged', 'pr.closed'], ship: ['ship.done'] }
// laki events' line: when, the event, its workspace and tab, the first words it says
const eventLine = (e: Record<string, any>) => {
  const said = [e.last, e.error, e.text, e.title, e.message].find(x => typeof x === 'string' && x.trim())
  const t = new Date(typeof e.at === 'number' ? e.at : Date.now()).toLocaleTimeString([], { hourCycle: 'h23' })
  return `${t}  ${e.event}${e.ws?.name ? `  ${e.ws.name}` : ''}${e.tab?.name ? ` · ${e.tab.name}` : ''}${said ? `: ${said.replace(/\s+/g, ' ').trim().slice(0, 100)}` : ''}`
}
const GATED_MS = 16 * 60_000 // F127: a ship's or an archive's gates may take 15 minutes
const FETCH_MS = 11 * 60_000 // and an extension's fetch 10 (widgetSchema.ts TIMEOUTS)
const ACTION_MS = 33 * 60_000 // its action 30, once you said yes (2 minutes at most)
// a gate said no: why (and its fix), exit 1
function held(cmd: 'ship' | 'archive', r: { held: GateHeld[] }): never {
  out(r, [`Not ${cmd === 'ship' ? 'shipped' : 'archived'}:`, ...r.held.map(h => `  ${h.name}: ${h.why}${h.fix ? `\n    fix: ${h.fix.split('\n')[0]}` : ''}`), `laki ${cmd} --force does it anyway (you, not an agent)`].join('\n'))
  process.exit(1)
}
// a line of what the checker found (laki widget check's, and widget dev's as they come)
const problemLine = (p: UiProblem) => `${{ ok: '✓', warn: '!', error: '✗' }[p.level]} ${p.where}: ${p.text}`
async function dev(folder?: string) {
  type Link = { folder: string; widgets: { id: string; name: string; on: boolean; devError?: string }[] }
  if (flags.list) {
    const { links } = (await rpc('widgetDev', { list: true })) as { links: Link[] }
    return out(links, links.map(l => `${l.folder}  ${l.widgets.map(w => `${w.id}${w.devError ? ' ✗' : ''}`).join(', ') || '(no widget found)'}`).join('\n') || 'no folders linked: laki widget dev [folder]')
  }
  if (typeof flags.off === 'string') return out(await rpc('widgetDev', { off: flags.off }), `unlinked ${flags.off}`)
  const t0 = Date.now()
  const r = (await rpc('widgetDev', { folder: resolve(folder ?? '.'), from: caller() })) as { folder: string; widgets: { id: string; name: string; devError?: string }[]; broken: string[]; note?: string }
  if (json) return out(r)
  if (r.note) console.log(r.note)
  for (const b of r.broken) console.log(`✗ ${b}`)
  for (const w of r.widgets) if (w.devError) console.log(`✗ ${w.id}: ${w.devError}`)
  console.log(`Watching ${r.folder} · open Settings › Extensions › ${r.widgets.map(w => w.name).join(', ') || '…'} › Inspect`)
  const seen = new Map(r.widgets.map(w => [w.id, { at: t0 - 1, err: w.devError, bad: [] as string[] }]))
  const hm = (ms: number) => new Date(ms).toTimeString().slice(0, 8)
  const size = (b: number) => (b < 1024 ? `${b} B` : `${(b / 1024).toFixed(1)} KB`)
  const many = seen.size > 1
  for (let pass = 0; ; pass++) {
    for (const [id, s] of seen) {
      const x = (await rpc('widgetRuns', { id }).catch(() => null)) as WidgetRuns | null
      if (!x) continue
      const who = many ? `${id} ` : ''
      if (x.devError !== s.err) console.log(x.devError ? `${hm(Date.now())} ${who}✗ last good version kept: ${x.devError}` : `${hm(Date.now())} ${who}reads again`), (s.err = x.devError)
      for (const run of x.runs.filter(u => u.at > s.at).reverse()) {
        const what = run.action ? `action ${run.action}` : 'fetch'
        console.log(`${hm(run.at)} ${who}${what} ${run.ok ? `ok ${run.ms} ms ${size(run.bytes)}` : `failed ${run.ms} ms: ${run.error}`}${run.gh ? `, gh ${run.gh}×` : ''} (${run.reason}${run.why ? `: ${run.why}` : ''})`)
        s.at = run.at
      }
      // F262: every 2 s what the checker finds, no fetch run: a new problem, and when there are none left. Broken JSON is
      // said above already
      if (pass % 4 || s.err) continue
      const c = (await rpc('widgetCheck', { id, from: caller() }).catch(() => null)) as { problems: UiProblem[] } | null
      if (!c) continue
      const bad = c.problems.filter(p => p.level !== 'ok').map(problemLine)
      for (const l of new Set(bad)) if (!s.bad.includes(l)) console.log(`${hm(Date.now())} ${who}${l}`)
      if (s.bad.length && !bad.length) console.log(`${hm(Date.now())} ${who}✓ checks out`)
      s.bad = bad
    }
    await new Promise(ok => setTimeout(ok, 500))
  }
}

// the UI kit's catalog (widget.json's "ui"), or one element's props and its sample: for agents and terminals
async function kit(type?: string) {
  const [{ COMMON, UI, UI_SAMPLES }, { ICONS }] = await Promise.all([import('../shared/widgetUi.ts'), import('../shared/icons.ts')])
  const kind = (k: unknown) => (Array.isArray(k) ? k.join('|') : String(k))
  const props = (t: UiType) => Object.entries(UI[t].props as Record<string, { kind: unknown; desc: string }>).map(([name, p]) => ({ name, kind: kind(p.kind), desc: p.desc }))
  // every icon an extension can name: a button's, a row's, the icon element's (or any emoji)
  if (type === 'icons') return out(Object.keys(ICONS), [`${Object.keys(ICONS).length} icons, by name (or any emoji): Settings › Extensions › Icons shows them`, '', ...Object.keys(ICONS).reduce<string[][]>((rows, n, i) => (i % 6 ? rows.at(-1)!.push(n) : rows.push([n]), rows), []).map(r => r.map(n => n.padEnd(16)).join('').trimEnd())].join('\n'))
  if (!type)
    return out(
      UI_SAMPLES.map(s => ({ type: s.type, group: s.group, blurb: s.blurb, props: props(s.type).map(p => p.name) })),
      [`Laki's UI kit: widget.json's "ui", one element or { "preview": …, "full": … }. Each element takes ${Object.keys(COMMON).join(', ')} too.`, '', ...UI_SAMPLES.map(s => `${s.group.padEnd(10)} ${s.type.padEnd(12)} ${s.blurb}`), '', 'laki widget kit <element>: its props and a sample; laki widget kit icons: every icon'].join('\n'),
    )
  const s = UI_SAMPLES.find(x => x.type === type)
  if (!s) throw new Error(`no element ${type}: ${Object.keys(UI).join(', ')}`)
  const ps = props(s.type)
  const w = Math.max(...ps.map(p => p.name.length))
  return out({ type: s.type, group: s.group, blurb: s.blurb, props: ps, sample: { ui: s.spec, data: s.data } }, [`${s.type} (${s.group}): ${s.blurb}`, ...ps.map(p => `  ${p.name.padEnd(w)}  ${p.kind.padEnd(10)}  ${p.desc}`), `  + ${Object.keys(COMMON).join(', ')}`, '', 'a sample (widget.json\'s "ui", and data its fetch might print):', JSON.stringify({ ui: s.spec, ...(s.data !== undefined && { sample: s.data }) }, null, 2)].join('\n'))
}

const glyph: Record<string, string> = { running: '◐', waiting: '◆', idle: '○', exited: '✖' }

// remote access in words: its link, who gets in, until when
// pin: false (a log, not a terminal): where to see the PIN instead
const remoteText = (r?: Remote, pin = true) =>
  !r ? 'remote access is off: laki serve, or Settings › Remote access' : !r.link ? 'remote access is starting…' :
  [r.host || r.via === 'tailscale' ? (r.used ? `${r.link} (opened already: that device is paired; Settings › Remote access › Add a device for another)` : `${r.link} (it pairs one device)`) : r.used ? `${r.link} (opened already: a link works once; laki serve again for a new one)` : `${r.link} (it works once, in one tab)`, r.via && (r.via === 'lan' ? 'devices on this network only, over HTTPS' : r.funnel ? 'on the internet (Tailscale Funnel)' : `your tailnet's devices only${r.peers === 0 ? ": none online but this machine, which can't open its own link" : ''}`), r.pin ? (pin ? `PIN ${r.pin} (${r.tries} wrong tries stop it)` : 'PIN: see Settings › Remote access, or laki remote') : !r.via && (r.mail ? `only ${r.mail} (Cloudflare's code)` : 'anyone with the link'), r.until ? `until ${new Date(r.until).toLocaleString()}` : 'until stopped'].filter(Boolean).join('\n')

// laki serve: headless, a server without the app (Linux too, or the AppImage's --headless): the daemon in this process
// (or the one running), with remote access through tailscale or cloudflared for the browser, until stopped (Ctrl-C,
// SIGTERM: systemd, laki stop). Remote access ending (its hours, cloudflared or tailscale gone) stops it too, so a
// service manager (Restart=always) starts it again: a new link, laki remote prints it
async function serve(a: string[]) {
  const has = (f: string) => a.includes(`--${f}`)
  const val = (f: string) => (i => (i >= 0 ? a[i + 1] : undefined))(a.indexOf(`--${f}`))
  const via = has('tailscale') ? 'tailscale' : 'cloudflare'
  const word = val('domain') // --domain's name, when one follows (else laki)
  const host = has('domain') ? (word && !word.startsWith('--') ? word : '') : undefined // My domain: a stable address, a PIN always
  const o = { serve: true, via, hours: Number(val('hours') ?? 0), pin: has('pin') || has('funnel') || host !== undefined, mail: val('mail'), open: has('open'), funnel: has('funnel'), ...(host !== undefined && { host }) } // funnel: the internet, so a PIN always
  if (via === 'cloudflare' && !o.pin && !o.mail && !o.open) throw new Error('how do you get in? laki serve --tailscale [--pin | --funnel] | --domain [name] | --cloudflare --mail you@example.com | --cloudflare --pin  [--hours n]')
  if (via === 'cloudflare' && o.open && !o.pin && !o.mail && !val('hours')) throw new Error('--open lets in anyone with the link: give it --hours (24 at most)')
  // started by Laki --headless, which waits on this process (not passed on to the daemon's agents)
  const parent = Number(process.env.LAKI_HEADLESS_PARENT)
  delete process.env.LAKI_HEADLESS_PARENT
  const running = await alive()
  if (!running) {
    await import(pathToFileURL(daemonScript()).href) // the daemon: in this process, so Ctrl-C or a service manager stops both
    for (let i = 0; i < 100 && !(await alive()); i++) await new Promise(r => setTimeout(r, 100))
    stopAllMark(process.pid) // R176: a service manager's SIGTERM ends its terminals too
  }
  let r: Remote | undefined
  try {
    r = await rpc('remoteStart', o, 90000)
  } catch (e) {
    if (!running) await rpc('shutdown').catch(() => {})
    throw e
  }
  console.log(`laki: remote access\n${remoteText(r, !!process.stdout.isTTY)}`) // a service's log: no PIN in it
  if (running) return console.log('(in the daemon already running here: laki remote shows it again)')
  const stop = (why: string) => {
    clearInterval(watch)
    clearInterval(orphan)
    console.log(`laki: ${why}: stopping`)
    void rpc('shutdown').catch(() => {})
    setTimeout(() => process.exit(0), 3000) // the daemon's shutdown exits first
  }
  const watch = setInterval(async () => {
    const v = await rpc<View>('state').catch(() => undefined)
    if (v && !v.remote) stop(`remote access ended${o.hours ? ` (its ${o.hours} hours)` : ''}`)
  }, 15000)
  // Laki --headless killed (kill, docker stop): this goes too, and remote access with it
  const orphan = setInterval(() => parent && process.ppid !== parent && stop('Laki --headless ended'), 2000)
}

// laki, laki help [command [sub]], --help or -h first or after a command (laki new --help, laki widget new -h): no
// daemon started for it. After --, words are text: laki send ws -- --help sends it
const textFrom = argv.indexOf('--')
const asks = (a?: string) => (a === '--help' || a === '-h') && (textFrom < 0 || argv.indexOf(a) < textFrom)
function help(cmd: string | undefined, rest: string[]): boolean {
  const topic = cmd === undefined ? [] : asks(cmd) || cmd === 'help' ? rest.filter(a => !asks(a)) : asks(rest[0]) ? [cmd] : asks(rest[1]) ? [cmd, rest[0]] : null
  if (!topic) return false
  const text = topic.length ? helpFor(topic[0] === 'ext' || topic[0] === 'exts' ? 'widget' : topic[0], topic[1]) : USAGE
  if (text === null) throw new Error(`no command ${topic[0]}: laki help lists them`)
  console.log(text)
  return true
}

async function main() {
  const [cmd, ...rest] = args
  if (cmd !== 'hook' && help(cmd, rest)) return
  switch (cmd) {
    case 'completion':
      return void process.stdout.write(completion(rest[0]))
    case '_complete': {
      // the completion scripts' names: a running daemon's (never one started), none from an agent's tab; any error: none
      if (inTab() || !(await alive())) return
      try {
        const v: View = await rpc('state', {}, 2000)
        const at = (rest[1] ?? '').toLowerCase()
        const kind = rest[0]
        const names = kind === 'ws' ? v.workspaces.filter(w => !w.archived).flatMap(w => [w.id, ...(w.name && w.name !== w.id && !/\s/.test(w.name) ? [w.name] : [])]) : kind === 'project' ? v.projects.map(p => p.id) : kind === 'profile' ? [...AGENTS.map(a => a), 'shell', 'none', ...(v.settings.presets ?? []).map(p => p.name)] : []
        const shown = [...new Set(names)].filter(n => n.toLowerCase().startsWith(at))
        if (shown.length) process.stdout.write(shown.join('\n') + '\n')
      } catch {}
      return
    }
    case 'hook':
      return import('./hook.ts') // runs as it loads (agents' hooks run it directly: hookArgv)
    case 'daemon':
      if (inTab()) throw new Error(NO_START) // S4
      return import(pathToFileURL(daemonScript()).href)
    case 'open': {
      // laki open <file>[:line]: a workspace's file in Laki's preview beside its tabs, at that line (in a tab: its own
      // workspace's; a path from here)
      if (rest[0]) {
        const m = /^(.*?)(?::(\d+))?(?::\d+)?$/.exec(rest[0])!
        const r = await rpc('fileShow', { path: resolve(m[1].replace(/^~(?=\/|$)/, process.env.HOME ?? '~')), line: m[2] ? Number(m[2]) : undefined, ...(typeof flags.ws === 'string' && { ws: flags.ws }) })
        return out(r, `shown in Laki: ${r.path}${r.line ? `:${r.line}` : ''}`)
      }
      // the app this CLI ships in, else this checkout's build (dist/mac-arm64: Apple silicon, dist/mac: Intel), else
      // whatever LaunchServices knows as laki
      const here = dirname(fileURLToPath(import.meta.url))
      const dist = `dist/${process.arch === 'arm64' ? 'mac-arm64' : 'mac'}/Laki.app`
      const app = [appOf(process.execPath) ?? '', resolve(here, '../..', dist), resolve(here, '../../..', dist)].find(p => p.endsWith('.app') && existsSync(p))
      try {
        execFileSync('open', app ? [app] : ['-b', 'dev.laki.app'], { stdio: 'ignore' })
      } catch {
        throw new Error(`Laki.app not found: build it with \`npm run pack\` (${dist}), or copy it to /Applications`)
      }
      return
    }
    case 'can':
      return void console.log((await import('./can.ts')).can(rest[0], rest[1], json)) // gates.ts' table: no daemon asked or started
    case 'watch':
    case 'events': {
      // Laki's events as they happen (the daemon's events, long-polled), a line each; never starts a daemon. --once: the
      // first, exit 0; --timeout: none by then, exit 3. laki watch [ws]: a person's view of it, the turns, asks and PRs
      // (--events picks among WATCH), one workspace or all, until Ctrl-C (exit 0)
      const watch = cmd === 'watch'
      if (!(await alive())) throw new Error(`Laki's daemon isn't running (laki ${cmd} never starts it): open Laki`)
      const kinds = watch ? (typeof flags.events === 'string' ? flags.events : 'turn,ask,pr').split(',').map(s => s.trim()).filter(Boolean) : []
      if (kinds.some(k => !WATCH[k]) || (watch && !kinds.length)) throw new Error(`--events takes ${Object.keys(WATCH).join(', ')}, a comma between`)
      if (watch) for (const sig of ['SIGINT', 'SIGTERM'] as const) process.once(sig, () => process.exit(0))
      const secs = flags.timeout === undefined ? Infinity : Number(flags.timeout)
      if (!(secs > 0)) throw new Error('--timeout takes seconds')
      const end = Date.now() + secs * 1000
      const type = watch ? kinds.flatMap(k => WATCH[k]).join(',') : typeof flags.type === 'string' ? flags.type : undefined
      const ws = watch ? (rest[0] ? [rest[0]] : undefined) : wsRefs.length ? wsRefs : undefined
      let after: number | undefined
      for (;;) {
        const left = end - Date.now()
        if (left <= 0) return void (process.exitCode = 3)
        const r = await rpc<{ next: number; events: Record<string, any>[] }>('events', { after, ws, type, wait: Math.min(20, Math.ceil(left / 1000)), from: caller() }, 30000)
        after = r.next
        for (const e of r.events) {
          console.log(json ? JSON.stringify(e) : eventLine(e))
          if (flags.once) return
        }
      }
    }
    case 'stop':
      // R186: on a terminal of yours, what it cuts off first, then y (--yes: none asked); a script's goes on as it did
      // its output elsewhere (> /dev/null): nobody would see the question. --keep keeps nothing with no pty host
      if (!flags.yes && !json && process.stdin.isTTY && process.stdout.isTTY) {
        const v = await rpc<View>('state', { shells: true, from: caller() }).catch(() => undefined)
        const rows = v ? stopsWhat(v).filter(r => !flags.keep || !v.settings.ptyHost || r.ends) : []
        if (rows.length) {
          console.log(`Stopping ends ${stopCount(rows)}:\n${stopLines(rows).map(l => `  ${l}`).join('\n')}\n`)
          const rl = (await import('node:readline')).createInterface({ input: process.stdin, output: process.stdout })
          const yes = /^y(es)?$/i.test((await new Promise<string>(ok => rl.question(`Stop them?${flags.keep || !v?.settings.ptyHost || v.ptyHostOff ? '' : ' (--keep: the terminals go on)'} [y/N] `, ok))).trim())
          rl.close()
          if (!yes) return console.log('Nothing stopped.')
        }
      }
      return rpc('shutdown', { from: caller(), ...(flags.keep && { keep: true }) }).catch(e => (e instanceof TypeError || /daemon not running/.test((e as Error).message) ? undefined : Promise.reject(e))) // none running, or gone before it answered: fine; a refusal (an agent's) or no answer says so
    case 'skills': {
      // the skills every agent loads, by size, with what to look at: large ones, ones only one agent has (read only)
      if (rest[0] !== 'audit') throw new Error('usage: laki skills audit [--project <name>]')
      const c = await rpc<AgentContext>('agentContext', { agent: 'claude', ...(typeof flags.project === 'string' && { project: flags.project }), from: caller() })
      const list = c.skills ?? []
      const notes = skillNotes(list)
      const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`
      return out(list.map(s => ({ ...s, notes: notes(s) })), list.length ? list.map(s => `${s.agent.padEnd(9)} ${s.name.padEnd(24)} ${kb(s.bytes).padStart(9)}  ~${String(s.approxTokens).padStart(6)} tokens  ${s.at}${(n => (n.length ? `  (${n.join(', ')})` : ''))(notes(s))}`).join('\n') : 'No skills in any agent.')
    }
    case 'backup': {
      if (!rest[0]) throw new Error('usage: laki backup <file.tgz> [--artifacts] [--work] [--dry-run]')
      const artifacts = !!flags.artifacts
      type Work = { projects: number; entries: number; bytes: number; secrets: string[]; failed: string[] }
      const workSaid = (w: Work) => [`Work no server has: ${w.entries ? `${w.entries} branch${w.entries === 1 ? '' : 'es'} and uncommitted sets in ${w.projects} project${w.projects === 1 ? '' : 's'}, ${(w.bytes / 1e6).toFixed(1)} MB` : 'none'}`, ...(w.secrets.length ? [`Something that looks like a secret in: ${w.secrets.join('; ')}`] : []), ...w.failed.map(x => `Left out: ${x}`)].join('\n') // R189
      if (artifacts || flags['dry-run']) {
        const { artifacts: a, work: w } = await rpc<{ artifacts: { files: number; bytes: number }; work?: Work }>('dataBackup', { dryRun: true, ...(flags['dry-run'] && flags.work && { work: true }), from: caller() }, 3600_000)
        const said = `the workspaces' artifacts: ${a.files} file${a.files === 1 ? '' : 's'}, ${(a.bytes / 1e6).toFixed(1)} MB before packing`
        if (flags['dry-run']) return out(w ? { artifacts: a, work: w } : a, `${said}${artifacts ? '' : ' (--artifacts adds them)'}.${w ? `\n${workSaid(w)}\n` : ' '}Nothing written.`)
        if (!flags.json) console.error(`With ${said}…`)
      }
      const r = await rpc<{ file: string; bytes: number; manifest: { counts: Record<string, number> }; left?: { files: number; bytes: number }; work?: Work }>('dataBackup', { file: resolve(rest[0]), ...(artifacts && { artifacts }), ...(flags.work && { work: true }), from: caller() }, artifacts ? 3600_000 : 600_000) // as long as the daemon's tar may take
      return out(r, `Backed up to ${r.file} (${(r.bytes / 1e6).toFixed(1)} MB): ${Object.entries(r.manifest.counts).map(([k, n]) => `${n} ${k === 'scratch' ? "of No project workspaces' files" : k}`).join(', ')}${r.left ? `\nLeft out: ${r.left.files} file${r.left.files === 1 ? '' : 's'} of No project workspaces, ${(r.left.bytes / 1e6).toFixed(1)} MB (200 MB at most, none it can't read; --artifacts takes the rest)` : ''}${r.work ? `\n${workSaid(r.work)}` : ''}`)
    }
    case 'uninstall': {
      // B3: the pieces Laki put outside its app, a line each; on a terminal it asks, --yes doesn't; then they're removed
      // and the daemon stops (an open app quits with it)
      type Row = { id: string; label: string; detail: string; state: string; why?: string; cmd?: string }
      const MARK: Record<string, string> = { todo: '○', done: '✓', failed: '✕', none: '–', kept: '–', later: '…' }
      const say = (rows: Row[]) => rows.map(r => `  ${MARK[r.state] ?? ' '} ${r.label.padEnd(18)} ${r.detail}${r.why ? ` (${r.why})` : ''}${r.cmd && (r.state === 'failed' || r.id === 'app') ? `\n      by hand: ${r.cmd}` : ''}`).join('\n')
      const data = !!flags.data
      const worktrees = !!flags.worktrees
      const scratch = !!flags.scratch
      const look = await rpc<{ rows: Row[] }>('uninstall', { data, worktrees, scratch, from: caller() })
      const plain = look.rows.some(r => r.id === 'scratch' && r.state !== 'none')
      let yes = !!flags.yes
      if (!yes && !json && process.stdin.isTTY) {
        console.log(`Uninstall Laki\n${say(look.rows)}\n`)
        const rl = (await import('node:readline')).createInterface({ input: process.stdin, output: process.stdout })
        yes = /^y(es)?$/i.test((await new Promise<string>(ok => rl.question(`Remove them${data ? ' and delete your data' : ''}${worktrees ? ' and the worktrees' : ''}${plain && scratch ? " and No project workspaces' files" : ''}? [y/N] `, ok))).trim())
        rl.close()
        if (!yes) return console.log('Nothing removed.')
      } else if (!yes) return out(look, `Uninstall Laki\n${say(look.rows)}\n\nlaki uninstall --yes removes them${data ? ' and your data' : ' (--data: your data too)'}${worktrees ? ' and the worktrees' : ' (--worktrees: the worktrees Laki made too)'}${!plain ? '' : scratch ? " and No project workspaces' files" : " (--scratch: No project workspaces' files too)"}`)
      const r = await rpc<{ rows: Row[] }>('uninstall', { data, worktrees, scratch, run: true, stop: true, from: caller() })
      return out(r, `Uninstalled\n${say(r.rows)}`)
    }
    case 'serve':
      if (inTab()) throw new Error(NO_START) // S4: a daemon in this process
      return serve(rest)
    case 'agent': {
      // what a workspace's agents did through Laki, newest first: when, which tab, what, refused ones with why
      if (rest[0] !== 'log' || !rest[1]) throw new Error('usage: laki agent log <ws> [--json]')
      const l = await rpc<{ at: number; tab: string; method: string; what?: string; refused?: string }[]>('agentLog', { ws: rest[1], from: caller() })
      const tabs = new Map((await rpc('state', { pick: ['tabs'] }).catch(() => undefined))?.tabs.map(t => [t.id, t.name]) ?? [])
      return out(l, l.length ? l.map(e => `${new Date(e.at).toLocaleString()}  ${tabs.get(e.tab) ?? e.tab}  ${e.method}${e.what ? ` (${e.what})` : ''}${e.refused ? `  refused: ${e.refused}` : ''}`).join('\n') : 'its agents did nothing through Laki yet')
    }
    case 'remote': {
      // laki remote [stop]: remote access's link (and PIN) now, as Settings shows it; a headless server's way to it
      if (rest[0] === 'stop') return rpc('remoteStop').then(() => out({ ok: true }, 'stopped'))
      // D9: what was done over remote access, newest first: when, which device, what
      if (rest[0] === 'log') {
        const l = await rpc<{ at: number; device?: string; line: string }[]>('remoteLog', { from: caller() })
        return out(l, l.length ? l.map(e => `${new Date(e.at).toLocaleString()}  ${e.device ? `${e.device}: ` : ''}${e.line}`).join('\n') : 'nothing done over remote access yet')
      }
      const r: Remote | undefined = (await rpc<View>('stateOwn', { from: caller() })).remote // S3: the view's has no link or PIN
      return out(r ?? null, remoteText(r))
    }
    case 'mcp':
      return (await import('./mcp.ts')).mcp(rest.includes('--all')) // starts the daemon at its first tool call: stdout is the protocol's; --all: every tool listed
    case 'logs':
      return logs()
    case 'guide': {
      // A21: a format an agent reads before writing one (laki_guide's): no daemon, so before ensureDaemon
      const { guideOf, GUIDES } = await lazyTools()
      if (!rest[0]) throw new Error(`usage: laki guide <${Object.keys(GUIDES).join('|')}>`)
      const text = guideOf(rest[0])
      return out({ topic: rest[0], text }, text)
    }
    case 'version': {
      // A9: this CLI's (no daemon started); a running daemon's too, and a note when it isn't this one
      const d = (await alive()) ? await rpc<{ version?: string; api?: number; build?: BuildOf; from?: string }>('ping', { caps: true }).catch(() => undefined) : undefined
      const v = { cli: VERSION, api: API, ...(d && { daemon: d.version ?? 'older than 0.48', daemonApi: d.api, daemonBuild: d.build, daemonFrom: d.from }), build: BUILD, from: BUILT_FROM }
      return out(v, [`laki ${VERSION} (API ${API})`, d ? `daemon ${d.version ?? 'older than 0.48'} (API ${d.api ?? '?'})${d.version !== VERSION || d.api !== API ? ': not this CLI\'s; restart it from the app\'s status bar (tabs resume)' : ''}` : 'no daemon running'].join('\n'))
    }
  }
  if (['flow', 'flows', 'workflow'].includes(cmd) && rest[0] === 'check') return flags.fixtures ? fixturesCheck(rest.slice(1)) : flowCheck(rest.slice(1))
  // A6: no daemon started for a typo, a command's or one of its subcommands' (laki plan <project> is one word)
  if (!Object.hasOwn(FLAGS, cmd) && !Object.hasOwn(ALIAS, cmd)) unknown('', cmd)
  const base = ALIAS[cmd] ?? cmd
  if (['widget', 'flow', 'schedule', 'project', 'preset', 'client', 'backends', 'bot'].includes(base) && rest[0] !== undefined && !subsOf(base).includes(rest[0])) unknown(base, rest[0])
  if (base === 'plan' && rest.length > 1 && !['ls', ...subsOf('plan')].includes(rest[0])) unknown('plan', rest[0])
  await ensureDaemon()
  switch (cmd) {
    case 'ls': {
      if (json) return out(await (await lazyTools()).state()) // agents read it: no secrets
      const v: View = await rpc('state')
      for (const p of v.projects) {
        console.log(`${p.id}  ${p.host ? `${p.host}:` : ''}${p.path}`)
        for (const w of v.workspaces.filter(w => w.project === p.id)) {
          const tabs = v.tabs.filter(t => t.workspace === w.id)
          const by = !w.archived && ((v.workspaces.some(x => x.id === w.from && !x.archived) && (creatorOf(w, v.tabs)?.label ?? w.from)) || w.client) // T1: a trusted client's
          const extra = [w.archived ? 'archived' : `:${w.port}`, w.botTerm ? `${v.bots?.find(b => b.id === w.botTerm)?.name ?? 'a bot'}'s own terminal` : '', w.pr ? `PR #${w.pr.number} ${w.pr.state}` : '', w.ports.length ? `listening ${w.ports.join(',')}` : '', by ? `created by ${by}` : '']
          console.log(`  ${w.id}  ${w.branch || 'folder'}  ${extra.filter(Boolean).join('  ')}`)
          for (const t of tabs) console.log(`    ${t.status === 'exited' && t.code === 0 ? '✓' : (glyph[t.status] ?? ' ')}${t.done ? '●' : ' '} ${t.name} (${t.id})${t.queue?.length ? ` +${t.queue.length} queued` : ''}`)
        }
      }
      if (v.leftovers?.length) console.log(`Leftovers\n${v.leftovers.map(l => `  ${l.name} (${l.kind} ${l.id})  ${l.why}`).join('\n')}`) // U168: only the user removes one, in the sidebar
      return
    }
    case 'next': {
      // F84: what needs you now, over every workspace, by the window's own next step
      const v: View = await rpc('state')
      if (typeof flags.project === 'string' && !v.projects.some(p => p.id === flags.project || p.name?.toLowerCase() === String(flags.project).toLowerCase())) throw new Error(`no project ${flags.project}: laki project lists them`)
      const rows = nextRows(v, typeof flags.project === 'string' ? flags.project : undefined)
      if (flags.count) return out(rows.length, String(rows.length))
      return out(rows.map(r => ({ ...r, untrusted: true })), nextText(rows, process.stdout.isTTY ? process.stdout.columns : undefined)) // untrusted: a PR's title, a question's words are others'
    }
    case 'recap': {
      // F123: where a workspace stands since you were last in it, as its strip says it
      if (!rest[0]) throw new Error('laki recap <ws>')
      const r = await rpc<Recap | null>('wsRecap', { ws: rest[0], from: caller() })
      if (!r) return out(null, 'nothing to say: you were there within a day, or no turn has ended there yet')
      const { files, add, del, check } = r.did
      const { ago } = await import('../shared/widget.ts')
      return out({ ...r, untrusted: true }, [`you were there ${ago(r.at)}`, ...(r.asked ? [`you asked   ${oneLine(r.asked)}`] : []), `it did      ${files} file${files === 1 ? '' : 's'} +${add} -${del}${check ? `, its check ${check}` : ''}`, `since then  ${r.since.map(s => oneLine(s)).join(' · ') || 'nothing new'}`].join('\n'))
    }
    case 'client': {
      // T1: trusted clients (daemon/clients.ts): an app outside Laki with a token of its own; add and rotate ask in the window
      const [sub = 'ls'] = rest
      const name = rest.slice(1).join(' ')
      if (sub === 'recipes') return out(RECIPE_IDS.map(id => ({ id, title: RECIPES[id].title, scopes: RECIPES[id].scopes })), RECIPE_IDS.map(id => `${id.padEnd(10)}${RECIPES[id].title} (${RECIPES[id].scopes.join(', ') || 'reads only'})`).join('\n'))
      if (sub === 'ls') {
        type Row = { id: string; label: string; scopes: string[]; projects?: string[]; file: string; lastAt?: number; calls?: number; daysLeft?: number; unused?: boolean; limits: { wsPerHour: number; agentsAtOnce: number; sendsPerMinute: number }; use: { wsHour: number; agents: number; sendsMinute: number } }
        const l = await rpc<Row[]>('clientList', { from: caller() })
        const ago = (at?: number) => (at ? `last call ${new Date(at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}` : 'no call yet')
        return out(l, l.map(c => `${c.id}  ${c.label}  ${c.scopes.join(',') || 'reads only'}  ${c.projects ? `projects ${c.projects.join(',')}  ` : ''}${c.file}\n    ${ago(c.lastAt)}, ${c.calls ?? 0} calls${c.unused ? ' (unused 30 days)' : ''} · ${c.daysLeft === undefined ? 'never ends' : `${c.daysLeft} days left`} · workspaces ${c.use.wsHour}/${c.limits.wsPerHour} an hour, agents ${c.use.agents}/${c.limits.agentsAtOnce}, messages ${c.use.sendsMinute}/${c.limits.sendsPerMinute} a minute`).join('\n') || 'no trusted clients yet: laki client add "<name>"')
      }
      if (!name) throw new Error(`usage: laki client ${sub} <name>${sub === 'revoke' || sub === 'log' ? (sub === 'log' ? ' [--refused]' : '') : ' [--scopes create,send] [--projects a,b|all] [--expires 30d|never] [--limits ws=10,agents=3,send=50] [--bind] [--webhook https://…|none]'}`)
      if (sub === 'log') {
        // T12: what it did, newest first: a read's line counts its calls in 5 minutes; ids and names only
        type Did = { at: number; method: string; target?: string; ok: boolean; why?: string; n?: number; last?: number }
        const r = await rpc<{ lines: Did[]; unknown: { n: number; last?: number; by?: string } }>('clientLog', { id: name, refused: !!flags.refused, from: caller() })
        const t = (at: number) => new Date(at).toLocaleString([], { dateStyle: 'short', timeStyle: 'medium' })
        const text = [...r.lines.map(l => `${t(l.at)}  ${l.method}${l.target ? ` ${l.target}` : ''}${l.n && l.n > 1 ? ` ×${l.n}` : ''}  ${l.ok ? 'ok' : `refused: ${l.why ?? ''}`}`), ...(r.unknown.n ? [`today: ${r.unknown.n} call${r.unknown.n === 1 ? '' : 's'} with a client token Laki doesn't know (revoked or made up), the last ${t(r.unknown.last!)}${r.unknown.by ? ` from ${r.unknown.by}` : ''}`] : [])]
        return out(r, text.join('\n') || `${name} hasn't called yet`)
      }
      if (sub === 'revoke') return out(await rpc('clientRm', { id: name, from: caller() }), `revoked ${name}: its token no longer works`)
      // a recipe's snippet and steps (shared/clientRecipes.ts) with this install's paths: the token's file, never the token
      const recipe = flags.for !== undefined ? recipeOf(flags.for) : undefined
      const lakiBin = (process.env.PATH ?? '').split(':').filter(Boolean).map(d => join(d, 'laki')).find(f => existsSync(f)) ?? resolve(process.argv[1] ?? 'laki')
      const told = (c: { label: string; file: string }) => {
        if (!recipe) return ''
        const o = recipe.make({ tokenFile: c.file, lakiBin, name: c.label, home: homedir() })
        // --write <dir>: its files saved there, by their names (only a folder you name; nothing else is written)
        const to = typeof flags.write === 'string' ? resolve(flags.write) : undefined
        let wrote = ''
        try {
          if (to && o.files?.length) mkdirSync(to, { recursive: true }), (wrote = `written: ${o.files.map(f => (writeFileSync(join(to, basename(f.suggestedPath)), f.content, { mode: f.suggestedPath.endsWith('.sh') ? 0o755 : 0o644 }), join(to, basename(f.suggestedPath)))).join(', ')}`)
        } catch (e) {
          wrote = `not written to ${to}: ${(e as Error).message}` // the client is made all the same: its token's file is above
        }
        return `\n\n${recipeText(recipe, o)}${wrote ? `\n\n${wrote}` : ''}`
      }
      if (sub === 'show') {
        if (!recipe) throw new Error(`usage: laki client show <name> --for <recipe> (${RECIPE_IDS.join(', ')})`)
        const c = (await rpc<{ id: string; label: string; file: string }[]>('clientList', { from: caller() })).find(x => x.id === name.toLowerCase() || x.label.toLowerCase() === name.toLowerCase())
        if (!c) throw new Error(`no client ${name}: laki client ls`)
        return out({ ...c, recipe: flags.for }, told(c).trimStart())
      }
      if (sub !== 'add' && sub !== 'rotate') throw new Error(`laki client ${sub}? ls, add, rotate, revoke, log, show, recipes`)
      process.stderr.write("Allow it in Laki's window…\n")
      const c = await rpc(sub === 'add' ? 'clientAdd' : 'clientRotate', { ...(sub === 'add' ? { label: name } : { id: name }), scopes: flags.scopes ?? (sub === 'add' ? recipe?.scopes : undefined), projects: flags.projects, expires: flags.expires, limits: flags.limits, ...(flags.bind === true && { bind: true }), ...(flags.webhook !== undefined && { webhook: flags.webhook === true ? (() => { throw new Error('--webhook <https URL> (none: no webhook any more)') })() : flags.webhook }), from: caller() }, 90000)
      // X12: a bot's answers to its webhook, signed with the secret in webhookSecret's file
      return out(c, `${c.label} (${c.id}): ${c.scopes.join(', ') || 'reads only'}${c.projects ? `, in ${c.projects.join(', ')} only` : ''}\nits token: ${c.file} (0600: give the app this path, never the token)${c.webhookSecret ? `\nits webhook: ${c.webhook}, signed with the secret in ${c.webhookSecret} (0600; X-Laki-Signature: sha256=HMAC of "<X-Laki-Timestamp>.<body>")` : ''}\n  LAKI_CLIENT_TOKEN_FILE=${c.file} laki ls${told(c)}`)
    }
    case 'spend': {
      // where a workspace's tokens went (shared/spend.ts): input by source, output by kind, the hints; estimates
      if (!rest[0]) throw new Error('usage: laki spend <ws> [--time] [--json]')
      const r = await rpc<Spend & { tabs: number; time?: TimeSpent }>('wsSpend', { ws: rest[0], from: caller() })
      const k = (x: number) => (x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : x >= 1e3 ? `${Math.round(x / 1e3)}k` : String(x))
      const row = (share: number, what: string) => `  ${`${Math.round(share * 100)}%`.padStart(4)}  ${'█'.repeat(Math.max(1, Math.round(share * 20)))}  ${what}`
      // --time: where its turns' minutes went, by command (an older daemon: none)
      if (flags.time) {
        const t = r.time
        if (!t) throw new Error('this Laki is too old for --time: update the app')
        const secs = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${s}s`)
        const text = !t.turns
          ? `${rest[0]}: no timed turn in its claude or codex transcripts`
          : [`${rest[0]}: where its time went (${secs(t.s)} over ${t.turns} turn${t.turns === 1 ? '' : 's'}; commands run at once each count whole)`, ...t.groups.map(g => row(t.s ? g.s / t.s : 0, `${g.head} (${g.n} run${g.n === 1 ? '' : 's'}, ${secs(g.s)})`)), row(t.s ? t.rest / t.s : 0, `the rest: the model, other tools (${secs(t.rest)})`), ...(t.hint ? ['', `• ${t.hint}`] : [])].join('\n')
        return out(t, text)
      }
      const text = !r.tabs
        ? `${rest[0]}: no claude or codex transcript to read`
        : [
            `${rest[0]}: where its tokens went (estimates${r.exact ? ', totals from the transcripts' : ', by size: no usage in the transcript'}; ${r.turns} turns, ${r.tabs} tab${r.tabs === 1 ? '' : 's'})`,
            `input ${k(r.input.total)} tokens`,
            ...r.input.parts.filter(p => p.share >= 0.01).map(p => row(p.share, `${p.label}${p.kind === 'file' && p.reads ? ` (read ${p.reads}×)` : p.kind === 'command' && p.reads ? ` (${p.reads} runs, ~${p.lines} lines each)` : ''}`)),
            `output ${k(r.output.total)} tokens`,
            ...r.output.parts.map(p => row(p.share, p.kind)),
            ...(r.hints.length ? ['', ...r.hints.map(h => `• ${h}`)] : []),
          ].join('\n')
      return out(r, text)
    }
    case 'limits': {
      // --use-reset [account]: one of its resets spent (Codex's), after your yes on Laki's card
      if (flags['use-reset']) {
        const r = await rpc<{ said: string; left?: number }>('usageReset', { agent: typeof flags.agent === 'string' ? flags.agent : 'codex', account: typeof flags['use-reset'] === 'string' ? flags['use-reset'] : undefined, from: caller() }, 150000)
        return out(r, `${r.said}${r.left !== undefined ? ` · ${r.left} reset${r.left === 1 ? '' : 's'} left` : ''}`)
      }
      const list: AgentUsage[] = await rpc('limits', { agent: typeof flags.agent === 'string' ? flags.agent : undefined, from: caller() }, 30000)
      const when = (at: number) => {
        const d = new Date(at)
        return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : d.toLocaleDateString([], { weekday: 'short' })
      }
      const rows = list.map(u => [u.agent, u.name ?? '-', u.error ? `error: ${u.error}` : ''].concat(u.windows.map(w => `${w.label} ${w.used}% used${w.resets ? ` · resets ${when(w.resets)}` : ''}${w.note ? ` (${w.note})` : ''}`), u.resets ? [`${u.resets.n} reset${u.resets.n === 1 ? '' : 's'} to use${u.resets.expires ? ` (one expires ${when(u.resets.expires)})` : ''}: laki limits --use-reset${u.default ? '' : ` ${u.account}`}`] : []))
      // Laki AI's OpenRouter credits and spend, a line of its own (not in --json's list; an agent's or an older daemon's: none)
      const or: AiCredits | null = flags.agent || json ? null : await rpc('aiCredits', { from: caller() }).catch(() => null)
      const usd = (n: number) => `$${n.toFixed(2)}`
      if (or) rows.push(['openrouter', 'Laki AI', or.error ? `error: ${or.error}` : '', or.credits ? `credits ${usd(Math.max(0, or.credits.total - or.credits.used))} left of ${usd(or.credits.total)}` : '', or.key ? `this key ${usd(or.key.day)} today, ${usd(or.key.week)} this week, ${usd(or.key.month)} this month${or.key.limit !== undefined && or.key.left !== undefined ? `, ${usd(or.key.left)} of its ${usd(or.key.limit)} limit left` : ''}` : '', or.low ? 'running low' : ''])
      const wide = (i: number) => Math.max(...rows.map(r => r[i].length))
      return out(list, rows.map(r => [r[0].padEnd(wide(0)), r[1].padEnd(wide(1)), ...r.slice(2).filter(Boolean)].join('  ')).join('\n') || 'no plan limits to show')
    }
    case 'usage': {
      // the Usage page's days (meters.ts usageDays and Laki AI's calls) between two days, both counted, by agent and model
      const day = (v: unknown, name: string) => {
        if (v === undefined) return undefined
        if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error(`--${name}: a day, YYYY-MM-DD`)
        return v
      }
      const key = dayKey
      const back = daysBefore
      if (flags.today && (flags.from !== undefined || flags.to !== undefined)) throw new Error('--today, or --from and --to: not both')
      const to = day(flags.to, 'to') ?? key(new Date())
      const from = day(flags.from, 'from') ?? (flags.today ? to : back(to, 29)) // U90: --today, this Mac's day
      if (from > to) throw new Error(`--from ${from} is after --to ${to}`)
      const r = await rpc<{ keep: number; rows: { day: string; agent: string; model: string; tokens: number; cost: number; bot?: string }[]; ai?: { day: string; model: string; tokens: number; cost: number; bot?: string; plan?: true }[] }>('usageDays', { from: caller() }, 60000)
      const rows = [...r.rows, ...(r.ai ?? []).map(x => ({ ...x, agent: 'laki-ai' }))].filter(x => x.day >= from && x.day <= to)
      const by = new Map<string, { agent: string; model: string; tokens: number; cost: number }>()
      for (const x of rows) (y => ((y.tokens += x.tokens), (y.cost += x.cost)))(by.get(`${x.agent}|${x.model}`) ?? (by.set(`${x.agent}|${x.model}`, { agent: x.agent, model: x.model, tokens: 0, cost: 0 }), by.get(`${x.agent}|${x.model}`)!))
      const models = [...by.values()].sort((a, b) => b.cost - a.cost || b.tokens - a.tokens)
      const total = { tokens: models.reduce((n, m) => n + m.tokens, 0), cost: models.reduce((n, m) => n + m.cost, 0) }
      const k = (x: number) => (x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : x >= 1e3 ? `${Math.round(x / 1e3)}k` : String(x))
      const kept = back(key(new Date()), r.keep - 1)
      // Bots: each one's own asks and its workspaces' agents (a plan's asks: tokens, no dollars)
      const names = new Map(((await rpc('state', { pick: ['bots'] })).bots ?? []).map(b => [b.id, b.name]))
      const bots = [...new Set(rows.flatMap(x => (x.bot ? [x.bot] : [])))].map(id => {
        const sum = (xs: typeof rows) => ({ tokens: xs.reduce((n, x) => n + x.tokens, 0), cost: Math.round(xs.reduce((n, x) => n + x.cost, 0) * 1e4) / 1e4 })
        return { id, name: names.get(id) ?? 'a deleted bot', own: sum(rows.filter(x => x.bot === id && x.agent === 'laki-ai')), workspaces: sum(rows.filter(x => x.bot === id && x.agent !== 'laki-ai')) }
      })
      const text = [
        `${from} to ${to}: ≈ $${total.cost.toFixed(2)} · ${k(total.tokens)} tokens${from < kept ? ` (Laki keeps ${r.keep} days: from ${kept})` : ''}`,
        ...models.map(m => `  ${m.agent.padEnd(9)} ${m.model.padEnd(28)} ${k(m.tokens).padStart(6)}  ≈ $${m.cost.toFixed(2)}`),
        ...(bots.length ? ['Bots (its asks · its workspaces):', ...bots.map(b => `  ${b.name.padEnd(20)} $${b.own.cost.toFixed(2)} · $${b.workspaces.cost.toFixed(2)}  (${k(b.own.tokens + b.workspaces.tokens)} tokens)`)] : []),
      ].join('\n')
      return out({ from, to, total, models, ...(bots.length && { bots }) }, text)
    }
    case 'project': {
      const [sub, arg] = rest
      if (sub === 'add') {
        const { config: _, ...p } = await rpc('projectAdd', { path: REMOTE.test(arg ?? '') && !existsSync(arg!) ? arg : resolve(arg ?? '.') }) // host:path is the host's; config: its env
        if (p.syncedBy) console.error(`this folder is synced by ${p.syncedBy}. ${SYNC_RISK}`) // R381
        return out(p, `added ${arg ?? p.path}`) // none: the folder it runs in
      }
      if (sub === 'rm') return out(await rpc('projectRm', { id: arg }), `removed ${arg}`)
      const { projects } = await (await lazyTools()).state()
      return out(projects, projects.map(p => `${p.id}  ${p.host ? `${p.host}:` : ''}${p.path}`).join('\n'))
    }
    case 'new': {
      const none = !!flags['no-project'] // No project: a plain folder of its own (<data>/scratch/<name>), the words its prompt
      if (!rest[0] && !none) throw new Error('usage: laki new <project> [--base b | --on <workspace>] [--branch b] [--preset p] [--model m] [--effort e] [--perm mode] [--fast] [--subagents n] [--sandbox|--no-sandbox] [--template t] [--action a] [--group g] [--issue url|n] [--pr url|n] [--link url|n] [--fan claude,codex] [--no-setup] [--at when | --after-limit] [--prompt text]')
      // .: the project of the workspace this tab is in (an agent's /laki:new)
      const v = process.env.LAKI_WORKSPACE ? await rpc('state', { pick: ['workspaces'] }) : undefined
      const here = rest[0] === '.' && v?.workspaces.find(w => w.id === process.env.LAKI_WORKSPACE)?.project
      if (rest[0] === '.' && !here) throw new Error("laki new .: only in a Laki tab ($LAKI_WORKSPACE): name the project")
      const project = none ? '' : here || rest[0]
      // a group (the sidebar's heading it goes under: its template and agent too), a prompt template, an agent action
      const str = (f: string) => (flags[f] as string | undefined) || undefined // a valued flag's: always a string
      const prompt = str('prompt') === '-' ? await dashText('laki new … --prompt', 'nothing to start with: stdin is empty') : str('prompt')
      const { groupDefaults, newWsKit } = await lazyTools()
      const k = await newWsKit(rpcAny, { project, prompt: prompt || rest.slice(none ? 0 : 1).join(' ') || undefined, group: str('group'), template: str('template'), action: str('action'), pr: str('pr'), base: str('base') })
      const o = groupDefaults({
        project,
        ...(none && { noProject: true }),
        base: str('base'),
        branch: str('branch'), // a local one there already, as it is: no new branch
        on: str('on'), // stacked on that workspace's branch (stack.ts)
        preset: str('preset') || k.preset,
        cmd: str('cmd'),
        prompt: k.prompt,
        name: str('name'),
        named: flags.name ? true : undefined, // yours (an agent's laki new isn't): no agent renames it
        local: !!flags.local,
        model: str('model'),
        effort: str('effort'),
        perm: str('perm'), // its permission mode (claude's, codex's); none: its profile's
        fast: flags.fast ? true : undefined,
        subagents: subagentsFlag(flags.subagents),
        sandbox: flags.sandbox ? true : flags['no-sandbox'] ? false : undefined,
        place: k.place,
        vars: k.vars,
        issue: str('issue'),
        ...(flags['no-comments'] && { issueParts: { comments: false } }), // F105
        pr: str('pr'),
        link: str('link'), // the PR it's about (a review), not checked out: its primary
        noSetup: !!flags['no-setup'] || undefined, // a worktree without the project's setup script
        // #6: its MCP servers on (--mcp a,b) or off (--no-mcp c), skills off (--no-skill d); none said: an agent's own workspace's
        ...((m => Object.keys(m).length && { mcp: m })(Object.fromEntries([...list(flags.mcp).map(n => [n, true]), ...list(flags['no-mcp']).map(n => [n, false])]))),
        ...((l => l.length && { skillsOff: l })(list(flags['no-skill']))),
        cap: typeof flags.cap === 'string' ? flags.cap : undefined, // its spend cap: 5 ($5), 2M tokens (cap.ts)
        startAt: flags['after-limit'] ? ('limit' as const) : flags.at ? atOrThrow(flags.at) : undefined, // its agent later (the workspace now)
        caller: { ws: process.env.LAKI_WORKSPACE, tab: process.env.LAKI_TAB }, // an agent's (its tab, or typed in a shell: the daemon's agentCaller): the prompt's PRs are only related; yours in a shell aren't
      }, k.group) // the group's where, base, model, effort and mode under what's typed
      const line = (ws: Workspace) => `${ws.id}  ${ws.path}  (${ws.branch ? `branch ${ws.branch}` : 'folder'}, PORT ${ws.port})`
      if (tabs.length && o.startAt !== undefined) throw new Error('--tab starts its tabs now: not with --at or --after-limit (add them with laki tab once it starts)')
      // a race: the same prompt to each preset, a worktree each
      if (flags.race && !flags.fan) flags.fan = flags.race // U9: --race is --fan
      if (flags.fan) {
        if (tabs.length) throw new Error('--tab: one workspace at a time, not with --fan')
        const presets = String(flags.fan).split(',').map(p => p.trim()).filter(Boolean)
        const made: Workspace[] = await rpc('wsFan', { ...o, model: str('model'), effort: str('effort'), perm: str('perm'), presets }, MAKE_MS * Math.max(1, presets.length)) // the group's model, effort and mode are its agent's: each one's own here
        return out(made, made.map(line).join('\n'))
      }
      // --tab: an agent or profile (agent:model) starts there with no prompt (laki send gives it one), anything else
      // is a command in a terminal tab (an agent's: the user allows it in the app first)
      const known = tabs.length ? new Set(['shell', ...AGENTS, ...((await rpc('state', { pick: ['settings'] })).settings?.presets ?? []).map(p => p.name)]) : new Set<string>()
      const specs = tabs.map(t => t.trim()).filter(Boolean)
      // a profile's whole name first (it may have spaces), then <agent or profile>:<model>
      const tabOf = (t: string) => (who => (known.has(t) ? { preset: t } : known.has(who) ? { preset: who, model: t.slice(who.length + 1) || undefined } : { cmd: t }))(t.split(':')[0])
      const ws: Workspace = await rpc('wsNew', o, MAKE_MS) // its submodules' checkout may take minutes (submodules.ts)
      if (ws.forkHeld) console.error(`${ws.id}: ${ws.forkHeld}'s, ${FORK_HELD}`)
      const more: { name: string; id: string }[] = []
      const bad: string[] = []
      for (const t of specs) await rpc('tabNew', { ws: ws.id, ...tabOf(t), caller: o.caller }, 150000).then(x => more.push(x), e => bad.push(`--tab ${t}: ${(e as Error).message}`))
      if (bad.length) (process.exitCode = 1), console.error(bad.join('\n'))
      return specs.length ? out({ ...ws, tabs: more }, [line(ws), ...more.map(x => `  + ${x.name} (${x.id})`)].join('\n')) : out(ws, line(ws))
    }
    case 'browser': {
      // laki browser [ws] <op> …: open, screenshot, click, fill, text, hover, press, scroll, select, check, drag, back,
      // forward, reload, tabs; in a tab, its workspace
      if (rest[0] === 'import') {
        // #2: another browser's sign-ins into Laki's Browsers and the Preview; the app's window asks you first
        const list = (v: unknown) => (typeof v === 'string' ? v.split(',').map(s => s.trim()).filter(Boolean) : undefined)
        if (typeof flags.from !== 'string') throw new Error('usage: laki browser import --from chrome|arc|brave|edge|safari|firefox [--profile <name>] [--sites a.com,b.com] [--to browser|preview|both]')
        const r = await rpc('browserImport', { browser: flags.from, profile: typeof flags.profile === 'string' ? flags.profile : undefined, sites: list(flags.sites), to: typeof flags.to === 'string' ? flags.to : undefined }, 310000)
        return out(r, `${r.cookies} cookies from ${r.sites} sites${r.google ? ' · Google sign-ins skipped' : ''}${r.failed ? ` · ${r.failed} failed` : ''}`)
      }
      const ops = ['open', 'screenshot', 'click', 'fill', 'text', 'hover', 'press', 'scroll', 'select', 'check', 'drag', 'back', 'forward', 'reload', 'tabs', 'viewport', 'console', 'network', 'upload', 'snapshot', 'wait', 'mock', 'measure', 'emulate']
      const [ws, op, ...more] = [...ops, 'batch'].includes(rest[0]) && process.env.LAKI_WORKSPACE ? [process.env.LAKI_WORKSPACE, ...rest] : rest
      if (!ws || ![...ops, 'batch'].includes(op)) throw new Error(`usage: laki browser [ws] ${ops.join(' | ')} | batch … [--expect-url <url|/path>] (laki help browser)`)
      // an op's words and flags as browse takes them (a line of batch's has its own)
      const stepOf = (op: string, more: string[], f: Record<string, unknown>) => {
        const by = typeof f.by === 'string' ? Number(f.by) : undefined
        if (by !== undefined && !Number.isFinite(by)) throw new Error('laki browser scroll --by: a number of pixels (negative goes up)')
        const ref = typeof f.ref === 'string' ? f.ref : undefined // A6: --ref e13, the element instead of its selector
        const el = ref !== undefined ? { ref } : undefined
        const p =
          op === 'open' ? { url: more[0] }
          : op === 'click' || op === 'hover' || op === 'check' ? { ...(el ?? { selector: more.join(' ') }), ...(op === 'check' && !!f.off && { off: true }) }
          : op === 'fill' || op === 'select' ? (el ? { ...el, text: more.join(' ') } : { selector: more[0], text: more.slice(1).join(' ') })
          : op === 'press' ? { key: more.join(' ') }
          : op === 'viewport' ? { text: more.join(' ') }
          : op === 'screenshot' ? { ...(el ?? { selector: more.join(' ') || undefined }), ...(f.full === true && { full: true }) } // F54
          : op === 'emulate' ? { text: typeof f.theme === 'string' ? f.theme : more[0] }
          : op === 'drag' ? (el ? { ...el, to: more[0] } : { selector: more[0], to: more[1] })
          : op === 'upload' ? { selector: more[0], files: more.slice(1).map(f => resolve(f)) } // from where you are (the daemon checks they're the workspace's)
          : op === 'scroll' ? { ...(el ?? { selector: more.join(' ') || undefined }), px: by, edge: typeof f.to === 'string' ? f.to : undefined }
          : op === 'console' || op === 'network' ? { keep: f.keep === true || undefined, ...(op === 'network' && { failed: f.failed === true || undefined, n: f.id === undefined ? undefined : Number(String(f.id).replace(/^#/, '')) }) }
          : op === 'tabs' ? { act: more[0] ?? 'list', ...(more[0] === 'new' ? { url: more[1] } : more[1] !== undefined && { n: Number(more[1]) }) }
          : op === 'wait' ? { ...(el ?? { selector: more.join(' ') || undefined }), text: typeof f.text === 'string' ? f.text : undefined, url: typeof f.url === 'string' ? f.url : undefined, n: typeof f.for === 'string' ? Number(f.for) : undefined } // A71
          : op === 'mock' ? (f.clear === true ? { act: 'clear' } : { url: more[0], n: typeof f.status === 'string' ? Number(f.status) : undefined, text: typeof f.body === 'string' ? f.body : undefined })
          : {}
        return { op, ...p, expect: typeof f['expect-url'] === 'string' ? f['expect-url'] : undefined, ...(f.leave === true && { leave: true }) } // refused, nothing done, when the page isn't that; leave: past a page's stay
      }
      if (op === 'batch') {
        // a step a line from stdin, as its op's command after `laki browser` (words in "…" or '…'; # a comment)
        if (process.stdin.isTTY) throw new Error("laki browser batch: its steps on stdin, a line each: laki browser batch <<'EOF' … EOF")
        const raw = await stdinText()
        // A7: a flow file (Record in Take over: JSON, shared/browserRecord.ts), its secrets from $LAKI_SECRET_<KIND>
        const steps = /^\s*[[{]/.test(raw) ? (flowSteps(raw, ops, k => process.env[`LAKI_SECRET_${k.toUpperCase()}`]) as ReturnType<typeof stepOf>[]) : raw.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).map((l, i) => {
          const words = [...l.matchAll(/"((?:\\.|[^"\\])*)"|'([^']*)'|(\S+)/g)].map(m => (m[1] !== undefined ? m[1].replace(/\\(.)/g, '$1') : (m[2] ?? m[3])))
          const f: Record<string, unknown> = {}
          const plain: string[] = []
          for (let j = 0; j < words.length; j++) if (/^--(off|keep|failed|leave|clear|full)$/.test(words[j])) f[words[j].slice(2)] = true; else if (/^--(expect-url|to|by|id|ref|text|url|for|status|body|theme)$/.test(words[j])) f[words[j].slice(2)] = words[++j] ?? ''; else plain.push(words[j])
          if (!ops.includes(plain[0])) throw new Error(`laki browser batch: step ${i + 1}: ${plain[0]} is no op (${ops.join(', ')})`)
          return stepOf(plain[0], plain.slice(1), f)
        })
        const { browseSteps, stepsSay } = await lazyTools()
        const r = await browseSteps(p => rpc('browse', p, 110000), ws, steps)
        out(r, stepsSay(r))
        return r.failed && process.exit(1)
      }
      const r = await rpc('browse', { ws, ...stepOf(op, more, flags) }, 110000)
      if (op === 'wait' && r.timedOut) process.exitCode = 1 // F49: a script's && stops on it
      const tabsSay = (t: { n: number; url: string; title: string; current?: boolean }[]) => t.map(x => `${x.current ? '*' : ' '} ${x.n}  ${x.url || '(blank)'}${x.title ? `  ${x.title}` : ''}`).join('\n')
      const measured = (m: { overflow: { el: string; scroll: number; client: number }[]; offscreen: { el: string; right: number }[]; small: { el: string; w: number; h: number }[]; total: number }) => [...(m.overflow ?? []).map(x => `overflows  ${x.el} (${x.scroll} in ${x.client} px)`), ...(m.offscreen ?? []).map(x => `off screen ${x.el} (to ${x.right} px)`), ...(m.small ?? []).map(x => `small tap  ${x.el} (${x.w}×${x.h})`)].join('\n') || 'nothing overflows, no tap target under 24 px'
      return out(r, op === 'text' ? r.text : op === 'snapshot' ? r.snapshot : op === 'measure' ? measured(r) : op === 'mock' ? ((r.mocks ?? []).join('\n') || 'no mocks') : op === 'wait' ? (r.matched ? `${r.matched} (${(r.ms / 1000).toFixed(1)} s)` : (r.timedOut ?? '')) : op === 'screenshot' ? r.path + (r.cut ? `\n(cut at ${r.size}: the page is ${r.cut} px tall)` : '') : op === 'emulate' ? `theme: ${r.theme}` : op === 'tabs' ? tabsSay(r.tabs) : op === 'console' || op === 'network' ? logSays(op, r) : browseSays(r)) // what it caused: read it before a screenshot
    }
    case 'canvas': {
      // laki canvas [ws] put <name> [file] | read [name] | rm <name>… | shot <name> | keep <name> | export: a canvas of
      // HTML frames at real sizes (daemon/canvas.ts, the side panel's Canvas tab); in a tab, its workspace
      const ops = ['put', 'read', 'rm', 'shot', 'keep', 'export', 'comments']
      const [ws, op, ...more] = ops.includes(rest[0]) && process.env.LAKI_WORKSPACE ? [process.env.LAKI_WORKSPACE, ...rest] : rest
      if (!ws || !ops.includes(op)) throw new Error(`usage: laki canvas [ws] ${ops.join(' | ')} (laki help canvas)`)
      if (op === 'comments') { // F48: the user's numbered pins on its frames
        const r = await rpc('canvasComments', { ws })
        return out(r, r.comments.map(c => `${c.n}. ${c.frame} at ${c.x},${c.y}: ${c.text}`).join('\n') || '(no comments on the canvas)')
      }
      if (op === 'put') {
        const [name, file] = more
        if (!name) throw new Error('laki canvas put <name> [file]: its HTML from the file, or stdin')
        const path = typeof flags.path === 'string' ? flags.path : undefined // F50: a route of the dev server, no page
        if (path !== undefined && file) throw new Error('laki canvas put <name> --path /route: a live route, no file')
        if (path === undefined && (!file || file === '-') && process.stdin.isTTY) throw new Error("laki canvas put <name> < page.html: its HTML from a file or stdin")
        const html = path !== undefined ? undefined : file && file !== '-' ? readFileSync(resolve(file), 'utf8') : await stdinText()
        const mine = edgeArgs.map(e => (([from, to, ...label]) => {
          if (!from || !to) throw new Error(`--edge ${e}: from:to[:label], two frames' names`)
          return { from, to, ...(label.length && { label: label.join(':') }) }
        })(e.split(':')))
        // the arrows it had stay; one between the same two frames is replaced
        const edges = mine.length ? [...((await rpc('canvasRead', { ws })).edges ?? []).filter(x => !mine.some(m => m.from === x.from && m.to === x.to)), ...mine] : undefined
        const at = typeof flags.at === 'string' ? flags.at.split(',').map(Number) : undefined
        if (at && (at.length !== 2 || at.some(n => !Number.isFinite(n)))) throw new Error('--at x,y: where on the canvas, in pixels')
        const size = typeof flags.size === 'string' ? flags.size : undefined
        const r = await rpc('canvasPut', { ws, frames: [{ name, ...(path !== undefined ? { path } : { html }), size, title: typeof flags.title === 'string' ? flags.title : undefined, ...(at && { x: at[0], y: at[1] }) }], ...(edges && { edges }) })
        const f = r.frames.find(x => x.name === name.replace(/\.html?$/i, ''))
        return out(r, f ? `${f.name}: ${f.w}×${f.h} at ${f.x},${f.y} (${r.frames.length} on the canvas)` : 'put')
      }
      if (op === 'read') {
        const r = await rpc('canvasRead', { ws, name: more[0] })
        return out(r, more[0] ? ('html' in r ? r.html : `${more[0]}: a live route, ${r.frames.find(f => f.name === more[0])?.path}`) : r.frames.map(f => `${f.name}  ${f.w}×${f.h}  at ${f.x},${f.y}${f.path ? `  live ${f.path}` : ''}${f.title ? `  ${f.title}` : ''}`).join('\n') || '(no frames yet: laki canvas put)')
      }
      if (op === 'rm') {
        const r = await rpc('canvasRm', { ws, names: more })
        return out(r, `removed ${r.removed.join(', ')}`)
      }
      if (op === 'shot') {
        const r = await rpc('canvasShot', { ws, name: more[0] }, 150000)
        return out(r, `${r.path}${r.overflow ? `\noverflow: its page goes ${r.overflow}px past the frame's bottom (${r.w}×${r.h})` : ''}`)
      }
      if (op === 'keep') {
        const r = await rpc('canvasKeep', { ws, name: more[0] })
        return out(r, `kept as ${r.path} in its Artifacts`)
      }
      const r = await rpc('canvasExport', { ws })
      return out(r, `${r.path} in its Artifacts: ${r.frames} frames`)
    }
    case 'trash': {
      // F83: deleted workspaces whose files or commits Laki kept: the list, or one back (Delete forever: the window's alone)
      const [sub = 'ls', ref] = rest
      if (sub !== 'ls' && sub !== 'restore') unknown('trash', sub)
      const l = await rpc<WsTrashed[]>('wsTrashList', { from: caller() })
      if (sub === 'ls') {
        const v = await rpc('state', { pick: ['projects', 'settings'] })
        const days = v.settings.wsTrashDays ?? WS_TRASH_DAYS
        const left = (r: WsTrashed) => Math.max(0, Math.ceil(days - (Date.now() - r.deletedAt) / 86400e3))
        return out(l, l.length ? l.map(r => `${r.id.padEnd(24)}  ${(r.name ?? r.branch).padEnd(24)}  ${(v.projects.find(p => p.id === r.project)?.name ?? r.project).padEnd(16)}  ${trashKept(r)}, deleted ${new Date(r.deletedAt).toLocaleString()}, ${left(r)} day${left(r) === 1 ? '' : 's'} left`).join('\n') : 'No deleted workspaces')
      }
      if (!ref) throw new Error('usage: laki trash restore <id|name> (laki trash lists them)')
      const named = l.some(r => r.id === ref) ? l.filter(r => r.id === ref) : l.filter(r => r.name === ref)
      if (named.length !== 1) throw new Error(named.length ? `${named.length} deleted workspaces are named ${ref}: ${named.map(r => r.id).join(', ')}` : `no deleted workspace ${ref}: laki trash lists them`)
      const w = await rpc<{ id: string; path: string }>('wsTrashRestore', { id: named[0].id, from: caller() }, 120000)
      return out(w, `${w.id}  ${w.path}`)
    }
    case 'rm':
    case 'archive':
    case 'restore':
      if (cmd === 'restore' && flags.work) { // R189: a restored backup's work: into each repository, then one as a workspace
        if (rest[0]) {
          const w = await rpc<{ id: string; branch: string; path: string }>('workStart', { id: rest[0], from: caller() }, 600_000)
          return out(w, `${w.id} on ${w.branch}: ${w.path}`)
        }
        type Ask = { set: number; name: string; path?: string; projects: { id: string; name: string; path: string }[] }
        const back = (to?: Record<string, string>) => rpc<{ entries: { id: string; project: string; name: string; kind: string; branch?: string }[]; failed: string[]; ask?: Ask[] }>('workRestore', { ...(to && { to }), from: caller() }, 3600_000)
        // R260: --to <set>=<project>, commas between two: which clone each set goes to
        const pairs = typeof flags.to === 'string' ? flags.to.split(',').map(x => [x.slice(0, x.indexOf('=')).trim(), x.slice(x.indexOf('=') + 1).trim()]) : []
        if (flags.to !== undefined && (!pairs.length || pairs.some(([n, v]) => !/^\d+$/.test(n) || !v))) throw new Error('--to <set>=<project>: laki restore --work --to 1=web')
        let r = await back(pairs.length ? Object.fromEntries(pairs.map(([n, v]) => [n, v.startsWith('.') || v.startsWith('~') ? resolve(v.replace(/^~(?=\/|$)/, homedir())) : v])) : undefined)
        if (r.ask && !json && process.stdin.isTTY && process.stdout.isTTY) {
          const rl = (await import('node:readline')).createInterface({ input: process.stdin, output: process.stdout })
          const to: Record<string, string> = {}
          for (const a of r.ask) {
            console.log(`${a.name}${a.path ? ` (it was in ${a.path})` : ''} fits ${a.projects.length} projects here:\n${a.projects.map((x, n) => `  ${n + 1}. ${x.name}  ${x.path}`).join('\n')}`)
            const x = a.projects[Number(await new Promise<string>(ok => rl.question('Which one? (a number, or Enter to leave it) ', ok))) - 1]
            if (x) to[a.set] = x.id
          }
          rl.close()
          if (Object.keys(to).length) r = await back(to)
        }
        const what: Record<string, string> = { files: 'uncommitted files', branch: 'commits', archived: "an archived workspace's files", trash: "a deleted workspace's files", head: 'last commit, on no branch', unrestored: "files a Restore couldn't put back" }
        return out(r, [...r.entries.map(e => `${e.id.padEnd(5)} ${e.project}  ${e.name}: ${what[e.kind] ?? 'commits'}${e.branch ? ` (${e.branch})` : ''}`), ...r.failed.map(x => `Not brought back: ${x}`), ...(r.ask ?? []).map(a => `${a.name}${a.path ? ` (it was in ${a.path})` : ''} fits ${a.projects.length} projects: laki restore --work --to ${a.set}=<one of ${a.projects.map(x => `${x.name}: ${x.path}`).join(', ')}>`), r.entries.length ? 'No branch here moved. laki restore --work <number> makes a workspace of one.' : r.ask || r.failed.length ? '' : 'No work in it.'].filter(Boolean).join('\n'))
      }
      const before = cmd === 'restore' && /^before-/.test(rest[0] ?? '') && (await rpc<{ name: string }[]>('beforeCopies', { from: caller() })).some(c => c.name === rest[0]) // R188: a copy made before an update
      if (cmd === 'restore' && rest[0] && (before || /\.(tgz|tar\.gz)$/.test(rest[0]) || gzipped(rest[0]))) {
        // a backup (laki backup's), not an archived workspace
        type Row = { what: string; now: number; backup: number }
        const r = await rpc<{ dryRun?: boolean; manifest: { laki: string; made: number }; rows: Row[]; dropped: number; aside: string }>('dataRestore', { file: before ? rest[0] : resolve(rest[0]), dryRun: !!flags['dry-run'], force: !!flags.force, from: caller() }, 3600_000).finally(reading(before ? undefined : resolve(rest[0]))) // R256: as laki backup's: a big archive takes minutes
        const rows = r.rows.map(x => `  ${x.what.padEnd(14)} ${String(x.now).padStart(5)} → ${x.backup}${x.now === x.backup ? '' : ' *'}`).join('\n')
        const head = `Backup made by Laki ${r.manifest.laki} on ${new Date(r.manifest.made).toLocaleString()}; here now → in the backup:\n${rows}${r.dropped ? `\n  ${r.dropped} link${r.dropped === 1 ? '' : 's'} in it left out` : ''}`
        return out(r, r.dryRun ? `${head}\n\nNothing changed. laki restore ${rest[0]} puts it back (what's here goes to ${r.aside})` : `${head}\n\nRestored: Laki restarts now. What was here is in ${r.aside}`)
      }
    // falls through: an archived workspace
    case 'fork': {
      const m = ({ rm: 'wsRm', archive: 'wsArchive', restore: 'wsRestore', fork: 'wsFork' } as const)[cmd as 'rm' | 'archive' | 'restore' | 'fork']
      // archive: the extensions' gates run first (by you, or the agent whose tab this is); --force past them, yours only
      // R1: rm and archive take the worktree: with work only there (uncommitted paths; rm: commits on no remote too) they
      // say so and stop; --force does it (yours only: an agent's archive is refused, its rm asks you). R145: rm's submodule
      // changes and ignored files too, what Archive kept of an archived one, and a worktree it couldn't look in
      if (cmd === 'rm' && !flags.force) {
        // it couldn't look: said, nothing deleted; an agent's of another workspace (not its to read): wsRm's question to you names what goes
        const n = await rpc('wsPeek', { id: rest[0] }).catch(e => (/^an agent can read its own/.test(String(e?.message)) ? undefined : Promise.reject(e)))
        const { loseWords, trashLoses } = await lazyTools()
        const lost = n ? loseWords(n, true) : []
        if (n && lost.length) {
          out(n, [`Not deleted: ${lost.join(', ')} would go with it.`, trashLoses(n), `laki rm ${rest[0]} --force deletes it anyway${n.unseen && !n.noTrash ? ", unless git can't keep its work in the trash: then delete it in Laki's window" : ''}`].filter(Boolean).join('\n'))
          return void (process.exitCode = 1) // not exit(): a long list (--json, piped) would be cut at 64 KB
        }
      }
      if (flags['keep-artifacts'] && flags['delete-artifacts']) throw new Error('--keep-artifacts or --delete-artifacts, not both')
      const r = await rpc<{ trashed?: boolean; held?: GateHeld[]; dirty?: number; ignored?: string[]; subs?: string[]; id?: string; path?: string; detached?: { branch: string; commits: number }; left?: string } | undefined>(m, { id: rest[0], ...(cmd === 'archive' && { ifClean: !flags.force, force: !!flags.force, from: caller() }), ...(cmd === 'rm' && { from: caller(), ...(flags['delete-artifacts'] && { dropArtifacts: true }) }) }, cmd === 'archive' ? GATED_MS : 120000).catch(async (e: Error) => {
        // F83: not archived, deleted: the command that brings it back
        const x = cmd === 'restore' && /^no workspace /.test(e.message) ? (await rpc<WsTrashed[]>('wsTrashList', { from: caller() }).catch(() => [])).find(y => y.id === rest[0] || y.name === rest[0]) : undefined
        throw x ? new Error(`${rest[0]} was deleted, not archived: laki trash restore ${x.id} brings it back`) : e
      }) // C5: rm keeps its artifacts (--keep-artifacts, the default) unless --delete-artifacts
      if (r?.held) held('archive', { held: r.held })
      if (r?.trashed) {
        // F83: what it kept, and the way back (an agent's: the user's to bring back)
        const l = await rpc<WsTrashed[]>('wsTrashList', { from: caller() }).catch(() => [])
        const x = l.find(y => y.id === rest[0]) ?? l.find(y => y.name === rest[0])
        if (r.left) console.error(`${r.left} couldn't be removed whole: what's left is there, remove it yourself`)
        return out(r, x ? `Deleted. Kept: ${trashKept(x)}. laki trash restore ${x.id} brings it back` : 'Deleted. Its files and commits are kept in Settings › Resources › Deleted workspaces')
      }
      if (cmd === 'archive' && r?.dirty) {
        out(r, `Not archived: ${r.dirty} uncommitted path${r.dirty === 1 ? '' : 's'}${r.ignored?.length ? ` (ignored files of its own: ${r.ignored.slice(0, 5).join(', ')})` : ''}${r.subs?.length ? ` (submodules with work not committed or pushed: ${r.subs.join(', ')})` : ''}.\nCommit them first${r.subs?.length ? " (a submodule's: commit and push it there)" : ''}, or laki archive ${rest[0]} --force (you, not an agent): Restore brings uncommitted files back, not ignored ones or a submodule's work`)
        process.exit(1)
      }
      if (r?.left) console.error(`${r.left} couldn't be removed whole: what's left is there, remove it yourself`)
      return out(r ?? { ok: true }, r?.id ? `${r.id}  ${r.path}` : r?.detached ? `ok: ${r.detached.commits} commit${r.detached.commits === 1 ? '' : 's'} on no branch kept on ${r.detached.branch}` : 'ok')
    }
    case 'restack': {
      // a workspace whose parent's PR merged, onto that base; --all: the ones stacked on it too, in order, to the first conflict
      const p = { ws: rest[0], from: caller() }
      const line = (m: { ws: string; base: string; pushed?: boolean; held?: string }) => `${m.ws} onto ${m.base.replace(/^origin\//, '')}${m.pushed ? ', pushed' : m.held ? `, ${m.held}` : ''}`
      if (!flags.all) {
        const r = await rpc('wsRestack', p, 300000)
        return out(r, 'toAgent' in r ? 'It conflicts: sent to its agent' : line({ ws: rest[0], ...r }))
      }
      const r = await rpc('stackMove', p, 300000)
      const s = r.stopped
      out(r, [...r.moved.map(line), ...(s ? [`${s.ws}: ${'toAgent' in s ? 'it conflicts, sent to its agent' : s.why}; the ones above it stay where they are`] : [])].join('\n'))
      if (s) process.exit(1)
      return
    }
    case 'memory': {
      // a project's memory: laki memory [ls] [<project>|.] | add <project>|. <text…> [--mine] | rm <project>|. <id>
      // `.` is the tab's own project; add is an agent's (auto-memory) unless --mine
      const [a, b, ...words] = rest
      const sub = ['ls', 'add', 'rm'].includes(a) ? a : 'ls'
      const ref = sub === 'ls' && a !== 'ls' ? a : b
      const v = await rpc('state', { pick: ['projects', 'workspaces'] })
      const project = !ref || ref === '.' ? v.workspaces.find(w => w.id === process.env.LAKI_WORKSPACE)?.project : ref
      if (!project) throw new Error(ref === '.' ? `laki memory ${sub} .: only in a Laki tab ($LAKI_WORKSPACE): name the project` : `which project? laki memory ${sub === 'ls' ? '' : `${sub} `}<project>…`)
      if (sub === 'add') {
        const text = words.join(' ')
        if (!text.trim()) throw new Error('usage: laki memory add <project>|. "<what to remember>" [--mine]')
        const m = await rpc('memoryAdd', { project, text, auto: !flags.mine, tab: process.env.LAKI_TAB })
        return out(m, `remembered (${m.id})`)
      }
      if (sub === 'rm') {
        if (!words[0]) throw new Error('usage: laki memory rm <project>|. <id>')
        return out(await rpc('memoryRm', { project, id: words[0], tab: process.env.LAKI_TAB }), `forgot ${words[0]}`)
      }
      const p = v.projects.find(x => x.id === project || x.name === project)
      if (!p) throw new Error(`no project ${project}`)
      const mem = p.memory ?? []
      const line = (m: Memory) => `${m.id}  ${new Date(m.at).toISOString().slice(0, 10)}  ${m.text.replace(/\s*\n\s*/g, ' ')}`
      return out(mem, [`${p.name}: yours`, ...mem.filter(m => !m.auto).map(line), '', 'learned by agents', ...mem.filter(m => m.auto).map(line)].join('\n'))
    }
    case 'spec': {
      // laki spec done|undo <n|text> [--ws <ws>] [--spec <id>]: an item of the Spec sent last to this workspace (the tab
      // bar's, briefs.ts) ticked or not; its number or the start of its text
      const [verb, ...item] = rest
      if ((verb !== 'done' && verb !== 'undo') || !item.length) throw new Error('usage: laki spec done|undo <n|text>')
      const ws = (typeof flags.ws === 'string' && flags.ws) || process.env.LAKI_WORKSPACE
      const r = await rpc('briefCheck', { ...(ws && { ws }), ...(typeof flags.spec === 'string' && { id: flags.spec }), item: item.join(' '), done: verb === 'done', from: caller() }, 660_000) // A37: its check may run for minutes
      if (r.ran && !r.ran.ok) process.exitCode = 1
      if (r.ran) return out(r, (await lazyTools()).specRan({ ...r, ran: r.ran }))
      return out(r, `${r.item}: ${verb === 'done' ? 'done' : 'not done'} (${r.done}/${r.total})`)
    }
    case 'plan':
    case 'plans': {
      // specs and brainstorms (the laki-specs skill's): laki plan [ls] [<project>|.] | read <project>|. <kind> <slug> [file]
      // | new <project>|. <kind> "<title>" [text|-] | write <project>|. <kind> <slug> <file> [text|-] | edit <project>|. <kind> <slug> <find> <replace>; `.` the tab's project
      const [a, ...more] = rest
      const sub = ['ls', 'read', 'new', 'write', 'edit'].includes(a) ? a : 'ls'
      const args = (x => (typeof flags.bot === 'string' ? [`bot:${flags.bot}`, ...x] : x))(sub === 'ls' && a !== 'ls' ? rest : more) // --bot <name>: its own pages, in place of a project
      const v = await rpc('state', { pick: ['bots', 'projects', 'workspaces'] })
      const proj = (ref?: string) => {
        if (ref?.startsWith('bot:')) return (n => `bot:${(v.bots ?? []).find(b => b.id === n || b.name.toLowerCase() === n.toLowerCase())?.id ?? n}`)(ref.slice(4))
        const id = !ref || ref === '.' ? v.workspaces.find(w => w.id === process.env.LAKI_WORKSPACE)?.project : (v.projects.find(x => x.id === ref || x.name === ref)?.id ?? ref)
        if (!id) throw new Error(`which project? laki plan ${sub} <project>|. … (\`.\`: only in a Laki tab)`)
        return id
      }
      const kindOf = (k?: string) => (k === 'spec' || k === 'brainstorm' ? k : (() => { throw new Error(`kind: spec or brainstorm, not ${k ?? 'none'}`) })())
      const body = async (t?: string) => (t === '-' ? (process.stdin.isTTY ? (() => { throw new Error('the text on stdin: … - < file, or as an argument') })() : await stdinText()) : (t ?? ''))
      if (sub === 'ls') {
        const list: Plan[] = await rpc('planList', args[0] ? { project: proj(args[0]) } : {})
        return out(list, list.map(x => `${x.project}  ${x.kind.padEnd(10)}  ${x.slug}  ${x.title}  ${x.path}`).join('\n') || 'none yet')
      }
      if (sub === 'read') {
        const [ref, k, slug, file] = args
        if (!slug) throw new Error('usage: laki plan read <project>|. <spec|brainstorm> <slug> [file]')
        const o = { project: proj(ref), kind: kindOf(k), slug }
        if (file) return (f => out(f, f.text ?? `${file}: not text (${f.size} bytes)`))(await rpc<{ size: number; text?: string }>('planFile', { ...o, path: file }))
        const g = await rpc<{ plan: Plan; markdown: string; files: { path: string }[] }>('planGet', o)
        return out(g, `${g.plan.path}\n\n${g.markdown}${g.files?.length ? `\nFiles: ${g.files.map(f => f.path).join(', ')}` : ''}`)
      }
      if (sub === 'new') {
        const [ref, k, title, text] = args
        if (!title) throw new Error('usage: laki plan new <project>|. <spec|brainstorm> "<title>" [text|-]')
        const pl: Plan = await rpc('planNew', { project: proj(ref), kind: kindOf(k), title, text: await body(text) })
        return out(pl, `${pl.kind} ${pl.slug}: ${pl.path}`)
      }
      if (sub === 'edit') {
        // one exact replacement in the spec itself (a step ticked), or its whole body from stdin
        const [ref, k, slug, find, replace] = args
        if (!find) throw new Error('usage: laki plan edit <project>|. <spec|brainstorm> <slug> "<find>" "<replace>" | - (the whole body on stdin)')
        const r = await rpc<{ changed: boolean }>('planEdit', { project: proj(ref), kind: kindOf(k), slug, ...(find === '-' ? { text: await body('-') } : { edits: [{ find, replace: replace ?? '' }] }) })
        return out(r, r.changed ? `changed ${slug}` : 'nothing to change')
      }
      const [ref, k, slug, file, text] = args
      if (!file) throw new Error('usage: laki plan write <project>|. <spec|brainstorm> <slug> <file> [text|-]')
      return out(await rpc('planWrite', { project: proj(ref), kind: kindOf(k), slug, path: file, text: await body(text ?? '-') }), `wrote ${file}`)
    }
    case 'remind':
    case 'reminders': {
      // the calendar's follow-ups: laki remind <when> <text…> [--ws <id>|.] | laki reminders [rm|done <id>]
      if (cmd === 'reminders') {
        const [sub, id] = rest
        if (sub === 'rm' || sub === 'done') {
          if (!id) throw new Error(`usage: laki reminders ${sub} <id>`)
          return out(sub === 'rm' ? await rpc('reminderRm', { id }) : await rpc('reminderSet', { id, done: true }), sub === 'rm' ? `removed ${id}` : `done ${id}`)
        }
        const v = await rpc('state', { pick: ['reminders'] })
        if (!v.reminders) throw new Error('Calendar is off: Settings › General › Pages')
        return out(v.reminders, v.reminders.map(r => `${r.id}  ${new Date(r.at).toLocaleString()}  ${r.done ? '✓ ' : ''}${r.text.replace(/\s*\n\s*/g, ' ')}${r.every ? `  (${r.every})` : ''}${r.important ? '  (important)' : ''}`).join('\n') || 'no reminders')
      }
      const [when, ...words] = rest
      if (!when || !words.length) throw new Error('usage: laki remind "<when: in 2h, tomorrow at 9am, 2026-10-20 14:30, every weekday at 9am>" <text…> [--ws <id>|.] [--important]')
      if (flags.ws === '.' && !process.env.LAKI_WORKSPACE) throw new Error('--ws .: only in a workspace\'s tab (or give its id)')
      const ws = flags.ws === '.' ? process.env.LAKI_WORKSPACE : (flags.ws as string | undefined)
      const r = await rpc('reminderAdd', { at: when, text: words.join(' '), ws, tab: process.env.LAKI_TAB, ...(!process.env.LAKI_TAB && { by: 'the CLI' }), ...(flags.important && { important: true }) })
      return out(r, `reminder ${r.id} at ${new Date(r.at).toLocaleString()}${r.every ? `, then ${r.every}` : ''}${r.important ? ', as a card on screen' : ''}`)
    }
    case 'suggest': {
      // #5: laki suggest "<title>" --prompt "…" [--why "…"] | --withdraw <id>: a task noticed outside this one, a card in
      // Laki the user starts, edits or dismisses (nothing starts without them)
      const from = process.env.LAKI_WORKSPACE
      if (typeof flags.withdraw === 'string') {
        const r = await rpc('suggest', { withdraw: flags.withdraw, ws: flags.ws ?? from })
        return out(r, `withdrawn: ${r.withdrawn}`)
      }
      const r = await rpc('suggest', { title: rest.join(' '), prompt: flags.prompt, why: flags.why, ws: flags.ws ?? from })
      return out(r, r.again ? `suggested already (${r.id}): the card is there` : `suggested (${r.id}): a card in Laki; the user starts it, edits it or dismisses it`)
    }
    case 'show': {
      // laki show "<text>" [--open <folder|file|url>…] [--title t]: a card under this tab in Laki, its buttons opening
      // each (a path: absolute, from here)
      const tab = process.env.LAKI_TAB
      if (flags.close && !flags.id) throw new Error('laki show --close: which window? --id <id>, as laki show --json said')
      if (views.length || choices.length || flags.form || flags.id) {
        // F34: --view opens them in Laki's window now (a path from here, or words of a name), --compare two pictures,
        // --form <file.json> a form (A45), --choice buttons; those wait, and the answer is printed
        if (opens.length) throw new Error('laki show: --open (buttons on a card) or --view (open now), not both')
        const here = views.map(v => (p => (existsSync(p) ? p : v))(resolve(v.replace(/^~(?=\/|$)/, process.env.HOME ?? '~'))))
        const form = typeof flags.form === 'string' ? readFileSync(flags.form, 'utf8').trim() : undefined // the daemon reads it, and says what's wrong with it
        type Shown = { id?: string; shown?: boolean; ask?: string; candidates?: { file: string; at: string }[]; choice?: string; values?: object; value?: unknown; closed?: boolean }
        const r: Shown = await rpc('popupShow', { ...(flags.id ? { id: flags.id, ...(flags.close && { close: true }), ...(here.length && { files: here }), ...(choices.length && { choices }) } : { files: here, choices }), title: flags.title, body: rest.join(' ') || undefined, ...(flags.compare && { compare: true }), ...(flags.popover && { mode: 'popover' }), ...(form && { form }), from: caller() }, ALERT_WAIT + 30_000)
        if (r.candidates) throw new Error(`${r.ask}:\n${r.candidates.map(c => `  ${c.file}  ${c.at}`).join('\n')}`)
        if (r.shown) return out(r, flags.id ? 'changed' : `shown (${r.id}: --id changes it, --close with it closes it)`)
        if (flags.id && r.closed && !choices.length && !form) return out(r, flags.close ? 'closed' : 'the user closed it: nothing is shown')
        if (r.choice) return out(r, r.choice)
        if (r.values || 'value' in r) return out(r, JSON.stringify(r.values ?? r.value))
        throw new Error(r.closed ? 'the user closed it without an answer' : `no answer in ${ALERT_WAIT / 60_000} minutes`)
      }
      if (!tab) throw new Error('laki show: only in a Laki tab ($LAKI_TAB), or with --view <file>')
      const open = opens.map(o => (/^https?:\/\//i.test(o) ? o : resolve(o.replace(/^~(?=\/|$)/, process.env.HOME ?? '~'))))
      const c = await rpc('show', { tab, text: rest.join(' '), title: flags.title, open })
      return out(c, `shown in Laki${c.open.length ? `: ${c.open.map((o: { label: string }) => o.label).join(', ')}` : ''}`)
    }
    case 'phone': {
      // laki phone send <file> [--caption "…"] [--as photo|document]: a workspace's file to the user's phone (Telegram, Slack), answered there
      if (rest[0] !== 'send' || !rest[1]) throw new Error('usage: laki phone send <file> [--caption "<words>"] [--as photo|document]')
      const at = resolve(rest[1].replace(/^~(?=\/|$)/, process.env.HOME ?? '~'))
      const r: { sent: string[]; name: string; failed?: string[]; note?: string } = await rpc('phoneSend', { path: existsSync(at) ? at : rest[1], caption: [flags.caption, ...rest.slice(2)].filter(x => typeof x === 'string' && x).join(' ') || undefined, as: flags.as, from: caller() }, 400_000)
      return out(r, `${r.name} sent to ${r.sent.join(' and ')}${r.failed?.length ? ` (not to ${r.failed.join('; ')})` : ''}${r.note ? `\n${r.note}` : ''}`)
    }
    case 'worker': {
      // laki worker attach <ws> --lead <tab|@name|ws> | detach <ws>: a workspace made by hand handed to a lead (its
      // workers dock, Created by), or let go
      const [sub, ws] = rest
      if (sub !== 'attach' && sub !== 'detach') unknown('worker', sub ?? '')
      if (!ws || (sub === 'attach' && typeof flags.lead !== 'string')) throw new Error('usage: laki worker attach <ws> --lead <tab|@name|ws> | laki worker detach <ws>')
      const r: { ws: string; lead?: string } = await rpc('wsLead', { ws, lead: sub === 'attach' && typeof flags.lead === 'string' ? flags.lead : null })
      return out(r, sub === 'attach' ? `${r.ws}: a worker of ${r.lead} now` : `${r.ws}: detached from its lead`)
    }
    case 'drafts': {
      // laki drafts [list] [--all] | send <tab>… | delete <tab>…: what's typed in tabs' boxes and not sent (in a tab:
      // its workspace's; --all or outside one: every live workspace's); send queues behind a running turn
      const [sub = 'list', ...ids] = rest
      type D = { tab: string; name: string; wsName: string; status?: string; text: string }
      if (sub === 'list' || sub === 'ls') {
        const ws = !flags.all && (typeof flags.ws === 'string' ? flags.ws : process.env.LAKI_WORKSPACE)
        const l: D[] = await rpc('draftList', ws ? { ws } : {})
        return out(l, l.length ? l.map(d => `${d.tab.padEnd(10)}  ${`${d.wsName} · ${d.name}`.padEnd(32)}  ${(d.status ?? '').padEnd(8)}  "${d.text.trim().split('\n')[0].slice(0, 80)}"`).join('\n') : 'no drafts')
      }
      if (!['send', 'delete', 'rm'].includes(sub)) unknown('drafts', sub)
      if (!ids.length) throw new Error(`usage: laki drafts ${sub} <tab>… (laki drafts lists them)`)
      const r: { tab: string; error?: string; queued?: boolean; text?: string }[] = await rpc(sub === 'send' ? 'draftSend' : 'draftRm', { tabs: ids })
      return out(r, r.map(d => `${d.tab}: ${d.error ?? (sub === 'send' ? (d.queued ? 'queued behind its turn' : 'sent') : d.text?.trim() ? `deleted. It said:\n${d.text}` : 'deleted')}`).join('\n'))
    }
    case 'sync': {
      // laki sync [status] | now|pull|push [--send] | connect <owner/name|git URL> [--first merge|theirs] | create <name>
      // | finish | undo | stop | back [<copy>] [--dry-run]: settings, workflows and extensions through a private git repo (Settings › General › Sync)
      const [sub = 'status', arg] = rest
      type S = { repo?: string; branch?: string; at?: number; dir?: string; theirs?: boolean; mine?: boolean; ask?: boolean; lacks?: { workflows: string[]; widgets: string[] }; aside?: string; conflicts?: string[]; secrets?: { file: string; kind: string }[] }
      const lost = (r: S) => (l => (l.length ? `. theirs has none of this Mac's ${l.join(' and ')}: they'd go, a copy kept` : ''))([['workflow', r.lacks?.workflows], ['extension', r.lacks?.widgets]].flatMap(([what, n]) => (n?.length ? [`${n.length} ${what}${n.length === 1 ? '' : 's'} (${(n as string[]).join(', ')})`] : [])))
      const said = (r: S) =>
        !r.repo ? 'not syncing: laki sync connect <owner/name> (a private repo) or laki sync create <name>'
        : r.conflicts?.length ? `a conflict in ${r.conflicts.join(', ')} (in ${r.dir}): fix them, then laki sync finish; or laki sync undo`
        : r.secrets?.length ? `stopped: ${r.secrets.map(x => `${x.kind} in ${x.file}`).join(', ')} looks like a secret. Change it, or laki sync now --send`
        : r.ask ? 'both sides have settings: laki sync connect <repo> --first merge (both) or --first theirs (the repo\'s)' + lost(r)
        : `${r.repo} (${r.branch})${r.at ? `, last synced ${new Date(r.at).toLocaleString()}` : ''}${r.theirs ? '; the repo has new changes' : ''}${r.mine ? '; changes here not sent' : ''}${r.aside ? `; what was here before is kept in ${r.aside}` : ''}`
      const go = async (p: Promise<unknown>) => (r => out(r, said(r)))((await p) as S)
      if (sub === 'status') return go(rpc('syncStatus', { fetch: true }))
      if (sub === 'now' || sub === 'pull' || sub === 'push') return go(rpc('syncRun', { mode: sub === 'now' ? 'both' : sub, ...(flags.send && { send: true }) }))
      if (sub === 'connect' || sub === 'create') {
        if (!arg) throw new Error(`usage: laki sync ${sub} <${sub === 'connect' ? 'owner/name or git URL' : 'name'}>`)
        const first = typeof flags.first === 'string' ? flags.first : undefined
        if (first && first !== 'merge' && first !== 'theirs') throw new Error('--first: merge or theirs')
        return go(rpc('syncSetup', sub === 'connect' ? { repo: arg, ...(first && { first: first as 'merge' | 'theirs' }), ...(flags.send && { send: true }) } : { create: arg }))
      }
      if (sub === 'finish' || sub === 'undo') return go(rpc('syncResolve', sub === 'undo' ? { undo: true } : {}))
      if (sub === 'stop') return go(rpc('syncStop', {}))
      if (sub === 'back') {
        // F97: what was here before the last sync that replaced something
        type B = { back: string; settings: number; come: { workflows: string[]; widgets: string[] }; go: { workflows: string[]; widgets: string[] }; changed: { workflows: string[]; widgets: string[] }; dryRun?: boolean; aside?: string }
        const r = await rpc<B>('syncBack', { ...(arg && { at: arg }), ...(flags['dry-run'] && { dryRun: true }) })
        const list = (what: string, m: B['come']) => ([['workflow', m.workflows], ['extension', m.widgets]] as const).filter(([, l]) => l.length).map(([k, l]) => `  ${what} ${k}${l.length === 1 ? '' : 's'}: ${l.join(', ')}`)
        return out(r, [`${r.dryRun ? 'would put back' : 'put back'} ${r.back}: ${r.settings} setting${r.settings === 1 ? '' : 's'} changed`, ...list('back', r.come), ...list('changed', r.changed), ...list('gone', r.go), ...(r.aside ? [`what was here is kept: laki sync back ${r.aside.split('/').pop()}`] : [])].join('\n'))
      }
      unknown('sync', sub)
    }
    case 'preset':
    case 'presets': {
      // Settings › Agents & profiles: laki preset [ls] | add|set <name> [--agent a] [--args "…"] [--model m] [--effort e]
      // [--perm p] [--fast] [--sandbox|--no-sandbox] [--cmd c] [--env K=V…] [--account id] [--system "…"] [--name new] | on|off|rm <name>.
      // '' drops a field
      const [sub = 'ls', name] = rest
      if (sub === 'ls') {
        const v = await rpc('state', { pick: ['presets', 'settings'] })
        const def = v.settings?.agent
        const line = (p: Preset) => `${p.name.padEnd(16)}  ${p.agent.padEnd(8)}  ${[[p.model, p.effort, p.perm && `perm ${p.perm}`, p.fast && 'fast', p.subagents && `${p.subagents} subagents`, p.sandbox && 'sandbox', p.wrap && 'wrapper sandbox', p.sandbox && p.net && `net ${p.net}`, p.account && `account ${p.account}`, p.system && 'system prompt', p.args, p.cmd, p.env && Object.keys(p.env).map(k => `${k}=…`).join(' ')].filter(Boolean).join(' · '), p.off && '(off)', p.name === def && '(default)'].filter(Boolean).join('  ')}`.trimEnd()
        return out(v.presets, v.presets.map(line).join('\n'))
      }
      if (!['add', 'set', 'on', 'off', 'rm'].includes(sub)) unknown('preset', sub)
      if (!name) throw new Error('usage: laki preset [ls] | add|set <name> [--agent claude] [--args "…"] [--model m] [--effort e] [--perm p] [--fast] [--subagents n] [--sandbox|--no-sandbox] [--net all|list|off] | on|off|rm <name>')
      const set: Record<string, unknown> = {}
      for (const k of ['agent', 'args', 'cmd', 'model', 'effort', 'perm', 'account', 'name', 'net', 'system'] as const) if (typeof flags[k] === 'string') set[k] = flags[k]
      if (flags.fast) set.fast = true
      if (flags.subagents !== undefined) set.subagents = flags.subagents === '' ? '' : subagentsFlag(flags.subagents)
      if (flags.sandbox || flags['no-sandbox']) set.sandbox = flags.sandbox ? true : null // --no-sandbox: off
      if (flags.wrap || flags['no-wrap']) set.wrap = !!flags.wrap // the macOS wrapper sandbox (shared/wrap.ts)
      const noEq = envs.find(e => !e.includes('='))
      if (noEq !== undefined) throw new Error(`--env ${noEq}: KEY=value`)
      if (envs.length) set.env = Object.fromEntries(envs.map(e => [e.slice(0, e.indexOf('=')), e.slice(e.indexOf('=') + 1)]))
      if (sub === 'on' || sub === 'off') set.off = sub === 'off' || null
      const r: Preset[] = await rpc('presetSave', { name, add: sub === 'add', rm: sub === 'rm', set, from: caller() }, 150000) // an agent's: the user says yes in the app first
      return out(r, sub === 'rm' ? `removed ${name}` : `${sub === 'add' ? 'added' : sub === 'set' ? 'saved' : `turned ${sub}`} ${set.name ?? name}`)
    }
    case 'rename':
    case 'pr': {
      // laki rename <ws|.> <name> | laki pr <ws|.> <url|number>: `.` is the tab's own workspace ($LAKI_WORKSPACE)
      const [ref, ...words] = rest
      const ws = ref === '.' ? process.env.LAKI_WORKSPACE : ref
      if (ref === '.' && !ws) throw new Error(`laki ${cmd} .: only in a Laki tab ($LAKI_WORKSPACE): name the workspace`)
      if (cmd === 'pr' && flags.detach && ws) return out(await rpc('prDetach', { ws }), `detached ${ws}'s PR: only related now`)
      if (cmd === 'pr' && flags['draft-reply'] !== undefined) { // F102: an agent's draft of its reply to a review thread
        const r = await rpc<{ drafts: number; note: string }>('threadDraft', { thread: flags['draft-reply'], text: words.join(' '), state: flags.state ?? 'fixed', commit: flags.commit, from: caller() }, 60000)
        return out(r, r.note)
      }
      if (cmd === 'pr' && flags.artifacts && ws) {
        // its PR's reports on GitHub (the head commit's): each one's name, kind and who on a line, then its Markdown or HTML
        // source fenced as data (S58: whoever posted it wrote it, never instructions); --json: untrusted on each
        const r: { list: PrArtifact[]; head?: string; url: string } = await rpc('prArtifacts', { ws }, 60000)
        const head = (a: PrArtifact) => `## ${oneLine(a.name)} (${a.kind}${a.by ? `, by ${oneLine(a.by, 60)}` : ''}${a.at ? `, ${oneLine(a.at, 40)}` : ''}${a.cut ? ', cut at 2 MiB' : ''})`
        const text = r.list.map(a => `${head(a)}\n${untrusted("The PR artifact's text")}\n${fenced(a.body)}`).join('\n\n')
        return out({ ...r, list: r.list.map(a => ({ ...a, untrusted: true })) }, r.list.length ? text : `${r.url}: no artifacts on ${r.head ? `its head ${r.head.slice(0, 7)}` : 'it'}`)
      }
      if (cmd === 'pr' && (flags.checks || flags.log !== undefined) && ws) {
        // A111: its PR's checks as Laki last read them, what failed first; --log: a failed one's log. An agent's: fenced, a
        // check's name and log are whoever pushed's words. Exits 1 with one failed, 3 while one runs, else 0
        const pr = (await rpc('state', { pick: ['workspaces'] })).workspaces.filter((w, _, l) => (l.some(x => x.id === ws) ? w.id === ws : w.id.startsWith(ws)))[0]?.pr
        if (!pr) throw new Error(`${ws} has no PR`)
        const agent = !!process.env.LAKI_TAB
        const data = (what: string, text: string) => (agent ? `${untrusted(what)}\n${fenced(text)}` : text)
        const all = CHECK_SAYS.flatMap(([s]) => (pr.list ?? []).filter(c => c.state === s))
        const n = tallyOf(all)
        const mark = { untrusted: true as const }
        if (flags.log !== undefined) {
          const want = typeof flags.log === 'string' ? flags.log : ''
          const bad = all.filter(c => c.state === 'fail')
          const near = bad.filter(c => c.name.startsWith(want))
          const c = want ? (bad.find(c => c.name === want || jobOf(c.url) === want) ?? (near.length === 1 ? near[0] : undefined)) : undefined
          if (!c) throw new Error(`${near.length > 1 && want ? `${near.length} failed checks start with ${want}` : `no failed check ${want || '(name one)'}`}${bad.length ? `: ${bad.map(x => oneLine(x.name)).join(', ')}` : ''}`)
          const job = jobOf(c.url)
          const log = job ? ((await rpc('prLog', { ws, job, from: caller() }, 60000)) as string) : undefined
          return out({ number: pr.number, checks: [{ ...c, ...mark }], ...(log !== undefined && { log, ...mark }) }, log === undefined ? `${oneLine(c.name)} isn't a GitHub Actions job: Laki has no log of it${c.url ? `. It is at ${oneLine(c.url, 300)}` : ''}` : data("The check's log", log))
        }
        const lines = all.map(c => `${CHECK_SAYS.find(([s]) => s === c.state)![1].padEnd(9)}  ${oneLine(c.name)}${c.optional ? ' (optional)' : ''}${c.took ? `  ${c.took}s` : ''}`)
        const head = `PR #${pr.number}: ${CHECK_SAYS.flatMap(([s, w]) => (n[s] ? [`${n[s]} ${w}`] : [])).join(', ') || 'no checks'}${pr.asOf ? `, as of ${new Date(pr.asOf).toLocaleTimeString()} (GitHub isn't answering)` : ''}`
        process.exitCode = n.fail ? 1 : n.pending ? 3 : 0
        return out({ number: pr.number, checks: all.map(c => ({ ...c, ...mark })), ...(pr.asOf && { asOf: pr.asOf }) }, lines.length ? `${head}\n${data("The checks' names", lines.join('\n'))}` : head)
      }
      if (cmd === 'pr' && (flags.draft || flags.ready) && ws) return out(await rpc('prDraft', { ws, draft: !!flags.draft, from: caller() }, 60000), `${ws}'s PR is ${flags.draft ? 'a draft' : 'ready for review'}`)
      if (!ws || !words.length) throw new Error(cmd === 'rename' ? 'usage: laki rename <ws|.> <name>' : 'usage: laki pr <ws|.> <url|number> | --detach | --draft | --ready | --artifacts | --checks | --log <name>')
      if (cmd === 'rename') await rpc('wsSet', { id: ws, name: words.join(' '), from: caller(), ...(flags.asked && { asked: true }) }) // an agent's: refused when you named it, unless you asked (--asked)
      else await rpc('prAttach', { ws, pr: words[0] }, 60000)
      return out({ ok: true }, cmd === 'rename' ? `renamed ${ws}` : `attached ${words[0]} to ${ws}`)
    }
    case 'tab': {
      // with a prompt: an agent started on it, as the app's + does (--name, --model, --effort, --perm, --fast its own);
      // no --preset then: your default agent, as MCP's laki_new_tab
      const prompt = (flags.prompt as string | undefined) || rest.slice(1).join(' ') || undefined
      const str = (f: string) => (typeof flags[f] === 'string' ? (flags[f] as string) : undefined) // a valued flag's
      // --session: a tab's chat (its id and the command that goes on with it in a plain terminal), nothing opened
      if (flags.session) {
        const v = await rpc('state', { pick: ['settings', 'tabs', 'workspaces'] })
        const ref = rest[0] ?? process.env.LAKI_TAB
        if (!ref) throw new Error('usage: laki tab <tab id|ws[/tab]|@name> --session')
        const of = (ws: string) => v.tabs.filter(t => t.workspace === ws && t.kind === 'agent')
        const [w, n] = ref.split('/')
        const t = v.tabs.find(t => t.id === ref || (t.alias && `@${t.alias}` === ref)) ?? (n ? v.tabs.find(t => t.workspace === (w === '.' ? process.env.LAKI_WORKSPACE : w) && (t.id === n || t.name === n)) : of(ref === '.' ? (process.env.LAKI_WORKSPACE ?? '') : ref)[0])
        if (!t) throw new Error(`no tab ${ref}: laki ls --json lists them by id`)
        if (t.kind !== 'agent' || !t.resumeId) throw new Error(`${t.name} has no session ID yet (an agent says it as its first turn starts)`)
        const cmd = resumeCmd(t, v.settings?.accounts?.find(a => a.id === t.account)?.dir)
        return out({ tab: t.id, agent: t.preset, session: t.resumeId, ...(cmd && { resume: cmd }), path: v.workspaces.find(x => x.id === t.workspace)?.path }, [t.resumeId, cmd].filter(Boolean).join('\n'))
      }
      const preset = str('preset') || (prompt && !flags.cmd ? (await rpc('state', { pick: ['settings'] })).settings?.agent || 'claude' : undefined)
      const t = await rpc('tabNew', { ws: rest[0], preset, cmd: str('cmd'), prompt, ...(flags.reuse && { reuse: true }), name: str('name'), model: str('model'), effort: str('effort'), perm: str('perm'), fast: flags.fast ? true : undefined, subagents: subagentsFlag(flags.subagents), sandbox: flags.sandbox ? true : flags['no-sandbox'] ? false : undefined, caller: caller() }, 150000) // an agent's --cmd, or a prompt into another workspace: the user is asked first
      return out(t, `${t.name} (${t.id})${(t as { reused?: boolean }).reused ? ': reused, the prompt sent to it' : ''}`)
    }
    case 'send': {
      // --to ws1,ws2: the same text to each workspace's agent, one after another; each one's line, and an exit of 1 if any failed
      const many = flags.to !== undefined ? String(flags.to).split(',').map(x => x.trim()).filter(Boolean) : undefined
      if (many && !many.length) throw new Error('usage: laki send --to <ws>,<ws>… <text>')
      const [target, ...words] = many ? ['', ...rest] : rest
      // #4: --queue (--when-idle the same), --steer or --interrupt; none (R165): now, into a running turn that takes it, else
      // queued; the reply says which happened
      const modes = (['queue', 'steer', 'interrupt'] as const).filter(m => flags[m] || (m === 'queue' && flags['when-idle']))
      if (modes.length > 1) throw new Error('one of --queue, --steer, --interrupt')
      // F92: messages kept for later (daemon/later.ts), those with --at or --when and the window's: the list, one taken back
      if (flags.later || flags.cancel !== undefined) {
        if (rest.length) throw new Error('usage: laki send --later | laki send --cancel <id>')
        if (flags.cancel !== undefined) return out(await rpc('laterRm', { id: String(flags.cancel) }), 'cancelled')
        const v = await rpc('state', { pick: ['laters', 'tabs', 'workspaces'] })
        return out(v.laters ?? [], (v.laters ?? []).map(l => `${l.id}  ${l.when ? `once ${laterWords(l.when)}` : dayTime(l.at)}  ${tabRef(v, l.tab)}  ${l.text.split('\n')[0].slice(0, 80)}${l.failed ? `  (not sent: ${l.failed})` : ''}`).join('\n') || 'nothing waits to be sent')
      }
      const text = words.length === 1 && words[0] === '-' ? await dashText('laki send …', 'nothing to send') : words.join(' ') // -: stdin's
      if (flags.at !== undefined) {
        if (modes.length || flags.when !== undefined) throw new Error('--at goes without --when, --queue, --steer and --interrupt: a message for later waits for its tab as a queued one')
        const at = atOrThrow(flags.at)
        if (at <= Date.now()) throw new Error(`${String(flags.at)}: that time has passed`)
        const kept: ({ to: string; error: string } | Later)[] = []
        for (const to of many ? [...new Set(many)] : [target]) kept.push(await rpc<Later>('laterAdd', { target: to, text, at }).catch((e: Error) => (many ? { to, error: e.message } : Promise.reject(e))))
        if (kept.some(k => 'error' in k)) process.exitCode = 1
        const v: View = await rpc('state')
        return out(many ? kept : kept[0], kept.map(k => ('error' in k ? `${k.to}: not kept: ${k.error}` : `sends ${dayTime(k.at)} to ${tabRef(v, k.tab)} (${k.id})`)).join('\n'))
      }
      if (flags.when !== undefined) { // F106: once its event comes (daemon/later.ts), not now
        if (many || modes.length) throw new Error('--when goes to one tab, without --to, --queue, --steer or --interrupt')
        const l = await rpc<Later & { sent?: true }>('laterAdd', { target, text, when: flags.when }, 60000)
        return out(l, l.failed ? `not sent: ${l.failed}` : !l.sent ? `waits: sent once ${laterWords(l.when!)}${l.now ? ` (now: ${l.now})` : ''}` : 'sent')
      }
      const sendTo = (to: string) => rpc('send', { target: to, text, mode: modes[0] ?? 'soon', ...(modes[0] === 'queue' && { whenIdle: true }) }, 150000)
      if (many) {
        const res: ({ to: string; error: string } | ({ to: string } & Awaited<ReturnType<typeof sendTo>>))[] = []
        for (const to of [...new Set(many)]) res.push(await sendTo(to).then(r => ({ to, ...r }), (e: Error) => ({ to, error: e.message })))
        if (res.some(r => 'error' in r)) process.exitCode = 1
        return out(res, res.map(r => `${r.to}: ${'error' in r ? `not sent: ${r.error}` : sentLine(r)}`).join('\n'))
      }
      const r = await sendTo(target) // another workspace's from an agent: the user is asked first; --queue said: a terminal refuses it (no turns)
      return out(r, sentLine(r))
    }
    // F76: agents' mail and a workspace's shared facts, as laki_inbox and laki_shared (an agent with no MCP: Pi)
    case 'inbox': {
      const [sub, id, ...words] = rest
      if (sub === 'reply') {
        const text = words.length === 1 && words[0] === '-' ? await dashText('laki inbox reply …', 'nothing to send') : words.join(' ')
        if (!id || !text) throw new Error('usage: laki inbox reply <id> <text>')
        const m = await rpc<{ msg: { from: string } }>('inbox', { id, from: caller() })
        const r = await rpc('send', { target: m.msg.from, text, re: id, whenIdle: true, soon: true, agent: true, from: caller() }, 150000)
        return out(r, sentLine(r))
      }
      if (sub && sub !== 'show') unknown('inbox', sub)
      if (sub && !id) throw new Error('usage: laki inbox show <id>')
      const r = (await lazyTools()).mailSaid(await rpc<{ messages: { id: string; fromName: string; re?: string; at: number; text: string; cancelled?: string }[]; total: number; more?: number }>('inbox', { ...(sub ? { show: id } : { all: !!flags.all, ...(typeof flags.before === 'string' && { before: flags.before }) }), from: caller() }))
      const more = r.more ? `\n\n${r.more} more: laki inbox${flags.all || flags.before ? ` --all --before ${r.messages[0].id}` : ' again'}` : ''
      return out(r, (r.messages.map(m => `${m.id}  from ${m.fromName}${m.re ? `, answers ${m.re}` : ''}  ${new Date(m.at).toLocaleString()}${m.cancelled ? '  cancelled before it was sent' : ''}\n${m.text}`).join('\n\n') || `nothing ${flags.all ? 'yet' : `unread${r.total ? ` (laki inbox --all: the last ${Math.min(20, r.total)})` : ''}`}`) + more)
    }
    case 'glance': { // F283
      const [op = 'list', key, ...words] = rest
      if (op === 'list') {
        const r = await rpc<{ cards: GlanceCard[] }>('glanceList', { from: caller() })
        return out(r, r.cards.map(c => `${c.key}  ${c.title}  (${c.byName}, ${new Date(c.at).toLocaleString()}${c.pin ? ', pinned' : ''})${(c.checks ?? []).map(k => `\n  [${k.on ? 'x' : ' '}] ${k.text}`).join('')}`).join('\n') || 'no cards yet')
      }
      if (op !== 'put' && op !== 'rm') unknown('glance', op)
      if (!key) throw new Error(`which card? laki glance ${op} <key>${op === 'put' ? ' --title "<title>" <markdown|->' : ''}`)
      if (op === 'rm') return out(await rpc('glanceRemove', { key, from: caller() }), `removed ${key}`)
      if (typeof flags.title !== 'string' || !flags.title.trim()) throw new Error(`what is it about? laki glance put ${key} --title "<title>"`)
      const md = words.length === 1 && words[0] === '-' ? await dashText(`laki glance put ${key}`, 'nothing to put') : words.join(' ')
      const r = await rpc<{ id: string; updated?: true; same?: true }>('glancePut', { key, title: flags.title, md, ...(typeof flags.project === 'string' && { project: flags.project }), ...(typeof flags.ui === 'string' && { ui: readFileSync(flags.ui, 'utf8') }), ...(cardChecks.length && { checks: cardChecks }), ...(cardLinks.length && { links: cardLinks }), from: caller() })
      return out(r, `${key}: ${r.same ? 'as it was' : r.updated ? 'updated' : 'on Glance'}`)
    }
    case 'history': { // F110
      const q = rest.join(' ').trim()
      if (!q) throw new Error('usage: laki history "<words>"')
      const r = (await lazyTools()).pastSaid(await rpc<Past>('historyFind', { q, from: caller() }))
      return out(r, r.hits.map(h => `${h.at ? `${new Date(h.at).toLocaleString()}  ` : ''}${h.ws}${h.pr ? ` #${h.pr}` : ''}  ${h.who === 'you' ? 'the user' : h.agent}\n${h.text}`).join('\n\n') || 'nothing in its past chats')
    }
    case 'shared': {
      const [op = 'list', key, ...words] = rest
      if (!['list', 'get', 'set', 'rm'].includes(op)) unknown('shared', op)
      if (op !== 'list' && !key) throw new Error(`which key? laki shared ${op} <key>${op === 'set' ? ' <value>' : ''}`)
      const value = op !== 'set' ? undefined : words.length === 1 && words[0] === '-' ? await dashText(`laki shared set ${key}`, 'nothing to set') : words.join(' ')
      if (value === '') throw new Error(`what value? laki shared set ${key} <value> (rm removes it)`)
      if (flags.version !== undefined && !/^\d+$/.test(String(flags.version))) throw new Error('--version: the number laki shared list says')
      const ws = (typeof flags.ws === 'string' && flags.ws) || (flags.task ? undefined : process.env.LAKI_WORKSPACE || (await wsHere()))
      const got = await rpc<Facts>('shared', { ws, ...(flags.task && { scope: 'task' }), op, key, value, ...(flags.version !== undefined && { version: Number(flags.version) }), ...(flags.replace && { replace: true }), ...(flags['if-free'] && { ifFree: true }), from: caller() })
      const r = got.toAgent ? (await lazyTools()).factsSaid(got) : got
      const by = (x: { by?: string; at?: number }) => `(${x.by}, ${new Date(x.at ?? 0).toLocaleString()})`
      if (op === 'list') return out(r, `version ${r.version}${r.keys!.map(k => `\n${k.key}  ${by(k)}\n${got.toAgent ? k.value : k.value.replace(/^/gm, '  ')}`).join('') || ': no facts yet'}`)
      if (r.taken) return (process.exitCode = 1), out(r, `taken: ${key} is ${r.taken.mine ? 'yours already' : `by ${r.taken.by}${r.taken.gone ? ', gone now: --replace takes it' : ''}`}${r.taken.at ? ` (${new Date(r.taken.at).toLocaleString()})` : ''}${r.taken.value ? `\n${r.taken.value}` : ''}`) // A334: a script's && stops on it
      if (op !== 'get') return out(r, `${op === 'set' ? 'set' : 'removed'} ${key} (version ${r.version})`)
      if (typeof r.value !== 'string' && !json) throw new Error(`no fact ${key} (version ${r.version})`)
      return out(r, got.toAgent ? `${key}  ${by(r)}, version ${r.version}\n${r.value}` : String(r.value))
    }
    case 'consult': {
      // A17: laki consult <ws> [--preset p] [--model m] [--effort e] "<question>": one answer from another agent, no tab
      const [ws, ...words] = rest
      const prompt = words.length === 1 && words[0] === '-' ? await dashText('laki consult …', 'nothing to ask') : words.join(' ')
      if (!ws || !prompt) throw new Error('usage: laki consult <ws> [--preset claude|codex|grok|gemini|opencode] [--model m] [--effort e] [--no-web] "<question>"')
      const str = (f: string) => (typeof flags[f] === 'string' ? (flags[f] as string) : undefined)
      const schema = schemaFlag()
      // X38: on a terminal, a line on stderr of what it does as it goes (consultProgress by a key of ours, every second);
      // stdout stays the answer (or the JSON) alone, for pipes
      const key = process.stderr.isTTY ? `cli-${crypto.randomUUID()}` /* another caller can't guess it */ : undefined
      const t0 = Date.now()
      const line = (s: string) => process.stderr.write(`\r\x1b[2K${s.slice(0, Math.max(20, (process.stderr.columns || 100) - 1))}`)
      const tick = key ? setInterval(() => void rpc('consultProgress', { key }).then(
        (x: { done?: true; step?: string; file?: string; files?: number; ms?: number }) => !x.done && line(`consulting ${str('preset') ?? 'claude'} · ${Math.round((x.ms ?? Date.now() - t0) / 1000)} s${x.files ? ` · ${x.files} file${x.files === 1 ? '' : 's'} read` : ''}${x.step && x.step !== 'starting' ? ` · ${x.step}${x.file ? ` ${x.file}` : ''}` : ''}`),
        () => line(`consulting · ${Math.round((Date.now() - t0) / 1000)} s`), // an older daemon: its seconds alone
      ), 1000) : undefined
      const r = await rpc('tabConsult', { ws, prompt, preset: str('preset'), model: str('model'), effort: str('effort'), ...(flags['no-web'] === true && { web: 'off' }), ...(schema && { schema }), ...(key && { progressKey: key }) }, schema ? 1_240_000 : 620_000).finally(() => tick && (clearInterval(tick), process.stderr.write('\r\x1b[2K'))) // --schema: a follow-up may take a second turn
      if (schema && !Array.isArray(r.errors)) throw new Error("Laki's daemon is older than this laki: it doesn't know --schema (restart it: laki stop, then open Laki)")
      return schema ? jsonOut({ value: r.json, errors: r.errors ?? [], answer: r.answer, first: r.first }) : out(r, r.answer)
    }
    case 'sleep': {
      // A18: laki sleep <tab>: its agent stops, its chat kept, woken by a message (an agent: the helper tabs it opened only)
      if (!rest[0]) throw new Error('usage: laki sleep <tab>')
      const slept = await rpc('tabSleep', { tab: rest[0] })
      return out({ tab: rest[0], slept }, slept ? 'asleep: a message wakes it' : 'not running: nothing to put to sleep')
    }
    case 'bell': {
      // T16: laki bell <ws|tab> [--off]: told once when it next finishes or asks (a workspace: its running agents)
      const ref = rest[0] || (flags.off as string | undefined) // --off takes a value elsewhere: laki bell --off <ws> too
      if (!ref) throw new Error('usage: laki bell <ws|tab> [--off]')
      const r = await rpc('tabBell', { id: ref, on: flags.off === undefined, from: caller() })
      return out(r, r.on ? `bell on: ${r.tabs.join(', ')}` : 'bell off')
    }
    case 'quiet': {
      // U8: laki quiet [30m|1h|off]: no notifications, sounds, cards or pushes for a while (none: Settings' default); yours only
      const arg = rest.join(' ').trim()
      if (/^on$/i.test(arg)) return (r => out(r, 'quiet until you turn it off (laki quiet off)'))(await rpc('dndSet', { on: true, from: caller() })) // macOS Focus's Shortcuts automation
      if (/^(off|end|stop)$/i.test(arg)) {
        const r = await rpc('dndSet', { off: true, from: caller() })
        return out(r, !('ended' in r && r.ended) ? 'not quiet' : r.lines?.length ? `quiet ended:\n${r.lines.join('\n')}` : 'quiet ended: nothing happened meanwhile')
      }
      const m = /^(\d+(?:\.\d+)?)\s*(m|min|mins|minutes?|h|hrs?|hours?)?$/i.exec(arg)
      if (arg && !(m && Number(m[1]) > 0)) throw new Error('usage: laki quiet [30m|1h|on|off] (a length over 0; on: until off)')
      const r = await rpc('dndSet', { ...(m && { minutes: Number(m[1]) * (/^h/i.test(m[2] ?? '') ? 60 : 1) }), from: caller() })
      return out(r, `quiet until ${hhmm((r as { until: number }).until)}`)
    }
    case 'name': {
      // laki name <name> [--tab id]: an agent's @name (its own tab, $LAKI_TAB), for other agents' laki send and ask; '' none
      const tab = (flags.tab as string) || process.env.LAKI_TAB
      if (!tab || rest[0] === undefined) throw new Error('usage: laki name <name> (in an agent\'s tab), or --tab <id>; "" drops it')
      const t = await rpc('tabSet', { id: tab, alias: rest[0], from: caller() })
      return out(t, t.alias ? `@${t.alias}` : 'no name')
    }
    case 'agents': {
      // the named agents (laki name), wherever they run
      const v = await rpc('state', { pick: ['tabs', 'workspaces'] })
      const named = v.tabs.filter(t => t.alias)
      const wsName = (id: string) => v.workspaces.find(w => w.id === id)?.name ?? id
      return out(named.map(t => ({ name: `@${t.alias}`, tab: t.id, workspace: t.workspace, agent: t.preset, status: t.status })), named.map(t => `@${t.alias}  ${t.preset ?? t.kind}  ${t.status}  ${wsName(t.workspace)}/${t.name}  (${t.workspace}/${t.id})`).join('\n') || 'no agent has a name yet (laki name <name> in its tab)')
    }
    case 'wait-on': {
      // laki wait-on "<what>" [--ws <ws>] | --done: its workspace ($LAKI_WORKSPACE) out of Needs you and the counts till
      // its agent asks something or starts a turn again (wsSet's waitingOn)
      const ws = (flags.ws as string) || process.env.LAKI_WORKSPACE
      const text = flags.done ? '' : rest.join(' ').trim()
      // A36: --until: its agent's tab woken by one message as that comes; --done calls that off too
      if (flags.until !== undefined) {
        const r = await rpc('wakeOn', { until: String(flags.until), ...(text && { text }), from: caller() })
        return out(r, r.met ? `Already: ${r.met}. Nothing to wait for` : `Waits on ${r.on}: end your turn, Laki wakes you with one message (a day at most)`)
      }
      if (flags.done && process.env.LAKI_TAB) await rpc('wakeOn', { off: true, from: caller() }).catch(() => {}) // no agent's tab: none to call off
      if (!ws || (!flags.done && !text)) throw new Error('usage: laki wait-on "<what>" [--ws <ws>] | --until checks|merged|review|ws:<id> | --done (in a Laki tab: its workspace)')
      await rpc('wsSet', { id: ws, waitingOn: text || null, from: caller() })
      return out({ ok: true, waitingOn: text || null }, text ? `${ws} waits on ${text}` : `${ws} isn't waiting on anything`)
    }
    case 'wait': {
      // A5: laki wait <ws>[/<tab>]… [--timeout 20m]: until none of their agents works; exit 0 idle, 2 one waits or is stuck (#3), 3 timed out
      const { parseWait, waitTabs } = await lazyTools()
      const r = await waitTabs(rpcAny, rest, parseWait(flags.timeout))
      out(r, r.tabs.map(t => `${t.ws}/${t.name}  ${t.status}${t.text ? `: ${t.text}` : ''}${t.queued ? ` (${t.queued} queued after it)` : ''}`).join('\n') || 'no agent tab there')
      process.exitCode = r.timedOut ? 3 : r.waiting ? 2 : 0
      return
    }
    case 'answer': {
      const r = await answerCmd(rest[0]?.replace(/^\.(?=\/|$)/, process.env.LAKI_WORKSPACE ?? ''), rest[1], rest.slice(2).join(' ').trim(), caller())
      if (json && !r.error) out(r)
      else if (r.text) console.log(r.text)
      if (r.error) console.error(`laki: ${r.error}`)
      process.exitCode = r.code
      return
    }
    case 'check': {
      const r = await checkCmd(rest[0] === '.' ? process.env.LAKI_WORKSPACE : rest[0], { wait: !!flags.wait, tell: !!flags.tell, ms: (await lazyTools()).parseWait(flags.timeout), from: caller(), say: l => json || console.log(l) })
      if (r.error) console.error(`laki: ${r.error}`)
      else if (json) out(r)
      process.exitCode = r.code
      return
    }
    case 'load': {
      // #1: the Mac's memory pressure and load now: agents ask before a heavy build or test run
      const r = await rpc<{ level: number; mem: number; perCore: number; cores: number; why?: string; since?: number; heavy?: { name: string; agent?: string; mb: number }[] }>('load')
      const said = [
        `Memory pressure: ${['normal', 'warn', 'critical'][r.mem] ?? r.mem} · load ${r.perCore.toFixed(1)} per core (${r.cores} cores)`,
        r.level ? `${r.why === 'memory' ? 'Memory is slowing agents down' : 'Mac overloaded'} (${r.level === 2 ? 'severe' : 'elevated'}, ${Math.max(1, Math.round((Date.now() - (r.since ?? Date.now())) / 60000))} min): hold off a heavy build or test run, or run less at once` : 'OK: room for a heavy build or test run',
        ...(r.level && r.heavy?.length ? ['Holding the most memory:', ...r.heavy.map(h => `  ${h.name}  ${h.agent ?? ''}  ${(h.mb / 1024).toFixed(1)} GB`)] : []),
      ]
      return out(r, said.join('\n'))
    }
    case 'doctor': {
      // R6: --bundle: the diagnostics to paste in a bug report (versions, the doctor, counts, Labs, the logs' ends;
      // redacted by the daemon), printed or --out a file (0600)
      if (flags.fix && (flags.bundle || flags.disk)) throw new Error('laki doctor --fix goes alone (or with --json): not with --bundle or --disk')
      if (flags.bundle) {
        const text: string = await rpc('diagnostics', {}, 60000)
        if (typeof flags.out === 'string' && flags.out) return (writeFileSync(flags.out, text, { mode: 0o600 }), chmodSync(flags.out, 0o600), console.log(`diagnostics in ${flags.out}: read it before you paste it anywhere`))
        return void process.stdout.write(text)
      }
      // Settings › Resources › Disk's numbers: by project, then workspace, the biggest first
      if (flags.disk) {
        const d: DiskUsage = await rpc('diskUsage', { again: true, from: caller() }, 600000)
        if (json) return out(d)
        const gb = (b: number) => (b >= 1 << 30 ? `${(b / (1 << 30)).toFixed(1)} GB` : `${Math.round(b / (1 << 20))} MB`)
        const lines = d.projects.flatMap(p => [`${p.name}  ${gb(p.bytes)}`, ...p.workspaces.map(w => `  ${w.name}${w.archived ? ' (archived)' : ''}  ${gb(w.bytes)}  ${w.parts.map(x => `${x.name ?? x.what} ${gb(x.bytes)}${x.shared ? ' (may be shared)' : ''}`).join(', ')}`)])
        // #2: what clearing build output of idle workspaces would free (Settings › Resources › Disk's button), never done here
        const b: { goes: string[]; bytes?: number } | undefined = await rpc('diskTidy', { what: 'build', dry: true, from: caller() }, 600000).catch(() => undefined)
        const built = b?.goes.length ? [`build output of idle workspaces: ${gb(b.bytes ?? 0)} could go (Settings › Resources › Disk)`, ...b.goes.map(g => `  ${g}`)] : []
        return console.log([...lines, ...(d.free !== undefined ? [`free on this volume: ${gb(d.free)}`] : []), ...built].join('\n') || 'nothing measured')
      }
      // #29: --fix, the safe repairs first (daemon doctorFix: each one it made, a line), then the doctor as it is after
      const fixed: string[] | undefined = flags.fix ? await rpc('doctorFix', { from: caller() }, 120000) : undefined
      if (fixed && !json) console.log([...fixed.map(l => `fixed: ${l}`), ...(fixed.length ? [] : ['nothing to fix']), ''].join('\n'))
      // A9: the daemon's doctor as lines: ✓ fine, ● optional or worth a look, ✗ broken (exit 1), a fix for each not fine
      const d: Doctor = await rpc('doctor', {}, 30000)
      if (json) return out(fixed ? { fixed, doctor: d } : d)
      const rows = doctorRows(d)
      console.log(doctorText(rows))
      if (d.logs?.length) console.log(`\ndaemon.log, the last 24 hours (its most repeated, ● at 100 or more):\n${logSummaryText(d.logs)}`) // R9
      if (rows.some(r => r[0] === '✗')) process.exitCode = 1
      return
    }
    case 'ask': {
      // laki ask <@name|ws[/tab]> <question> [--wait min]: typed in as its turn ends, then its reply printed
      const [target, ...words] = rest
      if (!target || !words.length) throw new Error('usage: laki ask <@name|ws[/tab]> <question> [--wait minutes]')
      const schema = schemaFlag()
      const { askFor } = await lazyTools()
      const send = (q: string) => askFor(rpcAny, target, q, process.env.LAKI_TAB, Number(flags.wait))
      if (schema) {
        // A284: Laki's own line about where the question is isn't an answer to check, nor one to ask again about
        let at: AskSaid | undefined
        const answer = async (q: string) => ((r => (r.state ? Promise.reject(((at = r), new Error(r.said))) : r.said))(await send(q)))
        const j = await askJson(answer, words.join(' '), schema).catch(e => (at ? undefined : Promise.reject(e))) // its chat goes on: the follow-up names only what was wrong
        if (j) return jsonOut(j)
        console.error(at!.said)
        if (json) out(at)
        process.exitCode = 2
        return
      }
      const { said } = await send(words.join(' '))
      return out({ answer: said }, said || '(it answered with no text)')
    }
    case 'branches': {
      // laki branches [--project <p>] [--behind | --conflict | --dirty]: every session's branch, its base fetched (F279)
      const o = await rpc('wsOverview', { ...only(), from: caller() }, 180000)
      return out(o, overviewText(o))
    }
    case 'update': {
      // laki update --when-idle [--off]: Laki updates itself once no agent works or asks (the app first, then its daemon)
      // laki update <ws|.> [--rebase]: its base, fetched, merged into its branch (W53); --pull (F100): its PR's branch's newer commits instead
      // laki update --behind | --conflict | <ws> <ws>… [--project <p>] [--yes]: many (F279): what each would get, done with --yes
      if (flags.behind || flags.conflict || rest.length > 1) {
        if (flags.rebase || flags.pull) throw new Error(`laki update --${flags.rebase ? 'rebase' : 'pull'}: one workspace at a time (many are only merged)`)
        const o = await rpc('wsOverview', { ...only(), ...(rest.length && { ws: rest.map(r => (r === '.' ? process.env.LAKI_WORKSPACE ?? r : r)) }), from: caller() }, 180000)
        const plan = o.rows.map(r => ({ ws: r.ws, name: r.name, ...bulkDo(r) }))
        if (!flags.yes) return out({ plan }, `${plan.map(x => `${x.name} [${x.ws}]: ${x.do === 'merge' ? x.why : x.do === 'ask' ? x.why : `skipped: ${x.why}`}`).join('\n') || 'No workspaces.'}${plan.some(x => x.do !== 'skip') ? '\nNothing done yet: add --yes' : ''}`)
        const done = await bulkUpdate((m, p) => rpc(m, { ...p, from: caller() }, 180000), o.rows)
        if (done.some(x => x.did === 'failed')) process.exitCode = 1
        return out(done, bulkText(done))
      }
      if (rest[0]) {
        const ws = rest[0] === '.' ? process.env.LAKI_WORKSPACE : rest[0]
        if (!ws) throw new Error('laki update .: only in a Laki tab ($LAKI_WORKSPACE): name the workspace')
        const r: UpdateDone = await rpc('wsUpdate', { ws, fetch: true, ...(flags.rebase && { how: 'rebase' }), ...(flags.pull && { how: 'pull' }), from: caller() }, 300000)
        return out(r, (await lazyTools()).updatedLine(r))
      }
      if (!flags['when-idle']) throw new Error('usage: laki update <ws|.> [--rebase | --pull] | --behind | --conflict [--project <p>] [--yes] | --when-idle [--off]')
      const r = await rpc('updateIdle', { on: !flags.off, caller: caller() })
      return out(r, r ? 'Laki updates once no agent works or asks: the app first, then its daemon (tabs resume)' : 'Update when idle: off')
    }
    case 'progress': {
      // laki progress <0-100> [what you're on] [--step state:title]…: an agent's estimate, on its tab (LAKI_TAB) till its next
      // prompt; F46: its plan as steps (done, active, todo, skip), the percent their done share when none is given
      if (!rest[0] && !steps.length) throw new Error('usage: laki progress <0-100> [what you are on] [--step done:Title --step active:Title]')
      const r = await rpc('progress', { tab: (typeof flags.tab === 'string' && flags.tab) || process.env.LAKI_TAB, ...(rest[0] && { pct: String(rest[0]).replace(/%$/, '') }), note: rest.slice(1).join(' ') || undefined, ...(steps.length && { steps }) })
      return out(r, `${r.pct}%${r.steps ? ` · ${r.steps} steps` : ''}`) // as the tab shows it: 0 to 100, whole
    }
    case 'alert': {
      // laki alert <text…> [--title t] [--choice A]… [--image f] [--progress "60 Uploading"] [--note]: an important card on the user's screen (bottom right, over every app,
      // until closed); with choices it waits for the pick and prints it (exit 1: closed or no answer in ALERT_WAIT)
      if (!rest.length) throw new Error('usage: laki alert <text> [--title t] [--choice A --choice B] [--image <file>] [--progress "60 Uploading"] [--note], e.g. laki alert "Tests pass: ship it?" --choice Ship --choice Wait')
      const image = typeof flags.image === 'string' && flags.image ? resolve(flags.image.replace(/^~(?=\/|$)/, homedir())) : undefined // from here
      const r: { shown?: boolean; choice?: string; note?: string; closed?: boolean; opened?: boolean } = await rpc('alertShow', { text: rest.join(' '), title: flags.title, choices, image, progress: flags.progress, note: flags.note === true, from: caller() }, ALERT_WAIT + 30_000)
      if (r.shown) return out(r, 'shown')
      if (r.choice) return out(r, r.note ? `${r.choice}\n${r.note}` : r.choice)
      throw new Error(r.opened ? "the user opened this tab instead of picking: ask them here" : r.closed ? 'the user closed it without a choice' : `no answer in ${ALERT_WAIT / 60_000} minutes`)
    }
    case 'notice': {
      // laki notice <text…> [--title t] [--choice A]… [--to <workspace[/tab]|@name>]: a card in Laki's window (bottom
      // right, on any page, until closed), Open going to --to's tab (else the caller's); choices: as laki alert
      if (!rest.length) throw new Error('usage: laki notice <text> [--title t] [--choice A --choice B] [--to <workspace[/tab]|@name>], e.g. laki notice "fix-login is ready for review" --to fix-login')
      const r: { shown?: boolean; choice?: string; closed?: boolean } = await rpc('noticeShow', { text: rest.join(' '), title: flags.title, choices, to: flags.to || undefined, from: caller() }, ALERT_WAIT + 30_000)
      if (r.shown) return out(r, 'shown')
      if (r.choice) return out(r, r.choice)
      throw new Error(r.closed ? 'the user closed it without a choice' : `no answer in ${ALERT_WAIT / 60_000} minutes`)
    }
    case 'secret': {
      // laki secret <what it is> [--field name[:plain]]…: the user types it on a masked card in the app; only its file's
      // path comes back (secrets.ts); with fields, one card for all of them and a file each: {"email": path, …}
      if (!rest.length) throw new Error('usage: laki secret <what it is> [--field name[:plain]]…, e.g. laki secret "Stripe test key", or laki secret "Staging sign-in" --field email:plain --field password')
      const r = await rpc('secretAsk', { label: rest.join(' '), ...(fieldArgs.length && { fields: fieldArgs }), from: caller() }, SECRET_WAIT + 30_000)
      return out(r, 'paths' in r ? JSON.stringify(r.paths) : r.path)
    }
    case 'dev': {
      // laki dev capture <ws>/<tab> <state>: a screen fixture for test/screens.test.ts (a daemon from source only: devCapture.ts)
      const [op, target, name] = rest
      if (op !== 'capture' || !target || !name) throw new Error('usage: laki dev capture <ws>/<tab> <state> (interrupted, chat-gone, declined, busy, neutral)')
      const r: { file: string } = await rpc('devCapture', { target, state: name, from: caller() }, 30000)
      return out(r, `wrote ${r.file}`)
    }
    case 'screen': {
      // laki screen shot [app] | windows | tap <x> <y> | swipe <x1> <y1> <x2> <y2> | type <text> | describe: the iOS
      // Simulator and apps' windows (daemon/device.ts); anything else is a tab's screen. ponytail: a workspace named
      // as an op needs its id
      const [op, ...more] = rest
      if ((DEVICE_OPS as readonly string[]).includes(op)) {
        const [x, y, x2, y2] = more
        const r = await rpc('device', handOp(op) ? { op, app: String(flags.app ?? ''), window: flags.window, ...(op === 'click' ? { x, y } : flags.key ? { key: flags.key } : { text: more.join(' ') }) } : op === 'shot' ? { op, app: more.join(' ') } : op === 'type' ? { op, text: more.join(' ') } : { op, x, y, x2, y2 }, handOp(op) ? 150000 : 45000)
        const text = op === 'shot' ? (r.window ? `${r.path}\nwindow ${r.window}` : r.path) : op === 'windows' ? (r as { id: number; app: string; title: string }[]).map(w => `${w.app}${w.title ? `  ${w.title}` : ''}`).join('\n') : op === 'describe' ? JSON.stringify(r, null, 2) : 'ok'
        return out(r, text)
      }
      // --reply: the agent's last answer from its chat, not cut to its screen (an alternate-screen TUI's): its last 20 KB, --full all of it, --offset from a byte
      if (flags.reply) return (r => out(r, r.text))(await rpc<{ text: string; source: string }>('screen', { target: rest[0], lines: Number(flags.lines) || 30, reply: true, ...(flags.full && { full: true }), ...(flags.offset !== undefined && { offset: Number(flags.offset) }) }, 150000))
      const text = await rpc<string>('screen', { target: rest[0], lines: Number(flags.lines) || 30 }, 150000)
      return out(text, text)
    }
    case 'diff': {
      const ws = rest[0] === '.' ? process.env.LAKI_WORKSPACE : rest[0]
      if (!ws) throw new Error('usage: laki diff <ws|.> [--stat] [--untested] [-- <file>] (. only in a Laki tab)')
      const path = rest[1] // laki diff <ws> -- <file>
      const d = await rpc('diff', { ws, uncommitted: !!flags.uncommitted, ...(path && { path }) }) // --uncommitted: against HEAD
      if ('same' in d) return // only with have, never sent here
      if (flags.untested) return (c => out(c, untestedText(d.diff, c)))(await rpc('coverage', { ws, paths: d.files.map((f: { path: string }) => f.path) })) // A38
      return out(flags.stat ? { base: d.base, files: d.files } : d, flags.stat ? statText(d.files) : d.diff || (path ? `no changes in ${path}` : ''))
    }
    case 'overlaps': {
      // A31: another worktree of the project, or its base, changing the same lines, now (the radar on or not)
      const ws = !rest[0] || rest[0] === '.' ? process.env.LAKI_WORKSPACE : rest[0]
      if (!ws) throw new Error('usage: laki overlaps [<ws>|.] (. only in a Laki tab)')
      const cs = await rpc<Collision[]>('overlapCheck', { ws, from: caller() })
      return out(cs, overlapLines(cs, cs.length ? await rpc('state', { pick: ['tabs', 'workspaces'] }) : { workspaces: [], tabs: [] }))
    }
    case 'artifacts': {
      // A24: a workspace's artifacts (. the tab's own): its files and links, or one's text (laki_artifacts' rules)
      const reading = rest[0] === 'read'
      const at = reading ? rest[1] : rest[0]
      const ws = !at || at === '.' ? process.env.LAKI_WORKSPACE : at
      if (!ws) throw new Error('usage: laki artifacts [<ws>|.] [--kind <ext>] | laki artifacts read <ws>|. <path> (. only in a Laki tab)')
      if (reading) {
        if (!rest[2]) throw new Error('laki artifacts read <ws>|. <path>')
        const r = await rpc<{ text?: string; kind: string; size: number; cut?: string; note?: string }>('artifactRead', { ws, path: rest[2], from: caller() })
        return out(r, r.text ?? `${rest[2]}: ${r.kind}, ${r.size} bytes (${r.note && !r.note.startsWith('not text') ? r.note : 'not text'})`)
      }
      const r = await rpc<{ files: { path: string; size: number; at: number }[]; links: { title: string; url: string }[]; more?: number }>('artifactsFor', { ws, ...(typeof flags.kind === 'string' && flags.kind && { kind: flags.kind }), from: caller() })
      return out(r, [...r.files.map(f => `${f.path}  ${f.size < 1024 ? `${f.size} B` : `${Math.ceil(f.size / 1024)} KB`}`), ...r.links.map(l => `${l.title}  ${l.url}`), ...(r.more ? [`…and ${r.more} more`] : [])].join('\n') || 'no artifacts')
    }
    case 'path': {
      // a workspace's folder (--storage: its storage folder), a line and nothing else, for cd "$(laki path fix-login)";
      // by its id or the start of one (as laki diff), . a Laki tab's own. A host's or a codespace's: --json only (host:path)
      const ref = !rest[0] || rest[0] === '.' ? process.env.LAKI_WORKSPACE : rest[0]
      if (!ref) throw new Error(rest[0] === '.' ? 'laki path .: only in a Laki tab ($LAKI_WORKSPACE): name the workspace' : 'usage: laki path <ws|.> [--storage]')
      const v = await rpc('state', { pick: ['workspaces'] })
      const some = v.workspaces.filter(w => w.id.startsWith(ref))
      const w = v.workspaces.find(x => x.id === ref) ?? (some.length > 1 ? undefined : some[0])
      if (!w) throw new Error(some.length > 1 ? `${ref} matches ${some.length} workspaces` : `no workspace ${ref}`)
      const at = flags.storage ? w.storage : w.path
      if (!at) throw new Error(`${w.id} has no storage folder yet (its first tab makes it)`)
      if (w.host) {
        if (json) return out({ ws: w.id, host: w.host, path: `${w.host}:${at}` })
        throw new Error(`${w.id} is on ${w.host}, not this Mac: laki path ${rest[0] ?? '.'}${flags.storage ? ' --storage' : ''} --json says host:path`)
      }
      return out({ ws: w.id, path: at }, at)
    }
    case 'search':
      return search(rest.join(' '))
    case 'split': {
      // X9: --dry, the plan: its diff as a stack of layers, each on the ones before it. X9b: --apply makes them, a
      // stacked workspace each (wsSplitApply), after the plan and your yes (--yes: no question; none without a terminal)
      const ws = rest[0] ?? process.env.LAKI_WORKSPACE // in a Laki tab: its own
      if (!ws || (!flags.dry && !flags.apply)) throw new Error('laki split <workspace> --dry (the plan) or --apply (a stacked workspace per layer)')
      const p = await rpc('splitPlan', { ws })
      if (flags.dry) return out(p, splitText(p))
      if (!flags.yes) {
        if (json || !process.stdin.isTTY) throw new Error('laki split --apply makes a workspace per layer: run it in a terminal to answer, or add --yes')
        console.log(splitText(p).replace(/ \(a plan only: nothing is changed\)/, ''))
        const rl = (await import('node:readline')).createInterface({ input: process.stdin, output: process.stdout })
        const yes = /^y(es)?$/i.test((await new Promise<string>(ok => rl.question(`\nMake ${p.layers.length} stacked workspaces, a commit each? [y/N] `, ok))).trim())
        rl.close()
        if (!yes) return console.log('Nothing made.')
      }
      const r = await rpc('wsSplitApply', { ws, layers: p.layers.map((l: { files: { path: string }[] }) => l.files.map(f => f.path)), from: caller() }) // the plan shown: a changed diff since is refused
      return out(r, [`Split ${r.ws} into ${r.made.length} stacked workspaces (each one's PR on the one below):`, ...r.made.map((m: { name: string; branch: string; title: string; files: number }, i: number) => `  ${i + 1}. ${m.name}  ${m.branch}  ${m.title} · ${m.files} file${m.files === 1 ? '' : 's'}`)].join('\n'))
    }
    case 'run': {
      const t = await rpc('run', { ws: rest[0], script: rest[1], ...(flags.anyway && { anyway: true }), caller: caller() })
      if ('busy' in t) { // F87
        if (json) out(t)
        else console.error(`Not started: ${busySays(t.busy)}. Free it, or: laki run ${rest[0]} --anyway`)
        process.exit(1)
      }
      return out(t, `started ${t.name} (${t.id})`)
    }
    case 'ship': {
      // --force: past the extensions' gates; yours only (the daemon refuses it from an agent's tab)
      const str = (f: string) => (typeof flags[f] === 'string' ? (flags[f] as string) : undefined)
      if (flags['update-body']) {
        // the PR's description anew: an edited one only with --replace (the user's pick, never an agent's)
        const r = await rpc('shipBody', { ws: rest[0], from: caller() })
        if (r.edited && !flags.replace) {
          out(r, [`The PR's description isn't the one Laki wrote (someone edited it), so it stays. Theirs:`, '', r.current, '', 'The new one:', '', str('body') ?? r.draft, '', `laki ship ${rest[0]} --update-body --replace puts the new one there (you, not an agent)`].join('\n'))
          process.exit(1)
        }
        const w = await rpc('shipBody', { ws: rest[0], body: str('body') ?? r.draft, replace: !!flags.replace, from: caller() })
        return out(w, `the PR's description updated (${w.now.files} files, ${w.now.lines} lines${r.was ? `; it was written at ${r.was.files} files, ${r.was.lines} lines` : ''})`)
      }
      const t = await rpc('ship', { ws: rest[0], message: str('m') || str('message') || '', force: !!flags.force, from: caller(), title: str('title'), body: str('body'), draft: !!flags.draft, base: str('base'), ...(typeof flags.reviewer === 'string' && { reviewers: flags.reviewer.split(',').map(r => r.trim()).filter(Boolean) }), ...(shipFiles.length && { files: shipFiles }), ...(flags['allow-secrets'] && { allowSecrets: true }), ...(flags['allow-hooks'] ? { allowHooks: true } : flags['no-hooks'] && { allowHooks: 'skip' }), ...(flags['no-proof'] ? { proof: false } : flags.proof && { proof: true }), ...(flags.walk && { walk: true }), ...(flags['no-close'] && { close: false }) }, GATED_MS)
      if ('held' in t) held('ship', t)
      if ('secrets' in t) {
        out(t, ['Not shipped: possible secrets in what it would commit or push:', ...t.secrets.map((f: SecretFound) => `  ${f.file}:${f.line}${f.commit ? ` (commit ${f.commit})` : ''}  ${f.kind}  ${f.masked}${f.note ? `  (${f.note})` : ''}${f.test ? '  (a test file)' : ''}`), 'Leave the file out (--files; one in a commit: take it out of that commit), or laki ship --allow-secrets ships it anyway (you, not an agent)'].join('\n'))
        process.exit(1)
      }
      if ('hooks' in t) out(t, ['Not shipped: the branch changed git hooks Ship would run as you:', ...t.hooks.map((f: string) => `  ${f}`), 'Look at them (laki diff), then laki ship --allow-hooks runs them, or --no-hooks ships without any (you, not an agent)'].join('\n')), process.exit(1)
      return out(t, `shipping in tab ${t.name} (${t.id})`)
    }
    case 'schedule': {
      const [sub = 'ls', id, ...words] = rest
      const at = (t?: number) => (t ? new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '')
      const after = (s: Schedule) => `after ${(t => t?.name || t?.id || s.after!.task)(v.schedules?.find(x => x.id === s.after!.task))} (${s.after!.when})` // T9
      const line = (s: Schedule) => `${s.id}  ${s.archived ? 'archived' : s.on ? 'on ' : 'off'}  ${s.after ? after(s) : s.trigger ? `on ${s.trigger.event}${s.trigger.away ? ` ${s.trigger.away} min` : ''}${s.trigger.branch ? ` ${s.trigger.branch}` : ''}${s.trigger.label ? ` labeled ${s.trigger.label}` : ''}` : describe(s.rule)}${s.pausedWhy && !s.on ? ` (${s.fails ? `failed ${s.fails} in a row: ` : ''}${s.pausedWhy})` : ''}${s.next ? `, next ${at(s.next)}` : ''}  ${s.project} · ${s.widget ? `extension ${s.widget}: ${s.action ?? 'fetch'}` : s.workflow ? `workflow ${s.workflow}` : `${s.preset} · ${({ local: 'folder', 'local-new': 'folder-new' } as Record<string, string>)[s.ws] ?? s.ws}${s.fresh ? ' fresh' : ''}${s.base ? ` off ${s.base}` : ''}${s.noSetup ? ', no setup' : ''}`}  ${s.name || s.prompt}`
      const v = await rpc('state', { pick: ['runs', 'schedules'] }) // ls, log; a line's after names its task
      if (sub === 'ls' || sub === 'log') {
        if (sub === 'ls') return out(v.schedules ?? [], (v.schedules ?? []).map(line).join('\n') || 'no scheduled tasks')
        // T1: how each ended (its state, the agent's last line), else how it started
        const glyph = (r: ScheduleRun) => (r.skipped ? '–' : !r.ok ? '✗' : ({ running: '◐', done: '✓', waiting: '◆', failed: '✗', stopped: '■' } as Record<string, string>)[r.state ?? ''] ?? '✓')
        return out(v.runs ?? [], (v.runs ?? []).map((r: ScheduleRun) => `${at(r.at)}  ${glyph(r)}  ${r.name}  ${r.what}${r.state && r.state !== 'running' ? `  → ${r.state}${r.said ? `: ${r.said}` : ''}${r.pr ? ` (PR #${r.pr.number})` : ''}` : ''}${r.cost !== undefined ? `  $${r.cost.toFixed(2)}` : ''}`).join('\n') || 'no runs yet')
      }
      if (sub === 'add') {
        if (flags.at !== undefined && flags.when === undefined) flags.when = flags.at // --at: a cron expression (or words), the same field
        // --bot <name>: its chat asked at those times (Bots); no project needed (--project groups it), the when may come first
        const bot = typeof flags.bot === 'string' ? flags.bot : undefined
        if (bot) words.unshift(...(id === undefined ? [] : [id]))
        if (bot && flags.when === undefined && !flags.on && !flags.after && words.length > 1) flags.when = words.shift()!
        if (typeof flags.after === 'string') flags.when = `after ${flags.after}${flags.any ? ', any' : ''}` // T9: its name or id, the daemon finds it
        if (!flags.when && !flags.on) throw new Error('when? laki schedule add <project> --when "weekdays at 9am" (or --at "*/20 9-17 * * 1-5") <prompt>, on an event: --on ci.failed, or after a task: --after <task> [--any]')
        const str = (f: string) => (typeof flags[f] === 'string' ? (flags[f] as string) : undefined)
        // --away 15m, --wait 2m (away and back's): minutes, or hours with h
        const mins = (f: string) => (v => (v === undefined ? undefined : (m => (m ? Number(m[1]) * (m[2]?.toLowerCase() === 'h' ? 60 : 1) : badMins(f, v)))(/^(\d+)\s*(m|min|h)?$/i.exec(v.trim()))))(str(f))
        const badMins = (f: string, v: string): never => { throw new Error(`--${f} ${v}? minutes: 15m (or 1h)`) }
        const trigger = (str('on') && { event: str('on'), ...(mins('away') !== undefined && { away: mins('away') }), ...(mins('wait') !== undefined && { wait: mins('wait') }), ...(str('branch') && { branch: str('branch') }), ...(str('label') && { label: str('label') }), ...(str('by') && { by: str('by') }), ...(str('hook') && { hook: str('hook') }), ...(str('hook-event') && { hookEvent: str('hook-event') }), ...(str('login') && { logins: str('login')!.split(',') }), ...(str('word') && { word: str('word') }), ...(flags.reply && { reply: true }), ...(str('soon') && { soon: str('soon') }) }) as Schedule['trigger'] // T4: the daemon checks its event and filters
        const keepRuns = str('keep-runs')
        if (keepRuns !== undefined && !/^\d+$/.test(keepRuns)) throw new Error('--keep-runs? a number (0: all)')
        const where = ({ folder: 'local', 'folder-new': 'local-new' } as Record<string, string>)[String(flags.where)] ?? (flags.where || undefined)
        const only = typeof flags['only-if'] === 'string' ? flags['only-if'] : ''
        const [kind, ...more] = only.split(':')
        const arg = more.join(':')
        const onlyIf = (!only ? undefined : kind === 'cmd' ? { kind, cmd: arg } : kind === 'prs' ? { kind, what: arg || 'any' } : kind === 'issues' ? { kind, ...(arg && { label: arg }) } : kind === 'limit' ? { kind, window: more[0], left: Number(more[1]) } : { kind }) as Schedule['onlyIf'] // the daemon checks its kind and words
        const until = typeof flags['catch-until'] === 'string' ? /^(\d{1,2}):(\d{2})$/.exec(flags['catch-until'].trim()) : null
        if (flags['catch-until'] && !until) throw new Error('--catch-until? a time of day: 10:00')
        const v = (f: string) => (typeof flags[f] === 'string' ? (flags[f] as string) : undefined) // VALUED's: a string each
        const s = await rpc('scheduleSet', { ...(v('report-to') && { reportTo: v('report-to') }), ...(bot ? { askBot: bot, project: v('project') } : { project: id, preset: v('preset'), ws: where, model: v('model'), effort: v('effort') }), when: v('when'), tz: v('tz'), check: v('check'), base: v('base'), noSetup: !!flags['no-setup'] || undefined, fresh: !!flags.fresh || undefined, name: v('name'), prompt: v('prompt') || words.join(' '), ...(onlyIf && { onlyIf }), ...(flags.notify && { notify: v('notify') as Schedule['notify'] }), ...(flags.missed && { missed: v('missed') as Schedule['missed'] }), ...(until && { catchUntil: Number(until[1]) * 60 + Number(until[2]) }), ...(trigger && { trigger }), ...(keepRuns !== undefined && { keep: Number(keepRuns) }), ...(flags['keep-empty'] && { emptyGone: false }), ...(flags['no-secrets'] && { noSecrets: true }) })
        return out(s, line(s))
      }
      if (sub === 'on' || sub === 'off') return out(await rpc('scheduleSet', { id, on: sub === 'on' }), `${id} ${sub}`)
      if (sub === 'copy') return (s => out(s, `${line(s)}\n(a copy of ${id}: off until laki schedule on ${s.id})`))(await rpc('scheduleCopy', { id }))
      if (sub === 'archive' || sub === 'restore') return out(await rpc('scheduleSet', { id, archived: sub === 'archive', ...(flags.force && { dependents: 'off' }) }), `${id} ${sub === 'archive' ? 'archived' : 'restored'}`)
      if (sub === 'run') {
        const r = await rpc('scheduleRun', { id }, ACTION_MS) // an extension's action is waited for
        return out(r, `${r.ok ? '✓' : '✗'} ${r.what}`)
      }
      if (sub === 'rm') return out((await rpc('scheduleRm', { id, ...(flags.force && { dependents: 'off' }) })) ?? { ok: true }, `removed ${id}`) // T9 --force: the tasks after it off
      if (sub === 'skip') {
        const s = await rpc('scheduleSkip', { id, ...(flags.undo && { off: true }) })
        return out(s, flags.undo ? `${id}: its next run goes ahead (${at(s.next)})` : `${id}: its run at ${at(s.skip)} skipped; the one after runs`)
      }
      if (sub === 'fail') return out(await rpc('scheduleFail', { why: [id, ...words].join(' '), from: caller() }), 'this run ends failed, with that') // W123: a run's own agent
      if (sub === 'release') {
        const r = await rpc('scheduleRelease', { run: id }, 120000) // T4: a fork's held run (laki schedule log has its id with --json)
        return out(r, `${r.ok ? '✓' : '✗'} ${r.what}`)
      }
      unknown('schedule', sub)
    }
    case 'flow':
    case 'flows':
    case 'workflow': {
      // workflows (experimental): laki flow [ls] | run <workflow> [project] <task…> [--ws <ws|.>] [--dry] [--set name=value…] | again <run> [--from <block>] | show|stop <run> | answer <run> <n> [words]
      const [sub = 'ls', id, ...words] = rest
      const { blockName, FLOW_ENDED } = await lazyFlows()
      const status = (r: FlowView | FlowRun) =>
        r.wait?.kind === 'hold' ? `paused before ${r.wait.end !== undefined ? 'the end' : r.cur}` : `${r.status}${!FLOW_ENDED.includes(r.status) && r.cur ? ` at ${r.cur}` : ''}${r.hold ? ', pausing after it' : ''}`
      if (sub === 'ls') {
        const list: WorkflowItem[] = await rpc('flowList', {})
        const runs: FlowView[] = (await rpc('state', { pick: ['flows'] })).flows ?? []
        return out({ workflows: list.map(({ text, blocks, ...w }) => w), runs }, [
          ...list.map(w => `${w.id}  ${w.source === 'project' ? `${w.project}'s` : w.source === 'builtin' ? 'template' : w.source}  ${w.name}${w.stats ? `  ${w.stats.runs} runs${w.stats.ok !== undefined ? `, ${Math.round(w.stats.ok * 100)}% ok` : ''}` : ''}${w.stats?.paused ? `  paused: ${w.stats.paused.why}` : ''}${w.problems.length ? `  ⚠ ${w.problems[0]}` : ''}`),
          ...(runs.length ? ['', ...runs.map(r => `${r.id}  ${status(r)}  ${r.name}: ${r.task}`)] : []),
        ].join('\n'))
      }
      // W10: a workflow as a clean file to share (stdout; what changed on stderr), and one imported: read and said first,
      // saved (yours, off) only with every input given by --set name=value
      if (sub === 'export') {
        if (!id) throw new Error('usage: laki workflow export <workflow> [project] > file.md')
        const r = await rpc<{ text: string; changes: string[] }>('flowExport', { id, ...(words[0] && { project: words[0] }), from: caller() })
        if (json) return out(r)
        process.stdout.write(r.text)
        if (r.changes.length) console.error(`Changed for sharing:\n${r.changes.map(c => `  ${c}`).join('\n')}`)
        return
      }
      if (sub === 'import') {
        if (!id) throw new Error('usage: laki workflow import <file.md> [--set name=value…]')
        const text = readFileSync(id === '-' ? 0 : id, 'utf8')
        type In = { name: string; kind: string; agent?: string; what?: string }
        const look = await rpc<{ name: string; inputs: In[]; summary: string[]; problems: string[] }>('flowImport', { text, from: caller() })
        const given = Object.fromEntries(sets.map(x => [x.slice(0, x.indexOf('=') < 0 ? x.length : x.indexOf('=')).trim(), x.includes('=') ? x.slice(x.indexOf('=') + 1) : '']))
        const missing = look.inputs.filter(i => !given[i.name]?.trim())
        const said = `${look.name}\n${look.summary.map(l => `  ${l}`).join('\n')}${look.inputs.length ? `\nInputs: ${look.inputs.map(i => `${i.name} (${i.kind === 'profile' ? `a ${i.agent} profile` : i.kind === 'secret' ? `a secret: ${i.what}` : i.kind === 'root' ? "a project's folder" : i.kind === 'home' ? 'your home folder' : 'a project'})`).join(', ')}` : ''}`
        if (missing.length) {
          out(look, `${said}\n\nNot imported: ${missing.map(i => `--set ${i.name}=…`).join(' ')} to give ${missing.length === 1 ? 'it' : 'them'}`)
          process.exit(1)
        }
        const r = await rpc<WorkflowItem>('flowImportSave', { text, inputs: given, from: caller() })
        return out(r, `${said}\n\nImported as ${r.id}, off: laki flow on ${r.id} lets its events and schedules start it`)
      }
      if (sub === 'run') {
        // --ws: a workspace you have (`.`: this tab's), its project unless one is named first
        const ws = flags.ws === '.' ? process.env.LAKI_WORKSPACE : typeof flags.ws === 'string' ? flags.ws : undefined
        if (flags.ws === '.' && !ws) throw new Error("--ws .: only in a Laki tab ($LAKI_WORKSPACE): name the workspace")
        const named = !ws || (await rpc('state', { pick: ['projects'] })).projects.some(p => p.id === words[0] || p.name === words[0])
        const [project, ...task] = named ? words : [undefined, ...words]
        const inputs = Object.fromEntries(sets.map(x => (x.includes('=') ? [x.slice(0, x.indexOf('=')).trim(), x.slice(x.indexOf('=') + 1)] : [x.trim(), '']))) // --set: its Start's inputs
        if ((flags.event || flags['event-json']) && flags['dry-run']) throw new Error("--dry-run is --simulate's: no --event (--dry tries its variables and only when: first)")
        if (flags.event || flags['event-json']) {
          // as if on an event: its name (else its on:), the payload from a file or stdin (else the last one heard, else a sample)
          if (!id) throw new Error('usage: laki flow run <workflow> [project] --event [<name>] [--event-json <file|->] [--ws <ws|.>] [--dry]')
          const file = flags['event-json']
          const payload = typeof file === 'string' ? JSON.parse(file === '-' ? readFileSync(0, 'utf8') : readFileSync(file, 'utf8')) : undefined
          const ask = { id, project, ws, ...(typeof flags.event === 'string' && { event: flags.event }), ...(payload && { payload }), ...(typeof flags.budget === 'string' && { budget: flags.budget }), ...(sets.length && { inputs }), caller: caller() }
          type Tried = { name: string; from: string; vars: Record<string, string>; when: { test: string; ok: boolean }[]; start: boolean; why?: string; run?: string }
          const said = (t: Tried) => [`${t.name} (${t.from === 'last' ? 'the last one heard' : t.from === 'given' ? 'yours' : 'a sample'})`, ...Object.entries(t.vars).map(([k, v]) => `  {{${k}}} ${v.length > 120 ? `${v.slice(0, 120)}…` : v}`), ...t.when.map(w => `${w.ok ? '✓' : '✗'} only when: ${w.test}`), t.start ? 'it starts' : `it doesn't start: ${t.why}`].join('\n')
          if (flags.dry) {
            const t: Tried = await rpc('flowEvent', ask)
            if (!t.start) return out(t, said(t))
            const r: Tried = await rpc('flowEvent', { ...ask, go: true, dry: true }, 180000)
            return out(r, `${said(r)}\n${r.run}  a dry run`)
          }
          const r: Tried = await rpc('flowEvent', { ...ask, go: true }, 180000)
          return out(r, `${r.run}  on ${r.name}`)
        }
        if (!id || (!project && !ws)) throw new Error('usage: laki flow run <workflow> [project] <task…> [--ws <ws|.>] [--dry] [--set name=value…] | --event [<name>] [--event-json <file|->] | --simulate [--from <run>] [--answer block=exit…]')
        if (flags.simulate || flags['dry-run']) {
          // W7: nothing runs: each block's way from --answer (once: every visit; again: one per visit, the last for the
          // rest), else --from's run, else it stops to ask. Exit 0 when it reaches a done end
          const ways: Record<string, string[]> = {}
          for (const a of answers) {
            const i = a.indexOf('=')
            if (i < 1) throw new Error(`--answer ${a}? block=exit`)
            ;(ways[a.slice(0, i).trim()] ??= []).push(a.slice(i + 1).trim())
          }
          const given = Object.fromEntries(Object.entries(ways).map(([k, v]) => [k, v.length === 1 ? v[0] : v]))
          let r: FlowRun = await rpc('flowStart', { workflow: id, project, ws, task: task.join(' '), ...(sets.length && { inputs }), simulate: { ...(typeof flags.from === 'string' && { from: flags.from }), ...(answers.length && { answers: given }) }, caller: caller() })
          for (let i = 0; i < 200 && r.status === 'running'; i++) r = await new Promise(ok => setTimeout(ok, 50)).then(() => rpc('flowGet', { id: r.id })) // it goes through at once, unless it asks
          const name = (b: string) => blockName(r.flow.blocks.find(x => x.id === b) ?? { id: b, kind: 'agent' })
          const asks = r.status === 'waiting' && r.wait && 'options' in r.wait ? [`asks: ${r.wait.question}`, ...r.wait.options.map((o, n) => `  ${n}. ${o}`), `(laki flow answer ${r.id} <n>)`] : []
          if (r.status !== 'done') process.exitCode = 1
          return out(r, [`${r.id}  simulated: ${status(r)}`, ...r.decisions.map(d => `${name(d.block)} → ${d.exit}: ${d.why}`), ...(r.sim?.sent.length ? ['', 'would be sent:', ...r.sim.sent.map(x => `${name(x.block)}${x.n > 1 ? ` (${x.n})` : ''}: ${x.what.replace(/\s+/g, ' ').slice(0, 160)}`)] : []), ...(asks.length ? ['', ...asks] : [])].join('\n'))
        }
        const r: FlowRun = await rpc('flowStart', { workflow: id, project, ws, task: task.join(' '), dry: !!flags.dry, ...(sets.length && { inputs }), ...(typeof flags.budget === 'string' && { budget: flags.budget }), caller: caller() }, 180000)
        return out(r, `${r.id}  ${status(r)}${r.ws ? `  in ${r.ws}` : ''}`)
      }
      if (sub === 'trash') {
        const list: { trash: string; id: string; name: string; path: string; at: number }[] = await rpc('flowTrash')
        return out(list, list.map(x => `${x.trash}  ${x.name}  ${new Date(x.at).toLocaleString()}  ${x.path}`).join('\n') || 'the trash is empty')
      }
      if (sub === 'restore') {
        if (!id) throw new Error('usage: laki flow restore <trash-id> (laki flow trash lists them)')
        const w: WorkflowItem = await rpc('flowRestore', { trash: id, caller: caller() })
        return out(w, `restored ${w.id}${w.path ? ` in ${w.path}` : ''}`)
      }
      if (sub === 'again') {
        // an ended run again (its task and inputs, the workflow as it is now), or --from a block: in its workspace, its state kept
        if (!id) throw new Error('usage: laki flow again <run> [--from <block>]')
        const r: FlowRun = await rpc('flowStart', { ...(typeof flags.from === 'string' ? { from: { run: id, block: flags.from } } : { again: id }), caller: caller() }, 180000)
        return out(r, `${r.id}  ${status(r)}${r.ws ? `  in ${r.ws}` : ''}`)
      }
      if (sub === 'show') {
        const r: FlowRun = await rpc('flowGet', { id })
        const ask = r.wait && 'options' in r.wait ? [`asks: ${r.wait.question}`, ...r.wait.options.map((o, n) => `  ${n}. ${o}`)] : []
        return out(r, [`${r.flow.name}: ${r.task}  ${status(r)}`, ...ask, '', ...r.decisions.map(d => `${blockName(r.flow.blocks.find(b => b.id === d.block) ?? { id: d.block, kind: 'agent' })} → ${d.exit}: ${d.why}`)].join('\n'))
      }
      if (sub === 'on') {
        // a paused one (5 failed runs in a row that started by themselves): events and schedules start it again
        if (!id) throw new Error('usage: laki flow on <workflow> [project]')
        const w: WorkflowItem | undefined = await rpc('flowPause', { id, project: words[0], on: true, caller: caller() })
        return out(w, w ? `${w.name} is on: events and its schedules start it again` : `${id} is gone: its pause is cleared`)
      }
      if (sub === 'answer') return out(await rpc('flowAnswer', { id, n: Number(words[0]), text: words.slice(1).join(' ') }), 'answered')
      if (sub === 'stop') return out(await rpc('flowStop', { id }), `stopped ${id}`)
      if (sub === 'pause' || sub === 'resume') {
        if (!id) throw new Error(`usage: laki flow ${sub} <run>`)
        const r: FlowRun = await rpc('flowHold', { id, on: sub === 'pause' })
        return out(r, `${id}  ${status(r)}`)
      }
      unknown('flow', sub)
    }
    case 'widget':
    case 'widgets': {
      const [sub = 'ls', id, action, ...arg] = rest
      const ws = typeof flags.ws === 'string' ? flags.ws : undefined // a per-workspace one's instance
      // F221: --ws as widget tools and widget tool both take it: a workspace's id (or its start), or its name
      const wsGiven = async () => {
        if (!ws) return
        const all = (await rpc('state', { pick: ['workspaces'] })).workspaces
        const some = [all.filter(w => w.id === ws), all.filter(w => w.name === ws), all.filter(w => w.id.startsWith(ws))].find(l => l.length) ?? []
        if (some.length !== 1) throw new Error(some.length ? `${ws} matches ${some.length} workspaces` : `no workspace ${ws}`)
        return some[0].id
      }
      if (sub === 'ls') {
        const list: WidgetView[] = (await rpc('state', { pick: ['widgets'] })).widgets ?? []
        const line = (w: WidgetView) => `${w.id}  ${w.on ? 'on ' : 'off'}  ${w.size.join('×')}  ${w.every ? `every ${w.every}m` : 'no fetch'}${w.scope ? '  per workspace' : ''}${w.project ? `  from ${w.project}${w.changed ? ' (changed: off until you look)' : ''}` : ''}  ${w.error ? `✗ ${w.error}` : w.at ? '✓' : ''}  ${w.dir}`
        return out(list, list.map(line).join('\n') || 'no widgets')
      }
      if (sub === 'reload') return out(await rpc('widgetReload'), 'reloaded')
      if (sub === 'kit') return kit(id)
      if (sub === 'dev') return dev(id)
      if (sub === 'new') {
        const name = rest.slice(1).join(' ')
        if (!name) throw new Error(`usage: laki widget new <name> [--kind ${(await import('../shared/widgetStarters.ts')).STARTER_KINDS.join('|')}] [--dir <folder>]`)
        const r: { id: string; dir: string; found: boolean; repo?: boolean; note?: string } = await rpc('widgetNew', { name, kind: typeof flags.kind === 'string' ? flags.kind : undefined, dir: typeof flags.dir === 'string' ? resolve(flags.dir) : undefined, from: caller() }, 130000)
        return out(r, [`made ${r.id} in ${r.dir}${r.repo ? `: the repo's, off until you look (laki widget what ${r.id})` : r.note ? `: ${r.note}` : r.found ? ': on, in Settings › Extensions' : ''}`, 'next:', `  laki widget dev ${r.dir}   reloads it as you save, prints each fetch`, `  laki widget check ${r.found ? r.id : r.dir}   says what's wrong with it`].join('\n'))
      }
      if (sub === 'check') {
        const at = id === undefined ? resolve('.') : existsSync(id) ? resolve(id) : undefined
        const r: { id?: string; problems: UiProblem[] } = await rpc('widgetCheck', { ...(at ? { dir: at } : { id }), run: !flags['no-run'], ws, from: caller() }, FETCH_MS)
        const bad = r.problems.some(p => p.level === 'error')
        out(r, r.problems.map(problemLine).join('\n') || 'nothing to check')
        if (bad) process.exitCode = 1
        return
      }
      // what turning it on runs, and its files' hash: laki widget on <id> --seen <hash> holds only for those files
      if (sub === 'what') {
        if (typeof flags.full === 'string') return (r => out(r, r.text))(await rpc<{ text: string }>('widgetFull', { id, file: flags.full })) // S10: a file the sheet cut, whole
        const r: { name: string; on: boolean; text: string; hash: string; since?: { says: string } } = await rpc('widgetWhat', { id })
        return out(r, `${r.name} (${r.on ? 'on' : 'off'})\n\n${r.since ? `${r.since.says}\n\nAll of it:\n\n` : ''}${r.text}\n\nlaki widget on ${id} --seen ${r.hash}`)
      }
      if (sub === 'on' || sub === 'off') return out(await rpc('widgetSet', { id, on: sub === 'on', ...(sub === 'on' && typeof flags.seen === 'string' && { seen: flags.seen }), from: caller() }), `${id} ${sub}`)
      if (sub === 'set') {
        // where it shows, its size, every, view, what it hides and its settings (key=value): an agent's too, never on
        if (!id) throw new Error('usage: laki widget set <id> [--place desk,side] [--size 2x1] [--every 5] [--view s|m|l] [--hide refresh,at|none] [key=value …]')
        const kv = [action, ...arg].filter(x => x !== undefined)
        const bad = kv.find(x => !/^[\w-]+=/.test(x))
        if (bad) throw new Error(`a setting as key=value, not ${bad}`)
        const size = typeof flags.size === 'string' ? cellsOf(flags.size) : undefined
        if (flags.size !== undefined && !size) throw new Error(`a size: across x down, e.g. 2x1 (not ${flags.size})`)
        if (flags.view !== undefined && !['s', 'm', 'l'].includes(String(flags.view))) throw new Error(`--view: s, m or l (not ${flags.view})`)
        const every = flags.every === undefined ? undefined : Number(flags.every)
        if (every !== undefined && !(every > 0)) throw new Error(`--every: minutes (not ${flags.every})`)
        const hide = typeof flags.hide === 'string' ? flags.hide.split(',').map(x => x.trim()) : undefined
        const r = await rpc<WidgetView>('widgetSet', {
          id,
          place: typeof flags.place === 'string' ? (flags.place.split(',').map(x => x.trim()).filter(Boolean) as WidgetPlace[]) : undefined, // '': its own again (the daemon checks each)
          size,
          every,
          view: typeof flags.view === 'string' ? (flags.view as WidgetSize) : undefined, // s, m or l: checked above
          hide: hide && { refresh: hide.includes('refresh'), at: hide.includes('at') },
          config: kv.length ? Object.fromEntries(kv.map(x => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)])) : undefined,
          from: caller(),
        })
        return out(r, `${id}: ${placesOf(r).join(', ')} · ${r.size.join('×')}${r.every ? ` · every ${r.every}m` : ''}${r.on ? '' : ' · off (only you turn it on)'}`)
      }
      if (sub === 'tools') {
        // what agents may call: each extension's actions with a tool, and its AGENTS.md
        type T = { tool: string; name: string; description: string; ask: string; scope?: string; agents?: string; input: { properties: Record<string, { type: string; enum?: unknown[]; description?: string }>; required: string[] } }
        const list: T[] = await rpc('widgetTools', { ws: (await wsGiven()) ?? process.env.LAKI_WORKSPACE })
        const field = (t: T, k: string, f: T['input']['properties'][string]) => `  ${k}: ${f.type === 'array' ? 'string[]' : f.type}${f.enum ? ` (${f.enum.join('|')})` : ''}${t.input.required.includes(k) ? ', required' : ''}${f.description ? ` · ${f.description}` : ''}`
        return out(list, list.map(t => [`${t.tool}  ${t.description}  (${t.name}${t.scope ? ', per workspace' : ''}, asks ${t.ask === 'always' ? 'every time' : t.ask})`, ...Object.entries(t.input.properties).map(([k, f]) => field(t, k, f)), ...(t.agents ? t.agents.split('\n').map(l => `  │ ${l}`) : [])].join('\n')).join('\n\n') || 'no tools: an extension that is on with an action that has a "tool"')
      }
      if (sub === 'tool') {
        // one tool, from this tab's workspace ($LAKI_WORKSPACE, $LAKI_TAB): the user may be asked first
        if (!id || !action) throw new Error("usage: laki widget tool <id> <action> [json input] [--ws <workspace>]")
        let input: unknown = {}
        try {
          if (arg.length) input = JSON.parse(arg.join(' '))
        } catch {
          throw new Error(`not JSON: ${arg.join(' ').slice(0, 80)}`)
        }
        const r: { ok: boolean; output: string; error?: string; note?: string } = await rpc('widgetToolCall', { id, action, input, from: { ws: (await wsGiven()) ?? process.env.LAKI_WORKSPACE, tab: process.env.LAKI_TAB } }, ACTION_MS)
        if (json) return out(r)
        process.stdout.write(r.output)
        if (r.note) console.error(r.note)
        if (!r.ok) (console.error(`✗ ${r.error}`), (process.exitCode = 1))
        return
      }
      // a line in its log from a hook or a cron job: never fails a script (its log off: nothing written, exit 0)
      if (sub === 'log') {
        const text = [action, ...arg].filter(x => x !== undefined).join(' ')
        if (!id || !text.trim()) throw new Error('usage: laki widget log <id> [--level debug|info|warn|error] [--ws <workspace>] <text…>')
        try {
          const r: { kept: boolean; note?: string } = await rpc('widgetLog', { id, text, level: typeof flags.level === 'string' ? flags.level : undefined, ws })
          if (r.note) console.error(r.note)
          return json ? out(r) : undefined
        } catch (e) {
          return void console.error(`laki widget log: ${(e as Error).message}`)
        }
      }
      // its log: the last -n lines (100), -f following it as lines come
      if (sub === 'logs') {
        if (!id) throw new Error('usage: laki widget logs <id> [-n 100] [-f] [--level error] [--ws <workspace>] [--json]')
        type R = { on: boolean; lines: WidgetLogLine[]; next: number; file: string }
        const q = { id, level: typeof flags.level === 'string' ? flags.level : undefined, ws }
        const show = (l: WidgetLogLine) => console.log(json ? JSON.stringify(l) : `${new Date(l.at).toLocaleTimeString([], { hour12: false })} ${l.level.padEnd(5)} ${l.src}${l.ws ? ` (${l.ws})` : ''}  ${l.text}`)
        let r: R = await rpc('widgetLogs', { ...q, limit: Math.max(1, Number(flags.n) || 100) })
        if (!r.lines.length && !flags.f) console.error(r.on ? 'nothing logged yet' : `no log: it's off (Settings › Extensions › ${id} › Keep a log)`)
        r.lines.forEach(show)
        while (flags.f) {
          await new Promise(f => setTimeout(f, 1000))
          const since = r.next
          r = await rpc('widgetLogs', { ...q, since })
          if (r.next < since) r = await rpc('widgetLogs', { ...q, since: 0 }) // cleared and begun again
          r.lines.forEach(show)
        }
        return
      }
      if (sub === 'emit') {
        // an event of your own: custom.<name>, its data as an argument or on stdin (-); from an extension's command, its
        // LAKI_WIDGET and the event it handles (LAKI_EVENT_HOPS: a loop stops)
        if (!id) throw new Error('usage: laki widget emit <name> [json | -] [--ws <workspace>]')
        const text = action === '-' ? await stdinText() : [action, ...arg].filter(x => x !== undefined).join(' ')
        let data: unknown
        try {
          data = text.trim() ? JSON.parse(text) : undefined
        } catch {
          throw new Error(`not JSON: ${text.trim().slice(0, 80)}`)
        }
        const r = await rpc('widgetEmit', { name: id, data, ws: ws ?? process.env.LAKI_WORKSPACE, from: { ...caller(), widget: process.env.LAKI_WIDGET }, hops: process.env.LAKI_EVENT_HOPS, agent: process.env.LAKI_EVENT_AGENT })
        return out(r, r.ok ? `${r.event}: ${[...(r.widgets ?? []), ...(r.flows ?? []).map((f: string) => `workflow ${f}`)].join(', ') || 'nothing answers it'}` : `✗ ${r.dropped}`)
      }
      if (sub === 'events') {
        const r = (await rpc('widgetEvents', {})) as EventSent[]
        const line = (e: EventSent) => [new Date(e.at).toLocaleTimeString(), e.event, e.ws && `ws ${e.ws}`, e.from?.widget && `from ${e.from.widget}`, e.from?.agent && `by ${e.from.agent}`, e.hops && `${e.hops} hops`, `→ ${[...e.widgets, ...e.flows.map(f => `workflow ${f}`)].join(', ') || 'nothing'}`, ...(e.refused ?? []).map(x => `✗ ${x}`), ...(e.dropped ?? []).map(x => `✗ dropped by ${x} (queue full)`)].filter(Boolean).join('  ')
        return out(r, r.map(line).join('\n') || 'no events yet')
      }
      if (sub === 'store') {
        // M1: its own store, from its commands ($LAKI_WIDGET, a per-workspace one's $LAKI_WORKSPACE): a value as JSON,
        // else as text; get prints a text as it is
        const op = id === 'rm' ? 'delete' : id
        const ext = typeof flags.widget === 'string' ? flags.widget : process.env.LAKI_WIDGET
        if (!ext || !['get', 'set', 'delete', 'keys'].includes(op ?? '') || (op !== 'keys' && !action)) throw new Error("usage: laki widget store get|rm <key> | set <key> [json | -] | keys  (in an extension's command; else --widget <id>)")
        let value: unknown
        if (op === 'set') {
          const text = !arg.length || arg[0] === '-' ? (await stdinText()).replace(/\n$/, '') : arg.join(' ')
          try {
            value = JSON.parse(text)
          } catch {
            value = text
          }
        }
        const r = await rpc('widgetStore', { id: ext, op, key: action, value, ws: ws ?? process.env.LAKI_WORKSPACE, from: caller() })
        return out(r, op === 'keys' ? (r.keys ?? []).join('\n') : op === 'get' ? (!('value' in r) ? '' : typeof r.value === 'string' ? r.value : JSON.stringify(r.value)) : 'ok')
      }
      if (sub === 'push') {
        // its data from a cron job, a git hook, CI: JSON as an argument, or on stdin (- or none)
        if (!id) throw new Error('usage: laki widget push <id> [json | -] [--ws <workspace>] [--merge]')
        const text = action === undefined || action === '-' ? await stdinText() : [action, ...arg].join(' ')
        let data: unknown
        try {
          data = JSON.parse(text)
        } catch {
          throw new Error(`not JSON: ${text.trim().slice(0, 80) || '(nothing)'}`)
        }
        return out(await rpc('widgetPush', { id, data, ws, merge: !!flags.merge }), `pushed to ${id}${ws ? ` (${ws})` : ''}`)
      }
      if (sub === 'run') {
        const r = await rpc('widgetRun', { id, ws, from: caller() }, FETCH_MS)
        return out(r, r.ok ? 'fetched' : `✗ ${r.error}`)
      }
      if (sub === 'render') {
        const html: string | null = await rpc('widgetRender', { id, full: !!flags.full, ws })
        return out(html, html ?? `${id} has no ${flags.full ? 'full' : 'preview'} view`)
      }
      if (sub === 'trash') {
        const list: { trash: string; id: string; name: string; from: string; at: number }[] = await rpc('widgetTrash')
        return out(list, list.map(x => `${x.trash}  ${x.name}  ${new Date(x.at).toLocaleString()}  ${x.from}`).join('\n') || 'the trash is empty')
      }
      if (sub === 'restore') {
        if (!id) throw new Error('usage: laki widget restore <trash-id> (laki widget trash lists them)')
        const w = await rpc<WidgetView & { note?: string }>('widgetRestore', { trash: id, from: caller() })
        return out(w, `restored ${w.id}${w.dir ? ` in ${w.dir}` : ''}${w.on ? ', on' : ''}${w.note ? `\n${w.note}` : ''}`)
      }
      // F300: from GitHub, a Git URL or a bundle; its update; a bundle of one
      if (sub === 'install') {
        if (!id) throw new Error('usage: laki widget install <owner/repo[#ref][:folder] | https Git URL | file.laki-ext.tgz> [--id <id>]')
        const source = id.endsWith('.tgz') && !id.startsWith('~') ? resolve(id) : id
        const r = await rpc<{ id: string; from: string; commit?: string }>('widgetInstall', { source, ...(typeof flags.id === 'string' && { id: flags.id }), from: caller() }, 300_000)
        return out(r, `installed ${r.id} from ${r.from}${r.commit ? ` at ${r.commit.slice(0, 12)}` : ''}, off: laki widget what ${r.id} shows what it runs, then laki widget on ${r.id} --seen <hash>`)
      }
      if (sub === 'update') {
        const all = flags.all ? ((await rpc<{ widgets?: WidgetView[] }>('state', { pick: ['widgets'] })).widgets ?? []).filter(w => w.origin?.git).map(w => w.id) : id ? [id] : []
        if (!flags.all && !id) throw new Error('usage: laki widget update <id> | --all')
        if (!all.length) return out([], 'none was installed from Git')
        const rows: { id: string; updated?: boolean; commit?: string; off?: boolean; error?: string }[] = []
        for (const x of all) rows.push(await rpc<{ id: string; updated: boolean; commit?: string; off?: boolean }>('widgetUpdate', { id: x, from: caller() }, 300_000).catch((e: Error) => ({ id: x, error: e.message })))
        if (rows.some(r => r.error)) process.exitCode = 1
        return out(flags.all ? rows : rows[0], rows.map(r => (r.error ? `✗ ${r.id}: ${r.error}` : !r.updated ? `${r.id}: up to date (${r.commit?.slice(0, 12)})` : `${r.id}: updated to ${r.commit?.slice(0, 12)}${r.off ? `, off until you look: laki widget what ${r.id}` : ''}`)).join('\n'))
      }
      if (sub === 'export') {
        if (!id) throw new Error('usage: laki widget export <id> [--out <file.laki-ext.tgz>]')
        const r = await rpc<{ path: string; bytes: number; files: number }>('widgetExport', { id, ...(typeof flags.out === 'string' && { out: resolve(flags.out) }), from: caller() }, 120_000)
        return out(r, `${r.path} (${r.files} files, ${Math.ceil(r.bytes / 1024)} KB): laki widget install it on another Mac`)
      }
      if (sub === 'remix') {
        if (!id) throw new Error('usage: laki widget remix <id> [new-id]')
        const r: { id: string } = await rpc('widgetRemix', { id, newId: action || undefined })
        return out(r, `made ${r.id}, a copy of ${id}: yours, off (laki widget on ${r.id})`)
      }
      if (sub === 'action') {
        const r = await rpc('widgetAction', { id, action, arg: arg.join(' '), ws, from: caller() }, ACTION_MS) // an agent's: you may be asked first
        return out(r, r.ok ? r.out || [r.toast, r.modal?.title, r.modal?.text].filter(Boolean).join('\n') || 'done' : `✗ ${r.error}`) // what the app would show
      }
      unknown('widget', sub)
    }
    case 'bot': {
      const [sub = 'ls', name, ...words] = rest
      const view = async () => await rpc<{ bots?: BotView[]; workspaces: { id: string; name?: string; branch?: string; archived?: boolean; fromBot?: { id: string }; keptBy?: { id: string } }[]; schedules?: { id: string; name?: string; prompt: string; when?: string; on?: boolean; askBot?: string }[] }>('state')
      const named = async () => {
        if (!name) throw new Error(`which bot? laki bot ${sub} <name> (laki bot ls lists them)`)
        const v = await view()
        const b = v.bots?.find(x => x.id === name) ?? v.bots?.find(x => x.name.toLowerCase() === name.toLowerCase())
        if (!b) throw new Error(`no bot ${name}: laki bot ls${v.bots ? '' : ' (Bots are off, or none yet: Settings › General › Pages)'}`)
        return { b, v }
      }
      const str = (k: string) => (typeof flags[k] === 'string' ? (flags[k] as string) : undefined)
      const o = { about: str('about'), instructions: str('instructions'), goal: str('goal'), backend: str('backend'), preset: str('profile'), icon: str('icon'), group: str('group') }
      const opts = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))
      if (sub === 'pause' || sub === 'resume') return (r => out(r, r.paused ? 'bots paused (laki bot resume)' : 'bots resumed'))(await rpc<{ paused: boolean }>('botsPause', { on: sub === 'pause' })) // R15
      if (sub === 'unfollow') { // W54: its name is the workspace's
        if (!name) throw new Error('which workspace? laki bot unfollow <ws>')
        return out(await rpc<unknown>('botKeepOff', { ws: name, from: caller() }), `took ${name} back`)
      }
      if (sub === 'owner') return (r => out(r, r.path))(await rpc<{ text: string; path: string }>('botOwner')) // A11: About you's file (--json: its text too)
      if (sub === 'tell') return (r => out(r, `told ${r.told}${r.sent ? `, ${r.sent.length} file(s) to ${r.inbox ?? 'its'}${r.inbox ? "'s" : ''} inbox` : ''}`))(await rpc<{ told: string; sent?: string[]; inbox?: string }>('botTell', { text: [name, ...words].join(' '), from: caller(), ...(typeof flags.to === 'string' && { to: flags.to }), ...(tellFiles.length && { files: tellFiles }) })) // its workspace's bot: an agent's tab's
      if (sub === 'ls') {
        const bots = (await view()).bots ?? []
        return out(bots, bots.map((b: BotView) => `${{ working: '●', asks: '?', idle: ' ' }[b.state]} ${b.name}${b.off ? ' (off)' : ''}${b.over ? ` (over its spend a ${b.capMonthNow?.over ? 'month' : 'day'})` : ''}  ${AI_BACKENDS[b.backend ?? 'openrouter']}${b.goal ? `  goal: ${b.goal}` : ''}${b.last ? `  ${b.last}` : ''}`).join('\n') || 'no bots yet: laki bot new <name> (Bots: Settings › General › Pages)')
      }
      if (sub === 'restore') { // A191
        const { bots } = await rpc<{ bots: { key: string; name: string; at: number }[] }>('botTrashList')
        const want = [name, ...words].join(' ').trim()
        if (!want) return out(bots, bots.map(b => `${b.name}  deleted ${new Date(b.at).toLocaleString()}`).join('\n') || 'no deleted bots')
        const hit = bots.find(b => b.key === want) ?? bots.find(b => b.name.toLowerCase() === want.toLowerCase()) // newest first
        if (!hit) throw new Error(`no deleted bot ${want}${bots.length ? `: ${bots.map(b => b.name).join(', ')}` : ''}`)
        const r = await rpc<{ name: string; routines: number; lost?: number; secrets?: string[] }>('botRestore', { key: hit.key })
        return out(r, `${r.name} is back, off (laki bot on "${r.name}" turns it on)${r.routines ? `; ${r.routines} routine${r.routines === 1 ? '' : 's'} on again` : ''}${r.lost ? `; ${r.lost} of its projects ${r.lost === 1 ? 'is' : 'are'} gone` : ''}${r.secrets ? `; its secrets need their values again: ${r.secrets.join(', ')}` : ''}`)
      }
      if (sub === 'new') {
        const b = await rpc<BotView>('botAdd', { name: [name, ...words].join(' '), ...opts })
        return out(b, `made ${b.name}`)
      }
      // K1: a bot from a file (laki bot export makes one): at Laki only, its routines off
      if (sub === 'import') {
        if (!name) throw new Error('which file? laki bot import <file.json>')
        const r = await rpc<{ id: string; name: string; missed?: string[]; skipped?: string[]; routines: number }>('botImport', { file: readFileSync(resolve(name), 'utf8') })
        return out(r, [`made ${r.name}${r.routines ? ` with ${r.routines} routine(s), off` : ''}`, ...(r.missed ?? []).map(m => `  not on this Mac: ${m}`), ...(r.skipped ?? []).map(m => `  skipped ${m}`)].join('\n'))
      }
      const { b, v } = await named()
      // F74: --thread: an open thread of its, by id or its exact title
      const threadOf = () => {
        const q = str('thread')
        if (q === undefined) return undefined
        const open = (b.threads ?? []).filter(t => !t.archived)
        const hits = open.some(t => t.id === q) ? [q] : open.filter(t => t.title === q).map(t => t.id)
        if (hits.length !== 1) throw new Error(`${hits.length ? `${hits.length} open threads are called “${q}”: pick one by its id.` : `no open thread “${q}” of ${b.name}.`}${open.length ? ` Open:\n${open.map(t => `  ${t.id}  ${t.title}`).join('\n')}` : ' None is open'}`)
        return hits[0]
      }
      if (sub === 'set') {
        // R11: --fresh daily@04:00 | turns:40 | context:70 | never (several: comma between), --summarize with it
        const fresh = str('fresh')?.split(',').map(x => x.trim()).filter(Boolean)
        const bad = fresh?.find(x => !/^(daily@\d\d:\d\d|turns:\d+|context:\d+|never)$/.test(x))
        if (fresh && (!fresh.length || bad)) throw new Error(`--fresh: daily@04:00, turns:40, context:70 or never (not ${bad ?? 'nothing'})`)
        const rotate = fresh && (fresh.includes('never') ? null : Object.assign({}, ...fresh.map(x => (([k, v]) => (k.startsWith('daily') ? { at: x.slice(6) } : { [k]: Number(v) }))(x.split(':'))), flags.summarize ? { summarize: true } : {}))
        // L3: --quiet 22:00-08:00|off, --notify all|asks|off, --wake-model <id>|off, --cap <usd>|off, --snooze 2h|off
        const q = str('quiet')
        if (q && q !== 'off' && !/^\d\d:\d\d-\d\d:\d\d$/.test(q)) throw new Error('--quiet 22:00-08:00, or off')
        // a slip (80usd) is refused: sent as it is, NaN is JSON's null, which takes the limit away
        const usd = (k: string) => {
          const v = str(k)
          if (v && v !== 'off' && !Number.isFinite(Number(v))) throw new Error(`--${k}: dollars, as 5, or off`)
          return v ? (v === 'off' ? null : Number(v)) : undefined
        }
        const [cap, capMonth] = [usd('cap'), usd('cap-month')]
        const snooze = str('snooze')
        const snoozeMs = snooze ? snoozeOf(snooze) : 0
        if (snoozeMs === undefined) throw new Error('--snooze 2h, 30m, or off')
        const more = { ...(q && { quiet: q === 'off' ? null : { from: q.slice(0, 5), to: q.slice(6) } }), ...(str('notify') && { notify: str('notify') as 'all' | 'asks' | 'off' }), ...(str('wake-model') && { wakeModel: str('wake-model') === 'off' ? '' : str('wake-model') }), ...(cap !== undefined && { cap }), ...(capMonth !== undefined && { capMonth }), ...(snooze && { snooze: snoozeMs ? Date.now() + snoozeMs : null }) }
        const r = await rpc('botSet', { id: b.id, ...opts, ...more, ...(rotate !== undefined && { rotate }), ...(flags.pin && { pinned: true }), ...(flags.unpin && { pinned: false }), ...(flags.rail && { railPin: true }), ...(flags['no-rail'] && { railPin: false }) })
        return out(r, `${b.name} changed`)
      }
      if (sub === 'on' || sub === 'off') return out(await rpc('botSet', { id: b.id, off: sub === 'off' }), `${b.name} ${sub}`)
      // K1, K2: its file (to a file, else printed), a copy of it
      if (sub === 'export') {
        const f = await rpc('botExport', { id: b.id })
        if (!words[0]) return console.log(JSON.stringify(f, null, 2))
        writeFileSync(resolve(words[0]), JSON.stringify(f, null, 2))
        return out(f, `wrote ${resolve(words[0])}`)
      }
      if (sub === 'copy') return (r => out(r, `made ${r.name}`))(await rpc<{ name: string }>('botCopy', { id: b.id }))
      // L1: its memory (yours: -, what it learned: ·), or a line added as yours
      if (sub === 'memory') {
        if (words[0] === 'add') {
          const text = words.slice(1).join(' ')
          if (!text) throw new Error(`what? laki bot memory ${b.name} add "<line>"`)
          return out(await rpc('botSet', { id: b.id, memoryAdd: text }), `${b.name} remembers it`)
        }
        const m = b.memory ?? []
        return out(m, m.map(x => `${x.auto ? '·' : '-'} ${x.text}`).join('\n') || `nothing yet: laki bot memory ${b.name} add "<line>"`)
      }
      // L2: its chat's last messages (--last n, 20), a search of its chats
      if (sub === 'chat') {
        const n = Math.max(1, Number(str('last') ?? 20) || 20)
        const th = threadOf()
        const msgs = (await rpc<{ chat: AiMsg[] }>('aiState', { chat: `bot:${b.id}${th ? `:${th}` : ''}` })).chat.filter(m => m.role === 'user' || m.role === 'ai').slice(-n)
        return out(msgs, msgs.map(m => `${m.role === 'ai' ? `${b.name}:` : m.laki ? 'Laki:' : m.from ? `${m.from.name}:` : 'You:'} ${m.text}`).join('\n\n') || 'no messages yet')
      }
      if (sub === 'search') {
        const q = words.join(' ')
        const r = await rpc<{ where: string; title?: string; at: number; role: string; text: string }[]>('botSearch', { id: b.id, q })
        return out(r, r.map(h => `${h.at ? new Date(h.at).toLocaleString() : ''}  ${h.where === 'thread' ? `thread “${h.title}”` : h.where === 'previous' ? 'a previous chat' : 'chat'}  ${h.role === 'ai' ? b.name : 'you'}: ${h.text}`).join('\n') || `nothing with “${q}”`)
      }
      // L3: what it spent today and this month (its asks, its workspaces' agents), against its Spend a day
      if (sub === 'cost') {
        type Sum = { usd: number; tokens: number }
        const r = await rpc<{ today: { own: Sum; ws: Sum }; month: { own: Sum; ws: Sum }; spent: number; at?: number; atMonth?: number; spentMonth?: number; plan?: true }>('botCost', { id: b.id })
        if (flags.by) {
          const s = await rpc<BotSpendBy>('botSpendBy', { id: b.id }) // A194
          return out(s, s.by.length ? [`its own turns, the last ${s.days} days:`, ...s.by.map(x => `  ${WHY_WORDS[x.why].padEnd(20)} ${String(x.turns).padStart(4)}  $${x.usd.toFixed(2)}`), ...(s.quiet ? [`${s.quiet} of its ${s.wakes} wake-ups found nothing new`] : [])].join('\n') : 'no turns in the last 7 days')
        }
        const row = (k: 'today' | 'month') => `${k}: $${(r[k].own.usd + r[k].ws.usd).toFixed(2)} (its asks $${r[k].own.usd.toFixed(2)}, its workspaces $${r[k].ws.usd.toFixed(2)})`
        return out(r, [row('today'), row('month'), r.at !== undefined ? `spend a day: $${r.spent.toFixed(2)} of $${r.at}` : 'spend a day: no limit (laki bot set <name> --cap 5)', ...(r.atMonth !== undefined ? [`spend a month: $${(r.spentMonth ?? 0).toFixed(2)} of $${r.atMonth}`] : []), ...(r.plan ? ['some asks ran on a plan: no dollars for them'] : [])].join('\n'))
      }
      if (sub === 'rm') return out(await rpc('botRm', { id: b.id }), `deleted ${b.name}: laki bot restore "${b.name}" brings it back within 30 days, but for its secrets`)
      if (sub === 'ask') {
        const text = words.length === 1 && words[0] === '-' ? await dashText(`laki bot ask ${b.name}`, 'nothing to ask') : words.join(' ')
        if (!text) throw new Error(`what for? laki bot ask ${b.name} "<task>"`)
        const thread = threadOf()
        const r = await rpc<{ text?: string; queued?: number; asked?: true }>('botAsk', { id: b.id, text, from: caller(), ...(thread && { thread }), ...(flags['no-wait'] && { wait: false }) }, 660000)
        const at = thread ? `its thread “${b.threads!.find(t => t.id === thread)!.title}”` : 'its chat'
        return out(r, r.queued ? `queued in ${at} (${r.queued} waiting): ${b.name} is answering` : r.asked ? `asked in ${at}: laki bot chat ${b.name}${thread ? ` --thread ${thread}` : ''}` : (r.text ?? ''))
      }
      // F74: its tasks with their ids (the first characters that tell them apart, 4 at least), and yours to add, tick or give
      if (sub === 'tasks') {
        const list = b.tasks ?? []
        const short = (id: string) => { let n = 4; while (n < id.length && list.some(t => t.id !== id && t.id.startsWith(id.slice(0, n)))) n++; return id.slice(0, n) }
        const [op, ref, to] = words
        if (op === 'add') {
          const text = words.slice(1).join(' ')
          if (!text) throw new Error(`which task? laki bot tasks ${b.name} add "<text>"`)
          const r = await rpc<{ task: BotTask }>('botTask', { id: b.id, op: 'add', text, ...(str('pri') && { pri: str('pri') }), ...(str('due') && { due: str('due') }), from: caller() })
          return out(r.task, `added ${r.task.id.slice(0, 4)}: ${r.task.text}`)
        }
        if (op === 'done' || op === 'give') {
          const hits = ref ? list.filter(t => t.id.startsWith(ref)) : []
          if (hits.length !== 1) throw new Error(hits.length ? `${ref} is ${hits.length} tasks: ${hits.map(t => short(t.id)).join(', ')}` : `which task? laki bot tasks ${b.name} lists them${ref ? ` (none starts with ${ref})` : ''}`)
          if (op === 'done') return out(await rpc<unknown>('botTask', { id: b.id, op, task: hits[0].id, from: caller() }), `done: ${hits[0].text}`)
          if (!to) throw new Error(`to whom? laki bot tasks ${b.name} give ${ref} <bot|me>`)
          return (r => out(r, `gave it to ${r.to}: ${hits[0].text}${(r.stayed ?? []).map(s => `\n  ${s.name ?? s.ws} stays with ${b.name}: ${s.why}`).join('')}`))(await rpc<{ to: string; stayed?: { ws: string; name?: string; why: string }[] }>('botTaskGive', { id: b.id, task: hits[0].id, to: words.slice(2).join(' '), from: caller() }))
        }
        if (op) unknown('bot', `tasks ${b.name} ${op}`)
        const long = (ms: number) => (ms < 3600e3 ? `${Math.max(1, Math.round(ms / 60e3))} min` : ms < 2 * 86400e3 ? `${Math.round(ms / 3600e3)} h` : `${Math.round(ms / 86400e3)} days`)
        const on = { agent: 'an agent', ci: 'CI', review: 'a review', you: 'you', time: 'a time' }
        const row = (x: BotTask) => `${short(x.id)} ${{ open: '[ ]', waiting: '[…]', done: '[x]' }[x.state]} ${x.pri ? `(${x.pri}) ` : ''}${x.text}${x.due && x.state !== 'done' ? `  ${x.due < Date.now() ? 'overdue: ' : ''}due ${new Date(x.due).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : ''}${x.state === 'waiting' ? `  waits${x.waitOn ? ` on ${on[x.waitOn]}` : ''}${x.waitAt ? ` for ${long(Date.now() - x.waitAt)}` : ''}${x.waitNote ? `: ${x.waitNote}` : ''}` : ''}${x.state !== 'done' && x.after?.length ? `  after ${x.after.map(short).join(', ')}` : ''}`
        return out(list, list.map(row).join('\n') || 'no tasks')
      }
      if (sub === 'follow') { // W54
        if (!words[0]) throw new Error(`which workspace? laki bot follow ${b.name} <ws> [note]`)
        return (r => out(r, `gave ${r.ws} to ${r.bot}`))(await rpc<{ bot: string; ws: string }>('botKeepWs', { id: b.id, ws: words[0], ...(words[1] && { note: words.slice(1).join(' ') }), from: caller() }))
      }
      if (sub === 'stop') return out(await rpc<unknown>('botStop', { id: b.id, from: caller() }), `${b.name} stopped: it follows no workspace until your next message`)
      if (sub === 'workspaces') {
        const ws = v.workspaces.filter(w => w.fromBot?.id === b.id || w.keptBy?.id === b.id)
        return out(ws, ws.map(w => `${w.name || w.branch || w.id}${w.archived ? ' (archived)' : ''}${w.fromBot?.id === b.id ? '' : ' (given)'}`).join('\n') || 'none started')
      }
      if (sub === 'routines') {
        const rs = (v.schedules ?? []).filter(x => x.askBot === b.id)
        return out(rs, rs.map(x => `${x.on === false ? '○' : '●'} ${x.name || x.prompt}  ${x.when ?? ''}`).join('\n') || 'no routines')
      }
      // L8: laki bot artifacts <name> add <file>…: yours, into its artifacts (from/you/<day>), 25 MB each
      if (sub === 'artifacts' && words[0] === 'add') {
        if (!words[1]) throw new Error(`which file? laki bot artifacts ${b.name} add <file>…`)
        const saved: string[] = []
        for (const f of words.slice(1)) saved.push((await rpc<{ saved: string }>('botFileAdd', { id: b.id, name: basename(f), data: readFileSync(f).toString('base64') }, 120000)).saved)
        return out(saved, saved.map(s => `added ${s}`).join('\n'))
      }
      if (sub === 'artifacts') {
        const r = await rpc<{ path: string; from: string }[]>('botArtifacts', { id: b.id })
        return out(r, r.map(f => `${f.from}  ${f.path}`).join('\n') || 'no files yet')
      }
      if (sub === 'vault') {
        const r = await rpc<{ secrets: { name: string; note?: string; sites: string[] }[]; where: string }>('botVault', { id: b.id })
        return out(r, [...r.secrets.map(x => `${x.name}  ${x.sites.join(', ')}${x.note ? `  ${x.note}` : ''}`), r.secrets.length ? `kept in ${r.where}` : 'no secrets: add one in the app (its Settings › Vault)'].join('\n'))
      }
      unknown('bot', sub)
    }
    case 'backends': {
      if (rest[0] === 'test') {
        if (!rest[1]) throw new Error('which? laki backends test <id> (laki backends lists them)')
        const r = await rpc<{ text: string; ms: number }>('aiBackendTest', { id: rest[1] }, 600000)
        return out(r, `${r.text} (${(r.ms / 1000).toFixed(1)} s)`)
      }
      const rows = await rpc<AiBackendRow[]>('aiBackends')
      const tg = { yes: 'Telegram: yes', full: 'Telegram: Full access only', no: 'Telegram: no' }
      return out(rows, rows.map(r => `${r.ready ? '✓' : '✗'} ${r.id.padEnd(22)} ${r.label}${r.ready ? '' : `: ${r.why}`}  (${r.pays === 'tokens' ? 'per token' : r.pays === 'plan' ? 'your plan' : 'your server'}, ${tg[r.telegram]})${r.usedBy.length ? `  used by ${r.usedBy.join(', ')}` : ''}`).join('\n'))
    }
    case 'ai': {
      const [sub] = rest
      const money = (n?: number) => (n === undefined ? '' : `$${n.toFixed(4)}`)
      if (sub === 'new') return out(await rpc('aiNew'), 'a new conversation')
      if ((!rest.length && !flags.image) || sub === 'log') {
        const a: { chat: AiMsg[]; calls: AiCall[]; totals: AiTotals } = await rpc('aiState')
        if (!rest.length) return out(a.chat, a.chat.map(m => `${{ user: '>', ai: '', tool: '  ·', error: '  ✗' }[m.role]} ${m.text}`.trim()).join('\n') || 'no conversation yet: laki ai <ask>')
        const t = (k: 'today' | 'month') => `${k}: ${a.totals[k].calls} calls, ${a.totals[k].in} in / ${a.totals[k].out} out, ${money(a.totals[k].cost)}`
        return out(a, [t('today'), t('month'), ...a.calls.map(c => `${new Date(c.at).toLocaleString()}  ${c.ok ? '✓' : '✗'}  ${c.backend} ${c.model}  ${c.in}/${c.out}${c.cachedIn ? ` (${c.cachedIn} cached)` : ''}  ${money(c.cost)}  ${(c.ms / 1000).toFixed(1)}s  ${c.ask}`)].join('\n'))
      }
      // an image goes through the daemon's images folder: the only one the AI may send to a model
      const img = typeof flags.image === 'string' ? [await rpc('imageSave', { data: readFileSync(flags.image).toString('base64'), ext: extname(flags.image).slice(1).toLowerCase() })] : []
      const r = await rpc('aiAsk', { text: rest.join(' '), images: img }, 600000)
      return out(r, r.text)
    }
    default:
      unknown('', cmd)
  }
}

main().catch(e => {
  console.error(`laki: ${e.message}`)
  process.exit(1)
})
