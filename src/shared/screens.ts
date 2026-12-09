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
}
export const ASKS = /action required/i // grok's title while a permission prompt waits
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
// a captured screen's state (its fixture's name, <agent>-<state>-<version>.txt) and what recognizes it; neutral: none
export const SCREEN_STATES: Record<string, (text: string, agent: string) => boolean> = {
  'chat-gone': text => CHAT_GONE.test(text),
  interrupted: escEnded,
  declined: escEnded,
  busy: (text, agent) => !!BUSY[agent]?.test(text),
}
