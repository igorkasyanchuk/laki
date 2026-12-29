// state.json's writes (stateSave.ts): a burst of saves is one write; an RPC's answer comes once what it changed is on
// disk, so a daemon killed right after it starts again with it
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { rescueLook, stateBad } from '../src/daemon/stateSave.ts'
import { fileGone, filesRescue, filesRetry, keepFile, unsavedFiles } from '../src/daemon/unsavedFiles.ts'
import { tmp } from './tmp.ts'
import { fresh, openrouter, reply, running, sleep, until } from './helpers.ts'

test('100 saves in a row are at most 2 writes; a change an RPC answered is there after a kill -9', async t => {
  const rig = await fresh(t)
  assert.ok((await rig.rpc('saveBurst', { n: 100 })).writes <= 2)
  assert.equal((await rig.rpc('saveBurst', { n: 1 })).writes, 1, 'one alone is written too')
  assert.equal((await rig.rpc('saveBurst', { n: 5, same: true })).writes, 0, 'nothing changed: no write')
  await rig.rpc('settingsSet', { nextPrompt: true })
  assert.equal(JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).settings.nextPrompt, true, 'on disk as it answered')
  const { pid } = rig.info()
  process.kill(pid, 'SIGKILL')
  await until(() => !running(pid), 'killed')
  await rig.start()
  assert.equal((await rig.rpc('state')).settings.nextPrompt, true)
})

test("P0: a write that fails (a read-only folder) answers, says why in the view, keeps the change in memory; Retry save writes it once it can", async t => {
  const rig = await fresh(t)
  const disk = () => (f => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {}))(join(rig.data, 'state.json'))
  chmodSync(rig.data, 0o500) // state.json's folder read-only: its temp file can't be made (EACCES)
  try {
    await rig.rpc('settingsSet', { nextPrompt: true }) // its answer still comes
    const err = (await rig.rpc('state')).saveErr
    assert.equal(err?.code, 'EACCES', JSON.stringify(err))
    assert.notEqual(disk().settings?.nextPrompt, true, 'not on disk')
    const r = await rig.rpc('saveRetry')
    assert.deepEqual([r.saved, r.error?.code], [false, 'EACCES'])
  } finally {
    chmodSync(rig.data, 0o700) // before the rig stops: its stop writes there
  }
  assert.equal((await rig.rpc('saveRetry')).saved, true)
  assert.equal((await rig.rpc('state')).saveErr, undefined)
  assert.equal(disk().settings?.nextPrompt, true, 'on disk now')
})

test('R6: rescueLook: the newest readable dump written after state.json; one found before kept until answered; the rest left alone', t => {
  const d = mkdtempSync(join(tmpdir(), 'laki-rescue-'))
  t.after(() => rmSync(d, { recursive: true, force: true }))
  const put = (name: string, text: string, at: number) => (writeFileSync(join(d, name), text), utimesSync(join(d, name), at, at))
  const ok = JSON.stringify({ v: 2, projects: [], workspaces: [], tabs: [] })
  assert.equal(rescueLook(undefined, d), undefined, 'none')
  put('state.json', ok, 1000)
  put('state.json.unsaved-1.json', ok, 900) // from before the last save
  put('state.json.unsaved-x.json', ok, 2000) // not one of Laki's names
  assert.equal(rescueLook(undefined, d), undefined)
  put('state.json.unsaved-2.json', ok, 1100)
  put('state.json.unsaved-3.json', '{"projects": [', 1200) // cut short
  put('state.json.unsaved-4.json', '[]', 1300)
  put('state.json.unsaved-5.json', JSON.stringify({ v: 99, projects: [], workspaces: [], tabs: [] }), 1400) // a newer Laki's
  assert.deepEqual(rescueLook(undefined, d), { file: 'state.json.unsaved-2.json', at: 1100e3 })
  put('state.json', ok, 1500) // saved since: still offered, not answered yet; another one isn't found
  assert.deepEqual(rescueLook({ file: 'state.json.unsaved-2.json', at: 1100e3 }, d), { file: 'state.json.unsaved-2.json', at: 1100e3 })
  assert.equal(rescueLook(undefined, d), undefined)
  rmSync(join(d, 'state.json.unsaved-2.json'))
  assert.equal(rescueLook({ file: 'state.json.unsaved-2.json', at: 1100e3 }, d), undefined, 'deleted by hand')
})

