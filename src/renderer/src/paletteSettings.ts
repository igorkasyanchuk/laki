// F61: Settings in ⌘K, once something is typed: each setting its words find (settingsMap.ts settingHits, as Settings' Find),
// and the sections by name. A plain switch (settingDefaults.ts TOGGLES) says On or Off and turns in place, the rest open
// lit in Settings. Loaded as the palette is (its tables stay out of the window's first load)
import { SECTIONS, settingHits } from '../../shared/settingsMap.ts'
import { TOGGLES } from './settingDefaults.ts'

const MAX = 8
export type SettingRow = { sec: string; title: string; where: string; toggle?: { key: string; on: boolean } }
// s: the settings as saved; locked: a managed policy's keys, never turned from here
export function settingRows(q: string, s: object, locked: readonly string[] = []): SettingRow[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const secs = SECTIONS.filter(x => words.every(w => `${x.label} settings`.toLowerCase().includes(w))).map(x => ({ sec: x.id, title: '', where: x.label }))
  const rows = settingHits(q).map(r => {
    const t = TOGGLES.find(x => x.sec === r.sec && x.title === r.title && !locked.includes(x.key))
    return t ? { ...r, toggle: { key: t.key, on: (s as Record<string, unknown>)[t.key] === undefined ? t.def : !!(s as Record<string, unknown>)[t.key] } } : r
  })
  const named = (r: SettingRow) => +words.every(w => r.title.toLowerCase().includes(w)) // by its title before by its other words
  return [...secs, ...rows.sort((a, b) => named(b) - named(a))].slice(0, MAX)
}
