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
// a mock's pattern: a path on the workspace's port (/api/*) or a full address there; another host, port or scheme: refused
export function mockOk(pattern: string, port: number): string {
  const p = pattern.trim()
  const full = p.startsWith('/') ? `http://localhost:${port}${p}` : p
  const m = /^http:\/\/(localhost|127\.0\.0\.1):(\d+)(\/[^\s]*)?$/.exec(full)
  if (!m || Number(m[2]) !== port) throw new Error(`browser mock: only this workspace's own address (http://localhost:${port}/…), not ${p.slice(0, 80)}`)
  return full
}
export type Measured = { overflow: { el: string; scroll: number; client: number }[]; offscreen: { el: string; right: number }[]; small: { el: string; w: number; h: number }[]; total: number }
// run in the page (pageJs): an element by its snapshot ref when it has one, else tag#id.class
export const MEASURE = (attr: string, max: number): Measured => {
  const name = (e: Element) => e.getAttribute(attr) ?? `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${typeof e.className === 'string' && e.className.trim() ? `.${e.className.trim().split(/\s+/).slice(0, 2).join('.')}` : ''}`
  const vw = document.documentElement.clientWidth
  const out: Measured = { overflow: [], offscreen: [], small: [], total: 0 }
  for (const e of Array.from(document.querySelectorAll('body *'))) {
    const s = getComputedStyle(e)
    if (s.display === 'none' || s.visibility === 'hidden') continue
    const r = e.getBoundingClientRect()
    if (!r.width && !r.height) continue
    if (e.scrollWidth > e.clientWidth + 1 && s.overflowX !== 'auto' && s.overflowX !== 'scroll' && e.clientWidth > 0) out.overflow.push({ el: name(e), scroll: e.scrollWidth, client: e.clientWidth })
    if (r.right > vw + 1 && s.position !== 'fixed') out.offscreen.push({ el: name(e), right: Math.round(r.right) })
    if (e.matches('a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=link], [onclick]') && (r.width < 24 || r.height < 24)) out.small.push({ el: name(e), w: Math.round(r.width), h: Math.round(r.height) })
  }
  out.total = out.overflow.length + out.offscreen.length + out.small.length
  out.overflow = out.overflow.slice(0, max)
  out.offscreen = out.offscreen.slice(0, max)
  out.small = out.small.slice(0, max)
  return out
}
