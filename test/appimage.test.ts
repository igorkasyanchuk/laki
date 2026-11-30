// Linux self-update (src/main/appimage.ts): the release's AppImage downloaded beside the running one, checked against
// the release's SHA256SUMS.txt, swapped in under the same name and mode with one .previous kept; Go back swaps them;
// a copy that isn't an AppImage it may write is never one. A local server stands in for the release; a temp folder only
import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { chmodSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { appImageBack, appImageGet, appImageOf, appImageSwap, appImageTidy, keptOf, previousOf } from '../src/main/appimage.ts'
import { STATE_V } from '../src/shared/update.ts'

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')
// a release key of the test's own (never a real one): its public half as SUMS_KEY is, and a .sig of some text
const pair = () => generateKeyPairSync('ed25519')
const pubOf = (k: ReturnType<typeof pair>) => k.publicKey.export({ format: 'der', type: 'spki' }).toString('base64')
const sigOf = (k: ReturnType<typeof pair>, text: string) => `${sign(null, Buffer.from(text), k.privateKey).toString('base64')}\n`

test('appimage: downloaded and checked beside the running one; a wrong sum or none is never kept; swapped in with its mode, one kept; Go back and only to an older one', async t => {
  const d = mkdtempSync(join(tmpdir(), 'laki-appimage-'))
  t.after(() => rmSync(d, { recursive: true, force: true }))
  const f = join(d, 'Laki.AppImage')
  writeFileSync(f, 'old build')
  chmodSync(f, 0o755)
  const body = Buffer.alloc(300_000, 7)
  const k = pair()
  const key = pubOf(k)
  let sums = `${sha(body)}  Laki-0.70.0-x86_64.AppImage\n${'0'.repeat(64)}  Laki-0.70.0-arm64.AppImage\n`
  let sig: string | undefined // undefined: the release's .sig as it should be; '': none (404)
  const srv = createServer((req, res) => {
    if (req.url === '/v0.70.0/SHA256SUMS.txt') return res.end(sums)
    if (req.url === '/v0.70.0/SHA256SUMS.txt.sig') return sig === '' ? res.writeHead(404).end() : res.end(sig ?? sigOf(k, sums))
    if (req.url === '/v0.70.0/Laki-0.70.0-x86_64.AppImage' || req.url === '/v0.70.0/Laki-0.70.0-arm64.AppImage') return res.writeHead(200, { 'content-length': body.length }), res.end(body)
    res.writeHead(404).end()
  })
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r))
  t.after(() => srv.close())
  const base = `http://127.0.0.1:${(srv.address() as { port: number }).port}/v0.70.0`
  const seen: number[] = []
  const alls = new Set<number>()
  const part = await appImageGet({ f, base, version: '0.70.0', arch: 'x64', fetch, key, progress: (got, all) => (seen.push(got), alls.add(all)) })
  assert.equal(part, join(d, '.Laki.AppImage.download'))
  assert.deepEqual(readFileSync(part), body)
  assert.equal(statSync(part).mode & 0o777, 0o755, "the running one's mode")
  assert.equal(seen.at(-1), body.length)
  assert.ok(seen.every((n, i) => i === 0 || n > seen[i - 1]), 'its bytes only grow: a bar that never goes back')
  assert.deepEqual([...alls], [body.length], 'its size, as the release said it')
  // arm64's sum doesn't match its bytes: refused, nothing left; a release whose sums don't name it: refused
  await assert.rejects(appImageGet({ f, base, version: '0.70.0', arch: 'arm64', fetch, key }), /doesn't match the release's SHA256SUMS\.txt/)
  assert.ok(!existsSync(join(d, '.Laki.AppImage.download')))
  sums = ''
  await assert.rejects(appImageGet({ f, base, version: '0.70.0', arch: 'x64', fetch, key }), /has no Laki-0\.70\.0-x86_64\.AppImage/)
  await assert.rejects(appImageGet({ f, base: `${base}x`, version: '0.70.0', arch: 'x64', fetch, key }), /answered 404/)
  // the swap: the new one under the same name, the old one kept as .previous with its version
  sums = `${sha(body)}  Laki-0.70.0-x86_64.AppImage\n`
  const kept = join(d, 'kept.json')
  appImageSwap(f, await appImageGet({ f, base, version: '0.70.0', arch: 'x64', fetch, key }), '0.69.0', kept)
  assert.deepEqual(readFileSync(f), body)
  assert.equal(readFileSync(previousOf(f), 'utf8'), 'old build')
  assert.equal(statSync(f).mode & 0o777, 0o755)
  assert.deepEqual(keptOf(f, kept), { version: '0.69.0', stateV: STATE_V })
  assert.deepEqual(readdirSync(d).sort(), ['Laki.AppImage', 'Laki.AppImage.previous', 'kept.json'])
  // Go back: 0.69.0 in again, 0.70.0 kept; from 0.69.0, the newer one is no back
  assert.equal(appImageBack(f, '0.70.0', kept), undefined)
  assert.equal(readFileSync(f, 'utf8'), 'old build')
  assert.deepEqual(readFileSync(previousOf(f)), body)
  assert.match(String(appImageBack(f, '0.69.0', kept)), /0\.70\.0 isn't older than this one/)
  rmSync(previousOf(f))
  assert.equal(keptOf(f, kept), undefined, 'its file gone: none kept')
})

