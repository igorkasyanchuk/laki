// What Laki reads off an agent's terminal by its words (core.ts): a turn that works (BUSY), grok's permission prompt
// (ASKS), an Esc's end (ESC_ENDED, escEnded) and a resume of a chat the CLI hasn't (CHAT_GONE). Pure: the daemon's,
// and test/screens.test.ts runs each on the screens captured in test/fixtures/screens (laki dev capture).
// ponytail: matched by message; a reworded one breaks it. agentTested.ts' TESTED says which versions were checked
// what an agent shows while it works, on screen or in its window title: a quiet screen without it means the turn is over
export const BUSY: Record<string, RegExp> = {
  claude: /esc to interrupt/i,
  codex: /esc to interrupt/i,
  gemini: /esc to (cancel|interrupt)|thinking\.\.\./i, // agy's
  grok: /^[^\n]* - (thinking|responding|running|compacting|waiting)\b/i, // its title (the first line): "⠋ - Thinking - <session> - grok"
  opencode: /esc (again to )?interrupt/i,
  pi: /esc to interrupt/i, // "Working... (esc to interrupt)"
  cursor: /ctrl\+c to stop/i, // cursor-agent's input line while a turn works ("→ Add a follow-up … ctrl+c to stop")
}
export const ASKS = /action required/i // grok's title while a permission prompt waits
// cursor-agent's approval while it waits: "$ touch x Waiting for approval..." over its menu ("Run this command?")
export const CURSOR_ASKS = /Waiting for approval\.\.\./
// what claude --resume / codex resume print for a chat id they don't have: a reworded one means Enter retries the dead id
export const CHAT_GONE = /no (conversation|saved session|session|rollout)\b[^\n]*found|(conversation|session|thread)\b[^\n]*not found|invalid session identifier|session does not exist/i
// Esc or ⌃C stopped a turn: claude's "Interrupted · What should Claude do instead?", codex's "Conversation
// interrupted", claude's "User declined to answer questions" (an Esc on AskUserQuestion's menu)
export const ESC_ENDED = /interrupted|declined to answer/i
// its line below any that says it still works (BUSY: an older one higher up is a past turn's, opencode's first Esc
// only arms its second)
export function escEnded(text: string, agent?: string) {
  const lines = text.split('\n')
  const lastOf = (re?: RegExp) => (re ? lines.findLastIndex(l => re.test(l)) : -1)
  return lastOf(ESC_ENDED) > lastOf(BUSY[agent ?? ''])
}
// R165: is the menu read off a screen (shared/ask.ts askOf) really up? A numbered list you sent, drawn back as "❯ 1. …", reads as
// one, but the agent's working line is drawn under it; a real menu is the last thing on the screen
export function menuUp(text: string, ask: { options: { label: string }[] }, agent?: string) {
  const lines = text.split('\n')
  const busy = BUSY[agent ?? '']
  return !busy || lines.findLastIndex(l => busy.test(l)) <= lines.findLastIndex(l => ask.options.some(o => l.includes(o.label.slice(0, 30))))
}
// B15: a turn at work that thinks (no tool running): claude's spinner line says Thinking…, or ends "· thinking)" ("· Blanching… (8s · ↓ 534
// tokens · thinking)"), grok's title says Thinking. Anything else at work (a tool, its answer coming) is undefined. Only
// ever the phase: never the words it thinks. ponytail: claude and grok alone; codex and the rest say nothing of it
const SPIN = /^\S\s+(\S[^\n(]*?)…\s*\(([^)\n]*)\)\s*$/ // claude's spinner line: a glyph, a verb…, (its facts)
export function busyPhase(text: string, agent?: string): 'thinking' | undefined {
  if (!agent || !BUSY[agent]?.test(text)) return
  if (agent === 'grok') return /^[^\n]* - thinking\b/i.test(text) ? 'thinking' : undefined
  if (agent !== 'claude') return
  const m = SPIN.exec(text.split('\n').findLast(l => SPIN.test(l.trim()))?.trim() ?? '')
  // ponytail: "Thinking…" is one of its spinner's verbs too (a tool's turn may draw it): read as thinking
  return m && (/^thinking$/i.test(m[1]) || /(^|·)\s*thinking\s*$/i.test(m[2])) ? 'thinking' : undefined
}
// a captured screen's state (its fixture's name, <agent>-<state>-<version>.txt) and what recognizes it; neutral: none
export const SCREEN_STATES: Record<string, (text: string, agent: string) => boolean> = {
  'chat-gone': text => CHAT_GONE.test(text),
  interrupted: escEnded,
  declined: escEnded,
  busy: (text, agent) => !!BUSY[agent]?.test(text),
  thinking: (text, agent) => busyPhase(text, agent) === 'thinking',
}
