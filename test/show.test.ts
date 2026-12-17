// F34, A45: laki_show (daemon/showWhat.ts, alerts.ts popupShow): files by a path or by words of their name, two pictures
// compared, a table, a form whose answer comes back typed; what's refused, and that no answer has a file's bytes or a path
import assert from 'node:assert/strict'
import { mkdirSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { match } from '../src/daemon/showWhat.ts'
import { BOT_KEY, fresh, type Rig, until } from './helpers.ts'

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
  assert.equal((await cli('show', '--view', 'pay.png')).out.trim(), 'shown')
  assert.equal((await cli('show', '--view', join(w.path, 'docs/shot.png'), '--title', 'Header')).out.trim(), 'shown')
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
