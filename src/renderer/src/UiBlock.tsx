// A ```laki-ui block in an answer (an agent's in the Reader; F15: Laki AI's and a bot's in their chat, Ai.tsx Message):
// UI kit JSON (an element, or { "ui": element, "data": {…} }) drawn with the kit's own controls, as an extension's are
// (a shadow root, the sanitizer, uiBehave): a table, choices, stats… What specOf (shared/uiBlock.ts) refuses: the code.
// A button's do send: a chat's (chat) or the Reader's (onSend, onFill) sends its prompt when it is the button's label,
// else shows it whole under the block, Send and Edit (the box) beside it (U360: ours, out of the shadow root, so the
// answer can't cover, restyle or press them); a window's (onSend alone) goes at once; copy copies; a link opens in the browser (S30: asked first when the block doesn't name its site; its title says where it goes); the rest (new,
// terminal, ai, browse, an action) does nothing here. inert: no clicks at all (a Laki line's quoted text)
import { useEffect, useMemo, useRef, useState } from 'react'
import { openExternal } from './api'
import { said } from './text'
import { ask } from './ui'
import { useKit } from './kit'
import { clean, KitFailed } from './Widgets'
import { gatePics } from './webPics'
import { uiBehave } from '../../shared/widget'
import { openUrlCheck, runsOff, sendsNow, uiValue } from '../../shared/uiBlock'
import { HIDDEN, showHidden } from '../../shared/types'
import './uiblock.css'

// in an answer, a table's columns as wide as their words (the kit's first one takes the rest: a sidebar's name), a long
// cell wrapped at its spaces, nothing cut; wider than the chat, it scrolls sideways (.k-table's overflow)
const ANSWER_CSS = `.k-table table { width: auto; min-width: 0; }
.k-table :is(th, td), .k:not([data-line]) .k-table :is(th, td):first-child:not(.wrap) { width: auto; max-width: 480px; white-space: normal; overflow-wrap: break-word; }
.k-pic-ask { display: inline-block; max-width: 100%; padding: 6px 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border: 1px dashed var(--line); border-radius: var(--radius); background: none; color: var(--muted); font: inherit; font-size: 12px; cursor: pointer; }
.k-pic-ask:hover { color: var(--fg); }`
export type ChatUi = { send: (text: string) => void; fill: (text: string) => void; chat?: string /* V22: whose media it may show (aiMedia) */ }

