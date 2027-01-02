// a project's settings (its scripts, env, folders, templates, actions), and the fields Settings' global sections share
// with it. Settings.tsx re-exports it.
import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { api, bridge } from './api'
import { act, ask, Icon, IconButton, iconItems, iconWords, ProjectMark, Switch, TAB_COLORS, useMenu } from './ui'
import { checkState, costSays, MAIL_OK, mergeActions, parseMails, type RunAction, type Template, templatesFor } from './text'
import { actionSlug, MASK, type Agent, AGENT_NAMES, EFFORTS, PERMS, AGENT_VARS, AGENTS, CHECK_STEPS, CHECKS_AT_ONCE, COST_WARN, effortsFor, UNANSWERED_DAYS, type CostWarn, type DoneCheck, type Memory, type MergeMethod, type PRAllow, prAllows, prefixOk, type SecretKept } from '../../shared/types'
import { EffortPick, ModelPicker, PermPick, useAgentModels } from './ModelPicker'
import { Group, Says, Scope } from './SettingsKit'
import { emojiOf, emojiWords } from '../../shared/icons'
import { ALWAYS_ASK_EG, type AllowRule, RULE_TOOLS, rulePattern } from '../../shared/ask'
import { type HiddenIn, hiddenSays, MCP_AGENTS, MCP_NAME, MCP_PLAYWRIGHT, type McpServer, npxLoose } from '../../shared/mcp'
import { ago } from '../../shared/widget'
import type { SkillAuditView } from '../../shared/skillAudit'
import type { Flake, SkillProfile } from '../../shared/types'
import { TRAILER, TRAILERS_MAX } from '../../shared/prTemplate'
import { SEL_EXAMPLES, SEL_REPLIES_MAX, type SelReply, selReplies } from '../../shared/nextStep'
import { FolderGone } from './FolderGone'

const EXAMPLE_TEMPLATE: Template = {
  name: 'fix',
  text: 'Fix this in {{project}}: {{prompt}}\n\nFind the cause first. Write a test that fails before the fix and passes after it, run the tests, then sum up what changed.',
}

const SCRIPTS = [
  { k: 'setup', label: 'Setup', hint: 'Runs in each new worktree, in a setup tab; agents and Run wait for it. $LAKI_PROJECT_PATH is the repo itself.', eg: 'npm install\ncp "$LAKI_PROJECT_PATH/.env" .env' },
  { k: 'teardown', label: 'Teardown', hint: 'Runs when a worktree workspace is deleted or archived, for a minute at most (never in the project’s own folder).', eg: 'docker compose down' },
  { k: 'suspend', label: 'Suspend', hint: 'Runs in a worktree once all its agents are asleep (Settings › Resources), for two minutes at most: stop what it keeps running.', eg: 'docker compose stop' },
  { k: 'resume', label: 'Resume', hint: 'Runs in a suspended worktree as one of its agents wakes (the agent starts beside it), for two minutes at most.', eg: 'docker compose start' },
  { k: 'run', label: 'Run', hint: 'The Run button: starts it in a run tab, e.g. a dev server on $PORT.', eg: 'npm run dev -- --port $PORT' },
  { k: 'test', label: 'Test', hint: 'Run ▾ › Test: in a test tab of its own; run again, the last one goes.', eg: 'npm test' },
  { k: 'lint', label: 'Lint', hint: 'Run ▾ › Lint: in a lint tab of its own.', eg: 'npm run lint' },
  { k: 'format', label: 'Format', hint: 'Run ▾ › Format: in a format tab of its own.', eg: 'npx prettier --write .' },
  { k: 'deploy', label: 'Deploy', hint: 'Run ▾ › Deploy: in a deploy tab of its own, after you confirm.', eg: 'npm run deploy' },
  { k: 'ticket', label: 'Ticket', hint: "Prints each workspace's ticket: JSON {key, title, status, url}, or a line KEY title. Run in each workspace every 5 minutes and as its branch changes ($LAKI_BRANCH, $LAKI_WORKSPACE); its key and status show on the workspace's row, its title on the Board and the hover card.", eg: 'linear issue view "$LAKI_BRANCH" --json  # or: jira issue view "${LAKI_BRANCH%%-*}" --plain' },
] as const
export type Scripts = { setup?: string; teardown?: string; suspend?: string; resume?: string; run?: string; test?: string; lint?: string; format?: string; deploy?: string; ticket?: string }

