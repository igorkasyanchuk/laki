// E3: Electron main's checks (src/main/guards.ts), on plain node: who may send IPC, which URLs get through
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { tmp } from './tmp.ts'
import { inboxAt, inboxFed, afterGone, APP_DIR_SH, appDirOk, type GoneSpell, STOPPED, stoppedPage, otherCopy, textItems, allowFrameNavigate, MENU_SYMBOLS, type MenuState, menuStateOk, goPages, wsMenu, menuSymbolsOn, withSymbols, backAsk, uploadsOk, titleOf, appFile, chooseWindow, linkTarget, appPage, BROWSER, confirmAsk, dockAgents, dockMenu, dragOk, recentOk, showAtLaunch, externalOf, fromApp, handoffUrl, fromTokenPage, local, MENU_DEPTH, MENU_ITEMS, menuModelOk, pageIs, PREVIEW, tokenPage, webviewOk, noteOf, noteStep, type NoteAt, type NoteEvent } from '../src/main/guards.ts'

test('main guards: only the app window’s main frame on the app’s own page is the app', () => {
  const page = 'app://laki/index.html'
  assert.equal(fromApp({ type: 'window', main: true, url: page }), true)
  assert.equal(fromApp({ type: 'window', main: true, url: `${page}?window=ai` }), true)
  for (const [s, why] of [
    [{ type: 'webview', main: true, url: page }, 'a webview'],
    [{ type: 'window', main: false, url: page }, 'a frame inside'],
    [{ type: 'window', main: true, url: 'https://evil.example/' }, 'a site'],
    [{ type: 'window', main: true, url: 'http://localhost:5199/' }, 'a dev origin, built'],
    [{ type: 'window', main: true }, 'no URL'],
    [{ type: 'browserView', main: true, url: page }, 'another kind'],
    [{ type: 'window', main: true, url: 'file:///Applications/Laki.app/Contents/Resources/app/out/renderer/index.html' }, 'S9: a file:// page (any file on the disk)'],
    [{ type: 'window', main: true, url: 'app://laki.evil/index.html' }, 'another app: host'],
    [{ type: 'window', main: true, url: 'app://lakix/index.html' }, 'a look-alike host'],
  ] as const)
    assert.equal(fromApp(s), false, why)
  // a dev build: its dev server's origin only, not a look-alike
  assert.equal(fromApp({ type: 'window', main: true, url: 'http://localhost:5199/?window=new' }, 'http://localhost:5199'), true)
  for (const u of ['http://localhost:5199.evil.example/', 'http://localhost:5198/', 'http://evil@localhost:5199x/', 'file:///x.html', 'not a url'])
    assert.equal(appPage(u, 'http://localhost:5199'), false, u)
  // pages by name: their ?window= exactly
  assert.equal(pageIs(`${page}?window=new`, 'new'), true)
  assert.equal(pageIs(`${page}?window=newer`, 'new'), false)
  assert.equal(pageIs(`${page}#window=new`, 'new'), false)
  assert.equal(pageIs(undefined, 'new'), false)
  assert.equal(pageIs('app://laki/ask.html?window=inbox', 'inbox'), true, "the menu bar's Inbox")
  assert.equal(pageIs('app://laki/ask.html', 'inbox'), false, 'the cards on screen are not the Inbox')
  // the side panel's own window (shots.ts' capture: its Preview's screenshot): its page by name, nothing else
  assert.equal(pageIs(`${page}?window=panel`, 'panel'), true)
  for (const u of [`${page}?window=panels`, `${page}?window=new`, 'https://example.com/?window=panel']) assert.equal(pageIs(u, 'panel') && fromApp({ type: 'window', main: true, url: u }), false, u)
})

test('S9: the token only to index.html’s pages; app:// requests stay in out/renderer', () => {
  for (const u of ['app://laki/index.html', 'app://laki/', 'app://laki/index.html?window=new', 'app://laki/index.html?window=sim&id=x'])
    assert.equal(tokenPage(u), true, u)
  for (const u of ['app://laki/ask.html', 'app://laki/floater.html#bar', 'app://laki/floater.html#voice', 'app://laki/annotate.html', 'app://laki/icon-192.png', 'file:///x/index.html', undefined])
    assert.equal(tokenPage(u), false, String(u))
  assert.equal(fromTokenPage({ type: 'window', main: true, url: 'app://laki/index.html?window=ai' }), true)
  assert.equal(fromTokenPage({ type: 'window', main: false, url: 'app://laki/index.html' }), false, 'a frame')
  assert.equal(fromTokenPage({ type: 'window', main: true, url: 'app://laki/ask.html' }), false, 'a card')
  // dev: the dev server's root and ?window= pages, not its other pages
  assert.equal(tokenPage('http://localhost:5199/?window=new', 'http://localhost:5199'), true)
  assert.equal(tokenPage('http://localhost:5199/floater.html#bar', 'http://localhost:5199'), false)
  const root = '/A/out/renderer/'
  assert.equal(appFile('app://laki/index.html', root), '/A/out/renderer/index.html')
  assert.equal(appFile('app://laki/assets/x.js?v=1#h', root), '/A/out/renderer/assets/x.js')
  for (const u of ['app://laki/', 'app://laki/assets/..%2f..%2fx', 'app://laki/a%5c..%5c..%5cx', 'app://laki/x%00.js', 'app://laki/%E0%A4%A', 'app://other/index.html', 'file:///etc/passwd', 'not a url'])
    assert.equal(appFile(u, root), undefined, u)
  // dot segments the URL parser resolves itself: still inside
  for (const u of ['app://laki/%2e%2e/%2e%2e/etc/passwd', 'app://laki/../../etc/passwd', 'app://laki/a/../../b'])
    assert.ok(appFile(u, root)?.startsWith(root), u)
})

test('main guards: localhost is this Mac’s, over http; userinfo, look-alikes and other schemes refused', () => {
  for (const u of ['http://localhost', 'http://localhost/', 'http://localhost:3000/x?y', 'http://127.0.0.1:8080'])
    assert.equal(local(u), true, u)
  for (const u of [
    'http://localhost@evil.example/',
    'http://localhost:80@evil.example/',
    'http://127.0.0.1.evil.example/',
    'http://localhost.evil.example/',
    'https://localhost/',
    'http://evil.example/?http://localhost/',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'http://0.0.0.0/',
    'http://[::1]/',
    ' http://localhost/',
  ])
    assert.equal(local(u), false, u)
})

