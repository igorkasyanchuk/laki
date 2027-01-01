// R191: a workspace cut off while it was made (the Mac died, a kill -9 as git worktree add or its copies ran) isn't lost
// with its task: state.makingWs has it, prompt and all, from before the first git call until it's one of the workspaces or
// its failure was told. One the last daemon left is in the view (unfinished: Needs you's card) and said once at the start:
// Finish makes it again as it was asked (what was half made goes first), Remove takes that away and keeps the prompt in the
// history. Its id stays taken meanwhile. Nothing of a folder or branch that may be someone's work goes: only a worktree
// of its own on its own branch (wsArchive.ts leftThere), and the branch only when Laki made it and it has no commit.
// ponytail: a worktree on this Mac's repos only (an SSH host's, a cloud one's and a local folder's aren't noted), and
// Finish makes it alone: a race, a scheduled run's or a workflow's link isn't taken up (each says its own start was cut)
import type { MakingWs, View, Workspace } from '../shared/types.ts'
import { alertShow } from './alerts.ts'
import { changed, findProject, firstLine, git, log, type NewWs, promptKeep, save, saveNow, state, worktreeDo, wsNew } from './core.ts'
import { leftThere } from './wsArchive.ts'
import { toolsNew } from './wsTools.ts'

// what was asked of it, its limits too (its sandbox, cap, MCP servers, a fork's hold): Finish never makes one that may more.
// issued: its issue's text is in the prompt already
const KEEP = ['preset', 'cmd', 'prompt', 'vars', 'outside', 'model', 'effort', 'perm', 'fast', 'subagents', 'sandbox', 'cap', 'mcp', 'skillsOff', 'name', 'named', 'branch', 'pr', 'issue', 'issued', 'linked', 'guessed', 'snap', 'tip', 'fork', 'forkHeld', 'forkOf', 'noSetup', 'startAt'] as const
const now = new Map<object, string>() // what this daemon is making (the step log of its wsNew), finishing or removing (its row): its id
export function makingStart(key: object, m: Pick<MakingWs, 'id' | 'project' | 'path' | 'branch' | 'base' | 'madeBranch'>, o: NewWs) {
  const by = o.schedule ? 'a scheduled task' : o.flow ? 'a workflow' : o.agent ? 'an agent or a bot' : undefined
  const tools = { project: m.project } as Workspace
  toolsNew(tools, o) // as it would have them: its lead agent's too, which Finish doesn't know
  const kept = { ...Object.fromEntries(KEEP.flatMap(k => (o[k] === undefined ? [] : [[k, o[k]]]))), mcp: tools.mcp, skillsOff: tools.skillsOff }
  state.makingWs = [...(state.makingWs ?? []).filter(x => x.id !== m.id) /* the one Finish makes again */, { ...m, o: kept, ...(by && { by }), at: Date.now() }]
  now.set(key, m.id)
  saveNow() // on disk before git has anything
}
export function makingEnd(key: object) {
  const id = now.get(key)
  if (id === undefined) return
  now.delete(key)
  drop(id)
}
function drop(id: string) {
  state.makingWs = state.makingWs?.filter(m => m.id !== id)
  if (!state.makingWs?.length) delete state.makingWs
  save()
}
const left = () => (state.makingWs ?? []).filter(m => ![...now.values()].includes(m.id) && !state.workspaces.some(w => w.id === m.id))
export const makingHas = (id: string) => left().some(m => m.id === id)
export const makingView = (): View['unfinished'] => (l => (l.length ? l.map(m => ({ id: m.id, project: m.project, branch: m.branch, at: m.at, ...(m.by && { by: m.by }), ...(typeof m.o.prompt === 'string' && { prompt: m.o.prompt.slice(0, 300) }) })) : undefined))(left())
// main.ts, once the alerts are up
export function makingSaid() {
  for (const m of state.makingWs?.filter(x => state.workspaces.some(w => w.id === x.id)) ?? []) drop(m.id) // it was there already
  for (const m of left().filter(x => !(state.settings?.recording && state.projects.find(p => p.id === x.project)?.private)).slice(0, 3))
    void Promise.resolve(alertShow({ title: `${m.id} was cut off as it was made`, text: `Laki stopped meanwhile${m.by ? ` (it was for ${m.by})` : ''}. ${typeof m.o.prompt === 'string' ? `“${m.o.prompt.slice(0, 300)}”` : 'It had no prompt.'}`, choices: ['Finish it', 'Remove it', 'Later'] }, 'notice', 'Laki', undefined, ['Finish it', 'Remove it']))
      .then(a => (c => c === 'Finish it' || c === 'Remove it' ? makingDo({ id: m.id, do: c === 'Finish it' ? 'finish' : 'remove' }) : undefined)((a as { choice?: string }).choice))
      .catch(e => log(`${m.id}, cut off as it was made: ${firstLine(e)}`))
}
// what of it is there: gone, or why not (the folder is left then)
async function undo(m: MakingWs) {
  const p = findProject(m.project)
  const was = await leftThere(p, { id: m.id, project: m.project, path: m.path, branch: m.branch, base: m.base, kind: 'worktree', port: 0, created: m.at }, 'remove')
  if (!was) await git(p, 'worktree', 'unlock', m.path).catch(() => {}) // its folder gone: git's own lock from when it was cut would keep its record, and its branch
  await worktreeDo(p, () => git(p, 'worktree', was ? 'remove' : 'prune', ...(was ? ['--force', '--force', m.path] : []))) // twice: one cut short is still locked
  if (m.madeBranch && (await git(p, 'rev-list', '--count', `${m.base}..refs/heads/${m.branch}`).catch(() => '')).trim() === '0') await git(p, 'branch', '-D', m.branch).catch(e => log(`${m.id}: its branch stays: ${firstLine(e)}`))
}
export async function makingDo(o: { id?: unknown; do?: unknown }): Promise<{ id?: string }> {
  const m = left().find(x => x.id === o.id)
  if (!m) throw new Error(`${String(o.id)} isn't waiting to be finished`)
  if (o.do !== 'finish' && o.do !== 'remove') throw new Error('do: finish or remove')
  now.set(m, m.id) // a second click, or the notice's, finds none
  try {
    await undo(m)
    const made = o.do === 'finish' ? await wsNew({ ...(m.o as Partial<NewWs>), ...(Number(m.o.startAt) < Date.now() && { startAt: undefined }) /* its time has passed: now */, project: m.project, ...(!m.o.pr && { base: m.base }), ...(!m.o.name && { name: m.id }) }) : undefined
    drop(m.id)
    if (!made) promptKeep(m.o.prompt, { project: m.project })
    return made ? { id: made.id } : {}
  } catch (e) {
    if (!state.makingWs?.includes(m)) (state.makingWs ??= []).push(m), save() // not made again (makingEnd took its row): it still waits, prompt and all
    throw e
  } finally {
    now.delete(m)
    changed()
  }
}
