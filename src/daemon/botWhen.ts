// A188: a bot's check-in on a fact Laki reads itself (laki_bot_wake when; shared/botWhen.ts): set in Bot.wakes with its
// last time (at) and what it saw (seen). whenTick looks at each every EVERY, ROUND GitHub reads a tick at most for all
// bots, none while gh rests (pr.ts ghRests) or the bot is off; as it's so, or can't be any more, one line to the chat it
// was set in, and it's gone. Its time come first: botsTick's own line says not yet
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

const EVERY = 5 * 60_000
const ROUND = 20
const DAY = 86_400_000
type Saw = { is?: true /* so, or never any more */; now: string; title?: string /* an outsider's words */ }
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
async function look(b: Bot, w: WakeWhen, t: number): Promise<Saw> {
  const repo = repoIn(w)
  const no = repo && repoNo(b, repo)
  if (no) return { now: `can’t look: ${no}` }
  if (w.kind === 'pr' || w.kind === 'issue') {
    const what = `${w.kind === 'pr' ? 'PR' : 'issue'} #${w.ref.split('/').pop()}`
    const c = ownPr(w) ?? (await ghCard({ url: w.ref }, true).catch((e: Error) => e))
    if (c instanceof Error) return { now: `can’t look: ${firstLine(c)}` }
    const s = c.state.toLowerCase()
    if (s === 'open') return { now: `${what} is open` }
    return { is: true, now: s === 'merged' ? `${what} is merged` : w.is === 'merged' ? `${what} was closed without merging` : `${what} is closed`, title: c.title }
  }
  const mine = its(b)
  const spaces = state.workspaces.filter(x => mine.some(p => p.id === x.project) && !(state.settings?.recording && x.private))
  const from = mine.find(p => (w.repo ? inRepo(p, w.repo) : onGitHub(p.path)))
  const f = await holds({ kind: w.kind, ref: w.ref }, spaces, async () => w.repo ?? releaseRepo(from, t), t, t, from)
  return f ? { ...(!f.holds && { is: true as const }), now: f.now } : { now: w.kind === 'check' ? `can’t look: no workspace ${w.ref}` : 'can’t look: GitHub didn’t answer (is gh signed in?)' }
}
const line = (w: BotWakeAt, saw: Saw) => `${saw.now[0].toUpperCase()}${saw.now.slice(1)}: you waited for ${whenSays(w.when!)}${w.note ? `. Your note: ${w.note}` : ''}${saw.title ? '. Its title:' : ''}`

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
  if (saw.is) return { already: saw.now, note: 'It is so now: nothing was set. Go on.' }
  room()
  const w: BotWakeAt = { id: randomUUID().slice(0, 8), at: by, note: o.note, ...(thread && { thread }), when, seen: { at: now(), now: saw.now } }
  b.wakes = [...(b.wakes ?? []), w].sort((x, y) => x.at - y.at)
  save(), changed()
  return { wake: w, by: new Date(by).toISOString(), now: saw.now }
}
const looking = new Set<string>()
export function whenTick(t: number) {
  if (state.settings?.bots !== true) return
  let left = ROUND
  const due = (state.bots ?? []).filter(b => !b.off).flatMap(b => (b.wakes ?? []).filter(w => w.when && w.at > t && !looking.has(w.id) && t - (w.seen?.at ?? 0) >= EVERY).map(w => ({ b, w })))
  for (const { b, w } of due.sort((x, y) => (x.w.seen?.at ?? 0) - (y.w.seen?.at ?? 0))) {
    if (asksGh(w.when!) && (ghRests() || left-- <= 0)) continue
    looking.add(w.id)
    void look(b, w.when!, t)
      .then(saw => {
        if (!b.wakes?.includes(w)) return // cancelled, or its time came meanwhile
        w.seen = { at: t, now: saw.now }
        if (saw.is && botReport(b.id, line(w, saw), saw.title, w.thread)) b.wakes = b.wakes.filter(x => x !== w)
        if (!b.wakes.length) delete b.wakes
        save(), changed()
      }, (e: Error) => void (w.seen = { at: t, now: `can’t look: ${firstLine(e)}` }))
      .finally(() => looking.delete(w.id))
  }
}
// its time came first (botsTick)
export const whenOver = (w: BotWakeAt) => `Not yet: you waited for ${whenSays(w.when!)}, and ${w.seen?.now ?? 'Laki hasn’t looked'}${w.note ? `. Your note: ${w.note}` : ''}`