test('main guards: webviews by partition; open-external sites and laki: links only', () => {
  assert.equal(webviewOk(PREVIEW, 'http://localhost:3000/'), true)
  assert.equal(webviewOk(PREVIEW, 'http://fix-login.shop.localhost:5254/'), true, 'F5: a workspace address')
  assert.equal(webviewOk(PREVIEW, 'http://localhost.evil.example/'), false)
  assert.equal(webviewOk(PREVIEW, 'http://x.localhost@evil.example/'), false)
  assert.equal(webviewOk(PREVIEW, 'https://example.com/'), false, 'the Preview starts on localhost')
  assert.equal(webviewOk(PREVIEW, 'http://localhost@evil.example/'), false)
  assert.equal(webviewOk(BROWSER, 'https://example.com/'), true)
  assert.equal(webviewOk(BROWSER, 'about:blank'), true)
  for (const u of ['file:///etc/passwd', 'javascript:alert(1)', 'data:text/html,x', 'about:srcdoc', 'chrome://gpu'])
    assert.equal(webviewOk(BROWSER, u), false, u)
  for (const p of [undefined, '', 'persist:other', 'agent-browser']) assert.equal(webviewOk(p, 'http://localhost/'), false, `partition ${p}`)
  assert.equal(externalOf('https://example.com/'), 'web')
  assert.equal(externalOf('http://user:pass@example.com/'), 'web', 'the browser shows where it goes')
  assert.equal(externalOf('laki://ws/x'), 'laki')
  for (const u of ['file:///Applications/Calculator.app', 'javascript:alert(1)', 'vscode://x', 'smb://host/share', 'HTTPS://example.com', 42, undefined])
    assert.equal(externalOf(u), undefined, String(u))
})

test('main guards: menu-popup takes a plain menu only', () => {
  const ok = [{ id: '1', label: 'Rename', sublabel: 'R' }, { separator: true }, { label: 'Color', sub: [{ id: '2', label: 'Red', checked: true }] }, { label: 'Head', enabled: false }]
  assert.deepEqual(menuModelOk(ok), ok)
  const deep = (n: number): unknown => (n ? [{ label: 'x', sub: deep(n - 1) }] : [{ id: '1', label: 'y' }])
  assert.ok(menuModelOk(deep(MENU_DEPTH - 1)))
  for (const [m, why] of [
    ['x', 'not a list'],
    [[{ label: 'a', click: 'rm -rf' }], 'a key of its own'],
    [[{ label: 'a', role: 'quit' }], 'a role'],
    [[{ id: '1' }], 'no label'],
    [[{ label: 7 }], 'a label not a string'],
    [[{ label: 'x'.repeat(201) }], 'a long label'],
    [[{ id: 'x'.repeat(41), label: 'a' }], 'a long id'],
    [[{ label: 'a', enabled: 'yes' }], 'enabled not a boolean'],
    [[{ separator: 1 }], 'a separator not true'],
    [[{ label: 'a', sub: 'b' }], 'a submenu not a list'],
    [[null], 'a null'],
    [[[{ label: 'a' }]], 'a list in a list'],
    [deep(MENU_DEPTH), 'too deep'],
    [Array.from({ length: MENU_ITEMS + 1 }, (_, i) => ({ id: String(i), label: 'a' })), 'too many'],
  ] as [unknown, string][])
    assert.equal(menuModelOk(m), undefined, why)
})

test('main guards: Handoff offers only a lasting https address, with no # secret or query', () => {
  assert.equal(handoffUrl({ url: 'https://calm-fox.trycloudflare.com/' }), undefined, 'a quick tunnel: none')
  assert.equal(handoffUrl({ url: 'https://mac.tail1234.ts.net/#t=secret&pin=1234', via: 'tailscale' }), 'https://mac.tail1234.ts.net/', 'the hash stripped')
  assert.equal(handoffUrl({ url: 'https://laki.example.com/app?token=x#y', host: 'laki' }), 'https://laki.example.com/app', 'My domain, its query stripped')
  assert.equal(handoffUrl({ url: 'http://mac.tail1234.ts.net/', via: 'tailscale' }), undefined, 'http refused')
  assert.equal(handoffUrl({ url: 'https://a:b@mac.tail1234.ts.net/', via: 'tailscale' }), undefined, 'no credentials')
  for (const r of [null, undefined, 'https://x/', { via: 'tailscale' }, { url: 'not a url', via: 'tailscale' }, { url: 'javascript:alert(1)', host: 'x' }]) assert.equal(handoffUrl(r), undefined)
})

test("Touch ID's confirm IPC: the app window's own page, for one of CONFIRM's actions only", () => {
  const win = { type: 'window', main: true, url: 'app://laki/index.html' }
  assert.equal(confirmAsk(win, true, 'remoteStart'), true)
  assert.equal(confirmAsk(win, true, 'touchIdOff'), true)
  assert.equal(confirmAsk(win, false, 'remoteStart'), false, 'another of the app\'s windows (new, ai, a floated tab)')
  assert.equal(confirmAsk({ ...win, url: 'app://laki/index.html?window=ai' }, false, 'remoteStart'), false)
  assert.equal(confirmAsk({ ...win, type: 'webview' }, true, 'remoteStart'), false, 'a webview')
  assert.equal(confirmAsk({ ...win, main: false }, true, 'remoteStart'), false, 'a frame inside')
  assert.equal(confirmAsk({ ...win, url: 'https://evil.example/' }, true, 'remoteStart'), false, 'a site')
  for (const w of ['wsRm', 'constructor', '', undefined, 42, { what: 'remoteStart' }]) assert.equal(confirmAsk(win, true, w), false, String(w))
})

test('10c: protectedKind keeps the floating windows out of screen recording: yes for a new install, Recording mode forces it, never the app', async () => {
  const { FLOAT_KINDS, protectedKind } = await import('../src/main/guards.ts')
  // a new install's settings have hideFloats: true (core.ts NEW_DEFAULTS); one from before has it unset
  const core = readFileSync(new URL('../src/daemon/core.ts', import.meta.url), 'utf8')
  assert.match(/const NEW_DEFAULTS = \{[^\n]*\}/.exec(core)![0], /hideFloats: true/)
  for (const k of FLOAT_KINDS) {
    assert.equal(protectedKind(k, { hideFloats: true }, false), true, `${k}: a new install`)
    assert.equal(protectedKind(k, {}, false), false, `${k}: an install from before`)
    assert.equal(protectedKind(k, { hideFloats: false }, true), true, `${k}: Recording mode, whatever the setting`)
  }
  assert.deepEqual([...FLOAT_KINDS].sort(), ['ask', 'bar', 'card', 'inbox', 'menu', 'quick', 'talk', 'voice'])
  for (const k of ['app', 'main', 'annotate', 'tab', 'new', '']) assert.equal(protectedKind(k, { hideFloats: true }, true), false, `${k || '(none)'}: never`)
  assert.equal(protectedKind('bar', { hideFloats: 'yes' } as never, false), false, 'only true')
})

test('C10: a file dragged out: inside its root (a workspace, a storage folder), never the root itself, / or home as one', () => {
  const home = '/Users/me'
  assert.equal(dragOk('/Users/me/app/src/a.ts', ['/Users/me/app'], home), true)
  assert.equal(dragOk('/Users/me/app/src/a.ts', ['/Users/me/app/'], home), true)
  assert.equal(dragOk('/Users/me/app', ['/Users/me/app'], home), false) // the root itself
  assert.equal(dragOk('/Users/me/app-old/a.ts', ['/Users/me/app'], home), false) // a sibling that starts the same
  assert.equal(dragOk('/Users/me/.ssh/id_rsa', ['/Users/me'], home), false) // home as a root
  assert.equal(dragOk('/etc/passwd', ['/'], home), false)
  assert.equal(dragOk('relative/a.ts', ['relative'], home), false)
  assert.equal(dragOk('/Users/me/app/a\0b', ['/Users/me/app'], home), false)
  assert.equal(dragOk('/Users/me/app/a.ts', [], home), false)
})

