// Settings › Notifications, out of Settings.tsx (test/docs.test.ts SETTINGS_MAX): Quiet, macOS notifications and their
// sounds, the per-event table (macOS, card, phone, sound), the window's edge glow and the Dock's bounce
import { type ReactNode, useEffect, useState } from 'react'
import { quietUntil } from '../../shared/tray'
import type { DaySpend } from '../../shared/types'
import { BotsDailyField } from './SettingsBotsDaily'
import { botsOn, capText, COST_WARN, dayPartsSaid, type NotifyKind } from '../../shared/types'
import type { WaitKind } from '../../shared/ask'
import { api, bridge, openExternal } from './api'
import type { AppSettings } from './Settings'
import type { CliApi, CliState } from './SettingsSystem'
import { Group, Says } from './SettingsKit'
import { USAGE_AT } from './text'
import { macApp } from './themes'
import { Switch } from './ui'

const LONG_TURN: [number, string][] = [[0, 'Off'], [30, '30 min'], [60, '1 h'], [120, '2 h'], [240, '4 h']]
const SOUNDS = ['Basso', 'Blow', 'Bottle', 'Frog', 'Funk', 'Glass', 'Hero', 'Morse', 'Ping', 'Pop', 'Purr', 'Sosumi', 'Submarine', 'Tink']
const QUIET_FOR: [number, string][] = [[30, '30 minutes'], [60, '1 hour'], [120, '2 hours'], [240, '4 hours'], [480, '8 hours']] // Quiet's default length

// Follow macOS Focus: there's no API for the Focus state (and Laki reads no private files), so a Shortcuts personal
// automation runs laki quiet on / off as a Focus turns on and off. The two commands with the launcher's full path (a
// Shortcuts shell has no PATH of yours): Copy each; Open Shortcuts. macOS only
function FocusQuiet({ cli }: { cli: CliApi }) {
  const [st, setSt] = useState<CliState | null>(null)
  const [copied, setCopied] = useState('')
  useEffect(() => void cli.state().then(setSt, () => {}), [])
  const bin = st?.path ?? st?.to
  const cmd = (on: boolean) => `${!bin ? 'laki' : /^[\w./-]+$/.test(bin) ? bin : `'${bin.replace(/'/g, `'\\''`)}'`} quiet ${on ? 'on' : 'off'}` // a shell's: quoted as it can't expand
  const copy = (t: string) => void navigator.clipboard?.writeText(t).then(() => (setCopied(t), setTimeout(() => setCopied(''), 1500)))
  return (
    <details className="focus-quiet">
      <summary>
        <Says title="Follow macOS Focus" hint="Quiet turns on and off with a Focus, through a Shortcuts automation" />
      </summary>
      {!st?.path && <p className="muted small">First install the command line tool (General › Developer).</p>}
      <ol className="small">
        <li>
          In Shortcuts, open Automation and add a personal automation: <b>Focus</b>, pick one (Do Not Disturb, Work…), <b>When Turning On</b>, Run Immediately.
        </li>
        <li>Add the action <b>Run Shell Script</b> with this line:</li>
      </ol>
      {[true, false].map(on => (
        <div key={String(on)} className="focus-cmd">
          {!on && (
            <ol className="small" start={3}>
              <li>Add a second automation for <b>When Turning Off</b>, with this line:</li>
            </ol>
          )}
          <code>{cmd(on)}</code>
          <button type="button" className="link small" onClick={() => copy(cmd(on))}>
            {copied === cmd(on) ? 'Copied' : 'Copy'}
          </button>
        </div>
      ))}
      <button type="button" className="link small" onClick={() => openExternal('shortcuts://')}>
        Open Shortcuts
      </button>
    </details>
  )
}

