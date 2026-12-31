// X9: Slack (Settings › Telegram › Slack): your own Slack app in Socket Mode, as Telegram's bot. Only this Mac calls
// Slack (apps.connections.open, then a WebSocket out to the URL it gives; nothing listens here). Its app token (xapp-)
// and bot token (xoxb-) in the Keychain (keychain.ts; else <data>/slack-*-token, 0600), never in state.json, the view,
// a log or an error (scrub). Only paired Slack users count (a DM "pair <code>" while Settings shows a code); anyone else
// is told once and refused (logged). Its level is Telegram's Answer (main.ts slackHooks.call): an agent's ask as a card
// (Allow, Deny: an always-allow choice or a risky command opens Laki instead), "Name: task" in a DM or a mention to that
// bot (its answer in the same thread), /bots, a file sent with a task, a voice clip (M13: its words, as if typed), and an agent's own (laki phone send: slackFile).
// A turn's end only with Progress on (off by default)
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import WebSocket from 'ws'
import { type AskAuto, autoPhone, WAIT, WAITS } from '../shared/askAuto.ts'
import { readCapped, readJson, writeAtomic } from '../shared/conn.ts'
import type { BotView, Slack, SlackView } from '../shared/types.ts'
import type { AskPicks } from './askBatch.ts'
import { typedPick } from '../shared/askWay.ts'
import { tgScreen } from '../shared/tgmd.ts'
import { type Sent, sentWords } from '../shared/queueText.ts'
import { changed, fileSave, imageSave, log, runningNow, runningSay, save, state } from './core.ts'
import { turnPrefix } from './turnModel.ts'
import { dir } from './dir.ts'
import { keyFiles, keyRead, keyWrite, keyWriteSafe } from './keychain.ts'
import type { PhoneFile } from './phoneFile.ts'
import { pushText, type Push } from './push.ts'
import { redact } from './share.ts'
import { botLine } from './botLines.ts'
import { fitLines, quietFor, quietSaid, statusGroups, type StatusView, tabNamed, wsName } from './telegram.ts'
import { heardWords } from './voiceNote.ts'

// Slack's Web API, or tests' fake on this Mac (LAKI_SLACK_API, as LAKI_TELEGRAM_API)
const API = () => (/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/api$/.test(process.env.LAKI_SLACK_API ?? '') ? process.env.LAKI_SLACK_API! : 'https://slack.com/api')
const PAIR_MS = Number(process.env.LAKI_SLACK_PAIR_MS) || 10 * 60_000
const FILE_MAX = 20 << 20 // as Telegram's
const KEYS = { app: 'slack-app', bot: 'slack-bot' } as const
const fileOf = (k: keyof typeof KEYS) => join(dir, `${KEYS[k]}-token`)
const tok = (k: keyof typeof KEYS) => keyRead(KEYS[k], fileOf(k)).trim()
keyFiles(() => (Object.keys(KEYS) as (keyof typeof KEYS)[]).map(k => [KEYS[k], fileOf(k)]))
const S = (): Slack => (state.slack ??= {})
export const APP_TOKEN = /^xapp-[\w-]{20,200}$/
export const BOT_TOKEN = /^xoxb-[\w-]{20,200}$/
// every place a token could show: an error, a URL
export const slackScrub = (s: string) => s.replace(/xox[a-z]-[\w-]+|xapp-[\w-]+/g, '•••')
// main.ts: call (Telegram's gate at Answer), ai (a bot's chat: aiAsk), botsView (/bots)
type Rpc = (method: string, params?: Record<string, unknown>) => Promise<any>
export const SLACK_SAYS = 'Slack, at Answer level (a paired person)' // whose words a bot hears: never the user's own, as Telegram's below Control
type Said = { text?: string; queued?: number /* its bot is at work: its place in line, done called later */; asks?: { chat: string; id: string; text: string } }
export const slackHooks: { via?: (bot: string, channel: string, ts?: string) => void /* M28 */; tool?: (bot: string, since: number) => string | undefined /* C15: the newest tool its turn called since (ai.ts aiLastTool) */; card?: (channel: string, ts: string) => ((text: string) => Promise<string>) | undefined /* phone.ts askOfSlack */; call?: (method: string, params: Record<string, unknown>) => Promise<unknown>; ai?: (p: { text: string; images: string[]; context: string; bot: string; done?: (r?: Said, e?: Error) => void /* M43 */ }, rpc: Rpc) => Promise<Said>;
  aiPick?: (p: { chat: string; id: string; n?: number; picks?: AskPicks; context: string }, rpc: Rpc) => Promise<Said> /* M44 */; asked?: (chat: string, id: string) => { text: string; options: string[]; questions?: { text: string; options: string[] }[]; auto?: AskAuto; plain: boolean /* Laki does nothing at a pick: its words go to the bot */; picked?: string; words?: true /* answered in words, not by a pick */ } | undefined /* its question as it is now; its chat gone: none */; tap?: (nonce: string, n: number) => Promise<string | undefined>; botsView?: () => BotView[] } = {}

const LIVE_MS = Number(process.env.LAKI_SLACK_LIVE_MS) || 30_000 // C15: a bot's live line, edited this far apart at most (tests' shorter)
export const slackOn = () => !!state.slack?.keyed && !!state.slack.users?.length && !state.slack.off
const paired = (u?: string) => !!u && !!state.slack?.users?.some(x => x.id === u)

