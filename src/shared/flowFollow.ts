// C39: Follow up on a finished workflow run (the run page's button): its agent's own chat goes on. The newest of its tabs
// that's still open gets one line of how it ended as a draft, as data; nothing is sent and no run starts. None open: said
import { fenced, untrusted } from './fence.ts'
import type { FlowRun } from './workflow.ts'

type Run = Pick<FlowRun, 'id' | 'flow' | 'status' | 'tabs' | 'decisions'>
export const FOLLOW_GONE = "No tab of this run is open any more: its chat can't go on here. Run again starts it over"
export function followTab(r: Run, open: (tab: string) => boolean): string | undefined {
  const last = r.decisions.toReversed().map(d => r.tabs[d.block]) // the last block an agent of it did, else any of its
  return [...last, ...Object.values(r.tabs).toReversed()].find(t => !!t && open(t))
}
export function followText(r: Run): string {
  const d = r.decisions.at(-1)
  const line = `${r.status}${d ? `: ${d.block}, ${d.exit}${d.why ? `: ${d.why}` : ''}` : ''}`.replace(/\s+/g, ' ').trim()
  return `${untrusted(`How run ${r.id} of the workflow ${JSON.stringify(r.flow.name)} ended`)}\n${fenced(line.length > 300 ? `${line.slice(0, 299)}…` : line)}\n\n`
}
export async function flowFollow(r: Run, o: { open: (tab: string) => boolean; draft: (tab: string, text: string) => Promise<unknown>; go: (tab: string) => void; say: (text: string) => void }): Promise<boolean> {
  const tab = followTab(r, o.open)
  if (!tab) return o.say(FOLLOW_GONE), false
  await o.draft(tab, followText(r))
  o.go(tab)
  return true
}