export function NotifySection({ s, set, day, quiet, cli, openSec }: { s: AppSettings; set: (k: Partial<AppSettings>) => void; day?: DaySpend; quiet?: { until?: number; set: (o: { off?: true; minutes?: number }) => void }; cli?: CliApi; openSec: (id: string) => void }) {
  const [blocked, setBlocked] = useState(false) // macOS shows none of Laki's notifications (main's cards.ts), as it opened
  useEffect(() => void bridge?.notifyBlocked?.().then(setBlocked), [])
  const [longTyped, setLongTyped] = useState(false) // Custom picked: its field stays while a typed number passes through a preset's (30 on the way to 300)
  const longOwn = longTyped || !LONG_TURN.some(([m]) => m === (s.longTurn ?? 0))
  return (
    <>
      <h2>Notifications</h2>
      <Group title="Notifications" hint="Where each thing tells you. Phone pushes are set up in their own section">
      <div className="setting-box">
        {quiet && (
          <label className="switch-row">
            <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <select aria-label="Quiet for" value={s.quietMinutes ?? 60} onChange={e => set({ quietMinutes: Number(e.target.value) })}>
                {QUIET_FOR.map(([m, t]) => (
                  <option key={m} value={m}>{t}</option>
                ))}
              </select>
              {quiet.until ? <button type="button" onClick={() => quiet!.set({ off: true })}>End now</button> : <button type="button" onClick={() => quiet!.set({ minutes: s.quietMinutes ?? 60 })}>Start</button>}
            </span>
            <Says title={quiet.until ? `Quiet ${quietUntil(quiet.until)}` : 'Quiet'} hint="No notifications, sounds, cards or phone pushes for a while. Asks still show in Needs you, and laki alert still shows. As it ends, one summary of what happened. Also in the menu bar's menu, ⌘K and laki quiet." />
          </label>
        )}
        {quiet && cli && macApp() && <FocusQuiet cli={cli} />}
        {macApp() && (
          <Switch className="switch-row" on={s.autoRecording === true} onChange={v => set({ autoRecording: v })}>
            <Says title="While sharing the screen" hint="Recording mode, Broadcast mode and Quiet turn on as you share or record the screen (Zoom, Screen Sharing, ⌘⇧5) and off as you stop; one you turned on yourself stays. The menu bar's Pause Once skips this share" />
          </Switch>
        )}
        {/* Broadcast mode: set at once (as ⌘K's and the menu bar's), never by this page's Save (Dialogs' onSave leaves it out) */}
        <Switch className="switch-row" on={s.broadcast === true} onChange={v => (set({ broadcast: v }), void api.call('settingsSet', { broadcast: v }).catch((e: Error) => console.warn(`broadcast: ${e.message}`)))}>
          <Says title="Broadcast mode" hint="Covers keys, tokens, emails, IP addresses and your account name in folder paths wherever Laki draws them: chats, the prompt box as you type, file previews, Settings. Only what's drawn: the agent, Copy and files get the real text. Terminals are covered as drawn; text you select and copy there is still the real text. Also in ⌘K and the menu bar." />
        </Switch>
        <Switch className="switch-row" on={s.notify !== false} onChange={v => set({ notify: v })}>
          <Says title="macOS notifications" hint="When an agent off screen waits or finishes, or CI keeps failing. A workspace's or tab's menu mutes just it." />
        </Switch>
        {blocked && s.notify !== false && (
          <p className="warn small">
            macOS doesn't show Laki's notifications{' '}
            <button type="button" className="small" onClick={() => bridge?.notifySettings?.()}>
              Open System Settings
            </button>
          </p>
        )}
        <Switch className="switch-row" on={s.coldHint !== false} onChange={v => set({ coldHint: v })}>
          <Says title="Cache went cold" hint="Under a Claude Code or Codex chat's box: its context is big and its prompt cache has expired, so the next message reads it all again at the higher price. Trim and fork or New session from there; it never stops you sending" />
        </Switch>
        <Switch className="switch-row" on={s.warmCompact === true} onChange={v => set({ warmCompact: v })}>
          <Says title="Compact before the cache goes cold" hint="A big Claude Code chat nobody is at gets /compact once, 2 minutes before its prompt cache expires, so your next message reads a short summary instead of it all. Never while you type or its box has a draft; never Codex" />
        </Switch>
        <Switch className="switch-row" on={s.bgHold === true} onChange={v => set({ bgHold: v })}>
          <Says title="Wait for background work" hint="A turn that ends while its agent's background tasks (shells, subagents) still run says Working in the background, and tells you it's done once they end (20 minutes on, all the same). A failed turn tells you at once. Needs you, the Dock count and phone pushes wait too" />
        </Switch>
        <label className="switch-row">
          <select value={s.notifySound ?? ''} disabled={s.notify === false} onChange={e => set({ notifySound: e.target.value })}>
            <option value="">Default</option>
            <option value="none">None</option>
            {SOUNDS.map(x => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <Says title="Sound" hint="macOS notifications' sound, as in System Settings › Sound" />
        </label>
        <label className="switch-row">
          <select value={s.needsSound ?? ''} disabled={s.notify === false} onChange={e => set({ needsSound: e.target.value })}>
            <option value="">Same as finished</option>
            <option value="none">None</option>
            {SOUNDS.map(x => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <Says title="Needs you sound" hint="When an agent asks you something or wants a permission: a sound of its own tells you by ear to come now" />
        </label>
      </div>
      {(() => {
        // the per-event switches as a table: a row per event, a column per place; a cell only where a setting is
        const mac = s.notify !== false
        const push = !!(s.webhook?.url || s.webhook?.format === 'webpush')
        const kind = (k: NotifyKind, what: string) => <Switch on={s.notifyOn?.[k] !== false} disabled={!mac} tip={`${what}: macOS`} onChange={v => set({ notifyOn: { ...s.notifyOn, [k]: v } })} />
        const phone = (k: 'waiting' | 'done' | 'script', on: boolean, what: string) => <Switch on={on} disabled={!push} tip={push ? `${what}: Phone` : 'Set up Phone pushes first'} onChange={v => set({ webhook: { ...s.webhook, [k]: v } })} />
        // an agent waiting for you, a row per kind (shared/ask.ts waitKind): each unset as An agent waits for you was
        const waitOn = s.notifyOn?.waiting !== false
        const waitRow = (k: WaitKind, what: string, tip: string): [ReactNode, ReactNode?, ReactNode?, ReactNode?, ReactNode?] => {
          const r = s.waitRows?.[k]
          const setRow = (x: { mac?: boolean; sound?: string }) => set({ waitRows: { ...s.waitRows, [k]: { ...r, ...x } } })
          return [
            <span data-tip={tip}>{what}</span>,
            <Switch on={r?.mac ?? waitOn} disabled={!mac} tip={`${what}: macOS`} onChange={v => setRow({ mac: v })} />,
            undefined,
            <Switch on={s.webhook?.waits?.[k] ?? s.webhook?.waiting !== false} disabled={!push} tip={push ? `${what}: Phone` : 'Set up Phone pushes first'} onChange={v => set({ webhook: { ...s.webhook, waits: { ...s.webhook?.waits, [k]: v } } })} />,
            <select aria-label={`${what}: sound`} value={r?.sound ?? ''} disabled={!mac} onChange={e => (setRow({ sound: e.target.value || undefined }), e.target.value && e.target.value !== 'none' && bridge?.sound?.(e.target.value))}>
              <option value="">Needs you sound</option>
              <option value="none">None</option>
              {SOUNDS.map(x => (
                <option key={x}>{x}</option>
              ))}
            </select>,
          ]
        }
        const rows: [ReactNode, ReactNode?, ReactNode?, ReactNode?, ReactNode?][] = [
          waitRow('perm', 'An agent asks permission', 'A command to run or a file to change, for you to allow'),
          waitRow('ask', 'An agent asks a question', 'A choice to pick or a plan to approve'),
          waitRow('wait', 'An agent waits', 'A turn that stopped for you with nothing to answer'),
          ['A turn finished', kind('done', 'A turn finished'), undefined, phone('done', s.webhook?.done === true, 'A turn finished')],
          // CI's over to you (pr.ts overToYou) is a plain wait: the same switch as An agent waits
          [<span data-tip="The same switch as An agent waits">CI keeps failing</span>, waitRow('wait', 'CI keeps failing', '')[1]],
          [<span data-tip="A review asked for with no answer, or a check that runs too long (Pull requests › Checks says how long)">A PR is stuck</span>, kind('prStuck', 'A PR is stuck')],
          ['A plan limit is hit', kind('limit', 'A plan limit is hit')],
          [<span data-tip="A script that failed or ran past 30 seconds, a dev server that stopped by itself, a long command in a terminal; not one you stopped or watch">A script or long command ended</span>, kind('script', 'A script or long command ended'), undefined, phone('script', s.webhook?.script === true, 'A script or long command ended')],
          [<span data-tip="The same command failing with the same error 3 times in a row, or 5 times in one turn (Claude Code's hooks say so). Needs you shows it either way. Off: no phone push for it either">An agent loops</span>, <Switch on={s.notifyOn?.loop !== false} tip="Tell me when an agent loops: macOS, and the phone when you're away" onChange={v => set({ notifyOn: { ...s.notifyOn, loop: v } })} /* not kind's: it holds the phone's push too, macOS notifications off or not */ />],
          [
            <span className="nt-when">
              A plan limit is
              <select aria-label="Plan limit at" value={s.usageAt ?? USAGE_AT} onChange={e => set({ usageAt: Number(e.target.value) })}>
                {[75, 90, 95].map(x => (
                  <option key={x} value={x}>{x}%</option>
                ))}
              </select>
              used
            </span>,
            kind('usage', 'A plan limit is nearly used'),
          ],
          [
            <span className="nt-when">
              A turn runs longer than
              {longOwn && <input type="number" min={1} style={{ width: 70 }} aria-label="Minutes" value={s.longTurn} onChange={e => set({ longTurn: Math.max(1, Number(e.target.value) || 1) })} />}
              <select aria-label="Tell me when a turn runs longer than" value={longOwn ? -1 : (s.longTurn ?? 0)} onChange={e => (v => (setLongTyped(v < 0), set({ longTurn: v < 0 ? s.longTurn || 90 : v })))(Number(e.target.value))}>
                {LONG_TURN.map(([m, t]) => (
                  <option key={m} value={m}>{t}</option>
                ))}
                <option value={-1}>Custom (minutes)</option>
              </select>
            </span>,
          ],
          [
            <span className="nt-when">
              <Switch on={s.costWarn?.on === true} tip="Its cost turns yellow, then red, in the status bar and the sidebar, and Laki tells you once at each amount. A project can set its own (Settings › its name)" onChange={v => set({ costWarn: { ...COST_WARN, ...s.costWarn, on: v } })} />
              A workspace costs over $
              {(['yellow', 'red'] as const).map((k, i) => (
                <span key={k} className="nt-when">
                  {i > 0 && ', then $'}
                  <input type="number" min={0.01} step={1} style={{ width: 64 }} aria-label={`Cost warning: ${k}`} disabled={s.costWarn?.on !== true} defaultValue={s.costWarn?.[k] ?? COST_WARN[k]} onChange={e => Number(e.target.value) > 0 && set({ costWarn: { ...COST_WARN, ...s.costWarn, [k]: Number(e.target.value) } })} />
                </span>
              ))}
            </span>,
          ],
          [
            <span className="nt-when">
              <label className="nt-when">
              Spend cap for a workspace with none
              <input style={{ width: 96 }} aria-label="Spend cap for a workspace with none" placeholder="none" data-tip="Past it, what its agents get next waits, and Laki asks. Dollars ($5) or tokens (2M tokens). A workspace, profile or project can set its own" defaultValue={s.cap && typeof s.cap === 'object' && capText(s.cap) !== 'none' ? capText(s.cap) : ''} onBlur={e => e.target.value.trim() !== e.target.defaultValue && set({ cap: e.target.value.trim() || null })} />
              </label>
              <label className="nt-when">
              Daily spend cap $
              <input type="number" min={1} step={1} style={{ width: 64 }} aria-label="Daily spend cap" placeholder="none" data-tip="Agents, bots, Laki AI and workflows together. Past it, Laki holds what you send and what it starts by itself till tomorrow, or till you raise it" defaultValue={s.dayCap ?? ''} onBlur={e => e.target.value !== e.target.defaultValue && set({ dayCap: Number(e.target.value) || null })} />
              </label>
              {s.dayCap && day && <span className={`small ${day.over ? 'warn' : 'muted'}`}>{`Today ${day.guess ? '~' : ''}$${day.usd.toFixed(2)} of $${day.cap}${dayPartsSaid(day.parts) && `: ${dayPartsSaid(day.parts)}`}`}</span>}
              <label className="nt-when">
              Spend cap for 10 minutes $
              <input type="number" min={1} step={1} style={{ width: 64 }} aria-label="Spend cap for 10 minutes" placeholder="none" data-tip="Past it, new turns wait till it's under that again, with one push; a running turn alone pauses the rest only at twice it. Empty: none" defaultValue={s.burnCap || ''} onBlur={e => e.target.value !== e.target.defaultValue && set({ burnCap: Number(e.target.value) || null })} />
              </label>
              <Switch on={s.capStop === true} onChange={v => set({ capStop: v })} tip="Off, a turn at work ends first and the next one waits. A bot's own Spend a day and month always stop its turns">Stop a turn at its cap</Switch>
            </span>,
          ],
          [
            <label className="nt-hold">
              Hold a finished turn that adds a line with one of these, until you keep it or undo it
              <textarea className="mono" rows={3} spellCheck={false} maxLength={4000} aria-label="Risk Hold phrases" defaultValue={(s.riskHold ?? []).join('\n')} placeholder={'DROP TABLE\nrm -rf\npush --force'} data-tip="A phrase a line, any case, whole words; a test's file never counts. Laki then asks Keep or Undo turn before it says the turn is done (Claude Code and Codex)" onBlur={e => (l => set({ riskHold: l.length ? l : undefined }))([...new Set(e.target.value.split('\n').map(x => x.trim()).filter(Boolean))].slice(0, 50))} />
            </label>,
          ],
          [
            'A timer ended',
            <Switch on={s.timerAlert === 'notification'} tip="A timer ended: macOS (off: Laki's own dialog, which stays until you close it)" onChange={v => set({ timerAlert: v ? 'notification' : 'dialog' })} />,
            undefined,
            undefined,
            <select aria-label="A timer ended: sound" value={s.timerSound ?? 'Glass'} onChange={e => (set({ timerSound: e.target.value }), e.target.value !== 'none' && bridge?.sound?.(e.target.value))}>
              <option value="none">None</option>
              {SOUNDS.map(x => (
                <option key={x}>{x}</option>
              ))}
            </select>,
          ],
        ]
        return (
          <div className="nt-wrap">
            <table className="nt-table">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">macOS</th>
                  <th scope="col">Card on screen</th>
                  <th scope="col">
                    {push ? 'Phone' : (
                      <button type="button" className="link" onClick={() => openSec('webhook')} data-tip="Set up Phone pushes: then these switches work">
                        Phone
                      </button>
                    )}
                  </th>
                  <th scope="col">Sound</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([when, ...cells], i) => (
                  <tr key={i}>
                    <th scope="row">{when}</th>
                    {[0, 1, 2, 3].map(j => (
                      <td key={j}>{cells[j]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      })()}
      <p className="muted small">A turn running long tells you on macOS, and on your phone when pushes are on. Cards on screen are a workspace's: its ⋯ › Workspace › Important. A workspace's or tab's menu mutes just it.</p>
      <div className="setting-box">
        <Switch className="switch-row" on={s.edgeGlow === true} onChange={v => set({ edgeGlow: v })}>
          <Says title="Glow the window's edge when an agent waits" hint="While an agent in another tab waits for you and Laki is in use. A thin line instead with reduced motion; none in a flat look or on a phone." />
        </Switch>
        {botsOn(s) && <BotsDailyField value={s.botsDaily} onChange={v => set({ botsDaily: v })} /> /* M52 */}
        <Switch className="switch-row" on={s.reviewsFor === true} onChange={v => set({ reviewsFor: v })}>
          <Says title="Reviews for you" hint="Needs you lists the open PRs in your projects' repositories that ask for your review, each with Review. Off, Laki doesn't ask GitHub for them." />
        </Switch>
        <Switch className="switch-row" disabled={s.reviewsFor !== true} on={s.reviewsFor === true && s.reviewsCount === true} onChange={v => set({ reviewsCount: v })}>
          <Says title="Count reviews asked of you" hint={s.reviewsFor === true ? "The PRs under Needs you › Reviews for you count on the Dock's icon and in the menu bar too." : 'With Reviews for you on: they count on the Dock\'s icon and in the menu bar too.'} />
        </Switch>
        {bridge?.bounce && (
          <Switch className="switch-row" on={s.dockBounce !== false} onChange={v => set({ dockBounce: v })}>
            <Says title="Bounce the Dock icon" hint="Once, when a workspace starts waiting on you and Laki isn't in front. Not for a muted workspace, nor while quiet unless it's important." />
          </Switch>
        )}
      </div>
      </Group>
    </>
  )
}
