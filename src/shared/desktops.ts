// Desktops (Labs, settings.desktops): a level above projects (Personal, Work). Pure, the daemon's and the window's:
// the list as it counts (none kept: one named Main), a project's desktop, the projects a desktop lists, a name's check,
// each one's state
import { counted, heard } from './nextStep.ts'
import type { View } from './types.ts'
import { veiled } from './types.ts'

export type Desktop = { id: string; name: string }
export const DESKTOP_MAIN: Desktop = { id: 'main', name: 'Main' }
export const desktopsOf = (list?: Desktop[]): Desktop[] => (list?.length ? list : [DESKTOP_MAIN])
// a project's: its own while that one is in the list, else the first (nothing migrated)
export const desktopOf = (p: { desktop?: string }, list?: Desktop[]) => (l => (l.some(d => d.id === p.desktop) ? p.desktop! : l[0].id))(desktopsOf(list))
// the projects a desktop lists: its own, and Terminals and Browsers on every one
export const onDesktop = <P extends { desktop?: string; kind?: string }>(ps: P[], id: string, list?: Desktop[]) => ps.filter(p => p.kind === 'shells' || p.kind === 'browsers' || desktopOf(p, list) === id)
// a desktop's name: trimmed, 1 to 40 characters, no other's (any case); the name, or why not
export function desktopName(name: unknown, list?: Desktop[], self?: string) {
  const n = typeof name === 'string' ? name.trim() : ''
  if (!n || n.length > 40) throw new Error("a desktop's name: 1 to 40 characters")
  if (desktopsOf(list).some(d => d.id !== self && d.name.toLowerCase() === n.toLowerCase())) throw new Error(`there is a desktop named ${n} already`)
  return n
}

// each desktop's state, by the Dock's rules (nextStep.ts: Recording mode's hidden, a muted tab, a muted, archived or
// Waiting on workspace aside; a probably done or snoozed one counted nowhere): its projects (Terminals and Browsers
// aside, on every one), its tabs that ask you (a question, a secret), the rest Needs you counts (done: a finished turn
// unseen, a failed one), its agents at work
export type DeskStatus = { projects: number; asks: number; done: number; working: number }
export function desktopStatus(view: View, now = Date.now()): Record<string, DeskStatus> {
  const v = veiled(view)
  const list = desktopsOf(v.desktops)
  const own = new Map(v.projects.filter(p => !p.kind).map(p => [p.id, desktopOf(p, list)]))
  const at = new Map(v.workspaces.filter(heard).map(w => [w.id, own.get(w.project)]))
  const out: Record<string, DeskStatus> = Object.fromEntries(list.map(d => [d.id, { projects: 0, asks: 0, done: 0, working: 0 }]))
  for (const d of own.values()) out[d].projects++
  for (const t of v.tabs) {
    const s = !t.muted && out[at.get(t.workspace) ?? '']
    if (!s) continue
    if (counted(t, now)) s[t.status === 'waiting' || t.secret ? 'asks' : 'done']++
    else if (t.kind === 'agent' && t.status === 'running') s.working++
  }
  return out
}
// its strongest only, for a menu's note: 1 asks you, else 2 done, else 1 working
export const deskSaid = (s?: DeskStatus) => (!s ? '' : s.asks ? `${s.asks} ask${s.asks === 1 ? 's' : ''} you` : s.done ? `${s.done} done` : s.working ? `${s.working} working` : '')
