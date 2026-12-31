// C60: Forward: an answer (or a selection, ⌥ held) to another agent's box or a bot's, signed with where it's from and
// fenced as its words, never yours (shared/fence.ts, as an agent's own laki send is), after what the box had; you add
// yours and send. ⌥: sent at once, a busy one's queued. App's (its Reader's and terminals'), loaded as the menu opens
import { botsOn, type View, wsShown } from '../../shared/types.ts'
import { forwarded } from '../../shared/fence.ts'
import { secretsIn } from '../../shared/secrets.ts'
import type { Call } from '../../shared/api.ts'
import { insertInto } from './drafts.ts'
import type { MenuItem } from './ui'

const FILTER_AT = 10

// me: the tab it's from
export function forwardItems(view: View, me: string, text: string, o: { call: Call; reader: (tab: string) => boolean; tab: (id: string) => void; bot: (id: string) => void; chat: (key: string, text: string) => void; toast: (t: string) => void; held?: boolean }): MenuItem[] {
  const at = (id: string) => view.workspaces.find(w => w.id === view.tabs.find(t => t.id === id)?.workspace)
  const label = (id: string) => (w => `${w ? wsShown(w) : '?'} · ${view.tabs.find(t => t.id === id)?.name ?? '?'}`)(at(id))
  const msg = forwarded(label(me), text)
  let held = !!o.held // the selection's ⌥, still down as its menu opens: no send till it's let go and pressed again
  if (held) globalThis.addEventListener?.('keyup', () => (held = false), { once: true, capture: true })
  const now = () => !held && !!(globalThis.event as MouseEvent | undefined)?.altKey // the click or the key that picked it
  const go = (name: string, f: (send: boolean) => Promise<unknown>) => () => (send => void f(send).then(() => send && o.toast(`Sent to ${name}`), (e: Error) => o.toast(`Not forwarded to ${name}: ${e.message}`)))(now())
  const tabs = view.tabs.filter(t => t.id !== me && t.kind === 'agent' && t.status !== 'exited' && !!at(t.id) && !at(t.id)!.archived)
  const bots = botsOn(view.settings) ? (view.bots ?? []).filter(b => !b.off) : []
  const items: MenuItem[] = [
    ...tabs.map((t): MenuItem => ({
      label: label(t.id),
      icon: 'agent',
      run: go(label(t.id), async send => {
        await o.call('tabDraft', { tab: t.id }) // it closed meanwhile: said, nothing written
        if (send) return o.call('send', { target: t.id, text: msg.trimEnd(), whenIdle: true, steer: true })
        await insertInto(t, msg, { reader: o.reader(t.id), save: (id, x) => o.call('tabDraft', { tab: id, ...(x !== undefined && { text: x }) }), send: p => o.call('send', p) })
        o.tab(t.id)
      }),
    })),
    ...(tabs.length && bots.length ? [null] : []),
    ...bots.map((b): MenuItem => ({
      label: b.name,
      icon: 'robot',
      run: go(b.name, async send => {
        if (secretsIn(msg).length) throw new Error('a secret in it never goes to a bot')
        if (send) return o.call('botAsk', { id: b.id, text: msg.trimEnd(), queue: true, wait: false }) // back once it has it, not at its answer
        o.chat(`bot:${b.id}`, msg)
        o.bot(b.id)
      }),
    })),
  ]
  if (!tabs.length && !bots.length) return [{ label: 'No other agent or bot is open', off: true, run: () => {} }]
  return [{ head: 'Forward to · ⌥-click sends it now' }, ...(tabs.length + bots.length > FILTER_AT ? [{ filter: 'Find an agent or a bot' } as MenuItem] : []), ...items]
}
