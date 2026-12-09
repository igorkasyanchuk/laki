// Desktops (Labs, settings.desktops): a level above projects (Personal, Work). Pure, the daemon's and the window's:
// the list as it counts (none kept: one named Main), a project's desktop, the projects a desktop lists, a name's check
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
