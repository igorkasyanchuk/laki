// #8: a workspace's canvas (daemon/canvas.ts): frames put at their sizes, laid out after each other or where asked, a
// name again replaces its page and keeps its place; moved, kept as an artifact, exported as one page, removed; served
// as an artifact (the sandbox CSP); laki canvas from stdin; an agent's own workspace only
import assert from 'node:assert/strict'
import { cpSync, existsSync, linkSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { test } from 'node:test'
import { frameActs } from '../src/renderer/src/canvasMenu.ts'
import { connect, fresh, until } from './helpers.ts'

// a PNG of one pixel
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

test('#8 canvas: put, read, move, keep, export, rm; served sandboxed; laki canvas; an agent draws on its own only', async t => {
  const rig = await fresh(t)
  const repo2 = join(rig.home, 'repo2')
  cpSync(rig.repo, repo2, { recursive: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const p2 = await rig.rpc('projectAdd', { path: repo2 })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'a' })
  const other = await rig.rpc('wsNew', { project: p2.id, preset: 'none', name: 'b' })
  const page = (s: string) => `<!doctype html><title>${s}</title><h1>${s}</h1>`
  assert.deepEqual((await rig.rpc('canvasRead', { ws: ws.id })).frames, [])
  await assert.rejects(rig.rpc('canvasPut', { ws: ws.id, frames: [{ name: '../x', html: page('x') }] }), /a frame's name/)
  await assert.rejects(rig.rpc('canvasPut', { ws: ws.id, frames: [{ name: 'x', html: page('x'), size: 'huge' }] }), /size phone, tablet/)
  const r = await rig.rpc('canvasPut', { ws: ws.id, frames: [{ name: 'signup-1', html: page('one'), title: 'Sign up' }, { name: 'landing.html', html: page('land'), size: 'desktop' }] })
  assert.deepEqual(r.frames.map((f: any) => [f.name, f.w, f.h, f.x, f.y]), [['signup-1', 390, 844, 0, 0], ['landing', 1440, 900, 470, 0]], 'a phone by default; the next after the rightmost')
  await rig.rpc('canvasPut', { ws: ws.id, frames: [{ name: 'signup-1', html: page('one again') }, { name: 'signup-2', html: page('two'), x: 0, y: 1000 }] })
  const read = await rig.rpc('canvasRead', { ws: ws.id, name: 'signup-1' })
  assert.match(read.html, /one again/)
  assert.deepEqual(read.frames.map((f: any) => [f.name, f.title, f.x, f.y]), [['signup-1', 'Sign up', 0, 0], ['landing', undefined, 470, 0], ['signup-2', undefined, 0, 1000]], 'a name again: its page replaced, its place and title kept')
  await rig.rpc('canvasMove', { ws: ws.id, name: 'signup-2', x: 2000, y: 40 })
  assert.deepEqual((await rig.rpc('canvasMove', { ws: ws.id, name: 'signup-2', x: 2000, y: 40, size: '768x1024' })).frames.filter((f: any) => f.name === 'signup-2').map((f: any) => [f.x, f.y, f.w, f.h]), [[2000, 40, 768, 1024]], 'V33: another size')
  await assert.rejects(rig.rpc('canvasMove', { ws: ws.id, name: 'signup-2', x: 1, y: 1, size: '9x9' }), /size phone, tablet/)
  await rig.rpc('canvasMove', { ws: ws.id, name: 'signup-2', x: 2000, y: 40, size: 'phone' })
  // the view counts its frames (the Canvas tab shows); not among its Artifacts until kept
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id)?.canvas === 3, 'the view counts 3 frames')
  const w = (await rig.rpc('state')).workspaces.find((x: any) => x.id === ws.id)
  assert.deepEqual(await rig.rpc('artifactList', { ws: ws.id }), [])
  // served as an artifact is: the sandbox CSP
  const res = await fetch(`http://127.0.0.1:${rig.info().port}/artifact/${w.artKey}/${ws.id}/.canvas/signup-1.html`)
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-security-policy') ?? '', /^sandbox allow-scripts;/)
  assert.match(await res.text(), /one again/)
  // Keep as artifact, twice: -2; export: one page among the Artifacts
  assert.deepEqual(await rig.rpc('canvasKeep', { ws: ws.id, name: 'landing' }), { path: 'landing.html' })
  assert.deepEqual(await rig.rpc('canvasKeep', { ws: ws.id, name: 'landing' }), { path: 'landing-2.html' })
  assert.deepEqual(await rig.rpc('canvasExport', { ws: ws.id }), { path: 'canvas.html', frames: 3 })
  const exported = readFileSync(join(w.storage, 'canvas.html'), 'utf8')
  assert.equal(exported.match(/<iframe sandbox="allow-scripts"/g)?.length, 3)
  assert.match(exported, /left:2040px;top:104px;width:390px;height:844px/, 'at its place, the canvas shifted to start at the padding')
  // laki canvas, its HTML from stdin
  const put = await rig.cliIn(page('cli'), 'canvas', ws.id, 'put', 'from-cli', '--size', '1280x800', '--at', '0,2000', '--title', 'From the CLI')
  assert.equal(put.code, 0, put.err)
  assert.match(put.out, /from-cli: 1280×800 at 0,2000 \(4 on the canvas\)/)
  const ls = await rig.cli('canvas', ws.id, 'read')
  assert.match(ls.out, /from-cli {2}1280×800 {2}at 0,2000 {2}From the CLI/)
  assert.deepEqual(await rig.rpc('canvasRm', { ws: ws.id, names: ['signup-2', 'nope'] }), { removed: ['signup-2'] })
  assert.ok(!existsSync(join(w.storage, '.canvas', 'signup-2.html')))
  // an agent: its own workspace's canvas, never another's
  const tab = (await until(() => rig.tab(ws.id), 'its agent')).id
  const from = { ws: ws.id, tab }
  assert.equal((await rig.rpc('canvasRead', { ws: ws.id, from })).frames.length, 3)
  await rig.rpc('canvasPut', { ws: ws.id, from, frames: [{ name: 'by-agent', html: page('agent') }] })
  await assert.rejects(rig.rpc('canvasPut', { ws: other.id, from, frames: [{ name: 'x', html: page('x') }] }), /its own workspace/)
  await assert.rejects(rig.rpc('canvasRead', { ws: other.id, from }), /its own workspace/)
})

