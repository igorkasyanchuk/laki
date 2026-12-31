// F263: an extension's settings you pick rather than type (widgetSchema.ts SPEC_TYPES): a folder, a project of Laki's (kept
// by its id) and a branch. Its commands get them ready to use: a full path, the project's folder (its id beside it), the
// branch's name. Yours alone to set: they say what its commands read
import { existsSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import type { WidgetOption } from '../shared/types.ts'
import { state, tilde } from './core.ts'
import { configOf, type Entry, optionsOf } from './widgets.ts'

export const isPick = (o: Pick<WidgetOption, 'type'>) => o.type === 'folder' || o.type === 'project' || o.type === 'branch'
export const pickProject = (v: string) => state.projects.find(p => !p.kind && p.id === v) ?? state.projects.find(p => !p.kind && p.name === v)
// as set (its id, or its name in laki widget set): its id
export const pickId = (v: string) => {
  const p = pickProject(v)
  if (!p) throw new Error(`no project ${v}`)
  return p.id
}
const full = (v: string) => (v.trim() ? resolve(homedir(), tilde(v.trim())) : '') // a relative one: under your home
// picks: by setting, as its commands get them; ids: a project's id. A private project in Recording mode: neither
export function pickedOf(w: Entry, c = configOf(w)): { picks: Record<string, string>; ids: Record<string, string> } {
  const [picks, ids]: Record<string, string>[] = [{}, {}]
  for (const o of optionsOf(w)) {
    if (o.type === 'folder') picks[o.key] = full(c[o.key])
    if (o.type !== 'project') continue
    const p = c[o.key] ? pickProject(c[o.key]) : undefined
    const shown = p && !p.host && !(state.settings?.recording && p.private)
    ;(picks[o.key] = shown ? p.path : ''), (ids[o.key] = shown ? p.id : '')
  }
  return { picks, ids }
}
const isDir = (p: string) => existsSync(p) && statSync(p).isDirectory()
// Check's: a folder that isn't there, a project gone from Laki, or on an SSH host (its folder isn't on this Mac)
export function pickProblems(w: Entry): { key: string; text: string }[] {
  const c = configOf(w)
  return optionsOf(w).flatMap(o => {
    const v = c[o.key]
    if (!v) return []
    if (o.type === 'folder') return isDir(full(v)) ? [] : [{ key: o.key, text: `no folder ${v}: pick another in its settings` }]
    if (o.type !== 'project') return []
    const p = pickProject(v)
    return !p ? [{ key: o.key, text: `its project isn't in Laki any more (${v}): pick another in its settings` }] : p.host ? [{ key: o.key, text: `${p.name} is on an SSH host: its commands get no folder` }] : isDir(p.path) ? [] : [{ key: o.key, text: `${p.name}'s folder isn't there: ${p.path}` }]
  })
}
