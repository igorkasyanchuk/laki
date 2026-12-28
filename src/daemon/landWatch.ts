// F174: a PR Laki merged (its button, Merge when green, the merge queue) is watched on its base: the merge commit's checks.
// Red where the commit before it was green: one card in Needs you and one notice, with Revert (a new PR), Fix forward (a
// workspace off the newest base with the log) and Not this one, each the user's click alone. Red there before it: not this
// PR's, nothing said, so a later merge into a red base makes no second card; not known there (cancelled, never run): nothing said. The base green again: gone by itself. Kept in
// state.landed (LANDED_MAX, a day), a restart loses none. GitHub only; quiet while gh is at its limit (ghRests)
import { randomUUID } from 'node:crypto'
import type { Landed, LandRed, PR, Project, Workspace } from '../shared/types.ts'
import { isAgent, prAllows } from '../shared/types.ts'
import { alertShow } from './alerts.ts'
import { checkRuns } from './baseCi.ts'
import { agentOf, changed, exec, log, presetNamed, save, state, wsNew } from './core.ts'
import { phoneNote } from './phone.ts'
import { ciLogs, ghRests, landHook, prRevert } from './pr.ts'
import { register } from './ticks.ts'

const EVERY = Number(process.env.LAKI_LAND_MS) || 60_000
const LANDED_MAX = 20
const DAY = 86_400_000
const PENDING = 2 * 3600_000 // checks that never end: given up on
const SETTLE = 10 * 60_000 // green this long after the merge: a job that needs another, or an app's check, is made late
const BACK = 20 // commits with no check of theirs looked past
const projectOf = (x: Landed) => state.projects.find(p => p.id === x.project && !p.archived && !p.host)
// Recording mode: a private project's, or a private workspace's PR
const veiled = (x: Landed) => !!state.settings?.recording && (!!projectOf(x)?.private || !!state.workspaces.find(w => w.id === x.ws)?.private)
const drop = (x: Landed) => void ((state.landed = state.landed?.filter(y => y !== x)), state.landed?.length || delete state.landed, save(), changed())

// pr.ts merge: merged, or handed to GitHub's queue
const merged = (ws: Workspace, pr: PR) => {
  const u = new URL(pr.url)
  if (!pr.base || !/\/pull\/\d+/.test(u.pathname) || ws.host) return
  const agent = state.tabs.find(t => t.id === agentOf(ws)?.id)
  const x: Landed = { id: randomUUID().slice(0, 8), project: ws.project, base: pr.base, pr: pr.number, url: pr.url, title: pr.title ?? '', ws: ws.id, ...((agent?.profile ?? agent?.preset) && { preset: agent?.profile ?? agent?.preset }), at: Date.now() }
  state.landed = [...(state.landed ?? []).filter(y => y.url !== pr.url), x].slice(-LANDED_MAX)
  save()
}

let busy = false
export async function landTick(now = Date.now()) {
  if (busy || !state.landed?.length || ghRests(now)) return
  busy = true
  try {
    for (const x of [...state.landed]) {
      if (now - x.at > DAY || !projectOf(x)) drop(x)
      else await look(x, now).catch(e => log(`${x.url} on ${x.base}: ${(e as Error).message.split('\n')[0]}`))
    }
  } finally {
    busy = false
  }
}
async function look(x: Landed, now: number) {
  const at = projectOf(x)!
  const u = new URL(x.url)
  const repo = u.pathname.split('/').slice(1, 3).join('/')
  const parentOf = async (sha: string) => (s => (/^[0-9a-f]{7,64}$/.test(s) ? s : undefined))((await exec(at, 'gh', ['api', `repos/${repo}/commits/${sha}`, '--hostname', u.host, '--jq', '.parents[0].sha'], { timeout: 20_000 })).stdout.trim())
  if (!x.sha) {
    const j = JSON.parse((await exec(at, 'gh', ['pr', 'view', '--json', 'state,mergeCommit', '--', x.url], { timeout: 20_000 })).stdout) as { state?: string; mergeCommit?: { oid?: string } | null }
    if (j.state === 'CLOSED') return drop(x)
    if (j.state !== 'MERGED' || !j.mergeCommit?.oid) return // still in GitHub's queue
    const prev = await parentOf(j.mergeCommit.oid)
    if (!prev) return drop(x)
    Object.assign(x, { sha: j.mergeCommit.oid, prev, merged: now })
    save()
  }
  const runs = (sha: string) => checkRuns(at, u.host, repo, sha)
  if (x.red) {
    // the newest of the base (the merge's own, run again, too): those checks pass there, or the base has other ones now
    const head = await runs(x.base)
    if (!head.pending.some(n => x.red!.includes(n)) && !x.red.some(n => head.failed.includes(n)) && x.red.some(n => head.passed.includes(n))) {
      if (head.sha !== x.sha) return drop(x)
      delete x.red // its own, run again: watched on, as one not through when the card came may fail yet
      delete x.links
      save(), changed()
    }
    return
  }
  const own = await runs(x.sha!)
  if (!own.failed.length) return now - x.merged! > (!own.pending.length && own.passed.length ? SETTLE : PENDING) ? drop(x) : undefined
  let before = await runs(x.prev!)
  // a rebase's own commits, and ones CI skips, have no check: the last one before them that has
  for (let n = 0; n < BACK && !before.sha; n++) {
    const up = await parentOf(x.prev!)
    if (!up) break
    before = await runs((x.prev = up))
  }
  if (own.failed.some(n => before.pending.includes(n)) && now - x.merged! < PENDING) return // the one before it isn't through yet
  const mine = own.failed.filter(n => before.passed.includes(n))
  if (!mine.length) return drop(x) // red there before it, or not known to have passed
  // one card a base: an earlier one still red has this one's too
  if (state.landed!.some(y => y !== x && y.red && y.base === x.base && new URL(y.url).pathname.split('/').slice(1, 3).join('/') === repo)) return drop(x)
  x.red = mine
  x.links = own.links
  save(), changed()
  const p = projectOf(x)!
  if (p.muted || veiled(x)) return
  const title = `${x.base} is red since #${x.pr}`
  void Promise.resolve(alertShow({ title, text: `${x.title ? `${x.title}: ` : ''}${mine.slice(0, 3).join(', ')} ${mine.length === 1 ? 'fails' : 'fail'} there and passed before it. Needs you has Revert and Fix forward.` }, 'notice', 'Laki')).catch(() => undefined) // its × is no answer
  phoneNote(`${title}: ${mine.slice(0, 3).join(', ')}`, 'the base went red')
}

