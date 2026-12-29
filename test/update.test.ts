import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parseLink } from '../src/renderer/src/links.ts'
import { ALLOW, localFeed, zipOf } from '../src/main/updateFeed.ts'
import { appImageName, BACK_FREE, backOf, backRefused, backSteps, goneFree, COPY_STEPS, copyApp, feedName, feedOf, heldUntil, keepWhy, keptSwap, newer, newsSince, notesOf, outLine, proxyOf, proxyWhy, RELEASES, releaseFor, releaseOf, STATE_V, sumOf, verdict, notesParts } from '../src/shared/update.ts'

test('newer: numbers by part, a pre-release before its release, a leading v', () => {
  assert.equal(newer('0.25.0', '0.24.0'), true)
  assert.equal(newer('0.24.10', '0.24.9'), true)
  assert.equal(newer('1.0.0', '0.99.99'), true)
  assert.equal(newer('v0.25.0', '0.25.0'), false)
  assert.equal(newer('0.24.0', '0.25.0'), false)
  assert.equal(newer('0.25.0', '0.25.0-beta.2'), true)
  assert.equal(newer('0.25.0-beta.10', '0.25.0-beta.2'), true)
  assert.equal(newer('0.25.0-beta.1', '0.25.0'), false)
  assert.equal(newer('1.0.0-rc-2', '1.0.0-rc-1'), true) // a hyphen inside the pre-release
})

test("releaseOf: GitHub's latest release, with this Mac's feed or not", () => {
  const r = { tag_name: 'v0.25.0', body: ' - new things \n', html_url: 'https://github.com/x/y/releases/tag/v0.25.0', assets: [{ name: 'Laki-0.25.0-arm64.zip' }, { name: feedName('arm64') }] }
  assert.deepEqual(releaseOf(r, 'arm64'), { version: '0.25.0', notes: '- new things', url: r.html_url, at: undefined, feed: true })
  assert.equal(releaseOf(r, 'x64')!.feed, false)
  assert.equal(releaseOf({}, 'arm64'), null)
})

test('E82 releaseFor: an Intel copy is offered the newest release with its feed, never a newer one without it', () => {
  const r = (v: string, arches: string[], o = {}) => ({ tag_name: `v${v}`, assets: arches.map(a => ({ name: feedName(a) })), ...o })
  const list = [r('0.115.0', ['arm64']), r('0.114.0', ['arm64']), r('0.114.0-beta.1', ['arm64', 'x64'], { prerelease: true }), r('0.116.0', ['arm64', 'x64'], { draft: true }), r('0.9.0', ['x64']), r('0.113.0', ['arm64', 'x64'])]
  assert.deepEqual([releaseFor(list, 'x64')?.version, releaseFor(list, 'x64')?.feed], ['0.113.0', true])
  assert.equal(releaseFor(list, 'arm64')?.version, '0.115.0')
  assert.equal(verdict(releaseFor(list, 'x64'), '0.113.0', {}, 0), 'none', 'at the newest one for it: nothing to install')
  assert.equal(releaseFor([r('0.114.0', ['arm64'])], 'x64'), null)
})

test("feedOf: Squirrel.Mac's static feed for one Mac's zip", () => {
  const f = JSON.parse(feedOf('0.25.0', 'x64', 'notes', '2026-10-22T00:00:00.000Z'))
  assert.equal(f.currentRelease, '0.25.0')
  assert.deepEqual(f.releases[0].updateTo, { version: '0.25.0', name: 'Laki 0.25.0', notes: 'notes', pub_date: '2026-10-22T00:00:00Z', url: `https://github.com/${RELEASES}/releases/download/v0.25.0/Laki-0.25.0-x64.zip` })
})

test("the app checks the repo releases go to (package.json's build.publish)", () => {
  const p = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).build.publish
  assert.equal(RELEASES, `${p.owner}/${p.repo}`)
})

test('the app menu\'s Check for Updates… link opens General at its Updates group', () => {
  assert.deepEqual(parseLink('laki://settings/general?spot=Updates'), { to: 'settings', section: 'general', spot: 'Updates' })
  assert.deepEqual(parseLink('laki://settings/general'), { to: 'settings', section: 'general' })
})

