// C30: what a model or effort button says (the new workspace page's, the Reader's chip), pure: the pick for this
// message, else the tab's own, else its profile's, in the order --model takes them (agentCmd.ts); none: the agent's.
// A model by the name its agent gave it (agentModels), the id in the tip
import type { AgentModel } from './types.ts'

// C33: a context window in the model menu: 200k, 1M (down to a tenth: never more than it has)
export const ctxSize = (n: number) => (n >= 1e6 ? `${Math.floor(n / 1e5) / 10}M` : `${Math.floor(n / 1e3)}k`)

const cap = (s: string) => (/^[a-z]+$/.test(s) ? s[0].toUpperCase() + s.slice(1) : s) // opus, high; an id stays as it is
export function runsLabel(what: 'model' | 'effort', o: { said?: AgentModel[]; pick?: string; tab?: string; profile?: string }): { text: string; tip: string; set: boolean } {
  const from = [['pick', o.pick], ['tab', o.tab], ['profile', o.profile]].find(x => x[1]?.trim())
  if (!from) return what === 'model' ? { text: 'Agent picks', tip: 'the one the agent picks', set: false } : { text: 'Default effort', tip: "the model's own", set: false }
  const id = from[1]!.trim()
  const text = (what === 'model' && o.said?.find(m => m.id === id)?.name) || cap(id)
  const whose = from[0] === 'profile' ? 'from its profile' : ''
  return { text, tip: [id, whose].filter(Boolean).join(', '), set: true }
}

// the line under the list: it's asked, or why it couldn't be, over an earlier list too (a refresh that failed says so)
export const modelNote = ({ status, items, error }: { status: string; items: readonly unknown[]; error?: string }) =>
  status === 'loading' ? (items.length ? 'Asking for the newest…' : 'Loading models…') : error ? `Couldn't ${items.length ? 'refresh: the list is the one from before' : 'list them'}: ${error}` : status === 'ok' && !items.length ? 'No models came back: check its sign-in, or Refresh' : undefined
