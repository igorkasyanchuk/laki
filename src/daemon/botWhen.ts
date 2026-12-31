// A188: a bot's check-in on a fact Laki reads itself (laki_bot_wake when; shared/botWhen.ts): set in Bot.wakes with its
// last time (at) and what it saw (seen). whenTick looks at each every EVERY, ROUND GitHub reads a tick at most for all
// bots, none while gh rests (pr.ts ghRests) or the bot is off; as it's so, or can't be any more, one line to the chat it
// was set in, and it's gone. Its time come first: one look more (whenLast), then so, not yet, or that Laki couldn't look.
// A346: looks that can't (gh signed out, a repo gone) for BLIND_MS on end: its bot is told once, till one can again
import { randomUUID } from 'node:crypto'
import { botIn } from '../shared/botLive.ts'
import { parseWhen, whenSays, type WakeWhen } from '../shared/botWhen.ts'
import { now } from '../shared/clock.ts'
import { type Bot, BOT_WAKES, type BotWakeAt, type Project } from '../shared/types.ts'
import { parseAt } from '../shared/when.ts'
import { botReport, botThreadOf, turnChat } from './bots.ts'
import { changed, firstLine, onGitHub, prOf, save, state } from './core.ts'
import { holds, releaseRepo, releasesOf } from './factLook.ts'
import { ghCard, ghRests } from './pr.ts'
import { runLook } from './runLook.ts'
import { hhmm } from './schedule.ts'
import { redact } from './share.ts'

const EVERY = 5 * 60_000
const ROUND = 20
const DAY = 86_400_000
const BLIND_MS = Number(process.env.LAKI_BOT_BLIND_MS) || 3_600_000 // tests' shorter
type Saw = { is?: true /* so, or never any more */; blind?: true /* it couldn't look: now says why */; now: string; title?: string /* an outsider's words */ }
const veiled = (p: Project) => !!state.settings?.recording && !!p.private
const its = (b: Bot) => state.projects.filter(p => botIn(b, p.id) && !veiled(p))
const inRepo = (p: Project, repo: string) => !p.host && [onGitHub(p.path), releasesOf(p.path)].some(r => r?.toLowerCase() === repo.toLowerCase())
// a repo this bot may not ask about
function repoNo(b: Bot, repo: string): string | undefined {
  if (state.projects.some(p => veiled(p) && inRepo(p, repo))) return `${repo} is hidden (Recording mode)`
  if (b.projects?.length && !its(b).some(p => inRepo(p, repo))) return `${repo} is in none of your projects`
}
const repoIn = (w: WakeWhen) => (w.kind === 'pr' || w.kind === 'issue' ? w.ref.split('/').slice(3, 5).join('/') : w.repo)
const ownPr = (w: WakeWhen) => (w.kind === 'pr' && state.settings?.bgRefresh !== false /* else nothing scans it */ ? state.workspaces.filter(x => !x.archived /* not scanned any more */).map(x => prOf(x.id)).find(p => p?.url.toLowerCase() === w.ref.toLowerCase()) : undefined) // the PR scan's: no gh call
const asksGh = (w: WakeWhen) => (w.kind === 'pr' ? !ownPr(w) : w.kind === 'issue' || w.kind === 'release')
const cant = (why: string): Saw => ({ blind: true, now: `can’t look: ${redact(why)}` })
const whyOf = (now: string) => now.replace(/^can’t look: /, '')
// what it saw, kept: a look that couldn't keeps since when, and the last fact before it
function seenAs(w: BotWakeAt, saw: Saw, t: number) {
  const was = w.seen
  if (!saw.blind) delete w.blindTold
  w.seen = { at: t, now: saw.now, ...(saw.blind && { blind: was?.blind ?? t, ...((k => k && { known: k })(was?.blind ? was.known : was && { at: was.at, now: was.now })) }) }
}
async function look(b: Bot, w: WakeWhen, t: number): Promise<Saw> {
  const repo = repoIn(w)
  const no = repo && repoNo(b, repo)
  if (no) return cant(no)
  if (w.kind === 'pr' || w.kind === 'issue') {
    const what = `${w.kind === 'pr' ? 'PR' : 'issue'} #${w.ref.split('/').pop()}`
    const c = ownPr(w) ?? (await ghCard({ url: w.ref }, true).catch((e: Error) => e))
    if (c instanceof Error) return cant(firstLine(c))
    const s = c.state.toLowerCase()
    if (s === 'open') return { now: `${what} is open` }
    return { is: true, now: s === 'merged' ? `${what} is merged` : w.is === 'merged' ? `${what} was closed without merging` : `${what} is closed`, title: c.title }
  }
  if (w.kind === 'run') { // A356: its own projects' only (the checkout it was started from)
    const r = runLook(w.ref)
    if (!r || !its(b).some(p => !p.host && (p.path === r.repo || state.workspaces.some(x => x.project === p.id && x.path === r.repo && !(state.settings?.recording && x.private))))) return cant('no release run of your projects is under way')
    w.ref = r.id
    return { ...(r.over && { is: true as const }), now: r.now }
  }
  const mine = its(b)
  const spaces = state.workspaces.filter(x => mine.some(p => p.id === x.project) && !(state.settings?.recording && x.private))
  const from = mine.find(p => (w.repo ? inRepo(p, w.repo) : onGitHub(p.path)))
  const f = await holds({ kind: w.kind, ref: w.ref }, spaces, async () => w.repo ?? releaseRepo(from, t), t, t, from)
  return f ? { ...(!f.holds && { is: true as const }), now: f.now } : cant(w.kind === 'check' ? `no workspace ${w.ref}` : 'GitHub didn’t answer (is gh signed in?)')
}
const line = (w: BotWakeAt, saw: Saw) => `${saw.now[0].toUpperCase()}${saw.now.slice(1)}${w.when!.kind === 'run' ? '' : `: you waited for ${whenSays(w.when!)}`}${w.note ? `. Your note: ${w.note}` : ''}${saw.title ? '. Its title:' : ''}`

