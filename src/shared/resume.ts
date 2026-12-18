// A tab's chat outside Laki: the command that goes on with it in a plain terminal (a tab's Copy resume command, `laki tab
// <tab> --session`), as agentCmd resumes it. Claude Code looks for a chat by the folder it ran in, so the command is for a
// terminal in the workspace's folder. Pure: test/resume.test.ts
import type { Tab } from './types.ts'

const SAFE = /^[\w@%+=:,./-]+$/
const q = (s: string) => (SAFE.test(s) ? s : `'${s.replaceAll("'", "'\\''")}'`)
const CMD: Record<string, (id: string) => string> = {
  claude: id => `claude --resume ${id}`,
  codex: id => `codex resume ${id}`,
  gemini: id => `agy --conversation=${id}`,
  grok: id => `grok --resume ${id}`,
  opencode: id => `opencode --session ${id}`,
  pi: id => `pi --session ${id}`,
  cursor: id => `cursor-agent --resume ${id}`,
}
// dir: its account's folder, when it's on one added in Laki (the chat is kept there). None: no chat yet, an agent with no
// resume of its own (ACP), or an id that isn't one (it came from the agent: never a flag, nor a shell's word)
export function resumeCmd(t: Pick<Tab, 'preset' | 'resumeId'>, dir?: string): string | undefined {
  const id = t.resumeId
  const cmd = t.preset && Object.hasOwn(CMD, t.preset) ? CMD[t.preset] : undefined
  if (!id || !cmd || !/^[A-Za-z0-9][\w.:-]{0,199}$/.test(id)) return
  const env = dir && (t.preset === 'claude' ? 'CLAUDE_CONFIG_DIR' : t.preset === 'codex' ? 'CODEX_HOME' : undefined)
  return `${env ? `${env}=${q(dir)} ` : ''}${cmd(id)}`
}
