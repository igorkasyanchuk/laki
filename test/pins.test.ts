// #P1: the remote page's service worker swaps in a new list only when every file it fetched matches (shared/pins.ts)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHash } from 'node:crypto'
import { pinDecide, pinPrint } from '../src/shared/pins.ts'
import { whatsOpen } from '../src/shared/whatsOpen.ts'

test("pinDecide: the same hashes swap; one that differs: keep the old cache and report it; one that didn't come: keep it, no report", () => {
  const want = { '/': 'aaa=', '/assets/index-1.js': 'bbb=', '/assets/index-1.css': 'ccc=' }
  assert.deepEqual(pinDecide(want, { ...want }), { swap: true, bad: [], missing: [] })
  assert.deepEqual(pinDecide(want, { ...want, '/assets/index-1.js': 'evil=' }), { swap: false, bad: ['/assets/index-1.js'], missing: [] })
  assert.deepEqual(pinDecide(want, { '/': 'aaa=', '/assets/index-1.css': 'ccc=' }), { swap: false, bad: [], missing: ['/assets/index-1.js'] }, "one that didn't come: kept, not reported")
  assert.deepEqual(pinDecide({}, {}), { swap: true, bad: [], missing: [] })
  // as the worker gets it: its source alone, nothing from outside
  const inWorker = new Function(`return (${pinDecide.toString()})`)() as typeof pinDecide
  assert.deepEqual(inWorker(want, { ...want, '/': 'x' }), { swap: false, bad: ['/'], missing: [] })
})

test("pinPrint: the first 8 hex of the page's SHA-256 in two groups, as the Mac and the remote page each make it; nothing from nothing", () => {
  const b64 = createHash('sha256').update('<html>laki</html>').digest('base64')
  const hex = createHash('sha256').update('<html>laki</html>').digest('hex')
  assert.equal(pinPrint(b64), `${hex.slice(0, 4)} ${hex.slice(4, 8)}`)
  assert.equal(pinPrint(undefined), undefined)
  assert.equal(pinPrint('!!not base64!!'), undefined)
  assert.equal(pinPrint('AAA='), undefined, 'too short')
})

test("What's open: remote access on a quick tunnel says its page isn't pinned; at a stable address it doesn't", () => {
  const v = (remote: object) => ({ remote: { mail: 'me@example.com', ...remote }, remoteDevices: [], tabs: [], workspaces: [] }) as any
  assert.match(whatsOpen(v({}), {}, [], 0)[0].label, /quick tunnel: page not pinned/)
  assert.doesNotMatch(whatsOpen(v({ host: 'laki.example.com' }), {}, [], 0)[0].label, /not pinned/)
  assert.doesNotMatch(whatsOpen(v({ via: 'tailscale' }), {}, [], 0)[0].label, /not pinned/)
})
