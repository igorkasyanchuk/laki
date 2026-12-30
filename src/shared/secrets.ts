// Secrets by their shape: the patterns the daemon masks (share.ts' redact: a share, a phone push; findSecrets: Ship's
// check) and secretsIn, the prompt boxes' warning (PromptInput, the Reader's box, the quick bar, the phone): which of a
// text's spans look like a secret, and what kind. Pure: the window runs it, nothing leaves it for this
// L9: token-shaped strings masked in what a share shows (its page and Markdown) and a phone push says: API keys (sk-…,
// Stripe's, GitHub's, Slack's, Google's, npm's, Hugging Face's, AWS's key ids), a private key's PEM block, a Bearer
// token, a JWT, a token's, key's or secret's value in a URL, a URL's password, a NAME=value whose name says secret.
// ponytail: shapes, not every secret
export const SECRETS: [RegExp, string, string][] = [ // the pattern, what it's masked as, its kind (Ship's secret check)
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, '••••', 'private key'],
  [/\b(sk-[A-Za-z0-9_-]{16,}|[sr]k_(?:live|test)_[A-Za-z0-9]{10,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[abposr]-[A-Za-z0-9-]{10,}|AIza[A-Za-z0-9_-]{30,}|npm_[A-Za-z0-9]{30,}|hf_[A-Za-z0-9]{30,}|(?:AKIA|ASIA)[0-9A-Z]{16})\b/g, '••••', 'API key'],
  [/\b([a-z][a-z0-9+.-]{0,31}:\/\/[^\s:@/'"<>]{1,256}:)[^\s@/'"<>]{1,256}@/gi, '$1••••@', 'password in a URL'], // bounded: an unbounded scheme or name backtracks over a long word (100 KB: seconds)
  [/\b([A-Z0-9_]{0,64}(?:SECRET|TOKEN|PASSWORD|PASSWD|API_?KEY)[A-Z0-9_]{0,64}\s*[=:]\s*)(?:(['"])[^'"\n]{2,}\2|(?![\d.]+(?![^\s'"&]))[^\s'"&]{4,})/g, '$1••••', 'secret in a variable'], // an env var's way: in capitals; a number isn't one (MAX_TOKENS=4096)
  [/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{16,}/gi, '$1••••', 'Bearer token'],
  [/(?<![\w-])eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}/g, '••••', 'JWT'], // at a run's start, not \b: after each - of eyJ-eyJ-… it scanned the rest again (100 KB: 3 s). ponytail: x-eyJ… stays
  [/([?&](?:token|access_token|key|api_key|apikey|secret|password|auth|sig|signature)=)[^&\s"'#<>]+/gi, '$1••••', 'token in a URL'],
]

// a prompt box's warning (secretHint.tsx): the spans that look like a secret, each its kind; conservative: a UUID, a git
// hash, a base64 picture (data:…;base64,) and a low-entropy value (password=changeme… is still one: a word, not a key)
// never match. Kinds: GitHub token, AWS access key, Slack token, OpenAI key, Anthropic key, private key, JWT, password,
// secret in a variable, Bearer token, token in a URL, password in a URL, API key (the rest)
export type SecretSpan = { kind: string; start: number; end: number }
const PAIR = /\b(?:[a-z0-9]+[_-]){0,4}?(?:password|passwd|pwd|pass|secret|api[_-]?key|token|access[_-]?key|client[_-]?secret)\s*[=:]\s*(['"]?)([^\s'"&,;]{8,200})\1/gi // the generic "password=…" pairs, any case, a prefix too (DB_PASSWORD=, API_TOKEN=; 4 words at most: a long a-b-c-… run stays linear)
// a value read from the environment, in code: a name, never the secret (API_KEY = process.env.API_KEY)
export const READS_ENV = /^(?:process\.env|import\.meta\.env|Deno\.env|os\.(?:environ|getenv))\b/
const entropy = (s: string) => {
  const n = new Map<string, number>()
  for (const c of s) n.set(c, (n.get(c) ?? 0) + 1)
  return [...n.values()].reduce((h, k) => h - (k / s.length) * Math.log2(k / s.length), 0)
}
const strong = (v: string) => v.length >= 8 && entropy(v) >= 3 && /[A-Za-z]/.test(v) && /[\d_\-+/=!@#$%^*]/.test(v) // not a word: letters and digits or marks
function kindOf(kind: string, m: string) {
  if (kind !== 'API key') return kind
  return /^gh[pousr]_|^github_pat_/.test(m) ? 'GitHub token' : /^(AKIA|ASIA)/.test(m) ? 'AWS access key' : /^xox/.test(m) ? 'Slack token' : /^sk-ant-/.test(m) ? 'Anthropic key' : /^sk-(proj-)?/.test(m) ? 'OpenAI key' : kind
}
export function secretsIn(text: string): SecretSpan[] {
  const out: SecretSpan[] = []
  const free = (a: number, b: number) => !out.some(x => a < x.end && b > x.start)
  const pics = [...text.matchAll(/data:[\w/+.-]+;base64,[A-Za-z0-9+/=]+/g)].map(m => [m.index!, m.index! + m[0].length] as const) // a pasted picture's bytes
  const inPic = (a: number) => pics.some(([x, y]) => a >= x && a < y)
  for (const [re, mask, kind] of SECRETS) {
    if (kind === 'secret in a variable') continue // PAIR below, with its entropy check
    for (const m of text.matchAll(re)) {
      // the value alone: a URL's ?token=, its user: and @, a Bearer stay as they are (what Pass as a secret replaces)
      const a = m.index! + (mask.startsWith('$1') ? m[1].length : 0), b = m.index! + m[0].length - (kind === 'password in a URL' ? 1 : 0)
      if (inPic(m.index!) || !free(a, b)) continue
      if ((kind === 'token in a URL' || kind === 'password in a URL') && !strong(text.slice(a, b))) continue
      out.push({ kind: kindOf(kind, m[0]), start: a, end: b })
    }
  }
  for (const m of text.matchAll(PAIR)) {
    const v = m[2]
    const a = m.index! + m[0].lastIndexOf(v), b = a + v.length
    if (inPic(a) || !free(a, b) || !strong(v) || READS_ENV.test(v) || /^[0-9a-f]{40}$/i.test(v) || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) continue
    out.push({ kind: /pass|pwd/i.test(m[0]) ? 'password' : 'secret in a variable', start: a, end: b })
  }
  return out.sort((x, y) => x.start - y.start)
}
// C58: the ones in a box, each value once; left: those you said are no secret. Theirs replaced wherever they stand
export type SecretPick = { value: string; kind: string; left?: true }
export const pickSecrets = (text: string, spans: SecretSpan[], left: ReadonlySet<string>): SecretPick[] =>
  spans.map(s => ({ value: text.slice(s.start, s.end), kind: s.kind })).filter((x, i, l) => l.findIndex(y => y.value === x.value) === i).map(x => (left.has(x.value) ? { ...x, left: true } : x))
export const passSecrets = (text: string, got: [value: string, line: string][]) => got.reduce((t, [value, line]) => t.replaceAll(value, () => line), text)
// S55: the secrets in what you're about to send an agent from its window (a form's values, a page's JSON): by each
// string's own shape, or by its name beside it ({ token: 'x9…' }). The value itself only to keep it in a file instead
export function secretsInValue(v: unknown, name = ''): { kind: string; value: string }[] {
  if (typeof v === 'string') {
    const named = `${name}: ${v}`
    const own = secretsIn(v).map(s => ({ kind: s.kind, value: v.slice(s.start, s.end) }))
    return own.length ? own : secretsIn(named).map(s => ({ kind: s.kind, value: named.slice(s.start, s.end) }))
  }
  return v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => secretsInValue(x, Array.isArray(v) ? name : k)) : []
}
// the same value with each of those swapped for what with says of it
export function secretsSwapped<T>(v: T, swap: [value: string, line: string][]): T {
  const of = (x: unknown): unknown => (typeof x === 'string' ? swap.reduce((t, [value, line]) => t.replace(value, () => line), x) : Array.isArray(x) ? x.map(of) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, of(y)])) : x)
  return of(v) as T
}
// what replaces a secret in a prompt as it's passed as one (the daemon's secretKeep made the file)
const noun = (kind: string) => (/password/.test(kind) ? 'password' : kind === 'private key' ? 'private key' : kind === 'secret in a variable' ? 'secret' : 'token')
export const secretLine = (path: string, kind: string) => `The ${noun(kind)} is in the file ${path}; read it from there and never print it.`
// #1: one attached on purpose (the prompt box's Attach › Secret…, /secret), by the name you gave it
export const secretNamed = (path: string, name: string) => `The secret ${name} is in the file ${path}; read it from there and never print it.`
// a secret as a line may show it: its first 4 and last 3 characters
export const maskSecret = (v: string) => (v.length <= 10 ? '••••' : `${v.slice(0, 4)}…${v.slice(-3)}`)
// the text with each secret masked (a draft that's kept: secretHint's)
export const maskSecrets = (text: string) => secretsIn(text).reduceRight((t, s) => t.slice(0, s.start) + maskSecret(t.slice(s.start, s.end)) + t.slice(s.end), text)

// W3: known values (a workflow's env) masked in what leaves Laki, as they are and as they're commonly carried: base64
// (unpadded; URL-safe too), URL-encoded, hex (either case); whitespace allowed between their characters (split over
// lines, wrapped), the longest first. Values under 8 characters are left alone (too many false matches)
export function secretForms(v: string) {
  const bytes = new TextEncoder().encode(v)
  const b64 = btoa(String.fromCharCode(...bytes)).replace(/=+$/, '')
  const hex = Array.from(bytes, x => x.toString(16).padStart(2, '0')).join('')
  return [v, b64, b64.replace(/\+/g, '-').replace(/\//g, '_'), encodeURIComponent(v), hex, hex.toUpperCase()]
}
let masks: { key: string; re: RegExp | undefined } | undefined // the last values' pattern: a run's env is the same each time
function maskOf(vals: string[]) {
  const key = vals.join('\0')
  if (masks?.key !== key) {
    const forms = [...new Set(vals.filter(v => v.length >= 8).flatMap(secretForms))].sort((a, b) => b.length - a.length)
    masks = { key, re: forms.length ? new RegExp(forms.map(f => Array.from(f, c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*')).join('|'), 'g') : undefined }
  }
  return masks.re
}
export const valuesMasked = (text: string, vals: string[]) => (re => (re && text ? text.replace(re, '••••') : text))(maskOf(vals))
// R6: never in the diagnostics (core.ts' bundle, laki logs): a home folder (~; homes: its path and real path), a token or
// key (SECRETS' shapes), an env value (NAME=value), the password or token before a remote URL's @, a prompt (JSON's
// prompt/text/message, --prompt's, an alert's words). ponytail: shapes, as share.ts' redact: a prompt logged some other
// way stays
export function diagRedact(t: string, homes: string[] = []) {
  let s = t
  for (const h of homes) if (h.length > 1) s = s.split(h).join('~')
  s = SECRETS.reduce((x, [re, to]) => x.replace(re, to), s)
  s = s.replace(/\b[0-9a-f]{48,}\b/gi, '••••') // Laki's own tokens (32 bytes in hex): longer than a commit's 40
  s = s.replace(/\b([a-z][a-z0-9+.-]{0,31}:\/\/)[^\s/@'"<>]{1,256}@/gi, '$1••••@')
  s = s.replace(/\b([A-Z][A-Z0-9_]{1,63})=(?:"[^"\n]*"|'[^'\n]*'|[^\s"',}]+)/g, '$1=••••')
  s = s.replace(/("(?:prompt|text|ask|message|note|said|input|data)"\s*:\s*)"(?:[^"\\\n]|\\.)*"/g, '$1"••••"')
  s = s.replace(/(--prompt[= ])(?:"[^"\n]*"|\S+)/g, '$1••••')
  s = s.replace(/^(\S+ (?:alert|notice) [^\n:]*: ).+$/gm, '$1••••')
  return s
}
// Broadcast mode (the renderer's broadcast.ts): what's covered on screen while you share it: secretsIn's spans, emails,
// IP addresses (v4; v6 with a hex letter or ::) and the account's name in a home folder's path (/Users/<name>, /home/<name>).
// Display only: the text itself is never changed. ponytail: shapes again: a host's bare name or a code with no shape stays
const EMAIL = /(?<![\w.+-])[\w.+-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63})*\.[A-Za-z][A-Za-z0-9-]{0,62}\b/g // the last part has a letter: react@18.2.0 isn't one
const IPV4 = /(?<![\w.])(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}(?![\w.]*\w)/g
const IPV6 = /(?<![\w:])(?=[0-9a-f:]*(?:[a-f][0-9a-f:]*:|::))(?:[0-9a-f]{1,4}:){1,7}(?::|[0-9a-f]{1,4})(?:[0-9a-f]{0,4}:?){0,6}(?![\w:])/gi
const HOME = /(?<![\w.~-])\/(?:Users|home)\/([^/\s'"`<>:]{1,64})/g
// R72: privateSpans over a line drawn in pieces (syntax highlighting's tokens, each a text node): the parts joined, each
// span as the pieces of the parts it covers ({ part, start, end }, offsets in that part)
export function spansAcross(parts: string[]) {
  const at: number[] = []
  let n = 0
  for (const p of parts) at.push(n), (n += p.length)
  return privateSpans(parts.join('')).map(s => parts.flatMap((p, i) => (a => (b => (a < b ? [{ part: i, start: a - at[i], end: b - at[i] }] : []))(Math.min(s.end, at[i] + p.length)))(Math.max(s.start, at[i]))))
}
export function privateSpans(text: string): SecretSpan[] {
  if (text.length > 200_000) return [] // ponytail: past 200 KB not covered (one node that big is a file's text)
  const out = secretsIn(text)
  const free = (a: number, b: number) => !out.some(x => a < x.end && b > x.start)
  const add = (kind: string, a: number, b: number) => b > a && free(a, b) && out.push({ kind, start: a, end: b })
  for (const m of text.matchAll(EMAIL)) add('email', m.index!, m.index! + m[0].length)
  for (const m of text.matchAll(IPV4)) if (m[0] !== '127.0.0.1' && m[0] !== '0.0.0.0') add('IP address', m.index!, m.index! + m[0].length)
  for (const m of text.matchAll(IPV6)) if (m[0].split(':').filter(Boolean).length >= 3) add('IP address', m.index!, m.index! + m[0].length) // three groups at least: a::b and ::1 aren't one
  for (const m of text.matchAll(HOME)) if (m[1] !== 'Shared') add('account name', m.index! + m[0].length - m[1].length, m.index! + m[0].length)
  return out.sort((x, y) => x.start - y.start)
}
