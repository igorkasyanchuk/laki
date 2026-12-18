// U28: Quick add's ready-made profiles (Settings › Agents & profiles, QuickAdd.tsx): a model, an effort, a permission
// mode, fast mode, per agent; test/starters.test.ts holds each to types.ts' tables. Never args, env, cmd, envAllow or
// net: nothing that runs code or lets a secret through comes ready-made. Pure
import { type Agent, type AgentModel, FAST, isAccountAgent, PERMS, type Preset, SANDBOX } from './types.ts'

export type Starter = { label: string; name: string; model?: string; effort?: string; perm?: string; fast?: true }
export const BYPASS = 'bypassPermissions'
export const STARTERS: Partial<Record<Agent, Starter[]>> = {
  claude: [
    { label: 'Fable · high · auto', name: 'fable-high-auto', model: 'fable', effort: 'high', perm: 'auto' },
    { label: 'Fable · medium', name: 'fable-medium', model: 'fable', effort: 'medium' },
    { label: 'Opus · high', name: 'opus-high', model: 'opus', effort: 'high' },
    { label: 'Sonnet · medium · auto', name: 'sonnet-medium-auto', model: 'sonnet', effort: 'medium', perm: 'auto' },
    { label: 'Haiku · low', name: 'haiku-low', model: 'haiku', effort: 'low' },
    { label: 'Plan only', name: 'claude-plan', model: 'opus', perm: 'plan' },
    { label: 'YOLO', name: 'claude-yolo', model: 'opus', effort: 'high', perm: BYPASS },
  ],
  codex: [
    { label: 'xhigh', name: 'codex-xhigh', effort: 'xhigh' },
    { label: 'medium · auto', name: 'codex-medium-auto', effort: 'medium', perm: 'auto' },
    { label: 'Read only', name: 'codex-read-only', perm: 'plan' },
    { label: 'Fast', name: 'codex-fast', fast: true },
    { label: 'YOLO', name: 'codex-yolo', perm: BYPASS },
  ],
  gemini: [
    { label: 'Auto', name: 'agy-auto', perm: 'auto' },
    { label: 'Plan only', name: 'agy-plan', perm: 'plan' },
  ],
  pi: [{ label: 'high', name: 'pi-high', effort: 'high' }],
  // no YOLO: a bypass chip comes in the wrapper sandbox on a Mac, which hides the Keychain cursor-agent signs in with
  // (it starts at "Press any key to log in"); Run everything is still its mode to pick
  cursor: [
    { label: 'Auto-review', name: 'cursor-auto-review', perm: 'auto' },
    { label: 'Plan only', name: 'cursor-plan', perm: 'plan' },
  ],
}
// the agents a new profile of gets the wrapper sandbox on a Mac (SettingsSystem.tsx wrapNew): no sandbox of their own
export const WRAPPED: string[] = ['gemini', 'grok', 'opencode', 'pi']
export const MODEL_OK = /^(?!-)[\w.:/@[\]-]{1,120}$/ // core.ts modelCheck's
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
// the agent's own list as chips: its default model first, each with its highest and a middle effort when it names some
// (Neon · xhigh, Neon · medium · auto), else alone; 4 at most, never a model it didn't list or one modelCheck refuses
export function fromModels(agent: Agent, said: AgentModel[]): Starter[] {
  const auto = PERMS[agent]?.some(p => p[0] === 'auto')
  const out: Starter[] = []
  for (const m of [...said.filter(x => x.def), ...said.filter(x => !x.def)].filter(x => MODEL_OK.test(x.id))) {
    const e = m.efforts ?? []
    const top = e.at(-1)
    const mid = e.length > 2 ? e[Math.floor((e.length - 1) / 2)] : undefined
    const name = slug(m.name || m.id) || slug(m.id)
    if (!top) out.push({ label: m.name || m.id, name: name.slice(0, 40), model: m.id })
    else {
      out.push({ label: `${m.name || m.id} · ${top}`, name: `${name.slice(0, 30)}-${top}`, model: m.id, effort: top })
      if (mid) out.push({ label: `${m.name || m.id} · ${mid}${auto ? ' · auto' : ''}`, name: `${name.slice(0, 25)}-${mid}${auto ? '-auto' : ''}`, model: m.id, effort: mid, ...(auto && { perm: 'auto' }) })
    }
  }
  return out.slice(0, 4)
}
// a name not taken: base, else base-2, base-3… (Settings' freeProfile)
export const freeName = (base: string, taken: string[]) => (taken.includes(base) ? `${base}-${[...Array(999).keys()].find(n => n > 1 && !taken.includes(`${base}-${n}`))}` : base)
// a profile the user has that is this chip: the same agent, model, effort, mode and fast
export const hasStarter = (list: Preset[], agent: Agent, e: Starter) => list.some(p => p.agent === agent && (p.model ?? '') === (e.model ?? '') && (p.effort ?? '') === (e.effort ?? '') && (p.perm ?? '') === (e.perm ?? '') && !!p.fast === !!e.fast)
// the profile a chip saves: its name free against taken, the mode picked for all when the agent has it, the account
// only for an agent with accounts, a new install's sandbox (sandboxNew), the wrapper where wrapNew puts it. Bypass: never
// the agent's own sandbox (that mode turns it off), the wrapper on a Mac instead.
// ponytail: Linux gets no wrapper by default (bubblewrap may be missing, and the agent wouldn't start); the warning says so
export function starterPreset(e: Starter, o: { agent: Agent; perm?: string; account?: string; mac: boolean; sandboxNew?: boolean; taken: string[] }): Preset {
  const perm = o.perm && PERMS[o.agent]?.some(p => p[0] === o.perm) ? o.perm : e.perm
  const bypass = perm === BYPASS
  return {
    name: freeName(e.name, o.taken),
    agent: o.agent,
    ...(e.model && { model: e.model }),
    ...(e.effort && { effort: e.effort }),
    ...(perm && { perm }),
    ...(e.fast && FAST[o.agent] && { fast: true }),
    ...(o.account && isAccountAgent(o.agent) && { account: o.account }),
    ...(o.sandboxNew && SANDBOX[o.agent] && !bypass && { sandbox: true }),
    ...(o.mac && (bypass || WRAPPED.includes(o.agent)) && { wrap: 'macos' as const }),
  }
}
// the new ones each after the last profile of its agent (none: at the end)
export function placed(list: Preset[], made: Preset[]) {
  const out = [...list]
  for (const m of made) out.splice((i => (i < 0 ? out.length : i + 1))(out.findLastIndex(x => x.agent === m.agent)), 0, m)
  return out
}
