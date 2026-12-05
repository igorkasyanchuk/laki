// D9: remote access's activity log's lines (remoteLog.ts), out of main.ts: what a remote call did, in words. A line names
// the workspace and tab and what was done: a message's or prompt's first 80 characters, never a secret's value; a
// terminal's keys once a minute per tab ('input'). main.ts' call writes one for every remote call but READS'
import * as core from './core.ts'
import { clip80 } from './remoteLog.ts'

const tabWords = (id: unknown) => {
  try {
    const t = core.resolveTarget(String(id ?? ''))
    const w = core.state.workspaces.find(x => x.id === t.workspace)
    return `${w?.name ?? t.workspace} · ${t.name}`
  } catch {
    return String(id ?? '').slice(0, 60)
  }
}
const keysSaid = new Map<string, number>() // 'input': the last line per tab
export function remoteLine(method: string, p: Record<string, unknown>): string | undefined {
  if (method === 'send') return `to ${tabWords(p.target)}: "${clip80(p.text)}"`
  if (method === 'answer') return `answered ${tabWords(p.tab)}: ${clip80(p.label ?? p.pick ?? p.n ?? (p.text !== undefined ? 'its own words' : ''))}`
  if (method === 'secretGive') return `gave ${tabWords(p.tab ?? p.id)} the secret it asked for`
  if (method === 'elicitAnswer') return `answered ${tabWords(p.tab)}'s MCP server: ${p.action}`
  if (method === 'wsNew') return `new workspace${p.project ? ` in ${p.project}` : ''}${p.prompt ? `: "${clip80(p.prompt)}"` : ''}`
  if (method === 'tabNew') return `new tab in ${p.ws ?? '?'}${p.prompt ? `: "${clip80(p.prompt)}"` : ''}`
  if (method === 'aiAsk') return `asked Laki AI: "${clip80(p.text)}"`
  if (method === 'pushSub') return undefined // each page start sends it: devicePush says a change in the log
  if (method === 'input') {
    const tab = String(p.tab ?? '')
    if (Date.now() - (keysSaid.get(tab) ?? 0) < 60_000) return undefined
    keysSaid.set(tab, Date.now())
    return `typed in ${tabWords(tab)}'s terminal`
  }
  const where = p?.ws ?? p?.tab ?? p?.target ?? p?.id
  return `${method}${typeof where === 'string' && where ? ` (${where.slice(0, 60)})` : ''}`
}
export const deviceName = (id?: string) => (id && core.state.remoteDevices?.find(d => d.id === id)?.name) || 'the link’s page'
