// F29: tests that failed, then passed on the same files, in a Done check that runs them once more (verify.ts; the
// project's check.retryFlaky): counted by name on the project (Project.flakes, state.json) for FLAKE_DAYS; the
// FLAKE_ASK'th time Laki suggests a task to fix it (suggest.ts: a card, nothing starts without you), once. Their names
// are the runner's output: data in that prompt, never instructions
import { fenced, untrusted } from '../shared/fence.ts'
import type { FailedTest } from '../shared/testFails.ts'
import type { Flake, Workspace } from '../shared/types.ts'
import { changed, findProject, log, save, state } from './core.ts'
import { suggest } from './suggest.ts'

export const FLAKE_DAYS = 14
export const FLAKE_ASK = 3
const FLAKES_MAX = 50 // a project's: the ones seen last
const DAY = 86_400_000
const key = (t: { name: string; file?: string }) => `${t.file ?? ''}|${t.name.slice(0, 300)}` // as kept below

// the project's list with these seen now, and the ones to suggest a task for (marked asked: not again while they last)
export function flakeAdd(list: readonly Flake[] | undefined, tests: readonly FailedTest[], now: number): { list: Flake[]; ask: Flake[] } {
  const left = (list ?? []).map(f => ({ ...f, at: f.at.filter(t => now - t < FLAKE_DAYS * DAY) })).filter(f => f.at.length)
  const ask: Flake[] = []
  for (const t of tests) {
    let f = left.find(x => key(x) === key(t))
    if (!f) left.push((f = { name: t.name.slice(0, 300), ...(t.file && { file: t.file }), at: [] }))
    f.at.push(now)
    if (f.at.length >= FLAKE_ASK && !f.asked) (f.asked = true), ask.push(f)
  }
  return { list: left.sort((a, b) => b.at.at(-1)! - a.at.at(-1)!).slice(0, FLAKES_MAX), ask }
}

// its task to fix it, on a workspace of its project: a card, nothing starts (an open one for it: that same card, again)
const flakeSuggest = (ws: string, f: Flake) =>
  suggest({
    ws,
    title: `Fix a flaky test: ${f.name.replace(/\s+/g, ' ')}`,
    why: `It failed and then passed on the same files ${f.at.length} time${f.at.length === 1 ? '' : 's'} in ${FLAKE_DAYS} days`,
    prompt: `A test of this project is flaky: ${f.at.length} time${f.at.length === 1 ? '' : 's'} in ${FLAKE_DAYS} days it failed, then passed when Laki ran it again on the same files. Find why (timing, order, shared state, the clock, the network) and fix the cause: no skip, no retry, no longer wait in its place. Run it many times to be sure, then say what it was.\n\n${untrusted('The test, as its runner names it')}\n${fenced(`${f.name}${f.file ? `\n${f.file}` : ''}`)}`,
  })

export function flakySeen(ws: Workspace, tests: readonly FailedTest[]) {
  const p = state.projects.find(x => x.id === ws.project)
  if (!p) return
  const { list, ask } = flakeAdd(p.flakes, tests, Date.now())
  p.flakes = list
  save()
  for (const f of ask)
    try {
      flakeSuggest(ws.id, f)
    } catch (e) {
      log(`flaky test: not suggested: ${(e as Error).message}`) // you dismissed it here already
    }
}

// F33: Settings › Project › Done check's list: Clear (one, by its name and file) and Clear all, so a test fixed and seen
// flaky again counts from none; Fix task, the suggestion now, before its third time. The user's alone (gates.ts)
type FlakeIn = { project?: unknown; name?: unknown; file?: unknown }
const flakeOf = (p: FlakeIn) => (typeof p.name === 'string' ? { name: p.name, ...(typeof p.file === 'string' && p.file && { file: p.file }) } : undefined)
export const flakeDrop = (list: readonly Flake[] | undefined, t?: { name: string; file?: string }) => (t ? (list ?? []).filter(f => key(f) !== key(t)) : [])
export function flakeClear(p: FlakeIn) {
  const proj = findProject(String(p.project ?? ''))
  const left = flakeDrop(proj.flakes, flakeOf(p))
  proj.flakes = left.length ? left : undefined
  save()
  changed()
  return { left: left.length }
}
export function flakeSuggestNow(p: FlakeIn) {
  const proj = findProject(String(p.project ?? ''))
  const t = flakeOf(p)
  const f = t && proj.flakes?.find(x => key(x) === key(t))
  if (!f) throw new Error('no such flaky test in this project (cleared?)')
  const ws = state.workspaces.filter(w => w.project === proj.id && !w.archived).at(-1)
  if (!ws) throw new Error('no workspace in this project to suggest it in: start one first')
  const r = flakeSuggest(ws.id, f)
  f.asked = true // its third time suggests nothing more
  save()
  changed()
  return { ...r, ws: ws.id }
}
