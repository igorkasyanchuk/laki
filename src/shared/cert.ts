// A certificate Chromium refuses that you may trust all the same (main's certificate-error): self-signed or a private
// authority's, out of its dates, or another name's; only on an IP address or this Mac itself (a dev server for phone
// testing, a router). A site by its name never: someone in between would look the same. Pure: test/cert.test.ts
const WHY: Record<string, string> = {
  CERT_AUTHORITY_INVALID: 'No authority this Mac knows signed its certificate: it signed it itself, or a private authority did.',
  CERT_DATE_INVALID: 'Its certificate is out of its dates: it expired, or it isn’t valid yet.',
  CERT_COMMON_NAME_INVALID: 'Its certificate is for another name, not this address.',
}
const kind = (error: string) => error.replace(/^net::/, '').replace(/^ERR_/, '')
// what the card shows; key: what's trusted, this host, port and certificate together (another one there later asks again)
export type CertAsk = { key: string; host: string; why: string; subject: string; issuer: string; from: number; until: number; fp: string }
const IP = /^(?:\d{1,3}(?:\.\d{1,3}){3}|\[[\da-f:.]+\])$/i // as URL writes one
export function certAsk(url: string, error: string, c: { fingerprint: string; subjectName: string; issuerName: string; validStart: number; validExpiry: number }): CertAsk | undefined {
  const why = WHY[kind(error)]
  if (!why || !URL.canParse(url) || !c.fingerprint) return undefined
  const u = new URL(url)
  if (!/^(https|wss):$/.test(u.protocol) || !(IP.test(u.hostname) || /^(?:[a-z0-9-]+\.)*localhost$/.test(u.hostname))) return undefined
  const host = `${u.hostname}:${u.port || 443}`
  return { key: `${host}|${c.fingerprint}`, host, why, subject: c.subjectName.slice(0, 200), issuer: c.issuerName.slice(0, 200), from: c.validStart * 1000, until: c.validExpiry * 1000, fp: fpHex(c.fingerprint) }
}
// Electron's sha256/<base64>, as openssl and a router's own page write it: F3:2B:…
export const fpHex = (fp: string) => [...atob(fp.replace(/^sha256\//, ''))].map(x => x.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase()).join(':')
// a page that didn't load, in words: a refused certificate's, else Chromium's own
export const loadSays = (error: string) => (WHY[kind(error)] ? `Not opened. ${WHY[kind(error)]}` : /^(net::)?ERR_CERT_/.test(error) ? `Not opened: its certificate isn’t safe (${error})` : error)
// the agent browser's refusal (main's), the ask after it as JSON: the daemon's card asks you (browserGate.ts)
export const CERT = 'CERT '
