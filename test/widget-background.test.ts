// An extension that shows nowhere ("place": "none"): it runs in the background, and an action's JSON says what it has
// as a notification (notify) or the card on screen (alert), from any run: an event, a click, a schedule
import { strict as assert } from 'node:assert'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

test('none: shows nowhere; an event handler notifies and alerts, the alert naming the extension, 5 a minute; the starter checks out', async t => {
  const rig = await fresh(t)
  mkdirSync(join(rig.data, 'widgets', 'bg'), { recursive: true })
  writeFileSync(join(rig.data, 'widgets', 'bg', 'widget.json'), JSON.stringify({ name: 'Watcher', place: 'none', on: { 'custom.ping': 'say' }, actions: { say: `printf '{"notify": "build broke", "alert": {"title": "Prod", "text": "is down"}}'` } }))
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'bg', on: true })
  const app = await rig.connect()
  t.after(() => app.ws.close())
  const w = ((await rig.rpc('state')).widgets ?? []).find((x: any) => x.id === 'bg')
  assert.deepEqual(w.places ?? [w.place], ['none'])
  // with another place, that one; none alone again
  await rig.rpc('widgetSet', { id: 'bg', place: ['none', 'status'] })
  assert.deepEqual(((await rig.rpc('state')).widgets ?? []).find((x: any) => x.id === 'bg').place, 'status')
  await rig.rpc('widgetSet', { id: 'bg', place: 'none' })

  await rig.cli('widget', 'emit', 'ping')
  await until(() => app.events.find((e: any) => e.ev === 'widget-say' && e.widget === 'bg' && e.notify === 'build broke'), 'a notification')
  const alert = await until(() => app.events.find((e: any) => e.ev === 'alert' && e.text === 'is down'), 'the card on screen')
  assert.equal(alert.title, 'Prod')
  assert.equal(alert.origin, 'message from the extension Watcher', "the daemon's line, not the extension's words")
  // 5 alerts a minute from it: the sixth isn't shown (its log says why); notifications each time
  for (let i = 0; i < 5; i++) assert.equal((await rig.rpc('widgetAction', { id: 'bg', action: 'say' })).out, 'build broke', "a click's note: the words, not the JSON")
  await until(() => app.events.filter((e: any) => e.ev === 'widget-say' && e.notify === 'build broke').length === 6, 'six notifications')
  assert.equal(app.events.filter((e: any) => e.ev === 'alert' && e.text === 'is down').length, 5)

  // a title alone is its words, under the extension's name; an odd name's hidden characters and lines never reach the
  // origin line (S10: Laki's words)
  mkdirSync(join(rig.data, 'widgets', 'odd'), { recursive: true })
  writeFileSync(join(rig.data, 'widgets', 'odd', 'widget.json'), JSON.stringify({ name: 'Odd\u202e\nName', place: 'none', actions: { t: `printf '{"alert": {"title": "Only a title"}}'`, n: `printf '{"alert": {"title": "API", "text": 502}}'` } }))
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'odd', on: true })
  await rig.rpc('widgetAction', { id: 'odd', action: 't' })
  const odd = await until(() => app.events.find((e: any) => e.ev === 'alert' && e.text === 'Only a title'), 'the title as its words')
  assert.equal(odd.origin, 'message from the extension Odd Name')
  await rig.rpc('widgetAction', { id: 'odd', action: 'n' })
  assert.equal((await until(() => app.events.find((e: any) => e.ev === 'alert' && e.text === '502'), 'a number as its words')).title, 'API')

  // the starter: nowhere, two handlers, no sample needed
  assert.equal((await rig.cli('widget', 'new', 'My bg', '--kind', 'background')).code, 0)
  const s = ((await rig.rpc('state')).widgets ?? []).find((x: any) => x.id === 'my-bg')
  assert.equal(s.place ?? s.places?.[0], 'none')
  const check = await rig.cli('widget', 'check', 'my-bg')
  assert.doesNotMatch(check.out, /✗|no sample/, check.out)
})

