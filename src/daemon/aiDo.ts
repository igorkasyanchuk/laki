// What Laki does itself on a bot's or Laki AI's act (ai.ts lakiDoes): a merge, a ship, an update, the user's words to an
// agent, on the turn's own rpc; every check of theirs kept (a gate, a secret, a changed hook)
import type { AiAct, GateHeld, SecretFound } from '../shared/types.ts'
import { type Rpc, type UpdateDone, updatedLine } from '../shared/tools.ts'
import { findWs, resolveTarget, state, statusOf, tabsOf } from './core.ts'

// S92: a ship stopped by nothing but what looks like a key in test files: a card with all of them, whose Yes (yours, in the
// window; never ask's never) lets those very hashes through. Something new found by then: another card
export class FixtureStop extends Error {
  a: AiAct
  constructor(a: AiAct, found: SecretFound[]) {
    super(`${a.label} isn't shipped: ${found.length === 1 ? '1 line in a test file looks' : `${found.length} lines in test files look`} like a key: ${found.slice(0, 5).map(f => `${f.file}:${f.line} ${f.masked}`).join('; ')}${found.length > 5 ? '; …' : ''}`)
    this.a = { ...a, hash: [...(a.hash ? a.hash.split(',') : []), ...found.map(f => f.hash)].join(',') }
  }
}
export async function lakiDo(a: AiAct, rpc: Rpc): Promise<string> {
  const held = (r: unknown) => (r as { held?: GateHeld[] })?.held?.length ? new Error(`held: ${(r as { held: GateHeld[] }).held.map(h => `${h.name}: ${h.why}`).join('; ')}`) : undefined
  if (a.kind === 'merge') {
    const r = await rpc<{ queued?: true }>('prAct', { ws: a.id, act: 'merge', ...(a.text && { method: a.text }) }), no = held(r)
    if (no) throw no
    return r?.queued ? `${a.label} is in GitHub's merge queue: not merged yet.` : `Merged ${a.label}.`
  }
  if (a.kind === 'update') return `${a.label}: ${updatedLine(await rpc<UpdateDone>('wsUpdate', { ws: a.id, fetch: true, ...(a.text === 'rebase' && { how: a.text }) }))}.`; if (a.kind === 'automerge') return await rpc('wsSet', { id: a.id, autoLand: true }), `${a.label} merges when its checks pass (Merge when green).`
  if (a.kind === 'ship') {
    const r = await rpc<{ held?: GateHeld[]; secrets?: SecretFound[]; hooks?: string[] }>('ship', { ws: a.id, message: a.text, ...(a.hash && { allowSecrets: a.hash.split(',') }) })
    const no = held(r)
    if (no) throw no
    if (r?.secrets?.length && r.secrets.every(s => s.test)) throw new FixtureStop(a, r.secrets)
    if (r?.secrets?.length) throw new Error(`not shipped: what looks like a secret in ${r.secrets.map(s => s.file).join(', ')}: look at it in Laki first`)
    if (r?.hooks?.length) throw new Error(`not shipped: the branch changed git hooks Ship would run (${r.hooks.join(', ')}): look at them in Laki first`)
    return `Shipped ${a.label}.`
  }
  if (!state.tabs.some(t => t.id === a.id)) throw new Error(`${a.label} is closed: not sent`)
  await rpc('send', { target: a.id, text: a.text })
  return `Sent to ${a.label}, as your words.`
}
// Q12: the user's Yes to laki_archive: as the sidebar's Archive, but what archiving would lose (ignored files, a
// submodule's work: unsaved's) is never lost on a model's ask: those go back to the sidebar's own ask, which names them.
// A198: but the ignored files the card named (goes), at the user's own Yes; a new one since: back to that ask too
export async function archiveAct(a: AiAct, rpc: Rpc) {
  const held = (r?: { held?: GateHeld[] }) => r?.held?.length && new Error(`held: ${r.held.map(h => `${h.name}: ${h.why}`).join('; ')}`)
  const first = await rpc<{ dirty?: number; subs?: string[]; ignored?: string[]; held?: GateHeld[] } | undefined>('wsArchive', { id: a.id, ifClean: true })
  const no = held(first)
  if (no) throw no
  if (first?.ignored) first.ignored = first.ignored.filter(f => !a.goes?.includes(f))
  if (first?.subs?.length || first?.ignored?.length) throw new Error(`it has ${[first.subs?.length && 'submodule changes', first.ignored?.length && `${first.ignored.length} ignored file${first.ignored.length > 1 ? 's' : ''}`].filter(Boolean).join(' and ')} that archiving would lose: archive it from its menu in the sidebar, which asks about them`)
  if (first?.dirty) {
    const again = held(await rpc<{ held?: GateHeld[] } | undefined>('wsArchive', { id: a.id })) // its uncommitted changes kept for Restore (R2)
    if (again) throw again
  }
}
// A282: the agent tab the user's words go to: <ws>/<tab> looked for in that workspace alone, a bare workspace's one live
// agent; several, one that ended or none: said with the tabs there are, nothing sent
export function relayTo(ref: string) {
  const [w, tref] = ref.split('/')
  const named = !!tref || ref.startsWith('@') || state.tabs.some(t => t.id === ref) // a tab's own id or an @name too; else a workspace's, its id's start as well
  const tab = named ? (() => { try { return resolveTarget(ref) } catch { return undefined } })() : undefined
  const ws = tab ? findWs(tab.workspace) : findWs(w)
  const live = tabsOf(ws.id).filter(t => t.kind === 'agent' && statusOf(t) !== 'exited') // tabStatus never says so: a turn's status alone
  const list = live.map(t => `${t.id} (${t.name})`).join(', ') || 'none running'
  if (named ? !tab || !live.includes(tab) : live.length !== 1) throw new Error(`${named ? (tab ? `${tab.name} isn't a live agent` : `no tab ${tref ?? ref} in ${ws.id}`) : live.length ? `${ws.id} has ${live.length} agents: name one, <ws>/<tab>` : `${ws.id} has no agent running`}: ${list}. Nothing was sent`)
  return { tab: tab ?? live[0], ws }
}
