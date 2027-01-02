// F131: an extension's history (widget.json's "history"; shared/widgetHistory.ts, daemon/widgetPoints.ts): a point each time new
// data comes, the last ones kept, in its templates and its script; none of sample data or a failed fetch; a workspace's its own
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { manifestCheck } from '../src/shared/widgetSchema.ts'
import { historySpec, pointAdd, samplePoints } from '../src/shared/widgetHistory.ts'
import { render } from '../src/shared/widget.ts'
import { shared, until } from './helpers.ts'

const world = shared()
type Rig = Awaited<ReturnType<typeof world>>
const make = (rig: Rig, id: string, m: object, files: Record<string, string> = {}) => {
  const d = join(rig.data, 'widgets', id)
  mkdirSync(d, { recursive: true })
  for (const [f, text] of Object.entries({ 'widget.json': JSON.stringify(m), ...files })) writeFileSync(join(d, f), text)
}

test('F131: the points: the named fields alone, the last kept, the same again within a minute skipped; its shape checked', () => {
  const h = historySpec({ history: { keep: 2, fields: ['n', 's'] } })!
  const a = pointAdd([], h, { n: 1, s: 'up', x: 9 }, 1000)!
  assert.deepEqual(a, [{ at: 1000, n: 1, s: 'up' }])
  assert.equal(pointAdd(a, h, { n: 1, s: 'up' }, 30_000), undefined, 'the same, under a minute later')
  assert.equal(pointAdd(a, h, { n: 1, s: 'up' }, 61_001)!.length, 2)
  for (const no of [null, [1], {}, { n: true }, { n: NaN }]) assert.equal(pointAdd(a, h, no, 99_999), undefined)
  assert.deepEqual(pointAdd([...a, { at: 2, n: 2 }], h, { n: 3 }, 3)!.map(p => p.n), [2, 3])
  assert.equal(samplePoints(h, { n: 10 }, 1e6).at(-1)!.n, 10)
  const says = (history: unknown, sample: unknown = { n: 1 }) => manifestCheck({ name: 'x', fetch: 'x', needs: { laki: '0.122' }, sample, history }).filter(p => p.where === 'widget.json history').map(p => p.level)
  assert.deepEqual(says({ keep: 2, fields: ['n'] }), [])
  for (const bad of [5, {}, { keep: 1, fields: ['n'] }, { keep: 501, fields: ['n'] }, { keep: 9, fields: [] }, { keep: 9, fields: Array(9).fill('n') }, { keep: 9, fields: ['at'] }, { keep: 9, fields: 'n' }]) assert.deepEqual(says(bad), ['error'], JSON.stringify(bad))
  assert.deepEqual([says({ keep: 2, fields: ['m'] }), says({ keep: 2, fields: ['n'] }, { n: 1, history: 2 })], [['warn'], ['warn']])
  // a name on a list of objects: that field of each
  assert.match(render('{{spark history.n}}', { history: [{ n: 1 }, { n: 2 }] }), /<polyline points="0\.0,28\.0 100\.0,2\.0"/)
  assert.equal(render('{{list.n}}|{{#if list.m}}y{{else}}n{{/if}}', { list: [{ m2: 1 }] }), '|n')
})

test('F131: keep 2 leaves the last two; its template draws them, its script reads them; sample data and a failure add none; Clear is yours', async t => {
  const rig = await world(t)
  const out = join(rig.home, 'n')
  writeFileSync(out, '1')
  make(rig, 'n', { name: 'N', every: 1440, script: 'f.mjs', history: { keep: 2, fields: ['n'] }, label: '{{history.length}} points', sample: { n: 7 } }, {
    'f.mjs': `import { readFileSync } from 'node:fs'\nexport default ({ history }) => { const n = Number(readFileSync(${JSON.stringify(out)}, 'utf8')); if (n < 0) throw new Error('down'); return { n, seen: history.map(p => p.n) } }`,
    'widget.html': '<p>{{spark history.n}}</p><i>{{#each history}}{{n}};{{/each}}</i>',
  })
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'n', on: true })
  const view = async () => (await rig.rpc('state')).widgets.find((w: { id: string }) => w.id === 'n')
  const points = async () => ((await rig.rpc('widgetStore', { id: 'n', op: 'history' })).points ?? []).map((p: { n: number }) => p.n)
  const run = async (n: number) => {
    await until(async () => !(await view()).running, 'free')
    writeFileSync(out, String(n))
    return rig.rpc('widgetRun', { id: 'n' })
  }
  await until(async () => (await points()).length === 1, 'its first point')
  await run(2)
  await run(3)
  assert.deepEqual(await points(), [2, 3])
  const html: string = await rig.rpc('widgetRender', { id: 'n' })
  assert.match(html, /class="spark"[\s\S]*<i>2;3;<\/i>/)
  assert.match((await rig.cli('widget', 'render', 'n')).out, /class="spark"/)
  assert.deepEqual(JSON.parse(readFileSync(join(rig.data, 'widget-data/n.json'), 'utf8')).data.seen, [1, 2], 'the script was given those before')
  // a failed fetch, and data put there by hand
  await run(-1)
  assert.match((await view()).error, /down/)
  await rig.rpc('widgetMock', { id: 'n', data: { n: 99 } })
  assert.deepEqual(await points(), [2, 3])
  // Clear: the app's; its file goes to the trash and back with it
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', noSetup: true })
  await assert.rejects(rig.rpc('widgetStore', { id: 'n', op: 'historyClear', from: { ws: ws.id, tab: (await rig.tab(ws.id)).id } }), /cleared in the app/)
  const file = join(rig.data, 'widget-data/n.points')
  assert.ok(existsSync(file))
  const { trash } = await rig.rpc('widgetRm', { id: 'n' })
  assert.ok(!existsSync(file))
  await rig.rpc('widgetRestore', { trash })
  assert.ok(existsSync(file))
  await until(async () => (await view())?.on, 'back')
  await rig.rpc('widgetStore', { id: 'n', op: 'historyClear' })
  assert.deepEqual(await points(), [])
})

