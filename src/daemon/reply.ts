// laki screen --reply: an agent's whole last answer, read from its chat (its transcript, or what acp.ts kept of an ACP
// tab's), never cut to its screen: a TUI on the alternate screen (Grok, Antigravity) keeps only what fits, and a long
// answer scrolls away. No chat to read: opencode's answer as its plugin last reported it (a turn ended); else the turn
// as the terminal's mirror kept it (session.ts turnLines: from the Enter that began it, the rows a full-screen agent
// scrolled off too), its frame taken off (turnClean), source 'turn-buffer'; none (no turn begun since it started, a
// shell): the screen as it is, source 'pty'. ponytail: agy's and grok's own chat files aren't read (none Laki knows of)
import { resolveTarget, rtOf, screen, sessions } from './core.ts'
import { chatRead } from './meters.ts'

const FRAME = /^[\s─━│┃║╭╮╯╰┌┐└┘├┤┬┴┼═╔╗╚╝╠╣╦╩╬▔▁▏▕]*$/ // a box's rows, a rule, nothing
const SIDE = /^\s*[│┃║▏▕] ?|\s*[│┃║▏▕]\s*$/g // a box's sides around a row
const PROMPT = /^\s*[>❯›$%#]\s*$/ // its prompt waiting at the end
// a turn's rows as text: each row's box sides off, frame rows and runs of empty ones one empty line, its prompt off the end
export function turnClean(rows: string[]): string {
  const out: string[] = []
  for (const r of rows) {
    const x = r.replace(SIDE, '').trimEnd()
    if (!FRAME.test(x)) out.push(x)
    else if (out.length && out.at(-1) !== '') out.push('')
  }
  while (out.length && (FRAME.test(out.at(-1)!) || PROMPT.test(out.at(-1)!))) out.pop()
  return out.join('\n').replace(/^\n+/, '')
}

export async function screenReply(target: string, lines?: number, by?: string): Promise<{ text: string; source: 'transcript' | 'turn-buffer' | 'pty' }> {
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
  if (text) return { text, source: 'transcript' }
  const r = tab.kind === 'agent' ? rtOf(tab.id) : undefined
  if (tab.preset === 'opencode' && r?.last && (r.status === 'idle' || r.status === 'exited')) return { text: r.last, source: 'transcript' } // waiting: mid-turn, r.last the turn before's
  const s = tab.kind === 'agent' ? sessions.get(tab.id) : undefined
  const turn = s && (await s.flushed(), s.turnLines())
  const said2 = turn && turnClean(turn)
  return said2 ? { text: said2, source: 'turn-buffer' } : { text: String(await screen(target, lines, by)), source: 'pty' }
}
