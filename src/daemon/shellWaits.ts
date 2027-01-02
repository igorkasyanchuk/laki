// U378: a terminal whose program waits for an answer (Publish? [y/N], a password): its tab is waiting as an agent's is, told
// the same ways (core.ts told: the badge, the notification, the phone, Needs you, the bots that follow it). Yes and No are
// typed at your tap alone (core.ts answer), and only while that line is still the last one. Session.plain holds the line.
// ponytail: a shell on an SSH host that doesn't mark its commands (OSC 133) is never seen asking: nothing here says it's busy
import type { Tab } from '../shared/types.ts'
import { shellKeys } from '../shared/shellAsk.ts'
import { cmdBusy } from './joinShell.ts'
import { changed, input, rtOf, sessions, shellAgents, shellTick, state, told } from './core.ts'
import { pushed } from './phone.ts'
import type { Session } from './session.ts'
import { redact } from './share.ts'

const QUIET = Number(process.env.LAKI_QUIET_MS) || 4000 // printed nothing for so long: a log line that ends the same way goes on sooner
const read = new WeakMap<Session, number>() // its lastOutput as last read with nothing asked: not read again till it prints

export async function plainTick(now = Date.now()) {
  const found = state.tabs.flatMap(t => {
    const s = sessions.get(t.id)
    if (t.kind === 'agent' || !s || s.exited || s.plain !== undefined || shellAgents.has(t.id) || now - s.lastOutput < QUIET || read.get(s) === s.lastOutput) return []
    if (s.plainAsk()) return [{ t, s }]
    read.set(s, s.lastOutput)
    return []
  })
  // a shell with no marks: its program in front is what ps says now, with no window open too. At its own prompt, the
  // line is one being typed
  if (found.some(({ t, s }) => t.kind === 'shell' && !s.marks)) await shellTick(true)
  for (const { t, s } of found) {
    const ask = s.plainAsk()
    if (!ask?.question || s.plain !== undefined /* a tick beside this one told it */ || s.exited || sessions.get(t.id) !== s || !state.tabs.includes(t)) continue
    if (shellAgents.has(t.id) || !cmdBusy(t)) read.set(s, s.lastOutput)
    else (s.plain = ask.question), (rtOf(t.id).status = 'waiting'), told(t, rtOf(t.id), redact(ask.question)), changed()
  }
}
// it printed since (core.ts' onOutput), or an answer went: waiting no more, unless it's the same line still
export function plainMoved(t: Tab, s: Session, answered = false) {
  if (s.plain === undefined || (!answered && s.plainAsk()?.question === s.plain)) return
  s.plain = undefined
  if (answered) read.set(s, s.lastOutput) // one that echoes nothing (read -s) leaves its line up: not asked again till it prints
  if (sessions.get(t.id) !== s) return
  rtOf(t.id).status = 'idle' // core's statusOf says running while its program is in front
  pushed.delete(t.id) // its next question is pushed too
  changed()
}
// your tap on Yes or No (core.ts answer, which read the line again just now). Its Enter a moment later, only while the
// program still waits on that line: one that takes a single key (read -n 1) has gone on by then, and would read the Enter as
// your answer to what it asks next. ponytail: one that takes a key and draws nothing for KEY_MS gets the Enter all the same
const KEY_MS = 250
export async function plainAnswer(t: Tab, s: Session, n: number) {
  const { question } = s.plainAsk()!, word = shellKeys(s.plainAsk()!, n).trim()
  input(t.id, word)
  plainMoved(t, s, true)
  await new Promise(r => setTimeout(r, KEY_MS))
  await s.flushed()
  const bare = (x = '') => x.replace(/\s+/g, '')
  const line = bare(s.plainLine())
  if (!s.exited && sessions.get(t.id) === s && [question, question + word].some(x => line.endsWith(bare(x)))) input(t.id, '\r')
}
