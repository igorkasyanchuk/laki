// F283: Glance (Labs, settings.glance, off unless true): one page of cards that bots and agents keep, so you see what is
// new. A card is its author's by key: a put of the same key takes its place whole (your ticks stay by their words, your
// pin too), an identical one changes nothing. Author: a bot, Laki AI, an agent by its workspace (the next agent there
// goes on with its cards), or you (your terminal). An agent lists and removes its own alone; you, all. Kept in
// <data>/glance.json (0600, writeAtomic), each text redacted; a card's words are untrusted: the page draws them as a
// chat's Markdown and laki-ui, nothing loaded. The view has only counts and when it last changed: the page reads the rest
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { readJson, writeAtomic } from '../shared/conn.ts'
import { oneLine } from '../shared/fence.ts'
import type { GlanceCard } from '../shared/types.ts'
import { UI_MAX } from '../shared/uiBlock.ts'
import { specOf } from '../shared/uiSpec.ts'
import { agentTab, changed, findProject, state } from './core.ts'
import { dir } from './dir.ts'
import { hidden } from './phone.ts'
import { redact, redactDeep } from './share.ts'

export const GLANCE_MAX = { cards: 200, own: 30, md: 16 << 10, checks: 30, links: 10, bytes: 2 << 20 }
const file = () => join(dir, 'glance.json')
let kept: GlanceCard[] | undefined
const cards = () => (kept ??= (l => (Array.isArray(l) ? l.filter(c => c && typeof c.id === 'string' && typeof c.key === 'string' && typeof c.by === 'string') : []))(readJson<GlanceCard[]>(file())))
// ponytail: a removed card waits for its Undo in memory alone, the last 20: a restart ends them
let gone: GlanceCard[] = []
let last = 0

export const glanceOn = () => state.settings?.glance === true
const on = () => {
  if (!glanceOn()) throw new Error('Glance is off (the user turns it on in Settings › General › Pages)')
}
// written first, then kept: a failed write (a full disk) leaves the cards as they were and says why
function save(next: GlanceCard[]) {
  const text = JSON.stringify(next)
  if (Buffer.byteLength(text) > GLANCE_MAX.bytes) throw new Error('Glance is full: 2 MB of cards at most (remove some)')
  writeAtomic(file(), text, 0o600)
  kept = next
  last = Math.max(last + 1, Date.now())
  changed()
}
const seen = (c: GlanceCard) => !hidden(state.workspaces.find(w => w.id === c.ws)) && !(state.settings?.recording && c.project && state.projects.find(p => p.id === c.project)?.private) // Recording mode
const isNew = (c: GlanceCard) => !c.seen || c.seen < c.at
export const glanceView = () => (glanceOn() ? { glance: (l => ({ n: l.length, fresh: l.filter(isNew).length, at: last }))(cards().filter(seen)) } : {})

type From = { from?: unknown; byBot?: unknown; byAi?: unknown } // byBot, byAi: main.ts' own word
function author(p: From): Pick<GlanceCard, 'by' | 'byName' | 'ws' | 'project'> {
  const t = agentTab(p.from)
  const w = t && state.workspaces.find(x => x.id === t.workspace)
  if (w) return { by: `ws:${w.id}`, byName: w.name || w.id, ws: w.id, project: w.project }
  const b = typeof p.byBot === 'string' && p.byBot ? state.bots?.find(x => x.id === p.byBot) : undefined
  if (b) return { by: `bot:${b.id}`, byName: b.name, ...(b.projects?.length === 1 && { project: b.projects[0] }) }
  return p.byAi === true ? { by: 'ai', byName: 'Laki AI' } : { by: 'you', byName: 'you' }
}
const text = (v: unknown, what: string, max: number) => {
  if (typeof v !== 'string') throw new Error(`${what}: text`)
  if (v.length > max) throw new Error(`${what}: ${v.length.toLocaleString('en')} characters, ${max.toLocaleString('en')} at most`)
  return v
}
const list = (v: unknown, what: string, max: number): unknown[] => {
  if (v === undefined) return []
  if (!Array.isArray(v)) throw new Error(`${what}: a list`)
  if (v.length > max) throw new Error(`${what}: ${max} at most`)
  return v
}
// a web page or a workspace (a file of it: laki://ws/<id>/file?path=…): nothing that fills in or runs something
function linkOf(v: unknown): { label?: string; url: string } {
  const l = typeof v === 'string' ? { url: v } : ((v ?? {}) as { label?: unknown; url?: unknown })
  const url = text(l.url, 'links: url', 2000).trim()
  const u = URL.canParse(url) ? new URL(url) : undefined
  if (!u || u.username || u.password || !(u.protocol === 'https:' || u.protocol === 'http:' || (u.protocol === 'laki:' && u.host === 'ws'))) throw new Error(`links: ${oneLine(url, 80)} is no https page nor laki://ws/<id>`)
  const label = oneLine(l.label === undefined ? '' : redact(text(l.label, 'links: label', 200)), 100)
  return { ...(label && { label }), url: redact(u.href) }
}