// one Web API call: its JSON, or an error in Slack's words, scrubbed
async function api<R = Record<string, unknown>>(method: string, body: object, k: keyof typeof KEYS = 'bot', t = tok(k)): Promise<R> {
  if (!t) throw new Error('no Slack app yet: its tokens in Settings › Telegram › Slack')
  let res: Response
  try {
    const form = body instanceof URLSearchParams // what Slack takes as a form only
    res = await fetch(`${API()}/${method}`, { method: 'POST', headers: { ...(!form && { 'content-type': 'application/json; charset=utf-8' }), authorization: `Bearer ${t}` }, body: form ? body : JSON.stringify(body), signal: AbortSignal.timeout(15_000), redirect: 'error' })
  } catch (e) {
    throw new Error(slackScrub(`Slack didn't answer (${(e as Error).message})`))
  }
  const j = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
  if (!j.ok) throw new Error(slackScrub(`Slack: ${j.error ?? res.status}`))
  return j as R
}
const quiet = (p: Promise<unknown>) => void p.catch(e => log(`slack: ${slackScrub((e as Error).message)}`))
// M28: a bot's later line (its Done, a routine's answer) in the thread that asked it
export const slackBotLine = (name: string, text: string, channel: string, ts?: string) => void (slackOn() && say(channel, `*${name}:* ${text}`, ts).catch(e => log(`slack: ${slackScrub((e as Error).message)}`)))
const say = (channel: string, text: string, thread?: string, blocks?: object[]) => api<{ ts?: string }>('chat.postMessage', { channel, text: text.slice(0, 3900), ...(thread && { thread_ts: thread }), ...(blocks && { blocks }), unfurl_links: false })
// a paired user's DM (conversations.open), kept while Laki runs
const dms = new Map<string, string>()
const dmOf = async (u: string) => dms.get(u) ?? (await api<{ channel?: { id?: string } }>('conversations.open', { users: u })).channel?.id ?? ''

