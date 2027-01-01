// F131: an extension's short history (widget.json's "history": { "keep": 2-500, "fields": names }): the named top-level numbers and
// words of its data, a point { at, ...fields } each time new data comes, the last ones kept (daemon/widgetPoints.ts has the file). Pure
import { isObj } from './small.ts'

export type HistorySpec = { keep: number; fields: string[] }
export type Point = { at: number; [field: string]: number | string }
export const HISTORY = { min: 2, max: 500, fields: 8 } as const
const TEXT = 200 // a word's length kept
const SAME_MS = 60_000
const own = (k: unknown): k is string => typeof k === 'string' && !!k.trim() && k.length <= 100 && k !== 'at' && k !== '__proto__'

// read leniently (historyBad says what's wrong): none when it can't be used
export function historySpec(m: { history?: unknown }): HistorySpec | undefined {
  return historyBad(m.history) === undefined && isObj(m.history) ? { keep: Number(m.history.keep), fields: [...new Set(m.history.fields as string[])] } : undefined
}
export function historyBad(h: unknown): string | undefined {
  if (h === undefined) return undefined
  if (!isObj(h)) return `{ "keep": ${HISTORY.min}-${HISTORY.max}, "fields": ["open"] }`
  if (!Number.isInteger(h.keep) || (h.keep as number) < HISTORY.min || (h.keep as number) > HISTORY.max) return `keep: how many points, ${HISTORY.min} to ${HISTORY.max}, not ${JSON.stringify(h.keep)}`
  if (!Array.isArray(h.fields) || !h.fields.length || h.fields.length > HISTORY.fields || !h.fields.every(own)) return `fields: 1 to ${HISTORY.fields} names of its data's top-level numbers or words ("at" is the point's time)`
  return undefined
}
const valueOf = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : typeof x === 'string' ? x.slice(0, TEXT) : undefined)
// the points with this data's: none of its fields there, or the same as the last under a minute later: as they were
export function pointAdd(list: readonly Point[], spec: HistorySpec, data: unknown, at: number): Point[] | undefined {
  const vals = Object.fromEntries(spec.fields.flatMap(f => (v => (v === undefined ? [] : [[f, v]]))(isObj(data) && Object.hasOwn(data, f) ? valueOf(data[f]) : undefined)))
  if (!Object.keys(vals).length) return undefined
  const last = list.at(-1)
  if (last && at - last.at < SAME_MS && JSON.stringify({ ...last, at }) === JSON.stringify({ at, ...vals })) return undefined
  return [...list, { at, ...vals } as Point].slice(-spec.keep)
}
// made-up ones for a preview: the sample's own values, its numbers up and down a little before the last
export function samplePoints(spec: HistorySpec, data: unknown, at: number, n = Math.min(spec.keep, 12)): Point[] {
  const wave = (i: number) => (i === n - 1 ? 1 : 1 + Math.sin(i * 1.7) * 0.15 - (n - 1 - i) * 0.02)
  return Array.from({ length: n }, (_, i) => pointAdd([], spec, isObj(data) ? Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * wave(i) * 100) / 100 : v])) : data, at - (n - 1 - i) * 300_000)).flatMap(p => p ?? [])
}
