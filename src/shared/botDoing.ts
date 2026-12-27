// U167: what a bot does now, or did last, in one line: "Checking PR #26", "Working · last: updated its tasks",
// "Waiting for fix-cart / claude". From a closed list of tools alone: what crosses to the window is a key, a workspace's
// id and times, never a word of a call's arguments, its result or the model's text; a tool not listed says nothing. The
// daemon keeps the records (daemon/botDoing.ts). Pure: test/bot-doing.test.ts
import { botIn, botLiveWork, followOf } from './botLive.ts'
import { maskSecrets } from './secrets.ts'
import { limitWords } from './botHold.ts'
import { AI_BACKENDS, type BotView, type TabView, type WorkspaceView } from './types.ts'

export type DoingRec = { key: string; ws?: string; thread?: string; at: number; end?: number; failed?: true }
export type BotDoing = { now?: DoingRec[] /* the newest at each of its chats at work, newest first */; last?: DoingRec[] /* 3 at most, the newest first */ }

// each key's words: as it goes on, once it's done. of: what a workspace adds to it
type Says = readonly [now: string, done: string, of?: 'pr' | 'in']
const SAYS: Record<string, Says> = {
  look: ['Looking at your workspaces', 'Looked at your workspaces'],
  start: ['Starting a workspace', 'Started a workspace'],
  tab: ['Opening a tab', 'Opened a tab', 'in'],
  message: ['Messaging an agent', 'Messaged an agent', 'in'],
  ask: ['Asking an agent', 'Asked an agent', 'in'],
  wait: ['Waiting for an agent', 'Waited for an agent', 'in'],
  screen: ['Reading an agent’s screen', 'Read an agent’s screen', 'in'],
  diff: ['Reading the changes', 'Read the changes', 'in'],
  pr: ['Checking PR', 'Checked PR', 'pr'],
  rerun: ['Rerunning checks', 'Reran checks', 'pr'],
  comment: ['Commenting on a PR', 'Commented on a PR', 'pr'],
  merge: ['Merging a PR', 'Merged a PR', 'pr'],
  ship: ['Shipping', 'Shipped', 'in'],
  prs: ['Checking your PRs', 'Checked your PRs'],
  issues: ['Reading issues', 'Read issues'],
  git: ['Looking at the git history', 'Looked at the git history', 'in'],
  search: ['Searching', 'Searched'],
  files: ['Reading files', 'Read files'],
  edit: ['Editing files', 'Edited files'],
  artifact: ['Making an artifact', 'Made an artifact'],
  run: ['Running a command', 'Ran a command'],
  web: ['Calling a website', 'Called a website'],
  tasks: ['Updating its tasks', 'Updated its tasks'],
  tasksRead: ['Reading its tasks', 'Read its tasks'],
  give: ['Giving a task to another bot', 'Gave a task to another bot'],
  bot: ['Messaging another bot', 'Messaged another bot'],
  routine: ['Setting up a routine', 'Set up a routine'],
  remember: ['Remembering something', 'Remembered something'],
  memory: ['Reading its memory', 'Read its memory'],
  notes: ['Reading notes', 'Read notes'],
  spec: ['Reading a spec', 'Read a spec'],
  specWrite: ['Writing a spec', 'Wrote a spec'],
  flow: ['Running a workflow', 'Ran a workflow'],
  plan: ['Planning a batch', 'Planned a batch'],
  shot: ['Taking a screenshot', 'Took a screenshot'],
  browser: ['Using the browser', 'Used the browser', 'in'],
  usage: ['Checking the usage', 'Checked the usage'],
  stop: ['Stopping an agent', 'Stopped an agent', 'in'],
  archive: ['Archiving a workspace', 'Archived a workspace'],
}
const KEYS: Record<string, string | ((a: Record<string, unknown>) => string)> = {
  laki_state: 'look', laki_bot_workspaces: 'look', laki_find: 'search', laki_search: 'search', laki_new_workspace: 'start', laki_new_tab: 'tab',
  laki_send: 'message', laki_relay: 'message', laki_ask_agent: 'ask', laki_consult: 'ask', laki_answer: 'message', laki_wait: 'wait', laki_screen: 'screen',
  laki_diff: 'diff', laki_git: 'git', laki_prs: 'prs', laki_issues: 'issues', laki_pr_merge: 'merge', laki_ship: 'ship',
  laki_pr: a => (a.rerun === true ? 'rerun' : typeof a.comment === 'string' && a.comment ? 'comment' : 'pr'),
  laki_bot_tasks: a => (a.op === 'give' ? 'give' : a.op === 'add' || a.op === 'set' || a.op === 'done' ? 'tasks' : 'tasksRead'),
  laki_bot_message: 'bot', laki_bot_routine: 'routine', laki_bot_remember: 'remember', laki_remember: 'remember', laki_memory: 'memory',
  laki_bot_files: 'files', laki_bot_read: 'files', laki_artifacts: 'files', laki_bot_write: 'edit', laki_bot_artifact: 'artifact', laki_bot_run: 'run', laki_bot_http: 'web',
  laki_notes: 'notes', laki_plans: 'spec', laki_plan_read: 'spec', laki_plan_new: 'specWrite', laki_plan_write: 'specWrite', laki_plan_edit: 'specWrite',
  laki_workflow_run: 'flow', laki_bot_plan: 'plan', laki_screenshot: 'shot', laki_browser: 'browser', laki_usage: 'usage', laki_limits: 'usage', laki_stop: 'stop', laki_archive: 'archive',
  Bash: 'run', Read: 'files', Write: 'edit', Edit: 'edit', Grep: 'search', Glob: 'search',
}
export const DOING_TOOLS = Object.keys(KEYS)
export const DOING_KEYS = Object.keys(SAYS)
export const doingSays = (key: string): Says | undefined => (Object.hasOwn(SAYS, key) ? SAYS[key] : undefined)
// a tool call's key: its name looked up, its arguments only choosing between fixed keys. Another MCP server's tool, even
// one named like Laki's: none
export function doingKey(name: unknown, args?: unknown): string | undefined {
  const n = typeof name === 'string' ? name.replace(/^mcp__laki__/, '') : ''
  const k = Object.hasOwn(KEYS, n) ? KEYS[n] : undefined
  return typeof k === 'function' ? k(args && typeof args === 'object' ? (args as Record<string, unknown>) : {}) : k
}