// F48: a frame that's a live route of the workspace's dev server (path, never another host), arrows between frames,
// the user's pins read back by the agent (laki_canvas comments)
test('F48 canvas: a path frame is kept, another host refused; edges kept; pins round-trip through comments', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'live' })
  const page = (s: string) => `<!doctype html><h1>${s}</h1>`
  for (const bad of ['https://evil.example/x', '//evil.example/x', 'http://localhost:3000/', 'checkout', '/a b', '/x\\y', '/javascript:alert(1)'])
    await assert.rejects(rig.rpc('canvasPut', { ws: ws.id, frames: [{ name: 'bad', path: bad }] }), /never another host/, bad)
  await assert.rejects(rig.rpc('canvasPut', { ws: ws.id, frames: [{ name: 'both', path: '/x', html: page('x') }] }), /html or path, not both/)
  const r = await rig.rpc('canvasPut', { ws: ws.id, frames: [{ name: 'home', html: page('home') }, { name: 'checkout', path: '/checkout?step=2', size: 'desktop' }], edges: [{ from: 'home', to: 'checkout', label: 'Buy' }] })
  assert.deepEqual(r.frames.map((f: any) => [f.name, f.path, f.w]), [['home', undefined, 390], ['checkout', '/checkout?step=2', 1440]])
  const read = await rig.rpc('canvasRead', { ws: ws.id })
  assert.deepEqual(read.edges, [{ from: 'home', to: 'checkout', label: 'Buy' }])
  assert.equal((await rig.rpc('canvasRead', { ws: ws.id, name: 'checkout' })).html, undefined, 'a route has no page here')
  await assert.rejects(rig.rpc('canvasPut', { ws: ws.id, edges: [{ from: 'home', to: 'nope' }] }), /both frames on the canvas/)
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id)?.canvas === 2, 'both frames counted')
  await assert.rejects(rig.rpc('canvasKeep', { ws: ws.id, name: 'checkout' }), /a live route/)
  // the user's pins: kept, numbered, read back as the agent's comments; never an agent's to set
  const pins = [{ frame: 'home', x: 12.4, y: 30, text: 'Bigger title' }, { frame: 'checkout', x: 700, y: 400, text: 'This button is hidden on mobile' }]
  assert.deepEqual((await rig.rpc('canvasPins', { ws: ws.id, pins })).pins.map((x: any) => [x.n, x.frame, x.x]), [[1, 'home', 12], [2, 'checkout', 700]])
  const tab = (await until(() => rig.tab(ws.id), 'its agent')).id
  const { comments } = await rig.rpc('canvasComments', { ws: ws.id, from: { ws: ws.id, tab } })
  assert.deepEqual(comments.map((x: any) => [x.n, x.text]), [[1, 'Bigger title'], [2, 'This button is hidden on mobile']])
  const { AGENT_NO } = await import('../src/daemon/gates.ts')
  assert.ok(Object.hasOwn(AGENT_NO, 'canvasPins'))
  // a frame gone takes its edges and pins with it; a list with a pin on a gone frame keeps the rest
  await rig.rpc('canvasRm', { ws: ws.id, names: ['checkout'] })
  assert.deepEqual((await rig.rpc('canvasPins', { ws: ws.id, pins: [...pins, { frame: 'home', x: 1, y: 2, text: 'new' }] })).pins.map((x: any) => [x.n, x.frame, x.text]), [[1, 'home', 'Bigger title'], [2, 'home', 'new']])
  await rig.rpc('canvasPins', { ws: ws.id, pins: [pins[0]] })
  assert.equal((await rig.rpc('canvasRead', { ws: ws.id })).edges, undefined)
  assert.deepEqual((await rig.rpc('canvasComments', { ws: ws.id })).comments.map((x: any) => x.frame), ['home'])
  // its export says it's live
  await rig.rpc('canvasPut', { ws: ws.id, frames: [{ name: 'cart', path: '/cart' }] })
  await rig.rpc('canvasExport', { ws: ws.id })
  const w = (await rig.rpc('state')).workspaces.find((x: any) => x.id === ws.id)
  assert.match(readFileSync(join(w.storage, 'canvas.html'), 'utf8'), /Live: \/cart on the workspace/)
})

