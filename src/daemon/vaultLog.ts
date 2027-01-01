// S112: what each secret of a bot's vault was sent to, apart from its Activity (botActs.ts keeps 500 lines of everything it
// did, so a talkative bot's own lines pushed these out): a row a request in <data>/bots/<id>/vault-log.jsonl (0600), the
// same masked one (botVault.ts audit: host, path, names, status; never the query nor a value), MAX rows and DAYS at most.
// In a backup, the copy before an update and the Trash as the bot's other files are. Read by Laki's window alone
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { writeAtomic } from '../shared/conn.ts'
import type { BotAct, VaultUse } from '../shared/types.ts'
import { actsOf } from './botActs.ts'
import { dir } from './dir.ts'

const MAX = 2000
const PAST = 200 // trimmed once this many are past it, not at each row
const DAYS = 180
const PAGE = 100
const fileOf = (id: string) => join(dir, 'bots', id, 'vault-log.jsonl')
const rows = new Map<string, number>() // the file's, counted once a bot
function read(id: string): VaultUse[] {
  let text = ''
  try {
    text = readFileSync(fileOf(id), 'utf8')
  } catch {
    return []
  }
  return text.split('\n').flatMap(l => {
    try {
      const r = JSON.parse(l) as VaultUse
      return typeof r?.at === 'number' && Array.isArray(r.http?.names) ? [r] : []
    } catch {
      return [] // a torn line, or the last one's end
    }
  })
}
// throws when it can't be written: botVault.ts says so in the log, the request stands
export function vaultUsed(id: string, http: NonNullable<BotAct['http']>, origin: string, at = Date.now()) {
  const f = fileOf(id)
  let n = rows.get(id) ?? read(id).length
  mkdirSync(dirname(f), { recursive: true, mode: 0o700 })
  appendFileSync(f, `${JSON.stringify({ at, origin, http } satisfies VaultUse)}\n`, { mode: 0o600 })
  n++
  if (n >= MAX + PAST || n % PAST === 0) {
    const all = read(id)
    const left = all.filter(r => r.at > at - DAYS * 86400e3).slice(-MAX)
    if (all.length - left.length >= PAST) writeAtomic(f, left.map(r => `${JSON.stringify(r)}\n`).join(''), 0o600), (n = left.length)
  }
  rows.set(id, n)
}
// each secret's last use (one that went, not refused), how many rows it has and since when. One with none here yet: its
// Activity's, from before this log
export function vaultUses(id: string) {
  const out: Record<string, { last?: { at: number; host: string }; uses?: number; since?: number }> = {}
  const last = (l: Pick<VaultUse, 'at' | 'http'>[]) => Object.fromEntries(l.flatMap(r => (r.http.status === 'refused' ? [] : r.http.names.map(n => [n, { at: r.at, host: r.http.host }]))))
  const own = read(id)
  for (const r of own) for (const n of r.http.names) (out[n] ??= { uses: 0, since: r.at }).uses!++
  for (const [n, l] of Object.entries({ ...last(actsOf(id).flatMap(a => (a.kind === 'vault-http' && a.http ? [{ at: a.at, http: a.http }] : []))), ...last(own) })) (out[n] ??= {}).last = l
  return out
}
// Settings › Vault's table: newest first, PAGE at most, before a time
export function botVaultLog(o: { id?: string; name?: string; before?: number }) {
  const before = Number(o.before) || Infinity
  const l = read(String(o.id)).filter(r => r.at < before && (o.name === undefined || r.http.names.includes(o.name))).reverse()
  let n = PAGE
  while (n < l.length && l[n].at === l[n - 1].at) n++ // never between two of one time: the next page asks for before it
  return { rows: l.slice(0, n), more: l.length > n }
}
