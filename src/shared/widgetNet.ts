// S114: what an extension's page may reach (WidgetView.net, the user's alone): off (false, or a list with nothing in it),
// every https site (true), or exact https origins. Laki keeps and sends a list as canonical origins (URL.origin), so one
// goes into the page's Content-Security-Policy as it is
export type WidgetNet = boolean | string[]
export const NET_MAX = 50
// one origin as the policy has it; throws on anything else: another scheme, a sign-in, a path, a wildcard
export function netOrigin(s: unknown): string {
  const t = typeof s === 'string' ? s.trim() : ''
  const u = !/[\s*;,'"\\]/.test(t) && URL.canParse(t) ? new URL(t) : undefined
  if (!u || u.protocol !== 'https:' || u.username || u.password || u.search || u.hash || u.pathname !== '/' || /[?#]/.test(t) || !u.hostname) throw new Error(`${t.slice(0, 80) || 'an empty one'}: an https site by its origin alone, like https://api.example.com (no path, sign-in or *)`)
  return u.origin
}
export function netOf(v: unknown): WidgetNet {
  if (typeof v === 'boolean') return v
  if (!Array.isArray(v)) throw new Error('net: true, false or a list of https origins')
  const l = [...new Set(v.map(netOrigin))].sort()
  if (l.length > NET_MAX) throw new Error(`net: ${NET_MAX} sites at most`)
  return l
}
// the page's rules for connections, pictures and fonts
export const netCsp = (n: WidgetNet | undefined) => (to => (to ? `connect-src ${to}; img-src data: ${to}; font-src data: ${to}` : 'img-src data:; font-src data:'))(n === true ? 'https:' : Array.isArray(n) ? n.join(' ') : '')
export const netKey = (n: WidgetNet | undefined) => (Array.isArray(n) ? n.join(' ') : n ? 'all' : '')
export const netSays = (n: WidgetNet | undefined) => (n === true ? 'Its page may reach https sites' : Array.isArray(n) && n.length ? `Its page may reach ${n.join(', ')}` : '')
