// laki screen --reply: an agent's whole last answer, read from its chat (its transcript, or what acp.ts kept of an ACP
// tab's), never cut to its screen: a TUI on the alternate screen (Grok, Antigravity) keeps only what fits, and a long
// answer scrolls away. No chat to read (none written yet, or an agent whose chat Laki doesn't read): the screen as it is,
// marked source 'pty'.
// ponytail: an alternate-screen TUI with no chat Laki reads still gives only its screen; keep the lines it scrolls off
// (the pty mirror's) if that's ever needed
import { resolveTarget, screen } from './core.ts'
import { chatRead } from './meters.ts'

export async function screenReply(target: string, lines?: number, by?: string): Promise<{ text: string; source: 'transcript' | 'pty' }> {
  const tab = resolveTarget(target)
  const said = (() => {
    try {
      return chatRead({ tab: tab.id, limit: 400 }).said ?? []
    } catch {
      return [] // not an agent's, or its chat gone: its screen below
    }
  })()
  const text = said
    .slice(said.findLastIndex(x => x.who === 'you' || x.who === 'new') + 1) // the answer to your last message, each part of it (a new session's own: none yet, its screen)
    .filter(x => x.who === 'agent')
    .map(x => x.text)
    .join('\n\n')
    .trim()
  return text ? { text, source: 'transcript' } : { text: String(await screen(target, lines, by)), source: 'pty' }
}
