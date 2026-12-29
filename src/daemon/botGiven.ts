// A186: a task a bot gave to another (botWork.ts taskGive) stays in its list as `gave`: waiting with that bot, and what
// comes after it blocked, till that one's row is done. givenSync looks at every such row once a list changed: done there,
// done here, its giver woken once with what that unblocked; gone there (deleted, its bot deleted, given to you): open
// again. Given on, the row in between waits in turn, so the end comes back along the chain
import type { Bot, BotTask } from '../shared/types.ts'
import { BOT_HOPS } from '../shared/types.ts'
import { botHandWs, botReport, unblocked } from './bots.ts'
import { tick } from './botWork.ts'
import { state } from './core.ts'

const open = { state: 'open' as const, gave: undefined, waitAt: undefined, waitOn: undefined, waitNote: undefined, checkedAt: undefined, toldAt: undefined }
const theirs = (x: BotTask) => (b => ({ b, row: b?.tasks?.find(t => t.id === x.gave!.task) }))(state.bots?.find(y => y.id === x.gave!.bot))
// who gave it to this bot, who gave it to that one, …: the rows that wait on it, the nearest first
export function giversOf(bot: string, task: string): { b: Bot; x: BotTask }[] {
  for (const b of state.bots ?? [])
    for (const x of b.tasks ?? []) if (x.state !== 'done' && x.gave?.bot === bot && x.gave.task === task) return [{ b, x }, ...giversOf(b.id, x.id)]
  return []
}
// hops: of the turn that changed a list, so an end that goes back and forth ends too (BOT_HOPS)
export function givenSync(hops = 0) {
  for (let again = true; again; ) {
    again = false
    for (const b of state.bots ?? [])
      for (const x of b.tasks ?? []) {
        if (!x.gave || x.state === 'done') continue
        const { b: them, row } = theirs(x)
        if (row && row.state !== 'done') continue
        again = true
        const was = b.tasks!.map(t => ({ ...t }))
        const [who, what] = [them?.name ?? x.gave.name, `“${x.text}” (${x.id})`]
        Object.assign(x, row ? tick() : open)
        const free = unblocked(was, b.tasks!)
        const said = row ? `${who} finished the task you gave it: ${what}.${free.length ? ` Unblocked: ${free.map(t => `“${t.text}” (${t.id})`).join(', ')}.` : ''}` : `The task ${what} is yours again, open: ${them ? `${who} has it no more` : `${who} was deleted`}.`
        botReport(b.id, said, undefined, undefined, Math.min(BOT_HOPS, hops + 1), undefined, true)
      }
  }
}
// its giver takes it back, before the other bot began: its workspaces too
export function takeBack(b: Bot, x: BotTask, byBot: boolean) {
  if (!x.gave) throw new Error(`“${x.text}” is with no other bot`)
  const { b: them, row } = theirs(x)
  if (row && row.state !== 'open') throw new Error(`${them!.name} is on it already (${row.gave ? `it waits with ${row.gave.name}` : row.state}): message it instead`)
  Object.assign(x, open)
  if (!them || !row) return
  them.tasks = them.tasks!.filter(t => t !== row)
  botHandWs(them, b, row.ws ?? [], byBot)
  botReport(them.id, `${b.name} took back the task “${row.text}” (${row.id}): it's out of your Tasks.`)
}
