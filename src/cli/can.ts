// laki can <agent|phone|telegram|client> [method]: who may call what, read from the daemon's GATES table (gates.ts: data,
// no imports), so it works with no daemon running. A view of the table only: each group's note names what main.ts still
// checks by what a call says. Pure (test/can.test.ts): main.ts prints what it returns
import { CLIENT_SCOPES, GATES, type Gate } from '../daemon/gates.ts'
import { nearest } from '../shared/usage.ts'

export const CAN_WHO = ['agent', 'phone', 'telegram', 'client'] as const
export type CanWho = (typeof CAN_WHO)[number]
export type CanGroup = { key: string; title: string; note?: string; countOnly?: true; rows: { method: string; why?: string }[] }

const HEAD: Record<CanWho, string> = {
  agent: "an agent's call from its tab",
  phone: "remote access's page (a phone)",
  telegram: 'a message from the paired Telegram chat',
  client: 'a trusted client (an app with a token of its own: laki client)',
}
// [key, title, note]: the groups of each caller, in the order shown
const GROUPS: Record<CanWho, [string, string, string?][]> = {
  agent: [
    ['ok', 'As it is', "a handler's own checks still hold (an ask in Laki's window, a cross-workspace ask)"],
    ['own', 'Its own workspace or tab only', 'main.ts agentNo and boxNo decide by what the call says (its own tab, its own workspace, some params only)'],
    ['no', "Never: the user's alone"],
  ],
  phone: [
    ['answer', 'At Answer and at Full', 'main.ts ANSWER still checks what some say'],
    ['full', 'At Full only', "main.ts remoteNo still refuses some by what they say (an extension turned on, some settings, a share with no end, a project's scripts)"],
    ['no', 'Never'],
  ],
  telegram: [
    ['answer', 'At Answer and at Control'],
    ['control', 'At Control only', "a new workspace, one tab's Stop, a green PR's merge (asked twice in the chat): main.ts' gate checks what each says"],
    ['none', 'Refused'],
  ],
  client: [
    ['read', 'Any trusted client (reads)', 'main.ts clientNo still checks what a call says, its --projects and Recording mode'],
    ...CLIENT_SCOPES.map(s => [s, `With the ${s} scope`] as [string, string]),
    ['none', 'Never, whatever its scopes'],
  ],
}
// the group a row is in for that caller, with why where the table says it
const place = (who: CanWho, g: Gate): { key: string; why?: string } =>
  who === 'agent'
    ? typeof g.agent === 'object'
      ? { key: 'no', why: g.agent.no }
      : { key: g.agent }
    : who === 'phone'
      ? { key: g.remote }
      : who === 'telegram'
        ? { key: g.telegram ?? 'none' }
        : { key: g.client?.scope ?? 'none' }

export function canGroups(who: CanWho): CanGroup[] {
  const rows = Object.entries(GATES).map(([method, g]) => ({ method, ...place(who, g) }))
  return GROUPS[who]
    .map(([key, title, note]) => ({
      key,
      title,
      ...(note && { note }),
      ...((who === 'telegram' || who === 'client') && key === 'none' && { countOnly: true as const }),
      rows: rows.filter(r => r.key === key).map(({ method, why }) => ({ method, ...(why && { why }) })),
    }))
    .filter(g => g.rows.length || !CLIENT_SCOPES.includes(g.key as never)) // yolo: a scope with no method of its own
}

const wrap = (names: string[], width = 100) => {
  const lines: string[] = []
  for (const n of names) {
    if (lines.length && lines[lines.length - 1].length + n.length + 1 <= width) lines[lines.length - 1] += ` ${n}`
    else lines.push(`  ${n}`)
  }
  return lines
}

// what laki can prints: every group, or one method's line; --json: the rows. Throws on a caller or method it doesn't know
export function can(who: string | undefined, method: string | undefined, json = false): string {
  if (!who || !CAN_WHO.includes(who as CanWho)) throw new Error(`laki can <${CAN_WHO.join('|')}> [method]${who ? `: ${who}?` : ''}`)
  const w = who as CanWho
  const groups = canGroups(w)
  if (method !== undefined) {
    if (!Object.hasOwn(GATES, method)) {
      const near = nearest(method, Object.keys(GATES), 3)
      throw new Error(`no method ${method} in Laki's API.${near.length ? ` Did you mean: ${near.join(', ')}?` : ''}`)
    }
    const g = groups.find(x => x.rows.some(r => r.method === method))!
    const why = g.rows.find(r => r.method === method)!.why
    if (json) return JSON.stringify({ who: w, method, group: g.key, ...(why && { why }) }, null, 2)
    return `${method}: ${g.title.toLowerCase()}${why ? ` (an agent can't ${why})` : ''}${g.note ? `\n  beyond the table: ${g.note}` : ''}`
  }
  if (json) return JSON.stringify(groups.flatMap(g => g.rows.map(r => ({ method: r.method, group: g.key, ...(r.why && { why: r.why }) }))), null, 2)
  const out = [`laki can ${w}: what ${HEAD[w]} may call, of the ${Object.keys(GATES).length} methods of Laki's API (src/daemon/gates.ts)`]
  for (const g of groups) {
    out.push('', `${g.title} (${g.rows.length})`)
    if (g.note) out.push(`  beyond the table: ${g.note}`)
    if (g.countOnly) continue
    if (g.rows.some(r => r.why)) for (const r of g.rows) out.push(`  ${r.method}: ${r.why}`)
    else out.push(...wrap(g.rows.map(r => r.method)))
  }
  return out.join('\n')
}
