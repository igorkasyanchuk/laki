// the agent browser's page log (laki browser console | network, MCP's laki_browser): main keeps each tab's console
// lines and requests (agentBrowser.ts, LOG_MAX of each), the CLI prints them; secrets never leave main: Cookie,
// Authorization and Set-Cookie headers, and a body's password, token, secret or key fields, go as [redacted]
export const LOG_MAX = 500
export const BODY_MAX = 20000
export type ConsoleLine = { page: number; level: string; text: string; src?: string }
export type NetEntry = { n: number; page: number; method: string; url: string; type?: string; status?: number; failed?: string; ms?: number; mime?: string }
export type NetDetail = NetEntry & { reqHeaders: Record<string, string>; resHeaders?: Record<string, string>; reqBody?: string; resBody?: string }
const HIDE = '[redacted]'
const SECRET_HEADER = /^(cookie|set-cookie|authorization|proxy-authorization|x-api-key|x-auth-token|x-csrf-token)$/i
const SECRET_KEY = /pass(word|wd|phrase)?$|secret|token|api[-_]?key|^auth$|authorization|cookie|^session$|session[-_]?id|credential|^otp$|^pin$|^cvc$|^cvv$|card[-_]?number/i

export const redactHeaders = (h: Record<string, unknown> = {}) => Object.fromEntries(Object.entries(h).map(([k, v]) => [k, SECRET_HEADER.test(k) || SECRET_KEY.test(k) ? HIDE : String(v)])) // x-goog-api-key, x-amz-security-token… too

// a body as text: JSON's and a form's secret fields hidden (at any depth), cut at BODY_MAX; other text as it is
export function redactBody(body: string | undefined, mime = '') {
  if (!body) return body
  const t = body.trim()
  if (/json/i.test(mime) || /^[{[]/.test(t)) {
    try {
      // under a secret key every value is hidden, in a list or deeper too ({"api_keys": ["sk-…"]})
      const hide = (v: unknown, secret = false): unknown => (Array.isArray(v) ? v.map(x => hide(x, secret)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, hide(x, secret || SECRET_KEY.test(k))])) : secret && v !== null ? HIDE : v)
      return cut(JSON.stringify(hide(JSON.parse(t))))
    } catch {} // not JSON after all: as text
  }
  if (/x-www-form-urlencoded/i.test(mime) || /^[\w.%[\]-]+=[^&\s]*(&[\w.%[\]-]+=[^&\s]*)*$/.test(t)) {
    const q = new URLSearchParams(t)
    for (const k of new Set(q.keys())) if (SECRET_KEY.test(k)) q.set(k, HIDE)
    return cut(decodeURIComponent(q.toString().replace(/\+/g, ' ')))
  }
  return cut(body)
}
const cut = (s: string) => (s.length > BODY_MAX ? `${s.slice(0, BODY_MAX)}… (${s.length - BODY_MAX} more characters)` : s)
// a URL's query secrets hidden too (?token=…)
export function redactUrl(u: string) {
  try {
    const x = new URL(u)
    let hit = false
    for (const k of new Set(x.searchParams.keys())) if (SECRET_KEY.test(k)) (x.searchParams.set(k, HIDE), (hit = true))
    return hit ? x.toString() : u
  } catch {
    return u
  }
}
export const netFailed = (e: NetEntry) => !!e.failed || (e.status ?? 0) >= 400

const path = (u: string, origin?: string) => (origin && u.startsWith(origin) ? u.slice(origin.length) || '/' : u)
export function consoleSays(r: { url?: string; console: ConsoleLine[]; more?: number }) {
  if (!r.console.length) return '(nothing in the console on this page)'
  return [...(r.more ? [`(${r.more} earlier gone: ${LOG_MAX} at most)`] : []), ...r.console.map(c => `${c.level.padEnd(7)} ${c.text}${c.src ? `  (${c.src})` : ''}`)].join('\n')
}
export function networkSays(r: { url?: string; network: NetEntry[]; more?: number }) {
  if (!r.network.length) return '(no requests on this page)'
  const origin = (() => {
    try {
      return r.url ? new URL(r.url).origin : undefined
    } catch {
      return undefined
    }
  })()
  // #n, method, path, status (failed, … still loading), time, why it failed
  const rows = r.network.map(e => [`#${e.n}`, e.method, path(e.url, origin), e.failed ? 'failed' : e.status === undefined ? '…' : String(e.status), e.ms === undefined ? '' : `${e.ms} ms`, e.failed ?? ''])
  const w = [0, 1, 2, 3, 4].map(i => Math.min(i === 2 ? 70 : 20, Math.max(...rows.map(x => x[i].length))))
  return [...(r.more ? [`(${r.more} earlier gone: ${LOG_MAX} at most)`] : []), ...rows.map(x => x.map((c, i) => (i < 5 ? c.padEnd(w[i]) : c)).join('  ').trimEnd())].join('\n')
}
export function requestSays(d: NetDetail) {
  const heads = (h: Record<string, string>) => Object.entries(h).map(([k, v]) => `  ${k}: ${v}`)
  return [
    `#${d.n} ${d.method} ${d.url}`,
    `${d.failed ? `failed: ${d.failed}` : d.status === undefined ? 'no answer yet' : `${d.status}`}${d.ms === undefined ? '' : ` in ${d.ms} ms`}${d.mime ? ` · ${d.mime}` : ''}`,
    'request headers:',
    ...heads(d.reqHeaders),
    ...(d.reqBody ? [`→ ${d.reqBody}`] : []),
    ...(d.resHeaders ? ['response headers:', ...heads(d.resHeaders)] : []),
    ...(d.resBody !== undefined ? [`← ${d.resBody || '(empty)'}`] : []),
  ].join('\n')
}
// what laki browser console | network prints (laki_browser's batch too)
export type PageLogged = { url?: string; console?: ConsoleLine[]; network?: NetEntry[]; request?: NetDetail; more?: number }
export const logSays = (op: string, r: PageLogged) => (op === 'console' ? consoleSays({ ...r, console: r.console ?? [] }) : r.request ? requestSays(r.request) : networkSays({ ...r, network: r.network ?? [] }))