test('R7 verdict: a skipped version is not offered, the next one is; the delay holds a release unless let in', () => {
  const rel = (version: string, at = '2026-11-01T00:00:00Z') => ({ version, notes: '', url: '', at, feed: true })
  const now = Date.parse('2026-11-02T00:00:00Z')
  assert.equal(verdict(null, '0.47.0', {}, 0, now), 'none')
  assert.equal(verdict(rel('0.47.0'), '0.47.0', {}, 0, now), 'none')
  assert.equal(verdict(rel('0.48.0'), '0.47.0', {}, 0, now), 'offer')
  assert.equal(verdict(rel('0.48.0'), '0.47.0', { pass: '0.48.0' }, 0, now), 'passed')
  assert.equal(verdict(rel('0.49.0'), '0.47.0', { pass: '0.48.0' }, 0, now), 'offer', 'a newer one')
  assert.equal(verdict(rel('0.48.0'), '0.48.0', { pass: '0.48.0' }, 0, now), 'none', 'installed by hand: nothing to skip')
  assert.equal(typeof verdict(rel('0.48.0'), '0.47.0', {}, 7, now), 'number', 'held by the delay')
  assert.equal(verdict(rel('0.48.0'), '0.47.0', { skip: '0.48.0' }, 7, now), 'offer', 'Skip the delay once')
  assert.equal(verdict(rel('0.48.0'), '0.47.0', { pass: '0.48.0', skip: '0.48.0' }, 7, now), 'passed')
})

test('heldUntil: a release waits out the update delay from its publish date', () => {
  const at = '2026-11-01T12:00:00Z'
  const t = Date.parse(at)
  assert.equal(heldUntil(at, 3, t + 86_400_000), t + 3 * 86_400_000) // a day old, 3 days asked: held
  assert.equal(heldUntil(at, 3, t + 3 * 86_400_000), undefined) // old enough: offered
  assert.equal(heldUntil(at, 0, t), undefined) // no delay
  assert.equal(heldUntil(undefined, 7, t), undefined) // no date: offered, never held for good
  assert.equal(heldUntil('not a date', 7, t), undefined)
})

