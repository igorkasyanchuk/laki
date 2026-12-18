// F35: an agent's live page (laki_show html; shared/showBridge.ts, pwaServe.ts artifactPage): served in the sandbox with
// no origin, the app's colors and laki.answer only with ?show=1; what it proposes goes nowhere by itself
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { SHOW_ANSWER, SHOW_BRIDGE, SHOW_VALUE_MAX, showAnswer, showValue } from '../src/shared/showBridge.ts'
import { ART_SHIM } from '../src/shared/artHosts.ts'
import { intoHead } from '../src/shared/pageTheme.ts'
import { secretsInValue, secretsSwapped } from '../src/shared/secrets.ts'
import { fresh, until } from './helpers.ts'

test("show page: an answer only from that window's frame, while something waits, in JSON you can read", () => {
  const frame = {}
  const msg = (value: unknown, source: unknown = frame, laki = 'showAnswer') => ({ source, data: { laki, value } })
  assert.deepEqual(showAnswer(msg({ layout: 'B' }), frame, true), { json: '{\n  "layout": "B"\n}' })
  assert.equal(showAnswer(msg('x', {}), frame, true), undefined, 'another frame')
  assert.equal(showAnswer(msg('x'), undefined, true), undefined, 'closed: no frame')
  assert.equal(showAnswer(msg('x', undefined), undefined, true), undefined, 'neither: not a match')
  assert.equal(showAnswer(msg('x'), frame, false), undefined, 'nothing waits')
  assert.equal(showAnswer(msg('x', frame, 'artPick'), frame, true), undefined, "another message of Laki's")
  for (const data of [null, 'showAnswer', 7]) assert.equal(showAnswer({ source: frame, data }, frame, true), undefined)
  assert.deepEqual(showAnswer(msg('x'.repeat(9 << 10)), frame, true), { error: "it's over 8 KB" })
  assert.deepEqual(showAnswer(msg({ pick: 'Ship‮it' }), frame, true), { error: 'it has hidden characters' })
  assert.deepEqual(showAnswer(msg({ 'a​b': 1 }), frame, true), { error: 'it has hidden characters' }, 'in a name too')
  assert.equal(showValue(undefined), "it isn't JSON")
  assert.equal(showValue('é'.repeat(SHOW_VALUE_MAX / 2 + 1)), "it's over 8 KB", 'bytes, not characters')
  const loop: Record<string, unknown> = {}
  loop.me = loop
  assert.equal(showValue(loop), "it isn't JSON")
  assert.ok(SHOW_ANSWER.test('onclick="laki.answer({a:1})"') && SHOW_ANSWER.test('laki . answer (1)') && !SHOW_ANSWER.test('laki.answers'))
})

// S55: what the window says before a secret goes to the agent (ShownBody.tsx SecretAsk)
test('show page: a secret in a form or in the page’s JSON is found, by its shape or its name, and swapped for its file', () => {
  const key = `ghp_${'a1B2'.repeat(9)}`
  for (const v of [{ env: 'prod', replicas: 3, notify: true, note: 'Ship it after 5pm' }, { budget_tokens: '4096' }, null, 'B', { commit: '0123456789abcdef0123456789abcdef01234567' }]) assert.deepEqual(secretsInValue(v), [], JSON.stringify(v))
  assert.deepEqual(secretsInValue({ note: `use ${key} here` }), [{ kind: 'GitHub token', value: key }])
  const deep = { picks: [{ name: 'x' }, { auth: { password: 'fake-Secret-123' } }], more: [key] }
  assert.deepEqual(secretsInValue(deep), [{ kind: 'password', value: 'fake-Secret-123' }, { kind: 'GitHub token', value: key }])
  const swap = secretsSwapped(deep, secretsInValue(deep).map(x => [x.value, `in a file (${x.kind})`]))
  assert.deepEqual(swap, { picks: [{ name: 'x' }, { auth: { password: 'in a file (password)' } }], more: ['in a file (GitHub token)'] })
  assert.deepEqual(secretsInValue(swap), [], 'nothing left to say')
})