test('showAtLaunch: the window shows, but not when macOS opened Laki at login (a smoke run or a capture still shows it)', () => {
  assert.equal(showAtLaunch({ mac: true, atLogin: false }), true)
  assert.equal(showAtLaunch({ mac: true, atLogin: true }), false)
  assert.equal(showAtLaunch({ mac: true, atLogin: true, check: true }), true)
  assert.equal(showAtLaunch({ mac: false, atLogin: true }), true)
})

test("the Dock's menu: five agents at most, ids and names checked; New Task…, the agents, Quiet or End Quiet", () => {
  const list = [...Array(7)].map((_, i) => ({ ws: `w${i}`, tab: `t${i}`, name: `  agent\n${i} `.repeat(i === 6 ? 20 : 1) }))
  assert.deepEqual(dockAgents(list).map(a => a.tab), ['t0', 't1', 't2', 't3', 't4'])
  assert.equal(dockAgents(list)[0].name, 'agent 0')
  assert.deepEqual(dockAgents([{ ws: '', tab: '@bot:b1', name: 'Helper' }, { ws: '', tab: '@bot:../x', name: 'n' }, { ws: '', tab: 't', name: 'n' }]), [{ ws: '', tab: '@bot:b1', name: 'Helper' }], 'B38: a bot by its id')
  assert.deepEqual(dockAgents([{ ws: 'w', tab: 'x y', name: 'n' }, { ws: 'w', tab: 't', name: '' }, { ws: 1, tab: 't', name: 'n' }, null, 'x']), [])
  assert.deepEqual(dockAgents('nope'), [])
  assert.equal(dockAgents([{ ws: 'w', tab: 't', name: 'x'.repeat(200) }])[0].name.length, 60)
  assert.deepEqual(dockMenu([], false), [{ id: 'new', label: 'New Task…' }, { type: 'separator' }, { id: 'quiet', label: 'Quiet for an Hour' }])
  assert.deepEqual(dockMenu([{ ws: 'w', tab: 't', name: 'api' }], true), [{ id: 'new', label: 'New Task…' }, { type: 'separator' }, { id: 'tab:t', label: 'api — waiting' }, { type: 'separator' }, { id: 'quiet-off', label: 'End Quiet' }])
  for (const p of ['/Users/me/repo', '/a']) assert.ok(recentOk(p), p)
  for (const p of ['repo', '/', '', 3, '/x\0y', `/${'a'.repeat(1100)}`]) assert.ok(!recentOk(p), String(p))
})

test("a working bubble's turn: started and usual checked as main takes the list; the ring's share and words", async () => {
  const { floatTimes } = await import('../src/main/guards.ts')
  const { turnRing } = await import('../src/shared/island.ts')
  const now = 1_800_000_000_000
  assert.deepEqual(floatTimes({ started: now - 60_000, usual: 240_000 }, now), { started: now - 60_000, usual: 240_000 })
  for (const bad of [{ started: now - 1, usual: 500 }, { started: now + 120_000, usual: 60_000 }, { started: 'x', usual: 60_000 }, { started: now, usual: Infinity }, { started: now, usual: 2 * 86_400_000 }, null, { usual: 60_000 }]) assert.deepEqual(floatTimes(bad, now), {}, JSON.stringify(bad))
  assert.deepEqual(turnRing(now - 60_000, 240_000, now), { p: 0.25, long: false, words: 'about 3 min left' })
  assert.deepEqual(turnRing(now - 230_000, 240_000, now), { p: 230 / 240, long: false, words: 'almost done' })
  assert.deepEqual(turnRing(now - 500_000, 240_000, now), { p: 1, long: true, words: 'running long' }) // past 2 × usual and 5 min
  assert.equal(turnRing(now - 250_000, 100_000, now)?.long, false) // past 2 × usual, under 5 min: not yet
  assert.equal(turnRing(now, undefined, now), undefined) // no usual: no ring
})

test("dblClickAction: a title bar's double click as macOS's setting says (Minimize, None, else zoom)", async () => {
  const { dblClickAction } = await import('../src/main/guards.ts')
  assert.equal(dblClickAction('Minimize'), 'minimize')
  assert.equal(dblClickAction('None'), 'none')
  for (const v of ['Maximize', 'Fill', '', undefined, 42]) assert.equal(dblClickAction(v), 'zoom', String(v))
})

test("a window's title: control characters out, 120 at most, Laki when empty; Recording mode's private names as Laki", () => {
  assert.equal(titleOf('fix-login — web'), 'fix-login — web')
  assert.equal(titleOf('a\nb\tc\u0007d\u202eevil'), 'a b c d evil', 'control and direction characters out')
  assert.equal(titleOf('x'.repeat(300)).length, 120)
  assert.equal([...titleOf('🛒'.repeat(200))].length, 120, 'by character, an emoji whole')
  for (const empty of ['', '   ', undefined, null, '\n\t']) assert.equal(titleOf(empty), 'Laki')
  assert.equal(titleOf('launch-plan — stealth', ['launch-plan', 'stealth']), 'Laki — Laki')
  assert.equal(titleOf('launch-plan', ['launch-plan']), 'Laki')
  assert.equal(titleOf('shell — fix-login', ['', '  ']), 'shell — fix-login', 'a blank name hides nothing')
})

