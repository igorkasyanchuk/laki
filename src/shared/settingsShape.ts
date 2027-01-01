// S82: the look settings the window reads as they are (a rail button's .includes, a tile's .map): one of another shape
// kept the window from opening, and lasted a restart. Checked as they're set (core.ts settingsOk), read from a synced
// repo (settingsSync.ts) and as state.json loads. Pure
import { isObj } from './small.ts'
const LIST_MAX = 200
const text = (x: unknown) => typeof x === 'string'
const list = (each: (x: unknown) => boolean, or: unknown[] = []) => (v: unknown) => or.includes(v) || (Array.isArray(v) && v.length <= LIST_MAX && v.every(each))
const SHAPES: Record<string, [(v: unknown) => boolean, string]> = {
  railHide: [list(text), 'a list of names'],
  railOrder: [list(text), 'a list of names'],
  toolbar: [list(text, [null]), 'a list of names'], // null: its default
  toolbarSeen: [list(text, [null]), 'a list of names'],
  layouts: [list(isObj), 'a list'],
  railPlans: [list(isObj), 'a list'],
  deskTiles: [list(isObj), 'a list'],
  deskTabs: [list(isObj), 'a list'],
  rowMarks: [isObj, 'names and values'],
  prMarks: [isObj, 'names and values'],
  sideLook: [isObj, 'names and values'],
  projectLook: [isObj, 'names and values'],
  railColors: [v => isObj(v) && Object.values(v).every(text), 'names and colors'],
}
// the first of a patch's keys with another shape, in words; none: fine (undefined: a key taken out)
export function shapeNo(s: object | undefined): { key: string; why: string } | undefined {
  for (const [key, v] of Object.entries(s ?? {})) {
    const at = Object.hasOwn(SHAPES, key) ? SHAPES[key] : undefined
    if (at && v !== undefined && !at[0](v)) return { key, why: `${key}: ${at[1]}${Array.isArray(v) ? `, ${LIST_MAX} at most` : ''}, not ${(JSON.stringify(v) ?? typeof v).slice(0, 60)}` }
  }
}
