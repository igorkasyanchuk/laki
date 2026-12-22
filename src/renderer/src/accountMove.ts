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
  toast(`${start}. ${chats(n)} ${n === 1 ? 'is' : 'are'} still on the account before`, () => void call<{ now: number; later: number; left: string[] }>('accountMove', { agent, was }).then(r => toast(movedLine(r, name), undefined, undefined, true), () => {}) /* call says why */, n === 1 ? 'Restart it' : 'Restart them', true)
}
export const movedLine = (r: { now: number; later: number; left: string[] }, name: string) =>
  [r.now && `${chats(r.now)} on ${name} now`, r.later && `${chats(r.later)} there once ${r.later === 1 ? 'its turn ends' : 'their turns end'}`, r.left.length && `left as ${r.left.length === 1 ? 'it is' : 'they are'}, asking you: ${r.left.join(', ')}`].filter(Boolean).join('; ') || `Already on ${name}`
