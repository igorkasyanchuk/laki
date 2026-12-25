// U27: a profile in Settings › Agents & profiles: one row (on or off, its name, what it is in badges: shared/profileSays.ts,
// the default's mark, ⋯, a chevron) and, opened, its form (every profile's, as it was, moved here from Settings.tsx).
// ↑ ↓ between the rows, Enter or Space opens one, ⌘D duplicates it. Settings keeps the list and saves it (settingsSet)
import { type KeyboardEvent, type MouseEvent, useEffect, useState } from 'react'
import { AGENT_NAMES, AGENTS, effortsFor, FAST, SUBAGENTS, SUBAGENTS_MAX, subagentsOk, HOME_ACCOUNT, isAccountAgent, NET_NO, NET_OK, PERMS, permInArgs, SANDBOX, SANDBOX_NO, sandboxOff } from '../../shared/types'
import { capOf } from '../../shared/agentCaps'
import type { AccountView, Agent, Net, Preset } from '../../shared/types'
import { profileBadges } from '../../shared/profileSays'
import { ARGS_EG, ENV_VARS, EnvField, VarChips } from './SettingsProject'
import { HelpQ, Says } from './SettingsKit'
import { Icon, IconButton, type MenuItem, Switch } from './ui'
import { EffortPick, ModelPicker, useAgentModels } from './ModelPicker'

// what a row's menu does (Settings' list): none given, not offered
export type ProfileActs = { duplicate: () => void; makeDefault?: () => void; up?: () => void; down?: () => void; turn: (on: boolean) => void; remove?: () => void; rename: (name: string) => void }
type Props = {
  pr: Preset; open: boolean; focus: boolean; def: boolean; taken: string[] /* the other profiles' names */; accts: AccountView[]; hideSecrets?: boolean; labs?: boolean; steerAll: boolean /* Settings' Send at once: what a profile with no switch of its own does */
  set: (p: Partial<Preset>) => void; onToggle: () => void; acts: ProfileActs; menu: (e: MouseEvent, items: MenuItem[], align?: 'left' | 'right') => void
}
// the rows on the page, in order: ↑ ↓ go between them
const step = (e: KeyboardEvent<HTMLButtonElement>, d: number) => (rows => rows[rows.indexOf(e.currentTarget) + d]?.focus())([...document.querySelectorAll<HTMLButtonElement>('.settings-main .profile-row')])

// Max subagents at once (an agent's in Settings, a profile's): 1 to SUBAGENTS_MAX, empty for none of Laki's; saved on blur
// or Enter, a number out of range put back
export function SubagentsField({ label, hint, value, onChange }: { label: string; hint: string; value?: number; onChange: (n?: number) => void }) {
  return (
    <label className="switch-row">
      <Says title={label} hint={hint} />
      <input key={value ?? ''} type="number" min={1} max={SUBAGENTS_MAX} defaultValue={value ?? ''} placeholder="default" aria-label={label} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} onBlur={e => {
        const n = e.target.value.trim() ? Number(e.target.value) : undefined
        if (n !== undefined && !subagentsOk(n)) e.target.value = String(value ?? '')
        else if (n !== value) onChange(n)
      }} />
    </label>
  )
}

