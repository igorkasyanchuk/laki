// A71: the agent browser's wait, mock and measure: the ops list, a mock for another host refused before the app is
// asked, wait's cap (shared/browserOps.ts waitFor; the daemon's n clamped to it), and what reaches the app
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MEASURE, mockOk, shotClip, SHOWN, tabCommands, WAIT_CAP, waitAll, waitFor } from '../src/shared/browserOps.ts'
import { browseSteps } from '../src/shared/tools.ts'
import { connect, fresh } from './helpers.ts'

test('A71: wait times out at its cap and says what matched; mockOk keeps to the workspace’s own address', async () => {
  const t0 = Date.now()
  assert.deepEqual(await waitFor(async () => '', 300, 50), { timedOut: 'nothing matched in 0.3 s' })
  assert.ok(Date.now() - t0 >= 300 && Date.now() - t0 < 1500)
  let n = 0
  const r = await waitFor(async () => (++n >= 3 ? 'the element #ok' : ''), 5000, 20)
  assert.equal('matched' in r && r.matched, 'the element #ok')
  assert.equal(WAIT_CAP, 15_000)
  assert.equal(mockOk('/api/*', 5173), 'http://localhost:5173/api/*')
  assert.equal(mockOk('http://127.0.0.1:5173/x', 5173), 'http://127.0.0.1:5173/x')
  for (const bad of ['https://api.stripe.com/*', 'http://localhost:3000/api', 'http://evil.localhost:5173/', 'file:///etc/passwd', 'http://localhost:5173.evil.com/']) assert.throws(() => mockOk(bad, 5173), /only this workspace's own address/, bad)
})

test("A71: 24 ops; a mock for another host is refused before the app is asked; wait's n clamped to 15 s; measure and mock reach the app", async t => {
  const { BROWSE_OPS } = await import('../src/daemon/browse.ts')
  assert.equal(BROWSE_OPS.length, 24)
  assert.ok(['wait', 'mock', 'measure', 'emulate'].every(x => BROWSE_OPS.includes(x)))
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, local: true })
  const app = await connect(rig)
  t.after(() => app.close())
  app.notify('view', { tab: null, tabs: [], focused: false, browse: true })
  const sent: any[] = []
  const relay = setInterval(() => {
    for (const m of app.events.splice(0)) if (m.ev === 'browse') sent.push(m), app.call('browseDone', { id: m.req, ok: true, result: m.op === 'wait' && m.text === 'Never' ? { timedOut: 'nothing matched in 2 s' } : { url: m.home } })
  }, 20)
  t.after(() => clearInterval(relay))
  await assert.rejects(rig.rpc('browse', { ws: ws.id, op: 'mock', url: 'https://api.stripe.com/v1/*', text: '{}' }), /only this workspace's own address/)
  await assert.rejects(rig.rpc('browse', { ws: ws.id, op: 'mock', url: '/api/*', n: 42 }), /an HTTP status, 100 to 599/)
  assert.equal(sent.length, 0, 'the app never asked')
  await rig.rpc('browse', { ws: ws.id, op: 'mock', url: '/api/user', n: 500, text: '{"error":"down"}' })
  assert.deepEqual([sent[0].op, sent[0].url, sent[0].n, sent[0].text], ['mock', `http://localhost:${ws.port}/api/user`, 500, '{"error":"down"}'])
  await rig.rpc('browse', { ws: ws.id, op: 'wait', selector: '#done', n: 60 })
  assert.equal(sent[1].ms, 15_000, 'its cap')
  await rig.rpc('browse', { ws: ws.id, op: 'wait', text: 'Saved', n: 2 })
  assert.deepEqual([sent[2].ms, sent[2].text], [2000, 'Saved'])
  await rig.rpc('browse', { ws: ws.id, op: 'measure' })
  assert.equal(sent[3].op, 'measure')
  await rig.rpc('browse', { ws: ws.id, op: 'mock', act: 'clear' })
  assert.equal(sent[4].act, 'clear')
  // the CLI's flags
  const r = await rig.cli('browser', ws.id, 'wait', '--text', 'Saved', '--for', '2')
  assert.equal(r.code, 0, `${r.err}|${r.out}`)
  assert.deepEqual([sent[5].op, sent[5].text, sent[5].ms], ['wait', 'Saved', 2000])
  assert.equal((await rig.cli('browser', ws.id, 'mock', '/api/x', '--status', '404', '--body', 'gone')).code, 0)
  assert.deepEqual([sent[6].url, sent[6].n, sent[6].text], [`http://localhost:${ws.port}/api/x`, 404, 'gone'])
  assert.equal((await rig.cli('browser', ws.id, 'mock', '--clear')).code, 0)
  assert.equal(sent[7].act, 'clear')
  // F49: a wait that ran out exits 1
  const late = await rig.cli('browser', ws.id, 'wait', '--text', 'Never', '--for', '2')
  assert.equal(late.code, 1, `${late.err}|${late.out}`)
  assert.match(late.out + late.err, /nothing matched/)
})

