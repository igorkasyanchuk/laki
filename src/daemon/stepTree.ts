// What a bot batch's step leaves for the next one on the same files (botBatch.ts, W57): its worktree as a commit no branch
// has, two of them merged, a workspace started from one. A module of its own: turns.ts, which does alike for a turn, can't
// load inside core's import cycle, where botBatch.ts is
import type { Workspace } from '../shared/types.ts'
import { g, treeOf } from './files.ts'

const ME = { GIT_AUTHOR_NAME: 'Laki', GIT_AUTHOR_EMAIL: 'laki@localhost', GIT_COMMITTER_NAME: 'Laki', GIT_COMMITTER_EMAIL: 'laki@localhost' } // as turns.ts'
// W57: a worktree as it is now (uncommitted and new files too), as a commit on top of its HEAD, its branch not moved: what a
// batch's next step on the same files starts from. ponytail: no ref keeps it: git's own two weeks before a prune
export async function treeCommit(ws: Workspace, msg: string): Promise<string> {
  const head = (await g(ws, ['rev-parse', '-q', '--verify', 'HEAD^{commit}'])).trim()
  return (await g(ws, ['commit-tree', '--no-gpg-sign', await treeOf(ws, false, [], true), '-p', head, '-m', msg], { ...process.env, ...ME })).trim()
}
// two of those that don't build on one another, merged into one more; a conflict throws with its files' names
export async function treeMerge(ws: Workspace, a: string, b: string): Promise<string> {
  const from = (await g(ws, ['merge-base', a, b])).trim()
  const tree = await g(ws, ['merge-tree', '--write-tree', '--name-only', '--no-messages', a, b]).catch((e: Error & { stdout?: string | Buffer }) => {
    const files = String(e.stdout ?? '').trim().split('\n').slice(1).filter(Boolean)
    throw files.length ? new Error(`the steps before it conflict in ${files.slice(0, 5).join(', ')}${files.length > 5 ? ` and ${files.length - 5} more` : ''}`) : e
  })
  return (await g(ws, ['commit-tree', '--no-gpg-sign', tree.trim(), '-p', from, '-m', msg2(a, b)], { ...process.env, ...ME })).trim()
}
const msg2 = (a: string, b: string) => `Laki: ${a.slice(0, 8)} and ${b.slice(0, 8)}`
// a workspace made from one of those (wsNew's base): HEAD on the commit below it, so its files are there, uncommitted; with
// its own base put back its diff and Ship are what they'd be had it made them itself (as turns.ts turnFork)
export const treeUnder = (ws: Workspace, at: string) => g(ws, ['reset', '-q', `${at}^`])
