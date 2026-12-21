// C2: a sandboxed agent's ask to run one command outside its sandbox (boxed.ask: Bash's dangerouslyDisableSandbox)
// answered with its menu's Yes, once: the tab stays in its sandbox, nothing restarts. Restart without sandbox (core's
// tabUnbox) is still there. Both the user's alone (gates.ts: AGENT_NO, REMOTE_NO), each said in daemon.log
import { answer, changed, findTab, log, rtOf, sessions, tabUnbox } from './core.ts'
import { redact } from './share.ts'

export async function tabBoxOnce(p: { tab?: unknown }) {
  const tab = findTab(String(p.tab ?? ''))
  const r = rtOf(tab.id)
  if (!r.boxed?.ask || r.status !== 'waiting') throw new Error(`${tab.name} isn't asking to run a command outside its sandbox`)
  const cmd = r.boxed.cmd
  // S66: the ask it waits on is the one the card names, else its Yes would allow another command
  if ((r.permCmd ?? '').trim().split('\n')[0].slice(0, 200) !== cmd) throw new Error(`${tab.name}: its ask changed: answer it in the tab`)
  await sessions.get(tab.id)?.flushed()
  const yes = sessions.get(tab.id)?.ask()?.options.find(o => /^yes\b/i.test(o.label) && !/don.t ask|always/i.test(o.label))
  if (!yes) throw new Error(`${tab.name}'s ask has no Yes now`)
  const got = await answer({ tab: tab.id, n: yes.n, label: yes.label })
  r.boxed = undefined
  log(`sandbox ${tab.workspace} ${tab.name}: allowed once outside it: ${redact(cmd)}`)
  changed()
  return got
}
export function tabUnboxed(p: { tab?: unknown }) {
  const wrap = !!rtOf(findTab(String(p.tab ?? '')).id).boxed?.wrap
  const r = tabUnbox(p)
  const tab = findTab(String(p.tab))
  log(`sandbox ${tab.workspace} ${tab.name}: restarted without ${wrap ? 'the wrapper sandbox' : 'its sandbox'}`)
  return r
}