// trusted: sites a link opens without asking (the Reader's: its repo's)
// onRun (A45): a popup's: what a control runs goes there (action, its argument: a form's fields as an object), and its
// promise ends the button's wait; with none, what runs an action is off and says why
export function UiBlock({ json, onSend, onFill, onRun, chat, inert, trusted }: { json: string; onSend?: (text: string) => void; onFill?: (text: string) => void; onRun?: (action: string, value: unknown) => Promise<unknown>; chat?: ChatUi; inert?: boolean; trusted?: readonly string[] }) {
  const host = useRef<HTMLDivElement>(null)
  const { kit, failed } = useKit()
  const spec = useMemo(() => kit?.specOf(json), [json, kit])
  const to = useRef({ onSend, onRun, chat, trusted, fills: !!(chat || onFill) })
  to.current = { onSend, onRun, chat, trusted, fills: !!(chat || onFill) }
  const [say, setSay] = useState<{ text: string }>() // U360: a button's prompt you're reading
  const gone = useRef<typeof say>(undefined) // sent or edited: once, two clicks in one go too
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => void (say && box.current?.scrollIntoView({ block: 'nearest' })), [say])
  const act = (f?: (text: string) => void) => say && gone.current !== say && ((gone.current = say), setSay(undefined), f?.(say.text))
  useEffect(() => {
    setSay(undefined)
    if (!kit || !spec || !host.current) return
    const root = host.current.shadowRoot ?? host.current.attachShadow({ mode: 'open' })
    const drawn = clean(kit.uiHtml(spec.ui, { data: spec.data, config: {} }, { full: true, hide: { refresh: true, at: true } }))
    gatePics(drawn) // no picture from elsewhere by itself
    root.replaceChildren(Object.assign(document.createElement('style'), { textContent: kit.WIDGET_CSS + ANSWER_CSS }), drawn)
    if (inert) {
      const no = (e: Event) => e.preventDefault()
      root.addEventListener('click', no, true)
      return () => root.removeEventListener('click', no, true)
    }
    // S30: the words you see (a closed details' aren't), and where each link goes, before its own tip
    const words = () => [...root.children].map(x => (x instanceof HTMLElement && x.localName !== 'style' ? x.innerText : '')).join('\n')
    const check = (label: string, url: string) => openUrlCheck(label, words(), url, to.current.trusted, !!to.current.chat)
    for (const a of root.querySelectorAll<HTMLElement>('a[href], [data-open]')) {
      const res = check('', a.getAttribute('href') ?? a.getAttribute('data-open') ?? '')
      a.title = [res ? `Opens ${res.host} — ${res.url}` : "Laki doesn't open this link", a.title].filter(Boolean).join('\n')
    }
    const middle = (e: Event) => (e.target as Element | null)?.closest('a') && e.preventDefault() // a middle click: never past the check
    root.addEventListener('auxclick', middle)
    // a chat's send button says what a click does
    if (to.current.fills)
      for (const b of root.querySelectorAll<HTMLElement>('[data-do]')) {
        const c = (() => { try { return JSON.parse(b.getAttribute('data-do') || 'null') as { do?: string; prompt?: string } | null } catch { return null } })()
        const label = (b.getAttribute('data-label') || b.textContent || b.getAttribute('aria-label') || '').trim()
        if (c?.do === 'send' && typeof c.prompt === 'string' && c.prompt.trim()) b.title = `${sendsNow(label, c.prompt.trim()) ? 'Sends' : 'Shows you first'} “${showHidden(c.prompt.trim())}”`
      }
    if (!to.current.onRun) runsOff(root)
    const off = uiBehave(root, m => {
      if (m.laki === 'run' && to.current.onRun) {
        return (m.confirm ? ask(String(m.confirm), { ok: String(m.label || 'Yes') }) : Promise.resolve(true)).then(ok => (ok ? to.current.onRun!(String(m.action ?? ''), uiValue(m.arg)) : undefined))
      }
      const cmd = m.cmd as { do?: string; prompt?: string } | undefined
      if (m.laki === 'do' && cmd?.do === 'send' && typeof cmd.prompt === 'string' && cmd.prompt.trim()) {
        const { onSend, chat, fills } = to.current
        const text = cmd.prompt.trim()
        if (fills && !sendsNow(typeof m.label === 'string' ? m.label : '', text)) return (setSay(was => (was?.text === text ? undefined : { text })), true)
        return ((chat?.send ?? onSend)?.(text), true)
      }
      // a copy of words the block shows: at once; else (a button whose label isn't what it copies, a hidden character)
      // you see what it would copy first, on a card: an answer can't put a command you didn't read in your clipboard
      if (m.laki === 'copy' && typeof m.text === 'string') {
        const text = m.text
        const seen = !HIDDEN.test(text) && !!text.trim() && (root.textContent ?? '').includes(text.trim())
        if (!seen && (text.length > 2000 || HIDDEN.test(text))) return
        void said((seen ? Promise.resolve(true) : ask('Copy this?', { text, ok: 'Copy' })).then(ok => (ok ? navigator.clipboard.writeText(text) : undefined)), "Couldn't copy")
      }
      if (m.laki === 'open' && typeof m.url === 'string') {
        const res = check(typeof m.label === 'string' ? m.label : '', m.url)
        if (res) void (res.confirm ? ask('Open this link?', { text: res.url, ok: 'Open' }) : Promise.resolve(true)).then(ok => ok && openExternal(res.url))
      }
    })
    return () => (root.removeEventListener('auxclick', middle), off?.())
  }, [spec, inert])
  if (!kit && !failed) return <div className="widget-body rd-ui" aria-busy />
  if (!spec)
    return (
      <>
      {failed && <KitFailed why={failed} />}
      <pre>
        <code>{json}</code>
      </pre>
      </>
    )
  return (
    <>
      <div ref={host} className="widget-body rd-ui" />
      {say && (
        <div ref={box} className="ui-say" role="group" aria-label="What the button sends">
          <pre>{showHidden(say.text)}</pre>
          <div className="row">
            <button type="button" className="small primary" onClick={() => act(chat?.send ?? onSend)}>Send</button>
            <button type="button" className="small" data-tip="Puts it in the box, to change first" onClick={() => act(chat?.fill ?? onFill)}>Edit</button>
          </div>
        </div>
      )}
    </>
  )
}