test("U13: What's new: a version's first three lines, each with its trailing laki:// link apart", () => {
  const md = `<!-- a comment
## 0.9.0 · in a comment -->

## Next

- Not out yet. [Try it](laki://board)

## 0.49.0 · Nov 20, 2026

- The quick bar opens from any app. [Try it](laki://quick)
- A plain line, [a link](https://example.com) inside it.
- Remote access keeps its address. [Open it](laki://settings/remote?spot=Address)
- A fourth line.

## 0.48.0 · Nov 11, 2026

- Older.
`
  assert.deepEqual(notesOf(md, '0.49.0'), [
    { text: 'The quick bar opens from any app.', link: 'laki://quick' },
    { text: 'A plain line, [a link](https://example.com) inside it.' },
    { text: 'Remote access keeps its address.', link: 'laki://settings/remote?spot=Address' },
  ])
  assert.deepEqual(notesOf(md, '0.48.0'), [{ text: 'Older.' }])
  assert.deepEqual(notesOf(md, '0.4.0'), [], 'no section: nothing')
  assert.deepEqual(notesOf(md, '0.9.0'), [], 'a heading in a comment is none')
  assert.deepEqual(notesOf(md, '0.49'), [], 'a version exactly')
  // the real file: every released version's lines parse, a link only ever laki://
  const real = readFileSync(new URL('../docs/release-notes.md', import.meta.url), 'utf8')
  for (const v of [...real.matchAll(/^## (\d+\.\d+\.\d+) ·/gm)].map(m => m[1]).slice(0, 5)) {
    const lines = notesOf(real, v)
    assert.ok(lines.length > 0 && lines.length <= 3, v)
    for (const l of lines) assert.ok(!l.link || l.link.startsWith('laki://'), v)
  }
})

// U13 after skipped versions: newest first, each Try line, then each section's first line not picked, up to max; the rest
// counted; one version: notesOf's three; seen unknown or not in the file: current's alone
test("U13 newsSince: skipped versions' Try lines, then each one's first line, up to max; the rest counted", () => {
  const md = `# Release notes

## Next

- Not out yet. [Try it](laki://next)

## 0.77.0 · Dec 1, 2026

- Newest first line.
- Newest second line.
- Newest third line.
- Newest fourth line.

## 0.76.0 · Nov 28, 2026

- Middle first line.
- Middle tried. [Try it](laki://middle)

## 0.75.0 · Nov 25, 2026

- Old first line.
- Old tried. [Try it](laki://old)
- Old third line.

## 0.74.0 · Nov 20, 2026

- Seen already. [Try it](laki://seen)
`
  // one version: as notesOf, the rest counted
  assert.deepEqual(newsSince(md, '0.76.0', '0.77.0'), { lines: notesOf(md, '0.77.0'), more: 1, versions: ['0.77.0'] })
  assert.deepEqual(newsSince(md, '0.75.0', '0.76.0'), { lines: notesOf(md, '0.76.0'), more: 0, versions: ['0.76.0'] }, 'three or fewer: as before')
  // two skipped: an older Try line before the newest's plain first line
  assert.deepEqual(newsSince(md, '0.74.0', '0.77.0'), {
    lines: [
      { text: 'Middle tried.', link: 'laki://middle' },
      { text: 'Old tried.', link: 'laki://old' },
      { text: 'Newest first line.' },
      { text: 'Middle first line.' },
      { text: 'Old first line.' },
    ],
    more: 4,
    versions: ['0.77.0', '0.76.0', '0.75.0'],
  })
  // max
  assert.deepEqual(newsSince(md, '0.74.0', '0.77.0', 3), { lines: [{ text: 'Middle tried.', link: 'laki://middle' }, { text: 'Old tried.', link: 'laki://old' }, { text: 'Newest first line.' }], more: 6, versions: ['0.77.0', '0.76.0', '0.75.0'] })
  // seen unknown, absent from the file, or a later one (Go back): current's alone
  for (const seen of [undefined, '0.70.0', '0.78.0', '0.77.0']) assert.deepEqual(newsSince(md, seen, '0.76.0').versions, ['0.76.0'], String(seen))
  assert.deepEqual(newsSince(md, '0.74.0', '0.79.0'), { lines: [], more: 0, versions: [] }, 'current not in the file: nothing')
})

test('#G1 Go back: a copy kept only by the packaged Mac app with 1 GB free; refused unless the kept one is older, intact and the same developer', () => {
  assert.equal(keepWhy({ mac: true, packaged: true, free: BACK_FREE }), undefined)
  assert.equal(keepWhy({ mac: true, packaged: true, free: BACK_FREE - 1 }), 'under 1 GB free')
  assert.equal(keepWhy({ mac: false, packaged: true, free: BACK_FREE * 9 }), 'not the packaged Mac app')
  assert.equal(keepWhy({ mac: true, packaged: false, free: BACK_FREE * 9 }), 'not the packaged Mac app')
  const ok = { mac: true, packaged: true, version: '0.64.0', kept: { version: '0.63.0', stateV: STATE_V }, plist: '0.63.0', verified: true, team: 'TEAM1', ownTeam: 'TEAM1' }
  assert.equal(backRefused(ok), undefined)
  for (const [c, why] of [
    [{ ...ok, mac: false }, /Mac app only/],
    [{ ...ok, packaged: false }, /Mac app only/],
    [{ ...ok, kept: undefined }, /No earlier version/],
    [{ ...ok, plist: '0.62.0' }, /isn't Laki 0\.63\.0/],
    [{ ...ok, plist: undefined }, /isn't Laki 0\.63\.0/],
    [{ ...ok, kept: { version: '0.64.0' }, plist: '0.64.0' }, /isn't older/],
    [{ ...ok, kept: { version: '0.65.0' }, plist: '0.65.0' }, /isn't older/],
    [{ ...ok, verified: false }, /signature doesn't check out/],
    [{ ...ok, ownTeam: undefined }, /isn't signed with a Developer ID/],
    [{ ...ok, team: undefined }, /another developer/],
    [{ ...ok, team: 'TEAM2' }, /another developer/],
  ] as const)
    assert.match(backRefused(c) ?? '', why, JSON.stringify(c))
  // the data warning: a kept version that reads an older state.json (or doesn't say which)
  assert.deepEqual(backOf({ version: '0.63.0', stateV: STATE_V }), { version: '0.63.0' })
  assert.deepEqual(backOf({ version: '0.63.0', stateV: STATE_V - 1 }), { version: '0.63.0', newerData: true })
  assert.deepEqual(backOf({ version: '0.63.0' }), { version: '0.63.0', newerData: true })
})

test("outLine: a newer release's line in Settings › Updates; on Linux, replace the AppImage unless Laki can", () => {
  assert.equal(outLine('0.67.0', 'darwin'), 'Laki 0.67.0 is out')
  assert.equal(outLine('0.67.0', ''), 'Laki 0.67.0 is out')
  assert.equal(outLine('0.67.0', 'linux'), 'Laki 0.67.0 is out: download it and replace this AppImage')
  assert.equal(outLine('0.67.0', 'linux', true), 'Laki 0.67.0 is out', 'an AppImage it updates itself')
  // Linux's feed: this architecture's AppImage and the release's SHA256SUMS.txt, both
  const r = { tag_name: 'v0.70.0', assets: [{ name: 'Laki-0.70.0-x86_64.AppImage' }, { name: 'Laki-0.70.0-arm64.AppImage' }, { name: 'SHA256SUMS.txt' }] }
  assert.equal(releaseOf(r, 'x64', 'linux')!.feed, true)
  assert.equal(releaseOf(r, 'arm64', 'linux')!.feed, true)
  assert.equal(releaseOf({ ...r, assets: r.assets.slice(0, 2) }, 'x64', 'linux')!.feed, false, 'no sums: no self-update')
  // E82: between every tenth minor a release has no AppImage: the newest that has one is offered
  assert.equal(releaseFor([{ tag_name: 'v99.0.0', assets: [{ name: 'update-mac-arm64.json' }] }, r], 'x64', 'linux')!.version, releaseOf(r, 'x64', 'linux')!.version)
  assert.equal(releaseFor([r], 'x64'), null)
  assert.equal(releaseOf(r, 'arm64')!.feed, false, "a Mac's feed is its own")
  assert.equal(appImageName('0.70.0', 'x64'), 'Laki-0.70.0-x86_64.AppImage')
  const sums = `${'a'.repeat(64)}  Laki-0.70.0-arm64.dmg\n${'B'.repeat(64)} *Laki-0.70.0-x86_64.AppImage\n`
  assert.equal(sumOf(sums, 'Laki-0.70.0-x86_64.AppImage'), 'b'.repeat(64))
  assert.equal(sumOf(sums, 'Laki-0.70.0-arm64.AppImage'), undefined)
})

test("#G1's copy: an APFS clone first, ditto when it fails (its half copy removed between), none after a stop; the record swapped last", async () => {
  assert.deepEqual(COPY_STEPS('/A.app', '/b/A.app'), [['/bin/cp', ['-c', '-R', '/A.app', '/b/A.app']], ['/usr/bin/ditto', ['/A.app', '/b/A.app']]])
  const did: string[] = []
  const run = (ok: string[]) => async (cmd: string) => (did.push(cmd), ok.includes(cmd))
  const clean = () => void did.push('clean')
  assert.equal(await copyApp('/A.app', '/b/A.app', run(['/bin/cp']), clean), true)
  assert.deepEqual(did.splice(0), ['/bin/cp'], 'a clone: done')
  assert.equal(await copyApp('/A.app', '/b/A.app', run(['/usr/bin/ditto']), clean), true)
  assert.deepEqual(did.splice(0), ['/bin/cp', 'clean', '/usr/bin/ditto'], 'another volume: ditto')
  assert.equal(await copyApp('/A.app', '/b/A.app', run([]), clean), false)
  assert.deepEqual(did.splice(0), ['/bin/cp', 'clean', '/usr/bin/ditto', 'clean'])
  assert.equal(await copyApp('/A.app', '/b/A.app', run([]), clean, () => true), false)
  assert.deepEqual(did.splice(0), ['/bin/cp', 'clean'], 'stopped: no ditto after it')
  const fs: string[] = []
  keptSwap({ rm: p => void fs.push(`rm ${p}`), move: (a, b) => void fs.push(`mv ${a} ${b}`), write: (p, t) => void fs.push(`write ${p} ${t}`) }, { record: 'k.json', app: 'K.app', next: 'n/K.app' }, { version: '1.2.0', stateV: 2 })
  assert.deepEqual(fs, ['rm k.json', 'rm K.app', 'mv n/K.app K.app', 'write k.json {"version":"1.2.0","stateV":2}'])
})

test("proxyOf: the updater's session rules without the name or password; those decoded, for an asking proxy only", () => {
  assert.equal(proxyOf(''), undefined)
  assert.equal(proxyOf('socks5://h:1080'), undefined)
  assert.deepEqual(proxyOf('http://proxy.lan:3128'), { rules: 'http://proxy.lan:3128', host: 'proxy.lan', port: 3128 })
  const p = proxyOf(' http://me%40work:p%3Ass@proxy.lan:3128 ')!
  assert.deepEqual(p, { rules: 'http://proxy.lan:3128', host: 'proxy.lan', port: 3128, user: 'me@work', pass: 'p:ss' })
  assert.deepEqual(proxyOf('https://[::1]'), { rules: 'https://[::1]', host: '::1', port: 443 })
  assert.equal(proxyOf('http://50%off:x@h')!.user, '50%off', 'a lone % kept')
})

test('proxyWhy: a dead or asking proxy said as the proxy, by its address only; anything else as it was', () => {
  const p = proxyOf('http://me:secret@proxy.lan:3128')!
  const dead = proxyWhy(new Error('net::ERR_PROXY_CONNECTION_FAILED'), p)
  assert.match(dead, /^your Outbound proxy \(proxy\.lan:3128\) didn't answer \(net::ERR_PROXY_CONNECTION_FAILED\): nothing went around it$/)
  assert.match(proxyWhy(new Error('407'), p), /wants a name and password/)
  assert.match(proxyWhy(new Error('net::ERR_TUNNEL_CONNECTION_FAILED'), p), /didn't answer/)
  assert.equal(proxyWhy(new Error('GitHub answered 500'), p), 'GitHub answered 500')
  for (const m of [dead, proxyWhy(new Error('407'), p)]) assert.doesNotMatch(m, /secret/)
})

test("localFeed: Squirrel's feed and zip through the proxy's fetch, from 127.0.0.1 under a random path, once; the proxy down: nothing listens, nothing else fetched", async () => {
  const zip = `${ALLOW}v1.2.0/Laki-1.2.0-arm64.zip`
  const asked: string[] = []
  const fetch = async (u: string) => {
    asked.push(u)
    if (u.endsWith('.json')) return new Response(JSON.stringify({ currentRelease: '1.2.0', releases: [{ version: '1.2.0', updateTo: { version: '1.2.0', url: zip } }] }))
    return new Response('PK-zip-bytes', { headers: { 'content-length': '12' } })
  }
  const f = await localFeed({ fetch, feed: 'https://github.com/x/y/releases/download/v1.2.0/feed.json' })
  const m = /^http:\/\/127\.0\.0\.1:(\d+)\/([0-9a-f]{32})\/feed\.json$/.exec(f.url)
  assert.ok(m, f.url)
  const base = f.url.replace(/feed\.json$/, '')
  assert.equal((await globalThis.fetch(`http://127.0.0.1:${m[1]}/feed.json`)).status, 404, 'no token: nothing')
  assert.equal((await globalThis.fetch(`http://127.0.0.1:${m[1]}/${'0'.repeat(32)}/update.zip`)).status, 404, 'another token')
  const feed = await (await globalThis.fetch(f.url)).json()
  assert.equal(feed.releases[0].updateTo.url, `${base}update.zip`, 'the zip from here')
  assert.equal(await (await globalThis.fetch(`${base}update.zip`)).text(), 'PK-zip-bytes')
  assert.deepEqual(asked, ['https://github.com/x/y/releases/download/v1.2.0/feed.json', zip])
  await assert.rejects(globalThis.fetch(`${base}update.zip`), 'sent once: closed')
  f.close()
  // the proxy down (the fetch's own error, proxyWhy's words): it throws before any server, and asks for nothing more
  asked.length = 0
  const dead = async (u: string) => (asked.push(u), Promise.reject(new Error("your Outbound proxy (proxy.lan:3128) didn't answer (net::ERR_PROXY_CONNECTION_FAILED): nothing went around it")))
  await assert.rejects(localFeed({ fetch: dead, feed: 'https://github.com/x/y/feed.json' }), /didn't answer/)
  assert.equal(asked.length, 1)
  // a feed whose download isn't GitHub's: refused
  await assert.rejects(localFeed({ fetch: async () => new Response(JSON.stringify({ currentRelease: '1', releases: [{ version: '1', updateTo: { url: 'http://evil.example/x.zip' } }] })), feed: 'https://github.com/x/y/feed.json' }), /names no download/)
})

test("localFeed: a zip from another GitHub repo, or one that climbs out of the releases' downloads, is refused before anything listens", async () => {
  assert.equal(ALLOW, `https://github.com/${RELEASES}/releases/download/`)
  for (const url of [
    'https://github.com/other-owner/repo/releases/download/v1/app.zip',
    `https://github.com/${RELEASES}-evil/releases/download/v1/app.zip`,
    `${ALLOW}../../../../other-owner/repo/releases/download/v1/app.zip`,
    `${ALLOW}%2e%2e/%2e%2e/%2e%2e/%2e%2e/other-owner/repo/releases/download/v1/app.zip`,
    `https://github.com.evil.example/${RELEASES}/releases/download/v1/app.zip`,
    'not a url',
    42,
  ]) {
    const asked: string[] = []
    const fetch = async (u: string) => (asked.push(u), new Response(JSON.stringify({ currentRelease: '1', releases: [{ version: '1', updateTo: { url } }] })))
    await assert.rejects(localFeed({ fetch, feed: `${ALLOW}v1/feed.json` }), /names no download/, String(url))
    assert.deepEqual(asked, [`${ALLOW}v1/feed.json`], `only the feed asked for: ${url}`)
    assert.equal(zipOf(url), undefined, String(url))
  }
  assert.equal(zipOf(`${ALLOW}v1/Laki-1-arm64.zip`), `${ALLOW}v1/Laki-1-arm64.zip`)
  assert.equal(zipOf('https://github.com/x/y/releases/download/v1/a.zip', 'https://github.com/x/y/releases/download/'), 'https://github.com/x/y/releases/download/v1/a.zip', 'allow: another repo on purpose')
})

test("Go back's order: the daemon stopped before the swap, the old bundle left for the relaunched app; a daemon that won't stop: nothing swapped", async () => {
  const did: string[] = []
  const steps = (stop: boolean | Error, swap?: string) => ({
    stop: async () => (did.push('stop'), stop instanceof Error ? Promise.reject(stop) : stop),
    undo: () => void did.push('undo'),
    swap: () => (did.push('swap'), swap),
    note: () => void did.push('note'),
    relaunch: () => void did.push('relaunch'),
  })
  assert.equal(await backSteps(steps(true)), undefined)
  assert.deepEqual(did.splice(0), ['stop', 'swap', 'note', 'relaunch'])
  assert.match((await backSteps(steps(false))) ?? '', /daemon didn't stop/)
  assert.deepEqual(did.splice(0), ['stop', 'undo'], 'refused: the kept copy put back, nothing swapped')
  assert.match((await backSteps(steps(new Error('ECONNREFUSED')))) ?? '', /daemon didn't stop/)
  assert.deepEqual(did.splice(0), ['stop', 'undo'])
  assert.equal(await backSteps(steps(true, "Couldn't go back: EPERM")), "Couldn't go back: EPERM")
  assert.deepEqual(did.splice(0), ['stop', 'swap'], 'a failed swap: no note, no relaunch')
  // the old bundle goes only once nothing runs from it
  const gone = '/Applications/Laki.app.gone'
  assert.equal(goneFree(gone, '/sbin/launchd\n/Applications/Laki.app/Contents/MacOS/Laki\n'), true)
  assert.equal(goneFree(gone, '/Applications/Laki.app.gone/Contents/Frameworks/Laki Node.app/Contents/MacOS/Laki Node pty.js\n'), false)
})

test('F275: the release notes in parts: one a version, in order, nothing lost', () => {
  const md = readFileSync(new URL('../docs/release-notes.md', import.meta.url), 'utf8')
  const parts = notesParts(md)
  assert.equal(parts.length, md.replace(/<!--[\s\S]*?-->/g, '').split('\n').filter(l => l.startsWith('## ')).length)
  assert.ok(parts.length > 100 && parts.every(p => p.startsWith('## ') && !p.slice(3).includes('\n## ')))
  assert.equal(parts.join(''), md.replace(/<!--[\s\S]*?-->/g, '').trimStart())
  assert.deepEqual(notesParts('<!-- ## no -->\n\nintro\n## 2\n- a\n### b\n## 1\n- c\n'), ['## 2\n- a\n### b\n', '## 1\n- c\n'])
  assert.deepEqual(notesParts(''), [])
})