// F49: a fake page for MEASURE and SHOWN (they run in the page): each element its box, style and parent
type El = { tagName: string; id: string; className: string; style: Record<string, string>; box: { width: number; height: number; right: number }; scrollWidth?: number; clientWidth?: number; text?: string; tap?: boolean; parentElement?: El; sel?: string }
function page(els: El[], vw = 400) {
  const body = { tagName: 'BODY' } as unknown as El
  for (const e of els) e.parentElement ??= body
  const g = globalThis as Record<string, unknown>
  const style = (e: El) => ({ display: 'block', visibility: 'visible', overflowX: 'visible', position: 'static', textOverflow: 'clip', opacity: '1', clipPath: 'none', clip: 'auto', ...e.style })
  const real = els.map(e => Object.assign(e, { getAttribute: () => null, getBoundingClientRect: () => e.box, scrollWidth: e.scrollWidth ?? e.box.width, clientWidth: e.clientWidth ?? e.box.width, textContent: e.text ?? '', matches: () => !!e.tap }))
  g.document = { body, documentElement: { clientWidth: vw }, querySelectorAll: (q: string) => (q === 'body *' ? real : real.filter(e => e.sel === q)) }
  g.getComputedStyle = (e: El) => style(e)
  return () => void (delete g.document, delete g.getComputedStyle)
}
const el = (o: Partial<El> & { tagName: string }): El => ({ id: '', className: '', style: {}, box: { width: 100, height: 30, right: 100 }, ...o })

test('F49: measure leaves out an ellipsis, a scrolled table and a screen reader’s link; still finds the real ones', () => {
  const wrap = el({ tagName: 'DIV', className: 'wrap', style: { overflowX: 'auto' }, box: { width: 300, height: 200, right: 300 } })
  const p = el({ tagName: 'P', text: 'Read the terms first' })
  const done = page([
    el({ tagName: 'SPAN', className: 'cut', style: { textOverflow: 'ellipsis' }, scrollWidth: 300, clientWidth: 100 }),
    wrap,
    el({ tagName: 'TABLE', parentElement: wrap, box: { width: 900, height: 200, right: 900 } }),
    el({ tagName: 'A', className: 'sr-only', tap: true, style: { clip: 'rect(0px, 0px, 0px, 0px)', position: 'absolute' }, box: { width: 1, height: 1, right: 1 } }),
    el({ tagName: 'A', className: 'gone', tap: true, style: { opacity: '0' }, box: { width: 10, height: 10, right: 10 } }),
    p,
    el({ tagName: 'A', className: 'terms', tap: true, style: { display: 'inline' }, text: 'terms', parentElement: p, box: { width: 30, height: 16, right: 60 } }),
    // the real ones
    el({ tagName: 'DIV', className: 'long', scrollWidth: 500, clientWidth: 100 }),
    el({ tagName: 'IMG', className: 'wide', box: { width: 600, height: 50, right: 600 } }),
    el({ tagName: 'BUTTON', className: 'tiny', tap: true, box: { width: 16, height: 16, right: 16 } }),
  ])
  try {
    const m = MEASURE('data-ref', 30)
    assert.deepEqual(m.overflow.map(x => x.el), ['div.long'])
    assert.deepEqual(m.offscreen.map(x => x.el), ['img.wide'])
    assert.deepEqual(m.small.map(x => x.el), ['button.tiny'])
    assert.equal(m.total, 3)
  } finally {
    done()
  }
})

