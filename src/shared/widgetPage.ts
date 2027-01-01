import { ago, howLong, uiBehave } from './widget.ts'
import { WIDGET_CSS } from './widgetCss.ts'

// a JS widget's page (the daemon serves it, sandboxed, to a frame of the app): the filled template with window.laki
// (data, config, at, error, full; refresh(), open(url), expand(), run(action, arg), do({ do, prompt… }), toast(text), modal({ title, text,
// buttons }), ui(spec, data) and mount(el, spec, data): the UI kit's HTML, which the app makes); its clicks are
// uiBehave's; Esc closes the full view. The app takes them only right after a click in the frame
// vars: the app's theme (its CSS variables), as the app asked for the page
export function pageOf(body: string, ctx: Record<string, unknown>, vars: Record<string, string> = {}) {
  const json = JSON.stringify(ctx).replace(/</g, '\\u003c')
  // color-scheme too: a frame whose scheme isn't the app's gets an opaque white backdrop
  const theme = Object.entries(vars)
    .filter(([k, v]) => typeof v === 'string' && (k === 'color-scheme' ? /^(light|dark|normal)( (light|dark))?$/.test(v) : /^--[\w-]+$/.test(k) && !/[<>{};\\]/.test(v)))
    .map(([k, v]) => `${k}: ${v};`)
    .join(' ')
  const page = `<!doctype html><html><head><meta charset="utf-8"><style>:root { ${theme} } html { height: 100%; } ${WIDGET_CSS}</style><script>
const say = m => parent.postMessage(m, '*')
const uiWait = new Map()
const storeWait = new Map()
const stored = (op, key, value) => new Promise((ok, no) => { const req = Math.random(); storeWait.set(req, [ok, no]); say({ laki: 'store', req, op, key, value }) })
let live // F126: laki.onData's
window.laki = { ...${json}, onData: fn => { if (typeof fn !== 'function') return; const first = !live; live = fn; if (first) say({ laki: 'live' }) }, refresh: () => say({ laki: 'refresh' }), open: url => say({ laki: 'open', url: String(url) }), expand: () => say({ laki: 'full' }), run: (action, arg, label) => say({ laki: 'run', action: String(action), arg: arg === undefined ? '' : String(arg), label: label === undefined ? '' : String(label) }), toast: text => say({ laki: 'say', toast: String(text) }), modal: m => say({ laki: 'say', modal: m }), close: id => say({ laki: 'say', close: id === undefined ? true : String(id) }), do: (cmd, label) => say({ laki: 'do', cmd, label: label === undefined ? '' : String(label) }), send: (text, label) => laki.do({ do: 'send', prompt: String(text) }, label), ai: (text, label) => laki.do({ do: 'ai', prompt: String(text) }, label),
  log: (...a) => say({ laki: 'log', text: a.map(x => (typeof x === 'string' ? x : (() => { try { return JSON.stringify(x) } catch { return String(x) } })())).join(' ').slice(0, 2048) }),
  ui: (spec, data) => new Promise(ok => { const req = uiWait.size + Math.random(); uiWait.set(req, ok); say({ laki: 'ui', req, spec, ctx: { data: data === undefined ? laki.data : data, config: laki.config, at: laki.at, error: laki.error, full: laki.full, workspace: laki.workspace, facts: laki.facts, history: laki.history } }) }),
  mount: (el, spec, data) => laki.ui(spec, data).then(html => { el.innerHTML = html }),
  store: { get: key => stored('get', String(key)), set: (key, value) => stored('set', String(key), value), delete: key => stored('delete', String(key)), keys: () => stored('keys') } }
;(${String(uiBehave)})(window, say, { ago: ${String(ago)}, howLong: ${String(howLong)} })
// F261: its scripts' errors, to its log, its tile and Check (5 a second at most); line: the page body's own, less the lines of this before it.
// Loaded with none: said too, so one from data that has gone goes. In a block: its names are none of the page's scripts' own
{ let errs = 0, errAt = 0
const broke = (text, line, col) => { const s = Math.floor(Date.now() / 1000); if (s !== errAt) (errAt = s), (errs = 0); if (++errs <= 5) say({ laki: 'error', text: String(text).slice(0, 2048), ...(line > __HEAD__ && { line: line - __HEAD__, col }) }) }
addEventListener('error', e => e.message && !/^ResizeObserver loop/.test(e.message) /* Chromium's note, nothing broke */ && broke(e.message, e.lineno, e.colno))
addEventListener('unhandledrejection', e => broke('Unhandled rejection: ' + (e.reason?.message ?? e.reason), ...(/:(\\d+):(\\d+)\\)?$/m.exec(e.reason?.stack ?? '') ?? []).slice(1).map(Number)))
addEventListener('load', () => setTimeout(() => errAt || say({ laki: 'fine' }), 500)) }
addEventListener('keydown', e => e.key === 'Escape' && !e.defaultPrevented && say({ laki: 'close' })) // not one that closed a popover or dropdown
// a preview's content width, for a bar's Auto: the page at max-content for a moment (no paint between), said as it changes:
// a node or text changed, or any element's size (a font that came late, words that wrapped in a frame too narrow)
if (!laki.full) addEventListener('DOMContentLoaded', () => {
  let was = 0
  const fit = () => {
    const h = document.documentElement, s = h.style.width
    h.classList.add('laki-measure'), (h.style.width = 'max-content')
    const w = Math.ceil(h.getBoundingClientRect().width)
    h.classList.remove('laki-measure'), (h.style.width = s)
    if (w > 0 && w !== was) say({ laki: 'size', w: (was = w) })
  }
  const sizes = new ResizeObserver(fit)
  const watch = () => (sizes.disconnect(), [...document.body.querySelectorAll('*')].slice(0, 200).forEach(e => sizes.observe(e))) // ponytail: a preview's first 200 elements
  fit(), watch(), new MutationObserver(() => (watch(), fit())).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true })
  document.fonts?.addEventListener('loadingdone', fit), addEventListener('load', fit)
})
// loaded, and its body has no box: a frame Chromium never laid out (Widgets.tsx draws it anew)
addEventListener('load', () => innerWidth && !document.body.getBoundingClientRect().width && say({ laki: 'blank' }))
// the app says an action is done (its buttons work again), or gives the UI kit's HTML, or (to a page with onData) its new data
addEventListener('message', e => {
  if (e.source !== parent || !e.data) return
  if (e.data.laki === 'data' && live && e.data.ctx) { for (const k of ['data', 'at', 'error', 'facts', 'history', 'workspace']) laki[k] = e.data.ctx[k]; live(laki.data, laki) }
  if (e.data.laki === 'ui' && uiWait.has(e.data.req)) uiWait.get(e.data.req)(String(e.data.html ?? '')), uiWait.delete(e.data.req)
  if (e.data.laki === 'store' && storeWait.has(e.data.req)) (([ok, no]) => (e.data.error ? no(new Error(e.data.error)) : ok(e.data.keys ?? e.data.value)))(storeWait.get(e.data.req)), storeWait.delete(e.data.req)
  if (e.data.laki === 'done') document.querySelectorAll('[data-run][data-busy]').forEach(r => r.getAttribute('data-run') === e.data.action && (r.hasAttribute('data-submit') || r.hasAttribute('data-input') || (r.getAttribute('data-arg') ?? '') === e.data.arg) && r.removeAttribute('data-busy'))
})
</script></head><body>
`
  return `${page.replaceAll('__HEAD__', String(page.split('\n').length - 1))}${body}</body></html>`
}
