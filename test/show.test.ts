// F34, A45: laki_show (daemon/showWhat.ts, alerts.ts popupShow): files by a path or by words of their name, two pictures
// compared, a table, a form whose answer comes back typed; what's refused, and that no answer has a file's bytes or a path
import assert from 'node:assert/strict'
import { appendFileSync, mkdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { match } from '../src/daemon/showWhat.ts'
import { kindOfFile } from '../src/daemon/showFile.ts'
import { shownIcon, shownView } from '../src/renderer/src/shownView.ts'
import { BOT_KEY, fresh, type Rig, sleep, until } from './helpers.ts'
import { docx, locked, pptx, xlsx } from './office.ts'
import { pdf } from './onePdf.ts'

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const put = (at: string, data: string | Buffer, ageS = 0) => {
  mkdirSync(join(at, '..'), { recursive: true })
  writeFileSync(at, data)
  const t = Date.now() / 1000 - ageS
  utimesSync(at, t, t)
}
// a workspace with an agent's tab, its worktree and storage folder filled
async function world(t: Parameters<typeof fresh>[0]) {
  const rig = await fresh(t, { env: { LAKI_ALERTS_A_MINUTE: '99' } })
  const ws = await rig.connect()
  t.after(() => ws.close())
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const me = (await until(() => rig.rpc('state').then(v => v.workspaces.find((x: any) => x.id === w.id && x.path && x.storage)), 'its folders')) as { path: string; storage: string }
  put(join(me.storage, 'screenshots/pay.png'), PNG, 300)
  put(join(me.storage, 'screenshots/login-before.png'), PNG, 200)
  put(join(me.storage, 'screenshots/login-after.png'), PNG, 100)
  put(join(me.storage, 'data/pay.csv'), 'a,b\n1,2\n', 400)
  put(join(me.storage, 'reports/summary.md'), '# Done\n', 50)
  put(join(me.storage, 'scratch/pay-draft.png'), PNG)
  put(join(me.path, 'docs/shot.png'), PNG)
  const tab = (await rig.tab(w.id)).id
  const shown = (id: string) => until(() => ws.events.find(e => e.ev === 'popup' && e.id === id), 'the window')
  const asked = (is: (e: any) => boolean) => until(() => ws.events.find(e => e.ev === 'popup' && is(e)), 'the question')
  return { rig, ws, w: { id: w.id as string, ...me }, tab, from: { ws: w.id, tab }, shown, asked }
}
const quiet = (rig: Rig, r: unknown, ...paths: string[]) => {
  const s = JSON.stringify(r)
  for (const p of [rig.home, ...paths, 'iVBORw0']) assert.ok(!s.includes(p), `the answer has ${p}: ${s.slice(0, 200)}`)
}

test('laki_show: a name by its whole file, else by words of its path, "latest" the newest screenshot', () => {
  const f = (path: string) => ({ path, kind: 'image' as const })
  const l = [f('screenshots/login-after.png'), f('pay.png'), f('reports/pay.png'), f('screenshots/pay-old.png')]
  assert.deepEqual(match('pay.png', l).map(x => x.path), ['pay.png', 'reports/pay.png'])
  assert.deepEqual(match('LOGIN after', l).map(x => x.path), ['screenshots/login-after.png'])
  assert.deepEqual(match('pay', l).length, 3)
  assert.deepEqual(match('latest', l).map(x => x.path), ['screenshots/login-after.png'])
  assert.deepEqual(match('latest screenshot', [f('a.png')]).map(x => x.path), ['a.png'], 'no screenshots folder: the newest picture')
  assert.deepEqual(match('the latest', [{ path: 'a.csv', kind: 'text' as const }]), [])
})

test('laki_show: an agent opens pay.png by its name, its path or its worktree; the window reads it; the answer has no bytes and no path', async t => {
  const { rig, w, from, shown } = await world(t)
  const r = await rig.rpc('popupShow', { files: ['pay.png'], from })
  assert.deepEqual([r.shown, r.mode, Object.keys(r).sort()], [true, 'modal', ['id', 'mode', 'shown']])
  quiet(rig, r, w.storage)
  const ev = await shown(r.id)
  assert.deepEqual([ev.title, ev.files.length, ev.files[0].name, ev.files[0].kind, ev.files[0].path, ev.files[0].ws], ['pay.png', 1, 'pay.png', 'image', 'screenshots/pay.png', w.id])
  quiet(rig, ev, w.storage)
  assert.match((await rig.rpc('popupFile', { id: r.id, n: 0 })).image, /^data:image\/png;base64,/)
  // by its path, from the worktree, and a page of text
  const two = await rig.rpc('popupShow', { files: [join(w.storage, 'screenshots/pay.png'), 'docs/shot.png', 'summary'], from })
  const ev2 = await shown(two.id)
  assert.deepEqual([ev2.title, ev2.files.map((f: any) => [f.path, f.kind, !!f.wt])], ['3 files', [['screenshots/pay.png', 'image', false], ['docs/shot.png', 'image', true], ['reports/summary.md', 'md', false]]])
  assert.equal((await rig.rpc('popupFile', { id: two.id, n: 2 })).text, '# Done\n')
  const last = await shown((await rig.rpc('popupShow', { files: ['latest'], from })).id)
  assert.equal(last.files[0].name, 'login-after.png')
  // an agent can't read it back through Laki, nor what isn't there
  await assert.rejects(rig.rpc('popupFile', { id: r.id, n: 0, from }), /an agent can't read what a popup shows/)
  await assert.rejects(rig.rpc('popupFile', { id: r.id, n: 7 }), /isn't kept any more/)
})

test('laki_show: several files match: nothing opens, the agent gets what they are and when; none, or one it may not show: refused', async t => {
  const { rig, ws, w, from } = await world(t)
  const n = ws.events.filter(e => e.ev === 'popup').length
  const r = await rig.rpc('popupShow', { files: ['login'], from })
  assert.equal(r.shown, false)
  assert.match(r.ask, /^2 files match "login": nothing opened/)
  assert.deepEqual(r.candidates.map((c: any) => c.file), ['screenshots/login-after.png', 'screenshots/login-before.png'])
  assert.ok(Date.parse(r.candidates[0].at) > Date.parse(r.candidates[1].at))
  quiet(rig, r, w.storage)
  for (let i = 0; i < 12; i++) put(join(w.storage, `screenshots/step-${i}.png`), PNG)
  assert.equal((await rig.rpc('popupShow', { files: ['step'], from })).candidates.length, 8)
  // a candidate, given back, is that one
  assert.equal((await rig.rpc('popupShow', { files: [r.candidates[1].file], from })).shown, true)
  put(join(w.path, '.env'), 'KEY=fake-secret')
  put(join(rig.home, 'private.png'), PNG)
  symlinkSync(join(rig.home, 'private.png'), join(w.storage, 'out.png'))
  for (const f of ['nope.png', '.env', join(rig.home, 'private.png'), 'out.png', '../../private.png', 'pay-draft'])
    await assert.rejects(rig.rpc('popupShow', { files: [f], from }), /not a file you can show|shows no temp files/, f)
  await assert.rejects(rig.rpc('popupShow', { files: ['docs'], from }), /a folder/)
  await assert.rejects(rig.rpc('popupShow', { files: Array(13).fill('pay.png'), from }), /12 at most/)
  for (const files of [['pay.png'], ['pay.png', 'summary'], ['pay.png', 'docs/shot.png', 'latest']]) await assert.rejects(rig.rpc('popupShow', { files, compare: true, from }), /exactly 2 pictures/)
  await assert.rejects(rig.rpc('popupShow', { from }), /what should it show/)
  assert.equal(ws.events.filter(e => e.ev === 'popup').length, n + 1, 'the refused ones opened nothing')
  assert.equal((await rig.rpc('popupShow', { files: ['login before', 'login after'], compare: true, from })).shown, true)
})

test("laki_show: the CLI's --view, --compare, --choice; a bot shows its workspaces' only; Laki AI its own folders'", async t => {
  const { rig, w, tab, shown, asked } = await world(t)
  Object.assign(rig.env, { LAKI_TAB: tab, LAKI_WORKSPACE: w.id })
  const cli = rig.cli
  const said = (await cli('show', '--view', 'pay.png')).out.trim()
  assert.match(said, /^shown \([0-9a-f]{8}: --id changes it/)
  // A46: changed in place, then closed, by the same tab
  const up = /[0-9a-f]{8}/.exec(said)![0]
  assert.equal((await cli('show', 'Now the header', '--id', up, '--view', join(w.path, 'docs/shot.png'))).out.trim(), 'changed')
  assert.deepEqual((r => [r.out.trim(), r.err.trim()])(await cli('show', '--id', up, '--close')), ['closed', ''])
  assert.equal((await cli('show', 'again', '--id', up)).out.trim(), 'the user closed it: nothing is shown')
  assert.match((await cli('show', '--close')).err, /which window\?/)
  // turned into a question, then closed without a pick: as a new one's, exit 1
  const two = /[0-9a-f]{8}/.exec((await cli('show', '--view', join(w.path, 'docs/shot.png'))).out)![0]
  const asks = cli('show', 'Ship it?', '--id', two, '--choice', 'Ship')
  await until(() => rig.rpc('state').then(v => v.popups?.some((x: any) => x.id === two)), 'it waits')
  await rig.rpc('popupAnswer', { id: two })
  assert.deepEqual((r => [r.code, /closed it without an answer/.test(r.err)])(await asks), [1, true])
  assert.equal((await cli('show', '--view', join(w.path, 'docs/shot.png'), '--title', 'Header')).out.trim().slice(0, 6), 'shown ')
  const no = await cli('show', '--view', 'login')
  assert.equal(no.code, 1)
  assert.match(no.err, /2 files match "login"[\s\S]*login-after\.png[\s\S]*login-before\.png/)
  const pick = cli('show', 'Keep the new header?', '--view', 'login before', '--view', 'login after', '--compare', '--choice', 'Keep', '--choice', 'Redo')
  const q = await asked(e => e.compare)
  assert.deepEqual([q.body, q.choices, q.files.map((f: any) => f.name)], ['Keep the new header?', ['Keep', 'Redo'], ['login-before.png', 'login-after.png']])
  await rig.rpc('popupAnswer', { id: q.id, choice: 'Redo' })
  assert.equal((await pick).out.trim(), 'Redo')
  // you, from your own terminal: any file by its path
  put(join(rig.home, 'mine.png'), PNG)
  const mine = await rig.rpc('popupShow', { files: [join(rig.home, 'mine.png')] })
  assert.equal((await shown(mine.id)).files[0].name, 'mine.png')
  assert.match((await rig.rpc('popupFile', { id: mine.id, n: 0 })).image, /^data:image/)

  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Watcher' })
  const as = { by: 'ai', chat: `bot:${bot.id}`, bot: bot.id, botKey: BOT_KEY, mode: 'popover' }
  await assert.rejects(rig.rpc('popupShow', { ...as, files: ['pay.png'] }), /not a file you can show/, "a workspace it didn't start")
  await assert.rejects(rig.rpc('popupShow', { ...as, files: [join(rig.home, 'mine.png')] }), /not a file you can show|shows no temp files/)
  const ai = await rig.rpc('popupShow', { by: 'ai', chat: '', files: ['pay.png'], mode: 'popover' })
  assert.equal((await shown(ai.id)).files[0].path, 'screenshots/pay.png')
})

test('laki_show: a form comes back typed; a bad answer keeps it open; a secret is refused; the kit’s table and buttons', async t => {
  const { rig, ws, from, asked } = await world(t)
  const form = { properties: { env: { type: 'string', enum: ['staging', 'prod'] }, replicas: { type: 'integer', minimum: 1, maximum: 9 }, notify: { type: 'boolean' }, look: { type: 'string', options: [{ value: 'a', label: 'Calm', text: 'One column', image: 'login before' }, { value: 'b' }] } }, required: ['env', 'look'] }
  const answer = rig.rpc('popupShow', { title: 'Where to?', form, from })
  const q = await asked(e => e.form)
  assert.deepEqual(q.form.map((f: any) => [f.name, f.type, f.required]), [['env', 'enum', true], ['replicas', 'integer', false], ['notify', 'boolean', false], ['look', 'enum', true]])
  assert.deepEqual(q.form[3].cards, [{ value: 'a', label: 'Calm', text: 'One column', image: 0 }, { value: 'b', label: 'b' }])
  assert.match((await rig.rpc('popupFile', { id: q.id, n: 0 })).image, /^data:image/)
  for (const [values, why] of [[{ look: 'a' }, /env is needed/], [{ env: 'moon', look: 'a' }, /pick one of the list/], [{ env: 'prod', look: 'a', replicas: 'two' }, /a whole number/], [{ env: 'prod', look: 'a', replicas: '12' }, /1 to 9/]] as const) await assert.rejects(rig.rpc('popupAnswer', { id: q.id, values }), why)
  assert.ok(!ws.events.some(e => e.ev === 'alertDone' && e.id === q.id), 'still open')
  await rig.rpc('popupAnswer', { id: q.id, values: { env: 'prod', look: 'b', replicas: '3', notify: true } })
  assert.deepEqual(await answer, { id: q.id, values: { env: 'prod', replicas: 3, notify: true, look: 'b' } })
  for (const name of ['password', 'token', 'api_key', 'apiKey', 'client_secret']) await assert.rejects(rig.rpc('popupShow', { form: { properties: { [name]: { type: 'string' } } }, from }), /asks for a secret[\s\S]*laki_secret/, name)
  await assert.rejects(rig.rpc('popupShow', { form: { properties: { x: { type: 'string', title: 'GitHub token' } } }, from }), /asks for a secret/)
  for (const description of ['Paste your GitHub token', 'GitHub token (starts with ghp_)']) await assert.rejects(rig.rpc('popupShow', { form: { properties: { value: { type: 'string', description } } }, from }), /asks for a secret[\s\S]*laki_secret/, description) // S52
  await assert.rejects(rig.rpc('popupShow', { form: { properties: { x: { type: 'object', properties: {} } } }, from }), /nothing nested/)
  await assert.rejects(rig.rpc('popupShow', { form, choices: ['Go'], from }), /form or choices, not both/)
  await assert.rejects(rig.rpc('popupShow', { form: '{env: 1}', from }), /^Error: form: not JSON/)
  assert.deepEqual(await rig.rpc('popupAnswer', { id: q.id, values: {} }), { gone: true }, 'answered already: the window says so')

  // the UI kit: shown as it is; one with a control waits for it
  const table = { ui: { type: 'table', each: 'rows', columns: [{ title: 'PR', value: '{{n}}' }] }, data: { rows: [{ n: 1 }] } }
  assert.equal((await rig.rpc('popupShow', { ui: table, from })).shown, true)
  // a row of its data named run is no control: it waits for nothing
  assert.equal((await rig.rpc('popupShow', { ui: { ...table, data: { rows: [{ n: 1, run: 12, fields: [{ id: 'token' }] }] } }, from })).shown, true)
  await assert.rejects(rig.rpc('popupShow', { ui: { type: 'input', placeholder: 'GitHub token', run: 'go' }, from }), /asks for "GitHub token"/)
  await assert.rejects(rig.rpc('popupShow', { ui: { ui: { type: 'textarea', placeholder: '{{what}}', run: 'go' }, data: { what: 'Your password' } }, from }), /asks for "Your password"/) // as it's drawn
  await assert.rejects(rig.rpc('popupShow', { ui: { type: 'form', fields: [{ id: 'v', label: 'API key' }], submit: { run: 'go' } }, from }), /asks for "API key"/)
  const go = rig.rpc('popupShow', { ui: { type: 'form', fields: [{ id: 'days', label: 'Days', type: 'number' }], submit: { run: 'plan', label: 'Plan it' } }, from })
  const u = await asked(e => typeof e.ui === 'string' && e.ui.includes('"plan"'))
  await rig.rpc('popupAnswer', { id: u.id, action: 'plan', value: { days: 3 } })
  assert.deepEqual(await go, { id: u.id, action: 'plan', value: { days: 3 } })
  await assert.rejects(rig.rpc('popupShow', { ui: { type: 'form', fields: [{ id: 'password', label: 'Password' }], submit: { run: 'x' } }, from }), /asks for "Password"/)
  await assert.rejects(rig.rpc('popupShow', { ui: { type: 'nope' }, from }), /not the UI kit's JSON/)
  await assert.rejects(rig.rpc('popupShow', { ui: { type: 'text', text: 'x'.repeat(17 << 10) }, from }), /16 KB at most/)
})

test('U60: Recently shown: the last ones, opened again only to look at; a file gone is named; a hidden workspace’s and an agent’s call get none', async t => {
  const { rig, w, from, tab, asked } = await world(t)
  const a = await rig.rpc('popupShow', { files: ['pay.png', 'summary'], title: 'Pay', from })
  const q = rig.rpc('popupShow', { body: 'Which one?', choices: ['A', 'B'], from })
  const ev = await asked(e => e.text === 'Which one?')
  const list = await rig.rpc('showsRecent')
  assert.deepEqual(list.map((x: any) => [x.id, x.title, x.files, x.tab, x.ws]), [[ev.id, ev.title, [], tab, w.id], [a.id, 'Pay', ['pay.png', 'summary.md'], tab, w.id]])
  quiet(rig, list, w.storage)
  // a window of its own: its files read by its own id; nothing to pick, and closing it answers nobody
  const again = await rig.rpc('showAgain', { id: a.id })
  assert.notEqual(again.id, a.id)
  assert.deepEqual(again.files.map((f: any) => f.name), ['pay.png', 'summary.md'])
  assert.equal((await rig.rpc('popupFile', { id: again.id, n: 1 })).text, '# Done\n')
  const two = await rig.rpc('showAgain', { id: ev.id })
  assert.deepEqual([two.body, two.choices, two.waits], ['Which one?', undefined, undefined])
  assert.deepEqual(await rig.rpc('popupAnswer', { id: two.id, choice: 'A' }), { gone: true })
  await rig.rpc('popupAnswer', { id: ev.id, choice: 'B' })
  assert.equal((await q).choice, 'B')
  // one of its files gone: the rest, and which
  rmSync(join(w.storage, 'reports/summary.md'))
  const rest = await rig.rpc('showAgain', { id: a.id })
  assert.deepEqual([rest.files.length, rest.gone], [1, ['summary.md']])
  // the last 20
  for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) await rig.rpc('popupShow', { body: `n${i}${j}`, mode: 'popover', from: j ? { ws: w.id, tab: `x${i}` } : from }).catch(() => {})
  assert.ok((await rig.rpc('showsRecent')).length <= 20)
  // never an agent's to read; Recording mode hides a private workspace's
  await assert.rejects(rig.rpc('showsRecent', { from }), /an agent can't list what was shown/)
  await assert.rejects(rig.rpc('showAgain', { id: a.id, from }), /an agent can't open again/)
  await rig.rpc('wsSet', { id: w.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  assert.deepEqual((await rig.rpc('showsRecent')).filter((x: any) => x.ws === w.id), [])
  await assert.rejects(rig.rpc('showAgain', { id: a.id }), /isn't kept any more/)
})

test('F39: a window in a chat’s card opens again past a restart: its files by the names the chat has, as that agent’s; an id the chat never showed, or an agent’s call: none', async t => {
  const { rig, w, from } = await world(t)
  const tab = await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.workspace === w.id && x.resumeId), 'its session')
  const dir = join(rig.home, '.claude', 'projects', 'x')
  mkdirSync(dir, { recursive: true })
  const l = (type: string, content: unknown) => `${JSON.stringify({ type, timestamp: '2026-12-17T10:00:00Z', message: { content } })}\n`
  const show = (id: string, files: string[]) => l('assistant', [{ type: 'tool_use', id: `t${id}`, name: 'mcp__laki__laki_show', input: { title: 'Pay', files } }]) + l('user', [{ type: 'tool_result', tool_use_id: `t${id}`, content: [{ type: 'text', text: JSON.stringify({ id, choice: 'Keep' }) }] }])
  appendFileSync(join(dir, `${tab.resumeId}.jsonl`), l('user', 'show me') + show('old1', ['screenshots/pay.png', 'summary.md', 'latest']) + show('old2', ['/etc/hosts', '../../.ssh/id_rsa']))
  const said = await until(async () => (r => r.said?.length && r.said)(await rig.rpc('chatRead', { tab: tab.id })), 'the chat')
  assert.deepEqual(said.flatMap((x: any) => x.shown ?? []).map((s: any) => [s.id, s.answer, s.files.length]), [['old1', 'Keep', 3], ['old2', 'Keep', 2]])
  const again = await rig.rpc('showAgain', { id: 'old1', tab: tab.id })
  assert.deepEqual([again.title, again.files.map((f: any) => f.name), again.choices, again.waits], ['Pay', ['pay.png', 'summary.md'], undefined, undefined])
  quiet(rig, again, w.storage)
  assert.equal((await rig.rpc('popupFile', { id: again.id, n: 1 })).text, '# Done\n')
  await assert.rejects(rig.rpc('showAgain', { id: 'old2', tab: tab.id }), /isn't kept any more/, 'nothing out of its workspace')
  await assert.rejects(rig.rpc('showAgain', { id: 'made-up', tab: tab.id }), /isn't kept any more/)
  await assert.rejects(rig.rpc('showAgain', { id: 'old1', tab: tab.id, from }), /an agent can't open again/)
  await rig.rpc('wsSet', { id: w.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  await assert.rejects(rig.rpc('showAgain', { id: 'old1', tab: tab.id }), /isn't kept any more/)
})

// A69: stay: an action reaches the waiting call (open: true) and the window stays, Updating, till laki_show with its id
// changes it (a second action, a second result) or closes it
test('A69: a stay window: two clicks reach the agent as two results and the window stays; close ends it', async t => {
  const { rig, ws, from, asked } = await world(t)
  const ui = { type: 'form', fields: [{ id: 'n', label: 'N', type: 'number' }], submit: { run: 'step', label: 'Next' } }
  const first = rig.rpc('popupShow', { ui, stay: true, from })
  const u = await asked(e => e.stay === true)
  assert.deepEqual(await rig.rpc('popupAnswer', { id: u.id, action: 'step', value: { n: 1 } }), { ok: true, open: true })
  assert.deepEqual(await first, { id: u.id, action: 'step', value: { n: 1 }, open: true })
  await until(() => ws.events.some(e => e.ev === 'popupBusy' && e.id === u.id), 'Updating')
  assert.deepEqual(await rig.rpc('popupAnswer', { id: u.id, action: 'step', value: { n: 9 } }), { gone: true }, 'nothing waits till its agent changes it')
  const second = rig.rpc('popupShow', { id: u.id, ui, from })
  await until(() => ws.events.some(e => e.ev === 'popup' && e.id === u.id && e.update), 'changed in place')
  await rig.rpc('popupAnswer', { id: u.id, action: 'step', value: { n: 2 } })
  assert.deepEqual(await second, { id: u.id, action: 'step', value: { n: 2 }, open: true })
  assert.ok(!ws.events.some(e => e.ev === 'alertDone' && e.id === u.id), 'still up')
  assert.deepEqual(await rig.rpc('popupShow', { id: u.id, close: true, from }), { id: u.id, closed: true })
  await until(() => ws.events.some(e => e.ev === 'alertDone' && e.id === u.id), 'closed')
})

// R80: a stay window closed after an answer (by its agent's close: true, or your ×) is gone for every window: one that
// connects later gets no popup for it; a choice for it while it's Updating closes nothing
test('R80: a stay window closed after its answer never comes back to a new connection', async t => {
  const { rig, from, asked } = await world(t)
  const ui = { type: 'form', fields: [{ id: 'n', label: 'N', type: 'number' }], submit: { run: 'step', label: 'Next' } }
  const late = async (id: string) => {
    const c = await rig.connect()
    t.after(() => c.close())
    await sleep(300)
    return c.events.some((e: any) => e.ev === 'popup' && e.id === id)
  }
  // closed by its agent
  const one = rig.rpc('popupShow', { ui, stay: true, title: 'one', from })
  const u = await asked(e => e.stay === true && e.title === 'one')
  await rig.rpc('popupAnswer', { id: u.id, action: 'step', value: { n: 1 } })
  await one
  assert.equal(await late(u.id), true, 'up (Updating) till its agent changes or closes it')
  assert.deepEqual(await rig.rpc('popupShow', { id: u.id, close: true, from }), { id: u.id, closed: true })
  assert.equal(await late(u.id), false, 'gone for a new connection')
  // closed by you (×: no choice)
  const two = rig.rpc('popupShow', { ui, stay: true, title: 'two', choices: undefined, from })
  const v = await asked(e => e.stay === true && e.title === 'two')
  await rig.rpc('popupAnswer', { id: v.id, action: 'step', value: { n: 2 } })
  await two
  assert.deepEqual(await rig.rpc('alertAnswer', { id: v.id, choice: 'Yes' }), { gone: true }, 'a choice closes nothing')
  assert.equal(await late(v.id), true)
  assert.deepEqual(await rig.rpc('alertAnswer', { id: v.id }), { ok: true })
  assert.equal(await late(v.id), false)
  assert.equal((await rig.rpc('popupShow', { id: v.id, ui, from })).closed, true, 'its agent hears it closed')
})

// R96: a stay window answered by a choice or a form stays (Updating), its agent's next laki_show with its id asks again;
// a window that connects meanwhile shows it Updating; × still closes it
test('R96: a stay window survives a choice and a form; a late window gets it Updating; × closes it', async t => {
  const { rig, ws, from, asked } = await world(t)
  const first = rig.rpc('popupShow', { body: 'Which?', choices: ['A', 'B'], stay: true, title: 'pick', from })
  const u = await asked(e => e.stay === true && e.title === 'pick')
  assert.deepEqual(await rig.rpc('alertAnswer', { id: u.id, choice: 'A' }), { ok: true, open: true })
  assert.equal((await first).choice, 'A')
  await until(() => ws.events.some(e => e.ev === 'popupBusy' && e.id === u.id), 'Updating')
  assert.ok(!ws.events.some(e => e.ev === 'alertDone' && e.id === u.id), 'still up')
  const c = await rig.connect()
  t.after(() => c.close())
  await until(() => c.events.some((e: any) => e.ev === 'popup' && e.id === u.id && e.updating === true), 'a late window: Updating')
  const second = rig.rpc('popupShow', { id: u.id, body: 'And now?', choices: ['C', 'D'], from })
  await until(() => ws.events.some(e => e.ev === 'popup' && e.id === u.id && e.update), 'changed in place')
  assert.deepEqual(await rig.rpc('alertAnswer', { id: u.id, choice: 'D' }), { ok: true, open: true })
  assert.equal((await second).choice, 'D')
  const c2 = await rig.connect()
  t.after(() => c2.close())
  await until(() => c2.events.some((e: any) => e.ev === 'popup' && e.id === u.id), 'up')
  // a form: stays too
  const form = rig.rpc('popupShow', { form: { properties: { env: { type: 'string', enum: ['stg', 'prd'] } }, required: ['env'] }, stay: true, title: 'env', from })
  const f = await asked(e => e.stay === true && e.title === 'env')
  assert.deepEqual(await rig.rpc('popupAnswer', { id: f.id, values: { env: 'stg' } }), { ok: true, open: true })
  assert.deepEqual((await form).values, { env: 'stg' })
  assert.ok(!ws.events.some(e => e.ev === 'alertDone' && e.id === f.id), 'the form window stays')
  // ×: closed
  assert.deepEqual(await rig.rpc('alertAnswer', { id: u.id }), { ok: true })
  await until(() => ws.events.some(e => e.ev === 'alertDone' && e.id === u.id), 'closed')
})

test('F67: a document an agent shows is read as its kind has it: its text, slides, sheets, pages or sound; a locked one says why', async t => {
  const { rig, w, from } = await world(t)
  put(join(w.storage, 'reports/plan.docx'), docx('# Plan', 'Ship it.', [['a', 'b']]))
  put(join(w.storage, 'reports/locked.docx'), locked)
  put(join(w.storage, 'data/costs.xlsx'), xlsx({ May: [['What', 'USD'], ['Rent', '900']], June: [['What']] }))
  put(join(w.storage, 'reports/deck.pptx'), pptx(['Q3', 'Up 4%']))
  put(join(w.storage, 'recordings/note.mp3'), Buffer.from('ID3'))
  if (process.platform === 'darwin') put(join(w.storage, 'reports/week.pdf'), pdf())
  const want = { 'plan.docx': 'doc', 'deck.pptx': 'slides', 'costs.xlsx': 'sheets', 'note.mp3': 'audio', 'pay.csv': 'text', 'summary.md': 'md', 'pay.png': 'image', 'locked.docx': 'card', ...(process.platform === 'darwin' && { 'week.pdf': 'pdf' }) }
  const names = Object.keys(want)
  const r = await rig.rpc('popupShow', { files: names, from })
  const got = Object.fromEntries(await Promise.all(names.map(async (name, n) => [name, await rig.rpc('popupFile', { id: r.id, n, media: true })])))
  assert.deepEqual(Object.fromEntries(names.map(n => [n, shownView(kindOfFile(n), got[n])])), want)
  assert.deepEqual(got['costs.xlsx'].sheets.map((x: any) => x.name), ['May', 'June'])
  assert.match(got['locked.docx'].why, /encrypted/)
  assert.deepEqual(['a.docx', 'a.xlsm', 'a.pptx', 'a.mp3', 'a.zip'].map(n => shownIcon(kindOfFile(n), n)), ['fileText', 'table', 'layout', 'music', 'file'])
})