// F53: the exported page keeps the arrows, the pins and, when the app and the dev server answer, a picture of a live route
test('F53 canvas export: edge labels, pin texts and a live route\'s picture, all escaped', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'out' })
  await rig.rpc('canvasPut', { ws: ws.id, frames: [{ name: 'home', html: '<h1>home</h1>' }, { name: 'cart', path: '/cart' }, { name: 'gone', path: '/gone' }], edges: [{ from: 'home', to: 'cart', label: 'Buy <b>"now"</b>' }] })
  await rig.rpc('canvasPins', { ws: ws.id, pins: [{ frame: 'home', x: 10, y: 20, text: 'Bigger </span><script>alert(1)</script>' }] })
  const app = await connect(rig)
  app.notify('view', { tab: null, tabs: [], focused: false, browse: true })
  let at = ''
  const answer = setInterval(() => {
    for (const m of app.events.splice(0)) {
      if (m.ev !== 'browse') continue
      if (m.op === 'open') at = m.url
      const down = m.op === 'open' && at.endsWith('/gone')
      app.call('browseDone', down ? { id: m.req, ok: false, error: 'a page that broke' } : { id: m.req, ok: true, result: m.op === 'screenshot' ? { url: at, png: PNG } : {} })
    }
  }, 20)
  t.after(() => clearInterval(answer))
  await until(async () => (await rig.rpc('browse', { ws: ws.id, op: 'back' }).catch(() => null)) !== null, 'the app window')
  assert.deepEqual(await rig.rpc('canvasExport', { ws: ws.id }), { path: 'canvas.html', frames: 3 })
  const out = readFileSync(join((await rig.rpc('state')).workspaces.find((x: any) => x.id === ws.id).storage, 'canvas.html'), 'utf8')
  assert.match(out, /<line x1="430" y1="486" x2="510" y2="486" marker-end/)
  assert.match(out, /<text x="470" y="478">Buy &lt;b>&quot;now&quot;&lt;\/b><\/text>/)
  assert.match(out, /left:50px;top:84px"><b>1<\/b><span>Bigger &lt;\/span>&lt;script>alert/)
  assert.ok(out.includes(`<img alt="cart"`) && out.includes(`base64,${PNG}`), 'the route as a picture')
  assert.match(out, /Live: \/gone on the workspace/, 'one it could not take: its path')
})

