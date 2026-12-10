// T12: Settings › Security › Trusted clients (daemon/clients.ts, clientLog.ts): each client's name, scopes, when it was
// made, its last call and calls today, with Rotate (it asks on the Allow card, as laki client rotate does) and Revoke
// (asks here first); its log (what it did, a filter for refusals); today's calls with a token Laki doesn't know; Add a
// client… (the command to run in your own terminal: the Allow card follows); Show its workspaces (the sidebar's filter).
// Terminals (S1): the terminals you allowed to act as you (core.ts termList), each with Revoke (its next call asks again);
// the one Laki's daemon was started from shows as started Laki and stays. What's open (shared/whatsOpen.ts): everything
// that can reach Laki from outside the window, the riskiest first, each with the one button that closes it.
import { lazy, Suspense, useEffect, useState } from 'react'
import { api, bridge } from './api'
import { Group, Says } from './SettingsKit'
import { Ghosts, ask, IconButton, Switch } from './ui'
import { RECIPE_IDS, RECIPES } from '../../shared/clientRecipes'
import { RISK_WORDS, whatsOpen } from '../../shared/whatsOpen'
import type { OpenClient, OpenFrom, OpenRow } from '../../shared/whatsOpen'
import { hc } from './text'

type Row = { bind?: true; bound?: { name: string; path: string; team?: string; script?: string }; sharedInterpreter?: true; lastScript?: string; id: string; label: string; scopes: string[]; projects?: string[]; at: number; lastAt?: number; calls?: number; today?: number; daysLeft?: number; unused?: boolean; file: string }
type Did = { at: number; method: string; target?: string; ok: boolean; why?: string; n?: number }
type Log = { lines: Did[]; unknown: { n: number; last?: number; by?: string } }
type Term = { key: string; tty: string; cmd: string; chain: string[]; at: number; lastAt: number; start?: true }
const when = (at?: number) => (at ? new Date(at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short', ...hc() }) : 'never')

export function TrustedClients({ showWorkspaces, copy }: { showWorkspaces: (label: string) => void; copy: (text: string) => void }) {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [err, setErr] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [refused, setRefused] = useState(false)
  const [log, setLog] = useState<Log | null>(null)
  const [name, setName] = useState('')
  const load = () => void api.call<Row[]>('clientList').then(setRows, (e: Error) => setErr(e.message))
  useEffect(load, [])
  // Copy config for…: a recipe's snippet (shared/clientRecipes.ts) with its token's file and the laki launcher's path
  const [bin, setBin] = useState('laki')
  useEffect(() => void api.call<{ path?: string; to: string }>('cliState').then(c => setBin(c.path ?? c.to), () => {}), [])
  const copyFor = (c: Row, id: string) => id && copy(RECIPES[id].make({ tokenFile: c.file, lakiBin: bin, name: c.label }).snippet)
  useEffect(() => {
    setLog(null)
    void api.call<Log>('clientLog', { id: open ?? undefined, refused }).then(setLog, (e: Error) => setErr(e.message))
  }, [open, refused, rows])
  const cmd = `laki client add ${JSON.stringify(name.trim() || 'My app')} --scopes create,send`
  const rotate = (c: Row) => void api.call('clientRotate', { id: c.id }).then(load, (e: Error) => setErr(e.message)) // its Allow card shows in this window
  const revoke = async (c: Row) => {
    if (await ask(`Revoke ${c.label}?`, { text: 'Its token stops working at once and its file goes. Its workspaces stay.', ok: 'Revoke', danger: true })) void api.call('clientRm', { id: c.id }).then(() => (setOpen(null), load()), (e: Error) => setErr(e.message))
  }
  return (
    <Group title="Trusted clients" hint="Apps outside Laki (an MCP server, a script) that drive it with a token of their own, within the scopes you allowed">
      {err && <p className="err small">{err}</p>}
      {rows === null ? (
        <Ghosts loading={3} />
      ) : rows.length ? (
        <table className="clients">
          <thead>
            <tr>
              <th>Name</th>
              <th>Scopes</th>
              <th>Made</th>
              <th>Last call</th>
              <th>Today</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {rows.map(c => (
              <tr key={c.id} className={open === c.id ? 'on' : ''}>
                <td>
                  <button className="link" onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={open === c.id}>
                    {c.label}
                  </button>
                  {c.bound ? <span className="muted small" data-tip={`${c.bound.path}${c.bound.team ? ` · team ${c.bound.team}` : ''}: a call from any other program is refused${c.sharedInterpreter ? `. ${c.bound.name} runs many programs: the binding is to ${c.bound.name} itself, so any script it runs may use the token` : ''}`}> · Bound to {c.bound.name}{c.bound.script && ` (${c.bound.script})`}</span> : c.bind && <span className="muted small"> · bound to the first program that uses it</span>}
                  {c.lastScript && c.lastScript !== c.bound?.script && <span className="muted small"> · last ran {c.lastScript}</span>}
                  {c.unused && <span className="muted small"> · unused 30 days</span>}
                  {c.daysLeft !== undefined && c.daysLeft <= 7 && <span className="muted small"> · ends in {c.daysLeft} days</span>}
                </td>
                <td className="small">{c.scopes.join(', ') || 'reads only'}{c.projects && <span className="muted"> · {c.projects.length} project{c.projects.length === 1 ? '' : 's'}</span>}</td>
                <td className="small">{when(c.at)}</td>
                <td className="small">{when(c.lastAt)}</td>
                <td className="small">{c.today ?? 0}</td>
                <td className="row">
                  <select className="sm" value="" aria-label={`Copy config for ${c.label}`} onChange={e => copyFor(c, e.target.value)}>
                    <option value="">Copy config for…</option>
                    {RECIPE_IDS.map(id => (
                      <option key={id} value={id}>{RECIPES[id].title}</option>
                    ))}
                  </select>
                  <button className="ghost sm" onClick={() => showWorkspaces(c.label)}>Show its workspaces</button>
                  <button className="ghost sm" onClick={() => rotate(c)}>Rotate</button>
                  <button className="ghost sm danger" onClick={() => void revoke(c)}>Revoke</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="muted small">None yet.</p>
      )}
      {open && log && (
        <div className="client-log">
          <label className="small">
            <input type="checkbox" checked={refused} onChange={e => setRefused(e.target.checked)} /> Only refusals
          </label>
          {log.lines.length ? (
            <ul className="sees-list">
              {log.lines.map((l, i) => (
                <li key={`${l.at}-${i}`} className="small">
                  <span className="muted">{when(l.at)}</span> <span className="mono">{l.method}</span>
                  {l.target && <span className="mono"> {l.target}</span>}
                  {l.n && l.n > 1 ? <span className="muted"> ×{l.n}</span> : null} {l.ok ? <span className="muted">ok</span> : <span className="err">refused: {l.why}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">{refused ? 'Nothing refused.' : 'No calls yet.'}</p>
          )}
        </div>
      )}
      {!!log?.unknown.n && (
        <p className="muted small">
          Today: {log.unknown.n} call{log.unknown.n === 1 ? '' : 's'} with a client token Laki doesn't know (revoked, rotated away or made up), the last {when(log.unknown.last)}
          {log.unknown.by ? ` from ${log.unknown.by}` : ''}.
        </p>
      )}
      <details className="sees-box">
        <summary>Add a client…</summary>
        <p className="muted small">Run this in your own terminal (not in a Laki tab); an Allow card here follows, with what it may do.</p>
        <div className="row">
          <input value={name} onChange={e => setName(e.target.value)} placeholder="Its name" aria-label="The client's name" />
          <code className="mono small">{cmd}</code>
          <IconButton icon="copy" title="Copy the command" onClick={() => copy(cmd)} />
        </div>
      </details>
    </Group>
  )
}

export function Terminals() {
  const [rows, setRows] = useState<Term[] | null>(null)
  const [err, setErr] = useState('')
  const load = () => void api.call<Term[]>('termList').then(setRows, (e: Error) => setErr(e.message))
  useEffect(load, [])
  const revoke = (t: Term) => void api.call('termRevoke', { key: t.key }).then(load, (e: Error) => setErr(e.message)) // only takes away: no ask
  if (/unknown method/.test(err)) return null // a daemon before API 212
  return (
    <Group title="Terminals" hint="Terminals outside Laki you allowed to run laki as you. One goes when it closes, or after 12 hours with no call">
      {err && <p className="err small">{err}</p>}
      {rows === null ? (
        <Ghosts loading={3} />
      ) : rows.length ? (
        <table className="clients">
          <thead>
            <tr>
              <th>Terminal</th>
              <th>Started by</th>
              <th>Allowed</th>
              <th>Last call</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {rows.map(t => (
              <tr key={t.key}>
                <td className="mono small">{t.tty}</td>
                <td className="small" title={t.chain.join(' ‹ ')}>
                  {t.cmd}
                  {t.start && <span className="muted"> · started Laki: stays allowed, no 12-hour limit</span>}
                </td>
                <td className="small">{when(t.at)}</td>
                <td className="small">{when(t.lastAt)}</td>
                <td className="row">{!t.start && <button className="ghost sm danger" onClick={() => revoke(t)}>Revoke</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="muted small">None allowed.</p>
      )}
    </Group>
  )
}

// What's open: the view's remote access, devices, Telegram, shared tabs, tunnels and never-asking profiles, with the
// trusted clients clientList gives; a row's button calls what its own page does (an ask first where that page asks)
export function WhatsOpen({ view, settings, openSec }: { view: OpenFrom; settings: { remoteLevel?: string }; openSec: (id: string) => void }) {
  const [clients, setClients] = useState<OpenClient[] | null>(null)
  const [err, setErr] = useState('')
  const load = () => void api.call<OpenClient[]>('clientList').then(setClients, (e: Error) => setErr(e.message))
  useEffect(load, [])
  const rows = whatsOpen(view, { remoteLevel: settings.remoteLevel === 'answer' ? 'answer' : undefined }, clients ?? [])
  const close = async (r: OpenRow) => {
    const a = r.act
    if ('open' in a) return openSec(a.open)
    if (a.ask && !(await ask(a.ask, { ok: a.label, danger: true }))) return
    setErr('')
    await api.call(a.call, (a.params ?? {}) as never).catch((e: Error) => setErr(e.message))
    if (r.kind === 'client') load()
  }
  const bind = (r: OpenRow) => void api.call('clientRotate', { id: r.id.slice('client:'.length) }).then(load, (e: Error) => setErr(e.message)) // its Allow card, in this window, binds it
  const when = (at?: number) => (at ? new Date(at).toLocaleDateString([], { dateStyle: 'medium' }) : 'never')
  return (
    <Group title="What's open" hint={rows.length ? `${rows.length} open: what can reach Laki from outside this window now, the riskiest first` : 'Nothing is open: no remote access, device, Telegram, client, shared tab, tunnel or profile that never asks'}>
      {err && <p className="err small">{err}</p>}
      {rows.length > 0 && (
        <ul className="open-list">
          {rows.map(r => (
            <li key={r.id} className="open-row">
              <span className={`open-risk risk-${r.risk}`}>{RISK_WORDS[r.risk]}</span>
              <span className="open-what">
                <b>{r.label}</b>
                <span className="muted small">
                  {r.since !== undefined && ` · since ${when(r.since)}`}
                  {r.kind === 'client' || r.kind === 'device' || r.lastUsed !== undefined ? ` · last used ${when(r.lastUsed)}` : ''}
                  {r.until !== undefined && ` · until ${new Date(r.until).toLocaleString([], { dateStyle: 'short', timeStyle: 'short', ...hc() })}`}
                  {r.unused && ' · unused'}
                </span>
                {r.notBound && (
                  <span className="small">
                    {' · not bound: '}
                    <button type="button" className="link" data-tip="A new token, its Allow card in this window: the program that brings it first is the only one it works for" onClick={() => bind(r)}>
                      bind it
                    </button>
                  </span>
                )}
              </span>
              <button type="button" className={'open' in r.act ? '' : 'danger'} onClick={() => void close(r)}>
                {r.act.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Group>
  )
}

// #2: another browser's sign-ins into Laki's Browsers and the Preview (SignIns.tsx: loaded as it opens)
const SignIns = lazy(() => import('./SignIns').then(m => ({ default: m.SignIns })))
export function SignInsGroup() {
  const [open, setOpen] = useState(false)
  if (!bridge?.cookieImport) return null
  return (
    <Group title="Sign-ins" hint="The sites you're signed in to in Chrome, Arc, Brave, Edge, Safari or Firefox, signed in in Laki's Browsers and the Preview too: their cookies, copied once">
      <div className="row">
        <button onClick={() => setOpen(true)}>Import from your browser…</button>
      </div>
      {open && <Suspense fallback={null}><SignIns onClose={() => setOpen(false)} /></Suspense>}
    </Group>
  )
}

// #8: the agent browser's risky steps (daemon/browserGate.ts): ask or not, the sites always allowed (✕ forgets one),
// the recent decisions
type GateLog = { at: number; ws: string; site: string; kind: string; what: string; why: string; op: string; decision: string }
const DECIDED: Record<string, string> = { once: 'allowed once', always: 'allowed, always on this site', allowed: 'allowed (always on this site)', denied: 'denied' }
export function BrowserGate({ mode, allow, onMode, onAllow, live, onLive }: { mode?: string; allow?: string[]; onMode: (m: 'off' | 'risky' | 'forms' | undefined) => void; onAllow: (l: string[] | undefined) => void; live: boolean; onLive: (on: boolean) => void }) {
  const [log, setLog] = useState<GateLog[]>()
  useEffect(() => void api.call<GateLog[]>('browserGateLog').then(setLog, () => setLog([])), [])
  return (
    <Group title="Agent browser" hint="Before an agent's step in laki browser that looks consequential (pay, send or post, delete, change an account), a card asks you: Allow once, Always on this site, Deny. A denial tells the agent not to try again and to ask you">
      <Switch className="switch-row" on={live} onChange={onLive}>
        <Says title="Live view" hint="A card in the corner of the terminals with the page after each of an agent's steps: Take over, and its last steps" />
      </Switch>
      <label className="row">
        Ask first
        <select value={mode ?? 'risky'} onChange={e => onMode(e.target.value === 'risky' ? undefined : (e.target.value as 'off' | 'forms'))}>
          <option value="risky">Risky steps</option>
          <option value="forms">Risky steps and every form sent</option>
          <option value="off">Never</option>
        </select>
      </label>
      {allow?.length ? (
        <div className="setting-box">
          {allow.map(a => (
            <div key={a} className="row-buttons">
              <span className="mono small grow">{a.replace(' ', ' · ')}</span>
              <IconButton icon="x" title="Ask again on this site" onClick={() => onAllow((l => (l.length ? l : undefined))(allow.filter(x => x !== a)))} />
            </div>
          ))}
        </div>
      ) : null}
      {log?.length ? (
        <div className="muted small">
          {log.slice(0, 10).map(l => (
            <div key={`${l.at}${l.site}`}>
              {new Date(l.at).toLocaleString()} · {l.ws}: {l.op} {l.what} on {l.site} ({l.why}): {DECIDED[l.decision] ?? l.decision}
            </div>
          ))}
        </div>
      ) : (
        <p className="muted small">No decisions yet</p>
      )}
    </Group>
  )
}
