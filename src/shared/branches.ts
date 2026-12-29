// F279: every session's branch at a glance (wsOverview: daemon/branchRows.ts), and an update of many: what each one would
// get (bulkDo) and the update itself, one wsUpdate a workspace, so each passes the gates a single one does. Shared by the
// window's card, laki branches and laki update --behind, and laki_branches and laki_update_branch
import { fenced } from './fence.ts'

export type BranchOnly = 'behind' | 'conflict' | 'dirty'
export type BranchRow = {
  ws: string
  name: string
  project: string
  branch?: string
  base?: string
  behind?: number
  ahead?: number
  dirty?: number // files not committed
  conflicts?: string[] // merging the base in would conflict in these (BRANCH_FILES at most, more past them)
  more?: number
  clean?: boolean // what git merge-tree says of it, when behind
  op?: string // a merge or rebase paused there
  pr?: { number: number; state: string; conflict?: true; behind?: true; checks?: string }
  tabs: { id: string; name: string; agent?: string; status: string; asleep?: true; me?: true /* who asks */ }[]
  artifacts?: { n: number; last?: string }
  active: number // its last work, ms
  says?: string // what couldn't be read: its fetch failed, it's on a host
  far?: true // not read at all
}
export type Overview = { rows: BranchRow[]; others?: number /* an agent's: live ones it may not read */ }
export const BRANCH_FILES = 20
export const branchIs = (r: BranchRow, only?: BranchOnly) => !only || (only === 'behind' ? !!r.behind : only === 'dirty' ? !!r.dirty : r.clean === false || !!r.pr?.conflict)

// what an update of many does with it: Laki's own merge, its agent asked (only where it conflicts), or left as it is
export function bulkDo(r: BranchRow): { do: 'merge' | 'ask' | 'skip'; why: string } {
  const at = (s: string) => r.tabs.find(t => t.agent && !t.me && t.status === s)
  const skip = (why: string) => ({ do: 'skip' as const, why })
  if (r.far) return skip(r.says ?? 'not read')
  if (!r.base) return skip('no base branch')
  if (r.says) return skip(r.says)
  if (!r.behind) return skip('up to date')
  if (r.op) return skip(`a ${r.op} is paused there`)
  if (at('running')) return skip(`${at('running')!.name} is at work`)
  if (at('waiting')) return skip(`${at('waiting')!.name} waits for your answer`)
  if (r.dirty) return skip(`${r.dirty} file${r.dirty === 1 ? '' : 's'} not committed`)
  if (r.clean !== false) return { do: 'merge', why: `git merge ${r.base}` }
  const n = (r.conflicts?.length ?? 0) + (r.more ?? 0)
  const why = `conflicts${n ? ` in ${n} file${n === 1 ? '' : 's'}` : ''}`
  return r.tabs.some(t => t.agent && t.status !== 'exited') ? { do: 'ask', why: `${why}: its agent is asked` } : skip(`${why}, and no agent there`)
}

export type Bulked = { ws: string; name: string; did: 'merged' | 'asked' | 'skipped' | 'failed'; why: string }
// one after another; a refusal is that row's own. saw: each as it's done
export async function bulkUpdate(call: (method: 'wsUpdate', params: { ws: string; bulk: true }) => Promise<unknown>, rows: BranchRow[], saw?: (r: Bulked) => void): Promise<Bulked[]> {
  const out: Bulked[] = []
  for (const r of rows) {
    const plan = bulkDo(r)
    const one = (did: Bulked['did'], why: string) => (out.push({ ws: r.ws, name: r.name, did, why }), saw?.(out.at(-1)!))
    if (plan.do === 'skip') one('skipped', plan.why)
    else
      await call('wsUpdate', { ws: r.ws, bulk: true }).then(
        did => ((x: { told?: boolean; asked?: string; already?: boolean; lock?: string[] }) => x.asked ? one('skipped', 'the user is asked first, on a card') : x.told ? one('asked', plan.why.replace(/: its agent is asked$/, '')) : x.already ? one('skipped', 'up to date') : one('merged', `${r.base}${x.lock ? ` · ${x.lock.slice(0, 3).join(', ')} changed: install the packages again` : ''}`))(did as object),
        e => one('failed', String((e as Error)?.message ?? e).split('\n')[0]),
      )
  }
  return out
}
const DID = { merged: 'merged', asked: 'agent asked', skipped: 'skipped', failed: 'not updated' }
export const bulkText = (l: Bulked[]) =>
  [...l.filter(x => x.why !== 'up to date').map(x => `${x.name} [${x.ws}]: ${DID[x.did]}: ${x.why}`), (n => (n ? `${n} up to date` : ''))(l.filter(x => x.why === 'up to date').length), l.some(x => x.did === 'merged') ? 'Nothing was pushed.' : ''].filter(Boolean).join('\n') || 'No workspaces.'

// a line a workspace. fence: for a model (a branch, a file or an artifact is named by others)
export function overviewText(o: Overview, fence?: boolean) {
  const f = (s: string) => (fence ? fenced(s) : s)
  const line = (r: BranchRow) => {
    const git = r.far ? [] : [r.behind ? `${r.behind} behind ${f(r.base!)}` : r.base ? 'up to date' : '', r.ahead ? `${r.ahead} ahead` : '', r.dirty ? `${r.dirty} not committed` : '', r.op ? `${r.op} paused` : '', r.clean === false ? `conflicts${r.conflicts?.length ? `: ${f(r.conflicts.slice(0, 5).join(', ') + ((r.more ?? 0) + r.conflicts.length > 5 ? '…' : ''))}` : ''}` : r.behind && r.clean ? 'merges cleanly' : '']
    const pr = r.pr ? `PR #${r.pr.number} ${r.pr.state.toLowerCase()}${r.pr.conflict ? ' conflicts' : ''}${r.pr.checks ? ` ${r.pr.checks}` : ''}` : ''
    const tabs = r.tabs.filter(t => t.agent).map(t => `${t.name} ${t.asleep ? 'asleep' : t.status}`).join(', ')
    return `${r.name} [${r.ws}]${r.branch ? ` ${f(r.branch)}` : ''}: ${[...git, pr, tabs, r.artifacts ? `${r.artifacts.n} artifact${r.artifacts.n === 1 ? '' : 's'}${r.artifacts.last ? ` (${f(r.artifacts.last)})` : ''}` : '', r.says ?? ''].filter(Boolean).join(' · ')}`
  }
  return [...o.rows.map(line), o.others ? `${o.others} more that aren't yours to read` : ''].filter(Boolean).join('\n') || 'No workspaces.'
}
