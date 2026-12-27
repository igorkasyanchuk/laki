// F100: a workspace's open PR whose branch on GitHub has commits its worktree hasn't (another person's push, a bot's fix, a
// suggestion committed there, your other Mac): said in the view (remoteAhead), and pulled in as you ask (pullIn, wsUpdate
// how: 'pull'): a fast-forward, a clean merge, else its agent is asked. Never a rebase, never a push. Only a branch of its
// own: not a fork's PR, a linked one, an SSH host's. In memory: the next scan says it again
import type { PR, Workspace, WorkspaceView } from '../shared/types.ts'
import { changed, exec, git, prs, wsLog } from './core.ts'
import { gitGuard, SAFE_GIT } from './gitFence.ts'
import { scanStats } from './files.ts'
import { atWork, noneOpen, putBack, tellAgent } from './pr.ts'

export type RemoteAhead = NonNullable<WorkspaceView['remoteAhead']>
const ahead = new Map<string, RemoteAhead>()
const fetched = new Map<string, string>() // the head asked of the remote last: once each, one that failed (no network) again FETCH_AGAIN later
const FETCH_AGAIN = Number(process.env.LAKI_PULL_AGAIN_MS) || 10 * 60_000 // the env: tests'
// only while its PR is the one it was read from: a branch switched, a PR detached or gone leaves none of the old one's to pull
export const aheadOf = (ws: string) => (a => (a && prs.get(ws)?.head === a.head ? a : undefined))(ahead.get(ws))
const put = (ws: Workspace, a?: RemoteAhead) => {
  if (JSON.stringify(ahead.get(ws.id)) === JSON.stringify(a)) return
  a ? ahead.set(ws.id, a) : ahead.delete(ws.id)
  changed()
}
const own = (ws: Workspace, pr: PR) => pr.state === 'OPEN' && !!pr.head && /^[0-9a-f]{40}$/.test(pr.head) && !pr.cross && !ws.prLinked && !ws.host && !ws.archived && ws.kind === 'worktree' && !!ws.branch
// after a scan (pr.ts scanOne)
export async function prAhead(ws: Workspace, pr: PR) {
  if (!own(ws, pr)) return put(ws)
  const g = (...a: string[]) => git(ws, '--no-optional-locks', ...a)
  const has = (sha: string) => exec(ws, 'git', ['--no-optional-locks', 'merge-base', '--is-ancestor', sha, 'HEAD']).then(() => true, e => ((e as { code?: unknown }).code === 1 ? false : undefined)) // undefined: not here
  const head = pr.head!
  const here = await g('rev-parse', 'HEAD')
  if (here === head) return put(ws)
  let is = await has(head)
  if (is === undefined && fetched.get(ws.id) !== head) {
    fetched.set(ws.id, head)
    // the PR's own ref: no branch of yours moved, no tag
    await git(ws, ...SAFE_GIT, 'fetch', '--no-tags', 'origin', pr.url.includes('/merge_requests/') ? `refs/merge-requests/${pr.number}/head` : `refs/pull/${pr.number}/head`).catch(e => (wsLog(ws, `PR #${pr.number}: its newer commits not fetched: ${String((e as { stderr?: string }).stderr || (e as Error).message).trim().split('\n')[0]}`), setTimeout(() => fetched.delete(ws.id), FETCH_AGAIN).unref()))
    is = await has(head)
  }
  if (is !== false) return put(ws) // it has them, or they couldn't be read
  // one that was this branch's own (rebased or amended here since, not pushed yet): nothing of anyone else's
  if ((await g('rev-list', '--walk-reflogs', ws.branch!, '--').catch(() => '')).split('\n').includes(head)) return put(ws)
  const n = Number(await g('rev-list', '--count', '--right-only', '--cherry-pick', `HEAD...${head}`))
  if (!n) return put(ws)
  const [by, subject] = (await g('log', '-1', '--format=%an%x00%s', head)).split('\0')
  if ((await g('rev-parse', 'HEAD')) !== here) return // pulled (or committed) meanwhile: what was read is old, the next scan looks again
  put(ws, { n, by: by.slice(0, 80), subject: subject.slice(0, 200), head })
}

// wsUpdate how: 'pull'
export async function pullIn(ws: Workspace, from?: string) {
  const a = aheadOf(ws.id)
  if (!a) throw new Error(`${ws.name ?? ws.id} has every commit of its PR's branch`)
  gitGuard(ws, 'updated')
  noneOpen(ws, 'pull')
  atWork(ws, 'pull', from)
  const said = `${a.n} commit${a.n === 1 ? '' : 's'} from its PR's branch`
  const stop = (e: unknown) => new Error(`pulling ${said}: ${String((e as { stderr?: string }).stderr || (e as Error).message).trim().split('\n')[0]}`)
  const done = (how: string) => (put(ws), wsLog(ws, `pull: ${said}, ${how}`), void scanStats(ws.id), { pulled: a.n })
  if (await exec(ws, 'git', ['merge-base', '--is-ancestor', 'HEAD', a.head]).then(() => true, () => false)) {
    await git(ws, ...SAFE_GIT, 'merge', '--ff-only', a.head).catch(e => { throw stop(e) })
    return done('a fast-forward')
  }
  const clean = await exec(ws, 'git', ['--no-optional-locks', 'merge-tree', '--write-tree', 'HEAD', a.head]).then(() => true, e => (e as { code?: unknown }).code !== 1)
  if (!clean) return { told: true as const, ...tellAgent(ws, `This workspace's branch on GitHub (${ws.branch}) has ${a.n} commit${a.n === 1 ? '' : 's'} you don't have, and merging them in conflicts. Merge them in (git merge ${a.head}; no rebase, no force push), resolve the conflicts keeping what both sides meant, run the tests, and commit. Don't push.`) }
  await git(ws, ...SAFE_GIT, 'merge', '--no-edit', '-m', `Merge ${ws.branch}'s newer commits`, a.head).catch(async e => {
    await putBack(ws, 'merge', e)
    throw stop(e)
  })
  return done('merged')
}
