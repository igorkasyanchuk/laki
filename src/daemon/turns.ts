// What an agent's turns leave behind: what each changed (below), the next prompt, a chat handed to the other agent.
// The next prompt (settings.nextPrompt, off unless true): as a claude or codex turn ends, Laki AI's model guesses what
// you'd send next from your last message and its answer, one line the Reader's box shows greyed out until a turn starts
// (Tab takes it). main.ts imports it (turnStarts, turnEnds), core doesn't: core keeps what the view shows on the tab's
// runtime (suggest, changes).

import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, constants, copyFileSync, createReadStream, existsSync, mkdirSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createInterface } from 'node:readline'
import { basename, dirname, join, sep } from 'node:path'
import { createIn, inRoot } from './storageIO.ts'
import { AGENT_NAMES, aiOn, type RiskHeld, type Tab, type TurnFile, type TurnKept, type Workspace } from '../shared/types.ts'
import { atWork, branchTurnEnd } from './pr.ts'
import { addTab, broadcast, changed, deliver, exec, findWs, presets, reviewNotesTurn, rtOf, save, sessions, state, storageOf, tabsOf, tracked, turnEnds, turnStarts, wsLog, wsNew } from './core.ts'
import { stopScan, stopTurn } from './stopWhy.ts'
import { alertShow } from './alerts.ts'
import { hidden, type HoldEnd, phoneHeld, phoneLong, riskGate, turnRisk } from './phone.ts'
import { widgetEvent } from './widgets.ts'
import { dir } from './dir.ts'
import { readJson, writeAtomic } from '../shared/conn.ts'
import { typedOf } from '../shared/promptHistory.ts'
import { HIDDEN_RISK, holdLine, isTestPath, matchesRiskHold, type RiskLine, riskWeight, riskWords, topRiskLine, turnLines } from '../shared/walk.ts'
import { diff, genMark, g as gHere, gStdin, inside, treeOf, turnDir, skippedBack, treeSkipped, type Skipped } from './files.ts'
import { chunked } from './ship.ts'
import { chatRead, usageWs } from './meters.ts'
import { aiOnce, hasKey, sysArgs } from './ai.ts'
import { accountEnv, accountFor, accountNamed, homeDir } from './accounts.ts'
import { redact, transcriptOf, turnCostOf } from './share.ts'
import { execGroup, own } from './resources.ts'
import { wsDir } from './sparse.ts'
import { cutOffDone, cutOffHook, cutOffSet } from './cutOff.ts'

const SUGGEST_SYSTEM = `You guess the next message a developer sends their coding agent (Claude Code or Codex), from their last message and the agent's answer. Answer with that message alone: one short line, at most 15 words, in their voice, an instruction or a question ("run the tests", "now add a test for it"). No quotes, no preamble. When the answer asks them to pick or confirm, the likely pick. When there is no clear next step, answer NONE.`
const ANSWER_MAX = 6000 // the end of a long answer: what it asks is there