type Tab = Pick<TabView, 'id' | 'workspace' | 'name' | 'status' | 'kind'> & Partial<Pick<TabView, 'runAt' | 'needAt' | 'last' | 'preset' | 'byBot' | 'follows'>>
type Ws = Pick<WorkspaceView, 'id'> & Partial<Pick<WorkspaceView, 'name' | 'fromBot' | 'keptBy' | 'archived' | 'project' | 'pr' | 'check'>>
export type DoingView = { workspaces: Ws[]; tabs: Tab[] }
const NAME_MAX = 60
export const nameOfWs = (w?: { id: string; name?: string }) => short(w && (w.name || w.id)) // one never renamed: its id, the name it was made with
// a workspace's or a tab's name as the line has it: a secret in it masked, 60 characters by code point. One the view
// doesn't have (Recording mode hides it, it's gone): none
export const short = (s?: string) => (t => { const c = [...t]; return c.length > NAME_MAX ? `${c.slice(0, NAME_MAX - 1).join('')}…` : t })(maskSecrets((s ?? '').replace(/\s+/g, ' ').trim()))
export function doingLine(r: DoingRec, view: DoingView, done = !!r.end): string {
  const says = doingSays(r.key)
  if (!says) return ''
  const w = r.ws ? view.workspaces.find(x => x.id === r.ws) : undefined
  const words = says[done ? 1 : 0]
  if (says[2] === 'pr') return w?.pr?.number ? `${words.replace(/ a PR$| PR$/, '')} PR #${w.pr.number}` : /PR$/.test(words) ? words.replace(/^(Checking|Checked) PR$/, '$1 a PR') : words
  const name = says[2] === 'in' && nameOfWs(w)
  return name ? `${words} in ${name}` : words
}
const lower = (s: string) => s.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase())
type Lined = Pick<BotView, 'id' | 'about' | 'state'> & Partial<BotView>
// what it waits on: agents it messaged or joined that still work, else its workspaces' Done check or PR checks
export function waitingLine(bot: Lined, view: DoingView): { text: string; since?: number } | undefined {
  const joined = new Set(bot.joins?.flatMap(j => j.tabs.filter(t => !j.done.includes(t.id)).map(t => t.id)))
  const on = botLiveWork(bot, view).filter(x => x.kind === 'tab' && x.status === 'running' && (joined.has(x.tab!) || view.tabs.find(t => t.id === x.tab)?.follows?.some(f => f.bot === bot.id && f.state !== 'told')))
  if (on.length > 1) return { text: `Waiting for ${on.length} agents` }
  if (on.length) {
    const t = view.tabs.find(x => x.id === on[0].tab)
    const w = nameOfWs(view.workspaces.find(x => x.id === t?.workspace))
    return { text: `Waiting for ${[w, short(t?.name)].filter(Boolean).join(' / ')}`, since: on[0].since }
  }
  const w = view.workspaces.find(x => !x.archived && botIn(bot, x.project) && (f => f?.id === bot.id && !f.stopped && !f.unfollowed)(followOf(x)) && (x.check?.status === 'checking' || (x.pr?.state === 'OPEN' && x.pr.checks === 'pending')))
  return w && { text: `Waiting for checks in ${nameOfWs(w)}` }
}
export type BotLine = { kind: 'off' | 'asks' | 'failed' | 'doing' | 'working' | 'waiting' | 'text'; text: string; since?: number; ago?: number /* when its last action ended */ }
// the one place that picks what a bot's row, card and tip say. rest: its quiet time in words, when quiet or snoozed;
// plain: an answer in one line (the caller's plainLine). thread: that chat's own action ('' its main one)
export function botLine(b: Lined, view: DoingView, plain: (s: string) => string, rest?: string): BotLine {
  if (b.off) return { kind: 'off', text: 'off' }
  if (b.over) return { kind: 'off', text: `over its spend a ${b.capMonthNow?.over ? 'month' : 'day'}` }
  if (b.quietTill && rest) return { kind: 'off', text: rest }
  const last = plain(b.last ?? '')
  if (b.state === 'asks') return { kind: 'asks', text: last || 'asks you' }
  if (b.state === 'working') return workingLine(b, view) ?? { kind: 'working', text: 'Working…' }
  const limit = limitWords(b.limited, x => AI_BACKENDS[x as keyof typeof AI_BACKENDS] ?? x, Date.now()) // A181
  if (limit) return { kind: 'waiting', text: limit }
  if (b.failed) return { kind: 'failed', text: `failed: ${last}` }
  const wait = b.unread ? undefined : waitingLine(b, view)
  return wait ? { kind: 'waiting', ...wait } : { kind: 'text', text: last || plain(b.about.split('\n')[0]) || 'no task yet' }
}
export function workingLine(b: Lined, view: DoingView, thread?: string): BotLine | undefined {
  const now = b.doing?.now?.find(r => thread === undefined || (r.thread ?? '') === thread)
  if (now && doingLine(now, view)) return { kind: 'doing', text: doingLine(now, view), since: now.at }
  const last = b.doing?.last?.find(r => (thread === undefined || (r.thread ?? '') === thread) && !r.failed)
  if (last && doingLine(last, view)) return { kind: 'working', text: `Working · last: ${lower(doingLine(last, view))}`, ago: last.end }
}
// a hover's lines: its last three, each with how it went
export const doingTip = (b: Pick<BotView, 'doing'>, view: DoingView, ago: (at: number) => string) =>
  (b.doing?.last ?? []).map(r => `${r.failed ? '✗' : '✓'} ${doingLine(r, view, true)}${r.failed ? ', didn’t work' : ''} · ${ago(r.end ?? r.at)}`).join('\n')