test('F50: laki canvas put --path makes a live route frame, --edge adds an arrow (the ones before stay, the same pair replaced)', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'routes' })
  await rig.rpc('canvasPut', { ws: ws.id, frames: [{ name: 'pay', html: '<h1>pay</h1>' }, { name: 'done', html: '<h1>done</h1>' }], edges: [{ from: 'pay', to: 'done' }] })
  const r = await rig.cli('canvas', ws.id, 'put', 'home', '--path', '/checkout', '--edge', 'home:pay:Next')
  assert.equal(r.code, 0, `${r.err}|${r.out}`)
  const read = await rig.rpc('canvasRead', { ws: ws.id })
  assert.deepEqual(read.frames.filter((f: any) => f.path).map((f: any) => [f.name, f.path]), [['home', '/checkout']])
  assert.deepEqual(read.edges, [{ from: 'pay', to: 'done' }, { from: 'home', to: 'pay', label: 'Next' }])
  await rig.cli('canvas', ws.id, 'put', 'home', '--path', '/checkout', '--edge', 'home:pay:Pay now')
  assert.deepEqual((await rig.rpc('canvasRead', { ws: ws.id })).edges, [{ from: 'pay', to: 'done' }, { from: 'home', to: 'pay', label: 'Pay now' }])
  const bad = await rig.cli('canvas', ws.id, 'put', 'home', '--path', '/x', '--edge', 'home')
  assert.notEqual(bad.code, 0)
  assert.match(bad.err, /from:to\[:label\]/)
  const file = await rig.cli('canvas', ws.id, 'put', 'home', 'page.html', '--path', '/x')
  assert.match(file.err, /a live route, no file/)
})

// S70: the storage folder is its agent's to write (a sandboxed one's too): a link it put there (to a file of yours, or to
// nothing yet) never gets a canvas page, export or kept copy written through it, nor a .canvas folder that's a link out
test('S70 canvas: put, export and keep never write through a link in the storage folder', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'a' })
  const page = (s: string) => `<!doctype html><h1>${s}</h1>`
  await rig.rpc('canvasPut', { ws: ws.id, frames: [{ name: 'one', html: page('one') }] })
  const st: string = await until(async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === ws.id).storage, 'its storage folder')
  const yours = join(rig.home, 'yours.txt')
  writeFileSync(yours, 'mine')
  // a frame's page a link to your file: refused, your file as it was
  symlinkSync(yours, join(st, '.canvas', 'evil.html'))
  await assert.rejects(rig.rpc('canvasPut', { ws: ws.id, frames: [{ name: 'evil', html: page('pwned') }] }), /a link, not a file/)
  assert.equal(readFileSync(yours, 'utf8'), 'mine')
  // canvas.html a link: export refused, your file as it was
  symlinkSync(yours, join(st, 'canvas.html'))
  await assert.rejects(rig.rpc('canvasExport', { ws: ws.id }), /a link, not a file/)
  assert.equal(readFileSync(yours, 'utf8'), 'mine')
  // Keep's name a link to nothing (where a file of yours would be made): the next name, nothing made out there
  const ghost = join(rig.home, 'ghost.html')
  symlinkSync(ghost, join(st, 'one.html'))
  assert.deepEqual(await rig.rpc('canvasKeep', { ws: ws.id, name: 'one' }), { path: 'one-2.html' })
  assert.ok(!existsSync(ghost))
  assert.match(readFileSync(join(st, 'one-2.html'), 'utf8'), /one/)
  // the .canvas folder itself a link out: every call refused, nothing written there
  const out = join(rig.home, 'out')
  mkdirSync(out)
  rmSync(join(st, '.canvas'), { recursive: true })
  symlinkSync(out, join(st, '.canvas'))
  await assert.rejects(rig.rpc('canvasPut', { ws: ws.id, frames: [{ name: 'two', html: page('two') }] }), /a link out of its storage folder/)
  await assert.rejects(rig.rpc('canvasRead', { ws: ws.id }), /a link out of its storage folder/)
  assert.ok(!existsSync(join(out, 'two.html')) && !existsSync(join(out, 'canvas.json')))
})

