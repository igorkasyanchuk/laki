// U27: a profile in a few words (Settings › Agents & profiles' rows, ai.ts profilesAsk): its model, effort, permission
// mode, account, fast mode, sandbox, the wrapper, ACP, a command's program. Never its env, flags or a command's
// arguments: a secret may be in them. Pure: test/profile-says.test.ts
import { bypassArgs, PERMS, permInArgs, type Preset } from './types.ts'

export type Badge = { kind: 'model' | 'effort' | 'perm' | 'account' | 'fast' | 'subagents' | 'sandbox' | 'wrap' | 'acp' | 'cmd'; text: string; tone?: 'bad' | 'info' }

// a command's program: its first word that isn't a NAME=value, without its folder
const program = (cmd?: string) => (cmd ?? '').trim().split(/\s+/).find(w => w && !/^[A-Za-z_][\w]*=/.test(w))?.replace(/^['"]|['"]$/g, '').split('/').pop()

export function profileBadges(p: Preset, accountName?: string): Badge[] {
  const out: Badge[] = []
  if (p.agent === 'command') {
    const prog = program(p.cmd)
    if (prog) out.push({ kind: 'cmd', text: prog })
    if (p.acp) out.push({ kind: 'acp', text: 'ACP' })
  } else {
    if (p.model) out.push({ kind: 'model', text: p.model })
    if (p.effort) out.push({ kind: 'effort', text: `${p.effort} effort` })
    const modes = PERMS[p.agent]
    const mode = modes?.find(m => m[0] === p.perm)
    // its flags set how freely it acts (agentCmd puts no mode of Laki's in): bypass if they never ask
    if (bypassArgs(p.args) || (!permInArgs(p.agent, p.args) && p.perm === 'bypassPermissions')) out.push({ kind: 'perm', text: 'bypass permissions', tone: 'bad' })
    else if (permInArgs(p.agent, p.args)) out.push({ kind: 'perm', text: 'its flags' })
    else if (mode) out.push({ kind: 'perm', text: mode[1].toLowerCase(), ...(mode[0] === 'plan' && { tone: 'info' as const }) })
    else if (modes) out.push({ kind: 'perm', text: 'asks first' })
    if (p.account) out.push({ kind: 'account', text: accountName || p.account })
    if (p.fast) out.push({ kind: 'fast', text: 'fast' })
    if (p.subagents) out.push({ kind: 'subagents', text: `${p.subagents} subagent${p.subagents === 1 ? '' : 's'}` })
    if (p.sandbox) out.push({ kind: 'sandbox', text: 'sandbox' })
  }
  if (p.wrap) out.push({ kind: 'wrap', text: 'wrapper sandbox' })
  return out
}
