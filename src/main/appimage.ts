// Linux self-update (update.ts on Linux): when Laki runs as an AppImage ($APPIMAGE, the file AppImage's runtime says it
// started from) that it may replace (a file it can write, in a folder it can write), Update downloads the release's
// AppImage for this architecture beside it (.<name>.download), checks it against the same release's SHA256SUMS.txt and
// gives it the running one's mode; Restart to update swaps it in by rename under the same name, the one it replaces
// kept as <name>.previous (one only, for Go back), then starts it. Anything else (not an AppImage, a file or folder it
// can't write, a release with none for this architecture): Download, the release's page, as before.
// SHA256SUMS.txt is used only once its .sig (Ed25519, base64, scripts/sums-key.ts at release) verifies over its exact
// bytes with the key built in (shared/update.ts SUMS_KEY): a missing or bad one, or none built in, refuses the update.
// Publishing a release that installs takes the key in the releasing Mac's Keychain, not only GitHub (docs/trust.md).
// No electron here (test/appimage.test.ts runs it on node): update.ts passes Electron's net.fetch
import { createHash, createPublicKey, verify } from 'node:crypto'
import { accessSync, chmodSync, closeSync, constants, existsSync, openSync, readFileSync, renameSync, rmSync, statSync, writeSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { writeAtomic } from '../shared/conn.ts'
import { appImageName, type Kept, newer, STATE_V, SUMS_KEY, sumOf } from '../shared/update.ts'

// the AppImage this copy started from, when it's one Laki may replace
export function appImageOf(env: Record<string, string | undefined> = process.env, platform = process.platform): string | undefined {
  const f = env.APPIMAGE
  if (platform !== 'linux' || !f || !f.startsWith('/')) return
  try {
    if (!statSync(f).isFile()) return
    accessSync(f, constants.W_OK)
    accessSync(dirname(f), constants.W_OK)
    return f
  } catch {
    return
  }
}
const partOf = (f: string) => join(dirname(f), `.${basename(f)}.download`)
export const previousOf = (f: string) => `${f}.previous`
// as Laki starts: a download a quit cut short (Restart to update's lives in memory only, so one left is unused)
export const appImageTidy = (f: string) => rmSync(partOf(f), { force: true })
// the kept one's version (<keptFile>: written as it's swapped out), while its file is there
export function keptOf(f: string, keptFile: string): Kept | undefined {
  try {
    const k = JSON.parse(readFileSync(keptFile, 'utf8'))
    return typeof k?.version === 'string' && existsSync(previousOf(f)) ? k : undefined
  } catch {
    return undefined
  }
}
// why Go back can't (undefined: it can): only to an older version that's still there
export const backWhy = (version: string, k?: Kept) => (!k ? 'No earlier version is kept' : !newer(version, k.version) ? `Laki ${k.version} isn't older than this one` : undefined)

type Fetch = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<Response>
async function get(fetch: Fetch, url: string, signal: AbortSignal) {
  const r = await fetch(url, { signal, headers: { 'user-agent': 'Laki' } })
  if (!r.ok) throw new Error(`the release answered ${r.status} for ${basename(new URL(url).pathname)}`)
  return r
}
// the release's SHA256SUMS.txt, its signature checked over its exact bytes with key (SPKI DER, base64): its text
export async function sumsGet(fetch: Fetch, base: string, signal: AbortSignal, key = SUMS_KEY): Promise<string> {
  if (!key) throw new Error('this build has no release key to check an update with: download it instead')
  const sums = Buffer.from(await (await get(fetch, `${base}/SHA256SUMS.txt`, signal)).arrayBuffer())
  const r = await fetch(`${base}/SHA256SUMS.txt.sig`, { signal, headers: { 'user-agent': 'Laki' } })
  if (r.status === 404) throw new Error("the release's SHA256SUMS.txt isn't signed: not installed")
  if (!r.ok) throw new Error(`the release answered ${r.status} for SHA256SUMS.txt.sig`)
  const sig = Buffer.from((await r.text()).trim(), 'base64')
  const pub = createPublicKey({ key: Buffer.from(key, 'base64'), format: 'der', type: 'spki' })
  if (sig.length !== 64 || !verify(null, sums, pub, sig)) throw new Error("the release's SHA256SUMS.txt signature isn't Laki's: not installed")
  return sums.toString('utf8')
}
// the release's AppImage for this architecture (base: its download folder's URL), beside f, checked; its path
// key: the release key's public half (tests' own; else SUMS_KEY)
export async function appImageGet(o: { f: string; base: string; version: string; arch: string; fetch: Fetch; progress?: (got: number, all: number) => void; ms?: number; key?: string }): Promise<string> {
  const name = appImageName(o.version, o.arch)
  const signal = AbortSignal.timeout(o.ms ?? 30 * 60_000)
  const want = sumOf(await sumsGet(o.fetch, o.base, signal, o.key), name)
  if (!want) throw new Error(`the release's SHA256SUMS.txt has no ${name}`)
  const r = await get(o.fetch, `${o.base}/${name}`, signal)
  const all = Number(r.headers.get('content-length')) || 0
  const part = partOf(o.f)
  rmSync(part, { force: true })
  const fd = openSync(part, 'wx', 0o600)
  const hash = createHash('sha256')
  let got = 0
  try {
    for await (const chunk of r.body as unknown as AsyncIterable<Uint8Array>) {
      hash.update(chunk)
      for (let off = 0; off < chunk.length; ) off += writeSync(fd, chunk, off)
      got += chunk.length
      o.progress?.(got, all)
    }
  } catch (e) {
    closeSync(fd)
    rmSync(part, { force: true })
    throw e
  }
  closeSync(fd)
  if (hash.digest('hex') !== want) {
    rmSync(part, { force: true })
    throw new Error(`${name} doesn't match the release's SHA256SUMS.txt: not installed`)
  }
  chmodSync(part, statSync(o.f).mode & 0o7777) // the running one's mode: executable as it was
  return part
}
// Restart to update: the checked download in under f's name, f kept as .previous with its version; the caller starts it
export function appImageSwap(f: string, part: string, version: string, keptFile: string) {
  if (!existsSync(part)) throw new Error('The download is gone: update again')
  renameSync(f, previousOf(f)) // one kept: the one before it goes
  try {
    renameSync(part, f)
  } catch (e) {
    renameSync(previousOf(f), f) // as it was
    throw e
  }
  writeAtomic(keptFile, JSON.stringify({ version, stateV: STATE_V } satisfies Kept), 0o600) // this copy's: the data it reads (backOf)
}
// Go back: the kept one in again, this one (version) kept instead; the caller starts it
export function appImageBack(f: string, version: string, keptFile: string) {
  const why = backWhy(version, keptOf(f, keptFile))
  if (why) return why
  const tmp = `${f}.swap`
  renameSync(f, tmp)
  renameSync(previousOf(f), f)
  renameSync(tmp, previousOf(f))
  writeAtomic(keptFile, JSON.stringify({ version, stateV: STATE_V } satisfies Kept), 0o600)
  return undefined
}