test('F49: wait needs every condition at once, an element only once drawn; batch fails a wait that ran out', async () => {
  assert.equal(await waitAll([async () => 'the element #ok', async () => '']), '', 'one of two: not yet')
  assert.equal(await waitAll([async () => 'the element #ok', async () => 'the words "Saved"']), 'the element #ok and the words "Saved"')
  assert.equal(await waitAll([async () => 'a', async () => Promise.reject(new Error('gone'))]), '', 'a look that throws: not yet')
  const done = page([
    el({ tagName: 'DIV', sel: '#hid', style: { display: 'none' } }),
    el({ tagName: 'DIV', sel: '#zero', box: { width: 0, height: 0, right: 0 } }),
    el({ tagName: 'DIV', sel: '#ok' }),
  ])
  try {
    assert.deepEqual(['#hid', '#zero', '#ok', '#none'].map(SHOWN), [false, false, true, false])
  } finally {
    done()
  }
  const r = await browseSteps(async p => (p.op === 'wait' ? ({ timedOut: 'nothing matched in 2 s' } as never) : ({} as never)), 'w', [{ op: 'reload' }, { op: 'wait' }, { op: 'text' }])
  assert.deepEqual(r.failed, { n: 2, op: 'wait', error: 'nothing matched in 2 s' })
  assert.equal(r.done.length, 1)
})

// F54: a whole page or one element of it, emulate --theme, and what a tab opened after a mock is given
test('F54: a tab opened after a mock has it, and the theme; a long page is cut at what Chromium draws', () => {
  assert.deepEqual(tabCommands({ mocks: [{ url: 'http://localhost:5173/api/*' }], theme: 'dark' }), [
    ['Fetch.enable', { patterns: [{ urlPattern: 'http://localhost:5173/api/*', requestStage: 'Request' }] }],
    ['Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] }],
  ])
  assert.deepEqual(tabCommands({ mocks: [] }), [['Fetch.disable', {}], ['Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: '' }] }]], 'cleared: none')
  assert.deepEqual(shotClip({ w: 1280, h: 3000 }, 2), { clip: { x: 0, y: 0, width: 1280, height: 3000, scale: 1 } })
  assert.deepEqual(shotClip({ w: 1280, h: 30_000 }, 2), { clip: { x: 0, y: 0, width: 1280, height: 8192, scale: 1 }, cut: 30_000 })
  assert.deepEqual(shotClip({ w: 1280, h: 30_000 }, 2, { x: 20, y: 25_000, w: 199.5, h: 50 }).clip, { x: 20, y: 25_000, width: 200, height: 50, scale: 1 })
})

test('F54: screenshot --full or one element, emulate --theme: checked before the app is asked', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, local: true })
  const app = await connect(rig)
  t.after(() => app.close())
  app.notify('view', { tab: null, tabs: [], focused: false, browse: true })
  const sent: any[] = []
  const png = Buffer.from('a picture').toString('base64')
  const relay = setInterval(() => {
    for (const m of app.events.splice(0)) if (m.ev === 'browse') sent.push(m), app.call('browseDone', { id: m.req, ok: true, result: m.op === 'screenshot' ? { url: m.home, png, viewport: '1280×800', size: '1280×8192', cut: 30000 } : { url: m.home, theme: m.text } })
  }, 20)
  t.after(() => clearInterval(relay))
  const no = (o: object, why: RegExp) => assert.rejects(rig.rpc('browse', { ws: ws.id, ...o }), why)
  await no({ op: 'emulate', text: 'sepia' }, /--theme: dark, light, none/)
  await no({ op: 'emulate' }, /--theme: dark, light, none/)
  await no({ op: 'text', full: true }, /--full: for screenshot/)
  await no({ op: 'screenshot', full: true, selector: '#a' }, /not both/)
  assert.equal(sent.length, 0, 'the app never asked')
  const full = await rig.cli('browser', ws.id, 'screenshot', '--full')
  assert.match(full.out, /\.png\n\(cut at 1280×8192: the page is 30000 px tall\)/, full.err)
  await rig.cli('browser', ws.id, 'screenshot', '#total')
  await rig.cli('browser', ws.id, 'screenshot', '--ref', 'e13')
  assert.match((await rig.cli('browser', ws.id, 'emulate', '--theme', 'dark')).out, /theme: dark/)
  assert.deepEqual(sent.map(m => [m.op, m.full, m.selector, m.ref, m.text]), [['screenshot', true, undefined, undefined, undefined], ['screenshot', undefined, '#total', undefined, undefined], ['screenshot', undefined, undefined, 'e13', undefined], ['emulate', undefined, undefined, undefined, 'dark']])
})
