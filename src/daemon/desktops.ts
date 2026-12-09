// Desktops (Labs, settings.desktops; shared/desktops.ts): add, rename, remove (its projects moved to another first),
// a project moved to one, and a new project's. The user's alone (GATES). None kept: one named Main, written with the
// first change
import { randomUUID } from 'node:crypto'
import { type Desktop, DESKTOP_MAIN, desktopName, desktopOf, desktopsOf } from '../shared/desktops.ts'
import type { Project } from '../shared/types.ts'
import { changed, findProject, save, state } from './core.ts'

const own = () => (state.desktops = state.desktops?.length ? state.desktops : [{ ...DESKTOP_MAIN }])
const find = (id: unknown) => desktopsOf(state.desktops).find(d => d.id === id) ?? (() => { throw new Error(`no desktop ${String(id)}`) })()
const done = <T>(r: T) => (save(), changed(), r)

export function desktopAdd(o: { name: string }): Desktop {
  const d = { id: randomUUID().slice(0, 8), name: desktopName(o.name, state.desktops) }
  own().push(d)
  return done(d)
}
export function desktopSet(o: { id: string; name: string }): Desktop {
  find(o.id)
  const d = own().find(x => x.id === o.id)!
  d.name = desktopName(o.name, state.desktops, d.id)
  return done(d)
}
// its projects (an archived one's too) to `to` first: required and another while it has any; never the last one
export function desktopRm(o: { id: string; to?: string }) {
  const d = find(o.id)
  if (desktopsOf(state.desktops).length < 2) throw new Error('there is always one desktop')
  const its = state.projects.filter(p => !p.kind && desktopOf(p, state.desktops) === d.id)
  if (its.length && (o.to === d.id || !desktopsOf(state.desktops).some(x => x.id === o.to))) throw new Error(`move its ${its.length} project${its.length === 1 ? '' : 's'} to which desktop? (to: another one's id)`)
  for (const p of state.projects) if (desktopOf(p, state.desktops) === d.id) p.desktop = o.to
  state.desktops = own().filter(x => x.id !== d.id)
  return done({ moved: its.length })
}
// a project to a desktop (its ⋯ Move to desktop); Terminals and Browsers are on every one
export function projectDesktop(o: { id: string; desktop: string }) {
  const p = findProject(o.id)
  if (p.kind) throw new Error(`${p.name} is on every desktop`)
  p.desktop = find(o.desktop).id
  return done(p)
}
// projectAdd's, projectNew's and projectClone's desktop (the window's current one), for a new project only: one added
// again stays where it is (the window follows it there), and a desktop gone meanwhile (another window deleted it) is none
export async function desktopPut(add: () => Promise<Project>, desktop: unknown) {
  const had = new Set(state.projects.map(p => p.id))
  const p = await add()
  return !had.has(p.id) && desktopsOf(state.desktops).some(d => d.id === desktop) ? ((p.desktop = String(desktop)), done(p)) : p
}