test("#G1 Go back's IPC: the app window's own page only, and main's handler checks it", () => {
  const win = { type: 'window', main: true, url: 'app://laki/index.html' }
  assert.equal(backAsk(win, true), true)
  assert.equal(backAsk(win, false), false, "another of the app's windows")
  assert.equal(backAsk({ ...win, type: 'webview' }, true), false, 'a webview')
  assert.equal(backAsk({ ...win, main: false }, true), false, 'a frame inside')
  assert.equal(backAsk({ ...win, url: 'https://evil.example/' }, true), false, 'a site')
  assert.equal(backAsk({ ...win, url: 'http://localhost:5199/' }, true), false, 'a dev origin, built')
  const main = readFileSync(new URL('../src/main/index.ts', import.meta.url), 'utf8')
  assert.match(main, /ipcMain\.handle\('update-back', async e => \(backAsk\(sender\(e\), !!win && e\.sender === win\.webContents, devOrigin\)/)
})

test("a window's title in Recording mode: a private workspace's (or its project's) is Laki's alone; a private one's PR title hidden too", async () => {
  const { hiddenNames, veiledWs } = await import('../src/shared/title.ts')
  const v = { settings: { recording: true }, workspaces: [{ name: 'pr-42', private: true, project: 'p', pr: { title: 'Secret launch' } }, { name: 'open-one', project: 'q' }], projects: [{ id: 'p', name: 'web' }, { id: 'q', name: 'hidden-proj', private: true }] }
  assert.deepEqual(hiddenNames(v).sort(), ['Secret launch', 'hidden-proj', 'pr-42'].sort())
  assert.equal(veiledWs(v, v.workspaces[0]), true, 'private itself')
  assert.equal(veiledWs(v, v.workspaces[1]), true, 'its project private')
  assert.equal(veiledWs({ ...v, settings: { recording: false } }, v.workspaces[0]), false, 'Recording mode off')
  assert.equal(veiledWs(v, { project: 'p' }), false)
})

// File › New Window: a notification's tab or a laki:// link goes to the window showing it, else the one in front last,
// else the first
test("chooseWindow: the window showing it, else the one in front last, else the first", () => {
  const wins = [{ id: 1, tab: 'a', ws: 'w1', focused: 100 }, { id: 2, tab: 'b', ws: 'w2', focused: 300 }, { id: 3, tab: 'c', ws: 'w3', focused: 200 }]
  assert.equal(chooseWindow(wins, { tab: 'c' }, 1), 3, 'its tab selected there')
  assert.equal(chooseWindow(wins, { ws: 'w1' }, 1), 1, 'its workspace selected there')
  assert.equal(chooseWindow(wins, { ws: 'w1', tab: 'b' }, 1), 2, 'the tab before the workspace')
  assert.equal(chooseWindow(wins, { tab: 'z' }, 1), 2, 'shown nowhere: the one in front last')
  assert.equal(chooseWindow(wins, {}, 1), 2, 'a link that names none: the same')
  assert.equal(chooseWindow([{ id: 1 }, { id: 2, tab: 'b' }], { tab: 'z' }, 1), 1, 'none focused yet: the first')
  assert.equal(chooseWindow([], { tab: 'z' }, 7), 7, 'no window known: the first')
  assert.deepEqual(linkTarget('laki://ws/w%201?tab=t1'), { ws: 'w 1', tab: 't1' })
  assert.deepEqual(linkTarget('laki://ws/w1/'), { ws: 'w1' })
  assert.deepEqual(linkTarget('laki://board'), {})
  assert.deepEqual(linkTarget('laki://ws/%E0%A4'), {}, 'a bad escape: none')
})

test("uploadsOk: only regular files whose real path is inside Laki's uploads folder reach the page", t => {
  const top = mkdtempSync(join(tmpdir(), 'laki-up-'))
  t.after(() => rmSync(top, { recursive: true, force: true }))
  const root = join(top, 'uploads')
  mkdirSync(join(root, 'u-1'), { recursive: true })
  writeFileSync(join(root, 'u-1', 'a.png'), 'png')
  writeFileSync(join(top, 'secret.txt'), 'x')
  symlinkSync(join(top, 'secret.txt'), join(root, 'u-1', 'link.txt'))
  assert.deepEqual(uploadsOk([join(root, 'u-1', 'a.png')], root), [realpathSync(join(root, 'u-1', 'a.png'))])
  for (const [f, why] of [
    [join(top, 'secret.txt'), 'outside'],
    [join(root, 'u-1', 'link.txt'), 'a link out'],
    [join(root, 'u-1', '..', '..', 'secret.txt'), 'dot-dots out'],
    ['u-1/a.png', 'relative'],
    ['', 'empty'],
    [join(root, 'u-1', 'none.png'), 'not there'],
  ] as const) assert.throws(() => uploadsOk([f], root), /isn't one of Laki's upload copies/, why)
  assert.throws(() => uploadsOk([join(root, 'u-1')], root), /isn't a file/, 'a folder')
  assert.throws(() => uploadsOk([], root), /which files/)
  assert.throws(() => uploadsOk([join(root, 'u-1', 'a.png')], join(top, 'gone')), /uploads folder isn't there/)
})

test("nativeGlass: macOS 26's Liquid Glass only on Darwin 25+, with the material and without Reduce transparency; mac26Glass: the page's mark", async () => {
  const { nativeGlass } = await import('../src/main/guards.ts')
  const on = { platform: 'darwin', release: '25.0.0', reduced: false, api: true }
  assert.equal(nativeGlass(on), true)
  assert.equal(nativeGlass({ ...on, release: '27.2.0' }), true)
  for (const off of [{ release: '24.6.0' }, { release: '' }, { platform: 'linux' }, { platform: 'win32' }, { reduced: true }, { api: false }]) assert.equal(nativeGlass({ ...on, ...off }), false, JSON.stringify(off)) // macOS 15, Linux, Reduce transparency, an Electron without it: the vibrancy and the alpha tokens
  const { mac26Glass, GLASS_LEVELS } = await import('../src/renderer/src/themes.ts')
  const g = globalThis as { laki?: unknown }
  const was = g.laki
  try {
    g.laki = { nativeGlass: true }
    assert.equal(mac26Glass({ glass: true }), true)
    assert.equal(mac26Glass({ glass: false }), false, 'no glass: no mark')
    g.laki = { nativeGlass: false }
    assert.equal(mac26Glass({ glass: true }), false, "main's flag off: Clear, Regular, Tinted's alpha as before")
    g.laki = undefined
    assert.equal(mac26Glass({ glass: true }), false, 'a browser: none')
  } finally {
    g.laki = was
  }
  assert.deepEqual(GLASS_LEVELS, { clear: 56, regular: 72, tinted: 88 }, 'the fallback tokens kept')
  const css = readFileSync(new URL('../src/renderer/src/looks/frosted.css', import.meta.url), 'utf8')
  assert.match(css, /html:is\(\.glass-full, \.mac26-glass\)\[data-look='frosted'\] \{ --panel-blur: none; \}/, 'no CSS blur over the native glass')
})

test("haptics: main's hapticOf plays a known word on a Mac with the helper, nothing on Linux or without it; the renderer's haptic a no-op without the bridge or off", async () => {
  const { hapticOf, HAPTICS } = await import('../src/main/guards.ts')
  for (const k of HAPTICS) assert.equal(hapticOf(k, { mac: true, bin: '/x/laki-haptic' }), k)
  assert.equal(hapticOf('generic', { mac: false, bin: '/x/laki-haptic' }), undefined, 'Linux: nothing')
  assert.equal(hapticOf('generic', { mac: true }), undefined, 'no helper in this build: nothing')
  for (const bad of ['', 'buzz', 'generic\nlevelChange', undefined, 3, {}]) assert.equal(hapticOf(bad, { mac: true, bin: '/x/laki-haptic' }), undefined, String(bad))
  const { haptic, allowTap, setHaptics, hapticOk } = await import('../src/renderer/src/haptic.ts')
  const g = globalThis as { laki?: unknown }
  const was = g.laki
  const sent: string[] = []
  try {
    g.laki = undefined
    assert.equal(hapticOk(), false)
    assert.doesNotThrow(() => haptic('generic'), 'a browser, Linux: no bridge, nothing')
    g.laki = { haptic: (k: string) => sent.push(k) }
    haptic('alignment')
    allowTap('Yes, and don’t ask again')
    allowTap('No')
    allowTap(undefined)
    setHaptics(false)
    haptic('levelChange')
    allowTap('Allow')
    assert.deepEqual(sent, ['alignment', 'generic'], 'off in Settings: none')
    // V12: one of a kind at most every HAPTIC_GAP ms; a bridge that throws is quiet
    setHaptics(true)
    sent.length = 0
    const { HAPTIC_GAP } = await import('../src/renderer/src/haptic.ts')
    haptic('levelChange', 1e9)
    haptic('levelChange', 1e9 + HAPTIC_GAP - 1)
    haptic('generic', 1e9 + 1)
    haptic('levelChange', 1e9 + HAPTIC_GAP)
    assert.deepEqual(sent, ['levelChange', 'generic', 'levelChange'])
    g.laki = { haptic: () => { throw new Error('old main') } }
    assert.doesNotThrow(() => haptic('alignment', 2e9))
  } finally {
    setHaptics(true)
    g.laki = was
  }
})

// V1: Laki Glass (native/laki-glass.mm): Strength's words as its styles; the addon asks for NSGlassEffectView by name
// behind macOS 26's check and Reduce transparency, so an older SDK builds it and an older macOS says no; after-pack
// builds it only with a macOS 26 SDK; main loads it only packaged on Darwin 25+, the vibrancy otherwise
test('Laki Glass: Strength as its style; the addon guarded by name and macOS 26; built and loaded only where it can be', async () => {
  const { glassStyle, nativeGlass } = await import('../src/main/guards.ts')
  assert.deepEqual(['clear', 'regular', 'tinted', undefined, 'loud'].map(glassStyle), ['clear', 'regular', 'tinted', 'regular', 'regular'])
  assert.equal(nativeGlass({ platform: 'darwin', release: '25.1.0', reduced: false, api: false }), false, 'no addon: the vibrancy')
  const mm = readFileSync(new URL('../native/laki-glass.mm', import.meta.url), 'utf8')
  assert.match(mm, /NSClassFromString\(@"NSGlassEffectView"\)/)
  assert.match(mm, /@available\(macOS 26, \*\)/)
  assert.match(mm, /accessibilityDisplayShouldReduceTransparency/)
  assert.match(mm, /napi_register_module_v1/)
  assert.doesNotMatch(mm, /#include <node_api\.h>|#include "node_api\.h"/, 'no Node headers needed')
  const pack = readFileSync(new URL('../scripts/after-pack.cjs', import.meta.url), 'utf8')
  assert.match(pack, /show-sdk-version[^]*< 26\) return console\.log\(`  • Laki Glass skipped/)
  const main = readFileSync(new URL('../src/main/index.ts', import.meta.url), 'utf8')
  assert.match(main, /if \(!mac \|\| !app\.isPackaged \|\| \(Number\.parseInt\(release\(\), 10\) \|\| 0\) < 25\) return undefined/)
  assert.match(main, /setVibrancy\(p\.solid \|\| g\?\.ok \? null : \(p\.vibrancy \?\? null\)\)/, 'the vibrancy when the glass is not on')
})

// V15: Laki Glass as it is now, again as Reduce transparency, the accent or full screen change (main's applyGlass), and on
// the panels too
test('glassPlan: solid under Reduce transparency, square corners in full screen, the vibrancy where Laki Glass is not', async () => {
  const { glassPlan } = await import('../src/main/guards.ts')
  const on = { on: true, native: true, reduced: false, full: false, level: 'tinted' }
  assert.deepEqual(glassPlan(on), { solid: false, glass: 'tinted' })
  assert.deepEqual(glassPlan({ ...on, full: true }), { solid: false, glass: 'tinted', radius: 0 }, 'full screen: radius 0, the page drops --f-win-r')
  assert.deepEqual(glassPlan({ ...on, reduced: true }), { solid: true }, 'Reduce transparency on: solid at once')
  assert.deepEqual(glassPlan({ ...on, on: false }), { solid: true })
  assert.deepEqual(glassPlan({ ...on, side: true }), { solid: false, vibrancy: 'sidebar' }, 'the sidebar material alone')
  assert.deepEqual(glassPlan({ ...on, native: false }), { solid: false, vibrancy: 'under-window' }, 'macOS 15: the vibrancy')
  assert.deepEqual(glassPlan({ ...on, native: false, panel: 'popover' }), { solid: false, vibrancy: 'popover' }, "a panel's own material")
  assert.deepEqual(glassPlan({ ...on, native: false, reduced: true, panel: 'sidebar' }), { solid: true })
  assert.deepEqual(glassPlan({ ...on, level: undefined, panel: 'sidebar' }), { solid: false, glass: 'regular' }, 'a panel on macOS 26: Laki Glass')
  const mm = readFileSync(new URL('../native/laki-glass.mm', import.meta.url), 'utf8')
  assert.match(mm, /NSWindowStyleMaskFullScreen\) return 0/, 'the addon: square in full screen')
  assert.match(mm, /napi_get_value_double/, 'and a radius given')
  const main = readFileSync(new URL('../src/main/index.ts', import.meta.url), 'utf8')
  for (const re of [/nativeTheme\.on\('updated'/, /NSWorkspaceAccessibilityDisplayOptionsDidChangeNotification', glassAgain/, /'enter-full-screen', 'leave-full-screen'\] as const\) w\.on\(ev as 'enter-full-screen', \(\) => applyGlass\(w\)\)/, /glassAgain\(\) \/\/ V15: Tinted's tint/, /trackGlass\(w, \{ on: true, panel: 'sidebar' \}\)/, /trackGlass\(w, \{ on: true, panel: 'popover' \}\)/]) assert.match(main, re)
})

// V18: Tinted's tint lighter in Light than in Dark, by the window's appearance, set again as Dark Mode flips
test("Laki Glass: Tinted's alpha by the window's appearance; main sets it again on a Dark Mode flip", () => {
  const mm = readFileSync(new URL('../native/laki-glass.mm', import.meta.url), 'utf8')
  assert.match(mm, /bestMatchFromAppearancesWithNames:@\[ NSAppearanceNameAqua, NSAppearanceNameDarkAqua \]/)
  assert.match(mm, /colorWithAlphaComponent:\(dark \? 0\.18 : 0\.09\)/)
  const main = readFileSync(new URL('../src/main/index.ts', import.meta.url), 'utf8')
  assert.match(main, /darkWas !== nativeTheme\.shouldUseDarkColors\) && \(\(reducedWas = [^)]*\), \(darkWas = nativeTheme\.shouldUseDarkColors\), glassAgain\(\)\)/)
})

// B2: Recording mode and Quiet while the screen is shared: only what it turned on goes as the share ends
test('B2: shareStep turns Recording mode and Quiet on as a share starts and off as it ends; yours stays; turned off by you or Pause once holds for this share', async () => {
  const { SHARE_IDLE, shareSays, shareStep, sharingIn } = await import('../src/main/guards.ts')
  const on = true
  // auto-on, then off cleanly
  let r = shareStep(SHARE_IDLE, { on, sharing: true, recording: false, broadcast: true, quiet: false })
  assert.deepEqual(r.set, { recording: true, quiet: true })
  r = shareStep(r.s, { on, sharing: true, recording: false, broadcast: true, quiet: false }) // its rpc not seen yet: not yours
  assert.deepEqual([r.set, r.s.paused, r.s.sure], [{}, false, false])
  r = shareStep(r.s, { on, sharing: true, recording: true, broadcast: true, quiet: true })
  assert.equal(r.s.sure, true)
  r = shareStep(r.s, { on, sharing: false, recording: true, broadcast: true, quiet: true })
  assert.deepEqual([r.set, r.s], [{ recording: false, quiet: false }, SHARE_IDLE])
  // Recording mode on by you before: stays on after; only Quiet, its own, goes
  r = shareStep(SHARE_IDLE, { on, sharing: true, recording: true, broadcast: true, quiet: false })
  assert.deepEqual(r.set, { quiet: true })
  r = shareStep(shareStep(r.s, { on, sharing: true, recording: true, broadcast: true, quiet: true }).s, { on, sharing: false, recording: true, broadcast: true, quiet: true })
  assert.deepEqual(r.set, { quiet: false }, 'yours stays on')
  // you turn Recording mode off during the share: Quiet goes too, nothing again till the next share
  r = shareStep(shareStep(shareStep(SHARE_IDLE, { on, sharing: true, recording: false, broadcast: true, quiet: false }).s, { on, sharing: true, recording: true, broadcast: true, quiet: true }).s, { on, sharing: true, recording: false, broadcast: true, quiet: true })
  assert.deepEqual([r.set, r.s.paused], [{ quiet: false }, true])
  r = shareStep(r.s, { on, sharing: true, recording: false, broadcast: true, quiet: false })
  assert.deepEqual(r.set, {}, 'held for this share')
  r = shareStep(shareStep(r.s, { on, sharing: false, recording: false, broadcast: true, quiet: false }).s, { on, sharing: true, recording: false, broadcast: true, quiet: false })
  assert.deepEqual(r.set, { recording: true, quiet: true }, 'the next share: on again')
  // Pause once
  r = shareStep(shareStep(r.s, { on, sharing: true, recording: true, broadcast: true, quiet: true }).s, { on, sharing: true, recording: true, broadcast: true, quiet: true, pause: true })
  assert.deepEqual([r.set, r.s.paused], [{ recording: false, quiet: false }, true])
  assert.deepEqual(shareStep(r.s, { on, sharing: true, recording: false, broadcast: true, quiet: false }).set, {})
  // the setting turned off mid-share: what it turned on goes
  r = shareStep(shareStep(SHARE_IDLE, { on, sharing: true, recording: false, broadcast: true, quiet: true }).s, { on: false, sharing: true, recording: true, broadcast: true, quiet: true })
  assert.deepEqual(r.set, { recording: false })
  assert.deepEqual(shareStep(SHARE_IDLE, { on: false, sharing: true, recording: false, broadcast: true, quiet: false }).set, {}, 'off: nothing')
  // B32: Broadcast mode the same way: alone, when the others are yours; Pause once; you turned it off
  const yours = { on, sharing: true, recording: true, quiet: true }
  r = shareStep(SHARE_IDLE, { ...yours, broadcast: false })
  assert.deepEqual([r.set, shareSays(r.s)], [{ broadcast: true }, 'Broadcast mode'])
  const seen = shareStep(r.s, { ...yours, broadcast: true }).s
  r = shareStep(seen, { ...yours, broadcast: true, pause: true })
  assert.deepEqual([r.set, r.s.paused, shareSays(r.s)], [{ broadcast: false }, true, ''])
  assert.deepEqual(shareStep(seen, { ...yours, sharing: false, broadcast: true }), { s: SHARE_IDLE, set: { broadcast: false } }, 'the share over: only its own off')
  r = shareStep(seen, { ...yours, broadcast: false })
  assert.deepEqual([r.set, r.s.paused], [{}, true], 'off by you: none again this share')
  assert.deepEqual(shareStep(r.s, { ...yours, broadcast: false }).set, {})
  r = shareStep(SHARE_IDLE, { on, sharing: true, recording: false, broadcast: false, quiet: false })
  assert.deepEqual([r.set, shareSays(r.s)], [{ recording: true, broadcast: true, quiet: true }, 'Recording mode, Broadcast mode and Quiet'])
  r = shareStep(shareStep(r.s, { ...yours, broadcast: true }).s, { ...yours, broadcast: false })
  assert.deepEqual([r.set, r.s.paused], [{ recording: false, quiet: false }, true], 'Broadcast mode off by you: the others go too')
  assert.deepEqual([sharingIn('launchd\nCptHost\nzoom.us\n'), sharingIn('launchd\nzoom.us\n'), sharingIn('  screencapture\n')], [true, false, true])
})

// V25: macOS 26's menus: Laki's own items with their SF Symbol
test('U182: the Workspace menu: what the window says of its workspace, gray where it does not apply; malformed: not heard', () => {
  const on = (s: MenuState) => wsMenu(s).flatMap(i => ('id' in i && i.enabled ? [i.label] : []))
  const none = { ws: false, review: true, ship: true, archive: true, bots: false, flows: false, notes: false, pr: 7, step: 'Ship' }
  assert.deepEqual(on(none), [], 'no workspace: all gray')
  assert.ok(!JSON.stringify(wsMenu(none)).includes('#7'))
  assert.deepEqual(on({ ...none, ws: true }), ['Next Step (Ship)', 'Review', 'Ship…', 'Open Pull Request (#7)', 'Rename…', 'Archive'])
  assert.deepEqual(on({ ws: true, review: false, ship: false, archive: false, bots: false, flows: false, notes: false }), ['Rename…'], 'a plain folder, no PR, no step')
  const ok = { ws: true, review: true, ship: true, archive: true, bots: true, flows: true, notes: true }
  assert.deepEqual(goPages(ok).map(x => x[0]), ['Board', 'Scheduled Tasks', 'Bots', 'Workflows', 'Notes', 'Usage'])
  assert.deepEqual(goPages(none).map(x => x[1]), ['board', 'schedules', 'usage'], 'the pages that are off: not there')
  assert.deepEqual(menuStateOk({ ...ok, pr: 7, step: 'Merge', name: 'secret-ws' }), { ...ok, pr: 7, step: 'Merge' })
  for (const bad of [null, 'x', { ws: true }, { ...ok, ws: 1 }, { ...ok, notes: undefined }, { ...ok, pr: -1 }, { ...ok, pr: '7' }, { ...ok, step: 'a\nb' }, { ...ok, step: 'x'.repeat(81) }]) assert.equal(menuStateOk(bad), undefined, JSON.stringify(bad))
})
test('menuSymbolsOn: macOS 26 (Darwin 25) on; before it, and Linux: none', () => {
  for (const [platform, release, on] of [['darwin', '25.0.0', true], ['darwin', '27.2.0', true], ['darwin', '24.6.0', false], ['linux', '26.1.0', false], ['darwin', '', false]] as const) assert.equal(menuSymbolsOn(platform, release), on, `${platform} ${release}`)
})
test('withSymbols: by an item’s words, its submenu’s too; not one ticked, a role’s, unknown or with an icon; an empty or failing image: no icon at all', () => {
  const img = (name: string) => ({ name, isEmpty: () => name === MENU_SYMBOLS.Board })
  const items = [
    { label: 'New Task…' }, { label: 'About Laki' }, { label: 'Open Laki' }, { label: 'End Quiet (until 9:00)' }, { label: 'Board' }, { label: 'my agent' },
    { label: 'Recording Mode', type: 'checkbox' }, { label: 'Copy', role: 'copy' }, { label: 'Reload', icon: 'own' }, { type: 'separator' },
    { label: 'Quiet', submenu: [{ label: 'Settings…' }] },
  ]
  const got = withSymbols(items, img, 'Laki')
  const name = (i: number) => (got[i] as { icon?: { name?: string } }).icon?.name
  assert.deepEqual([0, 1, 2, 3].map(name), ['square.and.pencil', 'info.circle', 'macwindow', 'moon.zzz'])
  for (const i of [4, 5, 6, 7, 9]) assert.ok(!('icon' in got[i]), JSON.stringify(items[i]))
  assert.equal((got[8] as { icon?: unknown }).icon, 'own')
  assert.equal((got[10] as any).submenu[0].icon.name, 'gearshape')
  assert.ok(!('icon' in withSymbols([{ label: 'Board' }], () => { throw new Error('no such symbol') })[0]))
  assert.deepEqual(withSymbols(items, undefined), items, 'off: as they were')
})

// S40: an offline frame (a bot's page, a prototype, an extension) can't take what it knows to a server by location
test('allowFrameNavigate: an offline frame only to its own kind on the same daemon; a data: or blob: page never; others as ever', () => {
  const d = 'http://127.0.0.1:5123'
  for (const from of [`${d}/bot-page/key/b1/report.html?bg=%23000`, `${d}/plan/p/specs/x/a.html?key=k`, `${d}/widget/clock?key=k`, `${d}/mcp-app/x?key=k`, `${d}/artifact/key/ws-1/report.html?show=1`, `${d}/worktree/key/ws-1/site/report.html`]) {
    for (const to of ['http://127.0.0.1:3000/?s=1', 'http://localhost:3000/', `${d}/rpc`, `${d}/`, 'https://evil.example/', 'http://127.0.0.1.evil.example/bot-page/x', 'data:text/html,x', `blob:${d}/1`, 'javascript:1', 'not a url', 'http://[::1]:80/']) assert.equal(allowFrameNavigate(from, to), false, `${from} to ${to}`)
    for (const to of ['about:blank', 'about:srcdoc', from, `${from}#part`, from.replace('report', 'other')]) assert.equal(allowFrameNavigate(from, to), true, `${from} to ${to}`)
  }
  assert.equal(allowFrameNavigate(`${d}/bot-page/k/b/x.html`, `${d}/widget/clock`), false, 'another kind')
  assert.equal(allowFrameNavigate(`${d}/bot-page/k/b/x.html`, 'http://127.0.0.1:9/bot-page/k/b/x.html'), false, 'another server')
  // the Preview's frame, a site's, one not loaded yet
  for (const from of [undefined, '', 'about:blank', 'http://localhost:3000/widget/x', 'https://site.example/widget/a', 'app://laki/index.html']) assert.equal(allowFrameNavigate(from, 'http://localhost:4000/'), true, String(from))
})

test('R171: another copy opened on this profile: its path and API; the same one, an older copy or anything malformed: nothing', () => {
  const own = { path: '/Applications/Laki.app', api: 427 }
  assert.deepEqual(otherCopy({ path: '/w/dist/mac-arm64/Laki.app', api: 432, more: 1 }, own), { path: '/w/dist/mac-arm64/Laki.app', api: 432 })
  assert.deepEqual(otherCopy({ path: '/w/Laki.app', api: 427 }, own), { path: '/w/Laki.app', api: 427 }, 'the same API')
  const at = (path: unknown, api: unknown = 432) => otherCopy({ path, api }, own)
  assert.deepEqual([at(own.path), otherCopy(undefined, own), otherCopy(null, own), otherCopy('/w/Laki.app', own), otherCopy({ path: '/w/Laki.app' }, own), at('/w', '432'), at('/w', 1.5), at('/w', 0), at(''), at(`/${'a'.repeat(1024)}`), at('/w\nRunning: /x'), at(7)], Array(12).fill(null))
})

test('U174: textItems: a text box’s edit items, a misspelled word’s first; a selection’s Look Up, Copy, Speech; a password, a terminal, Broadcast mode, nothing', () => {
  const editFlags = { canCut: true, canCopy: true, canPaste: true, canSelectAll: true }
  const of = (o: object, mac = true) => textItems({ isEditable: false, selectionText: '', editFlags, ...o }, mac).map(x => x.label ?? '-')
  const edit = ['Cut', 'Copy', 'Paste', 'Paste and Match Style', '-', 'Select All']
  assert.deepEqual(of({ isEditable: true }), edit)
  assert.deepEqual(of({ isEditable: true, misspelledWord: 'teh', dictionarySuggestions: ['the', 'ten'] }), ['the', 'ten', '-', 'Learn “teh”', '-', ...edit])
  assert.deepEqual(of({ isEditable: true, misspelledWord: 'zzq', dictionarySuggestions: [] }).slice(0, 2), ['No suggestions', '-'])
  assert.deepEqual(of({ isEditable: true, formControlType: 'input-password', selectionText: 'x', misspelledWord: 'x' }), ['Paste'])
  assert.deepEqual(of({ isEditable: true, term: true, selectionText: 'ls' }), ['Copy', 'Paste'])
  assert.equal(textItems({ isEditable: true, term: true, selectionText: '', editFlags }, true)[0].enabled, false)
  assert.deepEqual(of({ selectionText: ' a  longer\nselection of some words ' }), ['Look Up “a longer selection of so…”', '-', 'Copy', '-', 'Speech'])
  assert.deepEqual(of({ selectionText: 'word' }, false), ['Copy'])
  assert.deepEqual(of({ selectionText: 'word', covered: true }), ['Copy', '-', 'Speech'])
  assert.deepEqual(of({ selectionText: '  ' }), [])
})

test('U176: Notification Center keeps what still matters: a tab’s newer one replaces its last, an answered ask and a seen finish go, a quit closes the asks; groups by workspace, a private one in none', () => {
  let kept: NoteAt[] = []
  const go = (e: NoteEvent) => (r => ((kept = r.kept), r.close))(noteStep(kept, e))
  assert.deepEqual(go({ add: { id: 1, tab: 'a', kind: 'ask' } }), [])
  assert.deepEqual(go({ add: { id: 2, tab: 'b', kind: 'ask' } }), [], 'another tab of its workspace: both stay')
  assert.deepEqual(go({ add: { id: 3, tab: 'a', kind: 'ask' } }), [1], 'replaced')
  assert.deepEqual(go({ waiting: ['b'] }), [3], 'answered elsewhere')
  assert.deepEqual(go({ add: { id: 4, tab: 'a', kind: 'done' } }), [])
  assert.deepEqual(go({ waiting: ['b'] }), [], 'a finish isn’t an ask')
  assert.deepEqual(go({ seen: ['b', 'a'] }), [4])
  assert.deepEqual([go({ gone: 2 }), kept], [[], []], 'closed by you: nothing to close')
  go({ add: { id: 5, tab: 'a', kind: 'ask' } }), go({ add: { id: 6, tab: 'b', kind: 'done' } })
  assert.deepEqual([go({ quit: true }), kept.map(n => n.id)], [[5], [6]])
  assert.deepEqual(noteOf({ kind: 'ask', ws: 'login', name: ' Login ' }), { kind: 'ask', group: { groupId: 'ws:login', groupTitle: 'Login' } })
  assert.deepEqual(noteOf({ kind: 'ask' }), { kind: 'ask' }, 'a private one in Recording mode: the window sends no workspace')
  for (const x of [undefined, null, 'ask', { kind: 'alert' }, { ws: '../x', name: 'x' }, { ws: 'x', name: ' ' }]) assert.deepEqual(noteOf(x), {})
})

test('R197: afterGone: at once first; again soon after: the plain page, a minute, then 5; told once while hidden; 10 good minutes end the spell', () => {
  const go = (spell: GoneSpell, lived: number, hidden = false) => afterGone(spell, lived, hidden)
  let s = go({ n: 0 }, 5000)
  assert.deepEqual([s.wait, s.page, s.tell], [0, false, false])
  s = go(s.spell, 3000)
  assert.deepEqual([s.wait, s.page, s.tell], [60_000, true, false], 'seen: no notification')
  s = go(s.spell, 3000, true)
  assert.deepEqual([s.wait, s.page, s.tell], [300_000, true, true])
  s = go(s.spell, 90_000, true)
  assert.deepEqual([s.wait, s.tell], [300_000, false], 'told once a spell')
  s = go(s.spell, 10 * 60_000, true)
  assert.deepEqual([s.spell, s.wait, s.page, s.tell], [{ n: 1 }, 0, false, false])
  assert.equal(go({ n: 1 }, 61_000).wait, 0, 'one now and then: at once, as before')
  const page = decodeURIComponent(stoppedPage({ why: '<b>x</b>', next: '09:00' }))
  assert.ok(page.includes("default-src 'none'") && page.includes('&#60;b&#62;x') && !/<script/.test(page) && page.includes(STOPPED.reload))
})

test('S91: only the app\'s own folder may go; the shell that removes it waits for the app and takes no link', t => {
  const ok = (o: object = {}) => appDirOk({ dir: '/Users/a/Library/Application Support/Laki', appData: '/Users/a/Library/Application Support', home: '/Users/a', real: '/Users/a/Library/Application Support/Laki', link: false, data: '/Users/a/.laki-electron', ...o })
  assert.equal(ok(), true)
  for (const dir of ['/Users/a', '/', '/Users/a/Library/Application Support', '/Users/a/Library/Application Support/', '/Users/a/Library/Application Support/Laki/sub', '/Users/a/Library/Application Support/..', '/Users/a/Other/Laki', 'Laki']) assert.equal(ok({ dir, real: dir }), false, dir)
  assert.equal(ok({ link: true }), false)
  assert.equal(ok({ real: '/elsewhere' }), false, 'a folder over it is a link')
  assert.equal(ok({ appData: '/Users/a', dir: '/Users/a/Laki', real: '/Users/a/Laki' }), false)
  assert.equal(ok({ data: '/Users/a/Library/Application Support/Laki/data' }), false, "Laki's data in it")
  const at = tmp(t, 'appdir')
  const dir = join(at, "it's Laki")
  const other = join(at, 'other')
  for (const d of [dir, other]) mkdirSync(d), writeFileSync(join(d, 'Cookies'), 'x')
  symlinkSync(other, join(at, 'link'))
  const gone = spawnSync('/bin/sh', ['-c', 'exit 0']).pid
  for (const d of [dir, join(at, 'link')]) spawnSync('/bin/sh', ['-c', APP_DIR_SH, 'sh', String(gone), d], { cwd: '/' })
  assert.deepEqual([existsSync(dir), existsSync(join(other, 'Cookies'))], [false, true])
  // it waits 5 minutes at most: started once the question over the uninstall is answered, not under it
  const src = readFileSync(new URL('../src/main/index.ts', import.meta.url), 'utf8')
  const h = src.slice(src.indexOf("ipcMain.on('uninstalled'"))
  assert.equal(src.split("['-c', APP_DIR_SH").length, 2)
  assert.ok(h.indexOf('showMessageBox') > 0 && h.indexOf('APP_DIR_SH') > h.indexOf('showMessageBox') && h.indexOf('APP_DIR_SH') < h.indexOf('app.quit()'))
})

test("U192: the Inbox is fed for the icon's click or its keys, and only the first makes the click its own; none off a Mac", () => {
  assert.deepEqual(inboxFed(true, [], undefined), { fed: true, click: true })
  assert.deepEqual(inboxFed(true, [], { menu: true }), { fed: true, click: false }, 'its keys alone: the click stays the menu')
  assert.deepEqual(inboxFed(true, undefined, { menu: true }), { fed: false, click: false })
  assert.deepEqual(inboxFed(false, [], undefined), { fed: false, click: false })
})
test('U192: the Inbox opens under its icon; hidden or under the notch: the top right of the screen with the pointer', () => {
  const plain = { bounds: { x: 0, y: 0, width: 1440, height: 900 }, workArea: { x: 0, y: 25, width: 1440, height: 800 } }
  const notch = { bounds: { x: 0, y: 0, width: 1512, height: 982 }, workArea: { x: 0, y: 38, width: 1512, height: 870 } }
  const other = { x: 1512, y: 25, width: 1920, height: 1055 }
  const icon = (x: number, width = 40) => ({ x, y: 0, width, height: 24 })
  assert.deepEqual(inboxAt(300, 360, { icon: icon(1000), ...plain }, other), { x: 840, y: 29, width: 360, height: 300 })
  assert.equal(inboxAt(300, 360, { icon: icon(1400), ...plain }, other).x, 1440 - 360 - 8, 'kept on the screen')
  assert.equal(inboxAt(300, 360, { icon: icon(700), ...plain }, other).x, 540, 'the middle of a screen with no notch: its icon')
  const right = { x: 1512 + 1920 - 368, y: 29, width: 360, height: 300 }
  assert.deepEqual(inboxAt(300, 360, undefined, other), right, 'no icon')
  assert.deepEqual(inboxAt(300, 360, { icon: icon(740), ...notch }, other), right, 'under the notch')
  assert.deepEqual(inboxAt(300, 360, { icon: icon(0, 0), ...plain }, other), right, 'an icon with no width')
  assert.equal(inboxAt(300, 360, { icon: icon(1200), ...notch }, other).x, 1040)
  assert.equal(inboxAt(5000, 360, undefined, other).height, 1055 - 24)
})
