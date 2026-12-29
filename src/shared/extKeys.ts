// U341: an extension action's shortcut that can't fire: what a press of it runs instead, in keydown.ts' order (Laki's own
// keys, a ⌘K command given one, the first extension with it). The checker's (widgetDev.ts) and Settings › Keys'
import { cmdLive, COMMANDS, FIXED, type KeyId, KEYS, keyMap } from './keys.ts'

// normKey's Alt+Cmd+B as keys.ts writes it: ⌥⌘B
export const keyText = (k: string) => k.replace('Ctrl+', '⌃').replace('Alt+', '⌥').replace('Shift+', '⇧').replace('Cmd+', '⌘')
export const sameKey = (a: string, b: string) => !!a && keyText(a) === keyText(b)

// Laki's that act in one place only (keydown.ts bound: false elsewhere): there, not the extension; anywhere else, it
const PLACES: Partial<Record<KeyId, string>> = {
  previewPick: 'the Preview', prevPrompt: 'a Reader', nextPrompt: 'a Reader', sendNext: "an agent's box or terminal", history: 'a prompt box', askFirst: 'the New workspace page', allowAll: 'Needs you',
  diffSplit: 'a diff', reviewNext: 'the Review tab', paneLeft: 'a split tab', paneRight: 'a split tab', paneUp: 'a split tab', paneDown: 'a split tab',
}
export type ExtKey = { ext: string /* its id */; name: string; action: string; title: string; key: string; project?: string /* a repo's: only there */ }
// all: every extension's that is on, in the window's order. by: who has it; never: it can't fire at all, else where it can't
export function extKeyTaken(k: ExtKey, o: { keys?: unknown; cmdKeys?: unknown; all: ExtKey[] }): { by: string; never: boolean; says: string } | undefined {
  const own = KEYS.find(x => sameKey(keyMap(o.keys)[x.id], k.key))
  if (own) {
    const at = PLACES[own.id]
    return { by: own.label, never: !at, says: `${k.key} is Laki's own key (${own.label}): ${at ? `it fires only outside ${at}` : 'it never fires'}` }
  }
  const fixed = FIXED.find(([f]) => sameKey(f, k.key))
  if (fixed) return { by: fixed[1], never: true, says: `${k.key} is Laki's own key (${fixed[1]}): it never fires` }
  const cmd = Object.entries(cmdLive(o.cmdKeys)).find(([, c]) => sameKey(c, k.key))
  const label = cmd && COMMANDS.find(c => c.id === cmd[0])?.label
  if (label) return { by: label, never: false, says: `${k.key} is a ⌘K command's, set in Settings › Keys (${label}): it fires only where that one doesn't apply` }
  const same = (x: ExtKey) => x.ext === k.ext && x.action === k.action
  const rivals = o.all.filter(x => sameKey(x.key, k.key) && (!x.project || !k.project || x.project === k.project))
  const first = rivals.find(x => !same(x))
  if (!first) return
  const mine = rivals.findIndex(same)
  const wins = mine >= 0 && mine < rivals.indexOf(first)
  const name = `${first.name}: ${first.title}`
  return { by: name, never: !wins && !first.project, says: `${k.key} is ${name}'s too: ${wins ? `this one (${k.title}) runs, that one never` : `that one runs, this one (${k.title}) ${first.project ? 'not in its project' : 'never'}`}` }
}
