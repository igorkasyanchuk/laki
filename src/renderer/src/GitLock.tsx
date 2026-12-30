// F280: a git command that failed on a lock file: whose it is, or that it's left over, in plain words, with Remove lock and
// try again (yours alone; the daemon looks at it again before it goes). Loaded as one comes up
import { type GitLock, lockIn } from '../../shared/gitLocked'
import { api } from './api'
import { ago } from './Info'
import { choose } from './ui'

// true: try what failed again. undefined: no lock of that workspace's there now: git's own words, as ever
export async function lockAsk(ws: string, said: string): Promise<boolean | undefined> {
  const l = await api.call<GitLock | null>('gitLock', { ws, said }).catch(() => null)
  if (!l) return undefined
  const facts = [{ label: 'Lock', icon: 'lock' as const, value: l.path }, { label: 'Git says', icon: 'terminal' as const, value: said.split('\n').find(x => lockIn(x)) ?? said }]
  if (!l.stale) {
    const why = l.holder ? `${l.holder.cmd.split(' ').slice(0, 4).join(' ')} (pid ${l.holder.pid}) is at work in this repository and holds the lock. Let it finish, then try again.` : 'The lock was made less than a minute ago, so git may be at work. Wait a moment, then try again.'
    return (await choose('Git is busy here', why, [{ label: 'Close' }, { label: 'Try again', primary: true }], undefined, undefined, facts)) === 1
  }
  if ((await choose('A lock git left behind', `A git command stopped halfway (${ago(l.at)}) and left its lock file. No git runs in this repository now, so nothing uses it. Remove it and try again?`, [{ label: 'Cancel' }, { label: 'Remove lock and try again', primary: true }], undefined, undefined, facts)) !== 1) return false
  await api.call('gitUnlock', { ws, said })
  return true
}
