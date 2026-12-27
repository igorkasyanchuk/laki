// laki screen --reply: an agent's whole last answer, read from its chat (its transcript, or what acp.ts kept of an ACP
// tab's), never cut to its screen: a TUI on the alternate screen (Grok, Antigravity) keeps only what fits, and a long
// answer scrolls away. No chat to read: opencode's answer as its plugin last reported it (a turn ended); else the turn
// as the terminal's mirror kept it (session.ts turnLines: from the Enter that began it, the rows a full-screen agent
// scrolled off too), its frame taken off (turnClean), source 'turn-buffer'; none (no turn begun since it started, a
// shell): the screen as it is, source 'pty'. A43: asleep, or woken with no turn since: what its last turn's end left in
// run/<tab>.last (lastKeep: 0600, secrets' shapes out), source 'kept'. LAST_MAX of it, its end, unless all of it (full) or
// a place in it (offset) is asked. ponytail: agy's and grok's own chat files aren't read (none Laki knows of)
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { writeAtomic } from '../shared/conn.ts'
import { HOOKED, log, resolveTarget, rtOf, runDir, screen, sessions } from './core.ts'
import { chatRead } from './meters.ts'
import type { Session } from './session.ts'
import { asleep } from './resources.ts'
import { redact } from './share.ts'

// A43: a turn's answer as it ended (core's turn): the hook's, or the one read off its terminal (screenSaid)
const lastFile = (id: string) => join(runDir, `${id}.last`)
export function lastKeep(id: string, text: string) {
  try {
    writeAtomic(lastFile(id), redact(text), 0o600)
  } catch (e) {
    log(`last ${id}: ${(e as Error).message}`) // its turn's end goes on
  }
}
export const lastKept = (id: string) => {
  try {
    return readFileSync(lastFile(id), 'utf8').trim()
  } catch {
    return '' // no turn ended in it yet
  }
}
export const lastAt = (id: string) => (t => t && Math.round(t))(statSync(lastFile(id), { throwIfNoEntry: false })?.mtimeMs) // when it was kept: past a restart
// an agent with no hooks and no chat to read (Grok, Antigravity), its turn over: its answer, off its terminal, its prompt's row off
export function screenSaid(id: string, s: Session) {
  const rows = s.turnLines()
  const text = rows && redact(turnClean(rows).replace(/^\s*[>❯›] [^\n]*\n+/, '').trim())
  if (text) lastKeep(id, text)
  return text || undefined
}
export const LAST_MAX = 20 << 10
// its last LAST_MAX, said; full: all of it; offset: LAST_MAX from that byte
export function lastCut(text: string, o: { full?: boolean; offset?: number } = {}) {
  const b = Buffer.from(text)
  if (o.full || (b.length <= LAST_MAX && !o.offset)) return text
  const kb = (n: number) => `${Math.ceil(n / 1024)} KB`
  const from = o.offset === undefined ? b.length - LAST_MAX : Math.min(Math.max(0, Math.floor(o.offset)), b.length)
  const part = b.subarray(from, from + LAST_MAX).toString().replace(/^\uFFFD+|\uFFFD+$/g, '') // a character cut in two
  return `[shown ${o.offset === undefined ? `last ${kb(LAST_MAX)}` : `bytes ${from}-${Math.min(from + LAST_MAX, b.length)}`} of ${o.offset === undefined ? kb(b.length) : b.length}]\n${part}`
}

const FRAME = /^[\s─━│┃║╭╮╯╰┌┐└┘├┤┬┴┼═╔╗╚╝╠╣╦╩╬▔▁▏▕]*$/ // a box's rows, a rule, nothing
const SIDE = /^\s*[│┃║▏▕] ?|\s*[│┃║▏▕]\s*$/g // a box's sides around a row
const PROMPT = /^\s*[>❯›$%#]\s*$/ // its prompt waiting at the end
// a turn's rows as text: each row's box sides off, frame rows and runs of empty ones one empty line, its prompt off the end
export function turnClean(rows: string[]): string {
  const out: string[] = []
  for (const r of rows) {
    const x = r.replace(SIDE, '').trimEnd()
    if (!FRAME.test(x)) out.push(x)
    else if (out.length && out.at(-1) !== '') out.push('')
  }
  while (out.length && (FRAME.test(out.at(-1)!) || PROMPT.test(out.at(-1)!))) out.pop()
  return out.join('\n').replace(/^\n+/, '')
}

type Reply = { text: string; source: 'transcript' | 'turn-buffer' | 'kept' | 'pty' }
export async function screenReply(target: string, lines?: number, by?: string, o: { full?: boolean; offset?: number } = {}): Promise<Reply> {
  const r = await replyOf(target, lines, by)
  return r.source === 'pty' ? r : { ...r, text: lastCut(r.text, o) }
}
async function replyOf(target: string, lines?: number, by?: string): Promise<Reply> {
  const tab = resolveTarget(target)
  const said = (() => {
    try {
      return chatRead({ tab: tab.id, limit: 400 }).said ?? []
    } catch {
      return [] // not an agent's, or its chat gone: its screen below
    }
  })()
  const text = said
    .slice(said.findLastIndex(x => x.who === 'you' || x.who === 'new') + 1) // the answer to your last message, each part of it (a new session's own: none yet, its screen)
    .filter(x => x.who === 'agent')
    .map(x => x.text)
    .join('\n\n')
    .trim()
  if (text) return { text, source: 'transcript' }
  const r = tab.kind === 'agent' ? rtOf(tab.id) : undefined
  if (tab.preset === 'opencode' && r?.last && (r.status === 'idle' || r.status === 'exited')) return { text: r.last, source: 'transcript' } // waiting: mid-turn, r.last the turn before's
  const last = r ? lastKept(tab.id) : ''
  if (last && asleep.has(tab.id)) return { text: last, source: 'kept' }
  const s = tab.kind === 'agent' ? sessions.get(tab.id) : undefined
  const turn = s && (await s.flushed(), s.turnLines())
  const said2 = turn && turnClean(turn)
  const under = (r?.status === 'running' || r?.status === 'waiting') && (HOOKED.has(tab.preset ?? '') || !!turn) // a turn under way: the last one's answer isn't its (woken, it draws a while with none begun)
  return said2 ? { text: said2, source: 'turn-buffer' } : last && !under ? { text: last, source: 'kept' } : { text: String(await screen(target, lines, by)), source: 'pty' }
}