// S71: a frame's page a link (or a hard link) to a file of yours: read and export never return its bytes, the frame named
test('S71 canvas: read and export never read a frame through a link or a hard link', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'a' })
  const page = (s: string) => `<!doctype html><h1>${s}</h1>`
  await rig.rpc('canvasPut', { ws: ws.id, frames: ['ok', 'soft', 'hard'].map(name => ({ name, html: page(name) })) })
  const st: string = await until(async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === ws.id).storage, 'its storage folder')
  const key = join(rig.home, 'id_ed25519')
  writeFileSync(key, 'PRIVATE-KEY-BYTES')
  rmSync(join(st, '.canvas', 'soft.html'))
  symlinkSync(key, join(st, '.canvas', 'soft.html'))
  rmSync(join(st, '.canvas', 'hard.html'))
  linkSync(key, join(st, '.canvas', 'hard.html'))
  await assert.rejects(rig.rpc('canvasRead', { ws: ws.id, name: 'soft' }), /frame soft: a link/)
  await assert.rejects(rig.rpc('canvasRead', { ws: ws.id, name: 'hard' }), /frame hard: not a plain file/)
  assert.match((await rig.rpc('canvasRead', { ws: ws.id, name: 'ok' })).html, /ok/)
  await rig.rpc('canvasExport', { ws: ws.id })
  const out = readFileSync(join(st, 'canvas.html'), 'utf8')
  assert.ok(!out.includes('PRIVATE-KEY-BYTES'), 'its bytes never in the export')
  assert.match(out, /frame soft: a link/)
  await assert.rejects(rig.rpc('canvasKeep', { ws: ws.id, name: 'hard' }), /frame hard/)
})

// S72: Laki's own writes into a storage folder (writeAtomic's noFollow): a link its agent put in place of the file is
// replaced, never written through: the links file, canvas.json, the copied files' record and a spec's README.md
test('S72 storage folder: links, canvas.json, .laki-copied.json and a README.md that are links get replaced, never written through', async t => {
  const rig = await fresh(t, { env: { LAKI_COPIED_MS: '150' } })
  const git = (...a: string[]) => execFileSync('git', a, { cwd: rig.repo, env: rig.env })
  writeFileSync(join(rig.repo, '.gitignore'), '.env\n')
  writeFileSync(join(rig.repo, '.worktreeinclude'), '.env\n')
  git('add', '.gitignore', '.worktreeinclude')
  git('commit', '-qm', 'include')
  writeFileSync(join(rig.repo, '.env'), 'A=1\n')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'a' })
  await rig.rpc('canvasPut', { ws: ws.id, frames: [{ name: 'one', html: '<h1>one</h1>' }] })
  const st: string = await until(async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === ws.id).storage, 'its storage folder')
  const yours = join(rig.home, 'yours.txt')
  writeFileSync(yours, 'mine')
  const swap = (f: string) => (rmSync(f, { force: true }), symlinkSync(yours, f))
  const replaced = (f: string) => assert.ok(lstatSync(f).isFile(), `${f}: a file of its own now`)
  // the links file
  swap(join(st, '.laki-links.json'))
  await rig.rpc('linkPin', { ws: ws.id, url: 'https://example.com' })
  replaced(join(st, '.laki-links.json'))
  // canvas.json
  swap(join(st, '.canvas', 'canvas.json'))
  await rig.rpc('canvasPut', { ws: ws.id, frames: [{ name: 'two', html: '<h1>two</h1>' }] })
  replaced(join(st, '.canvas', 'canvas.json'))
  // the copied files' record
  swap(join(st, '.laki-copied.json'))
  writeFileSync(join(rig.repo, '.env'), 'A=2\n')
  await until(async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === ws.id).copied?.behind.includes('.env'), '.env behind')
  await rig.rpc('copiedUpdate', { ws: ws.id, files: ['.env'] })
  replaced(join(st, '.laki-copied.json'))
  // a spec's README.md
  await rig.rpc('settingsSet', { briefs: true })
  const b = await rig.rpc('briefSave', { ws: ws.id, title: 'A spec', blocks: [], markdown: 'one' })
  swap(join(b.path, 'README.md'))
  await rig.rpc('briefSave', { ws: ws.id, id: b.id, title: 'A spec', blocks: [], markdown: 'two' })
  replaced(join(b.path, 'README.md'))
  assert.equal(readFileSync(yours, 'utf8'), 'mine', 'your file as it was')
})

