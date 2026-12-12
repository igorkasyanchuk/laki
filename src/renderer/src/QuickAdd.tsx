// U28: Quick add (Settings › Agents & profiles): ready-made profiles per agent (shared/starters.ts) and from the agent's
// own list (agentModels: the one call it makes), clicked on and off, a permission mode and an account for all of them,
// added together (Settings saves them and toasts Undo). A bypass one says what it means before it's added
import { useEffect, useState } from 'react'
import { AGENT_NAMES, AGENTS, isAccountAgent, PERMS } from '../../shared/types'
import type { AccountView, Agent, Preset } from '../../shared/types'
import { COPILOT, COPILOT_INSTALL, CURSOR, CURSOR_INSTALL, INSTALL, isCopilot, isCursor } from '../../shared/install'
import { BYPASS, freeName, fromModels, hasStarter, type Starter, starterPreset, STARTERS, WRAPPED } from '../../shared/starters'
import { useModels } from './SettingsAgents'
import { Icon } from './ui'

type Tab = Agent | 'cursor' | 'copilot'
const ACP = { cursor: { p: CURSOR, i: CURSOR_INSTALL, name: 'Cursor', is: isCursor }, copilot: { p: COPILOT, i: COPILOT_INSTALL, name: 'GitHub Copilot', is: isCopilot } }
const mac = /Mac/.test(navigator.userAgent)
const n = (k: number) => `${k} profile${k === 1 ? '' : 's'}`

