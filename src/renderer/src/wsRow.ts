// U29/U30: a workspace as one row of a bulk Delete or Archive (the sidebar's ask, Laki AI's and a bot's card): its
// branch → base, project, PR state and its author (you, or a bot that made it), agents at work and tabs, artifacts,
// what it would lose (the daemon's counts: wsPeek); and its RmState, for the row's tone and the banner (text.ts
// rmVerdict, bulkRisk). Pure: the view and the counts in, a row out (rmFacts says the same for one, at length)
import { hasCap } from '../../shared/caps'
import { WS_TRASH_DAYS, type View, type WorkspaceView } from '../../shared/types'
import { wsName } from './appCtx'
import { ago, prState } from './Info'
import { prNo, rmVerdict, type RmState } from './text'
import type { AskChip, AskRow } from './ui'

export type Lose = { dirty?: number; ahead?: number; unpushed?: number; subs?: number; ignored?: number; op?: string; unseen?: boolean; kept?: boolean }
const n = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`

export function wsRiskRow(w: WorkspaceView, view: Pick<View, 'tabs' | 'workspaces' | 'projects' | 'settings' | 'caps' | 'api'>, archive: boolean, lose: Lose = {}): { row: AskRow; state: RmState } {
  const cs = w.codespace !== undefined
  const stops = archive && cs // a codespace archived: stopped, what's in it stays
  const trash = !archive && w.kind === 'worktree' && hasCap(view, 'ws.trash') ? (view.settings?.wsTrashDays ?? WS_TRASH_DAYS) : 0
  const kept = !!trash && !w.host && !cs // Deleted workspaces keeps its files that many days
  const tabs = view.tabs.filter(t => t.workspace === w.id && t.status !== 'exited')
  const busy = tabs.filter(t => t.kind === 'agent' && (t.status === 'running' || t.status === 'waiting')).length
  const kids = view.workspaces.filter(x => x.parent === w.id && !x.archived).length
  const keptArts = archive || view.settings?.keepStorage !== false
  const pr = w.pr
  const state: RmState = { archive, kept: (archive || kept) && !w.host && !cs, trash: kept ? trash : undefined, kids, cs: stops, worktree: w.kind === 'worktree', dirty: lose.dirty, subs: lose.subs, ignored: lose.ignored, op: lose.op, unseen: lose.unseen, saved: lose.kept, ahead: lose.ahead, unpushed: lose.unpushed, lost: !stops, pr, busy, artifacts: w.artifacts ?? 0, keptArts }
  const chips: AskChip[] = []
  if (pr) chips.push({ text: `${prNo(pr)} ${prState(pr)}${pr.author ? ` · ${pr.mine ? 'you' : pr.author}` : ''}`, pr: prState(pr) })
  if (w.fromBot) chips.push({ text: `by ${w.fromBot.name}` })
  if (lose.dirty) chips.push({ text: n(lose.dirty, 'uncommitted file'), tone: state.kept ? 'warn' : 'bad' })
  if (lose.unpushed) chips.push({ text: `${n(lose.unpushed, 'commit')} not pushed`, tone: 'warn' })
  if (lose.subs) chips.push({ text: `${n(lose.subs, 'submodule')} changed`, tone: 'bad' })
  if (lose.ignored) chips.push({ text: n(lose.ignored, 'ignored file'), tone: 'bad' })
  if (lose.op) chips.push({ text: `${lose.op} paused`, tone: 'bad' })
  if (lose.unseen && !stops) chips.push({ text: "couldn't be checked", tone: 'warn' })
  if (lose.kept) chips.push({ text: 'files Archive kept', tone: 'warn' })
  if (busy) chips.push({ text: `${n(busy, 'agent')} at work`, tone: 'warn' })
  else if (tabs.length) chips.push({ text: n(tabs.length, 'tab') })
  if (w.artifacts) chips.push({ text: n(w.artifacts, 'artifact'), tone: keptArts ? undefined : 'warn' })
  if (kids) chips.push({ text: `${n(kids, 'workspace')} on top`, tone: 'warn' })
  const p = view.projects.find(x => x.id === w.project)
  const row: AskRow = { id: w.id, name: wsName(w), sub: w.kind === 'worktree' ? `${w.branch} → ${w.base}` : undefined, project: p && { name: p.name, color: p.color }, tone: rmVerdict(state)?.tone, chips, ago: ago(w.touchedAt ?? w.created) }
  return { row, state }
}