// ---------- pushes: an agent's ask as a card for each paired user (phone.ts send), its buttons a nonce's choices
export type SlackRef = { channel: string; ts: string }
const ALWAYS = /always|don't ask|do not ask|for (this|the) session|all edits|bypass/i
function pushCard(p: Push & { nonce?: string; taps?: boolean }) {
  const { title, body } = pushText({ ...p, options: undefined, note: undefined })
  const text = `*${redact(title)}*${body ? `\n${redact(body).slice(0, 2500)}` : ''}`
  const opts = p.nonce && p.taps !== false ? (l => (l.length > 6 && p.wait !== undefined ? [...l.slice(0, 5), l.at(-1)!] : l.slice(0, 6)))((p.options ?? []).filter(o => !ALWAYS.test(o.label))) : [] // M55: Wait for me, the last, always has its button
  const more = p.event === 'waiting' && (p.options?.length ?? 0) > opts.length
  const blocks = [
    { type: 'section', text: { type: 'mrkdwn', text } },
    ...(opts.length ? [{ type: 'actions', elements: opts.map(o => ({ type: 'button', action_id: `laki_tap_${o.n}`, value: `${p.nonce}:${o.n}`, text: { type: 'plain_text', text: `${o.n}. ${o.label}`.slice(0, 70) }, ...(o.n === 1 && { style: 'primary' }) })) }] : []),
    ...(p.note && opts.length ? [{ type: 'context', elements: [{ type: 'mrkdwn', text: p.note }] }] : []),
    ...(more ? [{ type: 'context', elements: [{ type: 'mrkdwn', text: p.taps === false ? `${p.tab ? 'A risky command: answer' : 'Answer'} it in Laki on your Mac.` : 'Its other choices (always allow…): in Laki on your Mac.' }] }] : []),
  ]
  return { text, blocks }
}
export async function slackPush(p: Push & { nonce?: string; taps?: boolean }): Promise<SlackRef[]> {
  if (!slackOn()) return []
  const { text, blocks } = pushCard(p)
  const refs: SlackRef[] = []
  let bad: Error | undefined
  for (const u of state.slack?.users ?? []) {
    try {
      const channel = await dmOf(u.id)
      dms.set(u.id, channel)
      const m = await say(channel, text, undefined, blocks)
      if (m.ts) refs.push({ channel, ts: m.ts })
    } catch (e) {
      log(`slack: a push to ${u.id}: ${slackScrub((bad = e as Error).message)}`)
    }
  }
  if (bad && !refs.length) throw bad // nobody has it (M38)
  return refs
}
// an agent's file (phoneFile.ts), to each paired user: in a thread of its own, under a line that says who it's from
// (Slack's external upload: an address, the bytes, then it's shared). Never an ask's card's thread (M15): words there are
// its no. A reply in that thread goes to the agent (message), after a restart too (R68: threads, in
// <data>/slack-threads.json, 0600, the newest 500; a channel, a message's time and a tab's id, no token and no words).
// M25: a bot's files go on in the thread its first began, after a restart too: bot:<ws>:<channel> → its ts, in that file
const THREADS = 500
const threadFile = () => join(dir, 'slack-threads.json')
let kept: Map<string, string> | undefined // channel:ts → the tab whose file is in it
const threads = () => (kept ??= new Map((l => (Array.isArray(l) ? l.filter(x => Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string') : []))(readJson<[string, string][]>(threadFile()))))
function threadKeep(at: string, tab: string) {
  const m = threads()
  m.delete(at)
  m.set(at, tab)
  for (const k of m.keys()) if (m.size > THREADS) m.delete(k)
  try {
    writeAtomic(threadFile(), JSON.stringify([...m]), 0o600)
  } catch (e) {
    log(`slack: ${(e as Error).message}`)
  }
}
const threadsForget = () => ((kept = new Map()), asksForget(), rmSync(threadFile(), { force: true })) // another app, or nobody paired
const plain = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') // no <!channel>, no link dressed up
const uploadOk = (u: string) => (URL.canParse(u) && (x => x.protocol === 'https:' && /(^|\.)slack\.com$/.test(x.hostname))(new URL(u))) || (API() !== 'https://slack.com/api' && u.startsWith(API().replace(/\/api$/, '/')))
export async function slackFile(f: PhoneFile) {
  const head = `${f.caption ? `${plain(f.caption)}\n` : ''}_${plain(f.who)}_`
  let went = 0
  let bad: Error | undefined
  for (const u of state.slack?.users ?? []) {
    let line: SlackRef | undefined // the line it started a thread with
    try {
      const channel = await dmOf(u.id)
      dms.set(u.id, channel)
      const ref = f.bot ? (ts => (ts ? { channel, ts } : undefined))(threads().get(`bot:${f.ws}:${channel}`)) : undefined
      const ts = ref?.ts ?? (await say(channel, `${head}\n${plain(f.name)}`)).ts
      if (!ref && ts) line = { channel, ts }
      // an address each: a file is shared once
      const up = await api<{ upload_url?: string; file_id?: string }>('files.getUploadURLExternal', new URLSearchParams({ filename: f.name, length: String(f.data.length) }))
      if (!up.file_id || !uploadOk(String(up.upload_url ?? ''))) throw new Error('Slack gave no address to upload it to')
      const res = await fetch(up.upload_url!, { method: 'POST', body: new Uint8Array(f.data), signal: AbortSignal.timeout(180_000), redirect: 'error' })
      if (!res.ok) throw new Error(`Slack didn't take the file (${res.status})`)
      await api('files.completeUploadExternal', { files: [{ id: up.file_id, title: f.name }], channel_id: channel, ...(ts && { thread_ts: ts }), ...(ref && { initial_comment: head }) })
      if (ts && (f.tab || f.bot)) threadKeep(`${channel}:${ts}`, f.tab ?? f.ws)
      if (line && f.bot) threadKeep(`bot:${f.ws}:${channel}`, line.ts)
      went++
    } catch (e) {
      const m = slackScrub((e as Error).message)
      bad = new Error(/missing_scope/.test(m) ? "the app may not send files yet: add files:write under OAuth & Permissions at api.slack.com, then install it again" : m)
      log(`slack: a file to ${u.id}: ${m}`)
      if (line) quiet(api('chat.update', { ...line, text: `_${plain(f.who)}: a file didn't go through_` })) // never a name with no file under it
    }
  }
  if (!went) throw bad ?? new Error('nobody is paired')
}
// M55: the card said again in place (its time changed), its buttons with it
export function slackAgain(refs: SlackRef[], p: Push) {
  const { text, blocks } = pushCard(p)
  for (const r of refs) quiet(api('chat.update', { channel: r.channel, ts: r.ts, text, blocks }))
}
// an ask answered (said: what was picked) or gone: each card says so, its buttons gone
export function slackDone(refs: SlackRef[], p: Push, said: string) {
  const { title } = pushText({ ...p, options: undefined })
  for (const r of refs) quiet(api('chat.update', { channel: r.channel, ts: r.ts, text: `*${redact(title)}*\n_${said}_`, blocks: [] }))
}

// ---------- pairing: a code for 10 minutes (Settings shows it), a DM "pair <code>" from the one who pairs
let pair: { code: string; until: number } | undefined
export function slackPair() {
  if (!state.slack?.keyed) throw new Error('paste its tokens first')
  pair = { code: randomBytes(4).toString('hex'), until: Date.now() + PAIR_MS }
  sync()
  changed()
  return { ...pair }
}
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))
const told = new Set<string>() // someone not paired: told once (while Laki runs), each refusal logged
function refuse(u: string, channel: string, thread?: string) {
  log(`slack: refused a message from ${u}: not paired`)
  if (told.has(u)) return
  told.add(u)
  quiet(say(channel, 'Laki takes messages only from people paired with it (Settings › Telegram › Slack on its Mac).', thread))
}

// ---------- Socket Mode: connections.open, a WebSocket to its URL, every envelope acknowledged; a dropped one again,
// 1 s doubling to 60 s (back to 1 s on its hello)
let sock: WebSocket | undefined
let wait = 1000
let timer: NodeJS.Timeout | undefined
let up = false
let stopped = false // the daemon going down: no new socket
const wanted = () => !stopped && !!state.slack?.keyed && !state.slack.off && (!!state.slack.users?.length || (!!pair && pair.until > Date.now()))
export function sync() {
  if (wanted() && !sock && !timer) void connect()
  if (!wanted() && sock) sock.close(), (sock = undefined)
}
const again = () => {
  if (timer || !wanted()) return
  timer = setTimeout(() => ((timer = undefined), void connect()), wait)
  timer.unref?.()
  wait = Math.min(wait * 2, 60_000)
}
async function connect() {
  if (!wanted()) return
  let url: string | undefined
  try {
    url = (await api<{ url?: string }>('apps.connections.open', {}, 'app')).url
    if (!url || !/^wss:\/\/|^ws:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) throw new Error('Slack gave no socket')
  } catch (e) {
    S().notice = slackScrub((e as Error).message)
    changed()
    return again()
  }
  if (!wanted() || sock) return
  asksLoad() // M56
  const ws = (sock = new WebSocket(url))
  ws.on('message', raw => void take(ws, String(raw)))
  ws.on('close', () => {
    if (sock === ws) sock = undefined
    if (up) (up = false), changed()
    again()
  })
  ws.on('error', e => log(`slack: its socket: ${slackScrub(e.message)}`))
}
// M51: an event Slack sends again (its first acknowledgement lost, a socket that dropped) comes in a new envelope with the
// same event_id: acted on once. Kept 10 minutes, in <data>/slack-seen.json (0600: ids and times), written before it's acted
// on: Laki killed right then loses that one message rather than doing it twice. Taps have a nonce of their own (tapped)
const SEEN_MS = 10 * 60_000
const SEEN = 500
export function seenAgain(m: Map<string, number>, key: string, now: number): boolean {
  for (const [k, at] of m) if (now - at >= SEEN_MS) m.delete(k)
  if (m.has(key)) return true
  m.set(key, now)
  for (const k of m.keys()) if (m.size > SEEN) m.delete(k)
  return false
}
const seenFile = () => join(dir, 'slack-seen.json')
let seen: Map<string, number> | undefined
function repeated(p: NonNullable<Env['payload']>): boolean {
  const key = p.event_id || `${p.event?.channel ?? ''}:${p.event?.ts ?? ''}`
  if (key === ':') return false
  seen ??= new Map((l => (Array.isArray(l) ? l.filter(x => Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'number') : []))(readJson<[string, number][]>(seenFile())))
  if (seenAgain(seen, key, Date.now())) return log(`slack: ${slackScrub(key.slice(0, 40))} again: acknowledged, not run`), true
  try {
    writeAtomic(seenFile(), JSON.stringify([...seen]), 0o600)
  } catch (e) {
    log(`slack: ${(e as Error).message}`)
  }
  return false
}
type Env = { envelope_id?: string; type?: string; payload?: { event_id?: string; event?: Ev } & Parameters<typeof tapped>[0] & Parameters<typeof slashOf>[0] }
async function take(ws: WebSocket, raw: string) {
  let e: Env
  try {
    e = JSON.parse(raw)
  } catch {
    return
  }
  if (!wanted()) return void ws.close() // a pair code ran out, no one paired: closed till one's shown
  if (e.type === 'hello') return void ((wait = 1000), (up = true), S().notice && delete S().notice, changed())
  if (e.type === 'disconnect') return ws.close() // Slack's own refresh: a new one at once
  const slash = e.type === 'slash_commands' ? slashOf(e.payload) : undefined
  if (e.envelope_id) ws.send(JSON.stringify({ envelope_id: e.envelope_id, ...(slash && { payload: { text: slash } }) })) // acknowledged first: Slack resends what waits 3 s
  try {
    if (e.type === 'events_api') repeated(e.payload ?? {}) || (await message(e.payload?.event ?? {}))
    else if (e.type === 'interactive') await tapped(e.payload ?? {})
  } catch (x) {
    log(`slack: ${slackScrub((x as Error).message)}`)
  }
}
const botsList = () => {
  const bs = slackHooks.botsView?.() ?? []
  return bs.length ? bs.map(b => (l => `${l.dot} *${plain(b.name)}*: ${plain(l.says)}`)(botLine(b))).join('\n') + '\nSend one a task: “Name: what to do”.' : 'No bots yet: make one on the Bots page in Laki.'
}
function slashOf(p: { command?: string; user_id?: string } = {}) {
  if (!paired(p.user_id)) return (log(`slack: refused ${p.command} from ${p.user_id}: not paired`), 'Laki takes commands only from people paired with it.')
  return p.command === '/bots' ? botsList() : `Laki knows /bots only.`
}
// a button's tap: a paired user's, an ask's choice as Telegram's tap (phone.ts takeTap)
async function tapped(p: { type?: string; message?: { ts?: string; text?: string }; user?: { id?: string }; actions?: { action_id?: string; value?: string }[]; channel?: { id?: string } }) {
  if (p.type !== 'block_actions') return
  if (!paired(p.user?.id)) return refuse(String(p.user?.id), String(p.channel?.id ?? ''))
  for (const a of p.actions ?? []) {
    const [nonce, n] = String(a.value ?? '').split(':')
    if (a.action_id?.startsWith('laki_tap_') && /^[0-9a-f]{16}$/.test(nonce) && Number(n) > 0) await slackHooks.tap?.(nonce, Number(n))
    const q = /^laki_ask_([0-9a-f]{12})_([0-9s]{1,4})$/.exec(a.action_id ?? '')
    if (q) askTap(q[1], q[2], String(p.channel?.id ?? ''), p.message)
    const wait = /^laki_wait_([0-9a-f]{12})$/.exec(a.action_id ?? '') // M55
    if (wait) askTap(wait[1], 'w', String(p.channel?.id ?? ''), p.message)
  }
}
// a bot by name, as Telegram's ("Reviewer: look at the PRs", "@Reviewer look…")
// heard: a voice clip's ("Reviewer, look at the PRs": nobody says the colon)
function botNamed(text: string, heard = false) {
  const rx = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  for (const b of [...(state.bots ?? [])].sort((x, y) => y.name.length - x.name.length)) {
    const m = new RegExp(heard ? `^${rx(b.name)}(?![\\p{L}\\p{N}])[\\s,.:!]*([\\s\\S]+)$` : `^(?:@?${rx(b.name)}\\s*:|@${rx(b.name).replace(/ /g, '_?')}\\b)\\s*([\\s\\S]+)$`, heard ? 'iu' : 'i').exec(text)
    if (m?.[1].trim()) return { id: b.id, name: b.name, text: m[1].trim() }
  }
}
// M37: what Telegram's Answer reads, in a paired person's DM (never a channel, where others are): status, diff <workspace>,
// screen <workspace>, quiet [30m|2h|off]; a workspace Recording mode hides isn't there. undefined: none of these
const HELP = 'Send *status*, *diff &lt;workspace&gt;*, *screen &lt;workspace&gt;*, *quiet 2h* (30m, off), *bots*, *stop all*, or “Name: task” for a bot.'
const LONG = 3400
const tick = (s: string) => plain(s.replace(/`/g, "'"))
async function command(text: string): Promise<string | undefined> {
  const [, word, rest = ''] = /^\/?(status|help|(?:diff|screen|quiet)(?=\s|$))\s*([^]*)$/i.exec(text) ?? []
  const c = word?.toLowerCase()
  const arg = rest.trim()
  if (!c || (arg && (c === 'status' || c === 'help'))) return // "status of the release?" is no command
  if (c === 'help') return HELP
  const act = slackHooks.call!
  if (c === 'status') return fitLines(statusGroups((await act('state', {})) as StatusView, false).flatMap(g => [`*${g.title} · ${g.n}*`, ...g.rows.map(r => `${r.dot} ${plain(r.text)}${r.ask ? `: ${r.code ? `\`${tick(r.ask)}\`` : plain(r.ask)}` : ''}`)]), LONG) || 'Nothing needs you, nothing is working.'
  if (c === 'quiet') {
    const min = quietFor(arg)
    if (!min) return 'How long? quiet 2h, quiet 30m, quiet off'
    if (min === 'off') return (await act('dndSet', { off: true }), 'Do not disturb is off.')
    return quietSaid(((await act('dndSet', { minutes: min })) as { until: number }).until)
  }
  const t = arg ? tabNamed(arg) : undefined
  if (!t) return arg ? `No workspace ${plain(arg.slice(0, 80))} with an agent: *status* lists those at work.` : `Which one? ${c} &lt;workspace&gt;`
  const head = `*${plain(t.name)}* in *${plain(wsName(t.workspace))}*`
  if (c === 'screen') {
    // its last lines that fit, as Slack will count them
    let size = 0
    const lines = tgScreen(redact(String(await act('screen', { target: t.id, lines: 40 })))).split('\n').reverse()
    const shown = lines.map(tick).filter(l => (size += l.length + 1) <= LONG)
    return `${head}\n\`\`\`\n${shown.reverse().join('\n')}\n\`\`\``
  }
  const { files } = (await act('diff', { ws: t.workspace })) as { files: { path: string; add: number; del: number }[] }
  if (!files.length) return `${head}: no changes`
  const sum = (k: 'add' | 'del') => files.reduce((n, f) => n + f[k], 0)
  return `${head}: +${sum('add')} −${sum('del')} · ${files.length} file${files.length === 1 ? '' : 's'}\n${fitLines(files.map(f => `\`${tick(f.path.slice(-120))}\` +${f.add} −${f.del}`), LONG)}`
}
const AI_WHERE = 'Slack, in a thread: answer short, in plain Markdown; laki:// links and Laki\'s pages don\'t open there. From there your tools do only what the chat may: read the workspaces, screens and diffs, message an agent; anything else is for the Mac.'
type Ev = { type?: string; subtype?: string; bot_id?: string; user?: string; text?: string; channel?: string; channel_type?: string; ts?: string; thread_ts?: string; files?: { name?: string; mimetype?: string; size?: number; url_private_download?: string }[] }
async function message(ev: Ev) {
  if (ev.type !== 'message' && ev.type !== 'app_mention') return
  if (ev.bot_id || (ev.subtype && ev.subtype !== 'file_share')) return // its own, an edit, a join
  if (ev.type === 'message' && ev.channel_type !== 'im') return // a channel's: its mentions only
  const u = String(ev.user ?? '')
  const channel = String(ev.channel ?? '')
  const thread = ev.thread_ts ?? ev.ts
  let text = String(ev.text ?? '').replace(/<@[A-Z0-9]+>/g, '').trim()
  const code = /^pair\s+([0-9a-f]{8})$/i.exec(text)?.[1]
  if (code && ev.channel_type === 'im') {
    if (!pair || pair.until < Date.now() || !same(code.toLowerCase(), pair.code)) return void quiet(say(channel, 'That code ran out, or is no code of Laki\'s: show a new one in Settings › Telegram › Slack.', thread))
    pair = undefined
    const name = await api<{ user?: { real_name?: string; name?: string } }>('users.info', { user: u }).then(r => r.user?.real_name || r.user?.name || u, () => u)
    S().users = [...(S().users ?? []).filter(x => x.id !== u), { id: u, name: name.slice(0, 80), at: Date.now() }]
    told.delete(u)
    log(`slack: paired ${u}`)
    save(), changed()
    return void quiet(say(channel, `Paired: Laki's asks come here. ${HELP}`, thread))
  }
  if (!paired(u)) return refuse(u, channel, thread)
  if (/^\/?bots$/i.test(text)) return void quiet(say(channel, botsList(), thread))
  // M20: stop all <n>: every turn under way in all projects, only with how many run typed back; stop all alone says it
  const stops = /^stop\s*all(?:\s+(\d+))?$/i.exec(text)
  if (stops) {
    const n = runningNow()
    if (!stops[1]) return void quiet(say(channel, n ? `${runningSay(n)}. To stop them all, send: stop all ${n}` : 'No turn is running.', thread))
    const r = await slackHooks.call!('stopAll', { count: Number(stops[1]) }).then(x => (k => `Stopped ${k} turn${k === 1 ? '' : 's'} in all projects: their tabs and work stay.`)((x as { stopped: string[] }).stopped.length), (e: Error) => slackScrub(e.message))
    log(`slack: ${u} stop all ${stops[1]}: ${r}`)
    return void quiet(say(channel, r, thread))
  }
  // M13: a voice clip: heard, its words shown back, then as if typed; what else came with it stays a file
  const clips = (ev.files ?? []).filter(isVoice).slice(0, 3)
  const spoke = clips.length > 0 && !text
  if (clips.length) {
    ev.files = ev.files!.filter(f => !clips.includes(f))
    try {
      const said: string[] = []
      for (const f of clips) said.push(await heardWords(await fileData(f), voiceExt(f), p => slackHooks.call!('voiceText', { ...p, ws: ev.thread_ts && threads().get(`${channel}:${ev.thread_ts}`) }), true)) // B33: the agent's its thread is under
      const words = said.filter(Boolean).join('\n')
      if (!words) return void quiet(say(channel, 'Not heard: no words in it.', thread))
      quiet(say(channel, `🎙 _${plain(redact(words)).replace(/\s+/g, ' ').slice(0, 500)}_`, thread))
      text = [text, words].filter(Boolean).join('\n')
    } catch (e) {
      return void quiet(say(channel, `Not heard: ${slackScrub((e as Error).message)}`, thread))
    }
  }
  // a reply in an ask's card's thread (M14): its no, with these words; a held turn's (M12): keep
  const card = ev.thread_ts ? slackHooks.card?.(channel, ev.thread_ts) : undefined
  if (card) return void (await card(text).then(r => quiet(say(channel, r, thread)), e => quiet(say(channel, `Not done: ${slackScrub((e as Error).message)}`, thread))))
  // M44: a reply in the thread of a bot's question: one that names an option picks it, any other words are the bot's
  const asks = ev.thread_ts ? [...asksOut.values()].findLast(o => o.channel === channel && o.thread === ev.thread_ts) : undefined
  const q = asks && slackHooks.asked?.(asks.chat, asks.id)
  const n = q && text ? typedPick({ id: asks.id, options: (q.questions?.[asks.done.length] ?? q).options }, text) : -1
  if (asks && n >= 0) return askTap(asks.id, `${asks.done}${n}`, channel)
  // a reply under an agent's file: that agent's, once its turn ends
  const its = ev.thread_ts ? threads().get(`${channel}:${ev.thread_ts}`) : undefined
  const bot = its?.startsWith('bot:') ? state.bots?.find(x => its === `bot:${x.id}`) : undefined // A49: under a bot's file: that bot's
  const tab = its?.startsWith('bot:') ? undefined : its
  if (tab && !state.tabs.some(t => t.id === tab)) return void quiet(say(channel, '_Not sent: that tab is closed._', thread))
  if (tab && (text || ev.files?.length)) {
    const words = async () => [text, ...(await Promise.all((ev.files ?? []).slice(0, 5).map(fileIn))).map(p => p.path)].filter(Boolean).join('\n')
    // C19: into its running turn where its agent takes that (claude's, codex's: steerable), else after it; said which
    const name = () => state.tabs.find(t => t.id === tab)?.name ?? 'it'
    const how = (r: unknown) => ((x => `_${sentWords(x, name())}._`)(r as Sent))
    return void (await words().then(t => slackHooks.call?.('send', { target: tab, whenIdle: true, steer: true, ...turnPrefix(t) /* U66: !model, !effort */ })).then(r => quiet(say(channel, how(r), thread)), e => quiet(say(channel, `Not sent: ${slackScrub((e as Error).message)}`, thread))))
  }
  if (ev.channel_type === 'im' && !bot && !ev.files?.length) {
    const r = await command(text).catch((e: Error) => `Not done: ${plain(slackScrub(e.message))}`)
    if (r) return (log(`slack: ${u} ${text.split(/\s/)[0]}`), quiet(say(channel, r, thread)))
  }
  const b = botNamed(text) ?? (spoke ? botNamed(text, true) : undefined) ?? (bot && (text || ev.files?.length) ? { id: bot.id, name: bot.name, text } : undefined) ?? (asks && text ? { ...asks.bot, text } : undefined)
  if (!b) return void quiet(say(channel, ev.channel_type === 'im' ? HELP : 'Name a bot: “Reviewer: look at the open PRs”. /bots lists them.', thread))
  if (!slackHooks.ai) return
  const images: string[] = []
  const files: string[] = []
  for (const f of (ev.files ?? []).slice(0, 5)) {
    try {
      const p = await fileIn(f)
      ;(p.image ? images : files).push(p.path)
    } catch (e) {
      return void quiet(say(channel, `Not taken: ${slackScrub((e as Error).message)}`, thread))
    }
  }
  // C15: its "on it" line says what it's doing as it works (the newest tool its turn called), LIVE_MS apart at most; the
  // answer ends it, the line left as it last was
  let live: ReturnType<typeof setInterval> | undefined
  if (state.slack?.progress) {
    const at = Date.now()
    const on = await say(channel, `_${b.name} is on it._`, thread).catch(() => undefined)
    let shown = ''
    if (on?.ts)
      live = setInterval(() => {
        const tool = slackHooks.tool?.(b.id, at)
        if (tool && tool !== shown) (shown = tool), quiet(api('chat.update', { channel, ts: on.ts, text: `_${b.name} is on it: ${plain(tool)}_` }))
      }, LIVE_MS).unref()
  }
  const task = [b.text, ...files.map(f => `(a file: ${f})`)].join('\n')
  log(`slack: ${u} asked ${b.name}`)
  slackHooks.via?.(b.id, channel, thread) // M28: its later lines come here too
  // M43: its bot at work: its place in line now, its answer (or why none comes) here once its turn is over. ponytail: a
  // restart drops it with the line (its sender's rights don't outlive it): nothing comes then
  const over = answerIn(b, channel, thread)
  await slackHooks.ai({ text: task, images, context: AI_WHERE, bot: b.id, done: over }, (m, x = {}) => slackHooks.call!(m, x)).then(
    r => (clearInterval(live), r.queued ? quiet(say(channel, `_${plain(b.name)} is busy: yours is number ${r.queued} in line. Its answer comes here._`, thread)) : over(r)),
    e => (clearInterval(live), over(undefined, e as Error)),
  )
}
// the end of a bot's turn for a message from here: its answer, or its question (M44), in the thread that message is in, or
// why it has none
const answerIn = (b: { id: string; name: string }, channel: string, thread?: string) => (r?: Said, e?: Error) =>
  r?.asks && !e ? askSay(b, r.asks, channel, thread) : quiet(say(channel, `*${b.name}:* ${e ? slackScrub(e.message) : redact((r?.text ?? '').trim() || '(no answer)').slice(0, 3500)}`, thread))

