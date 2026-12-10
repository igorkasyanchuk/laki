// #2: another browser's sign-ins (src/main/cookies.ts): Chromium's values decrypted with a fake Keychain password,
// Safari's binary file parsed, a database read as it is, the site filter, Google's left out, what Electron takes.
// Fakes in a temp folder only: never a real browser's files
import assert from 'node:assert/strict'
import { createCipheriv, createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { binaryCookies, chromiumKey, chromiumValue, electronCookie, forSite, GOOGLE, profileOf, sqlRows } from '../src/main/cookies.ts'

const seal = (plain: Buffer, pass: string) => {
  const c = createCipheriv('aes-128-cbc', chromiumKey(pass), Buffer.alloc(16, ' '))
  return Buffer.concat([Buffer.from('v10'), c.update(plain), c.final()]).toString('hex')
}

test('a Chromium value decrypts with its key; version 24 drops the host hash ahead of it', () => {
  const key = chromiumKey('fake-secret')
  assert.equal(chromiumValue(seal(Buffer.from('sess-123'), 'fake-secret'), key, 23), 'sess-123')
  const hash = createHash('sha256').update('.example.com').digest()
  assert.equal(chromiumValue(seal(Buffer.concat([hash, Buffer.from('sess-456')]), 'fake-secret'), key, 24), 'sess-456')
  assert.equal(chromiumValue(Buffer.from('plain').toString('hex'), key, 24), 'plain') // not v10: as it is
  assert.throws(() => chromiumValue(seal(Buffer.from('x'.repeat(40)), 'another'), key, 23)) // another key: left out by the caller
})

// one page, its cookies as Safari writes them
function binaryFile(cookies: { domain: string; name: string; path: string; value: string; flags: number; expires: number }[]) {
  const recs = cookies.map(c => {
    const strs = [c.domain, c.name, c.path, c.value].map(s => Buffer.from(`${s}\0`))
    const head = Buffer.alloc(56)
    let off = 56
    head.writeUInt32LE(56 + strs.reduce((n, s) => n + s.length, 0), 0)
    head.writeUInt32LE(c.flags, 8)
    strs.forEach((s, i) => (head.writeUInt32LE(off, 16 + i * 4), (off += s.length)))
    head.writeDoubleLE(c.expires - 978307200, 40)
    return Buffer.concat([head, ...strs])
  })
  const start = 8 + recs.length * 4 + 4
  const offs = Buffer.alloc(recs.length * 4)
  let at = start
  recs.forEach((r, i) => (offs.writeUInt32LE(at, i * 4), (at += r.length)))
  const page = Buffer.concat([Buffer.from([0, 0, 1, 0]), (b => (b.writeUInt32LE(recs.length), b))(Buffer.alloc(4)), offs, Buffer.alloc(4), ...recs])
  const size = Buffer.alloc(4)
  size.writeUInt32BE(page.length)
  return Buffer.concat([Buffer.from('cook'), Buffer.from([0, 0, 0, 1]), size, page, Buffer.alloc(8)])
}

test("Safari's binary cookies: domain, name, path, value, flags and expiry", () => {
  const exp = Math.floor(Date.now() / 1000) + 86400
  const got = binaryCookies(binaryFile([
    { domain: '.stripe.com', name: 'sid', path: '/', value: 'fake-session', flags: 5, expires: exp },
    { domain: 'admin.example.com', name: 'x', path: '/app', value: 'y', flags: 0, expires: exp },
  ]))
  assert.deepEqual(got.map(c => [c.domain, c.name, c.path, c.value, c.secure, c.httpOnly, Math.round(c.expires!)]), [
    ['.stripe.com', 'sid', '/', 'fake-session', true, true, exp],
    ['admin.example.com', 'x', '/app', 'y', false, false, exp],
  ])
  assert.throws(() => binaryCookies(Buffer.from('nope')), /Safari's cookie file/)
})

test('a cookie database is read as it is, a path with a space in it too', { skip: !existsSync('/usr/bin/sqlite3') }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'laki-cookies-'))
  try {
    mkdirSync(join(dir, 'Default Profile'))
    const db = join(dir, 'Default Profile', 'Cookies')
    execFileSync('/usr/bin/sqlite3', [db, "create table cookies(host_key, name, value, encrypted_value blob, path); insert into cookies values('.example.com', 'a', 'b', x'763130', '/');"])
    assert.deepEqual(await sqlRows(db, 'select host_key h, name n, hex(encrypted_value) x from cookies'), [{ h: '.example.com', n: 'a', x: '763130' }])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('sites: a site takes its subdomains and the parent domain that applies to it; Google stays', () => {
  assert.ok(forSite('.stripe.com', ['dashboard.stripe.com']))
  assert.ok(forSite('dashboard.stripe.com', ['stripe.com']))
  assert.ok(!forSite('.notstripe.com', ['stripe.com']))
  assert.ok(forSite('anything.dev', []))
  for (const g of ['google.com', 'accounts.google.com', 'google.co.uk', 'www.youtube.com']) assert.ok(GOOGLE.test(g), g)
  for (const g of ['googlesyndication.example', 'notgoogle.com', 'stripe.com']) assert.ok(!GOOGLE.test(g), g)
})

test("what Electron's cookies.set takes: a host-only cookie has no domain, SameSite=None only over HTTPS", () => {
  const c = electronCookie({ domain: 'app.example.com', name: '__Host-s', value: 'v', path: '/', secure: true, httpOnly: true, sameSite: 'lax', expires: 2e9 })
  assert.deepEqual(c, { url: 'https://app.example.com/', name: '__Host-s', value: 'v', path: '/', secure: true, httpOnly: true, sameSite: 'lax', expirationDate: 2e9 })
  const d = electronCookie({ domain: '.example.com', name: 'n', value: 'v', path: '/x', secure: false, httpOnly: false, sameSite: 'no_restriction' })
  assert.equal(d.url, 'http://example.com/x')
  assert.equal(d.domain, '.example.com')
  assert.equal(d.sameSite, 'unspecified')
  assert.equal('expirationDate' in d, false) // a session cookie
})

test('a profile by its folder or its name (--profile Work), else the first; an unknown one names the others', () => {
  const home = mkdtempSync(join(tmpdir(), 'laki-home-')) // a fake home: never yours
  const was = process.env.HOME
  try {
    process.env.HOME = home
    const chrome = join(home, 'Library/Application Support/Google/Chrome')
    for (const d of ['Default', 'Profile 1']) (mkdirSync(join(chrome, d), { recursive: true }), writeFileSync(join(chrome, d, 'Cookies'), ''))
    writeFileSync(join(chrome, 'Local State'), JSON.stringify({ profile: { info_cache: { Default: { name: 'Personal' }, 'Profile 1': { name: 'Work' } } } }))
    assert.equal(profileOf('chrome', 'Work'), 'Profile 1')
    assert.equal(profileOf('chrome', 'profile 1'), 'Profile 1')
    assert.equal(profileOf('chrome'), 'Default')
    assert.throws(() => profileOf('chrome', 'Play'), /no profile Play: Personal, Work/)
  } finally {
    process.env.HOME = was
    rmSync(home, { recursive: true, force: true })
  }
})