export function ProfileRow({ pr, open, focus, def, taken, accts, hideSecrets, labs, steerAll, set, onToggle, acts, menu }: Props) {
  // its name as typed, saved on blur or Enter (a rename isn't a save a key)
  const [name, setName] = useState(pr.name)
  useEffect(() => setName(pr.name), [pr.name])
  const save = () => (n => (n && n !== pr.name ? acts.rename(n) : setName(pr.name)))(name.trim())
  const acct = pr.account ? accts.find(v => v.agent === pr.agent && v.id === pr.account) : undefined
  const got = useAgentModels(open && pr.agent !== 'command' ? pr.agent : undefined, pr.name) // U17: its model's efforts (the picker's list, the same ask)
  const badges = profileBadges(pr, acct && (acct.id === HOME_ACCOUNT ? 'Default sign-in' : acct.name))
  const items: MenuItem[] = [
    { label: 'Duplicate', icon: 'copy', hint: '⌘D', run: acts.duplicate },
    ...(acts.makeDefault ? [{ label: 'Make default', icon: 'star' as const, run: acts.makeDefault }] : []),
    ...(acts.up ? [{ label: 'Move up', icon: 'arrowUp' as const, run: acts.up }] : []),
    ...(acts.down ? [{ label: 'Move down', icon: 'arrowDown' as const, run: acts.down }] : []),
    { label: pr.off ? 'Turn on' : 'Turn off', icon: pr.off ? 'toggleOn' : 'toggleOff', run: () => acts.turn(!!pr.off) },
    ...(acts.remove ? [{ label: 'Remove', icon: 'trash' as const, danger: true, run: acts.remove }] : []),
  ]
  const key = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') (e.preventDefault(), step(e, e.key === 'ArrowDown' ? 1 : -1))
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') (e.preventDefault(), acts.duplicate())
  }
  return (
    <div className={`preset ${pr.off ? 'off' : ''} ${open ? 'open' : ''}`}>
      <div className="row preset-head">
        <Switch on={!pr.off} onChange={acts.turn} tip={pr.off ? `${pr.name}: off, not in the pickers` : `${pr.name}: on`} />
        {open && <input className="mono" autoFocus={focus} value={name} placeholder="name" aria-label="Profile name" onChange={e => setName(e.target.value.replace(/\s+/g, '-'))} onBlur={save} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), save())} />}
        <button type="button" className="profile-row" aria-expanded={open} aria-label={`${pr.name}: ${[...badges.map(b => b.text), def && 'default'].filter(Boolean).join(', ')}`} data-tip={def ? 'The default: new workspaces start with it. Turned off or removed, it no longer is' : undefined} onClick={onToggle} onKeyDown={key}>
          {!open && <span className="mono pr-name">{pr.name}</span>}
          <span className="pr-badges">
            {badges.map(b => <span key={b.kind} className="pr-badge" data-tone={b.tone}>{b.text}</span>)}
            {def && <span className="pr-badge" data-tone="def">default</span>}
          </span>
          <Icon name={open ? 'chevronUp' : 'chevron'} />
        </button>
        <IconButton icon="more" title={`${pr.name}: more`} onClick={e => menu(e, items, 'right')} />
      </div>
      {taken.includes(name.trim()) && <p className="small pr-warn">Another profile has this name: the first one starts</p>}
      {open && (
        <>
          <div className="row">
            <select value={pr.agent} aria-label="Agent" onChange={e => set({ agent: e.target.value as Preset['agent'], model: undefined, effort: undefined, perm: undefined, fast: undefined, subagents: undefined, account: undefined })}>
              {AGENTS.map(a => (
                <option key={a} value={a}>
                  {AGENT_NAMES[a]}
                </option>
              ))}
              <option value="command">Command</option>
            </select>
          </div>
          {pr.agent !== 'command' && (
            <div className="row profile-picks">
              <ModelPicker agent={pr.agent} preset={pr.name} value={pr.model} placeholder="model: its own" defaultLabel="The agent's own" onChange={model => set({ model })} />
              <EffortPick efforts={effortsFor(got.items, pr.agent, pr.model)} value={pr.effort} onChange={effort => set({ effort })} />
              {PERMS[pr.agent] && (
                <select value={permInArgs(pr.agent, pr.args) ? '' : (pr.perm ?? '')} aria-label="Permission mode" disabled={permInArgs(pr.agent, pr.args)} data-tip={permInArgs(pr.agent, pr.args) ? 'Its flags set it' : 'How freely it acts (a workspace may pick another)'} onChange={e => set({ perm: e.target.value || undefined })}>
                  <option value="">{permInArgs(pr.agent, pr.args) ? 'mode: its flags’' : 'mode: ask first'}</option>
                  {PERMS[pr.agent]!.map(([id, label]) => (
                    <option key={id} value={id} disabled={id === 'bypassPermissions' && !!pr.sandbox} title={id === 'bypassPermissions' && pr.sandbox ? SANDBOX_NO : undefined}>
                      {label}
                      {id === 'bypassPermissions' && pr.sandbox ? ' (the sandbox is on)' : ''}
                    </option>
                  ))}
                </select>
              )}
              {PERMS[pr.agent] && (
                <HelpQ title="Permission mode" />
              )}
              {isAccountAgent(pr.agent) && (
                <select value={pr.account ?? ''} aria-label="Account" onChange={e => set({ account: e.target.value || undefined })}>
                  <option value="">account: the default</option>
                  {accts
                    .filter(v => v.agent === pr.agent)
                    .map(v => (
                      <option key={v.id} value={v.id}>
                        {v.id === HOME_ACCOUNT ? 'Default sign-in' : v.name}
                        {v.email ? ` · ${v.email}` : ''}
                      </option>
                    ))}
                </select>
              )}
            </div>
          )}
          {pr.agent === 'command' ? (
            <input className="mono" value={pr.cmd ?? ''} placeholder="aider --model sonnet" onChange={e => set({ cmd: e.target.value })} />
          ) : (
            <input className="mono" value={pr.args ?? ''} placeholder={`flags: ${ARGS_EG[pr.agent as Agent]}`} aria-label="Flags" onChange={e => set({ args: e.target.value })} />
          )}
          {pr.agent === 'command' && (labs || pr.acp) && (
            <Switch className="switch-row" on={!!pr.acp} onChange={on => set({ acp: on || undefined })}>
              <Says title="Speaks ACP (Labs)" hint="The Agent Client Protocol on its stdio (agy acp, an ACP adapter): its tabs open in the Reader, with no terminal. Laki's permission modes and sandbox aren't applied to it yet: it asks as its own settings say" />
            </Switch>
          )}
          <VarChips vars={ENV_VARS} value={(pr.agent === 'command' ? pr.cmd : pr.args) ?? ''} onChange={v => set(pr.agent === 'command' ? { cmd: v } : { args: v })} />
          {pr.agent !== 'command' && (
            // its standing instructions (core's agentCmd): on blur, as Let through, so a keystroke isn't a save
            <label className="switch-row preset-system">
              <Says title="System prompt" hint="Applies to new tabs: standing instructions on top of the project's memory, at each start" />
              <textarea key={pr.system ?? ''} defaultValue={pr.system ?? ''} rows={2} maxLength={20000} placeholder="Review only: never edit files" aria-label="System prompt" onBlur={e => e.target.value.trim() !== (pr.system ?? '') && set({ system: e.target.value.trim() || undefined })} />
            </label>
          )}
          <EnvField value={pr.env} onChange={env => set({ env: Object.keys(env).length ? env : undefined })} placeholder="env: KEY=value, one per line" />
          {hideSecrets && ( // a command profile's tabs are held back too, with no sign-in key of their own (shared/env.ts)
            <label className="switch-row">
              <Says title="Let through" hint="Secret-looking variables this profile's agent still gets, by name" />
              <input key={(pr.envAllow ?? []).join(',')} defaultValue={(pr.envAllow ?? []).join(', ')} placeholder="NPM_TOKEN, GH_TOKEN" aria-label="Variables to let through" onBlur={e => set({ envAllow: (v => (v.length ? v : undefined))(e.target.value.split(/[\s,]+/).filter(Boolean)) })} />
            </label>
          )}
          {pr.agent !== 'command' && FAST[pr.agent] && (
            <Switch className="switch-row" on={!!pr.fast} onChange={on => set({ fast: on || undefined })}>
              <Says title="Fast mode" hint="Quicker answers, at a higher price (a workspace may turn it off)" />
            </Switch>
          )}
          {pr.agent === 'codex' && (
            <label className="switch-row">
              <Says title="Context window" hint="Tokens a local model's context holds, for codex to plan by (-c model_context_window). Empty: codex's own" />
              <input key={pr.ctx ?? ''} type="number" min={2048} max={2000000} step={1024} defaultValue={pr.ctx ?? ''} placeholder="default" aria-label="Context window" onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} onBlur={e => (n => (n === undefined || (Number.isInteger(n) && n >= 2048 && n <= 2e6) ? n !== pr.ctx && set({ ctx: n }) : (e.target.value = String(pr.ctx ?? ''))))(e.target.value.trim() ? Number(e.target.value) : undefined)} />
            </label>
          )}
          {pr.agent !== 'command' && SUBAGENTS[pr.agent] && <SubagentsField label="Max subagents at once" hint="Its tabs' own, over the agent's in Settings. Empty: that one" value={pr.subagents} onChange={subagents => set({ subagents })} />}
          {SANDBOX[pr.agent as Agent] && (
            (off => (
              <Switch className="switch-row" on={!!pr.sandbox && !off} disabled={off && !pr.sandbox} onChange={on => set({ sandbox: on || undefined })}>
                <Says title="Sandbox" hint={off ? "Not with bypass permissions (its mode or its flags): that turns the agent's sandbox off" : pr.agent === 'codex' ? 'Its commands write only in the worktree and what git commit writes (never git’s hooks or config); the network stays on (laki, npm, git push)' : 'Its commands write only in the worktree and what git commit writes (never git’s hooks or config); laki runs outside it, new websites are asked about'} />
              </Switch>
            ))(sandboxOff(pr.agent, pr.perm, pr.args))
          )}
          {pr.agent !== 'command' && /Mac|Linux/.test(navigator.userAgent) && !(SANDBOX[pr.agent as Agent] && pr.sandbox) && (
            // the wrapper sandbox (shared/wrap.ts; S13: bubblewrap on Linux): only where its own sandbox is off or none
            <Switch className="switch-row" on={pr.wrap === 'macos'} onChange={on => set({ wrap: on ? 'macos' : undefined })}>
              <Says title={/Linux/.test(navigator.userAgent) ? 'Wrapper sandbox (bubblewrap)' : 'Wrapper sandbox (macOS)'} hint={/Linux/.test(navigator.userAgent) ? "Runs it under bubblewrap (bwrap: sudo apt install bubblewrap, or your distribution's): it writes only in its worktree, git's folder, temp folders and its own settings, and can't read ~/.ssh, ~/.aws, your keyrings, other agents' settings or Laki's own data. Without bwrap the agent doesn't start" : "Runs it under sandbox-exec: it writes only in its worktree, git's folder, temp folders and its own settings, and can't read ~/.ssh, ~/.aws, your keychains, other agents' settings or Laki's own data. Apple marks sandbox-exec deprecated"} />
            </Switch>
          )}
          {pr.wrap === 'macos' && !(SANDBOX[pr.agent as Agent] && pr.sandbox) && (
            // the wrapper's network: only this Mac, the listed hosts through Laki's proxy (daemon/netProxy.ts)
            <label className="switch-row">
              <Says title="Network" hint="Listed hosts: it reaches only this Mac, and through Laki the registries the project uses, GitHub, its model and what you allowed for the project; another host gets a card" />
              <select value={pr.net === 'list' ? 'list' : 'all'} onChange={e => set({ net: e.target.value === 'list' ? 'list' : undefined })}>
                <option value="all">All</option>
                <option value="list">Listed hosts</option>
              </select>
            </label>
          )}
          {pr.sandbox && NET_OK[pr.agent as Agent] && !sandboxOff(pr.agent, pr.perm, pr.args) && (
            // its sandbox's network: what this agent's sandbox can do, the rest shown off with why
            <label className="switch-row">
              <Says title="Network" hint={pr.agent === 'claude' ? 'Listed hosts: the registries the project uses, GitHub, its model and this Mac, plus what you allowed for the project; others are asked about' : 'All: its commands reach any host. Off: none'} />
              <select value={pr.net ?? 'all'} onChange={e => set({ net: e.target.value === 'all' ? undefined : (e.target.value as Net) })}>
                {(['all', 'list', 'off'] as const).map(n => (
                  <option key={n} value={n} disabled={!NET_OK[pr.agent as Agent]!.includes(n)} title={NET_NO[pr.agent as Agent]?.[n]}>
                    {n === 'all' ? 'All' : n === 'list' ? 'Listed hosts' : 'Off'}
                    {NET_NO[pr.agent as Agent]?.[n] ? ` (not in ${pr.agent === 'claude' ? 'Claude Code' : 'Codex'})` : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          {capOf(pr.agent, 'steer') === true && (
            <Switch className="switch-row" on={pr.steer ?? steerAll} onChange={on => set({ steer: on === steerAll ? undefined : on })}>
              <Says title="Send into the running turn" hint="What you send while it works goes in at once, not into Laki's queue. Its own, over Send at once if the agent supports it" />
            </Switch>
          )}
          {pr.agent === 'claude' && (
            <Switch className="switch-row" on={pr.mcpOnly === true} onChange={on => set({ mcpOnly: on || undefined })}>
              <Says title="Only Laki's MCP servers" hint="None from Claude Code's own config (~/.claude.json, a repo's .mcp.json): only the ones in Settings and the project's, and Laki's own" />
            </Switch>
          )}
          {(pr.agent === 'claude' || pr.agent === 'codex') && (
            <Switch className="switch-row" on={pr.laki !== false} onChange={on => set({ laki: on ? undefined : false })}>
              <Says title="Tell it about Laki" hint="A note at each start: it runs in Laki, can name its workspace, attach a PR, start another workspace, and keep files for you in $LAKI_STORAGE_FOLDER" />
            </Switch>
          )}
        </>
      )}
    </div>
  )
}