// M44: a bot's question in the thread that asked: a button per option (six at most), several questions one after another
// (done: a digit each so far, s: skipped), the last pick sending them all; one Laki acts on (merge, ship, delete, a
// permission) is the Mac's. The first tap, or a reply in that thread that names an option, picks; answered anywhere else,
// its buttons go; answers elsewhere are looked for every ASK_LOOK. M56: which message is whose question is kept over a
// restart (<data>/slack-asks.json, 0600, ASKS_OUT at most: ids, a channel's and a message's, the bot's name; never the
// question's words or options: say and text are this run's, else read from its chat again). A tap on one that's gone says so
type AskOut = { bot: { id: string; name: string }; chat: string; id: string; text?: string; channel: string; thread?: string; ts?: string; done: string; say?: string; by?: string /* M55: its time's line, as said (this run's) */ }
const asksFile = () => join(dir, 'slack-asks.json')
const isRoute = (o: Partial<AskOut> | null): o is AskOut => !!o && [o.id, o.chat, o.channel, o.done, o.ts, o.bot?.id, o.bot?.name].every(x => typeof x === 'string') && (o.thread === undefined || typeof o.thread === 'string')
const asksOut = new Map<string, AskOut>()
const picked = new Set<string>() // picked in this run: a second tap on its buttons, on their way out, is no news
function asksSave() {
  try {
    writeAtomic(asksFile(), JSON.stringify([...asksOut.values()].filter(o => o.ts).map(({ id, chat, channel, thread, ts, done, bot }) => ({ id, chat, channel, thread, ts, done, bot: { id: bot.id, name: bot.name } }))), 0o600)
  } catch (e) {
    log(`slack: ${(e as Error).message}`)
  }
}
let asksRead = false
function asksLoad() {
  if (asksRead) return
  asksRead = true
  const l = readJson<Partial<AskOut>[]>(asksFile())
  for (const o of Array.isArray(l) ? l.slice(-ASKS_OUT) : []) if (isRoute(o) && !asksOut.has(o.id)) asksOut.set(o.id, o)
  if (asksOut.size) asksLook ??= setInterval(asksGone, ASK_LOOK).unref()
}
const asksForget = () => (asksOut.clear(), rmSync(asksFile(), { force: true }))
const ASKS_OUT = 200
const ASK_LOOK = Number(process.env.LAKI_SLACK_ASK_MS) || 2000
let asksLook: ReturnType<typeof setInterval> | undefined
type Asked = ReturnType<NonNullable<typeof slackHooks.asked>>
const headOf = (bot: { name: string }, a: Asked, done: string, text = '') => (part => `*${plain(bot.name)}* asks${part ? ` (${done.length + 1} of ${a!.questions!.length})` : ''}: ${plain(redact(part?.text ?? a?.text ?? text)).slice(0, 2500)}`)(a?.questions?.[done.length])
function askSay(bot: { id: string; name: string }, q: { chat: string; id: string; text?: string }, channel: string, thread?: string, done = '') {
  const a = slackHooks.asked?.(q.chat, q.id)
  if (a?.picked !== undefined) return // answered on the Mac meanwhile
  const head = headOf(bot, a, done, q.text)
  if (!a?.plain) return quiet(say(channel, `${head}\n_Answer in Laki on your Mac._`, thread))
  const o: AskOut = { bot, ...q, channel, thread, done, say: head, by: a.auto ? redact(autoPhone(a)) : '' }
  asksOut.delete(q.id)
  asksOut.set(q.id, o)
  for (const k of asksOut.keys()) if (asksOut.size > ASKS_OUT) asksOut.delete(k)
  picked.delete(q.id) // asked again
  asksLook ??= setInterval(asksGone, ASK_LOOK).unref()
  quiet(say(channel, head, thread, askCard(o, a)).then(m => ((o.ts = m.ts), asksSave())))
}
// M55: a question with a time says it under its words, with Wait for me beside its choices
function askCard(o: AskOut, a: NonNullable<Asked>) {
  const part = a.questions?.[o.done.length]
  const all = (part ?? a).options
  const buttons = [...all.slice(0, 6).map((x, n) => [x, `ask_${o.id}_${o.done}${n}`]), ...(part ? [['Skip', `ask_${o.id}_${o.done}s`]] : []), ...(a.auto && !part ? [[WAIT, `wait_${o.id}`]] : [])]
  return [
    { type: 'section', text: { type: 'mrkdwn', text: `${o.say ?? headOf(o.bot, a, o.done)}${o.by ? `\n_${plain(o.by)}_` : ''}` } },
    { type: 'actions', elements: buttons.map(([label, n]) => ({ type: 'button', action_id: `laki_${n}`, value: n.split('_').at(-1), text: { type: 'plain_text', text: redact(label).slice(0, 75) } })) },
    ...(all.length > 6 ? [{ type: 'context', elements: [{ type: 'mrkdwn', text: 'Its other choices are in Laki on your Mac.' }] }] : []),
  ]
}
const askEdit = (o: AskOut, said: string) => o.ts && quiet(api('chat.update', { channel: o.channel, ts: o.ts, text: `${o.say ?? headOf(o.bot, slackHooks.asked?.(o.chat, o.id), o.done, 'a question')}\n_${plain(redact(said)).slice(0, 200)}_`, blocks: [] }))
function asksGone() {
  for (const o of asksOut.values()) {
    const a = slackHooks.asked?.(o.chat, o.id)
    if (a && a.picked === undefined && o.ts && a.plain) {
      // M55: its time taken away (Wait for me, here or in Laki), held, or moved on by a nap: said in place, its choices still there
      const by = a.auto ? redact(autoPhone(a)) : o.by ? WAITS : ''
      if (by !== (o.by ?? '')) (o.by = by), quiet(api('chat.update', { channel: o.channel, ts: o.ts, text: o.say ?? headOf(o.bot, a, o.done), blocks: askCard(o, a) }))
    }
    if ((a && a.picked === undefined) || !o.ts) continue
    asksOut.delete(o.id), asksSave()
    askEdit(o, !a ? 'That question moved on.' : a.auto?.done ? autoPhone(a) : a.words ? 'Answered in words.' : `Answered in Laki: ${a.picked}`)
  }
  if (!asksOut.size) clearInterval(asksLook), (asksLook = undefined)
}
function askTap(id: string, picks: string, channel: string, msg?: { ts?: string; text?: string }) {
  const o = asksOut.get(id)
  const a = o && slackHooks.asked?.(o.chat, id)
  // M56: no question of Laki's any more (or none it knows): said on that message, its buttons gone, never silence
  if (!a && msg?.ts && channel && !picked.has(id)) {
    if (o?.channel === channel) asksOut.delete(id), asksSave()
    return quiet(api('chat.update', { channel, ts: msg.ts, text: `${String(msg.text ?? '').slice(0, 2600)}\n_That question moved on. Answer in Laki on your Mac._`, blocks: [] }))
  }
  if (picks === 'w') {
    if (!o || !a?.auto || a.picked !== undefined || o.channel !== channel) return
    return void slackHooks.call!('botAskWait', { chat: o.chat, id }).then(asksGone, e => log(`slack: ${slackScrub((e as Error).message)}`))
  }
  if (!o || !a?.plain || a.picked !== undefined || o.channel !== channel || picks.length !== o.done.length + 1 || !picks.startsWith(o.done)) return // picked already, or none of its buttons
  const part = a.questions?.[o.done.length]
  const last = picks.at(-1)!
  const label = last === 's' ? (part ? 'Skipped' : undefined) : (part ?? a).options[Number(last)]
  if (label === undefined) return
  asksOut.delete(id), picked.add(id), asksSave() // the first tap's
  for (const k of picked) if (picked.size > ASKS_OUT) picked.delete(k)
  askEdit(o, last === 's' ? label : `Picked: ${label}`)
  if (part && picks.length < a.questions!.length) return askSay(o.bot, o, o.channel, o.thread, picks)
  log(`slack: picked for ${o.bot.name}`)
  void slackHooks.aiPick?.({ chat: o.chat, id, context: AI_WHERE, ...(part ? { picks: [...picks].map(x => (x === 's' ? null : Number(x))) } : { n: Number(last) }) }, (m, x = {}) => slackHooks.call!(m, x)).then(answerIn(o.bot, o.channel, o.thread), e => {
    answerIn(o.bot, o.channel, o.thread)(undefined, e as Error)
    if ((now => now && now.picked === undefined)(slackHooks.asked?.(o.chat, id))) askSay(o.bot, o, o.channel, o.thread) // not taken (its bot at work): it asks still
  })
}
// M13: a voice clip or a sound file, by its type, else its name (a video is a file)
type SlackFile = NonNullable<Ev['files']>[number]
const VOICE_EXT = /\.(ogg|oga|m4a|mp3|wav|webm)$/i
const isVoice = (f: SlackFile) => /^audio\//i.test(f.mimetype ?? '') || (!/^(video|image|text)\//i.test(f.mimetype ?? '') && VOICE_EXT.test(f.name ?? ''))
const voiceExt = (f: SlackFile) => VOICE_EXT.exec(f.name ?? '')?.[1].toLowerCase() ?? (/ogg/i.test(f.mimetype ?? '') ? 'ogg' : /webm/i.test(f.mimetype ?? '') ? 'webm' : /mpeg|mp3/i.test(f.mimetype ?? '') ? 'mp3' : /wav/i.test(f.mimetype ?? '') ? 'wav' : 'm4a')
// a file sent: its bytes, with the bot token (Slack's private URLs)
async function fileData(f: SlackFile) {
  if ((f.size ?? 0) > FILE_MAX) throw new Error('over 20 MB')
  const url = String(f.url_private_download ?? '')
  const ok = url.startsWith('https://files.slack.com/') || (API() !== 'https://slack.com/api' && url.startsWith(API().replace(/\/api$/, '/')))
  if (!ok) throw new Error("not Slack's file")
  const res = await fetch(url, { headers: { authorization: `Bearer ${tok('bot')}` }, signal: AbortSignal.timeout(60_000), redirect: 'error' }).catch((e: Error) => {
    throw new Error(slackScrub(`Slack didn't send the file (${e.message})`))
  })
  if (!res.ok) throw new Error(`Slack didn't send the file (${res.status})`)
  const { buf, cut } = await readCapped(res, FILE_MAX)
  if (cut) throw new Error('over 20 MB')
  return buf
}
// one sent with a task: into Laki's images or files (core's imageSave, fileSave)
async function fileIn(f: SlackFile) {
  const buf = await fileData(f)
  const name = String(f.name ?? 'file').replace(/[/\\]/g, '_').slice(0, 120)
  const ext = (/\.(png|jpe?g|gif|webp)$/i.exec(name)?.[1] ?? '').toLowerCase()
  return ext ? { image: true, path: await imageSave({ data: buf.toString('base64'), ext }) } : { image: false, path: await fileSave({ name, data: buf.toString('base64') }) }
}

