// A71: the agent browser's wait, mock and measure, the parts that are pure: waitFor (a look every step till one says what
// it found, WAIT_CAP at most), mockOk (a mock's address: the workspace's own, its port, never another host) and MEASURE
// (run in the page: what overflows its box or the viewport, and tap targets under 24 px). main's agentBrowser.ts runs
// them; test/browse-ops.test.ts tests them
export const WAIT_CAP = 15_000
export const MOCKS_MAX = 20
// look() says what matched, or '' for not yet
export async function waitFor(look: () => Promise<string>, ms = WAIT_CAP, step = 200): Promise<{ matched: string; ms: number } | { timedOut: string }> {
  const cap = Math.min(Math.max(ms, 0), WAIT_CAP)
  const t0 = Date.now()
  for (;;) {
    const m = await look().catch(() => '')
    if (m) return { matched: m, ms: Date.now() - t0 }
    if (Date.now() - t0 >= cap) return { timedOut: `nothing matched in ${Math.round(cap / 100) / 10} s` }
    await new Promise(ok => setTimeout(ok, step))
  }
}
// F49: every condition given must hold at once (a selector, words, an address): what each found, or '' for not yet
export async function waitAll(looks: (() => Promise<string>)[]): Promise<string> {
  const said = await Promise.all(looks.map(l => l().catch(() => '')))
  return said.length && said.every(Boolean) ? said.join(' and ') : ''
}
// F49: run in the page (pageJs): a match of the selector that's drawn (not display none or visibility hidden, with a box)
export const SHOWN = (sel: string): boolean =>
  Array.from(document.querySelectorAll(sel)).some(e => (s => s.display !== 'none' && s.visibility !== 'hidden')(getComputedStyle(e)) && (r => r.width > 0 && r.height > 0)(e.getBoundingClientRect()))
// F54: what every tab of an agent browser is given, one opened later too, as DevTools commands: the requests its mocks
// answer and the color scheme emulated ('': the Mac's own again)
export const THEMES = ['dark', 'light', 'none']
export const tabCommands = (s: { mocks?: { url: string }[]; theme?: string }): [method: string, params: object][] => [
  s.mocks?.length ? ['Fetch.enable', { patterns: s.mocks.map(m => ({ urlPattern: m.url, requestStage: 'Request' })) }] : ['Fetch.disable', {}],
  ['Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: s.theme ?? '' }] }],
]
// F54: the part of the page a screenshot takes (its px): an element's box, else the whole page. Chromium draws a
// picture 16,384 device pixels a side at most, so a longer one is cut there (cut: its whole height)
export const SHOT_PX = 16_384
export function shotClip(page: { w: number; h: number }, dpr: number, box?: { x: number; y: number; w: number; h: number }) {
  const max = Math.floor(SHOT_PX / (dpr || 1))
  const b = box ?? { x: 0, y: 0, ...page }
  return { clip: { x: b.x, y: b.y, width: Math.min(Math.ceil(b.w), max), height: Math.min(Math.ceil(b.h), max), scale: 1 }, ...(b.h > max && { cut: Math.ceil(b.h) }) }
}
// a mock's pattern: a path on the workspace's port (/api/*) or a full address there; another host, port or scheme: refused
export function mockOk(pattern: string, port: number): string {
  const p = pattern.trim()
  const full = p.startsWith('/') ? `http://localhost:${port}${p}` : p
  const m = /^http:\/\/(localhost|127\.0\.0\.1):(\d+)(\/[^\s]*)?$/.exec(full)
  if (!m || Number(m[2]) !== port) throw new Error(`browser mock: only this workspace's own address (http://localhost:${port}/…), not ${p.slice(0, 80)}`)
  return full
}
export type Measured = { overflow: { el: string; scroll: number; client: number }[]; offscreen: { el: string; right: number }[]; small: { el: string; w: number; h: number }[]; total: number }
// run in the page (pageJs): an element by its snapshot ref when it has one, else tag#id.class. F49: no false alarms: a
// box that ends in an ellipsis on purpose, an element inside one that clips or scrolls sideways (a scrolled table),
// a screen reader's only (opacity 0, clip-path, clip: rect), a link inside a line of text (WCAG's own exception)
export const MEASURE = (attr: string, max: number): Measured => {
  const kept = new Map<Element, boolean>()
  const inClip = (e: Element): boolean => {
    const p = e.parentElement
    if (!p || p === document.body) return false
    if (!kept.has(p)) kept.set(p, getComputedStyle(p).overflowX !== 'visible' || inClip(p))
    return kept.get(p)!
  }
  const name = (e: Element) => e.getAttribute(attr) ?? `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${typeof e.className === 'string' && e.className.trim() ? `.${e.className.trim().split(/\s+/).slice(0, 2).join('.')}` : ''}`
  const vw = document.documentElement.clientWidth
  const out: Measured = { overflow: [], offscreen: [], small: [], total: 0 }
  for (const e of Array.from(document.querySelectorAll('body *'))) {
    const s = getComputedStyle(e)
    if (s.display === 'none' || s.visibility === 'hidden') continue
    const r = e.getBoundingClientRect()
    if (!r.width && !r.height) continue
    if (e.scrollWidth > e.clientWidth + 1 && s.overflowX !== 'auto' && s.overflowX !== 'scroll' && s.textOverflow !== 'ellipsis' && e.clientWidth > 0) out.overflow.push({ el: name(e), scroll: e.scrollWidth, client: e.clientWidth })
    if (r.right > vw + 1 && s.position !== 'fixed' && !inClip(e)) out.offscreen.push({ el: name(e), right: Math.round(r.right) })
    const unseen = s.opacity === '0' || (s.clipPath && s.clipPath !== 'none') || (s.clip && s.clip !== 'auto')
    const inText = e.tagName === 'A' && s.display === 'inline' && (e.parentElement?.textContent ?? '').trim().length > (e.textContent ?? '').trim().length
    if (!unseen && !inText && e.matches('a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=link], [onclick]') && (r.width < 24 || r.height < 24)) out.small.push({ el: name(e), w: Math.round(r.width), h: Math.round(r.height) })
  }
  out.total = out.overflow.length + out.offscreen.length + out.small.length
  out.overflow = out.overflow.slice(0, max)
  out.offscreen = out.offscreen.slice(0, max)
  out.small = out.small.slice(0, max)
  return out
}
