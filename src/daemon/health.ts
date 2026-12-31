// F63: what needs attention, for the group atop Settings: the doctor's quick checks (an agent found and signed in, Laki's
// hooks run, their files read, a key left in plain text, a store of Laki's set aside) what Telegram or Slack last stopped on and the pushes that fail. No git or disk scan.
// Kept: checked a minute after the daemon starts, once a day, and as Settings opens (again: once the last is AGAIN old)
import type { HealthRow } from '../shared/types.ts'
import { HOME_ACCOUNT, PUSH_TO } from '../shared/types.ts'
import { accountUsed } from './accounts.ts'
import { botsOnToken } from './bots.ts'
import { vaultRows } from './botVault.ts'
import { tokensEnding } from './claudeSignIn.ts'
import { agentsFound, hookFilesOk, hooksRun, state } from './core.ts'
import { backupMissing } from './dataBackup.ts'
import { dir } from './dir.ts'
import { hooksDown } from './inbound.ts'
import { keysLeft } from './keychain.ts'
import { mcpShareFails } from './mcpShare.ts'
import { pushFails } from './phone.ts'
import { cutSays } from '../shared/ruleLimit.ts'
import { codexCut } from './sees.ts'
import { setAsideRows } from './setAside.ts'

const AGAIN = Number(process.env.LAKI_HEALTH_MS) || 10_000
let last: { at: number; rows: HealthRow[] } | undefined
let under: Promise<HealthRow[]> | undefined
export const health = (): Promise<HealthRow[]> => (last && Date.now() - last.at < AGAIN ? Promise.resolve(last.rows) : (under ??= check().finally(() => (under = undefined))))

// id: names the trouble, so a dismissed one shows again once it's another (another agent signed out, another reason)
async function check(): Promise<HealthRow[]> {
  const [agents, hooks] = await Promise.all([agentsFound(), hooksRun()])
  const files = hookFilesOk()
  const out = agents.filter(a => a.signedIn === false && !((a.id === 'claude' || a.id === 'codex') && accountUsed(a.id) !== HOME_ACCOUNT)).map(a => a.id) // on another account: its own sign-in says so there
  const keys = keysLeft()
  const rows: HealthRow[] = []
  if (!agents.some(a => a.found)) rows.push({ id: 'noAgent', what: 'No agent found on this Mac: install Claude Code or Codex', section: 'presets' })
  if (out.length) rows.push({ id: `signin:${out.join()}`, what: `Not signed in: ${out.join(', ')}. Run it in a terminal and sign in, or set its API key`, section: 'presets', spot: 'Accounts' })
  const hook = !hooks.ok ? hooks : !files.ok ? files : undefined
  if (hook) rows.push({ id: `hooks:${hook.why ?? ''}`, what: `Agents' hooks don't reach Laki: ${hook.why ?? 'its hook command fails'}`, section: 'presets' })
  if (keys.length) rows.push({ id: `keys:${keys.map(k => k.name).join()}`, what: `${keys.length === 1 ? 'A key is' : `${keys.length} keys are`} in plain text, not in the Keychain: ${keys.map(k => k.file).join(', ')}`, section: 'security', spot: 'Keys in plain text' })
  for (const [name, notice] of [['Telegram', state.telegram?.notice], ['Slack', state.slack?.notice]]) if (notice) rows.push({ id: `${name}:${notice}`, what: `${name}: ${notice}`, section: 'telegram' })
  // M40: a way pushes go that fails; its own notice (a token refused) says it already
  for (const f of pushFails()) if (f.to === 'webhook' || !state[f.to]?.notice) rows.push({ id: `push:${f.to}:${f.why}`, what: `${PUSH_TO[f.to]} don't get to your phone: ${f.why}`, section: f.to === 'webhook' ? 'webhook' : 'telegram' })
  // F88: a year-long setup-token near its end; the id has the week, so one put away comes back
  for (const x of tokensEnding(30)) rows.push({ id: `claudeToken:${x.id}:${Math.ceil(x.left / 7)}`, what: `${x.whose} ${x.left ? `ends in ${x.left} day${x.left === 1 ? '' : 's'}` : 'has ended'}: ${(n => (n ? `${n} bot${n === 1 ? '' : 's'} and laki consult sign` : 'laki consult signs'))(botsOnToken(x.id))} in with it. In a terminal: claude setup-token`, section: 'presets', spot: 'Accounts' })
  rows.push(...vaultRows()) // A341
  const backup = backupMissing()
  if (backup) rows.push({ ...backup, section: 'general', spot: 'Backup' })
  rows.push(...setAsideRows(dir)) // R170
  // A361: a project's rules longer than Codex reads, while it's here and on
  if (agents.some(a => a.id === 'codex' && a.found) && !state.settings?.agentsOff?.includes('codex'))
    for (const p of state.projects.filter(p => !p.kind && !p.host && !p.archived)) (c => c && rows.push({ id: `rules:${p.id}:${c.heading ?? c.size}`, what: `${p.name}'s rules (${c.at}) are too long. ${cutSays(c)}. Settings › Agents & profiles › What Codex sees has a prompt to shorten them`, section: 'presets', path: c.path }))(codexCut(p.path))
  for (const x of mcpShareFails()) rows.push({ id: `mcp:${x.project ?? ''}:${x.name}:${x.why}`, what: `Shared MCP server ${x.name} doesn't work: ${x.why}`, section: x.project ? `project:${x.project}` : 'presets', spot: 'MCP servers' }) // A345
  const down = hooksDown()
  if (down) rows.push({ id: 'hooksDown', what: `Webhooks can't be reached from the internet: ${down}. Laki keeps trying`, section: 'tunnels' }) // R185
  last = { at: Date.now(), rows }
  return rows
}
