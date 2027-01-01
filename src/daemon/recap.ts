// F123: where a workspace stands when you come back to it after a day: what you asked last, what that turn did, what came
// since (its PR against how it was as you left, turns ended, commits its base gained). Facts on this Mac only: no gh, no
// model. Workspace.seen is written as a window leaves a workspace it had in front for LOOK ms
import { now as clock } from '../shared/clock.ts'
import type { PR, Recap, SeenPR, Workspace } from '../shared/types.ts'
import { changed, checks, type Conn, findWs, git, prs, rtOf, save, state } from './core.ts'
import { inRig } from './dir.ts'
import { hidden } from './phone.ts'
import { turnList } from './turns.ts'

const LOOK = () => (inRig() && Number(process.env.LAKI_LOOK_MS)) || 5000 // tests' knob
export const AWAY = 86400e3
type Look = { tab: string | null; focused: boolean; shown?: boolean; ws?: string | null }
const front = new WeakMap<Conn, { ws: string; at: number }>()
const prSeen = (pr?: PR): SeenPR | undefined => pr && { n: pr.number, state: pr.state, checks: pr.checks, ...(pr.review && { review: pr.review }) }
function mark(ws: Workspace, now: number) {
  const pr = prSeen(prs.get(ws.id)) ?? ws.seen?.pr // not read yet (a restart, no network): as it was, or it would say it opened since
  ws.seen = { at: now, ...(pr && { pr }) }
  save(), changed()
}
// a window's view as it changes (none: it closed). Only looked away from (another app in front): a recap that's due stays
// for when you're back, as a moment in the browser isn't having read it
export function looked(c: Conn, v?: Look, now = clock()) {
  const ws = v && (v.ws ?? state.tabs.find(t => t.id === v.tab)?.workspace) // null with a tab: an SSH host's (App.tsx wsHere); under a page: no tab either
  const here = v?.focused && v.shown !== false ? ws : undefined
  const was = front.get(c)
  if (was?.ws === here) return
  if (here) front.set(c, { ws: here, at: now })
  else front.delete(c)
  const left = was && now - was.at >= LOOK() ? state.workspaces.find(w => w.id === was.ws) : undefined
  const ago = left?.seen ? now - left.seen.at : undefined
  if (left && (ago === undefined || (ago > 60_000 && (ws !== left.id || ago < AWAY)))) mark(left, now) // written once a minute at most
}

// what its PR did since: then, as you left (none: it had none)
export function prSince(then: SeenPR | undefined, pr: PR | undefined): string[] {
  if (!pr) return []
  const no = `${pr.forge === 'gitlab' ? 'MR !' : 'PR #'}${pr.number}`
  const was = then?.n === pr.number ? then : undefined
  const by = (l?: string[]) => (l?.length ? ` by ${l.slice(0, 2).join(', ')}` : '')
  return [
    ...(pr.state !== (was?.state ?? '') ? [`${no} ${pr.state === 'OPEN' ? 'opened' : pr.state.toLowerCase()}`] : []),
    ...(pr.review !== was?.review && pr.review === 'APPROVED' ? [`Approved${by(pr.approved)}`] : pr.review !== was?.review && pr.review === 'CHANGES_REQUESTED' ? [`Changes asked for${by(pr.changes)}`] : []),
    ...(pr.state === 'OPEN' && pr.checks !== (was?.checks ?? '') && (pr.checks === 'pass' || pr.checks === 'fail') ? [`Its checks ${pr.checks === 'pass' ? 'passed' : 'failed'}`] : []),
  ]
}

// null: nothing to say (looked at within a day, never yet, no turn kept, an agent asks). seen: read, by its ×, its button or
// your next message
export async function wsRecap(o: { ws: string; seen?: boolean }): Promise<Recap | null> {
  const ws = findWs(o.ws)
  if (hidden(ws)) throw new Error(`no workspace ${o.ws}`)
  if (o.seen === true) return mark(ws, clock()), null
  const { at, pr: then } = ws.seen ?? {}
  if (state.settings?.recap === false || ws.archived || at === undefined || clock() - at < AWAY) return null
  if (state.tabs.some(t => t.workspace === ws.id && rtOf(t.id).status === 'waiting')) return null
  const turns = turnList({ ws: ws.id }).filter(t => t.rewind === undefined) // a rewind of yours is kept as one too: nothing you asked
  const last = turns.at(-1)
  if (!last) return null
  const ended = turns.filter(t => t.ended > at).length
  const base = ws.host || !ws.base ? 0 : Number((await git(ws, '--no-optional-locks', 'rev-list', '--count', `--since=@${Math.floor(at / 1000)}`, `HEAD..${ws.base}`).catch(() => '')).trim()) || 0
  const check = (c => (c === 'passed' || c === 'failed' ? c : undefined))(checks.get(ws.id)?.status)
  const since = [
    ...prSince(then, prs.get(ws.id)),
    ...(ended ? [`${ended} turn${ended === 1 ? '' : 's'} ended`] : []),
    ...(base ? [`${ws.base!.replace(/^origin\//, '')} gained ${base} commit${base === 1 ? '' : 's'}`] : []),
  ].slice(0, 4)
  return { at, ...(last.prompt && { asked: last.prompt.slice(0, 160) }), did: { tab: last.tab, n: last.n, files: last.count, add: last.add, del: last.del, ...(check && { check }) }, since }
}
