// A certificate Chromium refuses that you may trust all the same (main's certificate-error): self-signed or a private
// authority's, out of its dates, or another name's; only on this Mac or a private address (a dev server for phone
// testing, a router, a Tailscale peer), never one on the internet (S47). A site by its name never: someone in between would look the same. Pure: test/cert.test.ts
const WHY: Record<string, string> = {
  CERT_AUTHORITY_INVALID: 'No authority this Mac knows signed its certificate: it signed it itself, or a private authority did.',
  CERT_DATE_INVALID: 'Its certificate is out of its dates: it expired, or it isn’t valid yet.',
  CERT_COMMON_NAME_INVALID: 'Its certificate is for another name, not this address.',
}
const kind = (error: string) => error.replace(/^net::/, '').replace(/^ERR_/, '')
// what the card shows; key: what's trusted, this host, port and certificate together (another one there later asks again)
export type CertAsk = { key: string; host: string; why: string; subject: string; issuer: string; from: number; until: number; fp: string }
// a hostname as URL writes one: localhost, or an address of loopback, a private network, link-local or CGNAT (Tailscale's)
export function isLocalOrPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase()
  if (/^(?:[a-z0-9-]+\.)*localhost$/.test(h) || h === '0.0.0.0' || h === '[::]') return true // the last two: this Mac, as a dev server prints them
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h)?.slice(1).map(Number)
  if (v4) {
    const [a, b] = v4
    return v4.every(n => n <= 255) && (a === 127 || a === 10 || (a === 172 && b >> 4 === 1) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >> 6 === 1))
  }
  if (!/^\[[\da-f:]+\]$/.test(h)) return false
  if (h === '[::1]') return true
  const mapped = /^\[::ffff:([\da-f]{1,4}):([\da-f]{1,4})\]$/.exec(h)?.slice(1).map(x => parseInt(x, 16)) // an IPv4 inside, as URL writes it
  if (mapped) return isLocalOrPrivateHost(mapped.flatMap(x => [x >> 8, x & 255]).join('.'))
  const first = /^\[([\da-f]{4}):/.exec(h)?.[1] // fc00::/7, fe80::/10: four digits, or it's another one
  return !!first && (/^f[cd]/.test(first) || /^fe[89ab]/.test(first))
}
// U52: a dev server's page: this Mac's or a private address's, http or https (never a site, nor one's name before an @)
export const isDevUrl = (url: string) => URL.canParse(url) && (u => /^https?:$/.test(u.protocol) && !u.username && !u.password && isLocalOrPrivateHost(u.hostname))(new URL(url))
export function certAsk(url: string, error: string, c: { fingerprint: string; subjectName: string; issuerName: string; validStart: number; validExpiry: number }): CertAsk | undefined {
  const why = WHY[kind(error)]
  if (!why || !URL.canParse(url) || !c.fingerprint) return undefined
  const u = new URL(url)
  if (!/^(https|wss):$/.test(u.protocol) || !isLocalOrPrivateHost(u.hostname)) return undefined
  const host = `${u.hostname}:${u.port || 443}`
  return { key: `${host}|${c.fingerprint}`, host, why, subject: c.subjectName.slice(0, 200), issuer: c.issuerName.slice(0, 200), from: c.validStart * 1000, until: c.validExpiry * 1000, fp: fpHex(c.fingerprint) }
}
// Electron's sha256/<base64>, as openssl and a router's own page write it: F3:2B:…
// (one that isn't base64, or is hex already: as it is, its odd characters out; never a throw in main's certificate-error)
export function fpHex(fp: string) {
  const s = fp.replace(/^sha256\//, '')
  if (!/^(?:[\da-f]{2}:?){20,}$/i.test(s))
    try {
      return [...atob(s)].map(x => x.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase()).join(':')
    } catch {}
  return s.replace(/[^\w:+/=-]/g, '').slice(0, 100)
}
// a page that didn't load, in words: a refused certificate's, else Chromium's own
export const loadSays = (error: string) => (WHY[kind(error)] ? `Not opened. ${WHY[kind(error)]}` : /^(net::)?ERR_CERT_/.test(error) ? `Not opened: its certificate isn’t safe (${error})` : error)
// the agent browser's refusal (main's), the ask after it as JSON: the daemon's card asks you (browserGate.ts)
export const CERT = 'CERT '