test("U344: an extension's words: all of them, a toast alone, or none; back on, nothing old comes; an agent can't set it", async t => {
  const rig = await fresh(t)
  mkdirSync(join(rig.data, 'widgets', 'news'), { recursive: true })
  writeFileSync(join(rig.data, 'widgets', 'news', 'widget.json'), JSON.stringify({ name: 'News', fetch: `cat "${join(rig.data, 'widgets', 'news', 'words.json')}"`, notify: '{{n}}', actions: { shout: `printf '{"notify": "shouted", "alert": "loud"}'` } }))
  const fetched = async (n: string) => (writeFileSync(join(rig.data, 'widgets', 'news', 'words.json'), JSON.stringify({ n })), await rig.rpc('widgetRun', { id: 'news' }))
  await rig.rpc('widgetReload')
  const app = await rig.connect()
  t.after(() => app.ws.close())
  await fetched('zero')
  await rig.rpc('widgetSet', { id: 'news', on: true })
  type Say = { ev: string; widget?: string; notify?: string; toastOnly?: boolean; text?: string }
  const says = () => (app.events as Say[]).filter(e => e.ev === 'widget-say' && e.widget === 'news').map(e => [e.notify, !!e.toastOnly])
  await fetched('one')
  await until(() => says().some(x => x[0] === 'one' && !x[1]), 'on: all of them')
  await rig.rpc('widgetSet', { id: 'news', hide: { say: 'toast' } })
  await fetched('two')
  await until(() => says().some(x => x[0] === 'two' && x[1]), 'a toast alone')
  await rig.rpc('widgetAction', { id: 'news', action: 'shout' })
  await until(() => says().some(x => x[0] === 'shouted' && x[1]), "an action's too")
  assert.ok(!(app.events as Say[]).some(e => e.ev === 'alert' && e.text === 'loud'), 'no card')
  await rig.rpc('widgetSet', { id: 'news', hide: { say: 'off', tip: true } })
  await fetched('three')
  await rig.rpc('widgetSet', { id: 'news', hide: { say: '' } })
  assert.deepEqual((await rig.rpc('state')).widgets.find((x: { id: string }) => x.id === 'news').hide, { tip: true }, 'the rest of it stays')
  await fetched('three')
  await fetched('four')
  await until(() => says().some(x => x[0] === 'four' && !x[1]), 'on again')
  assert.ok(!says().some(x => x[0] === 'three'), 'nothing old')
  await assert.rejects(rig.rpc('widgetSet', { id: 'news', hide: { say: 'off' }, agent: true }), /only you can change whether it notifies you/)
  await rig.rpc('widgetSet', { id: 'news', hide: { tip: false }, agent: true })
  await assert.rejects(rig.rpc('widgetSet', { id: 'news', hide: { say: 'loud' } }), /its notifications: toast/)
})