export async function suggestNext(tab: Tab, last: string) {
  const r = rtOf(tab.id)
  const asked = r.asked ?? ''
  try {
    const text = await aiOnce({ system: SUGGEST_SYSTEM, prompt: `Their last message:\n${asked || '(not known)'}\n\nThe agent's answer:\n${last.length > ANSWER_MAX ? `…${last.slice(-ANSWER_MAX)}` : last}`, ask: `next prompt: ${tab.name}` })
    const line = (text.trim().split('\n')[0] ?? '').replace(/^["'`“]+|["'`”]+$/g, '').trim().slice(0, 200)
    if (!line || /^none\W*$/i.test(line)) return
    if (r.status !== 'idle' || r.last !== last) return // a turn started meanwhile: it's that one's to guess
    r.suggest = line
    changed()
  } catch (e) {
    wsLog({ id: tab.workspace }, `next prompt: ${(e as Error).message}`)
  }
}

// settings.longTurn (minutes): a turn at work that long says so, once. Only working time counts, tick by tick: not an ask
// or a plan limit it waits on, and a gap between ticks (the Mac asleep) counts as LONG_GAP at most
const LONG_GAP = 300_000
const longs = new Map<string, { worked: number; at?: number; said?: boolean }>()
turnEnds.add(tab => void longs.delete(tab.id))
turnEnds.add(branchTurnEnd) // #8: the branch its first turn ended on
turnStarts.add(tab => (longs.delete(tab.id), stopScan(tab, { status: 'running', since: Date.now() }))) // an Esc ends a turn with no hook: the next one starts over
// F136: turn.start, as an agent's turn begins: its prompt's start, secrets out, none while Recording mode hides its workspace
const PROMPT_SAYS = 500
turnStarts.add((tab, { prompt, goesOn }) => void (!goesOn && widgetEvent('turn.start', { ...(prompt && !hidden(state.workspaces.find(w => w.id === tab.workspace)) && { prompt: redact(prompt).slice(0, PROMPT_SAYS) }) }, tab.workspace, tab)))
const spell = (ms: number) => (m => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`))(Math.round(ms / 60000))
export function longTurnTick(now = Date.now()) {
  const min = Number(state.settings?.longTurn)
  if (!(min > 0)) return longs.clear(), []
  const told: string[] = []
  for (const tab of state.tabs.filter(tracked)) {
    const r = rtOf(tab.id)
    const s = sessions.get(tab.id)
    if (r.status === 'idle' || !s || s.exited) { // sweepRunning's end has no hook
      longs.delete(tab.id)
      continue
    }
    const l = longs.get(tab.id) ?? { worked: 0 }
    longs.set(tab.id, l)
    if (r.status !== 'running' || r.limit) {
      l.at = undefined
      continue
    }
    if (l.at) l.worked += Math.max(0, Math.min(now - l.at, LONG_GAP))
    l.at = now
    if (l.said || l.worked < min * 60000) continue
    l.said = true
    told.push(tab.id)
    const ws = state.workspaces.find(w => w.id === tab.workspace)
    const name = ws?.name || tab.workspace
    const text = `${name} has been working for ${spell(l.worked)}`
    broadcast({ ev: 'long', tab: tab.id, ws: tab.workspace, name, text })
    phoneLong(tab, text)
    widgetEvent('turn.long', { minutes: Math.round(l.worked / 60000) }, tab.workspace, tab)
  }
  return told
}
// the notification's Stop: that turn's Esc. A notification outlives its turn: under a later turn, or an ask (Esc would answer it), nothing
export function longStop(p: { tab?: unknown }) {
  const id = String(p.tab ?? '')
  const stopped = !!longs.get(id)?.said && rtOf(id).status === 'running'
  if (stopped) stopTurn(id, 'you, from its notification')
  return { stopped }
}

// a turn of yours that ended with an answer: not a workflow's (its next prompt is the workflow's), nothing queued after it
turnEnds.add((tab, o) => {
  const s = state.settings
  if (!s?.nextPrompt || !aiOn(s) || o.failed || o.limit || !o.last || !tracked(tab) || tab.flow || tab.queue?.length) return
  if (tab.preset !== 'claude' && tab.preset !== 'codex') return
  if ((s.ai?.backend ?? 'openrouter') === 'openrouter' && !hasKey()) return // no key: no model to ask
  void suggestNext(tab, o.last)
})

// a chat handed to the other agent (a tab's right click › Continue in Codex / Claude Code: a limit, a stuck agent): a
// new tab of it in the same worktree, told to read a handover first, a Markdown file in the storage folder (the chat as
// the Reader reads it, your messages and its answers, the newest HANDOVER_MAX; the files changed against the base). The
// old tab stays as it is. ponytail: the chat as it was said, not summed up by a model; a host's workspace (no storage
// folder) gets it in the prompt. fresh (API 282): to a new session of the same agent and profile instead (the Reader's
// Cache went cold line: a long chat's next message would read it all again uncached)
const HANDOVER_MAX = 40_000
// the chat the agent has now: the Reader's lines after its last New session (a /clear), not the earlier ones it shows above
const sinceNew = <T extends { who: string }>(said: T[]) => said.slice(said.findLastIndex(x => x.who === 'new') + 1)
export async function tabHandover(o: { tab?: string; to?: string; fresh?: boolean }) {
  const tab = state.tabs.find(t => t.id === o.tab)
  if (!tab || !tracked(tab) || (tab.preset !== 'claude' && tab.preset !== 'codex')) throw new Error('a Claude Code or Codex tab hands its chat over')
  const fresh = o.fresh === true
  const to = fresh ? tab.preset : (o.to ?? (tab.preset === 'claude' ? 'codex' : 'claude'))
  if ((!fresh && to === tab.preset) || (to !== 'claude' && to !== 'codex')) throw new Error(`to ${tab.preset === 'claude' ? 'codex' : 'claude'}: the other one`)
  const ws = findWs(tab.workspace)
  if (ws.archived) throw new Error(`${ws.name ?? ws.id} is archived: restore it first`)
  const from = `${fresh ? 'an earlier session of ' : ''}${AGENT_NAMES[tab.preset as 'claude']}`
  const said = sinceNew(chatRead({ tab: tab.id }).said ?? []).filter(x => x.who === 'you' || x.who === 'agent')
  const parts: string[] = []
  let n = 0
  for (const x of [...said].reverse()) {
    const part = `### ${x.who === 'you' ? 'The user' : from}\n\n${x.text.trim()}\n`
    if (n + part.length > HANDOVER_MAX && parts.length) break
    parts.unshift(part)
    n += part.length
  }
  const d = state.projects.find(p => p.id === ws.project)?.git === false ? undefined : await diff(ws.id).catch(() => undefined)
  const changes = d?.files.length ? `${d.files.map(f => `- ${f.path} (+${f.add} −${f.del})`).join('\n')}\n\nThe whole diff: \`git diff ${d.from}\` (new files aren't committed: \`git status\`).` : 'Nothing yet.'
  const folder = storageOf(ws)
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')
  const chat = parts.join('\n')
  const pics = folder ? await handoverPics(tab, ws, chat, join(folder, `handover-${stamp}`)) : { text: chat, list: [] } // ponytail: a host's workspace (no storage folder) carries none
  const picsMd = pics.list.length ? `## Pictures and files\n\nFrom the chat, copied here: open each first (Claude Code: Read; Codex: view_image).\n\n${pics.list.map(x => `- ${x}`).join('\n')}\n\n` : ''
  const md = `# Handover from ${from}\n\n${from} worked on this task in this worktree until now; you carry on. Below: its chat with the user (${parts.length < said.length ? `the last ${parts.length} of ${said.length} messages` : 'all of it'}), then what it changed.\n\n## The chat\n\n${pics.text || '(nothing said yet)'}\n${picsMd}## What changed against ${d?.base ?? ws.base}\n\n${changes}\n`
  // S73: a new file ('wx': a link put at its name is never written through; the next name then)
  const file = folder && createIn(folder, n => join(folder, `handover-${tab.preset}-to-${to}-${stamp}${n > 1 ? `-${n}` : ''}.md`), md)
  const prompt = `You're taking over this task from ${from}, which worked on it in this worktree until now. ${file ? `Read ${file} first: its chat with the user and what it changed${pics.list.length ? `, then each picture and file it lists (Claude Code: Read; Codex: view_image)` : ''}.` : `Its chat with the user and what it changed:\n\n${md}`}\n\nThen carry on from where it stopped: check the code as it is now, don't redo what's done, and finish what the user asked last.`
  const preset = (fresh && tab.profile && presets().some(p => p.name === tab.profile && !p.off) ? tab.profile : undefined) ?? presets().find(p => p.agent === to && !p.off)?.name ?? to
  const t = addTab(ws.id, { preset, prompt, name: fresh ? `${tab.name}: new session` : `${to}: continued` })
  wsLog(ws, `${tab.name} handed over to ${t.name}${file ? `: ${file}` : ''}`)
  return { tab: t.id, name: t.name, ...(file && { file }) }
}

// a handover's pictures and files: Claude's pasted pictures (base64 image blocks in its transcript), Codex's (data:
// URLs, local_images' paths), and paths the chat names in Laki's pasted images or files, the workspace's storage folder
// or the temp folder: copied to <storage>/handover-<stamp>/ (0700, files 0600), each path in the text rewritten to its
// copy. Not one inside the worktree (the next agent reads it there), a secret's name, over 10 MB, nor past the newest 20;
// a picture once (Codex's transcript has each twice: its response_item's and its event_msg's). The transcript is read a
// line at a time, so a long one doesn't hold the daemon up
const PIC_MAX = 10 << 20
const PICS = 20
const SECRET_NAME = /^\.env|\.(pem|key|p12)$|^id_[a-z0-9]+|(^|[-_.])(api[-_]?key|secret|token|credentials?)([-_.]|$)/i
const real = (p: string) => {
  try {
    return realpathSync(p)
  } catch {}
}
export async function handoverPics(tab: Tab, ws: Workspace, text: string, to: string): Promise<{ text: string; list: string[] }> {
  const found: ({ data: Buffer; ext: string } | { path: string })[] = []
  const agent = tab.preset === 'claude' || tab.preset === 'codex' ? tab.preset : undefined
  const file = agent && tab.resumeId ? transcriptOf(agent, accountNamed(tab.account ?? '')?.dir ?? homeDir(agent), tab.resumeId) : undefined
  const walk = (v: unknown, key = ''): void => {
    if (typeof v === 'string') {
      const m = /^data:image\/(png|jpe?g|gif|webp);base64,(.+)$/s.exec(v)
      if (m) found.push({ data: Buffer.from(m[2], 'base64'), ext: m[1].replace('jpeg', 'jpg') })
      else if (key === 'local_images' && v.startsWith('/')) found.push({ path: v })
    } else if (Array.isArray(v)) v.forEach(x => walk(x, key))
    else if (v && typeof v === 'object') {
      const o = v as { type?: unknown; source?: { type?: unknown; data?: unknown; media_type?: unknown } } // an image part: claude's
      if (o.type === 'image' && o.source?.type === 'base64' && typeof o.source.data === 'string') found.push({ data: Buffer.from(o.source.data, 'base64'), ext: /(png|jpe?g|gif|webp)/.exec(String(o.source.media_type))?.[1]?.replace('jpeg', 'jpg') ?? 'png' })
      else for (const [k, x] of Object.entries(v)) walk(x, k === 'local_images' ? k : key)
    }
  }
  try {
    if (file && statSync(file).size < 256 << 20)
      for await (const line of createInterface({ input: createReadStream(file, 'utf8'), crlfDelay: Infinity })) {
        if (!line.includes('image')) continue // a picture's line says so (image, input_image, local_images, data:image)
        try {
          const j = JSON.parse(line)
          if (j.type === 'user' || j.type === 'response_item' || j.type === 'event_msg') walk(j)
        } catch {}
      }
  } catch {}
  const roots = [join(dir, 'images'), join(dir, 'files'), storageOf(ws), tmpdir(), '/tmp'].flatMap(r => (r && real(r) ? [real(r)! + sep] : []))
  const said = [...new Set([...text.matchAll(/(?<![\w.~-])\/[^\s'"`<>()[\]{}]+/g)].map(m => m[0].replace(/[.,:;!?]+$/, '')))]
  for (const p of said) found.push({ path: p })
  const tree = real(ws.path)
  const keep = found.filter(f => {
    if ('data' in f) return f.data.length > 0 && f.data.length <= PIC_MAX
    const r = real(f.path)
    const st = r ? statSync(r, { throwIfNoEntry: false }) : undefined
    return !!r && !!st?.isFile() && st.size <= PIC_MAX && !SECRET_NAME.test(basename(r)) && !(tree && (r + sep).startsWith(tree + sep)) && roots.some(x => r.startsWith(x)) && !r.startsWith(to + sep)
  })
  const seen = new Set<string>()
  const list: string[] = []
  let out = text
  let n = 0
  const once = (f: (typeof keep)[number]) => {
    const r = 'data' in f ? createHash('sha1').update(f.data).digest('hex') : real(f.path)!
    if (seen.has(r)) return false
    seen.add(r)
    return true
  }
  for (const f of keep.filter(once).slice(-PICS)) {
    mkdirSync(to, { recursive: true, mode: 0o700 })
    inRoot(dirname(to), to) // S73: <storage>/handover-<stamp>, never a link out of it
    // each a new file (a name taken, by a handover this same minute or a link put there: the next number)
    const copy = (() => {
      for (;;) {
        const c = join(to, 'data' in f ? `picture-${++n}.${f.ext}` : `${++n}-${basename(f.path)}`)
        try {
          if ('data' in f) writeFileSync(c, f.data, { mode: 0o600, flag: 'wx' })
          else copyFileSync(f.path, c, constants.COPYFILE_EXCL)
          return c
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code !== 'EEXIST' || n > 999) throw e
        }
      }
    })()
    if (!('data' in f)) (chmodSync(copy, 0o600), (out = out.replace(new RegExp(`${f.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[.,:;!?]*(?:[\\s'"\`<>()[\\]{}]|$))`, 'g'), () => copy))) // the whole path only: not /tmp/a inside /tmp/a.png
    list.push('data' in f ? `${copy} (a picture pasted in the chat)` : `${copy} (was ${f.path})`)
  }
  return { text: out, list }
}

// ---------- each turn's changes (settings.turnChanges, on unless false): a card under the Reader's last answer
// (Edited 3 files +42 −7, Review, Undo), Changes' This turn. The worktree as a tree, through an index of its own per
// workspace (<data>/turns/<ws>.index: git add -A, write-tree; the worktree's own index never touched), as a turn starts
// (claude's UserPromptSubmit; codex has no start: its last turn's end) and as it ends: what differs is the turn's. Undo
// writes those files back as they were before it, only while they're still as it left them.
// The card is the last turn per tab, in memory; every turn that changed something is also kept on disk (F1, below).
// An SSH host's workspace too: its git through the host's connection (g), a file the turn added removed there (rmIn).
export const TURN_FILES = 50
// git in the worktree, here or on its host (core's exec: its connection, noNested's guards; env's author as git's own
// user there: commit-tree's)
const g = (ws: Workspace, args: string[], env?: NodeJS.ProcessEnv): Promise<string> =>
  ws.host ? exec(ws, 'git', ['-c', 'core.quotePath=false', ...(env?.GIT_AUTHOR_NAME ? ['-c', `user.name=${env.GIT_AUTHOR_NAME}`, '-c', `user.email=${env.GIT_AUTHOR_EMAIL ?? ''}`] : []), '--literal-pathspecs', ...args]).then(r => r.stdout) : gHere(ws, args, env)
// a turn's files (thousands, a formatter's run): never one argument list past the OS's limit (E2BIG). restore here reads
// them on its stdin (--pathspec-from-file, NUL-separated); diff, and a host's git (its ssh line has the same limit), in
// chunks of argv (ship.ts chunked)
const gEach = async (ws: Workspace, args: string[], paths: string[]) => {
  let out = ''
  for (const part of chunked(paths)) out += await g(ws, [...args, '--', ...part])
  return out
}
const restore = (ws: Workspace, ref: string, paths: string[]) =>
  ws.host ? gEach(ws, ['restore', `--source=${ref}`, '--worktree'], paths) : gStdin(ws, ['restore', `--source=${ref}`, '--worktree', '--pathspec-from-file=-', '--pathspec-file-nul'], paths.join('\0'))
// a file of the worktree removed, never one outside it: here inside() follows links; on a host, its folder's real path
// (cd, pwd -P) must be under the worktree's
const rmIn = (ws: Workspace, rel: string) => {
  const abs = inside(ws, rel)
  if (!ws.host) return void rmSync(abs, { force: true })
  return exec(ws, 'sh', ['-c', 'root=$(cd "$2" && pwd -P) && d=$(cd "$(dirname -- "$1")" 2>/dev/null && pwd -P) || exit 0; case "$d/" in "$root"/*) rm -f -- "$d/$(basename -- "$1")" ;; esac', 'sh', abs, ws.path]).then(() => {})
}
type Turn = { before: string; after: string; files: TurnFile[]; skipped?: Skipped[] }
const cuts = new Map<string, { start?: Promise<string | undefined>; at?: number; last?: string; turn?: Turn; risk?: Promise<RiskLine | undefined>; held?: Promise<HoldEnd> }>() // by tab; at: when its turn started; risk (M7): its last turn's riskiest line, while it's read and after, for its push (phone.ts); held: its last turn's hold, till you say and after
const wsFor = (tab: Tab) => {
  const ws = state.workspaces.find(w => w.id === tab.workspace)
  const ok = ws && !ws.archived && state.settings?.turnChanges !== false && tracked(tab) && (tab.preset === 'claude' || tab.preset === 'codex') && state.projects.find(p => p.id === ws.project)?.git !== false && (!!ws.host || existsSync(ws.path))
  return ok ? ws : undefined
}
const cutOf = (id: string) => cuts.get(id) ?? (cuts.set(id, {}), cuts.get(id)!)
const said = (ws: Workspace, e: unknown) => (wsLog(ws, `turn's changes: ${(e as Error).message}`), undefined)
// R3: each tab's turn in flight, its start's tree, in <data>/turns/inflight.json (0600): a daemon started again mid-turn
// (an update, a restart; its terminal kept: ptyAdopt) takes it back (turnsAdopt), so the turn's card, kept turn and Undo
// still come; one whose terminal went is offered to go on (R303). The tree stays in the repo's objects as git's gc grace keeps any (2 weeks)
type Flight = { ws: string; before: string; at: number; asked?: string; skipped?: Skipped[] /* R194: what before leaves out */ }
const flightFile = join(turnDir, 'inflight.json')
const fly = (f: (m: Record<string, Flight>) => void) => {
  try {
    const m = readJson<Record<string, Flight>>(flightFile) ?? {}
    f(m)
    mkdirSync(turnDir, { recursive: true, mode: 0o700 })
    writeAtomic(flightFile, JSON.stringify(m), 0o600)
  } catch {}
}
turnRisk.of = tab => cuts.get(tab)?.risk
// B9: a finished turn's changes with their riskiest line, for what's read out: waited for TOLD_MS at most (none: it changed
// nothing, its project has no git)
const TOLD_MS = 1500
const within = <T>(p: Promise<T> | undefined, ms: number) => Promise.race([p, new Promise<undefined>(ok => setTimeout(() => ok(undefined), ms).unref())])
export async function turnTold(o: { tab?: string }): Promise<{ n: number; files: string[]; risk?: RiskLine }> {
  const id = String(o.tab ?? '')
  await within(cuts.get(id)?.risk, TOLD_MS).catch(() => undefined)
  const c = rtOf(id).changes
  return c ? { n: c.n, files: c.files.map(f => f.path), ...(c.risk && { risk: c.risk }) } : { n: 0, files: [] }
}
// X26: Risk Hold (settings.riskHold, off with none): a clean turn with one of your phrases in a line it added (its riskiest,
// else the first one) is held until you say: a card with the line, Keep or Undo turn. Held, it isn't told as done, its
// queue waits and nothing goes on from it (phone.ts unheld: a workflow, a bot, a schedule). It's read from the turn's end,
// its Done check running or not; what can't be read in HOLD_MS, or has no such line: kept, and told as ever. The card's ×
// keeps it held (Tab.riskHeld: in Needs you, on the disk: a restart asks again, R50); your next message lets it go
const HOLD_MS = 4000
const RELEASE_MS = 800 // a kept one's queue, as core's deliver after a hook: what waits for the turn's end goes first
type Hold = { done: Promise<HoldEnd>; end: (how: HoldEnd) => void }
const holds = new Map<string, Hold>() // by tab, while its turn is read and while it's held
const phrasesOf = () => (state.settings?.riskHold ?? []).filter(p => typeof p === 'string' && p.trim())
riskGate.held = id => holds.has(id)
riskGate.keep = o => riskKeep(o) // M12: the phone's, Telegram's, Slack's Keep
// a tick later: turnEnds, where its hold starts, runs right after the one who asks
riskGate.of = tab => (holds.has(tab.id) || (phrasesOf().length && wsFor(tab)) ? new Promise(setImmediate).then(() => cuts.get(tab.id)?.held ?? 'keep') : undefined)
function holdNew(tab: Tab): Hold {
  holds.get(tab.id)?.end('next')
  let ok!: (how: HoldEnd) => void
  const h: Hold = {
    done: new Promise<HoldEnd>(r => (ok = r)),
    end: how => {
      if (holds.get(tab.id) !== h) return
      holds.delete(tab.id)
      const was = tab.riskHeld
      delete tab.riskHeld
      if (how === 'undone' && tab.queue?.length) tab.queueHeld = true // yours to look at first: Resume queue
      if (was || how === 'undone') save()
      ok(how)
      if (how === 'keep') setTimeout(() => deliver(tab.id), RELEASE_MS)
      changed()
    },
  }
  holds.set(tab.id, h)
  cutOf(tab.id).held = h.done
  return h
}
async function heldLine(tab: Tab, ws: Workspace, phrases: string[]): Promise<RiskLine | undefined> {
  const risk = await cuts.get(tab.id)?.risk
  const t = cuts.get(tab.id)?.turn
  if (!t) return
  const hit = risk?.line[0] === '+' ? matchesRiskHold(risk, phrases) : undefined // the riskiest may be one it took out
  if (risk && hit) return { ...risk, reason: hit }
  const big = t.files.filter(f => f.add > 5000 && !isTestPath(f.path)).map(f => f.path)
  if (big.length) wsLog(ws, `Risk Hold didn't read ${big.slice(0, 5).join(', ')}${big.length > 5 ? ` and ${big.length - 5} more` : ''} in ${tab.name}'s turn: over 5,000 added lines each`)
  const paths = t.files.filter(f => f.add > 0 && f.add <= 5000 && !isTestPath(f.path)).slice(0, 200).map(f => f.path)
  return paths.length ? holdLine(await g(ws, ['diff', ...PLAIN, '-U0', t.before, t.after, '--', ...paths]), phrases) : undefined
}
// as a clean turn ends: its queue waits from now; kept at once when there's nothing in it to hold
async function hold(tab: Tab, ws: Workspace, phrases: string[], h: Hold) {
  const read = await Promise.race([heldLine(tab, ws, phrases).then(line => ({ line })), new Promise<undefined>(ok => setTimeout(() => ok(undefined), HOLD_MS).unref())])
  if (holds.get(tab.id) !== h) return // its next turn started, or it's undone
  if (!read) wsLog(ws, `${tab.name}'s turn wasn't checked for Risk Hold: its changes took over ${HOLD_MS / 1000} s to read`)
  const t = cuts.get(tab.id)?.turn
  if (!read?.line || !t) return h.end('keep')
  if (rtOf(tab.id).status === 'running') return h.end('next')
  tab.riskHeld = { file: read.line.file, line: redact(read.line.line), reason: read.line.reason, ...(read.line.n && { n: read.line.n }), at: Date.now(), before: t.before, after: t.after, ...(t.skipped && { skipped: t.skipped }) }
  save()
  changed()
  const what = heldWhat(tab.riskHeld)
  wsLog(ws, `${tab.name}'s turn held: ${what}`)
  phoneHeld(tab, `${ws.name ?? ws.id}: a finished turn is held. Keep it?`, what) // M12
  heldCard(tab, ws, h)
}
const heldWhat = (x: RiskHeld) => `${x.reason} · ${x.file}: ${x.line}`
const UNDO = 'Undo turn'
// its card: Keep, Undo turn (yours on the Mac or with Full access, as turnUndo); ×, no answer: still held
function heldCard(tab: Tab, ws: Workspace, h: Hold, again = false) {
  const card = { title: 'Keep this turn?', text: `${again ? 'Held before Laki restarted. ' : ''}It changed ${heldWhat(tab.riskHeld!)}`, choices: ['Keep', UNDO], to: tab.id, gone: h.done, hold: { tab: tab.id, file: tab.riskHeld!.file, reason: tab.riskHeld!.reason } }
  const ask = async (kind: 'alert' | 'notice') => (await alertShow({ ...card, ...(kind === 'notice' && { notify: true }) }, kind, 'Laki', undefined, [UNDO])) as { choice?: string }
  void ask('alert')
    .catch(() => ask('notice')) // the app isn't open: it waits there
    .then(async a => {
      if (a.choice === 'Keep') h.end('keep')
      else if (a.choice === UNDO) await turnUndo({ tab: tab.id }).catch(e => void alertShow({ title: 'Not undone', text: (e as Error).message, to: tab.id }, 'notice', 'Laki'))
    })
    .catch(e => said(ws, e))
}
// U50: Keep from Needs you or the Ship sheet (the user's: gates.ts); at: the held turn it was drawn for, so a late click
// never keeps another one
export function riskKeep(o: { tab: string; at?: number }) {
  const held = state.tabs.find(t => t.id === o.tab)?.riskHeld
  const h = holds.get(o.tab)
  if (!h || !held || (o.at !== undefined && o.at !== held.at)) throw new Error("that turn isn't held any more")
  h.end('keep')
  return { ok: true }
}
// main.ts, right after turnsAdopt: the turns held as the last daemon went asked about again, their Undo as it was (R50); one whose files or
// trees moved on since is let go
export function restoreHeldTurns() {
  for (const tab of state.tabs) {
    const x = tab.riskHeld
    if (!x) continue
    const ws = wsFor(tab)
    if (!ws || typeof x.before !== 'string' || typeof x.after !== 'string') {
      delete tab.riskHeld
      save()
      continue
    }
    const h = holdNew(tab)
    void (async () => {
      const files = besides(await filesOf(ws, x.before, x.after), x.skipped ?? [])
      const same = turnList({ tab: tab.id }).at(-1)?.after === x.after || (await treeOf(ws)) === x.after
      if (holds.get(tab.id) !== h) return // it works again
      if (!same) throw new Error('its files moved on')
      cutOf(tab.id).turn = { before: x.before, after: x.after, files, ...(x.skipped && { skipped: x.skipped }) }
      heldCard(tab, ws, h, true)
    })().catch(e => (wsLog(ws, `${tab.name}'s held turn let go after the restart: ${(e as Error).message}`), h.end('keep')))
  }
}
turnStarts.add(tab => {
  holds.get(tab.id)?.end('next')
  cutOffDone(tab) // R303
  const was = cuts.get(tab.id)
  if (was) was.risk = was.held = undefined
  const ws = wsFor(tab)
  if (!ws) return
  const c = cutOf(tab.id)
  const at = (c.at = Date.now())
  // kept once it's known, unless the turn ended first (turnEnded clears at before it waits on start)
  c.start = treeOf(ws).then(before => (before && c.at === at && fly(m => void (m[tab.id] = { ws: ws.id, before, at, asked: firstLine(rtOf(tab.id).asked), ...((big => big.length && { skipped: big })(treeSkipped(ws, before))) })), before)).catch(e => said(ws, e))
  c.turn = rtOf(tab.id).changes = undefined // the card is the last turn's: not while the next one works or asks
})
turnEnds.add((tab, o) => {
  holds.get(tab.id)?.end('next') // codex says no start: the card was the turn's before
  const ws = wsFor(tab)
  if (!ws) return
  const c = cutOf(tab.id)
  c.held = undefined
  c.risk = turnEnded(tab, ws)
  const phrases = o.failed || o.limit ? [] : phrasesOf()
  if (!phrases.length) return
  const h = holdNew(tab)
  void hold(tab, ws, phrases, h).catch(e => (said(ws, e), h.end('keep')))
})
// main.ts, right after core.ptyAdopt: a kept terminal's turn still running or asking takes its start back; the rest let go
export function turnsAdopt() {
  const gone: [Tab, Flight][] = []
  fly(m => {
    for (const [id, f] of Object.entries(m)) {
      const tab = state.tabs.find(t => t.id === id)
      const r = rtOf(id)
      if (!tab || tab.workspace !== f.ws || typeof f.before !== 'string') {
        delete m[id]
        continue
      }
      if (!sessions.has(id) || !(r.status === 'running' || r.status === 'waiting')) {
        delete m[id]
        if (!sessions.has(id)) gone.push([tab, f]) // R303: its terminal went with the last daemon
        continue
      }
      Object.assign(cutOf(id), { start: Promise.resolve(f.before), at: f.at })
      if (Array.isArray(f.skipped)) skippedBack(f.ws, f.before, f.skipped)
      r.asked ??= f.asked
    }
  })
  for (const [tab, f] of gone) cutTurn(tab, f)
}
// R303: a turn its terminal's end cut off: offered to go on (cutOff.ts), what it had changed on its card, with Undo turn
function cutTurn(tab: Tab, f: Flight) {
  const ws = wsFor(tab)
  if (!ws || !cutOffSet(tab, f)) return
  if (Array.isArray(f.skipped)) skippedBack(f.ws, f.before, f.skipped)
  Object.assign(cutOf(tab.id), { start: Promise.resolve(f.before), at: f.at })
  rtOf(tab.id).asked ??= f.asked
  void turnEnded(tab, ws)
}
// a turn you stopped has no end of its own (turnEnded): over all the same, so no later restart cut it off. at cleared too:
// its start may still be on its way to the file (turnStarts)
cutOffHook.stopped = t => {
  cutOf(t.id).at = undefined
  fly(m => void delete m[t.id])
}
// ptyDied.ts': the pty host ended with the daemon up: the same for each tab that was mid-turn
cutOffHook.died = ts => {
  const m = readJson<Record<string, Flight>>(flightFile) ?? {}
  for (const t of ts) if (m[t.id]?.ws === t.workspace && typeof m[t.id].before === 'string') cutTurn(t, m[t.id])
}
// R194: untracked files too big for a snapshot (files.ts treeOf): one that grew past it, or shrank under it, between two
// trees looks gone or new there: no turn's file, so nothing removes it or puts an old one in its place
const bigOf = (ws: Workspace, ...trees: (string | undefined)[]) => [...new Map(trees.flatMap(t => treeSkipped(ws, t)).map(f => [f.path, f])).values()]
const besides = (files: TurnFile[], big: Skipped[]) => files.filter(f => !big.some(b => b.path === f.path))
// a diff between two trees without theirs: one that grew past the limit isn't deleted, nor one under it new
const textBesides = (text: string, big: Skipped[]) => (big.length ? text.split(/^(?=diff --git )/m).filter(d => !big.some(b => d.startsWith(`diff --git a/${b.path} b/${b.path}\n`))).join('') : text)
const bigNames = (big: Skipped[]) => `${big.slice(0, 3).map(f => `${f.path} (${Math.round(f.bytes / (1 << 20))} MB)`).join(', ')}${big.length > 3 ? ` and ${big.length - 3} more` : ''}`
// what an Undo or a rewind did with them: nothing; one the turn itself deleted is gone, no snapshot has it
function leftSays(ws: Workspace, big: Skipped[]) {
  const [here, gone] = [true, false].map(is => big.filter(f => existsSync(join(ws.path, f.path)) === is))
  return `${here.length ? `, left as ${here.length > 1 ? 'they are' : 'it is'}: ${bigNames(here)}` : ''}${gone.length ? `, not brought back: ${bigNames(gone)}` : ''}`
}
async function turnEnded(tab: Tab, ws: Workspace): Promise<RiskLine | undefined> {
  const ended = rtOf(tab.id).endAt ?? Date.now() // R187: when it did, not when Laki heard of it
  const c = cutOf(tab.id)
  const start = c.start
  // this turn's start and prompt, read now: its next turn may start (a queued prompt, sent as it goes idle) while the
  // snapshots below run, and its start was taken for this one's (sent comments marked by the wrong turn's diff)
  const at = c.at
  const asked = firstLine(rtOf(tab.id).asked)
  c.start = c.at = undefined
  if (at) fly(m => void delete m[tab.id])
  try {
    const before = (await start) ?? c.last
    const after = await treeOf(ws)
    c.last = after
    const r = rtOf(tab.id)
    const skipped = bigOf(ws, before, after)
    const files = before && before !== after ? besides(await filesOf(ws, before, after), skipped) : []
    c.turn = files.length ? { before: before!, after, files, ...(skipped.length && { skipped }) } : undefined
    const kept = files.length ? await turnKeep(ws, { tab: tab.id, name: tab.name, prompt: asked, started: at, ended, before: before!, after, files, cost: costOf(tab), ...(skipped.length && { skipped }) }).catch(e => said(ws, e)) : undefined // kept before the view says the turn changed: the strip under the tab asks then (E3's flow caught it missing)
    // the Review tab's comments sent to this tab: changed here or not, by this turn's diff (-U0: the lines it touched)
    if (before) await reviewNotesTurn(ws, tab.id, at, paths => (files.some(f => paths.includes(f.path)) ? g(ws, ['diff', '--no-color', '--no-ext-diff', '--no-renames', '-U0', '--src-prefix=a/', '--dst-prefix=b/', before, after, '--', ...paths]) : Promise.resolve('')), kept?.n).catch(e => said(ws, e))
    r.changes = files.length ? { at: ended, add: files.reduce((n, f) => n + f.add, 0), del: files.reduce((n, f) => n + f.del, 0), n: files.length, files: files.slice(0, TURN_FILES) } : undefined
    changed()
    // B1: its riskiest line, once it's read: the card and its Undo don't wait for it, nor does it land on the next turn's
    const mine = r.changes
    const [risk, lines] = mine ? await Promise.all([riskOfTurn(ws, before!, after, files).catch(() => undefined), linesOfTurn(ws, before!, after, files).catch(() => undefined)]) : [] // none is no harm
    if ((risk || lines?.size) && r.changes === mine) (r.changes = { ...mine!, ...(risk && { risk }), files: mine!.files.map(f => (l => (l ? { ...f, line: l } : f))(lines?.get(f.path))) }), changed()
    return risk
  } catch (e) {
    said(ws, e)
  }
}
// B1: the turn's riskiest changed line, for its card in the menu bar and on the island (walk.ts topRiskLine: masked there,
// before it's in the view): only the files their path or their deletes mark are read, the weightiest 40
const PLAIN = ['--no-color', '--no-ext-diff', '--no-textconv', '--no-renames', '--src-prefix=a/', '--dst-prefix=b/']
async function riskOfTurn(ws: Workspace, from: string, to: string, files: TurnFile[]) {
  const added = files.filter(f => f.add > 0 && f.add <= 5000).slice(0, 200)
  const odd = added.length ? topRiskLine(await g(ws, ['diff', ...PLAIN, '-U0', from, to, '--', ...added.map(f => f.path)])) : undefined // S46: hidden characters in any file, whatever its path
  if (odd?.reason === HIDDEN_RISK) return odd
  const marked = files
    .filter(f => f.add + f.del > 0 && f.add + f.del <= 5000)
    .map(f => ({ f, n: riskWeight([...riskWords({ file: f.path, start: 0 }), ...(f.del >= 20 || f.status === 'D' ? ['deletes'] : [])]) + (isTestPath(f.path) ? 10 : 0) }))
    .filter(x => Number.isFinite(x.n))
    .sort((a, b) => a.n - b.n)
    .slice(0, 40)
  return marked.length ? topRiskLine(await g(ws, ['diff', ...PLAIN, from, to, '--', ...marked.map(x => x.f.path)])) : undefined
}
// B25: a changed line of each of its first TURN_LINES files (walk.ts turnLines: masked, 80 characters), for the Inbox's card
const TURN_LINES = 3
async function linesOfTurn(ws: Workspace, from: string, to: string, files: TurnFile[]) {
  const l = files.slice(0, TURN_LINES).filter(f => f.add + f.del > 0 && f.add + f.del <= 5000).map(f => f.path)
  return l.length ? turnLines(await g(ws, ['diff', ...PLAIN, from, to, '--', ...l]), l) : undefined
}
// the files that differ between two trees: git's status (no renames: a rename is its delete and its add) and lines
async function filesOf(ws: Workspace, from: string, to: string): Promise<TurnFile[]> {
  const [names, nums] = await Promise.all([g(ws, ['diff', '--no-renames', '-z', '--name-status', from, to]), g(ws, ['diff', '--no-renames', '-z', '--numstat', from, to])])
  const st = names.split('\0')
  const lines = new Map<string, [number, number]>()
  for (const x of nums.split('\0').filter(Boolean)) {
    const [add, del, path] = x.split('\t')
    lines.set(path, [Number(add) || 0, Number(del) || 0]) // a binary file's - -: none
  }
  const out: TurnFile[] = []
  for (let i = 0; i + 1 < st.length; i += 2) if (st[i]) out.push({ path: st[i + 1], status: st[i][0], add: lines.get(st[i + 1])?.[0] ?? 0, del: lines.get(st[i + 1])?.[1] ?? 0 })
  return out
}

// ---------- every turn kept (F1): each turn that changed files, per workspace, in <data>/turns/<ws>.json (its tab, the
// prompt's first line, when, the trees before and after, the files, the cost when the transcript says), the newest
// settings.turnsKept (50 unset; 0: none) of the last KEEP_DAYS. The trees stay alive through refs of Laki's own,
// refs/laki/turns/<ws>/<n>/before and /after, each a commit of the tree on the HEAD of then (never under refs/heads or
// refs/tags, so no push of Laki's takes them: Ship and every push name their refs; a --mirror of the user's would); a turn let go loses its refs, a workspace
// removed all of them (turnsTidy, after wsRm). turnList reads them; turnDiff one's diff; turnRewind puts the worktree's
// files back as they were before turn n, keeping what was there as a turn of its own (a rewind of that one undoes it);
// turnFork starts a workspace on turn n's commit. Rewind and fork are yours, not an agent's (main.ts' AGENT_NO).
// ponytail: files only (not installs, migrations or pushes), nothing git ignores; a turn that changed
// nothing isn't kept; a rewind names every path on one git command line
const KEEP_DAYS = 14
const ME = { GIT_AUTHOR_NAME: 'Laki', GIT_AUTHOR_EMAIL: 'laki@localhost', GIT_COMMITTER_NAME: 'Laki', GIT_COMMITTER_EMAIL: 'laki@localhost' }
type Kept = { repo: string; next: number; turns: TurnKept[] }
const keptFile = (ws: string) => join(turnDir, `${ws}.json`)
const refOf = (ws: string, n: number, side: 'before' | 'after') => `refs/laki/turns/${ws}/${n}/${side}`
const keepN = () => (n => (Number.isFinite(n) && n >= 0 ? Math.min(500, Math.floor(n)) : 50))(Number(state.settings?.turnsKept ?? 50))
const firstLine = (s?: string) => typedOf(s ?? '').trim().split('\n')[0].slice(0, 160) || undefined // your words: a reply's quote left out
const readKept = (ws: Workspace): Kept => readJson<Kept>(keptFile(ws.id)) ?? { repo: state.projects.find(p => p.id === ws.project)?.path ?? ws.path, next: 1, turns: [] }
// the turn's cost so far, as the Reader has it (claude's usage at API prices: share.ts chatOf)
const costOf = (tab: Tab) => {
  try {
    return tab.preset === 'claude' ? turnCostOf(chatRead({ tab: tab.id }).said ?? []) : undefined
  } catch {}
}
const waits = new Map<string, Promise<unknown>>() // by workspace: one change of its list at a time
const inLine = <T>(ws: string, f: () => Promise<T>): Promise<T> => {
  const p = (waits.get(ws) ?? Promise.resolve()).then(f, f)
  waits.set(ws, p.catch(() => {}))
  return p
}
async function pin(ws: Workspace, ref: string, tree: string, head: string, msg: string) {
  const c = (await g(ws, ['commit-tree', '--no-gpg-sign', tree, ...(head ? ['-p', head] : []), '-m', msg], { ...process.env, ...ME })).trim()
  await g(ws, ['update-ref', ref, c])
}
const unpin = (ws: Workspace, n: number) => Promise.all((['before', 'after'] as const).map(s => g(ws, ['update-ref', '-d', refOf(ws.id, n, s)]).catch(() => {})))
// must: a rewind's (what was there is kept whatever the setting, or it couldn't be undone)
async function turnKeep(ws: Workspace, o: Omit<TurnKept, 'n' | 'ended' | 'add' | 'del' | 'count'> & { ended?: number }, must = false) {
  const max = Math.max(keepN(), must ? 1 : 0)
  if (!max) return
  return inLine(ws.id, async () => {
    const k = readKept(ws)
    const n = k.next++
    const head = await g(ws, ['rev-parse', '-q', '--verify', 'HEAD']).then(s => s.trim(), () => '')
    await pin(ws, refOf(ws.id, n, 'before'), o.before, head, `Laki: ${ws.id} before turn ${n}`)
    await pin(ws, refOf(ws.id, n, 'after'), o.after, head, `Laki: ${ws.id}, turn ${n}${o.prompt ? `: ${o.prompt}` : ''}`)
    const t: TurnKept = { ...o, n, ended: o.ended ?? Date.now(), add: o.files.reduce((s, f) => s + f.add, 0), del: o.files.reduce((s, f) => s + f.del, 0), count: o.files.length, files: o.files.slice(0, TURN_FILES) }
    k.turns.push(JSON.parse(JSON.stringify(t)))
    const old = Date.now() - KEEP_DAYS * 86400_000
    const gone = k.turns.filter((x, i) => x.ended < old || i < k.turns.length - max)
    k.turns = k.turns.filter(x => !gone.includes(x))
    for (const x of gone) await unpin(ws, x.n)
    mkdirSync(turnDir, { recursive: true, mode: 0o700 })
    writeAtomic(keptFile(ws.id), JSON.stringify(k), 0o600)
    return t
  })
}
const wsOf = (o: { ws?: string; tab?: string }) => findWs(o.ws ?? state.tabs.find(t => t.id === o.tab)?.workspace ?? '')
const keptTurn = (ws: Workspace, n: unknown) => {
  const t = readKept(ws).turns.find(x => x.n === Number(n))
  if (!t) throw new Error(`turn ${n} isn't kept any more`)
  return t
}
// Disk's: a workspace's kept turns, its repo; and those that ended before `before` let go, their refs out of the repo
// (as turnsGone does: an archived one's worktree is gone)
export const turnsKept = (ws: Workspace) => readKept(ws)
export function turnsDrop(ws: Workspace, before: number) {
  return inLine(ws.id, async () => {
    const k = readKept(ws)
    const gone = k.turns.filter(x => x.ended < before)
    if (!gone.length) return 0
    k.turns = k.turns.filter(x => !gone.includes(x))
    for (const x of gone) for (const side of ['before', 'after'] as const) await new Promise(ok => execFile('git', ['-C', k.repo, 'update-ref', '-d', refOf(ws.id, x.n, side)], ok))
    writeAtomic(keptFile(ws.id), JSON.stringify(k), 0o600)
    return gone.length
  })
}
// a workspace's kept turns, oldest first; tab: only that tab's
export function turnList(o: { ws?: string; tab?: string }): TurnKept[] {
  const ws = wsOf(o)
  return readKept(ws).turns.filter(t => !o.tab || t.tab === o.tab)
}

// This turn in Changes: the newest turn of the workspace's tabs that changed something, as diff() gives a diff; n: a
// kept one's; none in memory (a restart since): the newest kept
export async function turnDiff(o: { ws?: string; tab?: string; n?: number; noSpace?: boolean }) { // noSpace: Hide whitespace (-w), as diff()'s
  const tabs = state.tabs.filter(t => (o.tab ? t.id === o.tab : t.workspace === o.ws))
  const tab = o.n === undefined ? tabs.filter(t => cuts.get(t.id)?.turn).sort((a, b) => (rtOf(b.id).changes?.at ?? 0) - (rtOf(a.id).changes?.at ?? 0))[0] : undefined
  const kept = tab ? undefined : o.n !== undefined ? keptTurn(wsOf(o), o.n) : (o.ws || o.tab ? turnList(o).at(-1) : undefined)
  const t = tab ? cuts.get(tab.id)!.turn! : kept
  if (!t) throw new Error('no turn changed anything here yet')
  const ws = tab ? findWs(tab.workspace) : wsOf(o)
  const text = await g(ws, ['diff', '--no-color', '--no-ext-diff', '--no-renames', '--src-prefix=a/', '--dst-prefix=b/', ...(o.noSpace === true ? ['-w'] : []), t.before, t.after])
  const MAX = 4 << 20
  return { base: tab ? `${tab.name}'s last turn` : kept!.rewind ? kept!.prompt! : `${kept!.name}'s turn ${kept!.n}`, from: t.before, files: await genMark(ws, t.files), diff: textBesides(text, t.skipped ?? []).replace(/\n$/, '').slice(0, MAX), tab: tab?.id ?? kept!.tab, ...(kept && { n: kept.n }) }
}

// the worktree's files as they were before turn n. What's there now is kept first, as a turn of its own (its n comes
// back): a rewind of that one puts everything back, your own edits since too
export async function turnRewind(o: { ws?: string; tab?: string; n?: number }) {
  const ws = wsOf(o)
  atWork(ws, 'rewind')
  const t = keptTurn(ws, o.n)
  const now = await treeOf(ws)
  const big = [...new Map([...(t.skipped ?? []), ...bigOf(ws, now)].map(f => [f.path, f])).values()]
  const files = besides(await filesOf(ws, now, t.before), big) // what the rewind does: A a file that comes back, D one that goes
  if (!files.length) return { files: 0 }
  atWork(ws, 'rewind') // a turn started meanwhile: nothing rewound
  const kept = await turnKeep(ws, { tab: t.tab, name: 'You', prompt: `Rewound to before turn ${t.n}`, rewind: t.n, before: now, after: t.before, files, ...(big.length && { skipped: big }) }, true)
  const back = files.filter(f => f.status !== 'D').map(f => f.path)
  if (back.length) await restore(ws, t.before, back)
  for (const f of files)
    if (f.status === 'D')
      try {
        await rmIn(ws, f.path) // never a file outside the worktree
      } catch {}
  // the cards are of turns the files no longer show; codex's next turn starts from here
  const last = await treeOf(ws).catch(() => undefined)
  for (const x of tabsOf(ws.id)) {
    const c = cuts.get(x.id)
    if (c) (c.turn = undefined), (c.last = last)
    rtOf(x.id).changes = undefined
    holds.get(x.id)?.end('undone')
  }
  wsLog(ws, `rewound to before turn ${t.n}: ${files.length} file${files.length === 1 ? '' : 's'}${leftSays(ws, big)}`)
  changed()
  return { files: files.length, n: kept?.n, ...(big.length && { left: leftSays(ws, big) }) }
}

// a new workspace on turn n's files: its branch starts on the HEAD of then, the turn's files over it uncommitted as
// they were (the worktree is made on the snapshot commit, then the branch is put back one: that commit is Laki's own,
// its name and unsigned, and would be the first of the workspace's PR; a repo with no commit then: it stays), the
// source's base the one it compares with
export async function turnFork(o: { ws?: string; tab?: string; n?: number }) {
  const src = wsOf(o)
  const t = keptTurn(src, o.n)
  const at = (await g(src, ['rev-parse', '-q', '--verify', `${refOf(src.id, t.n, 'after')}^{commit}`])).trim()
  const tab = state.tabs.find(x => x.id === t.tab)
  const made = await wsNew({ project: src.project, base: at, snap: at, forkHeld: src.forkHeld, name: `${src.id}-turn-${t.n}`, preset: tab?.profile ?? tab?.preset ?? undefined })
  if (src.base) (made.base = src.base), save()
  if (t.skipped?.length) wsLog(made, `started from turn ${t.n} without its big files: ${bigNames(t.skipped)}`)
  changed()
  return made
}

// Undo: the turn's files as they were before it (those it added removed), while each is still as it left them
export async function turnUndo(o: { tab?: string }) {
  const tab = state.tabs.find(x => x.id === o.tab)
  const t = tab && cuts.get(tab.id)?.turn
  if (!tab || !t) throw new Error('nothing to undo: its last turn changed nothing')
  const ws = findWs(tab.workspace)
  atWork(ws, 'undo')
  const now = await treeOf(ws)
  const paths = t.files.map(f => f.path)
  const moved = (await gEach(ws, ['diff', '--no-renames', '-z', '--name-only', t.after, now], paths)).split('\0').filter(Boolean)
  atWork(ws, 'undo')
  if (cuts.get(tab.id)?.turn !== t) throw new Error(`${tab.name} started another turn meanwhile: nothing undone`)
  if (moved.length) throw new Error(`changed since the turn: ${moved.slice(0, 5).join(', ')}${moved.length > 5 ? ` and ${moved.length - 5} more` : ''}`)
  const back = t.files.filter(f => f.status !== 'A').map(f => f.path)
  if (back.length) await restore(ws, t.before, back)
  for (const f of t.files)
    if (f.status === 'A')
      try {
        await rmIn(ws, f.path) // never a file outside the worktree
      } catch {}
  const c = cutOf(tab.id)
  c.turn = undefined
  c.last = await treeOf(ws).catch(() => undefined) // codex's next turn starts from here (it has no start of its own)
  rtOf(tab.id).changes = undefined
  holds.get(tab.id)?.end('undone')
  wsLog(ws, `${tab.name}'s last turn undone: ${paths.length} file${paths.length === 1 ? '' : 's'}${leftSays(ws, t.skipped ?? [])}`)
  changed()
  return { files: paths.length, ...(t.skipped?.length && { left: leftSays(ws, t.skipped) }) }
}

// hourly (main.ts): the indexes of workspaces gone or archived, the turns of tabs closed
export function turnsTidy() {
  const live = new Set(state.workspaces.filter(w => !w.archived).map(w => `${w.id}.index`))
  const here = new Set(state.workspaces.map(w => `${w.id}.json`)) // F1: kept turns stay while the workspace does, archived too
  // S22: a running ship's files (its index, hooks copy, sums: the script reads them to its end); a restack's hooks copy
  // (its push, pre-push running) changed in the last hour, and an index an archive or a peek elsewhere reads (R113)
  const shipping = state.tabs.filter(t => t.kind === 'ship' && sessions.get(t.id)?.exited === false).map(t => `${t.workspace}.ship`)
  const busy = (f: string) => shipping.some(s => f === s || f.startsWith(`${s}.`)) || (/\.(hooks|(keep|hidden-\w+)(\.lock)?)$/.test(f) && (statSync(join(turnDir, f), { throwIfNoEntry: false })?.mtimeMs ?? 0) > Date.now() - 3600e3)
  for (const f of existsSync(turnDir) ? readdirSync(turnDir) : []) {
    if (f === 'inflight.json') fly(m => { for (const id of Object.keys(m)) if (!state.tabs.some(t => t.id === id)) delete m[id] }) // R3: closed tabs'
    else if (f.endsWith('.json')) {
      if (!here.has(f)) turnsGone(f.slice(0, -5))
    } else if (!live.has(f) && !busy(f)) rmSync(join(turnDir, f), { recursive: true, force: true }) // a hooks copy: a folder
  }
  for (const id of cuts.keys()) if (!state.tabs.some(t => t.id === id)) cuts.delete(id)
  for (const id of sides.keys()) if (!state.tabs.some(t => t.id === id)) sides.delete(id) // closed tabs' side chats
}

// R11: Since I reviewed. The worktree's files as they were when you last reviewed (FullReview: comments sent to an agent
// or posted, its last file ticked Viewed): their tree pinned under refs/laki/reviewed/<ws> (gc keeps it), on the
// workspace (reviewed, saved: a restart keeps it). Changes diffs from it to now as turn to turn (reviewDiff). The
// user's alone (AGENT_NO). turn: the newest kept turn then, for what the view says
const reviewedRef = (ws: string) => `refs/laki/reviewed/${ws}`
export async function reviewMark(o: { ws?: unknown }) {
  const ws = findWs(String(o?.ws ?? ''))
  if (ws.archived || ws.host || !existsSync(ws.path) || state.projects.find(p => p.id === ws.project)?.git === false) throw new Error(`${ws.name ?? ws.id}: no git worktree here to mark`)
  const tree = await treeOf(ws)
  const head = await g(ws, ['rev-parse', '-q', '--verify', 'HEAD']).then(s => s.trim(), () => '')
  await pin(ws, reviewedRef(ws.id), tree, head, `Laki: ${ws.id} as you reviewed it`)
  const turn = readKept(ws).turns.at(-1)?.n
  ws.reviewed = { at: Date.now(), tree, ...(turn && { turn }) }
  save()
  changed()
  return { at: ws.reviewed.at }
}
export async function reviewDiff(o: { ws?: unknown; noSpace?: boolean }) {
  const ws = findWs(String(o?.ws ?? ''))
  if (!ws.reviewed) throw new Error('no review yet: Since I reviewed starts at your next one')
  const before = ws.reviewed.tree
  const after = await treeOf(ws)
  const big = bigOf(ws, before, after)
  // one too big for a snapshot then or now: listed as changed, without its lines (never hidden, nor called gone or new),
  // unless it's the size it was as you reviewed it
  const same = (f: TurnFile) => treeSkipped(ws, before).some(b => b.path === f.path && statSync(join(ws.path, b.path), { throwIfNoEntry: false })?.size === b.bytes)
  const files = before === after ? [] : (await filesOf(ws, before, after)).filter(f => !same(f)).map(f => (big.some(b => b.path === f.path) ? { ...f, status: 'M', add: 0, del: 0 } : f))
  const text = files.length ? await g(ws, ['diff', '--no-color', '--no-ext-diff', '--no-renames', '--src-prefix=a/', '--dst-prefix=b/', ...(o.noSpace === true ? ['-w'] : []), before, after]) : ''
  return { base: 'what you reviewed', from: before, files: await genMark(ws, files), diff: textBesides(text, big).replace(/\n$/, '').slice(0, 4 << 20), at: ws.reviewed.at }
}

// a workspace that's gone: its kept turns' refs out of its repo, then its list
function turnsGone(ws: string) {
  const file = keptFile(ws)
  const repo = readJson<Kept>(file)?.repo
  rmSync(file, { force: true })
  if (!repo || !existsSync(repo) || !/^[\w.-]+$/.test(ws)) return
  execFile('git', ['-C', repo, 'for-each-ref', '--format=%(refname)', `refs/laki/turns/${ws}/`], (e, out) => {
    for (const ref of e ? [] : String(out).split('\n').filter(Boolean)) execFile('git', ['-C', repo, 'update-ref', '-d', ref], () => {})
  })
}

// Side chat (a tab's menu, the Reader's head: SideChat.tsx): a quick question about what an agent is doing, answered
// beside it while it works, its own chat clean. Claude Code's: its chat forked (claude -p --resume <its chat>
// --fork-session, then that fork's own session), read-only tools, in its workspace's folder on its account; Codex's and
// others': Laki AI's model given its chat so far (chatRead). Send to main chat is the app's (send, whenIdle).
// ponytail: in memory, a chat per tab; one window's ask is the others' only once they ask sideState
export type SideSaid = { who: 'you' | 'agent'; text: string; at: number }
const sides = new Map<string, { session?: string; said: SideSaid[]; busy?: boolean }>()
const SIDE_NOTE = "The user asks a quick question on the side while the main session goes on: answer it from this chat and the files (you can read them, not change them). Change nothing, run nothing; short answers."
const SIDE_CHAT = 30000 // the codex chat's end given to Laki AI's model
// the side chats' own claude sessions (forks in the workspace's folder): Import chats leaves them out
export const sideSessions = () => new Set([...sides.values()].flatMap(s => (s.session ? [s.session] : [])))
const forks = (tab: Tab) => tab.preset === 'claude' && !state.workspaces.find(w => w.id === tab.workspace)?.host // its chat forked, else Laki AI given it
const sideOf = (tab: string) => sides.get(tab) ?? (sides.set(tab, { said: [] }), sides.get(tab)!)
export function sideState(p: { tab: string }) {
  const tab = state.tabs.find(t => t.id === p.tab)
  if (!tab) throw new Error('no such tab')
  const s = sideOf(tab.id)
  return { said: s.said, busy: !!s.busy, forks: forks(tab) }
}
export function sideNew(p: { tab: string }) {
  if (sides.get(p.tab)?.busy) throw new Error('it is answering: wait for it')
  sides.delete(p.tab)
  return { said: [] }
}
export async function sideAsk(p: { tab: string; text: string }) {
  const tab = state.tabs.find(t => t.id === p.tab)
  if (!tab || tab.kind !== 'agent') throw new Error('a side chat is about an agent tab')
  const q = String(p.text ?? '').trim().slice(0, 8000)
  if (!q) throw new Error('what do you want to ask?')
  const ws = findWs(tab.workspace)
  const s = sideOf(tab.id)
  if (s.busy) throw new Error('it is still answering the last one')
  s.busy = true
  s.said = [...s.said, { who: 'you', text: q, at: Date.now() }]
  changed()
  try {
    let text: string
    if (forks(tab)) {
      const from = s.session ?? tab.resumeId
      if (!from) throw new Error(`${tab.name} has no chat yet: ask once it has started one`)
      // the question on stdin, never argv (ps shows argv to every account); the note in a 0600 file when claude takes one
      const sys = await sysArgs(SIDE_NOTE)
      const args = ['-p', '--output-format', 'json', '--resume', from, ...(s.session ? [] : ['--fork-session']), '--tools', 'Read,Grep,Glob', '--strict-mcp-config', ...sys.args]
      const env = { ...process.env, ...state.settings?.env, ...accountEnv(accountFor(tab, tab.profile)) }
      const out = await new Promise<string>((ok, no) => {
        const c = execGroup('claude', args, { cwd: wsDir(ws), env, maxBuffer: 16 << 20, timeout: 600_000, stdin: q }, (e, so, se) => (e && !/"is_error"\s*:\s*true/.test(so) ? no(new Error(`claude: ${e.code === 'ENOENT' ? 'not installed (not on PATH)' : e.killed ? 'took too long' : se.trim().split('\n').pop() || e.message}`)) : ok(so))) // aiOnce's words
        own(c, `Side chat · ${tab.name}`)
      }).finally(() => sys.file && rmSync(sys.file, { force: true }))
      const j = JSON.parse(out)
      if (j.is_error) throw new Error(j.result || j.subtype || 'claude failed')
      s.session = j.session_id ?? s.session
      usageWs(s.session, tab.workspace, 'claude') // its fork's own answers: the tab's workspace's, not outside Laki
      text = String(j.result ?? '').trim()
    } else {
      if (!aiOn(state.settings) || ((state.settings?.ai?.backend ?? 'openrouter') === 'openrouter' && !hasKey())) throw new Error("a side chat about this agent uses Laki AI's model: turn Laki AI on (Settings › AI)")
      const chat = chatRead({ tab: tab.id })
      if (!('said' in chat) || !Array.isArray(chat.said)) throw new Error(`Laki can't read ${tab.name}'s chat: a side chat works with Claude Code and Codex, on this Mac`)
      const said = sinceNew(chat.said).map((x: { who: string; text: string }) => `${x.who === 'you' ? 'User' : x.who === 'agent' ? 'Agent' : 'Tool'}: ${x.text}`).join('\n\n')
      const before = s.said.slice(0, -1).map(x => `${x.who === 'you' ? 'Q' : 'A'}: ${x.text}`).join('\n\n')
      text = (await aiOnce({ system: `${SIDE_NOTE} You only have the chat below, not the files.`, prompt: `The main chat so far (its end):\n${said.length > SIDE_CHAT ? `…${said.slice(-SIDE_CHAT)}` : said || '(nothing yet)'}\n\n${before ? `Earlier side questions:\n${before}\n\n` : ''}The question: ${q}`, ask: `side chat: ${q.slice(0, 80)}` })).trim()
    }
    s.said = [...s.said, { who: 'agent', text: text || '(no answer)', at: Date.now() }]
    return { text }
  } catch (e) {
    s.said = s.said.slice(0, -1) // the question back to the box, not left unanswered
    throw e
  } finally {
    s.busy = false
    changed()
  }
}