export function glancePut(p: From & { key?: unknown; title?: unknown; project?: unknown; md?: unknown; ui?: unknown; checks?: unknown; links?: unknown }) {
  on()
  const key = text(p.key, 'key', 80).trim()
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._:/#-]*$/u.test(key)) throw new Error('key: a short name for the card (letters, digits, . _ : / # -): the same one updates it')
  const title = oneLine(redact(text(p.title, 'title', 200)), 120)
  if (!title) throw new Error('title: what the card is about')
  const who = author(p)
  const project = p.project === undefined || p.project === '' ? who.project : findProject(text(p.project, 'project', 1000)).id
  const md = p.md === undefined ? '' : redact(text(p.md, 'md', GLANCE_MAX.md)).trim()
  let ui: string | undefined
  if (p.ui !== undefined && p.ui !== '') {
    ui = typeof p.ui === 'string' ? p.ui : JSON.stringify(p.ui)
    if (!specOf(ui)) throw new Error(`ui: not a laki-ui block of ${UI_MAX >> 10} KB at most (laki_guide's topic ui has the format)`)
    ui = JSON.stringify(redactDeep(JSON.parse(ui)))
  }
  const checks = [...new Set(list(p.checks, 'checks', GLANCE_MAX.checks).map(c => oneLine(redact(text(c, 'checks', 400)), 200)).filter(Boolean))]
  const links = list(p.links, 'links', GLANCE_MAX.links).map(linkOf)
  const had = cards().find(c => c.by === who.by && c.key === key)
  const now = Date.now()
  const body = { title, ...(project && { project }), ...(md && { md }), ...(ui && { ui }), ...(links.length && { links }) }
  const was = (t: string) => had?.checks?.find(c => c.text === t)?.on
  const c: GlanceCard = { id: had?.id ?? `g${randomBytes(4).toString('hex')}`, key, by: who.by, byName: who.byName, ...(who.ws && { ws: who.ws }), ...body, ...(checks.length && { checks: checks.map(t => (o => ({ text: t, ...(o && { on: o }) }))(was(t))) }), made: had?.made ?? now, at: now, ...(had?.seen && { seen: had.seen }), ...(had?.pin && { pin: true as const }) }
  const words = (x: GlanceCard) => JSON.stringify([x.title, x.project, x.md, x.ui, x.links, x.checks?.map(k => k.text)]) // the author's alone: your ticks, pin and look change nothing here
  if (had && words(had) === words(c)) return { ok: true, id: c.id, key, same: true as const }
  if (!had && cards().filter(x => x.by === who.by).length >= GLANCE_MAX.own) throw new Error(`${GLANCE_MAX.own} cards of yours at most: update one (its key) or remove one`)
  if (!had && cards().length >= GLANCE_MAX.cards) throw new Error(`Glance is full: ${GLANCE_MAX.cards} cards at most (the user removes some)`)
  save([...cards().filter(x => x !== had), c])
  return { ok: true, id: c.id, key, ...(had && { updated: true as const }) }
}

// yours: every card; a bot's, an agent's or Laki AI's: its own alone, with your ticks
export function glanceList(p: From): { cards: GlanceCard[] } {
  on()
  const who = author(p).by
  return { cards: cards().filter(c => (who === 'you' ? seen(c) : c.by === who)).sort((a, b) => b.at - a.at) }
}

// by its key, the caller's own; yours by its id (the page's) or a key only one card has
export function glanceRemove(p: From & { key?: unknown; id?: unknown }) {
  on()
  const who = author(p).by
  const named = cards().filter(c => (who === 'you' && p.id !== undefined ? c.id === p.id : c.key === (typeof p.key === 'string' ? p.key.trim() : '')))
  const mine = named.filter(c => c.by === who)
  const got = who === 'you' && !mine.length ? named : mine
  if (!got.length) throw new Error(named.length ? `${named[0].key} is ${oneLine(named[0].byName, 80)}'s card: you remove your own only` : `no card ${oneLine(String(p.key ?? p.id ?? ''), 80)}`)
  if (got.length > 1) throw new Error(`${got.length} cards have the key ${got[0].key}: remove it on the Glance page`)
  save(cards().filter(c => c !== got[0]))
  gone = [got[0], ...gone].slice(0, 20)
  return { ok: true, id: got[0].id }
}

// yours alone (gates.ts): a tick, a pin, opened; back: Undo of a remove
export function glanceMark(p: { id: string; tick?: { text: string; on: boolean }; pin?: boolean; seen?: true; back?: true }) {
  on()
  if (p.back) {
    const c = gone.find(x => x.id === p.id)
    if (!c) throw new Error('that card is gone for good')
    save([...cards().filter(x => x.id !== c.id && !(x.by === c.by && x.key === c.key)), c])
    gone = gone.filter(x => x !== c)
    return { ok: true }
  }
  const c = cards().find(x => x.id === p.id)
  if (!c) throw new Error('that card is gone')
  const { pin, ...rest } = c
  const now = Date.now()
  const tick = p.tick
  save(cards().map(x => (x !== c ? x : {
    ...rest,
    ...((p.pin ?? pin) && { pin: true as const }),
    ...((p.seen || tick) && { seen: Math.max(now, c.at) }),
    ...(tick && c.checks && { checks: c.checks.map(k => (k.text === tick.text ? { text: k.text, ...(tick.on && { on: now }) } : k)) }),
  })))
  return { ok: true }
}