test("R6: what a stop couldn't save is offered at the next start, never loaded unasked; put back, or discarded; the user's alone", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const from = { ws: ws.id, tab: (await until(() => rig.tab(ws.id))).id }
  const flag = join(rig.data, 'test-disk-full')
  const dumps = () => readdirSync(rig.data).filter(f => f.startsWith('state.json.unsaved-'))
  const full = async (n: number) => {
    writeFileSync(flag, '')
    await rig.rpc('settingsSet', { prScan: n })
    await rig.stop()
    rmSync(flag)
    await rig.start()
  }
  await full(7)
  const v = await rig.rpc('state')
  assert.notEqual(v.settings.prScan, 7, 'the last save loaded')
  assert.deepEqual([v.unsavedRescue.file], dumps())
  await assert.rejects(rig.rpc('stateRescue', { do: 'restore', from }), /an agent can't put back or discard/)
  await assert.rejects(rig.rpc('stateRescue', { do: 'keep' }), /restore or discard/)
  // not answered: offered at the start after too, state.json saved since
  await rig.rpc('settingsSet', { nextPrompt: true })
  await rig.stop()
  await rig.start()
  assert.equal((await rig.rpc('state')).unsavedRescue.file, dumps()[0])
  const { aside } = await rig.rpc('stateRescue', { do: 'restore', force: true })
  await until(() => !existsSync(join(rig.data, 'daemon.lock')), 'moved in and the daemon gone')
  await rig.stop()
  await rig.start()
  const back = await rig.rpc('state')
  assert.deepEqual([back.settings.prScan, back.settings.nextPrompt, back.unsavedRescue], [7, undefined, undefined])
  assert.ok(back.workspaces.some((w: any) => w.id === ws.id))
  assert.deepEqual(dumps(), [])
  assert.equal(JSON.parse(readFileSync(join(aside, 'state.json'), 'utf8')).settings.nextPrompt, true, 'what was there, aside')
  // discarded: the file gone, what's loaded stays
  await full(9)
  const [dump] = dumps()
  assert.deepEqual(await rig.rpc('stateRescue', { do: 'discard' }), { discarded: dump })
  assert.deepEqual([dumps(), (await rig.rpc('state')).unsavedRescue, (await rig.rpc('state')).settings.prScan], [[], undefined, 7])
  await assert.rejects(rig.rpc('stateRescue', { do: 'discard' }), /no unsaved state/)
})

// R117: a missing state.json isn't a first start while a dated copy is there; the copy is daily while the daemon runs too
test('R117: state.json gone: the newest daily copy that reads is loaded, saved at once and said once; a new data folder starts empty; the tick makes the day a copy, seven kept', async t => {
  const rig = await fresh(t)
  const state = join(rig.data, 'state.json')
  const baks = () => readdirSync(rig.data).filter(f => /^state\.json\.bak-/.test(f)).sort()
  assert.deepEqual([(await rig.rpc('state')).projects, baks()], [[], []], 'a first start: empty, no copy')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  assert.equal(await rig.rpc('stateCopyTick'), true)
  assert.equal(await rig.rpc('stateCopyTick'), false, "today's is there")
  assert.equal(statSync(join(rig.data, baks()[0])).mode & 0o777, 0o600)
  // a day on: a new one, with what was added since
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'later' })
  const day = 86400e3
  assert.equal(await rig.rpc('stateCopyTick', { now: Date.now() + day }), true)
  assert.equal(baks().length, 2)
  assert.deepEqual(JSON.parse(readFileSync(join(rig.data, baks()[1]), 'utf8')).workspaces.map((w: any) => w.id), [ws.id])
  for (let i = 2; i < 10; i++) await rig.rpc('stateCopyTick', { now: Date.now() + i * day })
  assert.equal(baks().length, 7)
  // gone, and the newest copy cut short: the one before it
  await rig.stop()
  rmSync(state)
  writeFileSync(join(rig.data, baks().at(-1)!), '{"projects": [')
  await rig.start()
  const v = await rig.rpc('state')
  assert.deepEqual([v.projects.map((x: any) => x.id), v.workspaces.map((x: any) => x.id)], [[p.id], [ws.id]])
  await until(() => existsSync(state), 'saved at once')
  const app = await rig.connect()
  const notices = () => app.events.filter((e: any) => e.ev === 'notice' && e.title === 'Loaded from a copy')
  await until(() => notices().length, 'the notice')
  const said = notices()
  assert.match(said[0].text, /state\.json was gone: this is its copy of /)
  assert.equal(said.length, 1)
  await rig.stop()
  await rig.start()
  assert.deepEqual((await rig.rpc('state')).projects.map((x: any) => x.id), [p.id])
})

