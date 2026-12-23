// C29: the default account changed (⌘K's Switch, Settings › Agents & profiles): one toast that says so, and how many
// open chats are still on the one before, with Restart them (the daemon's accountMove: now, or as each one's turn ends)
import { accountStays } from '../../shared/accountMove.ts'
import { type AccountAgent, AGENT_NAMES, type View } from '../../shared/types.ts'
import type { Call } from '../../shared/api'

type Toast = (text: string, undo?: () => void, label?: string, ok?: boolean) => void
const chats = (n: number) => `${n} open ${n === 1 ? 'chat' : 'chats'}`
export function accountSwitched(view: View, call: Call, toast: Toast, agent: AccountAgent, was: string, name: string, quiet = false) {
  const n = accountStays({ tabs: view.tabs, workspaces: view.workspaces, presets: view.presets }, agent, was).length
  const start = `New ${AGENT_NAMES[agent]} sessions start on ${name}`
  if (!n) return void (quiet || toast(start, undefined, undefined, true)) // quiet: Settings shows the pick itself
  toast(`${start}. ${chats(n)} ${n === 1 ? 'is' : 'are'} still on the account before`, () => void call<Moved>('accountMove', { agent, was }).then(r => toast(movedLine(r, name), undefined, undefined, true), () => {}) /* call says why */, n === 1 ? 'Restart it' : 'Restart them', true)
}
type Moved = { now: number; later: number; left: string[]; busy?: { name: string; what: string }[] /* U131: none from an older daemon */ }
const as = (n: number) => `left as ${n === 1 ? 'it is' : 'they are'}`
export const movedLine = (r: Moved, name: string) =>
  [r.now && `${chats(r.now)} on ${name} now`, r.later && `${chats(r.later)} there once ${r.later === 1 ? 'its turn ends' : 'their turns end'}`, r.left.length && `${as(r.left.length)}, asking you: ${r.left.join(', ')}`, r.busy?.length && `${as(r.busy.length)}: ${r.busy.map(x => `${x.name} (${x.what})`).join(', ')}`].filter(Boolean).join('; ') || `Already on ${name}`