test('F131: two workspaces keep two; one gone takes its own with it', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const [a, b] = [await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'a', noSetup: true }), await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'b', noSetup: true })]
  make(rig, 'per', { name: 'Per', every: 1440, scope: 'workspace', fetch: 'printf \'{"n": "%s"}\' "$LAKI_WORKSPACE"', history: { keep: 5, fields: ['n'] }, sample: { n: 'x' } }, { 'widget.html': '{{n}}' })
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'per', on: true })
  const at = async (ws: string) => ((await rig.rpc('widgetStore', { id: 'per', op: 'history', ws })).points ?? []).map((x: { n: string }) => x.n)
  for (const w of [a, b]) await rig.rpc('widgetRun', { id: 'per', ws: w.id }), await until(async () => (await at(w.id)).length > 0, `${w.name}'s`)
  assert.deepEqual([[...new Set(await at(a.id))], [...new Set(await at(b.id))]], [[a.id], [b.id]])
  const file = (ws: string) => join(rig.data, 'widget-data/per/ws', `${ws}.points`)
  await rig.rpc('wsArchive', { id: a.id })
  await rig.rpc('wsRm', { id: a.id })
  await until(() => !existsSync(file(a.id)), 'its points gone')
  assert.ok(existsSync(file(b.id)))
})

// F302: its instances' folder is its own to write, in its sandbox too (on Linux a link in it as well)
test('a link in its instances’ folder is neither read nor written through: what it names stays as it was, and a file of its own takes its place', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'a', noSetup: true })
  make(rig, 'links', { name: 'Links', every: 1440, scope: 'workspace', fetch: 'echo \'{"n": "mine"}\'', history: { keep: 5, fields: ['n'] }, sample: { n: 'x' } }, { 'widget.html': '{{n}}' })
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'links', on: true })
  const d = join(rig.data, 'widget-data/links/ws')
  const [data, points] = [join(d, `${ws.id}.json`), join(d, `${ws.id}.points`)]
  const rested = () => until(async () => (await rig.rpc('widgetRun', { id: 'links', ws: ws.id })).ok, 'run')
  await rested()
  const out = join(rig.home, 'out')
  mkdirSync(out)
  const left = { [`${ws.id}.json`]: '{"data": {"n": "theirs"}, "token": "fake"}', [`${ws.id}.points`]: 'not its to write\n' }
  for (const [n, text] of Object.entries(left)) writeFileSync(join(out, n), text), rmSync(join(d, n)), symlinkSync(join(out, n), join(d, n))
  const same = () => assert.deepEqual(Object.keys(left).map(n => readFileSync(join(out, n), 'utf8')), Object.values(left))
  await rested()
  same()
  assert.ok(lstatSync(data).isFile() && lstatSync(points).isFile())
  assert.doesNotMatch(readFileSync(data, 'utf8'), /fake/)
  rmSync(d, { recursive: true }), symlinkSync(out, d) // the folder itself
  await rested()
  same()
  assert.ok(lstatSync(d).isDirectory())
  assert.deepEqual(JSON.parse(readFileSync(data, 'utf8')).data, { n: 'mine' })
})

// its points and the studio's versions (widgetFiles.ts histDir) are two things of one extension: each its own place
test('F131: one made in the studio keeps its data, its points and its Undo; its points are in a backup, its versions are not', async t => {
  const rig = await world(t)
  const m = { name: 'S', every: 1440, fetch: 'echo \'{"n": 1}\'', history: { keep: 5, fields: ['n'] }, sample: { n: 7 } }
  await rig.rpc('widgetWrite', { id: 'made', files: { 'widget.json': JSON.stringify(m), 'widget.html': '{{n}}' } })
  await rig.rpc('widgetSet', { id: 'made', on: true })
  const points = async () => ((await rig.rpc('widgetStore', { id: 'made', op: 'history' })).points ?? []).length
  await until(async () => (await points()) === 1, 'its first point')
  assert.deepEqual(JSON.parse(readFileSync(join(rig.data, 'widget-data/made.json'), 'utf8')).data, { n: 1 })
  await rig.rpc('widgetWrite', { id: 'made', files: { 'widget.html': '<b>{{n}}</b>' } })
  assert.equal(await points(), 1)
  const file = join(rig.home, 'b.tgz')
  await rig.rpc('dataBackup', { file })
  const names = execFileSync('tar', ['-tzf', file], { encoding: 'utf8' }).split('\n').filter(n => n.includes('widget-data/made'))
  assert.ok(names.some(n => n.endsWith('made.points')) && !names.some(n => n.includes('.history')), names.join(' '))
  await rig.rpc('widgetUndo', { id: 'made' })
  assert.equal(readFileSync(join(rig.data, 'widgets/made/widget.html'), 'utf8'), '{{n}}')
  await rig.rpc('widgetStore', { id: 'made', op: 'historyClear' })
  assert.equal(await points(), 0)
})
