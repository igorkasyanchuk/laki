// The extension studio (WidgetStudio.tsx): its chat (widget:<id>) writes one with fixtures, off; each write undoable;
// Try it live runs it once while off; Remix copies one as yours; a new one's id; its chat goes with it
import { strict as assert } from 'node:assert'
import { existsSync, lstatSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { test } from 'node:test'
import { fixtureWidgets, fresh, sleep, until } from './helpers.ts'

const manifest = (name: string) =>
  JSON.stringify({ name, every: 5, size: [3, 2], fetch: 'echo \'{"prs": [{"title": "Live one", "ci": "passing"}]}\'', ui: { type: 'list', each: 'prs', title: '{{title}}', accessories: [{ tag: '{{ci}}' }] }, sample: { prs: [{ title: 'Fix the date picker', ci: 'failing' }] } })
const files = (name: string) => ({ 'widget.json': manifest(name), 'fixtures/sample.json': '{"prs": [{"title": "Fix the date picker", "ci": "failing"}]}', 'fixtures/empty.json': '{"prs": []}' })

// the system prompt's words: a text part while it's the cache breakpoint, a string once history holds it (ai.ts' rolling one)
const sysText = (c: any): string => (typeof c === 'string' ? c : c.map((p: any) => p.text).join(''))

test('studio: its chat writes one off with fixtures, Undo, Try it live once, Remix, a new id, its chat goes with it', async t => {
  const hits: any[] = []
  const answers: object[] = []
  const srv = createServer(async (q, r) => {
    let body = ''
    for await (const c of q) body += c
    hits.push(JSON.parse(body))
    r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(answers[hits.length - 1] ?? { error: { message: 'no more' } }))
  })
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r))
  t.after(() => (srv.closeAllConnections(), srv.close()))
  const rig = await fresh(t, { env: { LAKI_AI_API: `http://127.0.0.1:${(srv.address() as AddressInfo).port}` } })
  await rig.rpc('settingsSet', { ai: { on: true } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-abc123' })
  const reply = (message: object) => ({ model: 'm', choices: [{ message }], usage: { prompt_tokens: 1, completion_tokens: 1, cost: 0 } })
  const call = (id: string, name: string, args: object) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args) } })
  const view = async (id: string) => (await rig.rpc('state')).widgets.find((w: any) => w.id === id)

  // a new one: its id from the first words, the AI told it; written with fixtures, checked, off
  const { id } = await rig.rpc('widgetSlug', { text: 'Show my open PRs as a list with CI status' })
  assert.equal(id, 'open-prs-list')
  answers.push(reply({ content: '', tool_calls: [call('c1', 'laki_extension_write', { id, files: files('Open PRs') })] }), reply({ content: '', tool_calls: [call('c2', 'laki_extension_check', { id })] }), reply({ content: 'Made it: its fetch runs gh pr list.' }))
  assert.deepEqual(await rig.rpc('aiAsk', { chat: `widget:${id}`, text: 'Show my open PRs as a list with CI status' }), { text: 'Made it: its fetch runs gh pr list.' })
  const sys = hits[0].messages[0].content[0].text
  assert.match(sys, /page of a new Laki extension: its id is open-prs-list/)
  assert.match(sys, /Always write fixtures\/sample\.json/)
  assert.match(sys, /`list` \(/, 'the kit catalog')
  assert.match(hits[2].messages.at(-1).content, /ok|no problems|✓|\[\]/i, 'the check ran')
  let w = await view(id)
  assert.ok(w && !w.on && w.byAi, 'off, by Laki AI')
  assert.equal(w.history.length, 1, 'a snapshot before the write')
  assert.match(await rig.rpc('widgetRender', { id, sample: true }), /Fix the date picker/, 'its preview from its sample')
  assert.deepEqual((await rig.rpc('widgetRuns', { id })).runs, [], 'nothing ran')
  assert.ok(existsSync(join(rig.data, 'widget-data', `widget:${id}.chat.json`)), 'its chat kept')
  assert.equal((await rig.rpc('aiState', { chat: `widget:${id}` })).chat.at(-1).text, 'Made it: its fetch runs gh pr list.')

  // the next ask sees its files; a second write, then Undo back to the first, then to none
  answers.push(reply({ content: '', tool_calls: [call('c3', 'laki_extension_write', { id, files: { 'widget.json': manifest('PRs v2') } })] }), reply({ content: 'Renamed.' }))
  await rig.rpc('aiAsk', { chat: `widget:${id}`, text: 'Call it PRs v2' })
  assert.match(sysText(hits[3].messages[0].content), /<file name="widget\.json">[\s\S]*Open PRs/)
  assert.match(sysText(hits[3].messages[0].content), /Its last check/)
  w = await view(id)
  assert.equal(w.name, 'PRs v2')
  assert.equal(w.history.length, 2)
  assert.equal((await rig.rpc('widgetUndo', { id, after: w.history[0] })).gone, false, 'Undo to here: after the first turn')
  w = await view(id)
  assert.equal(w.name, 'Open PRs')
  assert.equal(w.history.length, 1)

  // Try it live: a plain run refuses it while off (Laki AI's), once runs it, logged
  assert.match((await rig.rpc('widgetRun', { id })).error, /is off/)
  await rig.rpc('widgetMock', { id, fixture: 'sample' })
  assert.deepEqual(await rig.rpc('widgetRun', { id, once: true }), { ok: true })
  const run = (await rig.rpc('widgetRuns', { id })).runs[0]
  assert.match(run.why, /once while off/)
  w = await view(id)
  assert.ok(!w.on && !w.mock, 'still off, real data now')
  assert.match(await rig.rpc('widgetRender', { id }), /Live one/)

  assert.equal((await rig.rpc('widgetUndo', { id })).gone, true, 'back to before it was made')
  assert.ok(!(await view(id)))
  await assert.rejects(rig.rpc('widgetUndo', { id }), /nothing to undo/)

  // Remix: a copy of one in a folder of yours, in Laki's, off, Laki AI may rewrite it (more than once in its hour)
  const fx = await fixtureWidgets(rig)
  const { id: copy } = await rig.rpc('widgetRemix', { id: 'links' })
  assert.equal(copy, 'links-copy')
  w = await view(copy)
  assert.ok(w && !w.on && !w.byAi && w.dir.endsWith(`/widgets/${copy}`) && w.name.endsWith('(copy)'))
  await rig.rpc('widgetWrite', { id: copy, files: { 'notes.txt': 'one' } })
  await rig.rpc('widgetWrite', { id: copy, files: { 'notes.txt': 'two' } })
  assert.ok(!(await view(copy)).byAi, 'still yours')
  // its node_modules never in its versions, and Undo leaves it
  mkdirSync(join(rig.data, 'widgets', copy, 'node_modules', 'x'), { recursive: true })
  await rig.rpc('widgetWrite', { id: copy, files: { 'notes.txt': 'three' } })
  const last = (await view(copy)).history.at(-1)
  assert.ok(!existsSync(join(rig.data, 'widget-data', `${copy}.history`, String(last), 'node_modules')), 'not in its versions')
  await rig.rpc('widgetUndo', { id: copy })
  assert.equal(readFileSync(join(rig.data, 'widgets', copy, 'notes.txt'), 'utf8'), 'two')
  assert.ok(existsSync(join(rig.data, 'widgets', copy, 'node_modules', 'x')), 'Undo leaves it')
  await assert.rejects(rig.rpc('widgetRemix', { id: 'links', newId: copy }), /is taken/)
  assert.equal((await rig.rpc('widgetSlug', { text: 'links copy' })).id, 'links-copy-2')
  // the studio's sample data goes as it's turned on anywhere (Settings' switch too): on is live
  await rig.rpc('widgetMock', { id: copy, data: { links: [] } })
  await rig.rpc('widgetSet', { id: copy, on: true })
  assert.ok(!(await view(copy)).mock, 'turned on: no sample data')

  // Remix of a linked folder copies what it links to, and leaves it as it was
  const real = join(rig.home, 'real-ext')
  mkdirSync(join(rig.home, 'exts'))
  mkdirSync(real)
  writeFileSync(join(real, 'widget.json'), JSON.stringify({ name: 'Linked' }))
  symlinkSync(real, join(rig.home, 'exts', 'linked'))
  await rig.rpc('settingsSet', { widgetDirs: [fx, join(rig.home, 'exts')] })
  const { id: twin } = await rig.rpc('widgetRemix', { id: 'linked' })
  assert.ok(!lstatSync(join(rig.data, 'widgets', twin)).isSymbolicLink(), 'a folder of its own')
  assert.equal(JSON.parse(readFileSync(join(real, 'widget.json'), 'utf8')).name, 'Linked', 'the original untouched')

  // its chat and history go with it
  answers.push(reply({ content: 'Hi.' }))
  await rig.rpc('aiAsk', { chat: `widget:${copy}`, text: 'hello' })
  assert.ok(existsSync(join(rig.data, 'widget-data', `widget:${copy}.chat.json`)))
  await rig.rpc('widgetRm', { id: copy })
  assert.ok(!existsSync(join(rig.data, 'widget-data', `widget:${copy}.chat.json`)))
  assert.ok(!existsSync(join(rig.data, 'widget-data', `${copy}.history`)))
  assert.deepEqual((await rig.rpc('aiState', { chat: `widget:${copy}` })).chat, [], 'forgotten')
})