// a project's lifecycle scripts: one at a time, any number of lines; Import fills one from a file
export function ScriptsField({ value, file = {}, git = true, tab, onChange }: { value: Scripts; file?: Scripts; git?: boolean; tab?: keyof Scripts; onChange: (s: Scripts) => void }) {
  const tabs = SCRIPTS.filter(t => git || t.k !== 'setup')
  const [k, setK] = useState<keyof Scripts>(tab ?? tabs[0].k)
  const t = tabs.find(x => x.k === k) ?? tabs[0]
  return (
    <div className="scripts">
      <div className="scripts-tabs">
        {tabs.map(x => (
          <button key={x.k} type="button" className={x.k === t.k ? 'on' : ''} aria-pressed={x.k === t.k} onClick={() => setK(x.k)}>
            {x.label}
            {(value[x.k] || file[x.k]) && <span className="scripts-dot" />}
          </button>
        ))}
      </div>
      <div className="scripts-box">
        <textarea
          className="mono"
          rows={7}
          spellCheck={false}
          value={value[t.k] ?? ''}
          placeholder={file[t.k] ? `${file[t.k]}\n\n(the repo's .laki.json)` : t.eg}
          onChange={e => onChange({ ...value, [t.k]: e.target.value })}
        />
        <label className="scripts-import" data-tip="Fill it from a script file">
          <Icon name="import" /> Import
          <input
            type="file"
            hidden
            onChange={async e => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) onChange({ ...value, [t.k]: (await f.text()).replace(/^#!.*\n/, '').trim() })
            }}
          />
        </label>
      </div>
      <div className="muted small">{t.hint}</div>
    </div>
  )
}

// the config as saved: its Commit trailers the lines that are Token: value, five at most (projectSet refuses the rest; the field says so)
const sent = (c: ProjectConfig) => ({ ...c, trailers: (x => (x.length ? x : undefined))((c.trailers ?? []).map(t => t.trim()).filter(t => TRAILER.test(t)).slice(0, TRAILERS_MAX)) })

// an env object as KEY=value lines, and back (lines without = and # comments are skipped)
export const envText = (e?: Record<string, string>) =>
  Object.entries(e ?? {})
    .map(([k, v]) => `${k}=${v}`)
    .join('\n')
export const parseEnv = (t: string): Record<string, string> =>
  Object.fromEntries(
    t
      .split('\n')
      .map(l => l.trim())
      .filter(l => /^[A-Za-z_][A-Za-z0-9_]*=/.test(l))
      .map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
  )

// a textarea of KEY=value lines; keeps what you type (a line without = yet) while the value is parsed
export function EnvField({ value, onChange, placeholder = 'KEY=value, one per line' }: { value?: Record<string, string>; onChange: (e: Record<string, string>) => void; placeholder?: string }) {
  const [text, setText] = useState(() => envText(value))
  return (
    <textarea
      className="mono env-field"
      rows={text ? Math.min(8, text.split('\n').length + 1) : 1 /* empty: one line, it grows as you type */}
      value={text}
      placeholder={placeholder}
      spellCheck={false}
      onChange={e => {
        setText(e.target.value)
        onChange(parseEnv(e.target.value))
      }}
    />
  )
}

export type ProjectConfig = Scripts & { ticketTitle?: boolean; trailers?: string[]; expose?: string; actions?: RunAction[]; templates?: Template[]; env?: Record<string, string>; mcp?: McpServer[]; worktrees?: string; submodules?: boolean; branchPrefix?: string; pr?: PRAllow; mergeMethod?: MergeMethod; simulator?: boolean; check?: DoneCheck; workflows?: boolean } // workflows: Applicable for Workflows (its menus' Run workflow ›, off unless true); check: Done means checked; expose: emails, *@domains; worktrees: where new ones go; branchPrefix: its new worktrees' branches (unset: a trusted .laki.json's, else Settings'); pr: what the app may do to its PRs; simulator: the Simulator tab here (unset: Settings')

const PR_PERMS: [keyof PRAllow, string, string][] = [
  ['merge', 'Merge', 'Merge ▾ in the PR panel and the status bar\'s PR menu: squash, merge commit or rebase'],
  ['land', 'Merge when green', 'A switch per workspace: Laki merges the PR once every check passes, it has no conflicts and is approved if it must be. Off unless turned on here'],
  ['approve', 'Approve', 'An approving review, as you'],
  ['close', 'Close', 'Closes a PR without merging'],
  ['revert', 'Revert', 'A merged PR undone: a new PR that reverts it, opened as you'],
  ['optional', 'Fix optional checks', "Fix CI sends a failed check the base branch doesn't require (coverage, bundle size) to the agent too. Off unless turned on: those show amber and wait for you"],
  ['askAgain', 'Ask reviewers again by itself', 'Once the changes a reviewer asked for are pushed, their threads resolved and the checks pass, your PR asks them again, once per push. Off unless turned on here'],
  ['update', 'Update a PR that is only behind', 'Merge when green has GitHub merge the newest base into the PR when that alone holds it, 3 times at most; its checks run again. Nothing is pushed from here'],
]

// a folder typed (~ is home) or picked (the app's folder picker; a browser has none)
export function FolderField({ value, placeholder, label, onChange }: { value?: string; placeholder: string; label: string; onChange: (v: string) => void }) {
  return (
    <span className="row-buttons">
      <input className="grow mono" value={value ?? ''} placeholder={placeholder} aria-label={label} spellCheck={false} onChange={e => onChange(e.target.value)} />
      {bridge && (
        <button type="button" onClick={() => void bridge!.pickFolder().then(f => f && onChange(f))}>
          Choose…
        </button>
      )}
    </span>
  )
}
// F33: the project's flaky tests of the last 14 days (Project.flakes, flaky.ts): how often, when last; Fix task suggests
// its task now (an open card for it stays the one card), Clear forgets one (or all) so a fix seen flaky again counts anew
const FLAKE_MS = 14 * 86_400_000
function FlakyTests({ project, flakes }: { project: string; flakes?: Flake[] }) {
  const [said, setSaid] = useState('')
  const now = Date.now()
  const list = (flakes ?? []).map(f => ({ ...f, at: f.at.filter(t => now - t < FLAKE_MS) })).filter(f => f.at.length)
  if (!list.length) return null
  const one = (f: Flake) => ({ project, name: f.name, ...(f.file && { file: f.file }) })
  const fail = (e: Error) => setSaid(e.message)
  const clear = (f?: Flake) => void api.call('flakyClear', f ? one(f) : { project }).then(() => setSaid(''), fail)
  return (
    <div className="flaky-list" role="list" aria-label="Flaky tests">
      <div className="muted small">
        Flaky tests, last 14 days{said && ` · ${said}`}
      </div>
      {list.map(f => (
        <div key={`${f.file ?? ''}|${f.name}`} className="switch-row" role="listitem">
          <span className="grow" title={f.file ? `${f.name}\n${f.file}` : f.name}>
            {f.name}
            {f.file && <span className="muted"> · {f.file}</span>}
          </span>
          <span className="muted small">
            {f.at.length}× · {ago(f.at.at(-1)!)}
          </span>
          <button type="button" className="small" data-tip="Suggest a task to fix it now: a card in the project's newest workspace" onClick={() => void api.call<{ again?: boolean }>('flakyFix', one(f)).then(r => setSaid(r.again ? 'its task card is open already' : 'task suggested'), fail)}>
            Fix task
          </button>
          <button type="button" className="small" data-tip="Forget it: seen flaky again, it counts from one" onClick={() => clear(f)}>
            Clear
          </button>
        </div>
      ))}
      {list.length > 1 && (
        <button type="button" className="small" onClick={() => clear()}>
          Clear all
        </button>
      )}
    </div>
  )
}

const unansweredFail = (e: Error) => void ask("That didn't work", { text: e.message, ok: 'OK' }) // Questions an agent moved past: the switch snaps back, this says why
export type ProjectInfo = { slow?: number /* R363 */; cfgBad?: string[] /* C66 */; ghAccount?: string /* C52 */; envAllow?: string[] /* S116 */; chatHistory?: true /* F110 */; burnCap?: number /* U241 */; teamMessages?: 'ask' /* A64 */; flakes?: Flake[] /* F33: its flaky tests (flaky.ts) */; skills?: SkillProfile /* its new workspaces' skills (wsTools.ts) */; unanswered?: number /* Needs you › Unanswered: days kept (unanswered.ts) */; id: string; name: string; path: string; git: boolean; host?: string; keepRunning?: boolean; config?: ProjectConfig; repoTemplates?: Template[]; notes?: string; memory?: Memory[]; color?: string; icon?: string; allow?: AllowRule[]; mcpRules?: { act: 'deny' | 'ask'; rule: string }[] /* C16 */; alwaysAsk?: string[]; paths?: string[]; costWarn?: CostWarn; gone?: boolean; hasSubmodules?: boolean }

// a project's MCP servers (shared/mcp.ts): each a name, a command (its args one per line) or a URL, its env, and the
// profiles it's on for (all when none is picked); Claude Code and Codex take them by flags as a tab starts, the others
// not yet. A name that isn't one yet (typing) is kept here and saved once it is: projectSet refuses the list otherwise
// #6: Settings' own (every project's): its title and hint, and Import, which lists the agents' own servers to copy in
export type McpFound = { agent: string; name: string; file: string; what: string; env: string[]; headers?: string[]; has: boolean }
export type McpLogs = { lines: string[]; running: boolean }
export type McpShareStat = { fail?: { why: string; at: number } /* A345 */; hidden?: HiddenIn /* C55 */; running: boolean; pid?: number; at?: number; last?: number; calls: number; errors: number; ms?: number; inFlight?: number; toolsChangedAt?: number } // daemon/mcpShare.ts'
export type McpShare = { logs: (name: string) => Promise<McpLogs>; stats: () => Promise<Record<string, McpShareStat>>; restart: (name: string) => Promise<unknown> }
// a shared server's status (mcpShareStats, every 5 s while shown): running or not, its calls, failed ones, a call's mean
const statText = (x: McpShareStat) => `${x.running ? 'Running' : 'Stopped'}${x.inFlight ? ` · ${x.inFlight} running now` : ''} · ${x.calls} call${x.calls === 1 ? '' : 's'}${x.errors ? ` · ${x.errors} failed` : ''}${x.ms !== undefined ? ` · ${x.ms} ms each` : ''}`
const statTip = (x: McpShareStat) => (x.running ? `pid ${x.pid}, started ${ago(x.at)}` : "Not running: an agent's next call starts it (it stops after 30 minutes with no call)") + (x.last ? `; last call ${ago(x.last)}` : '') + (x.toolsChangedAt ? `; its tools changed ${ago(x.toolsChangedAt)}` : '')
// C68: a URL server's sign-in: none, a Bearer token, or headers. Your own window has its value, as an env's, in dots; a masked view (a phone's, a browser's) an empty field that says it's kept, typed over to replace it
const HEADER = /^[\w!#$%&'*+.^`|~-]{1,100}$/ // a name HTTP takes: another is said, never saved
function McpAuth({ value = {}, onChange }: { value?: Record<string, string>; onChange: (h: Record<string, string>) => void }) {
  const [rows, setRows] = useState(() => Object.entries(value))
  const [kind, setKind] = useState(() => (!rows.length ? 'none' : rows.length === 1 && rows[0][0] === 'Authorization' && /^Bearer\b/.test(rows[0][1]) ? 'bearer' : 'headers'))
  const put = (l: [string, string][]) => (setRows(l), onChange(Object.fromEntries(l.filter(([k]) => HEADER.test(k)))))
  const set = (i: number, r: [string, string]) => put(rows.map((x, n) => (n === i ? r : x)))
  const pick = (k: string) => (setKind(k), put(k === 'none' ? [] : k === 'bearer' ? [['Authorization', 'Bearer ']] : rows.length ? rows : [['X-API-Key', '']]))
  const field = (v: string, label: string, to: (v: string) => void) => <input type="password" className="mono grow" autoComplete="off" spellCheck={false} aria-label={label} value={v.endsWith(MASK) ? '' : v} placeholder={v.endsWith(MASK) ? `${MASK} (type to replace it)` : label} onChange={e => to(e.target.value) /* its ends are trimmed as it's saved: here, no space could be typed (Basic …) */} />
  return (
    <>
      <div className="row">
        <select value={kind} aria-label="Auth" onChange={e => pick(e.target.value)}>
          <option value="none">No auth, or its own sign-in</option>
          <option value="bearer">Bearer token</option>
          <option value="headers">Custom headers</option>
        </select>
        {kind === 'bearer' && rows[0] && field(rows[0][1].replace(/^Bearer\s*/, ''), 'Its token', v => put([['Authorization', `Bearer ${v.replace(/^\s*Bearer\s+/i, '') /* pasted with it */}`]]))}
        {kind === 'headers' && <button type="button" onClick={() => setRows([...rows, ['', '']])}>Add a header</button>}
      </div>
      {kind === 'headers' && rows.map(([k, v], i) => (
        <div key={i} className="row">
          <input className="mono" value={k} aria-label="Header" placeholder="X-API-Key" spellCheck={false} onChange={e => set(i, [e.target.value.trim(), v.endsWith(MASK) ? '' : v])} />
          {field(v, 'Its value', x => set(i, [k, x]))}
          <IconButton icon="trash" title="Remove the header" onClick={() => put(rows.filter((_, n) => n !== i))} />
        </div>
      ))}
      {rows.some(([k, v]) => (k || v) && !HEADER.test(k)) && <div className="warn small">A header's name is letters, digits and -: one with another name isn't saved</div>}
      {rows.some(([, v]) => !v.replace(/^Bearer/, '').trim()) && <div className="warn small">One with no value isn't sent</div>}
    </>
  )
}
export function McpServers({ list = [], profiles, onChange, title = 'MCP servers', hint, onImport, share }: { list?: McpServer[]; profiles: { name: string; agent: string }[]; onChange: (l: McpServer[]) => void; title?: string; hint?: string; onImport?: { find: () => Promise<McpFound[]>; copy: (pick: string[]) => Promise<string[]> }; share?: McpShare }) {
  const logs = share?.logs
  const [st, setSt] = useState<Record<string, McpShareStat>>({})
  const shareRef = useRef(share)
  shareRef.current = share
  const anyShared = !!share && list.some(x => x.shared && x.command && !x.url)
  useEffect(() => {
    if (!anyShared) return
    const get = () => void shareRef.current?.stats().then(setSt, () => {})
    get()
    const t = setInterval(get, 5000)
    return () => clearInterval(t)
  }, [anyShared])
  const [found, setFound] = useState<McpFound[] | null>(null) // Import's list, once read
  const [shown, setShown] = useState<Record<string, McpLogs | string>>({}) // a shared one's Logs, open: its lines or why not, by name
  const [pick, setPick] = useState<string[]>([])
  const [said, setSaid] = useState('')
  const synced = useRef(false) // Import copied some: the list as the daemon has it now, once it comes (typing never resets it)
  useEffect(() => void (synced.current && ((synced.current = false), setRows(list))), [JSON.stringify(list)])
  const [rows, setRows] = useState<McpServer[]>(list)
  // a key per card that survives removing one above it (EnvField keeps its own text: an index would hand it the next one)
  const keys = useRef<number[]>([])
  while (keys.current.length < rows.length) keys.current.push(Math.random())
  const put =(l: McpServer[]) => (setRows(l), l.every(s => MCP_NAME.test(s.name) && (s.command?.trim() || s.url?.trim())) && new Set(l.map(s => s.name)).size === l.length && onChange(l.map(s => (s.args ? { ...s, args: s.args.map(a => a.trim()).filter(Boolean) } : s)))) // args' empty lines: kept while typing, never saved
  const set = (i: number, x: Partial<McpServer>) => put(rows.map((s, n) => (n === i ? { ...s, ...x } : s)))
  const not = [...new Set(profiles.filter(x => !MCP_AGENTS.includes(x.agent) && x.agent !== 'command').map(x => AGENT_NAMES[x.agent as Agent] ?? x.agent))]
  return (
    <Group title={title} hint={`${hint ?? "Tools for this project's agents, given as they start; never written into their own config"}${not.length ? ` · not supported by ${not.join(', ')} yet` : ''}`}>
      {rows.map((s, i) => (
        <div key={keys.current[i]} className="setting-box mcp-server">
          <div className="row">
            <input value={s.name} aria-label="Name" placeholder="name" spellCheck={false} className={MCP_NAME.test(s.name) ? '' : 'bad'} onChange={e => set(i, { name: e.target.value.trim() })} />
            <input className="mono grow" value={s.url ?? s.command ?? ''} aria-label="Command or URL" placeholder="npx -y @acme/mcp, or https://…" spellCheck={false} onChange={e => (v => set(i, /^https?:\/\//i.test(v) ? { url: v, command: undefined, args: undefined } : { command: v, url: undefined }))(e.target.value) /* its headers stay while another URL is typed; a command's are never saved */} />
            <IconButton icon="trash" title="Remove" onClick={() => (keys.current.splice(i, 1), put(rows.filter((_, n) => n !== i)))} />
          </div>
          {s.url && <McpAuth value={s.headers} onChange={headers => set(i, { headers })} />}
          {!s.url && npxLoose(s.command, s.args) && <div className="warn small">npx -y with no @version: it runs whatever that package is the day an agent starts. Pin one (package@1.2.3); New workspace asks first until you do</div>}
          {!s.url && (
            <>
              <textarea className="mono" rows={2} value={(s.args ?? []).join('\n')} aria-label="Arguments" placeholder="Arguments, one per line" spellCheck={false} onChange={e => set(i, { args: e.target.value.split('\n') })} />
              <EnvField value={s.env} placeholder="Its env: KEY=value, one per line (shown as •••• once saved)" onChange={env => set(i, { env })} />
              {/* #5: one process for every agent (daemon/mcpShare.ts), over HTTP on the daemon */}
              <Switch className="switch-row" on={!!s.shared} onChange={on => set(i, { shared: on || undefined, ...(on && s.sandbox === undefined && navigator.platform.startsWith('Mac') && { sandbox: true }) })}>
                <Says title="One process for every agent" hint="Laki starts it once and every agent talks to it, instead of each agent starting its own copy: less memory and CPU with many agents. Off by default: a server that keeps state per session (a browser with its tabs, a login) may not suit sharing" />
              </Switch>
              {s.shared && logs && list.some(x => x.name === s.name && x.shared) && (
                <div className="row">
                  {st[s.name] && (
                    <span className="muted small" data-tip={statTip(st[s.name])}>
                      <span className={`mcp-dot${st[s.name].running ? ' on' : ''}`} aria-hidden /> {statText(st[s.name])}
                    </span>
                  )}
                  {st[s.name]?.fail && <span className="warn small">{st[s.name].fail!.why}</span>}
                  {st[s.name]?.hidden && <span className="warn small">{hiddenSays(st[s.name].hidden!)}</span>}
                  <button type="button" className="link small" aria-expanded={!!shown[s.name]} data-tip="What it printed to stderr, its last 200 lines, secrets masked" onClick={() => (shown[s.name] ? setShown(({ [s.name]: _, ...o }) => o) : void logs(s.name).then(l => setShown(o => ({ ...o, [s.name]: l })), (e: Error) => setShown(o => ({ ...o, [s.name]: e.message }))))}>
                    Logs
                  </button>
                  <button type="button" className="link small" data-tip="Stops its process and starts it again: a call running now gets an error" onClick={() => void share!.restart(s.name).then(() => share!.stats().then(setSt, () => {}), (e: Error) => setShown(o => ({ ...o, [s.name]: e.message })))}>
                    Restart
                  </button>
                </div>
              )}
              {s.shared && shown[s.name] && (
                (l => (typeof l === 'string' ? <p className="err small">{l}</p> : <pre className="mono small mcp-logs">{l.lines.length ? l.lines.join('\n') : l.running ? 'Running; nothing on stderr yet' : 'Not started yet: it starts at an agent\'s first call'}</pre>))(shown[s.name])
              )}
              {s.shared && (
                <label className="row small" data-tip="A notification of this server's that wakes its idle agents: one line each, its data fenced, a minute apart at most">
                  Wakes agents on <input className="mono" value={s.wake ?? ''} placeholder="notifications/resources/updated" aria-label="Notification that wakes idle agents" onChange={e => set(i, { wake: e.target.value || undefined })} />
                </label>
              )}
              {s.shared && navigator.platform.startsWith('Mac') && (
                <Switch className="switch-row" on={!!s.sandbox} onChange={on => set(i, { sandbox: on })}>
                  <Says title="Sandbox it" hint="Its one process runs in macOS's sandbox: it can't read your keys and tokens (~/.ssh, ~/.aws, ~/.config/gh, the Keychains), other agents' settings or Laki's own data, so a sandboxed agent can't reach them through it. On for a new one: a server that signs in with one of those (gh's) needs it off" />
                  {s.sandbox === undefined && list.some(x => x.name === s.name && x.shared) && <span className="tag warn" data-tip="Shared before the sandbox was the default: turn it on unless it signs in with your keys">Not sandboxed</span>}
                </Switch>
              )}
            </>
          )}
          {profiles.some(x => MCP_AGENTS.includes(x.agent)) && (
            <div className="row wrap">
              {profiles.filter(x => MCP_AGENTS.includes(x.agent)).map(x => (
                // the last one on stays on: an empty list is every profile's (remove the server instead)
                <Switch key={x.name} on={!s.presets?.length || s.presets.includes(x.name)} disabled={(s.presets?.length || profiles.filter(y => MCP_AGENTS.includes(y.agent)).length) === 1 && (!s.presets?.length || s.presets.includes(x.name))} onChange={on => set(i, { presets: (all => (all.length === profiles.filter(y => MCP_AGENTS.includes(y.agent)).length ? undefined : all))(profiles.filter(y => MCP_AGENTS.includes(y.agent) && (y.name === x.name ? on : !s.presets?.length || s.presets.includes(y.name))).map(y => y.name)) })}>
                  {x.name}
                </Switch>
              ))}
            </div>
          )}
        </div>
      ))}
      <div className="row">
        <button type="button" onClick={() => setRows(l => [...l, { name: `server${l.length + 1}`, command: '' }])}>
          <Icon name="plus" size={12} /> Add a server
        </button>
        {!rows.some(s => s.name === MCP_PLAYWRIGHT.name) && (
          <button type="button" data-tip="Microsoft's Playwright: a Chrome window of its own that agents open, click, type and upload files in. Sign in to a site there once: it stays signed in for every workspace (~/.laki-playwright). Needs Node's npx" onClick={() => put([...rows, MCP_PLAYWRIGHT])}>
            <Icon name="plus" size={12} /> Playwright browser
          </button>
        )}
        {onImport && (
          <button type="button" data-tip="Lists the servers Claude Code, Codex, Antigravity and OpenCode have in their own configs: the ones you pick are copied here, their configs left as they are" onClick={() => void onImport.find().then(f => (setFound(f), setPick([]), setSaid(f.length ? '' : 'None of your agents has a server of its own')), e => setSaid(String(e?.message ?? e)))}>
            <Icon name="download" size={12} /> Import from your agents…
          </button>
        )}
        {said && <span className="muted small">{said}</span>}
      </div>
      {found && found.length > 0 && (
        <div className="setting-box mcp-import">
          {found.map(f => {
            const k = `${f.agent}:${f.name}`
            return (
              <label key={k} className="switch-row">
                <input type="checkbox" disabled={f.has} checked={f.has || pick.includes(k)} onChange={e => setPick(l => (e.target.checked ? [...l, k] : l.filter(x => x !== k)))} />
                <span className="grow">
                  <b>{f.name}</b> <span className="muted small">{AGENT_NAMES[f.agent as Agent] ?? f.agent} · {f.has ? 'here already' : f.file}</span>
                  <div className="mono small muted">{f.what}{f.env.length ? ` · env ${f.env.join(', ')}` : ''}{f.headers?.length ? ` · headers ${f.headers.join(', ')}` : ''}</div>
                </span>
              </label>
            )
          })}
          <div className="row">
            <button type="button" className="primary" disabled={!pick.length} onClick={() => void onImport!.copy(pick).then(added => ((synced.current = added.length > 0), setFound(null), setSaid(added.length ? `Copied ${added.join(', ')}` : 'Nothing new to copy')), e => setSaid(String(e?.message ?? e)))}>
              Copy {pick.length || ''} here
            </button>
            <button type="button" className="link" onClick={() => setFound(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </Group>
  )
}

// a project's page: name, scripts, env; saved as you type, like the rest
const TARGETS: [RunAction['target'], string][] = [['any', 'Any agent'], ...AGENTS.map(a => [a, AGENT_NAMES[a]] as [Agent, string]), ['shell', 'Shell (a command)']]
const ACTION_EG: Record<RunAction['target'], string> = {
  any: 'Review the changes and fix what you find',
  claude: 'Run a code review twice and fix what it finds',
  codex: 'Run $code-review and fix the findings',
  gemini: 'Review the changes and fix what you find',
  grok: 'Review the changes and fix what you find',
  opencode: 'Review the changes and fix what you find',
  pi: 'Review the changes and fix what you find',
  cursor: 'Review the changes and fix what you find',
  shell: 'bundle exec rails db:migrate',
}
// a preset's args, for example
export const ARGS_EG: Record<Agent, string> = {
  claude: '--add-dir ../shared', // a permission mode: its own picker
  codex: '--search',
  gemini: '--settings agy-work.json',
  grok: '--permission-mode acceptEdits',
  opencode: '--agent build',
  pi: '--tools read,grep,find,ls',
  cursor: '--sandbox enabled',
}

// actions (Settings › Actions, a project's): a name, who it's for, and the prompt or command
// prompt templates (Settings › Prompt templates, and a project's own): a name and a text with {{prompt}}
// what a template and a preset's command line can use, shown as chips under the field
const DATE_VAR: [string, string] = ['{{DD-MM-YY HH:MM}}', "now: any of YYYY YY MMMM MMM MM DD D dddd ddd HH H hh mm ss A, in any order (MM after an hour is minutes)"]
const TEMPLATE_VARS: [string, string][] = [
  ['{{prompt}}', 'what you type on the new-workspace page (without it, the typed text goes after the template)'],
  ['{{project}}', "the project's name"],
  ['{{base}}', 'the base branch'],
  ['{{pr}}', 'the PR: a PR link in the prompt, or a prompt of only #123'],
  DATE_VAR,
  ...AGENT_VARS.filter(([v]) => !['{{project}}', '{{base}}', '{{pr}}'].includes(v)), // the workspace's, once it's made
]
// an action's: the agent variables, a date of any shape
const ACTION_VARS: [string, string][] = [...AGENT_VARS, DATE_VAR]
export const ENV_VARS: [string, string][] = [
  ['$PORT', "the workspace's port, for a dev server"],
  ['$LAKI_WORKSPACE', "the workspace's id"],
  ['$LAKI_TAB', "the tab's id"],
  ['$LAKI_PROJECT_PATH', 'the repo itself, not the worktree'],
  ['$LAKI_STORAGE_FOLDER', "the workspace's storage folder: files kept for you"],
]

// a click puts the variable in the field just before the chips, at its cursor
export function VarChips({ vars, value, onChange }: { vars: [string, string][]; value: string; onChange: (v: string) => void }) {
  const put = (el: Element | null | undefined, v: string) => {
    const f = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el : null
    const a = f?.selectionStart ?? value.length
    const b = f?.selectionEnd ?? a
    const text = /[^\s("'=/:]$/.test(value.slice(0, a)) ? ` ${v}` : v // a word apart from the one before it
    onChange(value.slice(0, a) + text + value.slice(b))
    requestAnimationFrame(() => f && (f.focus(), f.setSelectionRange(a + text.length, a + text.length)))
  }
  return (
    <div className="vars">
      <span className="muted small">Variables</span>
      {vars.map(([v, tip]) => (
        <button type="button" key={v} className="var mono" data-tip={tip} onMouseDown={e => e.preventDefault()} onClick={e => put(e.currentTarget.parentElement?.previousElementSibling, v)}>
          {v}
        </button>
      ))}
    </div>
  )
}

// Prompt templates' and Actions' cards: each reads as its name, big, and its text below (a few lines, the variables
// marked) until you edit it (✎, or a click on it); then an editor of a draft only Save (✓, ⌘⏎) keeps and Cancel (×,
// Esc) drops. Add opens a new card's editor: it's in the list once saved. keys: a card's, by its index in value
function useDrafts<T>(value: T[], onChange: (v: T[]) => void, keys: React.MutableRefObject<number[]>) {
  const [drafts, setDrafts] = useState(() => new Map<number, T>())
  const [adding, setAdding] = useState<number | null>(null) // a new card's key, while it's only a draft
  const set = (k: number, t?: T) => setDrafts(d => ((n => (t === undefined ? n.delete(k) : n.set(k, t), n))(new Map(d))))
  const at = (k: number) => (k === adding ? -1 : keys.current.indexOf(k))
  return {
    drafts,
    adding,
    edit: (k: number) => set(k, value[at(k)]),
    put: (k: number, p: Partial<T>) => setDrafts(d => new Map(d).set(k, { ...(d.get(k) ?? value[at(k)]), ...p } as T)),
    add: (t: T) => ((k: number) => (setAdding(k), set(k, t), k))(Math.random()), // its key
    save: (k: number) => {
      const d = drafts.get(k)
      if (!d) return
      if (k === adding) keys.current.push(k), setAdding(null), onChange([...value, d])
      else onChange(value.map((x, j) => (j === at(k) ? d : x)))
      set(k)
    },
    cancel: (k: number) => (k === adding && setAdding(null), set(k)),
    // ⌘⏎ saves, Esc cancels (not the page's Esc)
    keys: (k: number) => (e: React.KeyboardEvent) =>
      e.key === 'Enter' && (e.metaKey || e.ctrlKey) ? (e.preventDefault(), e.stopPropagation(), (e.currentTarget.querySelector('.tpl-save') as HTMLButtonElement | null)?.click()) : e.key === 'Escape' && !e.nativeEvent.isComposing && (e.preventDefault(), e.stopPropagation(), k === adding && setAdding(null), set(k)),
  }
}
// a card's text as it reads: the {{variables}} marked
const marked = (text: string) => text.split(/(\{\{[^{}\n]{1,40}\}\})/).map((x, i) => (i % 2 ? <span key={i} className="var">{x}</span> : x))
function CardRead({ name, tags, text, onEdit, children }: { name: string; tags?: React.ReactNode; text: string; onEdit: () => void; children?: React.ReactNode }) {
  return (
    <div className="preset tpl-card">
      <div className="tpl-head">
        <button type="button" className="tpl-name" onClick={onEdit} data-tip="Edit">
          {name.trim() || <span className="muted">No name</span>}
        </button>
        {tags}
        <span className="grow" />
        <IconButton icon="pencil" title="Edit" onClick={onEdit} />
        {children}
      </div>
      <div className="tpl-text mono" {...act(onEdit)}>
        {text.trim() ? marked(text) : <span className="muted">Empty</span>}
      </div>
    </div>
  )
}
const CardSave = ({ ok, onSave, onCancel }: { ok: boolean; onSave: () => void; onCancel: () => void }) => (
  <>
    <IconButton icon="check" className="tpl-save" title={ok ? 'Save (⌘⏎)' : 'Give it a name first'} disabled={!ok} onClick={onSave} />
    <IconButton icon="x" title="Cancel (Esc)" onClick={onCancel} />
  </>
)

// repo: the repo's .laki/prompts names: one here of the same name says it overrides that one
export function TemplatesField({ value = [], onChange, repo }: { value?: Template[]; onChange: (v: Template[]) => void; repo?: Template[] }) {
  const keys = useRef<number[]>([]) // like ActionsField's
  while (keys.current.length < value.length) keys.current.push(Math.random())
  const d = useDrafts(value, onChange, keys)
  const drop = (i: number) => (keys.current.splice(i, 1), onChange(value.filter((_, j) => j !== i)))
  const over = (t: Template) => repo?.some(r => r.name.trim() === t.name.trim()) && <span className="tag" data-tip="The repo's .laki/prompts has one of this name: this one is used here instead">Overrides the repo&apos;s</span>
  const card = (k: number, t: Template, i: number) => {
    const e = d.drafts.get(k)
    if (!e)
      return (
        <CardRead key={k} name={t.name} tags={over(t)} text={t.text} onEdit={() => d.edit(k)}>
          <IconButton icon="trash" title="Remove template" onClick={() => drop(i)} />
        </CardRead>
      )
    return (
      <div key={k} className="preset tpl-card editing" data-esc onKeyDown={d.keys(k)}>
        <div className="tpl-head">
          <input className="tpl-name-in" autoFocus value={e.name} placeholder="Its name, as the new-workspace page lists it" aria-label="Name" onChange={x => d.put(k, { name: x.target.value })} />
          {over(e)}
          <CardSave ok={!!e.name.trim()} onSave={() => d.save(k)} onCancel={() => d.cancel(k)} />
        </div>
        <textarea className="mono" rows={5} spellCheck={false} value={e.text} placeholder="Fix this: {{prompt}}" aria-label="Text" onChange={x => d.put(k, { text: x.target.value })} />
        <VarChips vars={TEMPLATE_VARS} value={e.text} onChange={text => d.put(k, { text })} />
      </div>
    )
  }
  return (
    <>
      {value.map((t, i) => card(keys.current[i], t, i))}
      {d.adding !== null && d.drafts.has(d.adding) && card(d.adding, d.drafts.get(d.adding)!, -1)}
      <div className="row">
        <button type="button" disabled={d.adding !== null} onClick={() => d.add(value.length ? { name: `template-${value.length + 1}`, text: '{{prompt}}' } : EXAMPLE_TEMPLATE)}>
          <Icon name="plus" /> Add template
        </button>
      </div>
    </>
  )
}

// taken: the other lists' slugs (the daemon keeps them unique everywhere: one taken elsewhere gets a -2 there)
export function ActionsField({ value = [], onChange, taken = [], permMax }: { value?: RunAction[]; onChange: (v: RunAction[]) => void; taken?: (string | undefined)[]; permMax?: string /* A85: the ceiling */ }) {
  const keys = useRef<number[]>([]) // like keys, for the cards
  while (keys.current.length < value.length) keys.current.push(Math.random())
  const fresh = useRef(new Set<number>()) // cards made here: the slug follows the name until it's typed
  const [only, setOnly] = useState<RunAction['target'] | ''>('') // the filter: one target's, or all
  const d = useDrafts(value, onChange, keys)
  const others = (k: number) => new Set([...taken, ...value.filter((_, j) => keys.current[j] !== k).map(a => a.slug)].filter((x): x is string => !!x))
  const named = (k: number, name: string) => d.put(k, fresh.current.has(k) ? { name, slug: name.trim() ? actionSlug(name, others(k)) : undefined } : { name })
  const drop = (i: number) => (keys.current.splice(i, 1), onChange(value.filter((_, j) => j !== i)))
  // a copy right under it, for another agent, open to edit: the filter would hide it, so it goes
  const clone = (i: number) => {
    const k = Math.random()
    keys.current.splice(i + 1, 0, k)
    fresh.current.add(k)
    setOnly('')
    const copy = { ...value[i], slug: actionSlug(value[i].slug || value[i].name, new Set([...taken, ...value.map(a => a.slug)].filter((x): x is string => !!x))) }
    onChange([...value.slice(0, i + 1), copy, ...value.slice(i + 1)])
    d.put(k, copy)
  }
  const used = TARGETS.filter(([v]) => value.some(a => a.target === v))
  const show = used.length > 1 && used.some(([v]) => v === only) ? only : '' // the last of a target gone: all again
  const targetName = (t: RunAction['target']) => TARGETS.find(([v]) => v === t)?.[1] ?? t
  const card = (k: number, a: RunAction, i: number) => {
    const e = d.drafts.get(k)
    if (!e)
      return (
        <CardRead key={k} name={a.name} tags={<span className="tag">{targetName(a.target)}</span>} text={a.text} onEdit={() => d.edit(k)}>
          <IconButton icon="copy" title="Duplicate (for another agent)" onClick={() => clone(i)} />
          <IconButton icon="trash" title="Remove action" onClick={() => drop(i)} />
        </CardRead>
      )
    return (
      <div key={k} className="preset tpl-card editing" data-esc onKeyDown={d.keys(k)}>
        <div className="tpl-head">
          <input className="tpl-name-in" autoFocus value={e.name} placeholder="Its name, as Run ▾ shows it" aria-label="Name" onChange={x => named(k, x.target.value)} />
          <select value={e.target} aria-label="For" onChange={x => d.put(k, { target: x.target.value as RunAction['target'] })}>
            {TARGETS.map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
          <CardSave ok={!!e.name.trim()} onSave={() => d.save(k)} onCancel={() => d.cancel(k)} />
        </div>
        <textarea className="mono" rows={3} spellCheck={false} value={e.text} placeholder={ACTION_EG[e.target]} aria-label="Text" onChange={x => d.put(k, { text: x.target.value })} />
        <VarChips vars={ACTION_VARS} value={e.text} onChange={text => d.put(k, { text })} />
        {e.target !== 'shell' && ( // A82: a new tab of its agent starts with them; a live one keeps its own
          <span className="action-slug-row muted small">
            <input className="mono" value={e.model ?? ''} placeholder="model: its own" aria-label="Model" spellCheck={false} onChange={x => d.put(k, { model: x.target.value || undefined })} />
            <EffortPick efforts={e.target === 'any' ? undefined : EFFORTS[e.target]} value={e.effort} onChange={effort => d.put(k, { effort })} />
            {(e.target === 'any' || PERMS[e.target]) && <PermPick value={e.perm} max={permMax} onChange={perm => d.put(k, { perm })} />}
          </span>
        )}
        {e.target !== 'shell' && (
          <label className="action-slug-row muted small">
            Slug
            <input
              className={`mono action-slug${e.slug && others(k).has(e.slug) ? ' bad' : ''}`}
              value={e.slug ?? ''}
              placeholder={actionSlug(e.name, others(k))}
              aria-label="Slug"
              spellCheck={false}
              data-tip={e.slug && others(k).has(e.slug) ? 'Another action has it: this one gets a -2' : 'Its slug, unique: a workflow’s agent block uses it (use: …). Set from the name; type your own'}
              onChange={x => (fresh.current.delete(k), d.put(k, { slug: x.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 40) || undefined }))}
            />
            <span>a workflow's agent block uses it</span>
          </label>
        )}
      </div>
    )
  }
  return (
    <>
      {used.length > 1 && (
        <div className="actions-only">
          <span className="muted small">Show</span>
          <select value={show} aria-label="Show actions for" onChange={e => setOnly(e.target.value as RunAction['target'] | '')}>
            <option value="">All</option>
            {used.map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
        </div>
      )}
      {value.map((a, i) => (show && a.target !== show ? null : card(keys.current[i], a, i)))}
      {d.adding !== null && d.drafts.has(d.adding) && card(d.adding, d.drafts.get(d.adding)!, -1)}
      <div className="row">
        <button type="button" disabled={d.adding !== null} onClick={() => fresh.current.add(d.add({ name: '', target: show || 'claude', text: '' }))}>
          <Icon name="plus" /> Add action
        </button>
      </div>
    </>
  )
}

export type GlobalSec = 'actions' | 'templates' | 'git' | 'notifications'
// C52: which of gh's accounts this project's gh runs as (daemon/ghAccount.ts); not there with fewer than two, and none picked
function GhAccount({ id, value }: { id: string; value?: string }) {
  const [list, setList] = useState<string[]>()
  const [err, setErr] = useState('')
  useEffect(() => void api.call<string[]>('ghAccounts').then(setList, () => setList(undefined)), []) // a phone's, an older daemon's: no such list
  if (!list || (list.length < 2 && !value)) return null
  return (
    <Group title="GitHub account" hint="Who Laki is on GitHub here: PRs, checks, Ship, issues, and gh and git over HTTPS in this project's tabs from their next start. SSH hosts and cloud workspaces use their own gh" act={
        <select aria-label="GitHub account" value={value ?? ''} onChange={e => void api.call('projectSet', { id, ghAccount: e.target.value }).then(() => setErr(''), (x: Error) => setErr(x.message))}>
          <option value="">The one gh uses</option>
          {[...new Set([...list, ...(value ? [value] : [])])].map(x => (
            <option key={x} value={x}>
              {x}
              {!list.includes(x) && ' (signed out)'}
            </option>
          ))}
        </select>
      }
    >
      {value && !list.includes(value) && <p className="hint">gh isn't signed in as {value}: run gh auth login in a terminal</p>}
      {err && <div className="warn small">{err}</div>}
    </Group>
  )
}

// S116: the secret-looking variables this project's agents, and the shells they open, get even with Hide secrets on
function LetThrough({ id, value }: { id: string; value?: string[] }) {
  const [err, setErr] = useState('')
  const now = (value ?? []).join(', ')
  return (
    <Group title="Let through" hint="Variables like NPM_TOKEN that this project's agents, and the shells they open, get even with Hide secret-looking variables from agents on" act={
        <input key={now} style={{ width: 220 }} defaultValue={now} placeholder="NPM_TOKEN, GH_TOKEN" aria-label="Variables to let through" onBlur={e => e.target.value !== now && void api.call('projectSet', { id, envAllow: e.target.value.split(/[\s,]+/).filter(Boolean) }).then(() => setErr(''), (x: Error) => setErr(x.message))} />
      }
    >
      {err && <div className="warn small">{err}</div>}
    </Group>
  )
}

// #3: a project's cost warning: Settings' (none of its own), its own amounts, or off here
function CostWarnField({ value, all, link, onSave }: { value?: CostWarn; all?: CostWarn; link: ReactNode; onSave: (v: CostWarn | null) => unknown }) {
  const mode = value?.on === false ? 'off' : value?.yellow || value?.red ? 'own' : 'all'
  const own = { yellow: value?.yellow ?? COST_WARN.yellow, red: value?.red ?? COST_WARN.red }
  return (
    <Group title="Cost warning" hint="Its workspaces' cost turns yellow, then red, past these dollars (its agents' chats at API prices), and Laki tells you once at each" act={
        <select aria-label="Cost warning" value={mode} onChange={e => onSave(e.target.value === 'off' ? { on: false } : e.target.value === 'own' ? own : null)}>
          <option value="all">As in Settings ({costSays(all)})</option>
          <option value="own">Its own amounts</option>
          <option value="off">Off here</option>
        </select>
      }
    >
      {mode === 'all' && <p className="hint">Every project's: {link}</p>}
      {mode === 'own' && (
        <span className="nt-when">
          {(['yellow', 'red'] as const).map(k => (
            <span key={k} className="nt-when">
              {k} $
              <input type="number" min={0.01} step={1} style={{ width: 64 }} aria-label={`Cost warning: ${k}`} defaultValue={own[k]} onChange={e => Number(e.target.value) > 0 && onSave({ ...own, [k]: Number(e.target.value) })} />
            </span>
          ))}
        </span>
      )}
    </Group>
  )
}

// F14: a project's auto-answer rules: each one's tool, pattern and how often it answered; Remove; a new one checked
// as the daemon checks it (rulePattern), which says why when it refuses one
function AllowRules({ rules, onSave }: { rules: AllowRule[]; onSave: (allow: AllowRule[]) => Promise<unknown> }) {
  const [tool, setTool] = useState('Bash')
  const [pattern, setPattern] = useState('')
  const [err, setErr] = useState('')
  const save = (l: AllowRule[]) => onSave(l).then(() => (setErr(''), true), (e: Error) => (setErr(e.message), false))
  const add = () => rulePattern(tool, pattern) && void save([...rules, { tool, pattern: pattern.trim(), addedAt: Date.now() }]).then(ok => ok && setPattern(''))
  return (
    <Group title="Auto-answer rules" hint="Permission asks Laki answers Allow for every agent in this project, as your click would: a command that starts with a Bash rule (or matches its *), a path inside the worktree that matches a file rule (* and ** as in a glob). Never a risky command (rm -rf, sudo, a force push…), one chained with ; && |, a path outside the worktree, a question, a plan or a secret. Only you add them; each answer is in daemon.log">
      <div className="setting-box">
        {rules.map((r, i) => (
          <div key={`${r.tool}:${r.pattern}`} className="switch-row allow-rule">
            <span className="tag">{r.tool}</span>
            <code className="grow">{r.pattern}</code>
            <span className="muted small">{r.hits ? `${r.hits} answered` : 'not used yet'}</span>
            <IconButton icon="x" title="Remove this rule" onClick={() => void save(rules.filter((_, j) => j !== i))} />
          </div>
        ))}
        <div className="switch-row allow-rule">
          <select value={tool} aria-label="Tool" onChange={e => setTool(e.target.value)}>
            {RULE_TOOLS.map(t => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <input className="mono grow" value={pattern} aria-label="Pattern" placeholder={tool === 'Bash' ? 'npm test' : 'src/**/*.ts'} onChange={e => (setPattern(e.target.value), setErr(''))} onKeyDown={e => e.key === 'Enter' && add()} />
          <button type="button" disabled={!rulePattern(tool, pattern)} data-tip={pattern.trim() && !rulePattern(tool, pattern) ? 'Not one Laki takes: a risky or chained command, a bare *, or a path outside the worktree' : undefined} onClick={add}>
            Add
          </button>
        </div>
      </div>
      {err && <div className="warn small">{err}</div>}
    </Group>
  )
}

// a short list a project keeps: a word a row with its Remove, a box to add one, the suggestions; saved as it changes, a
// refusal said under it
type WordListProps = { title: string; hint: string; items: string[]; label: string; placeholder: string; suggest?: string[]; note?: (i: number) => string | undefined; onSave: (items: string[]) => Promise<unknown> }
function WordList({ title, hint, items, label, placeholder, suggest = [], note, onSave }: WordListProps) {
  const [word, setWord] = useState('')
  const [err, setErr] = useState('')
  const save = (l: string[]) => onSave(l).then(() => (setErr(''), true), (e: Error) => (setErr(e.message), false))
  const add = (g = word.trim()) => g && !items.includes(g) && void save([...items, g]).then(ok => ok && setWord(''))
  const eg = suggest.filter(g => !items.includes(g))
  return (
    <Group title={title} hint={hint}>
      <div className="setting-box">
        {items.map((g, i) => (
          <div key={g} className="switch-row allow-rule">
            <code className="grow">{g}</code>
            {note?.(i) && <span className="muted small">{note(i)}</span>}
            <IconButton icon="x" title="Remove" onClick={() => void save(items.filter(x => x !== g))} />
          </div>
        ))}
        <div className="switch-row allow-rule">
          <input className="mono grow" value={word} aria-label={label} placeholder={placeholder} onChange={e => (setWord(e.target.value), setErr(''))} onKeyDown={e => e.key === 'Enter' && add()} />
          <button type="button" disabled={!word.trim()} onClick={() => add()}>
            Add
          </button>
        </div>
        {eg.length > 0 && (
          <div className="row-buttons">
            <span className="muted small">Suggested:</span>
            {eg.map(g => (
              <button key={g} type="button" className="link small mono" onClick={() => add(g)}>
                {g}
              </button>
            ))}
          </div>
        )}
      </div>
      {err && <div className="warn small">{err}</div>}
    </Group>
  )
}
// F15: Always ask for: path globs no rule answers for (an Edit, Write or MultiEdit of a matching path, a command naming
// one); the suggestions are only offered, none saved until you add it
const AlwaysAsk = ({ globs, onSave }: { globs: string[]; onSave: (globs: string[]) => Promise<unknown> }) => (
  <WordList title="Always ask for" hint="Paths no auto-answer rule answers for: an edit of a matching file, or a command that names one, is always asked, and its card says which glob held it (* and ** as in a glob; one without / matches that name in any folder). Only you change them" items={globs} label="Path glob" placeholder="**/migrations/**" suggest={ALWAYS_ASK_EG} onSave={onSave} />
)
// C16: deny or ask rules on one argument of an MCP tool, a line each: deny github__delete_repo(name:*)
const McpRules = ({ id, rules }: { id: string; rules: { act: 'deny' | 'ask'; rule: string }[] }) => (
  <WordList title="MCP tool rules" hint="Deny or ask on one argument of an MCP tool, a line each: deny github__delete_repo(name:*), ask linear__create_issue(team:ENG*). A deny answers no with no card; an ask is always asked. Deny wins over ask, ask over any allow. Only you change them" items={rules.map(r => `${r.act} ${r.rule}`)} label="A rule" placeholder="deny server__tool(arg:glob)" onSave={items => api.call('projectSet', { id, mcpRules: items.map(x => (m => ({ act: m?.[1] ?? '', rule: m?.[2] ?? x }))(/^(deny|ask)\s+(.+)$/.exec(x.trim()))) })} />
)
// F6: the monorepo's folders that are this project (daemon/sparse.ts)
const ProjectPaths = ({ paths, onSave }: { paths: string[]; onSave: (paths: string[]) => Promise<unknown> }) => (
  <WordList title="Folders of the monorepo" hint="Only some folders of a big repo are this project: its new worktrees check out those and the repo's root files, agents and scripts start in the first one, and Changes and Review show them first (Whole repo shows the rest). Add .claude, .husky or .github too when agents or hooks need them. None: the whole repo. Workspaces made already stay as they are" items={paths} label="A folder of the repo" placeholder="apps/web" note={i => (i ? undefined : 'agents start here')} onSave={onSave} />
)

// its Skills: the ones its new workspaces' agents start without (Claude Code's and Codex's; deny) and the ones never
// left out (allow wins: its .laki.json's deny too); a workspace's Tools… still picks its own. Turn off unused: every
// skill no chat loaded in 30 days (Settings › Agent skill's audit), at a click
function ProjectSkills({ id, value }: { id: string; value?: SkillProfile }) {
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const deny = value?.deny ?? []
  const allow = value?.allow ?? []
  const save = (s: SkillProfile) => api.call('projectSkills', { id, ...s }).then(() => (setErr(''), true), (e: Error) => (setErr(e.message), false))
  const add = (n = name.trim()) => n && !deny.includes(n) && void save({ allow: allow.filter(x => x !== n), deny: [...deny, n] }).then(ok => ok && setName(''))
  const unused = () => {
    setBusy(true)
    api
      .call<SkillAuditView>('skillAudit')
      .then(a => {
        const idle = a.skills.filter(s => s.flags.includes('unused') || s.flags.includes('idle')).map(s => s.name).filter(n => !deny.includes(n) && !allow.includes(n))
        return idle.length ? save({ allow, deny: [...deny, ...new Set(idle)] }) : (setErr('None unused in 30 days'), false)
      }, (e: Error) => setErr(e.message))
      .finally(() => setBusy(false))
  }
  const chips = (l: string[], drop: (n: string) => SkillProfile, tip: string) =>
    l.map(n => (
      <div key={n} className="switch-row allow-rule">
        <code className="grow">{n}</code>
        <IconButton icon="x" title={tip} onClick={() => void save(drop(n))} />
      </div>
    ))
  return (
    <Group title="Skills" hint="The skills its new workspaces' agents start without (Claude Code and Codex), so every start reads fewer: a workspace's Tools… still picks its own. Its .laki.json's skills (deny, allow) add to these once you trust it">
      <div className="setting-box">
        {chips(deny, n => ({ allow, deny: deny.filter(x => x !== n) }), 'On again')}
        {allow.length > 0 && <div className="muted small">Never left out: {allow.join(', ')}</div>}
        <div className="switch-row allow-rule">
          <input className="mono grow" value={name} aria-label="Skill's name" placeholder="a skill's name" onChange={e => (setName(e.target.value), setErr(''))} onKeyDown={e => e.key === 'Enter' && add()} />
          <button type="button" disabled={!name.trim()} onClick={() => add()}>
            Leave out
          </button>
        </div>
        <div className="row-buttons">
          <button type="button" className="link small" disabled={busy} onClick={unused}>
            Leave out the ones unused in 30 days
          </button>
        </div>
      </div>
      {err && <div className="warn small">{err}</div>}
    </Group>
  )
}

// F7: what keeps two workspaces of the project apart (shared/isolation.ts): the variables every tab, setup, run, Done
// check and teardown gets, and examples to copy for common stacks; Teardown (Scripts) takes them down on archive
const ISO_VARS: [string, string][] = [
  ['LAKI_SLOT', "the workspace's number: 0, 1, 2…"],
  ['PORT', 'its first port (3100 + 10 × the slot)'],
  ['PORT_1 … PORT_9', 'the nine after it: a database, a worker, a second server'],
  ['LAKI_DB_SUFFIX', '_ws<slot>: a database name of its own'],
  ['COMPOSE_PROJECT_NAME', '<project>-ws<slot>: docker compose reads it, so each workspace has its own containers and volumes'],
]
const ISO_EGS = (project: string): [string, string][] => [
  ['docker-compose.yml', `services:\n  db:\n    image: postgres:16\n    ports: ["\${PORT_1}:5432"]\n  web:\n    build: .\n    ports: ["\${PORT}:3000"]\n# its name: $COMPOSE_PROJECT_NAME (${project}-ws<slot>), set already`],
  ['.env (DATABASE_URL)', 'DATABASE_URL=postgres://localhost:${PORT_1}/app${LAKI_DB_SUFFIX}'],
  ['Setup', 'docker compose up -d && createdb -p $PORT_1 app$LAKI_DB_SUFFIX'],
  ['Teardown', 'docker compose down -v; dropdb --if-exists app$LAKI_DB_SUFFIX'],
]
function Isolation({ project }: { project: string }) {
  const [copied, setCopied] = useState('')
  const copy = (k: string, v: string) => void navigator.clipboard.writeText(v).then(() => (setCopied(k), setTimeout(() => setCopied(''), 1500)))
  return (
    <Group title="Isolation" hint="Every workspace has ten ports of its own and a number: a dev server, a database or a compose stack that uses these never meets another workspace's. A server on another workspace's port shows ⚠ on both rows. Teardown (Scripts) runs on archive, with the same trust as setup">
      <div className="setting-box iso">
        {ISO_VARS.map(([k, v]) => (
          <div key={k} className="iso-var">
            <code>${k}</code>
            <span className="muted small">{v}</span>
          </div>
        ))}
        {ISO_EGS(project).map(([k, v]) => (
          <div key={k} className="iso-eg">
            <div className="iso-eg-head">
              <span className="small">{k}</span>
              <IconButton icon="copy" title={copied === k ? 'Copied' : `Copy the ${k} example`} onClick={() => copy(k, v)} />
            </div>
            <pre className="mono small">{v}</pre>
          </div>
        ))}
      </div>
    </Group>
  )
}

export function ProjectSection(p: {
  project: ProjectInfo
  noNotes?: boolean // the project page: its own Notes tab has them
  file?: (id: string) => Promise<ProjectConfig>
  rename?: boolean
  script?: keyof Scripts
  global?: { actions?: RunAction[]; templates?: Template[]; simulator?: boolean; flows?: boolean; branchPrefix?: string; doneCheck?: boolean; costWarn?: CostWarn; profiles?: { name: string; agent: string }[] } // Settings' own, which go with this project's (profiles: for MCP servers' switches) (simulator: its switch, which this project's may override; flows: Workflows on)
  taken?: (string | undefined)[] // the other projects' action slugs (an action's slug is unique everywhere)
  onGlobal?: (sec: GlobalSec, title?: string) => void
  onCheckAll?: () => void // U118: the Done check back on for every project
  onMemory?: () => void // Settings' Memory row: the project page's Memory
  onAllow?: (allow: AllowRule[]) => Promise<unknown> // F14: its auto-answer rules, the whole list (refused: the daemon says why)
  onAlwaysAsk?: (globs: string[]) => Promise<unknown> // F15: its Always ask for, the whole list
  onPaths?: (paths: string[]) => Promise<unknown> // F6: its folders in a monorepo, the whole list
  onSave: (o: { name?: string; config: ProjectConfig; notes?: string; color?: string; icon?: string; costWarn?: CostWarn | null; burnCap?: number | null; keepRunning?: boolean }) => unknown // color, icon, costWarn, keepRunning: saved as they're picked
  kept?: { list: SecretKept[]; forget: (k: SecretKept) => Promise<unknown> } // the secrets kept for this project (laki secret's Keep)
  mcpShare?: McpShare // its shared MCP servers' Logs, status and Restart
}) {
  const [name, setName] = useState(p.project.name)
  const name0 = useRef(name) // sent only once changed here: the sidebar's Rename may have saved since
  const [notes, setNotes] = useState(p.project.notes ?? '')
  const notes0 = useRef(notes) // sent only once changed here: the Notes dialog or another client may have saved since
  const [c, setC] = useState<ProjectConfig>(p.project.config ?? {})
  const [file, setFile] = useState<ProjectConfig>({})
  // the lists' note: how many the global ones and these make together (fewer: one here replaces a global one)
  const count = (global: number, own: number, all: number) => `${global} global + ${own} here, ${all} in all`
  const named = (l?: Template[]) => (l ?? []).filter(t => t.name.trim())
  const globalLink = (sec: GlobalSec, label: string, title?: string) =>
    p.onGlobal ? (
      <button type="button" className="link" onClick={() => p.onGlobal?.(sec, title)}>
        {label}
      </button>
    ) : (
      label
    )
  useEffect(() => void p.file?.(p.project.id).then(setFile, () => {}), [p.project.id])
  const first = useRef(true)
  const unsaved = useRef<(() => unknown) | null>(null)
  useEffect(() => {
    if (first.current) return void (first.current = false)
    const save = () => {
      const changedHere = notes !== notes0.current
      const renamed = p.rename && name !== name0.current
      notes0.current = notes // sent once: a later save of the config leaves the Notes dialog's edits be
      name0.current = name
      return p.onSave({ ...(renamed && { name: name.trim() }), config: sent(c), ...(changedHere && { notes }) }) // '': its folder's name
    }
    unsaved.current = save
    const t = setTimeout(() => ((unsaved.current = null), save()), 400)
    return () => clearTimeout(t)
  }, [name, c, notes])
  useEffect(() => () => void unsaved.current?.(), [])
  const badMails = parseMails(c.expose ?? '').filter(m => !MAIL_OK.test(m))
  const badTrailer = (c.trailers ?? []).map(l => l.trim()).find(l => l && !TRAILER.test(l))
  const [menu, openMenu] = useMenu()
  // the project ⋯'s Color and Icon…, as they are now (the view's)
  const lookMenu = (e: MouseEvent) => openMenu(e, [{ colors: TAB_COLORS, value: p.project.color, pick: color => p.onSave({ config: sent(c), color }) }, null, ...iconItems(p.project.icon, icon => p.onSave({ config: sent(c), icon: icon ?? '' }))])
  return (
    <>
      {menu}
      <div className="set-title">
        <h2>{p.project.name}</h2>
        <div className="muted small mono">
          {p.project.path} · {p.project.git ? 'git' : 'folder (no git)'}
        </div>
      </div>
      {(p.project.gone || p.project.slow) && <FolderGone p={p.project} />}
      {p.rename && (
        <Group title="Name" hint="As the sidebar shows it; optional: empty, its folder's name">
          <input value={name} aria-label="Name" placeholder={p.project.path.split('/').filter(Boolean).pop()} onChange={e => setName(e.target.value)} />
        </Group>
      )}
      <Group title="Color and icon" hint="Its mark before its name in the sidebar, menus, the palette and the window's title (an emoji there); the color also on its workspaces' bar where they have none of their own, rail pins and the bubbles">
        <div className="button-row">
          <button type="button" className="pick-btn" aria-haspopup="menu" onClick={lookMenu}>
            <ProjectMark p={p.project} or={p.project.git ? 'fork' : 'folder'} size={14} /> {[p.project.color, p.project.icon && (emojiOf(p.project.icon) ? emojiWords(p.project.icon) : iconWords(p.project.icon))].filter(Boolean).join(' · ') || 'None yet'}
            <Icon name="chevron" size={11} />
          </button>
        </div>
      </Group>
      {p.onMemory && (
        <Group title="Memory" hint="What Claude and Codex get at every start in this project: yours, and what agents learned. Settings › Global memory goes with it">
          <div className="button-row">
            <span className="grow">
              {(m => `${m.filter(x => !x.auto).length} yours · ${m.filter(x => x.auto).length} learned by agents`)(p.project.memory ?? [])}
            </span>
            <button type="button" onClick={p.onMemory}>
              <Icon name="bulb" /> Manage
            </button>
          </div>
        </Group>
      )}
      <CostWarnField value={p.project.costWarn} all={p.global?.costWarn} link={globalLink('notifications', 'Settings › Notifications', 'Cost warning')} onSave={costWarn => p.onSave({ config: sent(c), costWarn })} />
      <Group title="Spend cap for 10 minutes" hint="Past it, this project's agents pause, and only they: their spend is out of the global cap. Empty: in the global one" act={
          <span className="nt-when">$ <input type="number" min={1} max={10000} step={1} style={{ width: 64 }} aria-label="Spend cap for 10 minutes" placeholder="none" defaultValue={p.project.burnCap ?? ''} onBlur={e => (n => n !== (p.project.burnCap ?? null) && p.onSave({ config: sent(c), burnCap: n }))(Number(e.target.value) > 0 ? Number(e.target.value) : null)} /></span>
        }>
        <p className="hint">The global one: {globalLink('notifications', 'Settings › Notifications', 'Spend cap for 10 minutes')}</p>
      </Group>
      {p.project.host && (
        // #2 (daemon/hosts.ts keepOn)
        <Group title="Connection">
          <div className="setting-box">
            <Switch className="switch-row" on={p.project.keepRunning === true} onChange={keepRunning => p.onSave({ config: sent(c), keepRunning })}>
              <Says title="Keep tabs running when the connection drops" hint={`Each tab runs in tmux (or dtach) on ${p.project.host}, so a Wi-Fi blip or a closed lid doesn't end its agent: the tab says Reconnecting… and attaches again. Needs tmux or dtach there; without either, tabs end as before. From each tab's next start`} />
            </Switch>
          </div>
        </Group>
      )}
      {p.onAllow && <AllowRules rules={p.project.allow ?? []} onSave={p.onAllow} />}
      {p.onAlwaysAsk && <AlwaysAsk globs={p.project.alwaysAsk ?? []} onSave={p.onAlwaysAsk} />}
      {p.onAlwaysAsk && <McpRules id={p.project.id} rules={p.project.mcpRules ?? []} />}
      <ProjectSkills id={p.project.id} value={p.project.skills} />
      {!p.noNotes && (
        <Group title="Notes" hint="Markdown, yours: links, how to run it, who to ask. The project's ⋯ › Notes shows them; agents never see them">
          <textarea className="mono notes-field" rows={Math.min(16, Math.max(4, notes.split('\n').length + 1))} value={notes} aria-label="Notes" placeholder="# Links&#10;- Staging: https://…" onChange={e => setNotes(e.target.value)} />
        </Group>
      )}
      {p.onPaths && p.project.git && !p.project.host && <ProjectPaths paths={p.project.paths ?? []} onSave={p.onPaths} />}
      {p.project.git && !p.project.host && (
        <Group title="Worktrees" hint="Where this project's new worktrees go (a path relative to the repo, ~, or a full one); empty: Settings › General's folder. Ones made already stay">
          <FolderField value={c.worktrees} label="This project's worktrees" placeholder={`<the worktrees folder>/${p.project.id}`} onChange={v => setC(y => ({ ...y, worktrees: v }))} />
          {p.project.hasSubmodules && (
            <Switch className="switch-row" on={c.submodules !== false} onChange={on => setC(y => ({ ...y, submodules: on ? undefined : false }))}>
              <Says title="Check out submodules in new worktrees" hint="Before its setup script, from this checkout's copies where it has them; the time it took is in the workspace's log" />
            </Switch>
          )}
        </Group>
      )}
      {p.project.git && (
        <Group title="Branch prefix" hint="What this project's new worktrees' branches start with (feature/, me/); empty: the repo's .laki.json's, else Settings › Git & worktrees'. Ones made already stay">
          <input className="mono" value={c.branchPrefix ?? ''} aria-label="Branch prefix" placeholder={prefixOk(file.branchPrefix) || prefixOk(p.global?.branchPrefix) || 'laki/'} onChange={e => setC(y => ({ ...y, branchPrefix: e.target.value }))} />
          {!!c.branchPrefix?.trim() && !prefixOk(c.branchPrefix) && <span className="field-err">Not a start git takes for a branch (no spaces, .., //, ~^:?*[\ or a leading - / .): the one above it is used</span>}
        </Group>
      )}
      {p.project.git && (
        <Group title="Commit trailers" hint="Lines Ship adds at the end of its commit message, as Token: value; a value may use {{agent}} (Claude Code…), {{workspace}}, {{branch}}. Five at most; empty: the repo's .laki.json's">
          <textarea className="mono env-field" rows={Math.min(TRAILERS_MAX, (c.trailers ?? []).length) + 1} spellCheck={false} aria-label="Commit trailers" value={(c.trailers ?? []).join('\n')} placeholder={(Array.isArray(file.trailers) && file.trailers.join('\n')) || 'Signed-off-by: Ana <ana@example.com>'} onChange={e => setC(y => ({ ...y, trailers: e.target.value ? e.target.value.split('\n') : undefined }))} />
          {badTrailer !== undefined && <span className="field-err">Not Token: value, so not added: {badTrailer}</span>}
          {(c.trailers ?? []).filter(l => l.trim()).length > TRAILERS_MAX && <span className="field-err">{TRAILERS_MAX} at most: the first {TRAILERS_MAX} are added</span>}
        </Group>
      )}
      {!p.project.host && <LetThrough id={p.project.id} value={p.project.envAllow} />}
      {p.project.git && !p.project.host && <GhAccount id={p.project.id} value={p.project.ghAccount} />}
      {p.project.git && (
        <Group title="Pull requests" hint="What Laki may do to this project's PRs, as you on GitHub. Each asks first; merge when green asks as it's turned on for a workspace">
          <div className="setting-box">
            {PR_PERMS.map(([k, title, hint]) => (
              <Switch key={k} className="switch-row" on={prAllows(c, k)} onChange={v => setC(y => ({ ...y, pr: { ...y.pr, [k]: v } }))}>
                <Says title={title} hint={hint} />
              </Switch>
            ))}
          </div>
        </Group>
      )}
      <Group title="Questions an agent moved past" hint="When an agent asks something and goes on before you answer, the question waits under Needs you › Unanswered; your answer still goes to it">
        <div className="setting-box">
          <Switch className="switch-row" on={!!p.project.unanswered} onChange={v => void api.call('unanswered', { project: p.project.id, days: v ? (p.project.unanswered ?? UNANSWERED_DAYS) : 0 }).catch(unansweredFail)}>
            <Says title="Keep unanswered questions" hint="Off by default. Dismiss one, or archive its workspace, and it goes" />
          </Switch>
          {!!p.project.unanswered && (
            <label className="switch-row">
              <input type="number" min={1} max={365} value={p.project.unanswered} aria-label="Days kept" onChange={e => (d => d >= 1 && d <= 365 && void api.call('unanswered', { project: p.project.id, days: d }).catch(unansweredFail))(Math.round(Number(e.target.value)))} />
              <Says title="Days kept" hint="Older ones leave the list" />
            </label>
          )}
        </div>
      </Group>
      {/* A64: a lead and its workers message each other unasked unless this is off */}
      <Group title="Messages between agents" hint="An agent's message to another workspace asks you first; within a family (a lead and the workers it started) it doesn't">
        <div className="setting-box">
          <Switch className="switch-row" disabled={!bridge} tip={bridge ? undefined : 'Set it on the Mac itself'} on={p.project.teamMessages !== 'ask'} onChange={v => void api.call('projectSet', { id: p.project.id, teamMessages: v ? 'family' : 'ask' }).catch(unansweredFail)}>
            <Says title="A lead and its workers talk without asking" hint="On by default. Off: every message between workspaces waits for your Allow" />
          </Switch>
        </div>
      </Group>
      <Group title="Past chats">
        <div className="setting-box">
          <Switch className="switch-row" disabled={!bridge} tip={bridge ? undefined : 'Set it on the Mac itself'} on={!!p.project.chatHistory} onChange={v => void api.call('projectSet', { id: p.project.id, chatHistory: v }).catch(unansweredFail)}>
            <Says title="Agents may search its past chats" hint="Off by default. This project's only, secrets masked, 5 results at a time; a chat may hold words from a page or a log, so agents are told it's data" />
          </Switch>
        </div>
      </Group>
      {!!p.project.cfgBad?.length && (
        <div className="warn small" role="status">
          In the repo's .laki.json:
          {p.project.cfgBad.map(x => (
            <div key={x}>{x}</div>
          ))}
        </div>
      )}
      <Group title="Scripts" hint="For workspace setup, teardown, the Run button and Run ▾'s Test, Lint, Format and Deploy; empty: the repo's .laki.json">
        <ScriptsField value={c} file={file} git={p.project.git} tab={p.script} onChange={x => setC(y => ({ ...y, ...x }))} />
        {(c.ticket?.trim() || file.ticket) && (
          <Switch className="switch-row" on={c.ticketTitle !== false} onChange={on => setC(y => ({ ...y, ticketTitle: on ? undefined : false }))}>
            <Says title="Put the ticket's key in the PR title" hint="Ship's title starts with it (ENG-412: …) unless the title or the branch has it already; the commit message stays as it is" />
          </Switch>
        )}
      </Group>
      {p.project.git && !p.project.host && ((checkNow, state) => (
        <Group title="Done check" hint="As an agent's turn ends having changed files, these run in its worktree before you're told it's done. They run as you, on whatever the agent changed: an agent that may only edit files can make them run anything. A failing script goes back to the agent with its output, 3 times in a row, then it's over to you. None ticked: off (a repo's .laki.json can bring its own check)">
          {state === 'off' && (
            <p className="hint">
              Off for every project: nothing runs. <button type="button" className="link" onClick={p.onCheckAll}>Turn on</button> · {globalLink('git', 'Settings › Git & worktrees', 'Done check')}
            </p>
          )}
          {state === 'none' && <p className="hint">No scripts yet: set lint, test or another under Scripts.</p>}
          <div className="setting-box">
            {CHECK_STEPS.map(k => (
              (has => (
                <Switch key={k} className="switch-row" disabled={!has || state === 'off'} on={!!checkNow.steps?.includes(k)} onChange={v => setC(y => ({ ...y, check: { ...checkNow, steps: CHECK_STEPS.filter(x => (x === k ? v : checkNow.steps?.includes(x))) } }))}>
                  <Says title={`Run ${k}`} hint={has ? `${c[k]?.trim() || file[k]}${k === 'format' ? ' (it may change files)' : ''}` : `Set the ${k} script under Scripts first`} />
                </Switch>
              ))(!!(c[k]?.trim() || file[k]?.trim()))
            ))}
            <Switch className="switch-row" disabled={!checkNow.steps?.includes('test') || state === 'off'} on={!!checkNow.retryFlaky} onChange={v => setC(y => ({ ...y, check: { ...checkNow, retryFlaky: v || undefined } }))}>
              <Says title="Run failed tests once more" hint="On the same files: passing then, they're flaky, and nothing goes back to the agent. Seen 3 times in 14 days, Laki suggests a task to fix one" />
            </Switch>
            <Switch className="switch-row" disabled={!checkNow.steps?.includes('test') || state === 'off'} on={!!checkNow.baseFails} onChange={v => setC(y => ({ ...y, check: { ...checkNow, baseFails: v || undefined } }))}>
              <Says title="Try failed tests on the base too" hint="Up to 10, each alone, on the commit the branch started from: one that fails there isn't sent to the agent and spends no try. Only those: the check stays red, never a pass" />
            </Switch>
            <FlakyTests project={p.project.id} flakes={p.project.flakes} />
            <label className="switch-row">
              <input type="number" min={1} max={60} style={{ width: 80 }} value={checkNow.minutes ?? ''} placeholder="10" disabled={state === 'off' || !checkNow.steps?.length} aria-label="Minutes a script may take" onChange={e => setC(y => ({ ...y, check: { ...checkNow, minutes: e.target.value ? Math.min(60, Math.max(1, Math.round(Number(e.target.value)))) : undefined } }))} />
              <Says title="Minutes a script may take" hint="1 to 60. One that runs over beside other checks runs once more by itself before its agent hears of it" />
            </label>
            <label className="switch-row">
              <select value={checkNow.review ?? ''} disabled={state === 'off'} aria-label="Second opinion" onChange={e => setC(y => ({ ...y, check: { ...checkNow, review: (e.target.value || undefined) as DoneCheck['review'], reviewModel: undefined, reviewEffort: undefined } }))}>
                <option value="">None</option>
                <option value="claude">Claude Code</option>
                <option value="codex">Codex</option>
              </select>
              <Says title="Second opinion" hint="A second agent reads the diff once the scripts pass and lists real problems" />
            </label>
            {checkNow.review && <ReviewModel agent={checkNow.review} check={checkNow} onChange={x => setC(y => ({ ...y, check: { ...checkNow, ...x } }))} />}
          </div>
        </Group>
      ))(c.check ?? file.check ?? {}, checkState(p.global?.doneCheck, CHECK_STEPS.map(k => c[k]?.trim() || file[k])))}
      <Group title="Env" hint={`For every tab, setup and teardown${file.env && Object.keys(file.env).length ? ` · .laki.json has ${Object.keys(file.env).join(', ')}` : ''}`}>
        <EnvField value={c.env} onChange={env => setC(y => ({ ...y, env }))} />
      </Group>
      <McpServers list={c.mcp} share={p.mcpShare} profiles={p.global?.profiles ?? []} onChange={mcp => setC(y => ({ ...y, mcp: mcp.length ? mcp : undefined }))} />
      <Isolation project={p.project.id} />
      {p.global?.flows !== false && (
        <Group title="Workflows">
          <div className="setting-box">
            <Switch className="switch-row" on={c.workflows === true} onChange={v => setC(y => ({ ...y, workflows: v || undefined }))}>
              <Says title="Applicable for Workflows" hint="Run workflow › in this project's workspace menus. Off: the menus leave it out; the Workflows page and ⌘K still run them" />
            </Switch>
          </div>
        </Group>
      )}
      <Group title="Simulator" hint="The side panel's Simulator tab in this project's workspaces: as Settings › Simulators says, or on or off here alone" act={
          <select value={c.simulator === undefined ? '' : c.simulator ? 'on' : 'off'} aria-label="Simulator tab" onChange={e => setC(y => ({ ...y, simulator: e.target.value ? e.target.value === 'on' : undefined }))}>
            <option value="">As in Settings ({p.global?.simulator ? 'on' : 'off'})</option>
            <option value="on">On in this project</option>
            <option value="off">Off in this project</option>
          </select>
        }
      />
      <Group title="Expose to the world" hint="Who can open a tunnel: the popup starts from it every time; emails and *@domains, or empty for anyone with the link">
        <input value={c.expose ?? ''} aria-label="Expose to the world" placeholder={file.expose ? `${file.expose} (.laki.json)` : 'anyone with the link'} onChange={e => setC(y => ({ ...y, expose: e.target.value }))} />
        {badMails.length > 0 && <span className="field-err">Not an address or *@domain: {badMails.join(', ')}</span>}
      </Group>
      <Group title="Actions">
        <Scope tag="This project">
          Only for this project. Run ▾ in its workspaces shows the global actions ({globalLink('actions', 'Settings › Actions')}) and these together:{' '}
          {count(mergeActions(p.global?.actions).length, mergeActions([], c.actions).length, mergeActions(p.global?.actions, c.actions).length)}. One here with
          a global one's name and kind replaces it.
        </Scope>
        <ActionsField value={c.actions} taken={[...(p.global?.actions?.map(a => a.slug) ?? []), ...(p.taken ?? [])]} onChange={actions => setC(y => ({ ...y, actions }))} />
      </Group>
      <Group title="Prompt templates">
        <Scope tag="This project">
          Only for this project. Its new workspaces show these first, then the global templates ({globalLink('templates', 'Settings › Prompt templates')}):{' '}
          {count(named(p.global?.templates).length, named(c.templates).length, named(templatesFor(p.global?.templates, c.templates)).length)}. One here with a
          global one's name replaces it.
        </Scope>
        <TemplatesField value={c.templates} repo={p.project.repoTemplates} onChange={templates => setC(y => ({ ...y, templates }))} />
        {!!p.project.repoTemplates?.length && (
          <div className="repo-tpls">
            <p className="muted small">From the repo&apos;s .laki/prompts, for everyone on it: change them there, in a pull request.</p>
            {p.project.repoTemplates.map(t => (
              <div key={t.name} className="row small" data-tip={t.text.slice(0, 300)}>
                <span className="tag">repo</span>
                <span className="grow">{t.name}</span>
                {named(c.templates).some(x => x.name.trim() === t.name.trim()) && <span className="muted">overridden here</span>}
              </div>
            ))}
          </div>
        )}
      </Group>
      {p.kept && (
        <Group title="Kept secrets">
          <Scope tag="This project">Secrets an agent here asked for that you kept for this project; ones kept for all projects are in Settings › General.</Scope>
          <KeptSecrets list={p.kept.list} onForget={p.kept.forget} />
        </Group>
      )}
    </>
  )
}

// the secrets kept for next time (laki secret's card: Keep for this project, or all projects): names only, never their
// values (the Keychain has them); Remove forgets one. In Settings › General (every one) and a project's settings (its own)
export function KeptSecrets({ list, projects, onForget }: { list: SecretKept[]; projects?: { id: string; name: string }[]; onForget: (k: SecretKept) => Promise<unknown> }) {
  if (!list.length) return <p className="muted small">None yet. When an agent asks for a secret (laki secret), its card can keep it for the project or for all projects.</p>
  return (
    <div className="kept-secrets">
      {list.map(k => (
        <div key={`${k.scope}:${k.label}`} className="row small">
          <Icon name="lock" size={12} />
          <span className="grow">{k.label}</span>
          <span className="muted">
            {k.scope === '*' ? 'all projects' : (projects?.find(p => p.id === k.scope)?.name ?? 'a removed project')} · kept {new Date(k.at).toLocaleDateString()} ·{' '}
            {k.given?.length ? `given ${k.count ?? k.given.length} time${(k.count ?? k.given.length) === 1 ? '' : 's'}, last ${ago(k.given[0].at)} to ${k.given[0].name}` : 'not given yet'}
          </span>
          <button type="button" className="link small danger" onClick={() => void ask(`Remove ${k.label}?`, { text: "Its value goes from the Keychain: next time an agent asks for it, you type it again.", ok: 'Remove', danger: true }).then(ok => ok && onForget(k)).catch(() => {})}>
            Remove
          </button>
        </div>
      ))}
    </div>
  )
}

// the Done check's Second opinion: its model (the ones the agent says it has, as New workspace's menu) and effort (the
// model's, else the agent's); Agent's default first, which leaves the review on its profile's
function ReviewModel({ agent, check, onChange }: { agent: 'claude' | 'codex'; check: DoneCheck; onChange: (c: Pick<DoneCheck, 'reviewModel' | 'reviewEffort'>) => void }) {
  const got = useAgentModels(agent) // U17: the picker's list, the same ask
  const m = check.reviewModel
  return (
    <div className="switch-row row">
      {/* .switch-row is row-reverse: effort first here sits right of the model */}
      <EffortPick efforts={effortsFor(got.items, agent, m)} value={check.reviewEffort} none="Agent's default" label="Second opinion's effort" onChange={e => onChange({ reviewModel: m, reviewEffort: e })} />
      <ModelPicker agent={agent} value={m} placeholder="Agent's default" label="Second opinion's model" onChange={x => onChange({ reviewModel: x, reviewEffort: undefined })} />
      <Says title="Its model and effort" hint="A quick model for every turn, or the strongest for a risky repo" />
    </div>
  )
}

// your quick replies on selected text (settings.selReplies): an emoji and the text a row; a row saves as you leave it,
// an empty one goes. ponytail: the icon is an emoji typed or picked from the list, not a picker of the app's icons
export function QuickRepliesField({ value, onChange }: { value?: SelReply[]; onChange: (v?: SelReply[]) => void }) {
  const [rows, setRows] = useState<SelReply[]>(() => selReplies(value))
  useEffect(() => setRows(selReplies(value)), [JSON.stringify(value)])
  const save = (v: SelReply[]) => (n => (setRows(n), onChange(n.length ? n : undefined)))(selReplies(v)) // kept here too: another add may come before the settings are back
  const put = (i: number, k: Partial<SelReply>) => setRows(l => l.map((r, j) => (j === i ? { ...r, ...k } : r)))
  const more = SEL_EXAMPLES.filter(x => !rows.some(r => r.text === x.text))
  return (
    <div className="setting-box sel-replies">
      <datalist id="sel-icons">{['👍', '❓', '🔧', '🧪', '✂️', '📝', '🚫', '👀', '⚡', '🐛'].map(x => <option key={x} value={x} />)}</datalist>
      {rows.map((r, i) => (
        <div key={i} className="row sel-reply" onBlur={e => !e.currentTarget.contains(e.relatedTarget) && save(rows)}>
          <input className="sel-icon" value={r.icon ?? ''} list="sel-icons" maxLength={16} placeholder="🙂" aria-label="Its icon: an emoji" onChange={e => put(i, { icon: e.target.value })} />
          <input className="grow" value={r.text} maxLength={500} autoFocus={!r.text} placeholder="What it says: Explain this" aria-label="Its text" onChange={e => put(i, { text: e.target.value })} onKeyDown={e => e.key === 'Enter' && !e.nativeEvent.isComposing && e.currentTarget.blur()} />
          <IconButton icon="trash" title="Remove" onClick={() => save(rows.filter((_, j) => j !== i))} />
        </div>
      ))}
      {rows.length < SEL_REPLIES_MAX && (
        <div className="row">
          <button type="button" disabled={rows.some(r => !r.text.trim())} onClick={() => setRows(l => [...l, { icon: '', text: '' }])}>
            <Icon name="plus" /> Add
          </button>
          {more.slice(0, SEL_REPLIES_MAX - rows.length).map(x => (
            <button key={x.text} type="button" className="chip" onClick={() => save([...rows, x])}>
              {x.icon} {x.text}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// R304: Settings' Done checks at once
export const ChecksAtOnce = ({ n, off, set }: { n?: number; off: boolean; set: (n: number) => void }) => (
  <label className="switch-row">
    <select value={n ?? CHECKS_AT_ONCE} disabled={off} aria-label="Done checks at once" onChange={e => set(Number(e.target.value))}>
      {[1, 2, 3, 4, 6, 8].map(x => <option key={x} value={x}>{x}</option>)}
    </select>
    <Says title="Done checks at once" hint="How many workspaces' scripts run at a time on this Mac; the rest wait in line. Check now on a tab goes ahead of it" />
  </label>
)
