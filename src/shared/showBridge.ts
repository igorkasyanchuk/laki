// F35: how an agent's live page (laki_show html, or an HTML file that calls laki.answer) says what you picked in it. The
// daemon adds SHOW_BRIDGE to the page it serves with ?show=1 (pwaServe.ts artifactPage), and that's all the page gets of
// Laki: laki.answer(value) puts a proposal in Laki's own frame around it (renderer ShownPage.tsx), which shows the JSON
// and sends it only as you click Send. The page is sandboxed with no origin (never allow-same-origin): it can't reach
// the window, the daemon or the button. Both ends check the value here. Pure: test/show-page.test.ts
import { HIDDEN } from './types.ts'

export const SHOW_HTML_MAX = 2 << 20
export const SHOW_VALUE_MAX = 8 << 10
export const SHOW_ANSWER = /\blaki\s*\.\s*answer\s*\(/
// A69: laki.action(name, value): the same, named (a stay window's: it stays up)
export const SHOW_BRIDGE = `<script>Object.defineProperty(window, 'laki', { value: Object.freeze({ answer: v => parent.postMessage({ laki: 'showAnswer', value: v === undefined ? null : v }, '*'), action: (n, v) => parent.postMessage({ laki: 'showAnswer', action: String(n).slice(0, 200), value: v === undefined ? null : v }, '*') }) })</script>`

// the value a page proposes, as the JSON you read and the agent gets; a string says why not
export function showValue(value: unknown): { json: string } | string {
  let json: string | undefined
  try {
    json = JSON.stringify(value, null, 2)
  } catch {}
  if (json === undefined) return "it isn't JSON"
  if (new TextEncoder().encode(json).length > SHOW_VALUE_MAX) return `it's over ${SHOW_VALUE_MAX >> 10} KB`
  // JSON.stringify leaves them as they are: what you read must be what goes
  if (HIDDEN.test(json)) return 'it has hidden characters'
  return { json }
}
// a message from a window's frame: only that frame's, only an answer, only while something waits for it
export function showAnswer(e: { source: unknown; data: unknown }, frame: unknown, waits: boolean): { json: string; action?: string } | { error: string } | undefined {
  const d = e.data as { laki?: unknown; value?: unknown; action?: unknown } | null
  if (!waits || !frame || e.source !== frame || !d || typeof d !== 'object' || d.laki !== 'showAnswer') return undefined
  const v = showValue(d.value)
  return typeof v === 'string' ? { error: v } : { ...v, ...(typeof d.action === 'string' && { action: d.action.slice(0, 200) }) }
}
