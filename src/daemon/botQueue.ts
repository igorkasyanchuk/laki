// A187: Bot.queue (Works through its tasks: its Tasks tab, Laki's window alone; off unless you turn it on): a bot that's
// free gets its next open task (types.ts nextTask) as one Laki line, one at a time: the next once that one is done, given
// away or waits on something but its agent or CI. Looked at whenever its wake-ups are (bots.ts botsWake: a turn or an
// agent ended, a task added, each tick). Bot.queueAt, saved before it goes: which and how many times, so a restart hands
// none out twice. Not moved after the second: the queue stops there (queuePaused) and asks you on a card, as a bot that
// gives up does (botGiveUp.ts' kind). Your Stop stops it too; your next message lets it go on (botHeard)
import { now as clockNow } from '../shared/clock.ts'
import { askHolds, blockersOf, type Bot, type BotTask, BOT_WIP, nextTask, openAsks, restTill } from '../shared/types.ts'
import { aiCardNow, aiChatNow, aiWake } from './ai.ts'
import { botChat, botHeld, botReport, botStarts, botsWake } from './bots.ts'
import { limitOf } from './botHold.ts'
import { dayOver } from './cap.ts'
import { changed, rtOf, save, state } from './core.ts'

const ASK = ['Skip it', 'Try again', 'Turn it off']
const said = (x: BotTask) => `“${x.text.length > 80 ? `${x.text.slice(0, 80)}…` : x.text}”`
const atWork = (x: BotTask) => state.tabs.some(t => t.kind === 'agent' && x.ws?.includes(t.workspace) && ['running', 'waiting'].includes(rtOf(t.id).status ?? ''))
// the one it was handed, still its own to finish
const under = (b: Bot) => b.tasks?.find(x => x.id === b.queueAt?.task && x.state !== 'done' && !x.gave && (atWork(x) || (x.state === 'open' ? !blockersOf(b.tasks!, x).length : x.waitOn === 'agent' || x.waitOn === 'ci')))
// why none goes now, but for its chat's own turn and what waits there
function whyNot(b: Bot): string | undefined {
  const s = botStarts(b)
  const till = restTill(b, clockNow())
  return b.off ? `${b.name} is off` : s.why ?? (till ? `quiet till ${till}` : limitOf(b) ? 'its plan is at its limit' : dayOver() ? "today's spend cap is reached" : s.room ? undefined : `${b.wip ?? BOT_WIP} workspaces are at work`)
}
// the Tasks tab's line under the switch
export function queueSays(b: Bot): string | undefined {
  if (!b.queue) return
  const stuck = b.queuePaused && b.tasks?.find(x => x.id === b.queuePaused)
  if (b.queuePaused) return stuck ? `Stopped at ${said(stuck)}: two turns didn't move it. Its chat asks you` : 'Stopped: your next message lets it go on'
  const now = under(b)
  if (now && (now.state !== 'open' || atWork(now))) return `At ${said(now)} now`
  const next = now ?? nextTask(b.tasks ?? [])
  const why = next && whyNot(b)
  return next ? `Next: ${said(next)}${why ? ` · waits: ${why}` : ''}` : 'No open task to start'
}
export function queueTick() {
  if (state.settings?.bots !== true) return
  for (const b of state.bots ?? []) {
    if (!b.queue || b.queuePaused || whyNot(b) || botHeld(b.id)) continue
    const c = aiChatNow(botChat(b.id))
    if (c.busy || c.queued || openAsks(aiWake.msgs(botChat(b.id))).some(askHolds) /* a question: not a card Laki acts on itself, its spend's (botCapEnd.ts) among them */ || aiWake.active(b.id)) continue
    const now = under(b)
    if (now && (now.state !== 'open' || atWork(now))) {
      b.queueAt!.n = 0 // it moved: open again later, it's handed out anew
      continue
    }
    if (now && b.queueAt!.n >= 2) {
      stop(b, now)
      continue
    }
    const x = now ?? nextTask(b.tasks ?? [])
    if (!x) continue
    b.queueAt = { task: x.id, n: (now ? b.queueAt!.n : 0) + 1 }
    save()
    botReport(b.id, `Next in your task list: “${x.text}” (${x.id}). Start it now, or set it waiting and say on what (laki_bot_tasks)${b.queueAt.n > 1 ? '. It was given to you before and didn\'t move' : ''}`)
  }
}
function stop(b: Bot, x: BotTask) {
  b.queuePaused = x.id
  save(), changed()
  const why = `I had “${x.text}” twice and didn't move it: no workspace, nothing it waits on, not done. I stop working through my tasks here`
  if (b.never) aiWake.say(botChat(b.id), `${why}: say continue`)
  else aiCardNow(botChat(b.id), `${why}. Then?`, ASK, { kind: 'follow', id: b.id, ids: [`task:${x.id}`], label: b.name })
}
// its card's pick (botGiveUp.ts giveUpPick), through its caller's rpc
export async function queuePick(bot: string, task: string, n: number, rpc: (method: string, params: unknown) => Promise<unknown>): Promise<string> {
  const b = state.bots?.find(x => x.id === bot)
  if (!b) return 'That bot is gone.'
  if (n === 2) return await rpc('botSet', { id: bot, queue: null }), 'Off: it waits for you to hand it its tasks.'
  const open = b.tasks?.some(x => x.id === task && x.state === 'open') // not done or given away since
  await rpc('botSet', { id: bot, queuePaused: null, ...(n === 0 && open && { tasks: b.tasks?.map(x => (x.id === task ? { ...x, state: 'waiting', waitOn: 'you', waitNote: 'skipped' } : x)) ?? [] }) })
  setImmediate(botsWake) // its card closed by then
  return n !== 0 ? 'It tries again.' : open ? 'Skipped: it waits for you in its Tasks. On to the next.' : 'It isn’t open any more: on to the next.'
}