export async function whenSet(b: Bot, o: { when: unknown; by?: unknown; note: string; chat?: string }) {
  const when = parseWhen(o.when)
  const repo = repoIn(when)
  const no = repo && repoNo(b, repo)
  if (no) throw new Error(`when: ${no}`)
  if (when.kind === 'release' && !when.repo && its(b).filter(p => onGitHub(p.path)).length !== 1) throw new Error('when: which repo? "release owner/repo 1.2.0 out"')
  if (when.kind === 'workspace' && !state.workspaces.some(w => (w.id === when.ref || w.name === when.ref) && !w.archived && its(b).some(p => p.id === w.project))) throw new Error(`when: no workspace ${when.ref} in your projects`)
  const said = String(o.by ?? '').trim()
  const by = !said ? now() + DAY : parseAt(/^\d+(\.\d+)? ?[a-z]+$/i.test(said) && !/[ap]m$/i.test(said) ? `in ${said}` : said, now())
  if (typeof by !== 'number') throw new Error(by.error)
  if (by <= now() || by > now() + 7 * DAY + 60_000) throw new Error('by: within 7 days')
  const thread = botThreadOf(turnChat(b.id, o.chat))
  const room = () => { if ((b.wakes?.length ?? 0) >= BOT_WAKES) throw new Error(`${BOT_WAKES} check-ins at most: cancel one first`) }
  room()
  const saw = await look(b, when, now())
  if (when.kind === 'run' && saw.blind) throw new Error(`when: ${whyOf(saw.now)}`)
  if (saw.is) return { already: saw.now, note: 'It is so now: nothing was set. Go on.' }
  room()
  const w: BotWakeAt = { id: randomUUID().slice(0, 8), at: by, note: o.note, ...(thread && { thread }), when }
  seenAs(w, saw, now())
  b.wakes = [...(b.wakes ?? []), w].sort((x, y) => x.at - y.at)
  save(), changed()
  return { wake: w, by: new Date(by).toISOString(), now: saw.now }
}
const looking = new Set<string>()
export function whenTick(t: number) {
  if (state.settings?.bots !== true) return
  let left = ROUND
  const due = (state.bots ?? []).filter(b => !b.off).flatMap(b => (b.wakes ?? []).filter(w => w.when && w.at > t && !looking.has(w.id) && (w.when.kind === 'run' /* a file here: every tick */ || t - (w.seen?.at ?? 0) >= EVERY)).map(w => ({ b, w })))
  for (const { b, w } of due.sort((x, y) => (x.w.seen?.at ?? 0) - (y.w.seen?.at ?? 0))) {
    if (asksGh(w.when!) && (ghRests() || left-- <= 0)) continue
    looking.add(w.id)
    void looked(b, w, t)
      .then(saw => {
        if (!b.wakes?.includes(w)) return // cancelled, or its time came meanwhile
        if (w.when!.kind === 'run' && !saw.is && !saw.blind && saw.now !== (w.seen?.blind ? w.seen.known?.now : w.seen?.now) && !botReport(b.id, line(w, saw), undefined, w.thread)) return // A356: each stage once; its bot off meanwhile: on, then
        seenAs(w, saw, t)
        if (saw.is && botReport(b.id, line(w, saw), saw.title, w.thread)) dropWake(b, w)
        else if (w.seen!.blind && t - w.seen!.blind >= BLIND_MS && !w.blindTold && botReport(b.id, `Laki can’t look since ${hhmm(w.seen!.blind)}: ${whyOf(saw.now)}. You wait for ${whenSays(w.when!)}; it goes on looking until ${new Date(w.at).toISOString()}`, undefined, w.thread)) w.blindTold = true
        save(), changed()
      })
      .finally(() => looking.delete(w.id))
  }
}
const looked = (b: Bot, w: BotWakeAt, t: number) => look(b, w.when!, t).catch((e: Error) => cant(firstLine(e)))
const dropWake = (b: Bot, w: BotWakeAt) => {
  b.wakes = b.wakes!.filter(x => x !== w)
  if (!b.wakes.length) delete b.wakes
}
// its time came first (botsTick): one look more, out of the round's count, before its bot hears not yet. While gh rests
// there's none: what was seen last, and that Laki couldn't look. One under way (this one, or whenTick's): the next tick's
export function whenLast(b: Bot, w: BotWakeAt, t: number) {
  if (looking.has(w.id)) return
  looking.add(w.id)
  void (asksGh(w.when!) && ghRests() ? Promise.resolve(cant('Laki rests its GitHub reads now')) : looked(b, w, t))
    .then(saw => {
      if (!b.wakes?.includes(w)) return // cancelled meanwhile
      seenAs(w, saw, t)
      if (botReport(b.id, saw.is ? line(w, saw) : whenOver(w), saw.title, w.thread)) dropWake(b, w)
      save(), changed()
    })
    .finally(() => looking.delete(w.id))
}
const whenOver = (w: BotWakeAt) => {
  const s = w.seen!
  const note = w.note ? `. Your note: ${w.note}` : ''
  if (!s.blind) return `Not yet: you waited for ${whenSays(w.when!)}, and ${s.now} (looked at ${hhmm(s.at)})${note}`
  return `Laki couldn’t look at its deadline (${whyOf(s.now)}): you waited for ${whenSays(w.when!)}${s.known ? `. Last seen, at ${hhmm(s.known.at)}: ${s.known.now}` : ''}${note}`
}
