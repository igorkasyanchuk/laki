// A ```laki-ui block in an answer (an agent's in the Reader; F15: Laki AI's and a bot's in their chat, Ai.tsx Message):
// UI kit JSON (an element, or { "ui": element, "data": {…} }) drawn with the kit's own controls, as an extension's are
// (a shadow root, the sanitizer, uiBehave): a table, choices, stats… What specOf (shared/uiBlock.ts) refuses: the code.
// A button's do send: the Reader's puts its prompt to that agent (your pick); a chat's (chat) sends it when it is the
// button's label, else puts it in the box for you to read; copy copies; a link opens in the browser; the rest (new,
// terminal, ai, browse, an action) does nothing here. inert: no clicks at all (a Laki line's quoted text)
import { useEffect, useMemo, useRef } from 'react'
import { openExternal } from './api'
import { said } from './text'
import { ask } from './ui'
import { clean } from './Widgets'
import { uiBehave, WIDGET_CSS } from '../../shared/widget'
import { uiHtml } from '../../shared/widgetUi'
import { sendOrFill, specOf } from '../../shared/uiBlock'
import { HIDDEN } from '../../shared/types'

// in an answer, a table's columns as wide as their words (the kit's first one takes the rest: a sidebar's name), a long
// cell wrapped at its spaces, nothing cut; wider than the chat, it scrolls sideways (.k-table's overflow)
const ANSWER_CSS = `.k-table table { width: auto; min-width: 0; }
.k-table :is(th, td), .k:not([data-line]) .k-table :is(th, td):first-child:not(.wrap) { width: auto; max-width: 480px; white-space: normal; overflow-wrap: break-word; }`
export type ChatUi = { send: (text: string) => void; fill: (text: string) => void; chat?: string /* V22: whose media it may show (aiMedia) */ }

export function UiBlock({ json, onSend, chat, inert }: { json: string; onSend?: (text: string) => void; chat?: ChatUi; inert?: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const spec = useMemo(() => specOf(json), [json])
  const to = useRef({ onSend, chat })
  to.current = { onSend, chat }
  useEffect(() => {
    if (!spec || !host.current) return
    const root = host.current.shadowRoot ?? host.current.attachShadow({ mode: 'open' })
    root.replaceChildren(Object.assign(document.createElement('style'), { textContent: WIDGET_CSS + ANSWER_CSS }), clean(uiHtml(spec.ui, { data: spec.data, config: {} }, { full: true, hide: { refresh: true, at: true } })))
    if (inert) {
      const no = (e: Event) => e.preventDefault()
      root.addEventListener('click', no, true)
      return () => root.removeEventListener('click', no, true)
    }
    // a chat's send button says what a click does
    if (to.current.chat)
      for (const b of root.querySelectorAll<HTMLElement>('[data-do]')) {
        const c = (() => { try { return JSON.parse(b.getAttribute('data-do') || 'null') as { do?: string; prompt?: string } | null } catch { return null } })()
        const label = (b.getAttribute('data-label') || b.textContent || b.getAttribute('aria-label') || '').trim()
        if (c?.do === 'send' && typeof c.prompt === 'string' && c.prompt.trim()) b.title = sendOrFill(label, c.prompt) === 'send' ? `Sends “${c.prompt.trim()}”` : `Puts “${c.prompt.trim()}” in the box to send`
      }
    return uiBehave(root, m => {
      const cmd = m.cmd as { do?: string; prompt?: string } | undefined
      if (m.laki === 'do' && cmd?.do === 'send' && typeof cmd.prompt === 'string' && cmd.prompt.trim()) {
        const { onSend, chat } = to.current
        const text = cmd.prompt.trim()
        if (chat) return ((sendOrFill(typeof m.label === 'string' ? m.label : '', text) === 'send' ? chat.send : chat.fill)(text), true)
        return (onSend?.(text), true)
      }
      // a copy of words the block shows: at once; else (a button whose label isn't what it copies, a hidden character)
      // you see what it would copy first, on a card: an answer can't put a command you didn't read in your clipboard
      if (m.laki === 'copy' && typeof m.text === 'string') {
        const text = m.text
        const seen = !HIDDEN.test(text) && !!text.trim() && (root.textContent ?? '').includes(text.trim())
        if (!seen && (text.length > 2000 || HIDDEN.test(text))) return
        void said((seen ? Promise.resolve(true) : ask('Copy this?', { text, ok: 'Copy' })).then(ok => (ok ? navigator.clipboard.writeText(text) : undefined)), "Couldn't copy")
      }
      if (m.laki === 'open' && typeof m.url === 'string' && (to.current.chat ? /^https:\/\//i : /^https?:\/\//i).test(m.url)) openExternal(m.url) // a chat's: https only
    })
  }, [spec, inert])
  if (!spec)
    return (
      <pre>
        <code>{json}</code>
      </pre>
    )
  return <div ref={host} className="widget-body rd-ui" />
}