// the view's: no muted project, none of a private one in Recording mode
export function landView(): LandRed[] | undefined {
  const l = (state.landed ?? []).flatMap(x => {
    const p = projectOf(x)
    if (!x.red || !p || p.muted || veiled(x)) return []
    return [{ id: x.id, project: x.project, base: x.base, pr: x.pr, url: x.url, title: x.title, red: x.red, at: x.merged ?? x.at, ...(x.revert && { revert: x.revert }), ...(prAllows(p.config, 'revert') && !x.revert && { may: true as const }) }]
  })
  return l.length ? l : undefined
}
const acting = new Set<string>() // one at a time each: a second click (another window, a card drawn anew) makes no second PR or workspace
export async function landAct(p: { id?: unknown; do?: unknown }) {
  const x = state.landed?.find(y => y.id === p.id && y.red)
  const at = x && projectOf(x)
  if (!x || !at) throw new Error(`that one is over: ${x ? 'its project is gone' : 'the base is green again, or it was put away'}`)
  if (p.do === 'drop') return drop(x), {}
  if (acting.has(x.id)) throw new Error('already under way: a moment')
  acting.add(x.id)
  try {
    return await landDo(x, at, p.do)
  } finally {
    acting.delete(x.id)
  }
}
async function landDo(x: Landed, at: Project, what: unknown) {
  if (what === 'revert') {
    if (!prAllows(at.config, 'revert')) throw new Error("reverting PRs is off for this project: its Settings › Pull requests")
    if (x.revert) throw new Error(`its revert is open already: #${x.revert.number}`)
    const r = await prRevert(at, { number: x.pr, url: x.url, title: x.title, state: 'MERGED', checks: '' })
    x.revert = { number: r.pr.number, url: r.pr.url }
    save(), changed()
    return r
  }
  if (what !== 'fix') throw new Error('do: revert, fix or drop')
  const failing = x.red!.map(name => ({ name, link: x.links?.[name] }))
  const { text } = await ciLogs(at, failing)
  const preset = isAgent(x.preset) || presetNamed(x.preset) ? x.preset : undefined // its profile renamed or removed since: the default agent
  const ws = await wsNew({ project: x.project, base: x.base, name: `fix-${x.base}-after-${x.pr}`, preset, prompt: `${x.base} fails its checks since PR #${x.pr} (${x.url}) was merged as ${x.sha!.slice(0, 10)}; the commit before it, ${x.prev!.slice(0, 10)}, passed them. Find why and fix it here, on a branch off ${x.base}: a fix forward, not a revert. Look at the merge (git show ${x.sha!.slice(0, 10)}) and what landed just before it.\n${text}` })
  drop(x)
  return { ws: ws.id }
}
export const landApi = { landAct }
export const landWire = () => ((landHook.fn = merged), register('landTick', EVERY, () => landTick(), { idle: 'slow' }))