test('U342: an agent’s write that turns an extension of yours off, or makes a new one, is said once, by whom; its looks alone, or your ask in its page’s chat: nothing; a private workspace isn’t named', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'fix-login' })
  const from = { ws: ws.id, tab: (await rig.tab(ws.id)).id }
  const app = await rig.connect()
  t.after(() => app.close())
  const said = () => app.events.filter((e: any) => e.ev === 'widget-say').map((e: any) => `${e.widget} ${e.notify}`)
  const make = (n: number, title = '{{title}}') => ({ 'widget.json': JSON.stringify({ name: 'Mine', fetch: `echo '{"n": ${n}}'`, sample: { n: 1 }, ui: { type: 'text', value: title } }) })
  const write = (id: string, files: object, more: object = { from }) => rig.rpc('widgetWrite', { id, files, ...more })
  const on = async (id: string) => (await rig.rpc('state')).widgets.find((w: any) => w.id === id).on

  await write('mine', make(1))
  await until(() => said().length === 1, 'a new one')
  assert.deepEqual(said(), ['mine made by an agent in fix-login: off until you look'])
  await rig.rpc('widgetSet', { id: 'mine', on: true })
  // its looks: on still, nothing said; what it runs: off, said, though the first was a moment ago; more writes: not again
  await write('mine', make(1, 'n is {{n}}'))
  assert.equal(await on('mine'), true)
  for (let n = 2; n < 7; n++) await write('mine', make(n)), await rig.rpc('widgetSet', { id: 'mine', on: true })
  await until(() => said().length === 2, 'off now')
  await sleep(200)
  assert.deepEqual(said().slice(1), ['mine an agent in fix-login changed what it runs: off until you look'])
  // asked for in its own page's chat: on still; Laki AI elsewhere, a bot: said, by name
  await write('two', make(1), { by: 'ai', chat: 'widget:two' })
  await rig.rpc('widgetSet', { id: 'two', on: true })
  await write('two', make(2), { by: 'ai', chat: 'widget:two' })
  assert.deepEqual([await on('two'), said().length], [true, 2])
  await write('two', make(3), { by: 'ai', chat: 'main' })
  await until(() => said().length === 3, 'Laki AI, elsewhere')
  assert.equal(said()[2], 'two Laki AI changed what it runs: off until you look')
  // Recording mode hides that workspace: not by its name
  await rig.rpc('wsSet', { id: ws.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  await write('three', make(1))
  await until(() => said().length === 4, 'a new one again')
  assert.equal(said()[3], 'three made by an agent: off until you look')
})

test("#34.7: Remix of a repo's folder named with capitals, _ or .: the copy's id slugged", async t => {
  const rig = await fresh(t)
  const d = join(rig.repo, '.laki', 'extensions', 'My_Ext.v2')
  mkdirSync(d, { recursive: true })
  writeFileSync(join(d, 'widget.json'), JSON.stringify({ name: 'Mine', fetch: 'echo {}' }))
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const { id } = await rig.rpc('widgetRemix', { id: `${p.id}.My_Ext.v2` })
  assert.equal(id, 'my-ext-v2-copy')
  assert.ok(existsSync(join(rig.data, 'widgets', id, 'widget.json')))
})