test("appimage: SHA256SUMS.txt is used only with the release key's signature over its exact bytes", async t => {
  const d = mkdtempSync(join(tmpdir(), 'laki-appimage-sig-'))
  t.after(() => rmSync(d, { recursive: true, force: true }))
  const f = join(d, 'Laki.AppImage')
  writeFileSync(f, 'old build')
  const body = Buffer.alloc(1000, 3)
  const k = pair()
  const sums = `${sha(body)}  Laki-0.70.0-x86_64.AppImage\n`
  let files: Record<string, string | Buffer> = {}
  const srv = createServer((req, res) => (req.url! in files ? res.end(files[req.url!]) : res.writeHead(404).end()))
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r))
  t.after(() => srv.close())
  const base = `http://127.0.0.1:${(srv.address() as { port: number }).port}/v`
  const get = (key = pubOf(k)) => appImageGet({ f, base, version: '0.70.0', arch: 'x64', fetch, key })
  const release = (o: { sums?: string; sig?: string }) => (files = { '/v/Laki-0.70.0-x86_64.AppImage': body, '/v/SHA256SUMS.txt': o.sums ?? sums, ...(o.sig !== undefined && { '/v/SHA256SUMS.txt.sig': o.sig }) })
  // a good signature: installed
  release({ sig: sigOf(k, sums) })
  const part = await get()
  assert.deepEqual(readFileSync(part), body)
  rmSync(part)
  // another key's signature, the sums changed after signing, garbage: refused, nothing downloaded
  for (const [o, why] of [[{ sig: sigOf(pair(), sums) }, 'another key'], [{ sums: `${sums}${'1'.repeat(64)}  x\n`, sig: sigOf(k, sums) }, 'the sums changed'], [{ sig: 'not base64 at all' }, 'garbage']] as const) {
    release(o)
    await assert.rejects(get(), /SHA256SUMS\.txt signature isn't Laki's: not installed/, why)
    assert.ok(!existsSync(join(d, '.Laki.AppImage.download')), why)
  }
  // no .sig in the release: refused, said so
  release({})
  await assert.rejects(get(), /SHA256SUMS\.txt isn't signed: not installed/)
  // a build with no key: never installs
  release({ sig: sigOf(k, sums) })
  await assert.rejects(get(''), /no release key to check an update with/)
})

test("appimage: only an AppImage on Linux it may write, in a folder it may write", t => {
  const d = mkdtempSync(join(tmpdir(), 'laki-appimage-'))
  t.after(() => (chmodSync(d, 0o755), rmSync(d, { recursive: true, force: true })))
  const f = join(d, 'Laki.AppImage')
  writeFileSync(f, 'x')
  assert.equal(appImageOf({ APPIMAGE: f }, 'linux'), f)
  assert.equal(appImageOf({ APPIMAGE: f }, 'darwin'), undefined)
  assert.equal(appImageOf({}, 'linux'), undefined)
  assert.equal(appImageOf({ APPIMAGE: 'Laki.AppImage' }, 'linux'), undefined, 'a full path only')
  assert.equal(appImageOf({ APPIMAGE: d }, 'linux'), undefined, 'a file only')
  chmodSync(f, 0o444)
  assert.equal(appImageOf({ APPIMAGE: f }, 'linux'), undefined, 'a file it may not write')
  chmodSync(f, 0o644)
  chmodSync(d, 0o555)
  assert.equal(appImageOf({ APPIMAGE: f }, 'linux'), undefined, 'a folder it may not write')
})

test('appimage: a download a quit cut short goes as Laki starts; the AppImage and its kept one stay', () => {
  const d = mkdtempSync(join(tmpdir(), 'laki-ai-'))
  const f = join(d, 'Laki.AppImage')
  for (const n of ['Laki.AppImage', 'Laki.AppImage.previous', '.Laki.AppImage.download']) writeFileSync(join(d, n), n)
  appImageTidy(f)
  assert.deepEqual(readdirSync(d).sort(), ['Laki.AppImage', 'Laki.AppImage.previous'])
  appImageTidy(f) // none: nothing
  rmSync(d, { recursive: true, force: true })
})
