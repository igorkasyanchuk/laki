// A workspace made by hand handed to an orchestrator later (its ⋯'s Make it a worker of…, laki worker attach), or let
// go (Detach from its lead, laki worker detach): its from and fromTab as laki new sets them, so Created by, the lead's
// workers dock, its asks there and Archive N done follow. The user's alone (gates.ts): a lead's agent may then message,
// read and archive it (rpcGates ownWs), so no agent hands itself a workspace
import { wsShown } from '../shared/types.ts'
import { changed, findWs, log, resolveTarget, save, send, sessions, state, tracked, wsLog } from './core.ts'

export function wsLead(p: { ws?: string; lead?: string | null }) {
  const ws = findWs(String(p.ws ?? ''))
  if (ws.archived) throw new Error(`${wsShown(ws)} is archived: restore it first`)
  const now = ws.fromTab ? state.tabs.find(t => t.id === ws.fromTab) : undefined
  if (!p.lead) {
    if (!ws.from && !ws.fromTab) throw new Error(`${wsShown(ws)} has no lead`)
    delete ws.from
    delete ws.fromTab
    save()
    changed()
    wsLog(ws, 'detached from its lead')
    return { ws: ws.id }
  }
  const lead = resolveTarget(p.lead) // a tab id, @name or <workspace>[/<tab>]: its first agent
  if (!tracked(lead)) throw new Error(`${lead.name} isn't an agent tab: a lead is an agent`)
  if (lead.workspace === ws.id) throw new Error(`${lead.name} is in ${wsShown(ws)}: a lead is in another workspace`)
  if (now) throw new Error(`${wsShown(ws)} is already a worker of ${now.name}: detach it from its lead first`)
  // a lead under its own worker: up from the lead's workspace, each one's lead, never this one
  if (findWs(lead.workspace).archived) throw new Error(`${lead.name}'s workspace is archived`)
  for (let w = findWs(lead.workspace), n = 0; ; n++) {
    const up = w.fromTab ? state.tabs.find(t => t.id === w.fromTab) : undefined
    if (!up || n > 50) break
    if (up.workspace === ws.id) throw new Error(`${lead.name} is a worker of ${wsShown(ws)} (or of one of its workers): a lead can't be its own worker's worker`)
    w = findWs(up.workspace)
  }
  ws.from = lead.workspace
  ws.fromTab = lead.id
  save()
  changed()
  wsLog(ws, `a worker of ${lead.name} now`)
  const s = sessions.get(lead.id)
  if (s && !s.exited)
    try {
      send({ target: lead.id, text: `Laki: ws ${wsShown(ws)} (${ws.id}) joined your workers. Its agents are yours to read and message (laki read ${ws.id}, laki send ${ws.id} …), as the ones you started.`, whenIdle: true })
    } catch (e) {
      log(`wsLead ${lead.id}: ${(e as Error).message}`)
    }
  return { ws: ws.id, lead: lead.id }
}
