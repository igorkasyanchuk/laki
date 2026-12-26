// R173: whether a scheduled run really began. Five minutes after it was handed over, and from facts alone (its tab, its
// queue, a turn that began after that, an end), never a model's words: delivered, queued (behind what), working, finished,
// skipped (its bot said why, by a tool: laki_bot_tasks skip) or lost. daemon/runCheck.ts keeps it. Pure: test/run-start.test.ts
export type StartIs = 'delivered' | 'queued' | 'working' | 'finished' | 'skipped' | 'lost'
export const SKIP_KINDS = ['release', 'pr', 'workspace', 'check', 'time'] as const
export type SkipOn = { kind: (typeof SKIP_KINDS)[number]; ref: string }
export type RunSkip = { why: string; on?: SkipOn; at: number; now?: string /* what Laki saw of it */; checked?: 'holds' | 'over' | 'unknown' }
export type RunStart = { sentAt: number; is: StartIs; beganAt?: number; why?: string; next?: number /* looked at again then */; skip?: RunSkip; again?: { at: number; why: string } /* its one second start */; told?: true }
export const START_CHECK = 5 * 60e3 // looked at then; what waits, again after twice that

// known: its agent tells Laki of its turns; there: its tab or bot is; queued: its message still waits; hold: what for
export type StartFacts = { there: boolean; known: boolean; queued?: boolean; hold?: string }
export function startOf(s: RunStart, ended: boolean, f: StartFacts, now: number, check = START_CHECK): Pick<RunStart, 'is' | 'why' | 'next'> {
  if (s.is === 'skipped') return { is: 'skipped', why: s.why }
  if (ended) return { is: 'finished' }
  const from = s.again?.at ?? s.sentAt
  if (s.beganAt !== undefined && s.beganAt >= from) return { is: 'working' }
  if (!f.there) return { is: 'lost', why: 'its tab was closed' }
  if (f.queued || f.hold) return { is: 'queued', why: f.hold ?? 'its message waits in the queue', next: now + 2 * check }
  if (now - from < check || s.is === 'queued') return { is: 'delivered', next: now < from || s.is === 'queued' ? now + check : from + check } // a clock set back, or what it waited for just over: five minutes from now
  return f.known ? { is: 'lost', why: 'no turn began' } : { is: 'delivered', why: 'its agent doesn’t tell Laki of its turns' }
}
// a bot's `on`: "release 1.2.0", "pr 26", "workspace fix-cart", "check fix-cart", "time 23:30"; anything else: not one Laki checks
export function skipOn(v: unknown): SkipOn | undefined {
  const m = /^(release|pr|workspace|check|time)[:\s]+(\S.{0,79})$/i.exec(typeof v === 'string' ? v.trim() : '')
  if (!m) return
  const kind = m[1].toLowerCase() as SkipOn['kind']
  const ref = kind === 'pr' ? (/^#?(\d{1,7})$/.exec(m[2])?.[1] ?? '') : kind === 'release' ? (/^v?(\d[\w.+-]{0,40})$/i.exec(m[2])?.[1] ?? '') : m[2].trim()
  return ref ? { kind, ref } : undefined
}
// when a time waited for is: an ISO one, or the clock's HH:MM next after the run said so
export function skipTime(ref: string, from: number): number | undefined {
  const hm = /^(\d{1,2}):(\d{2})$/.exec(ref)
  if (!hm) return (t => (Number.isFinite(t) ? t : undefined))(Date.parse(ref))
  if (+hm[1] > 23 || +hm[2] > 59) return
  const d = new Date(from)
  d.setHours(+hm[1], +hm[2], 0, 0)
  return d.getTime() < from ? d.setDate(d.getDate() + 1) : d.getTime()
}
// the steps (shared/botDoing.ts' keys) that leave nothing outside Laki or half done: only after these alone may a run that
// was skipped start again. One not here, or not in the list at all: it may have
const QUIET = ['look', 'wait', 'screen', 'diff', 'pr', 'prs', 'issues', 'git', 'search', 'files', 'tasks', 'tasksRead', 'remember', 'memory', 'notes', 'spec', 'usage', 'shot']
export const leftNothing = (keys: string[]) => keys.every(k => QUIET.includes(k))

const OF: Record<StartIs, string> = { delivered: 'sent, not started yet', queued: 'queued', working: 'working', finished: 'finished', skipped: 'skipped', lost: 'didn’t start' }
// a run's row, after what it did: how its start stands, while it's news
export function startSays(s: RunStart | undefined, running: boolean): string {
  if (!s) return ''
  const again = s.again && `started again once: ${s.again.why}`
  if (s.is === 'skipped') return [s.skip?.now, again].filter(Boolean).join(' · ')
  return [running && s.is !== 'finished' && `${OF[s.is]}${s.why ? `: ${s.why}` : ''}`, again].filter(Boolean).join(' · ')
}
