// F117: a script, a dev server or a long shell command that ended while nobody looked at its tab: a dot on the tab and one
// notification (settings.notifyOn.script; the phone's only with webhook.script). core.ts calls it as a tab's process exits
// and as a shell's marks (OSC 133: its exit code) or its front program (busyShells: no code) say a command is over
import { broadcast, changed, dndOn, ring, rtOf, state, viewed } from './core.ts'
import { phoneLong } from './phone.ts'
import { redact } from './share.ts'
import type { Tab } from '../shared/types.ts'
import { widgetEvent } from './widgets.ts'

export const LONG = () => Number(process.env.LAKI_SCRIPT_LONG_MS) || 30_000
const BY_HAND = new Set([129, 130, 137, 143]) // hangup, Ctrl+C, killed, ended: someone's own doing
export type End = { kind: 'script' | 'dev' | 'shell'; code?: number; ms: number }
// worth telling: a dev server's end always, a failure at any length, else one past 30 s; with no code (a shell without
// marks) past a minute; never one ended by hand
export const endWorth = (e: End, long = LONG()) => (e.code !== undefined && BY_HAND.has(e.code) ? false : e.kind === 'dev' || !!e.code || e.ms >= (e.code === undefined ? long * 2 : long))
export const spanOf = (ms: number) => (s => (s < 60 ? `${s} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`))(Math.max(1, Math.round(ms / 1000)))
export const endWords = (name: string, ws: string, e: End) => `${name} ${e.kind === 'dev' ? 'stopped' : e.code ? 'failed' : 'finished'} in ${ws}${e.code ? ` · exit ${e.code}` : ''} · ${spanOf(e.ms)}`

// a command line's program: never a variable set before it (TOKEN=… ./deploy), whose value may be a secret
export const progOf = (cmd = '') => cmd.trim().replace(/^(?:\w+=(?:"[^"]*"|'[^']*'|\\.|[^\s"'\\])*(?:\s+|$))+/, '').split(/\s/)[0]

export const endHooks: { cmd?: (tab: Tab, e: End) => void } = {} // A356: a bot that waits on it (joinShell.ts; main.ts wires it)
export function ended(tab: Tab, e: End, cmd?: string) {
  endHooks.cmd?.(tab, e)
  const ws = state.workspaces.find(w => w.id === tab.workspace)
  if (!ws || ws.archived) return
  const worth = endWorth(e)
  if (e.kind !== 'shell' || worth) widgetEvent('script.done', { script: tab.script ?? (progOf(cmd) || tab.name), ...(e.code !== undefined && { code: e.code }), secs: Math.round(e.ms / 1000) }, tab.workspace, tab)
  if (viewed(tab.id) || (!worth && !tab.bell)) return
  const bell = ring(tab)
  if (!worth && !bell) return // Do not disturb holds the bell
  rtOf(tab.id).ended = true
  changed()
  const line = cmd && redact(cmd.split('\n')[0].trim())
  const say = (name: string) => endWords(name, ws.name || ws.id, e)
  // after the view that has its dot, as a loop's (M31)
  setTimeout(() => broadcast({ ev: 'script', tab: tab.id, ws: tab.workspace, text: say(line ? (line.length > 60 ? `${line.slice(0, 59)}…` : line) : tab.name), ...(e.code && { failed: true }), ...(bell && { bell }) }), 60)
  if (!dndOn() && (bell || state.settings?.webhook?.script === true)) phoneLong(tab, say(progOf(line) || tab.name), 'script', undefined, bell) // the program's name only: a command may say more than a lock screen should
}

// a shell without marks: what it ran in front, since when (core's shellTick, every 2 s); over once it's back at its prompt
const since = new Map<string, { at: number; name: string }>()
export function shellsBusy(now: ReadonlyMap<string, string>, quiet: (tab: string, from: number) => boolean) {
  for (const [id, x] of since) {
    if (now.has(id)) continue
    since.delete(id)
    const tab = state.tabs.find(t => t.id === id)
    if (tab && !quiet(id, x.at)) ended(tab, { kind: 'shell', ms: Date.now() - x.at }, x.name)
  }
  for (const [id, name] of now) if (!since.has(id)) since.set(id, { at: Date.now(), name })
}
