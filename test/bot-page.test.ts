// X18: a bot's HTML page (one of its artifacts) served to the app's sandboxed frame: GET /bot-page/<key>/<bot>/<path>
// with that bot's key (botPage: the window's alone), the CSP of a prototype; never under .vault, a link out, a .js or a
// page over 2 MB. An agent's tab and a trusted client never get the key
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { ownBackground, pageQuery, themedPage } from '../src/shared/pageTheme.ts'
import { GATES } from '../src/daemon/gates.ts'
import { runInstead, runOrAsk, RUNS, stopPick, themeStale } from '../src/renderer/src/pageRuns.ts'
import { addEach } from '../src/renderer/src/text.ts'
import { connect, fresh, openrouter, reply, seen, until } from './helpers.ts'

const CSP = "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:"

test("X18: a bot's page: 200 with the sandbox CSP for its own key; 401 for another's or none; 404 under .vault, a link out, a .js, 3 MB", async t => {
  const rig = await fresh(t)
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const a = await rig.rpc('botAdd', { name: 'Alpha' })
  const z = await rig.rpc('botAdd', { name: 'Zed' })
  const art = join(rig.data, 'bots', a.id, 'artifacts')
  mkdirSync(join(art, 'sub'), { recursive: true })
  mkdirSync(join(art, '.vault'), { recursive: true })
  writeFileSync(join(art, 'report.html'), '<h1>Hi</h1><script>document.title="x"</script>')
  writeFileSync(join(art, 'sub', 'web.html'), '<img src="https://example.com/a.png">')
  writeFileSync(join(art, '.vault', 'x.html'), 'secret')
  writeFileSync(join(art, 'app.js'), 'alert(1)')
  writeFileSync(join(art, 'big.html'), 'x'.repeat(3 << 20))
  writeFileSync(join(rig.home, 'outside.html'), 'outside')
  symlinkSync(join(rig.home, 'outside.html'), join(art, 'out.html'))

  const p = await rig.rpc('botPage', { id: a.id, path: join(art, 'report.html') })
  assert.equal(p.name, 'report.html')
  assert.equal(p.web, false)
  assert.equal((await rig.rpc('botPage', { id: a.id, path: 'artifacts/sub/web.html' })).web, true, 'an https src: the card says it asked for the web')
  assert.match(p.src, new RegExp(`^/bot-page/[0-9a-f]{32}/${a.id}/report\\.html$`))
  const at = `http://127.0.0.1:${rig.info().port}`
  const r = await fetch(at + p.src)
  assert.equal(r.status, 200)
  assert.equal(r.headers.get('content-security-policy'), CSP)
  assert.equal(r.headers.get('cache-control'), 'no-store')
  assert.equal(r.headers.get('referrer-policy'), 'no-referrer')
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(await r.text(), '<h1>Hi</h1><script>document.title="x"</script>', 'no colors in its address: as it is')
  // V26: the app's colors, checked; the CSP as it was
  const q = { bg: '#101418', panel: '#161a21', fg: '#d5d9e3', muted: '#7f8798', accent: '#7aa2f7', border: '#2a2f3a', scheme: 'dark' }
  const dark = await fetch(`${at}${p.src}?${new URLSearchParams(q)}`)
  assert.equal(dark.headers.get('content-security-policy'), CSP)
  assert.match(await dark.text(), /^<style>:root\{color-scheme:dark;--laki-bg:#101418;[^<]*<\/style><h1>Hi<\/h1>/)
  for (const bad of [{ bg: '</style><script>alert(1)</script>' }, { fg: 'url(https://example.com/x)' }, { accent: '#12' }, { scheme: 'dark;background:url(x)' }, { border: '' }])
    assert.equal(await (await fetch(`${at}${p.src}?${new URLSearchParams({ ...q, ...bad })}`)).text(), '<h1>Hi</h1><script>document.title="x"</script>', JSON.stringify(bad))
  const key = p.src.split('/')[2]
  const zKey = (await rig.rpc('botPage', { id: z.id, path: join(rig.data, 'bots', a.id, 'artifacts', 'report.html') }).catch(() => ({ src: `/bot-page/${'0'.repeat(32)}/` }))).src.split('/')[2]
  mkdirSync(join(rig.data, 'bots', z.id, 'artifacts'), { recursive: true })
  writeFileSync(join(rig.data, 'bots', z.id, 'artifacts', 'z.html'), 'z')
  const zk = (await rig.rpc('botPage', { id: z.id, path: 'z.html' })).src.split('/')[2]
  assert.notEqual(zk, key)
  assert.equal((await fetch(`${at}/bot-page/${zk}/${a.id}/report.html`)).status, 401, "another bot's key")
  assert.equal((await fetch(`${at}/bot-page/${zKey}/${a.id}/report.html`)).status, 401)
  assert.equal((await fetch(`${at}/bot-page//${a.id}/report.html`)).status, 401, 'no key')
  assert.equal((await fetch(`${at}/bot-page/x/${a.id}/report.html`)).status, 401)
  assert.equal((await fetch(`${at}/bot-page/x/%E0/report.html`)).status, 401, 'a bad escape: refused, never a throw')
  for (const bad of ['.vault/x.html', '.VAULT/x.html', 'out.html', 'app.js', 'big.html', '..%2F..%2F..%2Foutside.html', '%2Fetc%2Fhosts.html', 'none.html'])
    assert.equal((await fetch(`${at}/bot-page/${key}/${a.id}/${bad}`)).status, 404, bad)
  await assert.rejects(rig.rpc('botPage', { id: a.id, path: 'out.html' }), /only its own artifacts/)
  await assert.rejects(rig.rpc('botPage', { id: a.id, path: 'app.js' }), /not a page/)
  await assert.rejects(rig.rpc('botPage', { id: a.id, path: join(rig.data, 'bots', z.id, 'artifacts', 'z.html') }), /only its own artifacts/, "another bot's page by its path")
  // Bots off: nothing served
  await rig.rpc('settingsSet', { bots: false })
  assert.equal((await fetch(at + p.src)).status, 404)
})

test("X18: an agent's tab and a trusted client never get a bot's page key", async t => {
  assert.equal(GATES.botPage.remote, 'no')
  assert.equal(GATES.botPage.client, undefined, 'no client scope reaches it')
  assert.ok(typeof GATES.botPage.agent === 'object' && 'no' in GATES.botPage.agent)
  const rig = await fresh(t)
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const a = await rig.rpc('botAdd', { name: 'Alpha' })
  mkdirSync(join(rig.data, 'bots', a.id, 'artifacts'), { recursive: true })
  writeFileSync(join(rig.data, 'bots', a.id, 'artifacts', 'p.html'), 'p')
  const pr = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: pr.id, preset: 'claude', name: 'one' })
  const tab = (await until(() => rig.tab(ws.id))).id
  await assert.rejects(rig.rpc('botPage', { id: a.id, path: 'p.html', from: { ws: ws.id, tab } }), /an agent can't/)
  // a trusted client, with every scope
  const app = await connect(rig)
  const made = rig.rpc('clientAdd', { label: 'Pager', scopes: 'create,send,cmd,yolo,remove,ship' })
  await app.call('clientAnswer', { req: (await seen(app, (e: any) => e.ev === 'clientAsk' && e.what === 'add')).req, allow: true })
  const token = readFileSync((await made).file, 'utf8').trim()
  const r = await (await fetch(`http://127.0.0.1:${rig.info().port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ method: 'botPage', params: { id: a.id, path: 'p.html' } }) })).json()
  assert.match(r.error ?? '', /can't call botPage/)
  assert.equal(r.result, undefined)
})

// A22: a bot's own pages (laki_plan_* with project bot:<id>): listed for the window; refused for an agent's tab and
// another bot; a brainstorm's prototype served by /plan/<bot ref>/… with its own key (200, the sandbox CSP), 401 without
test("A22: a bot's page: planList for the window, not for an agent or another bot; /plan/bot%3A<id>/… with its key 200, wrong key 401", async t => {
  const rig = await fresh(t)
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('botAdd', { name: 'Alpha' })
  const z = await rig.rpc('botAdd', { name: 'Zed' })
  const ref = `bot:${a.id}`
  const page = await rig.rpc('planNew', { project: ref, kind: 'brainstorm', title: 'Map ideas' })
  writeFileSync(join(page.path, 'prototype-a.html'), '<!doctype html><p>A</p>')
  assert.deepEqual((await rig.rpc('planList', { project: ref })).map((x: any) => x.slug), [page.slug])
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'w' })
  const tab = (await until(() => rig.tab(ws.id), 'its agent')).id
  await assert.rejects(rig.rpc('planList', { project: ref, from: { ws: ws.id, tab } }), /a bot's own pages|its own project's specs|no project bot:/)
  await assert.rejects(rig.rpc('planList', { project: ref, bot: z.id, botKey: 'rig-bot-key' }), /a bot's own pages/)
  const got = await rig.rpc('planGet', { project: ref, kind: 'brainstorm', slug: page.slug })
  const { port } = rig.info()
  const url = (key: string) => `http://127.0.0.1:${port}/plan/${encodeURIComponent(ref)}/brainstorm/${page.slug}/prototype-a.html?key=${key}`
  const ok = await fetch(url(got.key))
  assert.equal(ok.status, 200)
  assert.equal(ok.headers.get('content-security-policy'), CSP)
  assert.match(await ok.text(), /<p>A<\/p>/)
  assert.equal((await fetch(url('0'.repeat(64)))).status, 401)
  const zed = await rig.rpc('planNew', { project: `bot:${z.id}`, kind: 'brainstorm', title: 'Other' })
  const zkey = (await rig.rpc('planGet', { project: `bot:${z.id}`, kind: 'brainstorm', slug: zed.slug })).key
  assert.equal((await fetch(url(zkey))).status, 401, "another bot's key")
})

// U33: one frame for a page, in the chat and over the window (a second one would load it again), never with more than
// allow-scripts; no word to it or from it
test('V26: themedPage: before the page’s own styles, after its doctype; a page with a background of its own gets the variables alone, one that uses them the rest too', () => {
  const q = new URLSearchParams(pageQuery({ bg: '#000', panel: '#111', fg: '#eee', muted: '#888', accent: '#7af', border: '#222', scheme: 'dark' }))
  const full = /<style>:root\{color-scheme:dark;.*html\{background:var\(--laki-bg\)/
  const page = '<!doctype html><html lang="en"><head><meta charset="utf-8"><style>h1{color:red}</style></head><body><header>x</header></body></html>'
  const got = themedPage(page, q)
  assert.match(got, /^<!doctype html><html lang="en"><head><style>:root\{color-scheme:dark/)
  assert.ok(got.indexOf('--laki-bg') < got.indexOf('h1{color:red}'), 'its own win')
  assert.match(themedPage('<!DOCTYPE html>\n<h1>x</h1>', q), /^<!DOCTYPE html><style>/)
  assert.match(themedPage('<html><body>x</body></html>', q), /^<html><style>/)
  assert.match(themedPage('<header>x</header>', q), full, 'not a <head>')
  const white = themedPage('<style>body{background:#fff}</style><p>x</p>', q)
  assert.ok(white.includes('--laki-fg:#eee') && !white.includes('color-scheme') && !white.includes('html{'), 'black on white stays')
  assert.match(themedPage('<style>body{background:var(--laki-panel)}</style>', q), full)
})

test("U33: a bot's page has one iframe in the app's code, sandbox allow-scripts only, no postMessage", () => {
  const src = readFileSync(new URL('../src/renderer/src/BotPage.tsx', import.meta.url), 'utf8')
  assert.equal(src.match(/<iframe /g)?.length, 1)
  assert.deepEqual(src.match(/sandbox="[^"]*"/g)?.slice(-1), ['sandbox="allow-scripts"'])
  assert.match(src, /referrerPolicy="no-referrer"/)
  assert.doesNotMatch(src, /postMessage\(|addEventListener\('message'/)
  assert.match(readFileSync(new URL('../src/renderer/src/pageRuns.ts', import.meta.url), 'utf8'), /export const RUNS = 2\n/, 'two at most (R77: pageRuns.ts)')
})

test('V34: a background of the page alone keeps it as it was made: not a button\'s, a comment\'s or a variable\'s', () => {
  for (const own of ['<style>body{margin:0;background:#fff}</style>', '<style>@media print{x{}} html, .a { background-color : white }</style>', '<style>:root.dark{background-image:linear-gradient(red,blue)}</style>', '<style>html > body{background:#111!important}</style>', '<style>*{background:#000}</style>', '<body class="x" style="color:red;background:#eee">x', "<html style='background: url(a>b.png)'>", '<BODY bgcolor="#fff">x']) assert.equal(ownBackground(own), true, own)
  for (const not of ['<style>button{background:#06f;color:#fff}</style><button>x</button>', '<style>body .card, main{background:#fff}</style>', '<style>/* body{background:#fff} */p{color:red}</style>', '<!-- <body bgcolor="#fff"> --><body>x', '<style>:root{--background:#fff;--bg:#000}body{color:red}</style>', '<style>body{background:none}html{background: transparent;}</style>', '<p style="background:#ff0">x</p>', '<table bgcolor="#fff"></table>', '<style>.body{background:#fff}</style>', '']) assert.equal(ownBackground(not), false, not)
  const button = themedPage('<style>button{background:#06f;color:#fff}</style><button>Go</button>', new URLSearchParams(pageQuery({ bg: '#101010', panel: '#202020', fg: '#eeeeee', muted: '#999999', accent: '#3399ff', border: '#333333', scheme: 'dark' })))
  assert.match(button, /html\{background:var\(--laki-bg\)/)
})

// R77: a third Run asks which of the two running pages to stop: none stopped unasked; the one picked goes, this one runs
test('R77: runOrAsk runs with room or one running already; past RUNS it asks with the running ones; runInstead stops the picked', () => {
  const a = { k: 'a', name: 'A' }, b = { k: 'b', name: 'B' }, c = { k: 'c', name: 'C' }
  assert.equal(RUNS, 2)
  assert.deepEqual(runOrAsk([], a), { on: [a] })
  assert.deepEqual(runOrAsk([a], b), { on: [a, b] })
  assert.deepEqual(runOrAsk([a, b], a), { on: [b, a] }, 'one running: runs, never asks')
  assert.deepEqual(runOrAsk([a, b], c), { ask: [a, b] }, 'a third: asks which')
  assert.deepEqual(runInstead([a, b], 'a', c), [b, c])
  assert.deepEqual(runInstead([a, b], 'b', c), [a, c])
})

// R78: Add files…: one that fails doesn't stop the rest; the row names the failed ones and how many went
test('R78: addEach adds every file, each on its own; the second of three failing: 2 added, 1 failed, named', async () => {
  const tried: string[] = []
  const add = async (f: { name: string }) => {
    tried.push(f.name)
    if (f.name === 'b.pdf') throw new Error('over 10 MB')
  }
  const r = await addEach([{ name: 'a.md' }, { name: 'b.pdf' }, { name: 'c.png' }], add)
  assert.deepEqual(tried, ['a.md', 'b.pdf', 'c.png'], 'the third still tried')
  assert.deepEqual(r.added, ['a.md', 'c.png'])
  assert.deepEqual(r.failed, [{ name: 'b.pdf', why: 'over 10 MB' }])
  assert.equal(r.says, '2 added · 1 failed: b.pdf')
  assert.equal((await addEach([{ name: 'a.md' }], add)).says, '', 'all went: nothing to say')
})

// U69: a bot's page over the window is the shared Modal (aria-modal, the focus back as it closes), the phone's More sheet a
// modal of its own; a frame keeps its theme, and its bar says so once the window's changed, till Reload
test('U69: Theme changed · Reload shows once the theme moved on from the frame\'s, gone after Reload; the page and More are modal', () => {
  const dark = 'bg=000&fg=fff', light = 'bg=fff&fg=000'
  assert.equal(themeStale(undefined, dark), false, 'no frame yet')
  assert.equal(themeStale(dark, dark), false)
  assert.equal(themeStale(dark, light), true, 'changed while it runs: the chip')
  assert.equal(themeStale(light, light), false, 'Reload: the new frame has it')
  const page = readFileSync(new URL('../src/renderer/src/BotPage.tsx', import.meta.url), 'utf8')
  const modal = page.slice(page.indexOf('export function BotPageModal'), page.indexOf('// at most RUNS'))
  assert.match(modal, /<Modal title=\{at\.name\} onClose=\{onClose\}/, 'the shared Modal: aria-modal, focus back')
  assert.match(modal, /title="Close \(Esc\)" onClick=\{onClose\} autoFocus/, 'the keyboard on Close')
  assert.match(modal, /Theme changed|<Stale/)
  assert.match(readFileSync(new URL('../src/renderer/src/panels.tsx', import.meta.url), 'utf8'), /role="dialog" aria-modal="true"/)
  const phone = readFileSync(new URL('../src/renderer/src/Phone.tsx', import.meta.url), 'utf8')
  assert.match(phone, /className="phone-sheet" role="dialog" aria-modal="true"/)
  assert.match(phone, /trapTab\(e, sheet\.current\)/)
  assert.match(phone, /moreBtn\.current\?\.focus\(\)/)
})

// U77: Open with no room asks which page to stop; the pick then opens this one full size, its button saying so
test('U77: stopPick: from Open, "Stop & open <name>" and open; from Run, "Stop <name>" in the strip', () => {
  const a = { k: 'a', name: 'Sales' }
  assert.deepEqual(stopPick({ list: [a], open: true }, a), { label: 'Stop & open Sales', open: true })
  assert.deepEqual(stopPick({ list: [a], open: false }, a), { label: 'Stop Sales', open: false })
})

// F75: a command typed in its chat: Laki does it, says so there, and asks no model
test("F75: a bot's chat's commands: a task, a snooze, a fresh chat and Stop, with nothing sent to its model", async t => {
  let slow = 0
  const or = await openrouter(t, [], () => ({ ...reply({ content: 'Noted.' }), ...(slow && { delay: slow }) }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const b = await rig.rpc('botAdd', { name: 'Keeper' })
  const chat = `bot:${b.id}`
  const run = (text: string, thread?: string) => rig.rpc('botSlash', { id: b.id, text, ...(thread && { thread }) })
  const view = async () => (await rig.rpc('state')).bots.find((x: any) => x.id === b.id)
  const st = () => rig.rpc('aiState', { chat })
  await assert.rejects(run('/fresh'), /a fresh chat already/)
  await rig.rpc('botAsk', { id: b.id, text: 'hello' })
  const asked = or.hits.length
  await run('/task Fix   the login')
  assert.deepEqual((await view()).tasks.map((x: any) => [x.text, x.state]), [['Fix the login', 'open']])
  await run('/snooze 2h')
  assert.ok((await view()).snooze > Date.now() + 7000e3)
  await run('/snooze off')
  assert.equal((await view()).snooze, undefined)
  const said = (await st()).chat.slice(-3)
  assert.deepEqual(said.map((m: any) => [m.role, m.laki, m.text.split(/[:.]/)[0]]), [['ai', true, 'Added to its tasks'], ['ai', true, `Snoozed till ${said[1].text.match(/till (.*?):\d\d:/)[1]}`], ['ai', true, 'Snooze off']])
  for (const [text, why] of [['/snooze soon', /30m, 2h or off/], ['/task', /which task/], ['/usr/bin', /not a command/], ['/stop', /nothing is at work/]] as const) await assert.rejects(run(text), why)
  // A123: its memory, its goal, what it spent; a goal too long is refused as Settings refuses it
  const last = async () => (await st()).chat.at(-1).text
  await run('/remember Deploys go out on  Tuesdays')
  assert.match((await view()).memory.at(-1).text, /^Deploys go out on +Tuesdays$/)
  assert.equal((await view()).memory.at(-1).from, undefined, "the user's")
  assert.match(await last(), /^Kept in its memory: “Deploys go out on +Tuesdays”\.$/)
  await run('/goal')
  assert.equal(await last(), 'It has no goal: /goal <text> sets one.')
  await run('/goal Ship 1.0')
  assert.deepEqual([(await view()).goal, await last()], ['Ship 1.0', 'Its goal is now: “Ship 1.0”.'])
  await assert.rejects(run(`/goal ${'x'.repeat(5000)}`))
  await run('/goal off')
  assert.deepEqual([(await view()).goal, await last()], [undefined, 'Its goal is gone.'])
  await run('/cost')
  assert.match(await last(), /^Today: \$\d+\.\d\d \(its asks \$\d+\.\d\d, its workspaces' agents \$0\.00\).*This month: \$/)
  assert.equal(or.hits.length, asked, 'nothing sent to its model')
  // at work: a task goes on its list all the same; /fresh waits; Stop ends the turn
  slow = 60_000
  await rig.rpc('botAsk', { id: b.id, text: 'think long', wait: false })
  await run('/cost')
  await until(() => or.hits.length > asked, 'its model asked')
  await run('/task Then the docs')
  await assert.rejects(run('/fresh'), /is answering: \/stop first/)
  await run('/stop')
  await until(async () => !(await st()).busy, 'stopped')
  await run('/fresh')
  assert.match((await st()).chat[0].text, /^A fresh chat \(you asked\)\. Open tasks: 2\./)
  assert.equal((await rig.rpc('botChats', { id: b.id })).chats.length, 1, 'the old one kept')
  assert.equal(or.hits.length, asked + 1, 'no command asked its model')
  assert.ok(!(await rig.rpc('prompts')).some((x: any) => x.text.startsWith('/')), 'none in the prompt history')
})