// ---------- Settings: the tokens (auth.test), Progress, off, a user unpaired
export async function slackSet(p: { appToken?: unknown; botToken?: unknown; progress?: unknown; off?: unknown; unpair?: unknown; forget?: unknown }) {
  const s = S()
  if (p.forget === true) {
    keyWrite(KEYS.app, fileOf('app'), '')
    keyWrite(KEYS.bot, fileOf('bot'), '')
    delete state.slack
    pair = undefined
    sock?.close()
    threadsForget()
  } else {
    if (p.appToken !== undefined || p.botToken !== undefined) {
      const a = String(p.appToken ?? '').trim()
      const b = String(p.botToken ?? '').trim()
      if (!APP_TOKEN.test(a)) throw new Error('an app-level token starts xapp- (its Basic Information › App-Level Tokens, with connections:write)')
      if (!BOT_TOKEN.test(b)) throw new Error('a bot token starts xoxb- (its OAuth & Permissions)')
      const me = await api<{ user_id?: string; team?: string }>('auth.test', {}, 'bot', b)
      await keyWriteSafe(KEYS.app, fileOf('app'), a)
      await keyWriteSafe(KEYS.bot, fileOf('bot'), b)
      if (s.botUser && s.botUser !== me.user_id) delete s.users, threadsForget() // another app: pair again
      Object.assign(s, { keyed: true, botUser: me.user_id, team: me.team })
      delete s.notice
      sock?.close()
    }
    if (typeof p.progress === 'boolean') p.progress ? (s.progress = true) : delete s.progress
    if (typeof p.off === 'boolean') p.off ? (s.off = true) : delete s.off
    if (typeof p.unpair === 'string') (s.users = s.users?.filter(x => x.id !== p.unpair)), !s.users?.length && (delete s.users, threadsForget())
  }
  save()
  sync()
  changed()
  return slackView() ?? { token: false }
}
export function slackView(): SlackView | undefined {
  const s = state.slack
  if (!s) return undefined
  return { token: !!s.keyed, ...(s.team && { team: s.team }), ...(s.users?.length && { users: s.users.map(u => ({ id: u.id, name: u.name })) }), ...(s.progress && { progress: true }), ...(s.off && { off: true }), ...(s.notice && { notice: s.notice }), ...(up && { connected: true }), ...(pair && pair.until > Date.now() && { pairing: pair.until }) } // its code: slackPair's caller only
}
// main.ts, as the daemon starts and stops
export const slackStart = () => sync()
export const slackStop = () => ((stopped = true), clearTimeout(timer), (timer = undefined), sock?.close(), (sock = undefined))