export function QuickAdd({ start, presets, accounts, missing, sandboxNew, onAdd, onEmpty, onClose }: {
  start?: string
  presets: Preset[]
  accounts: AccountView[]
  missing?: string[] // ponytail: not on PATH only while the daemon's own list is in use (no saved profiles); else unknown
  sandboxNew?: boolean
  onAdd: (made: Preset[]) => void
  onEmpty: (agent: Agent | 'command') => void
  onClose: () => void
}) {
  const [tab, setTab] = useState<Tab>(([...AGENTS, 'cursor', 'copilot'] as string[]).includes(start ?? '') ? (start as Tab) : 'claude')
  const [picked, setPicked] = useState<string[]>([]) // chips' names
  const [perm, setPerm] = useState('') // for all: none, as each says
  const [account, setAccount] = useState('')
  useEffect(() => (setPicked([]), setPerm(''), setAccount('')), [tab])
  const acp = tab === 'cursor' || tab === 'copilot' ? ACP[tab] : undefined
  const agent = acp ? undefined : (tab as Agent)
  const said = useModels(agent) // undefined: still asking
  // the agent's own list's: keyed apart (own:), none that is a ready-made one already
  const fixed = (agent && STARTERS[agent]) || []
  const chips: (Starter & { key: string; own?: true })[] = agent ? [...fixed.map(x => ({ ...x, key: x.name })), ...(said ? fromModels(agent, said).filter(x => !fixed.some(f => hasStarter([{ ...f, agent }], agent, x))).map(x => ({ ...x, key: `own:${x.name}`, own: true as const })) : [])] : []
  const added = (e: Starter) => !!agent && hasStarter(presets, agent, e)
  const chosen = chips.filter(e => picked.includes(e.key) && !added(e))
  const made = acp
    ? picked.length && !presets.some(x => acp.is(x)) ? [{ ...acp.p, name: freeName(acp.p.name, presets.map(x => x.name)) }] : []
    : chosen.reduce<Preset[]>((l, e) => [...l, starterPreset(e, { agent: agent!, perm: perm || undefined, account: account || undefined, mac, sandboxNew, taken: [...presets, ...l].map(x => x.name) })], [])
  const bypass = made.some(p => p.perm === BYPASS)
  const add = () => made.length && (onAdd(made), onClose())
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key === 'Escape') (e.stopImmediatePropagation(), e.preventDefault(), onClose())
      else if (e.key === 'Enter' && !(e.target instanceof Element && e.target.closest('select, button, input'))) (e.preventDefault(), add())
    }
    window.addEventListener('keydown', f, true)
    return () => window.removeEventListener('keydown', f, true)
  })
  const toggle = (name: string) => setPicked(l => (l.includes(name) ? l.filter(x => x !== name) : [...l, name]))
  const install = acp ? acp.i.cmd : agent && INSTALL[agent].cmd
  const chip = (e: Starter & { key: string }, gone: boolean) => (
    <button key={e.key} type="button" className={`qa-chip ${e.perm === BYPASS ? 'bad' : ''}`} aria-pressed={picked.includes(e.key)} disabled={gone} onClick={() => toggle(e.key)} data-tip={gone ? 'You have this profile' : undefined}>
      {e.perm === BYPASS && <Icon name="alertCircle" size={13} />}
      {e.label}
      {gone && <span className="muted"> · added</span>}
    </button>
  )
  return (
    <div className="overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="modal quick-add" role="dialog" aria-modal aria-label="Quick add">
        <h3>Quick add</h3>
        <div className="qa-tabs" role="tablist">
          {([...AGENTS, 'cursor', 'copilot'] as Tab[]).map(t => (
            <button key={t} type="button" role="tab" aria-selected={t === tab} className={missing?.includes(t) ? 'muted' : ''} onClick={() => setTab(t)}>
              {t === 'cursor' || t === 'copilot' ? ACP[t].name : AGENT_NAMES[t]}
            </button>
          ))}
        </div>
        {missing?.includes(tab) && (
          <p className="muted small">
            Not installed{install ? <>: <code>{install}</code></> : ''}. Its profiles work once it is.
          </p>
        )}
        <div className="qa-chips">
          {acp ? chip({ label: acp.name, name: acp.p.name, key: acp.p.name }, presets.some(x => acp.is(x))) : chips.filter(e => !e.own).map(e => chip(e, added(e)))}
        </div>
        {acp && <p className="muted small">Its own agent over ACP: Laki's permission modes and sandbox don't apply to it.</p>}
        {agent && (said === undefined ? (
          <p className="muted small">Asking {AGENT_NAMES[agent]}…</p>
        ) : (
          chips.some(e => e.own) && (
            <>
              <p className="muted small">From {AGENT_NAMES[agent]}'s own list</p>
              <div className="qa-chips">{chips.filter(e => e.own).map(e => chip(e, added(e)))}</div>
            </>
          )
        ))}
        {agent && made.length > 0 && (
          <div className="qa-for-all">
            {PERMS[agent] && (
              <label>
                Permission mode
                <select value={perm} onChange={e => setPerm(e.target.value)}>
                  <option value="">As each says</option>
                  {PERMS[agent]!.map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {isAccountAgent(agent) && (
              <label>
                Account
                <select value={account} onChange={e => setAccount(e.target.value)}>
                  <option value="">The default</option>
                  {accounts.filter(a => a.agent === agent).map(a => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}
        {bypass && (
          <p className="qa-warn small" role="alert">
            <Icon name="alertCircle" size={13} /> Bypass permissions never asks before it acts, and the agent's own sandbox is off in that mode.{' '}
            {mac ? 'The wrapper sandbox is on: it writes only in its worktree and temp folders.' : 'No wrapper sandbox on Linux by default (bubblewrap may be missing): nothing fences it.'}
          </p>
        )}
        {made.length > 0 && <p className="muted small mono">{made.map(p => p.name).join(', ')}</p>}
        {agent && !bypass && made.some(p => p.wrap) && WRAPPED.includes(agent) && <p className="muted small">With the wrapper sandbox (macOS), as new {AGENT_NAMES[agent]} profiles get.</p>}
        <div className="row qa-foot">
          {agent && (
            <button type="button" className="link" onClick={() => (onEmpty(agent), onClose())}>
              Empty profile
            </button>
          )}
          <button type="button" className="link" onClick={() => (onEmpty('command'), onClose())}>
            A command
          </button>
          <span className="grow" />
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="primary" disabled={!made.length} onClick={add}>
            Add {n(made.length)}
          </button>
        </div>
      </div>
    </div>
  )
}