test('R255: a state.json whose lists have the wrong shape is set aside and the newest good copy loaded, said by its field; a restore of one is refused; an older state without some opens', async t => {
  assert.equal(stateBad({ projects: [], workspaces: [{ id: 'a' }] }), undefined, 'the rest not there')
  assert.equal(stateBad({ projects: [], tabs: {} }), "tabs isn't a list")
  assert.equal(stateBad({ workspaces: [null] }), "workspaces has an entry that isn't an object")
  const rig = await fresh(t)
  const state = join(rig.data, 'state.json')
  const baks = () => readdirSync(rig.data).filter(f => /^state\.json\.bak-/.test(f)).sort()
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('stateCopyTick')
  await rig.rpc('stateCopyTick', { now: Date.now() + 86400e3 })
  await rig.stop()
  const good = JSON.parse(readFileSync(state, 'utf8'))
  writeFileSync(state, JSON.stringify({ ...good, workspaces: {} }))
  writeFileSync(join(rig.data, baks().at(-1)!), JSON.stringify({ ...good, projects: 'x' })) // the newest copy bad too
  const were = baks()
  await rig.start()
  assert.deepEqual((await rig.rpc('state')).projects.map((x: { id: string }) => x.id), [p.id])
  assert.deepEqual(baks(), were, 'the bad one is no dated copy')
  const aside = readdirSync(rig.data).filter(f => f.startsWith('state.json.broken-'))
  assert.equal(aside.length, 1)
  assert.deepEqual(JSON.parse(readFileSync(join(rig.data, aside[0]), 'utf8')).workspaces, {})
  const app = await rig.connect()
  const said = await until(() => app.events.find((e: { ev: string; title?: string }) => e.ev === 'notice' && e.title === 'Loaded from a copy'), 'the notice')
  assert.match(said.text, /state\.json was one Laki couldn't read \(workspaces isn't a list\): this is its copy of /)
  // a backup with such a state.json
  const at = join(rig.home, 'bad'), tgz = join(rig.home, 'bad.tgz')
  mkdirSync(at)
  writeFileSync(join(at, 'manifest.json'), JSON.stringify({ laki: '0.1', stateV: 1, counts: {} }))
  writeFileSync(join(at, 'state.json'), JSON.stringify({ ...good, tabs: {} }))
  execFileSync('tar', ['-czf', tgz, '-C', at, '.'])
  for (const dryRun of [true, undefined]) await assert.rejects(rig.rpc('dataRestore', { file: tgz, dryRun }), /this backup's state\.json can't be used: tabs isn't a list\. Nothing was changed/)
  assert.deepEqual((await rig.rpc('state')).projects.map((x: { id: string }) => x.id), [p.id])
})

