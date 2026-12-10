// The loop rail (TabBar.tsx LoopRail): where a worktree workspace is in Laki's loop, Agent → Check → Review → Ship → PR,
// each stage done, active (under way, or the next step), warn (it needs you) or pending, from what the view has
// already: its agent tabs' status, its Done check (verify.ts), its diff, its Since I reviewed mark and its PR. Pure
// (test/loopStage.test.ts). ponytail: Review reads the mark, not whether the diff moved since it (the view has no tree
// to compare); a merged PR makes the whole loop done
import { CHECK_TRIES } from './types.ts'
import type { CheckRun, PR, Stat, Status } from './types.ts'

export type StageId = 'agent' | 'check' | 'review' | 'ship' | 'pr'
export type StageState = 'done' | 'active' | 'warn' | 'pending'
export type Stage = { id: StageId; label: string; state: StageState; tip: string }
export type LoopIn = {
  agents: Status[] // its agent tabs' statuses
  check?: Pick<CheckRun, 'status' | 'review' | 'tries'>
  stat?: Pick<Stat, 'files' | 'dirty' | 'ahead'>
  reviewed?: { at: number }
  pr?: Pick<PR, 'number' | 'state' | 'checks' | 'review' | 'conflict' | 'draft'>
}

export const STAGES: { id: StageId; label: string }[] = [
  { id: 'agent', label: 'Agent' },
  { id: 'check', label: 'Check' },
  { id: 'review', label: 'Review' },
  { id: 'ship', label: 'Ship' },
  { id: 'pr', label: 'PR' },
]

export function loopStages(w: LoopIn): Stage[] {
  const files = w.stat?.files ?? 0
  const pr = w.pr
  const merged = pr?.state === 'MERGED'
  const working = w.agents.includes('running')
  const s = {} as Record<StageId, [StageState, string]>
  s.agent = w.agents.includes('waiting')
    ? ['warn', 'Its agent asks you something']
    : working
      ? ['active', 'Its agent is working']
      : files || pr
        ? ['done', 'Its agent is done']
        : w.agents.length
          ? ['pending', 'Its agent has changed nothing yet']
          : ['pending', 'No agent']
  const c = w.check
  s.check = !c
    ? ['pending', 'Not checked']
    : c.status === 'checking'
      ? ['active', 'Checking']
      : c.status === 'failed'
        ? ['warn', `The check failed: sent back to the agent (try ${c.tries} of ${CHECK_TRIES})`]
        : c.status === 'over'
          ? ['warn', `The check failed ${c.tries} times: over to you`]
          : c.review?.state === 'note'
            ? ['warn', `Checked: ${c.review.agent} has notes`]
            : ['done', 'Checked']
  s.review =
    pr?.review === 'CHANGES_REQUESTED'
      ? ['warn', 'Changes requested on the PR']
      : pr?.review === 'APPROVED'
        ? ['done', 'Approved']
        : w.reviewed
          ? ['done', 'You reviewed it']
          : files && !working
            ? ['active', `Ready to review: ${files} file${files === 1 ? '' : 's'}`]
            : ['pending', files ? 'Its agent is still working' : 'Nothing to review yet']
  const unshipped = (w.stat?.dirty ?? 0) > 0 || (w.stat?.ahead ?? 0) > 0
  s.ship = pr
    ? unshipped && pr.state === 'OPEN'
      ? ['active', 'Changes not on the PR yet: ship them']
      : ['done', 'Shipped']
    : files && !working
      ? ['active', 'Ready to ship: commit, push, open a PR']
      : ['pending', 'Not shipped']
  s.pr = !pr
    ? ['pending', 'No PR']
    : merged
      ? ['done', `PR #${pr.number} merged`]
      : pr.state === 'CLOSED'
        ? ['warn', `PR #${pr.number} closed`]
        : pr.conflict
          ? ['warn', `PR #${pr.number} has conflicts`]
          : pr.checks === 'fail'
            ? ['warn', `PR #${pr.number}: checks fail`]
            : pr.checks === 'pending'
              ? ['active', `PR #${pr.number}: checks running`]
              : ['active', `PR #${pr.number} open${pr.draft ? ' (draft)' : ''}`]
  return STAGES.map(({ id, label }) => {
    const [state, tip] = merged && s[id][0] !== 'warn' ? (['done', s[id][1]] as const) : s[id]
    return { id, label, state, tip }
  })
}