test("F130: always on: with every window hidden it fetches, every 5 minutes at most, and its notify comes; a plain one waits; an agent can't set it", async t => {
  const rig = await fresh(t)
  const make = (id: string, m: object) => (mkdirSync(join(rig.data, 'widgets', id), { recursive: true }), writeFileSync(join(rig.data, 'widgets', id, 'widget.json'), JSON.stringify(m)))
  const fetch = `printf '{"n": "%s"}' "$(date +%s%N)"`
  make('awake', { name: 'Awake', place: 'none', every: 1, notify: '{{n}}', fetch })
  make('plain', { name: 'Plain', place: 'none', every: 1, notify: '{{n}}', fetch })
  make('mine', { name: 'Mine', scope: 'workspace', notify: '{{n}}', fetch })
  await rig.rpc('widgetReload')
  const app = await rig.connect()
  t.after(() => app.ws.close())
  for (const id of ['awake', 'plain']) await rig.rpc('widgetSet', { id, on: true })
  type W = { id: string; at?: number; awake?: boolean }
  const of = async (id: string) => ((await rig.rpc('state')).widgets as W[]).find(x => x.id === id)!
  await until(async () => (await of('awake')).at && (await of('plain')).at, 'both fetched, the window shown')
  assert.deepEqual([(await of('awake')).awake, (await of('mine')).awake], [false, undefined], "off; a per-workspace one can't")
  await assert.rejects(rig.rpc('widgetSet', { id: 'awake', awake: true, agent: true }), /only you can change whether it's always on/)
  await assert.rejects(rig.rpc('widgetSet', { id: 'mine', awake: true }), /can't be always on/)
  await rig.rpc('widgetSet', { id: 'awake', awake: true })
  await app.call('view', { tab: null, shown: false, focused: false })
  const was = [(await of('awake')).at!, (await of('plain')).at!]
  type Say = { ev: string; widget?: string; notify?: string }
  const said = (id: string) => (app.events as Say[]).filter(e => e.ev === 'widget-say' && e.widget === id && e.notify).length
  const [a0, p0] = [said('awake'), said('plain')]
  await rig.rpc('widgetTick', { now: was[0] + 3 * 60_000 })
  assert.equal((await of('awake')).at, was[0], 'due by its own minute, not by 5')
  await rig.rpc('widgetTick', { now: was[0] + 6 * 60_000 })
  await until(async () => (await of('awake')).at !== was[0], 'fetched with no window shown')
  await until(() => said('awake') === a0 + 1, 'and said')
  assert.deepEqual([(await of('plain')).at, said('plain')], [was[1], p0], 'a plain one waits')
})

test('U243: one that shows nowhere says once that it stopped working, at its third failure; a good fetch and three more: again; offline, one in the sidebar and a muted one: never', async t => {
  const rig = await fresh(t)
  const make = (id: string, m: object) => (mkdirSync(join(rig.data, 'widgets', id), { recursive: true }), writeFileSync(join(rig.data, 'widgets', id, 'widget.json'), JSON.stringify({ fetch: 'sh ./run.sh', ...m })))
  const does = (id: string, sh: string) => writeFileSync(join(rig.data, 'widgets', id, 'run.sh'), sh)
  make('bg', { name: 'Back', place: 'none' }), make('side', { name: 'Side', sample: { n: 1 }, ui: { type: 'stat', value: '{{n}}' } }), make('mute', { name: 'Mute', place: 'none' })
  const BAD = `echo "no token ${'x'.repeat(200)}" >&2; exit 1`
  for (const id of ['bg', 'side', 'mute']) does(id, BAD)
  await rig.rpc('widgetReload')
  const app = await rig.connect()
  t.after(() => app.ws.close())
  const said = () => app.events.filter((e: any) => e.ev === 'widget-say' && e.notify).map((e: any) => [e.widget, e.notify])
  for (const id of ['bg', 'side', 'mute']) await rig.rpc('widgetSet', { id, on: true })
  await rig.rpc('widgetSet', { id: 'mute', hide: { say: 'off' } })
  const store = (id: string) => (f => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {}))(join(rig.data, 'widget-data', `${id}.json`))
  const at = (id: string) => store(id).at ?? 0
  const run = async (id: string, n = 1) => {
    for (let i = 0; i < n; i++) {
      await until(async () => !(await rig.rpc('state')).widgets.find((w: any) => w.id === id).running, 'no fetch running')
      const was = at(id)
      await rig.rpc('widgetRun', { id })
      await until(() => at(id) > was, 'ran')
    }
  }
  const fails = (id: string) => store(id).fails ?? 0
  while (fails('bg') < 2) await run('bg')
  assert.deepEqual(said(), [], 'two in a row: nothing yet')
  await run('bg')
  await until(() => said().length === 1, 'said')
  assert.match(said()[0][1], /^stopped working: no token x{1,112}$/)
  await run('bg', 2), await run('side', 4), await run('mute', 4)
  assert.equal(said().length, 1, 'once')
  does('bg', `echo '{"n": 1}'`), await run('bg')
  does('bg', BAD), await run('bg', 3)
  await until(() => said().length === 2, 'said again')
  does('bg', `echo '{"n": 1}'`), await run('bg')
  does('bg', "echo 'curl: (6) Could not resolve host: api.github.com' >&2; exit 6"), await run('bg', 4)
  assert.equal(said().length, 2, 'offline: never')
})