test('show page: html is kept in scratch/show, served sandboxed with no origin; the bridge and colors only with ?show=1; its value goes only as you send it', async t => {
  const rig = await fresh(t)
  const ws = await rig.connect()
  t.after(() => ws.close())
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const me = await until(() => rig.rpc('state').then(v => v.workspaces.find((x: any) => x.id === w.id && x.storage && x.artKey)), 'its folders')
  const from = { ws: w.id, tab: (await rig.tab(w.id)).id }
  const html = '<!doctype html><html><head><title>Pick</title></head><body><button onclick="laki.answer({layout:\'B\'})">B</button></body></html>'
  const answer = rig.rpc('popupShow', { html, title: 'Which?', from })
  const ev = await until(() => ws.events.find(e => e.ev === 'popup' && e.title === 'Which?'), 'the window')
  const f = ev.files[0]
  assert.deepEqual([ev.waits, f.kind, f.live, f.ws, f.path], [true, 'page', true, w.id, `scratch/show/${ev.id}/index.html`])
  assert.equal(readFileSync(join(me.storage, f.path), 'utf8'), html)

  const base = `http://127.0.0.1:${rig.info().port}/artifact/${me.artKey}/${w.id}/${f.path}`
  const get = async (q: string) => (r => r.text().then(text => ({ text, csp: r.headers.get('content-security-policy') ?? '', status: r.status })))(await fetch(base + q))
  const plain = await get('')
  const shown = await get('?show=1&bg=%23111111&panel=%23222222&fg=%23eeeeee&muted=%23999999&accent=%23ff7a45&border=%23333333&scheme=dark')
  for (const r of [plain, shown]) {
    assert.equal(r.status, 200)
    assert.match(r.csp, /^sandbox allow-scripts; default-src 'none'/)
    assert.doesNotMatch(r.csp, /allow-same-origin|allow-popups|allow-top-navigation|allow-forms/)
  }
  assert.equal(plain.text, intoHead(html, ART_SHIM), 'as it is but its storage shim: no bridge, no colors')
  assert.ok(shown.text.indexOf(SHOW_BRIDGE) < shown.text.indexOf('<title>') && shown.text.includes('--laki-accent:#ff7a45'), "before the page's own")
  assert.ok(shown.text.startsWith('<!doctype html>'), 'not in quirks mode')
  for (const q of ['?show=0', '?show=', '?pick=1', '?showing=1']) assert.ok(!(await get(q)).text.includes('showAnswer'), q)
  assert.doesNotMatch((await get('?show=1&bg=red;}&fg=%23eee&scheme=dark')).text, /red;|--laki-bg/, 'a color that is none')

  // your Send: checked here too; an agent can't send it for you
  for (const value of ['x'.repeat(9 << 10), 'a‮b']) await assert.rejects(rig.rpc('popupAnswer', { id: ev.id, value }), /not sent: it/)
  await assert.rejects(rig.rpc('popupAnswer', { id: ev.id, value: 1, from }), /an agent can't answer the user's popup/)
  await rig.rpc('popupAnswer', { id: ev.id, value: { layout: 'B' } })
  assert.deepEqual(await answer, { id: ev.id, value: { layout: 'B' } })
  assert.deepEqual(await rig.rpc('popupAnswer', { id: ev.id, value: { layout: 'C' } }), { gone: true }, 'after it closed: nothing')

  // a page that asks nothing is shown, and takes no value; too big, with files, or through a link: refused
  const still = await rig.rpc('popupShow', { html: '<p>Done</p>', from })
  assert.equal(still.shown, true)
  assert.deepEqual(await rig.rpc('popupAnswer', { id: still.id, value: 1 }), { gone: true })
  await assert.rejects(rig.rpc('popupShow', { html: 'x'.repeat((2 << 20) + 1), from }), /2 MB at most/)
  await assert.rejects(rig.rpc('popupShow', { html, files: [f.path], from }), /html or files/)
  await assert.rejects(rig.rpc('popupShow', { html, by: 'ai', chat: '' }), /Send it as body instead/)
  rmSync(join(me.storage, 'scratch'), { recursive: true })
  mkdirSync(join(rig.home, 'elsewhere'))
  symlinkSync(join(rig.home, 'elsewhere'), join(me.storage, 'scratch'))
  await assert.rejects(rig.rpc('popupShow', { html, from }), /is a link/)
  assert.ok(!existsSync(join(rig.home, 'elsewhere/show')))
  // an HTML file that calls it waits too
  writeFileSync(join(me.storage, 'pick.html'), html)
  const second = rig.rpc('popupShow', { files: ['pick.html'], from })
  const ev2 = await until(() => ws.events.find(e => e.ev === 'popup' && e.title === 'pick.html'), 'the second')
  assert.equal(ev2.files[0].live, true)
  await rig.rpc('popupAnswer', { id: ev2.id })
  assert.deepEqual(await second, { id: ev2.id, closed: true })
})
