// A191: a deleted bot kept BOT_TRASH_DAYS in <data>/bots-deleted/<id>-<time> (0700): its folder as it was, bot.json (0600)
// with the whole Bot but its secrets' values and today's counters, and what its delete changed elsewhere (its helpers, the
// routines it turned off, the workspaces it looked after, its tasks' boards). Restore puts it back with the same id, off.
// Then to the Trash (never removed here). Not in a backup: laki restore brings a whole data folder back
import { existsSync, mkdirSync, readdirSync, realpathSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { now } from '../shared/clock.ts'
import { move, readJson, writeAtomic } from '../shared/conn.ts'
import type { Bot, Workspace } from '../shared/types.ts'
import { nextRun } from '../shared/when.ts'
import { trashRoot } from './archive.ts'
import { givenSync } from './botGiven.ts'
import { botDir } from './bots.ts'
import { changed, log, save, state } from './core.ts'
import { dir } from './dir.ts'
import { taskBoards } from './mailbox.ts'

export const BOT_TRASH_DAYS = 30
const DAY = 86_400_000
const root = () => join(dir, 'bots-deleted')
const KEY = /^(\w{4,40})-(\d{12,14})$/
type Kept = { bot: Bot; at: number; helpers: string[]; routines: string[]; looks: { ws: string; by: NonNullable<Workspace['keptBy']> }[] }
const GONE = 'its bot is gone'

// before the delete changes anything: what Restore needs, in its folder; not written: no delete
export function botKeep(b: Bot): () => void {
  const at = now()
  const { spent: _s, sent: _n, capToday: _c, capMonthNow: _m, queueAt: _q, ...bot } = b
  const kept: Kept = {
    bot, at,
    helpers: (state.bots ?? []).filter(x => x.under === b.id).map(x => x.id),
    routines: (state.schedules ?? []).filter(s => s.askBot === b.id && s.on).map(s => s.id),
    looks: state.workspaces.flatMap(w => (w.keptBy?.id === b.id ? [{ ws: w.id, by: w.keptBy }] : [])),
  }
  mkdirSync(botDir(b.id), { recursive: true, mode: 0o700 })
  mkdirSync(root(), { recursive: true, mode: 0o700 })
  writeAtomic(join(botDir(b.id), 'bot.json'), JSON.stringify(kept, null, 2), 0o600)
  return () => {
    taskBoards(b.id, join(botDir(b.id), 'boards'), true)
    renameSync(botDir(b.id), join(root(), `${b.id}-${at}`))
  }
}
const read = (key: string): Kept | undefined => {
  const k = readJson<Kept>(join(root(), key, 'bot.json'))
  return k?.bot && typeof k.bot === 'object' && k.bot.id === KEY.exec(key)?.[1] && typeof k.bot.name === 'string' ? k : undefined
}
const keys = () => (existsSync(root()) ? readdirSync(root()).filter(n => KEY.test(n)) : [])
export const botTrashList = () => ({ days: BOT_TRASH_DAYS, bots: keys().flatMap(key => (k => (k ? [{ key, name: k.bot.name, at: Number(KEY.exec(key)![2]), ...(k.bot.vault?.length && { secrets: k.bot.vault.length }) }] : []))(read(key))).sort((x, y) => y.at - x.at) })
export function botRestore(o: { key?: unknown }) {
  if (state.settings?.bots !== true) throw new Error('Bots are off: Settings › General › Pages')
  const key = String(o.key ?? '')
  const from = KEY.test(key) ? join(root(), key) : ''
  if (!from || !existsSync(from) || realpathSync(from) !== join(realpathSync(root()), key)) throw new Error('no such deleted bot')
  const k = read(key)
  if (!k) throw new Error('its record can’t be read: its folder is in Laki’s data folder, under bots-deleted')
  if (state.bots?.some(x => x.id === k.bot.id)) throw new Error(`${k.bot.name} is here already`)
  const b: Bot = { ...k.bot, off: true }
  const taken = (n: string) => state.bots?.some(x => x.name.toLowerCase() === n.toLowerCase())
  for (let n = 2; taken(b.name); n++) b.name = `${k.bot.name} ${n}`
  const there = b.projects?.filter(id => state.projects.some(p => p.id === id))
  const lost = (b.projects?.length ?? 0) - (there?.length ?? 0)
  if (there?.length) b.projects = there // every one gone: they stay, or it would work in all of them
  if (b.under && !state.bots?.some(x => x.id === b.under && !x.under)) delete b.under
  const to = botDir(b.id)
  if (existsSync(to)) { // what a turn that was ending as it was deleted still wrote (botTurns.ts): no bot's, to the Trash
    const aside = join(trashRoot(), `bot-left-${Date.now()}`)
    mkdirSync(aside, { recursive: true, mode: 0o700 })
    move(to, join(aside, b.id))
  }
  renameSync(from, to)
  rmSync(join(to, 'asks.json'), { force: true }) // who asked was told it was deleted: nothing of it starts again
  taskBoards(b.id, join(to, 'boards'), false)
  rmSync(join(to, 'bot.json'), { force: true })
  ;(state.bots ??= []).push(b)
  for (const x of state.bots) if (!b.under && k.helpers?.includes(x.id) && !x.under && !state.bots.some(y => y.under === x.id)) x.under = b.id
  for (const l of k.looks ?? []) (w => w && !w.archived && !w.keptBy && (w.keptBy = l.by))(state.workspaces.find(w => w.id === l.ws))
  let routines = 0
  for (const s of state.schedules ?? [])
    if (s.askBot === b.id && s.pausedWhy === GONE) {
      delete s.pausedWhy, delete s.pausedField
      if (k.routines?.includes(s.id) && !s.archived) (s.on = true), (s.next = nextRun(s.rule, now())), routines++
    }
  givenSync() // A186: a task it gave away may have ended meanwhile
  log(`bot ${b.name}: restored`)
  save(), changed()
  return { id: b.id, name: b.name, routines, ...(lost && { lost }), ...(b.vault?.length && { secrets: b.vault.map(v => v.name) }) }
}
let sweptAt = 0
export function botTrashTick(t: number) {
  if (t - sweptAt < DAY) return
  sweptAt = t
  for (const key of keys()) {
    if (t - Number(KEY.exec(key)![2]) < BOT_TRASH_DAYS * DAY) continue
    try {
      const name = read(key)?.bot.name ?? key
      const to = join(trashRoot(), `bot-${name.replace(/[^\w.-]+/g, '-').replace(/^[-.]+/, '').slice(0, 40) || key.split('-')[0]}-${t}`)
      mkdirSync(to, { recursive: true, mode: 0o700 })
      move(join(root(), key), join(to, key.split('-')[0]))
    } catch (e) {
      log(`${key} not moved to the Trash: ${(e as Error).message}`)
    }
  }
}