// E81: the write's disk work is off the daemon's thread, with the same promises
test('E81: a slow disk holds only the call that waits for it, never the daemon; the answer still means it is on disk; the last write wins, a stop during one too', async t => {
  const rig = await fresh(t, { env: { LAKI_TEST_SLOW_DISK: '400' } })
  const file = join(rig.data, 'state.json')
  const disk = () => JSON.parse(readFileSync(file, 'utf8')).settings ?? {}
  const t0 = Date.now()
  const slow = rig.rpc('settingsSet', { nextPrompt: true })
  await sleep(100)
  const t1 = Date.now()
  await rig.rpc('ping') // answered meanwhile (SAVE_LATER: it waits for no write)
  assert.ok(Date.now() - t1 < 250, `${Date.now() - t1} ms`)
  await slow
  assert.ok(Date.now() - t0 >= 400)
  assert.equal(disk().nextPrompt, true, 'on disk as it answered')
  const { held } = await rig.rpc('saveBurst', { n: 3 })
  assert.ok(held < 100, `held ${held} ms`) // 20 ms on a quiet Mac; the tests' load
  // several at once: each answer has its own change on disk
  await Promise.all([1, 2, 3, 4].map(async n => {
    await rig.rpc('settingsSet', { fontSize: 10 + n, [`keep${n}`]: undefined })
    assert.ok(disk().fontSize >= 11)
  }))
  assert.equal(disk().fontSize, (await rig.rpc('state')).settings.fontSize)
  assert.match((await rig.cli('doctor')).out, /state\.json: 0\.0 MB, \d+ ms to make and \d+ ms on the disk/)
  // stopped with one under way: the stop's own is the last
  void rig.rpc('settingsSet', { nextPrompt: false }).catch(() => {})
  await sleep(50)
  await rig.stop()
  assert.equal(disk().nextPrompt, false)
  assert.deepEqual(readdirSync(rig.data).filter(f => /^state\.json\..*\.tmp$/.test(f)).length <= 1, true)
  await rig.start()
  assert.equal((await rig.rpc('state')).settings.nextPrompt, false)
  assert.deepEqual(readdirSync(rig.data).filter(f => /^state\.json\..*\.tmp$/.test(f)), [], 'its temp file gone')
})

test('E81: a full disk during a write off the thread: said, kept, and written once there is room', async t => {
  const rig = await fresh(t)
  writeFileSync(join(rig.data, 'test-disk-full'), '')
  await rig.rpc('settingsSet', { nextPrompt: true })
  assert.ok((await rig.rpc('state')).diskFull)
  rmSync(join(rig.data, 'test-disk-full'))
  await rig.rpc('settingsSet', { fontSize: 15 })
  assert.equal((await rig.rpc('state')).diskFull, undefined)
  assert.equal(JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).settings.nextPrompt, true)
})

test('E81: killed at random moments of its writes, state.json always reads', async t => {
  const rig = await fresh(t)
  await rig.rpc('settingsSet', { fontSize: 13 }) // its first write done: before it there is no file
  for (let i = 0; i < 12; i++) {
    const { pid } = rig.info()
    for (let n = 0; n < 20; n++) void rig.rpc('settingsSet', { fontSize: 10 + (n % 10) }).catch(() => {})
    await sleep(5 + Math.random() * 60)
    process.kill(pid, 'SIGKILL')
    await until(() => !running(pid), 'killed')
    assert.ok(JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).v)
    await rig.start()
  }
})

