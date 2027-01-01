// F137: which Laki brought what an extension may use, so its check can say the oldest one it works on (needs.laki): an older
// one would leave the place or the event out without a word. Only what came after 0.90; test/widget-check.test.ts fails on a
// new event, place, gate or key that is neither here nor in its list of older ones
import { older } from './agentTested.ts'

export const SINCE: Record<string, string> = {
  'action:failClosed': '0.91',
  'event:base.failed': '0.93',
  'event:base.fixed': '0.93',
  'place:composer': '0.104',
  'event:tool.result': '0.106',
  'event:artifact.new': '0.109',
  'event:suggest.new': '0.109',
  'event:script.done': '0.114',
  'event:bot.done': '0.114',
  'event:bot.asks': '0.114',
  'event:bot.task.done': '0.114',
  'needs:env': '0.116',
  'key:timeout': '0.117',
  'action:timeout': '0.117',
  'event:turn.start': '0.118',
  'action:lock': '0.119',
  'setting:folder': '0.121',
  'setting:project': '0.121',
  'setting:branch': '0.121',
}
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const keys = (v: unknown, kind: string) => (isObj(v) ? Object.keys(v).map(k => `${kind}:${k}`) : [])

// the oldest Laki it works on, and what of it needs that (none: 0.90 or older does)
export function neededLaki(m: Record<string, unknown>): { laki: string; uses: { name: string; laki: string }[] } | undefined {
  const all = new Set([
    ...keys(m, 'key'),
    ...keys(m.needs, 'needs'),
    ...Object.values(isObj(m.config) ? m.config : {}).map(c => `setting:${isObj(c) ? c.type : ''}`),
    ...keys(m.on, 'event'),
    ...(Array.isArray(m.place) ? m.place : [m.place]).map(p => `place:${p}`),
    ...Object.values(isObj(m.actions) ? m.actions : {}).flatMap(a => [...keys(a, 'action'), ...(isObj(a) && Array.isArray(a.gate) ? a.gate.map(g => `gate:${g}`) : [])]),
  ])
  const uses = [...all].filter(k => Object.hasOwn(SINCE, k)).map(k => ({ name: k.replace(/^needs:/, 'needs.').replace(/^\w+:/, ''), laki: SINCE[k] }))
  if (!uses.length) return
  return { laki: uses.reduce((v, u) => (older(v, u.laki) ? u.laki : v), '0'), uses: uses.filter((u, i) => uses.findIndex(x => x.name === u.name) === i) }
}
// what its needs.laki should say instead, in words; undefined: it says enough
export function lakiSays(m: Record<string, unknown>): { laki: string; text: string } | undefined {
  const n = neededLaki(m)
  const has = isObj(m.needs) && typeof m.needs.laki === 'string' ? m.needs.laki.trim() : ''
  if (!n || (/^\d+(\.\d+){0,2}$/.test(has) && !older(has, n.laki))) return
  const uses = n.uses.map(u => `${u.name} (${u.laki})`)
  return { laki: n.laki, text: `${uses.length > 1 ? `${uses.slice(0, -1).join(', ')} and ${uses.at(-1)}` : uses[0]}: say "${n.laki}", so an older Laki says it's too old for it` }
}
// widget.json with it written, as the Builder writes the file
export function withLaki(text: string, laki: string): string {
  const m = JSON.parse(text) as Record<string, unknown>
  return `${JSON.stringify({ ...m, needs: { ...(isObj(m.needs) && m.needs), laki } }, null, 2)}\n`
}
