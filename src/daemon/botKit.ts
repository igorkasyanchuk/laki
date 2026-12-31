// K1, K2, K8: a bot as a file (Export…, Import a file…, Duplicate; laki bot export, import, copy) and a search of its
// chats (the Chat tab's search). A file carries its setup, never its permissions, folders, vault, accounts or
// workspaces: an import is a bot at Laki only, its routines off till you turn them on (docs/dev/ai-and-notes/bots-more.md)
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { lstat, readdir, readFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import type { AiMsg, Bot, BotFile } from '../shared/types.ts'
import { FILE_MAX } from '../shared/types.ts'
import { now } from '../shared/clock.ts'
import { olderNames } from './botOlder.ts'
import { botChatFile, botDir, botFrom, findBot } from './bots.ts'
import { changed, presets, state } from './core.ts'
import { scheduleSet } from './schedule.ts'

// what a file carries, as botSet takes it
const KEYS = ['name', 'icon', 'face', 'color', 'about', 'instructions', 'goal', 'group', 'backend', 'preset', 'model', 'effort', 'wakeModel', 'wakeWhole', 'cap', 'capMonth', 'burnCap', 'wip', 'rotate', 'queue', 'router', 'routes', 'inbox', 'alerts', 'prompts', 'quiet', 'notify'] as const // not never (Never ask me): set in the app, as its level is

export function botExport(o: { id: string; memory?: boolean }): BotFile {
  const b = findBot(o.id)
  const bot = Object.fromEntries(KEYS.flatMap(k => (b[k as keyof Bot] === undefined ? [] : [[k, b[k as keyof Bot]]])))
  const projects = (b.projects ?? []).flatMap(id => state.projects.find(p => p.id === id)?.name ?? [])
  const routines = (state.schedules ?? []).filter(s => s.askBot === b.id && !s.archived).map(s => ({ ...(s.name && { name: s.name }), prompt: s.prompt, when: s.when, ...(s.trigger && { trigger: s.trigger }), ...(s.action && { action: s.action }), ...(s.project && { project: state.projects.find(p => p.id === s.project)?.name }) }))
  const memory = o.memory ? (b.memory ?? []).filter(m => !m.auto).map(m => m.text) : []
  return { laki: 'bot', v: 1, bot, ...(projects.length && { projects }), ...(routines.length && { routines }), ...(memory.length && { memory }) }
}

// a file's bot, made: its projects by name (the ones not here left out), its routines off; what was left out, said
export function botImport(o: { file: unknown; name?: string }) {
  const f = (typeof o.file === 'string' ? JSON.parse(o.file) : o.file) as BotFile
  if (f?.laki !== 'bot' || !f.bot || typeof f.bot !== 'object' || Array.isArray(f.bot)) throw new Error("it isn't a bot file (Export… makes one)")
  const list = (k: 'projects' | 'routines' | 'memory') => {
    const v = f[k] ?? []
    if (!Array.isArray(v)) throw new Error(`its ${k}: a list`)
    return v
  }
  const strs = (k: 'projects' | 'memory') => list(k).filter((x): x is string => typeof x === 'string' && !!x.trim())
  const picked = Object.fromEntries(KEYS.flatMap(k => (f.bot[k] === undefined ? [] : [[k, f.bot[k]]])))
  const named = (n?: unknown) => (typeof n === 'string' && n ? state.projects.find(p => !p.kind && !p.archived && p.name.toLowerCase() === n.toLowerCase()) : undefined)
  const projects = strs('projects').flatMap(n => named(n)?.id ?? [])
  const missed = strs('projects').filter(n => !named(n))
  if (typeof picked.preset === 'string' && !presets().some(x => x.name === picked.preset)) missed.push(`the profile ${picked.preset}`), delete picked.preset // another Mac's: its backend's own here
  const memory = strs('memory').map(text => ({ text }))
  const routines = list('routines').filter((r): r is NonNullable<BotFile['routines']>[number] => !!r && typeof r === 'object').slice(0, 20)
  const make = () => botFrom({ ...picked, ...(o.name?.trim() && { name: o.name }), ...(projects.length && { projects }), ...(memory.length && { memory }) })
  const b = (() => {
    try {
      return make()
    } catch (e) {
      if (!/^no effort /.test((e as Error).message)) throw e
      missed.push(`the effort ${picked.effort}`), delete picked.effort // another Mac's agent's: its model's own here
      return make()
    }
  })()
  const skipped: string[] = []
  let made = 0
  for (const r of routines)
    try {
      if (r.project && !named(r.project)) missed.push(`${r.name || 'a routine'}'s project ${r.project}`)
      scheduleSet({ askBot: b.id, name: r.name, prompt: r.prompt, when: r.when, ...(r.trigger && { trigger: r.trigger }), ...(r.action && { action: r.action }), ...(named(r.project) && { project: named(r.project)!.id }), on: false })
      made++
    } catch (e) {
      skipped.push(`${typeof r.name === 'string' && r.name ? r.name : 'a routine'}: ${(e as Error).message}`)
    }
  return { id: b.id, name: b.name, ...(missed.length && { missed }), ...(skipped.length && { skipped }), routines: made }
}

// K2: Duplicate: its setup and your memory lines, as a new bot (Maintainer 2)
export const botCopy = (o: { id: string }) => botImport({ file: botExport({ id: o.id, memory: true }) })

// K8: its main chat, threads and previous chats, for words: the newest 50, each with a line round them
type Hit = { where: 'chat' | 'thread' | 'previous'; thread?: string; title?: string; name?: string; at: number; role: string; text: string }
// async, a file at a time: 30 previous chats of a few MB each never hold the daemon up
const read = async (f: string): Promise<AiMsg[]> => { try { const j = JSON.parse(await readFile(f, 'utf8')); return Array.isArray(j?.chat) ? j.chat : [] } catch { return [] } }
export async function botSearch(o: { id: string; q: string }) {
  const b = findBot(o.id)
  const q = String(o.q ?? '').trim()
  if (q.length < 2) throw new Error('two letters at least')
  const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') // on the text itself: a lowercased copy may differ in length
  const hits: Hit[] = []
  const scan = (msgs: AiMsg[], where: Hit['where'], more: Partial<Hit> = {}) => {
    for (const m of msgs) {
      if ((m.role !== 'user' && m.role !== 'ai') || typeof m.text !== 'string') continue
      const hit = re.exec(m.text)
      if (!hit) continue
      const from = Math.max(0, hit.index - 60)
      hits.push({ where, ...more, at: m.at ?? 0, role: m.role, text: `${from ? '…' : ''}${m.text.slice(from, hit.index + hit[0].length + 100).replace(/\s+/g, ' ').trim()}…` })
    }
  }
  scan(await read(botChatFile(b.id)), 'chat')
  for (const t of b.threads ?? []) scan(await read(botChatFile(b.id, t.id)), 'thread', { thread: t.id, title: t.title })
  const d = join(botDir(b.id), 'chats')
  for (const name of existsSync(d) ? readdirSync(d).filter(n => n.endsWith('.json')) : []) scan(await read(join(d, name)), 'previous', { name })
  for (const name of olderNames(b.id)) { // A192: its older tasks
    const j = await readFile(join(d, name), 'utf8').then(s => JSON.parse(s) as { title?: string; chat?: AiMsg[] }).catch(() => undefined)
    if (Array.isArray(j?.chat)) scan(j.chat, 'previous', { name, ...(j.title && { title: String(j.title) }) })
  }
  return hits.sort((x, y) => y.at - x.at).slice(0, 50)
}

// A95: a file's name kept as it is in any script (composed: macOS hands some back decomposed), the rest a dash; and a
// place for it in a folder: a taken name -2, -3. ponytail: 120 characters: a CJK name that long is over Linux's 255 bytes
export const fileSafe = (v: unknown) => basename(String(v ?? '')).normalize('NFC').replace(/[^\p{L}\p{M}\p{N}_.@ -]+/gu, '-').replace(/^[-.]+/, '').slice(0, 120)
export function freeIn(folder: string, name: string) {
  let to = join(folder, name)
  for (let i = 2; existsSync(to); i++) to = join(folder, name.replace(/(\.[^.]*)?$/, x => `-${i}${x}`))
  return to
}

// L9: Add files… (its Artifacts tab, a drop on it): yours, copied into its artifacts as from/you/<day>/<name> (a taken
// name: -2, -3), FILE_MAX each; it reads them with its artifacts tools, as a workspace's kept ones
export function botFileAdd(o: { id: string; name: string; data: string }) {
  const b = findBot(o.id)
  const buf = typeof o.data === 'string' ? Buffer.from(o.data, 'base64') : null
  if (!buf || buf.length > FILE_MAX) throw new Error(`a file up to ${FILE_MAX >> 20} MB`)
  const day = join(botDir(b.id), 'artifacts', 'from', 'you', new Date(now()).toISOString().slice(0, 10))
  mkdirSync(day, { recursive: true, mode: 0o700 })
  const to = freeIn(day, fileSafe(o.name) || 'file')
  writeFileSync(to, buf, { mode: 0o600, flag: 'wx' }) // wx: never through a link left there
  changed()
  return { saved: to }
}

// L10: its folder on disk by part (its Settings › Limits' Storage): its chat, threads, previous chats, artifacts, inbox,
// work folder and the rest (activity, vault); bytes, links not followed. Async: its work folder may be a whole clone.
// ponytail: a walk per open of Limits; du or a cache if a big work folder makes it slow
export async function botDisk(o: { id: string }) {
  const b = findBot(o.id)
  const size = async (p: string): Promise<number> => {
    const st = await lstat(p).catch(() => undefined)
    if (!st?.isDirectory()) return st?.isFile() ? st.size : 0
    let n = 0
    for (const x of await readdir(p).catch(() => [] as string[])) n += await size(join(p, x))
    return n
  }
  const d = botDir(b.id)
  const by: Record<string, number> = Object.fromEntries(await Promise.all((await readdir(d).catch(() => [] as string[])).map(async x => [x, await size(join(d, x))])))
  const inbox = await size(join(d, 'artifacts', 'inbox'))
  const parts = { chat: by['chat.json'] ?? 0, threads: by.threads ?? 0, previous: by.chats ?? 0, artifacts: (by.artifacts ?? 0) - inbox, inbox, work: by.work ?? 0 }
  const total = Object.values(by).reduce((n, x) => n + x, 0)
  return { ...parts, other: Math.max(0, total - Object.values(parts).reduce((n, x) => n + x, 0)), total, path: d }
}