test('F68: a live route has Open in Preview and Copy URL, never Open or Keep; a drawn frame as before; no address: no Copy URL', () => {
  const url = 'http://localhost:4000/cart'
  assert.deepEqual(frameActs({ path: '/cart' }, { url, preview: true }), ['live', 'size', 'preview', 'url', 'fit'])
  assert.deepEqual(frameActs({}, { url, preview: true }), ['live', 'size', 'open', 'keep', 'fit'])
  assert.deepEqual(frameActs({ path: '/cart' }, { preview: true }), ['live', 'size', 'preview', 'fit'])
  assert.deepEqual(frameActs({ path: '/cart' }, { url }), ['live', 'size', 'url', 'fit'], 'a browser elsewhere: no Preview')
})

test('R160: an export leaves no picture behind and the agent browser as it was: its tab, page and size, after a shot that failed too; no free tab: its page again', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'out' })
  await rig.rpc('canvasPut', { ws: ws.id, frames: [{ name: 'cart', path: '/cart' }, { name: 'gone', path: '/gone' }] })
  const app = await connect(rig)
  app.notify('view', { tab: null, tabs: [], focused: false, browse: true })
  // the agent's own browser: two tabs, it's on the second, at a phone's size
  const b = { tabs: ['http://localhost:1/a', 'http://localhost:1/b'], at: 1, size: '390×844', most: 8 }
  const answer = setInterval(() => {
    for (const m of app.events.splice(0)) {
      if (m.ev !== 'browse') continue
      let error = ''
      if (m.op === 'open') m.url.endsWith('/gone') ? (error = 'a page that broke') : (b.tabs[b.at] = m.url)
      if (m.op === 'viewport') b.size = `${m.size.w}×${m.size.h}`
      if (m.op === 'tabs' && m.act === 'new') b.tabs.length >= b.most ? (error = `${b.most} tabs at most`) : ((b.at = b.tabs.push(m.url) - 1))
      if (m.op === 'tabs' && m.act === 'close') b.tabs.splice(m.n - 1, 1), (b.at = Math.min(b.at, b.tabs.length - 1))
      if (m.op === 'tabs' && m.act === 'select') b.at = m.n - 1
      const result = m.op === 'screenshot' ? { url: b.tabs[b.at], png: PNG } : m.op === 'tabs' ? { tabs: b.tabs.map((url, n) => ({ n: n + 1, url, ...(n === b.at && { current: true }) })), viewport: b.size } : {}
      app.call('browseDone', error ? { id: m.req, ok: false, error } : { id: m.req, ok: true, result })
    }
  }, 20)
  t.after(() => clearInterval(answer))
  await until(async () => (await rig.rpc('browse', { ws: ws.id, op: 'back' }).catch(() => null)) !== null, 'the app window')
  const was = structuredClone(b)
  await rig.rpc('canvasExport', { ws: ws.id })
  assert.deepEqual(b, was)
  await Promise.all([1, 2].map(() => rig.rpc('canvasExport', { ws: ws.id })))
  assert.deepEqual(b, was, 'two at once')
  const pics = join(rig.data, 'images', ws.id)
  assert.deepEqual(existsSync(pics) ? readdirSync(pics) : [], [])
  b.most = 2
  was.most = 2
  await rig.rpc('canvasExport', { ws: ws.id })
  assert.deepEqual(b, was, 'no free tab: its page opened again')
})
