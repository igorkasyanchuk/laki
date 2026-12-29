// F84: `laki next`: each workspace's next step (shared/nextStep.ts, the window's own) that waits for the user, in one
// list: asks, then what broke, then what moves on; the longest waiting first in each. Not one Laki is busy with, nor of a
// workspace archived, muted, Waiting on… something, hidden, or private in Recording mode: as Needs you leaves them out.
// A127: with them a bot that asks you, a workflow's run that waits for your pick and a window that waits for your answer,
// as Needs you and its count have them (nextStep.ts flowWaits, popupWaits), among the asks
import { oneLine } from '../shared/fence.ts'
import { flowWaits, heard, hiddenNow, nextStep, popupWaits, stackAbove, type Step, type StepId } from '../shared/nextStep.ts'
import { prAllows, veiled, type View } from '../shared/types.ts'

type Other = { kind: 'bot' | 'run' | 'popup'; id: string; ws?: string; name: string; project?: string; step: { label: string; tip?: string; tone: 'ask' | 'go' }; since?: number }
export type NextRow = { kind?: 'ws'; ws: string; name: string; project: string; step: Step; since?: number } | Other
const RANK = { ask: 0, bad: 1, go: 2 }
export function nextRows(v0: View, project?: string, now = Date.now()): NextRow[] {
  const v = veiled(v0)
  const other = (id?: string) => project !== undefined && ((p?: { id: string; name?: string }) => !p || (project !== p.id && project.toLowerCase() !== p.name?.toLowerCase()))(v.projects.find(x => x.id === id))
  const of = (ws?: string) => v.workspaces.find(w => w.id === ws)
  const pick = (kind: 'run' | 'popup', x: { id: string; ws?: string; project?: string; at?: number }, name: string, label: string, tip?: string): Other[] => {
    const p = v.projects.find(y => y.id === (of(x.ws)?.project ?? x.project))
    return other(p?.id) ? [] : [{ kind, id: x.id, ...(x.ws && { ws: x.ws }), name, ...(p && { project: p.name ?? p.id }), step: { label, ...(tip && { tip }), tone: 'ask' }, ...(x.at && { since: x.at }) }]
  }
  const waits: NextRow[] = [
    ...(project === undefined ? (v.bots ?? []) : []).flatMap((b): Other[] => (b.state === 'asks' ? [{ kind: 'bot', id: b.id, name: b.name, step: { label: 'asks', tip: b.ask?.text ?? b.last, tone: 'ask' }, ...(b.at && { since: b.at }) }] : [])),
    ...flowWaits(v).flatMap(r => pick('run', r, r.name, 'waits', r.wait && 'question' in r.wait ? r.wait.question : undefined)),
    ...popupWaits(v).flatMap(p => pick('popup', p, p.title, `${p.pick || !p.choices ? 'a form' : 'a question'} from ${p.name}`)),
  ]
  // A196: a bot's tasks stuck: after what really asks
  const stuck: NextRow[] = (project === undefined ? (v.bots ?? []) : []).flatMap((b): Other[] => (b.stuck ? [{ kind: 'bot', id: b.id, name: b.name, step: { label: b.stuck.length > 1 ? `${b.stuck.length} tasks are stuck` : 'a task is stuck', tip: b.stuck.map(x => x.text).join('; '), tone: 'go' }, since: b.stuck[0].since }] : []))
  const at = v.workspaces.flatMap((w): NextRow[] => {
    const p = v.projects.find(x => x.id === w.project)
    if (other(w.project)) return []
    const tabs = v.tabs.filter(t => t.workspace === w.id)
    if (!heard(w) || hiddenNow(w, tabs.some(t => t.status === 'waiting'), now)) return []
    const step = nextStep(w, tabs, { merge: prAllows(p?.config, 'merge'), git: p?.git !== false, above: w.parentMerged ? stackAbove(w, v.workspaces) : 0 })
    if (!step || step.busy || !step.tone) return []
    const since = tabs.find(t => t.id === step.tab)?.needAt ?? (step.id === 'setup' ? w.setupFail?.at : w.pr?.updated ? Date.parse(w.pr.updated) || undefined : undefined) // a PR's: its last change
    return [{ kind: 'ws', ws: w.id, name: w.name ?? w.id, project: p?.name ?? w.project, step, ...(since && { since }) }]
  })
  return [...waits, ...at, ...stuck].sort((a, b) => RANK[a.step.tone!] - RANK[b.step.tone!] || (a.since ?? now) - (b.since ?? now))
}

// the command that does it, where there's one; the rest is the app's
const DOES: Partial<Record<StepId, (ws: string, step: Step) => string>> = {
  continue: (ws, s) => `laki send ${s.tab ?? ws} continue`, // the tab that stopped: a workspace's is its first agent
  setup: ws => `laki run ${ws} setup`,
  restack: (ws, s) => `laki restack ${ws}${s.stack ? ' --all' : ''}`,
  archive: ws => `laki archive ${ws}`,
  look: ws => `laki diff ${ws}`,
  ship: ws => `laki ship ${ws} -m "…"`,
}
const MARK = { ask: '◆', bad: '✗', go: '›' }
// width: the terminal's, a row's line cut to it; none: not a terminal. The words of a PR, a question, a script's output
// are others': on one line, no control characters
export function nextText(rows: NextRow[], width?: number): string {
  if (!rows.length) return 'Nothing needs you now.'
  const cut = (s: string) => (width && s.length > width ? `${s.slice(0, Math.max(1, width - 1))}…` : s)
  const does = (r: NextRow) => ('id' in r ? (r.kind === 'bot' ? [cut(`    laki bot chat ${JSON.stringify(oneLine(r.name, 60))}`)] : []) : (d => (d ? [cut(`    ${d(r.ws, r.step)}`)] : []))(DOES[r.step.id]))
  return [...rows.flatMap(r => [cut(`${MARK[r.step.tone!]} ${oneLine(r.name, 60)}  ${oneLine(r.step.label, 80)}${r.step.tip ? `: ${oneLine(r.step.tip)}` : ''}`), ...does(r)]), `${rows.length} need${rows.length === 1 ? 's' : ''} you`].join('\n')
}