test("R192: a bot's chat that can't be written is said, kept and saved once it can; as Laki stops a copy goes aside; the log never has its words", async t => {
  const or = await openrouter(t, [], () => reply({ content: 'The plum answer.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_DISK_TICK_MS: '300' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Lead' })
  const at = join(rig.data, 'bots', bot.id)
  const unsaved = async () => (await rig.rpc('state')).unsavedFiles
  const disk = () => (f => (existsSync(f) ? readFileSync(f, 'utf8') : ''))(join(at, 'chat.json'))
  const log = () => rig.out
  chmodSync(at, 0o500)
  await rig.rpc('botAsk', { id: bot.id, text: 'the first plum' })
  const l = await until(unsaved, 'said')
  assert.deepEqual(l.map((f: any) => [f.name, f.code]), [["Lead's chat", 'EACCES']])
  assert.ok(!disk().includes('plum'))
  await sleep(1000)
  assert.equal(log().match(/Lead's chat: not saved: EACCES/g)?.length, 1, 'one line a spell')
  chmodSync(at, 0o700)
  await until(async () => !(await unsaved()), 'saved by itself')
  assert.ok(disk().includes('The plum answer.'))
  assert.equal((await rig.rpc('saveRetry')).files, undefined)
  // still not as Laki stops: beside its data, 0600
  chmodSync(at, 0o500)
  await rig.rpc('botAsk', { id: bot.id, text: 'the second plum' })
  await until(unsaved, 'said again')
  await rig.stop()
  chmodSync(at, 0o700) // before the rig's folder goes
  const copy = join(rig.data, readdirSync(rig.data).find(f => f.startsWith('unsaved-'))!)
  assert.ok(readFileSync(copy, 'utf8').includes('the second plum'))
  assert.equal(statSync(copy).mode & 0o777, 0o600)
  assert.ok(log().includes(copy) && !log().includes('plum'))
})

test("R192: a file whose folder can't be made, or is away, is kept and tried again; one deleted on purpose isn't", async t => {
  const dir = tmp(t, 'unsaved')
  const at = join(dir, 'away')
  writeFileSync(at, '') // a file where its folder goes: nothing can be made in it
  const [chat, gone] = [join(at, 'bots', 'chat.json'), join(at, 'bots', 'gone.json')]
  for (const f of [chat, gone]) assert.equal(keepFile(f, f, () => '"words"'), false)
  fileGone(gone)
  assert.equal(filesRetry()?.length, 1, 'kept')
  filesRescue([dir])
  const copies = () => readdirSync(dir).filter(f => f.startsWith('unsaved-')).map(f => readFileSync(join(dir, f), 'utf8')).sort()
  assert.deepEqual(copies(), ['"words"'])
  const threads = ['a', 'b', 'c'].map(b => join(at, 'bots', b, 'threads', 't1.json')) // three bots' first threads, in one go
  for (const f of threads) keepFile(f, f, () => f)
  filesRescue([dir])
  assert.deepEqual(copies().filter(x => x !== '"words"'), threads)
  threads.forEach(fileGone)
  rmSync(at)
  assert.deepEqual([filesRetry(), unsavedFiles(), readFileSync(chat, 'utf8'), existsSync(gone)], [undefined, undefined, '"words"', false])
})

test("S90: the prompt history has a secret's place, never its value; an older Laki's is masked once, only their count in the log", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')
  const file = join(rig.data, 'prompts.json')
  await rig.rpc('send', { target: tab.id, text: 'use postgres://app:fake-secret-new@db.shop.test/main' })
  await until(async () => (await rig.screen(tab.id)).includes('fake-secret-new'), 'the agent got it as typed')
  await until(() => existsSync(file), 'kept')
  assert.match(readFileSync(file, 'utf8'), /postgres:\/\/app:••••@db\.shop\.test/)
  assert.ok(!readFileSync(file, 'utf8').includes('fake-secret-new'))
  await rig.rpc('send', { target: tab.id, text: `${'a '.repeat(1985)}postgres://app:fake-secret-0123456789@db.shop.test/main` }) // its 4,000 characters end inside the password
  await until(() => readFileSync(file, 'utf8').includes('a a a'), 'kept too')
  assert.ok(!readFileSync(file, 'utf8').includes('fake-secret'), 'masked before the cut')
  await rig.stop()
  writeFileSync(file, JSON.stringify([{ text: 'old postgres://app:fake-secret-old@db.shop.test/main', at: 1 }, { text: 'plain', at: 2 }]))
  await rig.start()
  const had = await rig.rpc('prompts')
  assert.ok(JSON.stringify(had).includes('••••') && !JSON.stringify(had).includes('fake-secret-old'))
  assert.ok(!readFileSync(file, 'utf8').includes('fake-secret-old'), 'on disk too')
  const log = rig.out
  assert.match(log, /secrets masked in 1 old prompt\n/)
  assert.ok(!log.includes('fake-secret-old'))
})

test("its folder made read-only while a write is under way: the call still answers, the view says why", async t => {
  const rig = await fresh(t, { env: { LAKI_TEST_SLOW_DISK: '600' } })
  const set = rig.rpc('settingsSet', { nextPrompt: true })
  await until(() => readdirSync(rig.data).some(f => /^state\.json\..*\.tmp$/.test(f)), 'its temp file there', 5000)
  chmodSync(rig.data, 0o500) // before its rename: neither that nor the temp file's removal can work
  try {
    await set
    assert.equal((await rig.rpc('state')).saveErr?.code, 'EACCES')
  } finally {
    chmodSync(rig.data, 0o700)
  }
  assert.equal((await rig.rpc('saveRetry')).saved, true)
})
