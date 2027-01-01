// C37: Sign out… of one MCP server (the band's, and What it sees'): asked first, then the agent's own logout in a terminal tab
// (the daemon's mcpAuth.ts); a CLI that has none: said, nothing done
import { api } from './api'
import { ask } from './ui'

type Out = { ws?: string; tab?: string; none?: string }
export async function mcpOut(name: string, agent: string, tab?: string): Promise<Out | undefined> {
  const who = agent === 'codex' ? 'Codex' : 'Claude Code'
  if (!(await ask(`Sign out of ${name}?`, { text: `${who}'s stored sign-in for this MCP server goes (${agent} mcp logout ${name}). Every ${who} that uses it works without its tools until you sign in again; the server stays in its settings.`, ok: 'Sign out', danger: true }))) return undefined
  return api.call<Out>('mcpSignIn', { ...(tab ? { tab } : { agent }), name, act: 'out' })
}
