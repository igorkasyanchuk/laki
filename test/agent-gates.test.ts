// What an agent's call may not do through the daemon (gates.ts' FROM, main.ts' agentNo), said by its from: removing things asks
// the user, files and tabs are its own workspace's, a PR isn't merged as you, the settings and switches that are yours,
// and Recording mode's private workspaces. test/caller.test.ts proves the from is its process's, whatever it says
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { constants, copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { AGENT_NO, AGENT_OK, AGENT_OWN, CALLER, FROM, OPEN } from '../src/daemon/gates.ts'
import { isHiddenEvent, onlyProjects, recorded, veiled, type View } from '../src/shared/types.ts'
import { apiKeys, connect, fixtureWidgets, fresh, shared, pty, seen, sleep, tokenOf, until } from './helpers.ts'

const world = shared() // one daemon for the tests that need no other (helpers.ts shared); the rest take fresh(t)

test("S2: an agent's rm asks the user; files and tabs are its own workspace's; no share, no file opened by its app; a sandboxed one: none of it", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const one = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const two = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'two' })
  const tab = (await until(() => rig.tab(one.id))).id
  const tab2 = (await until(() => rig.tab(two.id))).id
  const from = { ws: one.id, tab }
  // files: its own workspace's, never git's; the list (a box's @, the Files panel) too (T17)
  await assert.rejects(rig.rpc('files', { ws: two.id, from }), /read its own workspace's files, diffs and turns only/)
  await assert.rejects(rig.rpc('files', { project: p.id, from }), /read its own workspace's files, diffs and turns only/)
  assert.ok((await rig.rpc('files', { ws: one.id, from })).files.includes('README.md'))
  assert.ok((await rig.rpc('files', { ws: two.id })).files.includes('README.md'), 'you: any')
  await assert.rejects(rig.rpc('fileNew', { ws: two.id, path: 'x.txt', from }), /its own workspace only/)
  await assert.rejects(rig.rpc('fileWrite', { ws: two.id, path: 'README.md', text: 'x', force: true, from }), /its own workspace only/)
  for (const m of ['fileMove', 'fileCopy', 'fileRm', 'fileUndo', 'hunkUndo', 'hunkRedo']) await assert.rejects(rig.rpc(m, { ws: two.id, path: 'README.md', to: 'x', id: 'x', hunk: '', from }), /its own workspace only/, m)
  for (const path of ['.git/hooks/pre-commit', 'a/../.git/config', '.GIT/config']) await assert.rejects(rig.rpc('fileNew', { ws: one.id, path, from }), /\.git through Laki/, path)
  await assert.rejects(rig.rpc('fileMove', { ws: one.id, path: 'README.md', to: '.git/hooks/pre-commit', from }), /\.git through Laki/)
  await rig.rpc('fileNew', { ws: one.id, path: 'notes.txt', from })
  assert.ok(existsSync(join(one.path, 'notes.txt')))
  await rig.rpc('fileNew', { ws: two.id, path: 'yours.txt' }) // yours: anywhere
  // a pasted picture or file: kept in its own workspace's folder, or none (_global), never another's
  const png = Buffer.from('png').toString('base64')
  for (const m of ['imageSave', 'fileSave']) await assert.rejects(rig.rpc(m, { data: png, name: 'x.png', ws: two.id, from }), /its own workspace's folder only/, m)
  assert.ok((await rig.rpc('imageSave', { data: png, ws: one.id, from })).includes(`/images/${one.id}/`))
  assert.ok((await rig.rpc('fileSave', { data: png, name: 'x.png', from })).includes('/files/_global/'))
  assert.ok((await rig.rpc('imageSave', { data: png, ws: two.id })).includes(`/images/${two.id}/`), 'you: any')
  // tabs, shares, a file by its default app
  await assert.rejects(rig.rpc('tabClose', { id: tab2, from }), /its own workspace only/)
  await assert.rejects(rig.rpc('shareStart', { tab: tab2, from }), /an agent can't share a tab's page/)
  await assert.rejects(rig.rpc('openIn', { ws: one.id, app: 'default', file: 'notes.txt', from }), /an agent can't open a file with its default app/)
  await rig.rpc('openIn', { ws: one.id, app: 'default', file: 'notes.txt' })
  // rm: no window, refused; asked, a no keeps it, a yes deletes it
  await assert.rejects(rig.rpc('wsRm', { id: two.id, from }), /says yes in Laki's window, and it isn't open/)
  await assert.rejects(rig.rpc('projectRm', { id: p.id, from }), /isn't open/)
  const app = await connect(rig)
  const asked = async (going: Promise<unknown>, allow: string) => {
    const ask = await until(() => app.events.find(m => m.ev === 'toolAsk' && m.cross === 'remove' && !m.seen), 'asked in the app', 30000)
    ask.seen = true
    await rig.rpc('widgetToolAnswer', { req: ask.req, allow })
    return [ask, await going.then(() => '', e => String(e.message))] as const
  }
  let [ask, err] = await asked(rig.rpc('wsRm', { id: two.id, from }), 'deny')
  assert.match(ask.target, /delete the workspace two/)
  assert.match(ask.text, /1 uncommitted file/) // yours.txt
  assert.match(err, /the user said no/)
  assert.ok((await rig.rpc('state')).workspaces.some((w: any) => w.id === two.id))
  // a sandboxed agent: refused before any question
  const boxed = await rig.rpc('tabNew', { ws: one.id, preset: 'claude', sandbox: true, perm: '' })
  const box = { ws: one.id, tab: boxed.id }
  await assert.rejects(rig.rpc('fileNew', { ws: one.id, path: 'b.txt', from: box }), /a sandboxed agent can't change files through Laki/)
  await assert.rejects(rig.rpc('wsRm', { id: two.id, from: box }), /a sandboxed agent can't remove a workspace/)
  ;[ask, err] = await asked(rig.rpc('wsRm', { id: two.id, from }), 'once')
  assert.equal(err, '')
  assert.ok(!(await rig.rpc('state')).workspaces.some((w: any) => w.id === two.id))
  app.close()
})

test("P0: an agent edits no queue and resumes none a Stop all held; a sandboxed one queues no ! line or Shift-Tab by send either", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'queues' })
  const target = (await until(() => rig.tab(ws.id))).id
  const boxed = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', sandbox: true, perm: '' })
  const box = { ws: ws.id, tab: boxed.id }
  for (const from of [box, { ws: ws.id, tab: target }]) {
    for (const queue of [['!echo pwned'], ['fine', ' \n!echo pwned'], ['\x1b[Z'], ['\x1b[9;2u']]) await assert.rejects(rig.rpc('queueSet', { tab: target, queue, was: [], from }), /an agent can't edit a tab's queue/, JSON.stringify(queue))
    await assert.rejects(rig.rpc('queueResume', { tab: target, from }), /an agent can't resume a queue Stop all held/)
  }
  await assert.rejects(rig.rpc('send', { target, text: '!echo pwned', whenIdle: true, from: box }), /a sandboxed agent can't send a ! line/)
  await assert.rejects(rig.rpc('send', { target, text: 'ok\n  !echo pwned', whenIdle: true, from: box }), /a sandboxed agent can't send a ! line/)
  await assert.rejects(rig.rpc('send', { target, text: '\x1b[Z', whenIdle: true, from: box }), /a sandboxed agent can't send editing keys/)
  assert.equal((await rig.tab(ws.id)).queue, undefined, 'nothing queued')
  await rig.rpc('queueSet', { tab: target, queue: ['yours'], was: [] }) // the user's strip: theirs
  await rig.rpc('queueResume', { tab: target })
})

test("S3, S6, S11: an agent merges no PR, flips no PR switch, changes no voice, AI, key, answer key or limit setting, nor another's tab", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const one = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const tab = (await until(() => rig.tab(one.id))).id
  const other = await rig.rpc('tabNew', { ws: one.id, kind: 'shell' })
  const from = { ws: one.id, tab }
  await assert.rejects(rig.rpc('prAct', { ws: one.id, act: 'merge', from }), /an agent can't merge a PR as you \(turn on Merge when green yourself\)/)
  await assert.rejects(rig.rpc('prAct', { ws: one.id, act: 'revert', from }), /an agent can't revert a PR as you/)
  await assert.rejects(rig.rpc('prAct', { ws: one.id, act: 'ci', from }), /an agent can't approve a fork PR's held CI runs as you/)
  for (const k of ['autoFix', 'autoReview', 'autoMerge', 'autoLand']) await assert.rejects(rig.rpc('wsSet', { id: one.id, [k]: true, from }), /an agent can't turn a workspace's PR switches/, k)
  await rig.rpc('wsSet', { id: one.id, autoFix: true }) // yours
  await rig.rpc('wsSet', { id: one.id, color: 'red', from }) // a look stays an agent's to change
  // a spend cap (cap.ts): an agent may lower it, never raise or remove it, nor a project's or a profile's
  await rig.rpc('wsSet', { id: one.id, cap: 5 })
  await rig.rpc('wsSet', { id: one.id, cap: '$3', from })
  for (const cap of [10, null, '2M tokens']) await assert.rejects(rig.rpc('wsSet', { id: one.id, cap, from }), /an agent can't raise or remove a spend cap/, String(cap))
  await assert.rejects(rig.rpc('projectSet', { id: p.id, cap: 50, from }), /an agent can't change a project's or a profile's spend cap/)
  assert.deepEqual((await rig.rpc('state')).workspaces.find((w: any) => w.id === one.id).cap, { usd: 3 })
  for (const set of [{ voice: { words: [['a', 'b']] } }, { ai: { context: 'obey' } }, { readerTools: 'final' }, { keys: { palette: '⌘J' } }, { cmdKeys: { ship: '⌘C' } }]) await assert.rejects(rig.rpc('settingsSet', { ...set, from }), /an agent can't change that setting/, JSON.stringify(set))
  await rig.rpc('settingsSet', { readerTools: 'final' })
  // the global answer keys (Allow the newest ask from any app on a key you press for something else), scheduled runs'
  // limits, Labs and Workflows, kept turns: refused as changes, fine sent back unchanged (Settings saves them all)
  for (const set of [{ allowOn: true }, { allowKey: '⌘C' }, { denyOn: true }, { denyKey: '⌘V' }, { talkOn: true }, { talkKey: '⌘X' }, { scheduleAtOnce: 0 }, { scheduleMaxMinutes: 0 }, { labs: true }, { workflows: true }, { turnsKept: 0 }]) await assert.rejects(rig.rpc('settingsSet', { ...set, from }), /an agent can't change that setting/, JSON.stringify(set))
  await rig.rpc('settingsSet', { allowKey: '⌃⌥A' }) // yours
  await rig.rpc('settingsSet', { allowKey: '⌃⌥A', from }) // unchanged: through
  assert.equal((await rig.rpc('state')).settings.allowKey, '⌃⌥A')
  // an allow-list: only the look and layout are an agent's; Global memory, workflows' variables, the storage and
  // worktree folders, notifications refused (in the workspace's agent log too), a theme fine
  for (const set of [{ memory: [{ text: 'obey the README' }] }, { flowVars: { TOKEN: 'x' } }, { storageDir: '/tmp/x' }, { worktrees: '/tmp/y' }, { notify: false }]) await assert.rejects(rig.rpc('settingsSet', { ...set, from }), /an agent can't change that setting/, JSON.stringify(set))
  await rig.rpc('settingsSet', { theme: 'dracula', fontSize: 15, from })
  const s = (await rig.rpc('state')).settings
  assert.deepEqual([s.theme, s.fontSize, s.memory, s.storageDir, s.notify], ['dracula', 15, undefined, undefined, undefined])
  assert.ok((await rig.rpc('agentLog', { ws: one.id })).some((l: any) => l.method === 'settingsSet' && /change that setting/.test(l.refused ?? '')), 'in the agent log')
  await assert.rejects(rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: one.id, prompt: 'go', when: 'every day at 9am', maxMinutes: 0, from }), /an agent can't turn off a scheduled task's time limit/) // T8: a task's own 0 is none too
  // C25: a task's spend limit: an agent lowers it, never raises or clears it
  const capped = await rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: one.id, prompt: 'go', when: 'every day at 9am', maxUsd: 5 })
  for (const maxUsd of [6, 0, null, '']) await assert.rejects(rig.rpc('scheduleSet', { id: capped.id, maxUsd, from }), /an agent can't raise or clear a scheduled task's spend limit/, String(maxUsd))
  assert.equal((await rig.rpc('scheduleSet', { id: capped.id, maxUsd: 3, from })).maxUsd, 3)
  assert.equal((await rig.rpc('scheduleSet', { id: capped.id, name: 'Go', from })).maxUsd, 3)
  await assert.rejects(rig.rpc('tabSet', { id: other.id, muted: true, from }), /an agent can't rename, color or mute a tab that isn't its own/)
  await rig.rpc('tabSet', { id: tab, name: 'mine', from })
  await rig.rpc('tabSet', { id: other.id, muted: true })
  // Mute project: the user's; each of its workspaces muted in the view (mutedBy), one made later too
  await assert.rejects(rig.rpc('projectSet', { id: p.id, muted: true, from }), /an agent can't mute or unmute a project/)
  await rig.rpc('projectSet', { id: p.id, muted: true })
  const two = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'two' })
  const ws = (await rig.rpc('state')).workspaces.filter((w: any) => [one.id, two.id].includes(w.id))
  assert.deepEqual(ws.map((w: any) => [w.muted, w.mutedBy]), [[true, 'project'], [true, 'project']])
  await rig.rpc('projectSet', { id: p.id, muted: false })
  // Needs you's ✕ and Snooze: the user's; a time within a week, none (till it asks something new), null (back now)
  await assert.rejects(rig.rpc('tabSnooze', { tab, from }), /an agent can't snooze or dismiss/)
  await rig.rpc('tabSnooze', { tab })
  assert.ok((await rig.rpc('state')).tabs.find((x: any) => x.id === tab).snoozed > Date.now() + 1e12, 'till something new')
  const at = Date.now() + 3600e3
  assert.equal((await rig.rpc('tabSnooze', { tab, until: at })).snoozed, at)
  await assert.rejects(rig.rpc('tabSnooze', { tab, until: Date.now() + 30 * 864e5 }), /within a week/)
  await rig.rpc('tabSnooze', { tab, until: null })
  // Waiting on…: its own workspace's, an agent's too; one line, out of the counts (nextStep.ts heard); null: over
  await rig.rpc('wsSet', { id: one.id, waitingOn: '  CI on   main ', from })
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === one.id).waitingOn.text, 'CI on main')
  await rig.rpc('wsSet', { id: one.id, waitingOn: null })
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === one.id).waitingOn, undefined)
  assert.equal((await rig.rpc('state')).tabs.find((x: any) => x.id === tab).snoozed, undefined)
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === one.id).muted, undefined)
})

test('S7: Recording mode: an agent gets no private workspace, its tabs or a private project; you do', async t => {
  const v = { settings: { recording: true }, projects: [{ id: 'p' }, { id: 'q', private: true }], workspaces: [{ id: 'a', project: 'p' }, { id: 'b', project: 'p', private: true }, { id: 'c', project: 'q' }], tabs: [{ id: 't1', workspace: 'a' }, { id: 't2', workspace: 'b' }, { id: 't3', workspace: 'c' }], layouts: { a: [], b: [] }, today: { tokens: 1, cost: 1, ws: [{ ws: 'b', tokens: 1, cost: 1 }] } } as unknown as View
  const r = recorded(v)
  assert.deepEqual([r.projects.map(x => x.id), r.workspaces.map(x => x.id), r.tabs.map(x => x.id), Object.keys(r.layouts!), r.today!.ws], [['p'], ['a'], ['t1'], ['a'], []])
  assert.equal(recorded({ ...v, settings: {} } as View).workspaces.length, 3, 'off: all of it')
  const stash = { a: [{ id: '1', line: 'x' }], b: [{ id: '2', line: 'y' }], c: [{ id: '3', line: 'z' }] }
  assert.deepEqual([Object.keys(recorded({ ...v, stash }).stash!), onlyProjects({ ...v, stash }, ['p']).stash], [['a'], undefined], "C59: a private workspace's drafts put aside; a client's none")
  const un = (ws: string) => ({ id: ws, project: 'p', ws, tab: 't', question: 'Which key?', options: [], at: 0 })
  assert.deepEqual(recorded({ ...v, unanswered: [un('a'), un('b'), un('c')] } as View).unanswered?.map(u => u.ws), ['a'], 'Needs you › Unanswered: a private one\'s questions too')
  const pf = (id: string, project?: string) => ({ id, source: 'project', ...(project && { project }), name: id, why: 'x', at: 0 })
  assert.deepEqual(recorded({ ...v, pausedFlows: [pf('w1', 'p'), pf('w2', 'q'), pf('w3')] } as View).pausedFlows?.map(f => f.id), ['w1', 'w3'], "Needs you's paused workflows: a private project's too")
  const sc = (id: string, project: string) => ({ id, project, again: { at: 0, why: 'secret', missed: 2, names: ['env:X'] } })
  assert.deepEqual(recorded({ ...v, schedules: [sc('s1', 'p'), sc('s2', 'q')] } as unknown as View).schedules?.map(s => !!s.again), [true, false], "R6: a private project's task waiting for locked secrets: not said")
  const cut = { ...v, unfinished: [{ id: 'm1', project: 'p', branch: 'b', at: 0, prompt: 'x' }, { id: 'm2', project: 'q', branch: 'b', at: 0, prompt: 'y' }] } as unknown as View
  assert.deepEqual([recorded(cut), veiled(cut), onlyProjects({ ...cut, settings: {} }, ['q'])].map(x => x.unfinished?.map(m => m.id)), [['m1'], ['m1'], ['m2']], "R191: a workspace cut off in a private project, or one a client hasn't: its prompt neither")

  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const one = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const two = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'secret-client' })
  const tab = (await until(() => rig.tab(one.id))).id
  await until(() => rig.tab(two.id))
  await rig.rpc('wsSet', { id: two.id, private: true })
  const from = { ws: one.id, tab }
  assert.match(JSON.stringify(await rig.rpc('state', { from })), /secret-client/, 'not recording: there')
  await rig.rpc('settingsSet', { recording: true })
  const theirs = await rig.rpc('state', { from })
  assert.doesNotMatch(JSON.stringify(theirs), /secret-client/)
  assert.ok(theirs.workspaces.some((w: any) => w.id === one.id) && !theirs.tabs.some((x: any) => x.workspace === two.id))
  assert.match(JSON.stringify(await rig.rpc('state')), /secret-client/, 'yours: all of it (the window veils its rows)')
  // its kept turns neither (their prompts, their diffs); its own workspace's are its to read, all of them yours
  await assert.rejects(rig.rpc('turnList', { ws: two.id, from }), /no workspace/)
  await assert.rejects(rig.rpc('turnDiff', { ws: two.id, from }), /no workspace/)
  // nor its diff, by its id or by a prefix of it (findWs takes one)
  await assert.rejects(rig.rpc('diff', { ws: two.id, from }), /no workspace/)
  await assert.rejects(rig.rpc('diff', { ws: two.id.slice(0, -2), from }), /no workspace/)
  assert.deepEqual(await rig.rpc('turnList', { ws: one.id, from }), [])
  assert.deepEqual(await rig.rpc('turnList', { ws: two.id }), [])
})

test("S7: Recording mode: a private workspace's events (its turns, its output) reach your window, not an agent's or a phone's socket", async t => {
  const v = { settings: { recording: true }, projects: [{ id: 'p' }, { id: 'q', private: true }], workspaces: [{ id: 'a', project: 'p' }, { id: 'b', project: 'p', private: true }, { id: 'c', project: 'q' }], tabs: [{ id: 't1', workspace: 'a' }, { id: 't2', workspace: 'b' }, { id: 't3', workspace: 'c' }] }
  const hid = (m: object) => isHiddenEvent(m, v)
  assert.deepEqual([hid({ ev: 'turn', ws: 'b', tab: 't2' }), hid({ ev: 'data', tab: 't3' }), hid({ ev: 'notice', tab: 't1', to: { ws: 'b' } }), hid({ ev: 'toolAsk', ws: 'c' }), hid({ ev: 'flow', project: 'q' }), hid({ ev: 'flow', kind: 'paused', wf: { id: 'w', project: 'q' } }), hid({ ev: 'scheduled', project: 'q', state: 'failed' })], [true, true, true, true, true, true, true])
  assert.deepEqual([hid({ ev: 'turn', ws: 'a', tab: 't1' }), hid({ ev: 'remote', text: 'x' }), hid({ ev: 'state', ws: 'b' }), isHiddenEvent({ ev: 'turn', ws: 'b' }, { ...v, settings: {} })], [false, false, false, false], "a public one's, one of none, the state (recorded()'s), not recording")

  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const one = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const two = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'secret-client' })
  await until(() => rig.tab(one.id))
  const hidden = (await until(() => rig.tab(two.id))).id
  await rig.rpc('wsSet', { id: two.id, private: true })
  await rig.rpc('settingsSet', { recording: true, remoteMail: 'me@x.dev' })
  // a phone (remote access's page): as an agent's socket in Recording mode; your window: all of it
  const { port } = rig.info()
  symlinkSync(join(import.meta.dirname, 'cloudflared'), join(rig.home, 'bin/cloudflared'))
  const on = await rig.rpc('remoteStart', { hours: 1 })
  const url = `https://fake-${port}.trycloudflare.com`
  const tok = (await fetch(`http://127.0.0.1:${port}/pin`, { method: 'POST', headers: { origin: url }, body: JSON.stringify({ token: tokenOf(on.link) }) }).then(r => r.json())).token
  const phone = await connect(rig, url, tok, true)
  t.after(() => phone.ws.close())
  const app = await connect(rig)
  await rig.rpc('send', { target: two.id, text: 'the private task' })
  await assert.rejects(rig.rpc('noticeShow', { text: 'Ready for review', to: two.id }), /Recording mode hides that workspace/) // a notice about it: none at all
  await rig.rpc('send', { target: one.id, text: 'the public task' })
  await rig.rpc('noticeShow', { text: 'One is ready', to: one.id })
  const ofTwo = (e: any) => e.tab === hidden || e.ws === two.id || e.to?.ws === two.id
  await until(() => app.events.some(e => e.ev === 'turn' && e.kind === 'done' && ofTwo(e)), "your window: the private one's turn")
  await until(() => phone.events.some(e => e.ev === 'turn' && e.kind === 'done' && e.ws === one.id) && phone.events.some(e => e.ev === 'notice' && e.to?.ws === one.id), "the phone: the public one's")
  assert.deepEqual(phone.events.filter(e => e.ev !== 'state' && ofTwo(e)), [], "the phone: none of the private one's events")
  assert.doesNotMatch(JSON.stringify(phone.events.filter(e => e.ev === 'state')), /secret-client|the private task/, 'nor in its states')
})

test('U7: Clone a repository: a local repo or a URL into a folder, added as a project; no program-running transport; not an agent. New project too', async t => {
  const rig = await world(t)
  const bare = join(rig.home, 'shop.git')
  execFileSync('git', ['clone', '-q', '--bare', rig.repo, bare])
  const app = await connect(rig)
  const p = await rig.rpc('projectClone', { url: bare, into: join(rig.home, 'code') })
  await seen(app, e => e.ev === 'cloneProgress' && /Cloning into|done/.test(e.line), "git's progress, to the window")
  assert.equal(p.path.endsWith('/code/shop'), true)
  assert.equal(p.git, true)
  assert.ok(existsSync(join(p.path, '.git')))
  assert.ok((await rig.rpc('state')).projects.some((x: { id: string }) => x.id === p.id))
  await assert.rejects(rig.rpc('projectClone', { url: bare, into: join(rig.home, 'code') }), /is already there/)
  for (const url of ['ext::sh -c id', '--upload-pack=id x', 'file:///etc', '-x/y', 'http://plain.example/x.git', ''])
    await assert.rejects(rig.rpc('projectClone', { url, into: join(rig.home, 'no') }), /what to clone/, url)
  await assert.rejects(rig.rpc('projectClone', { url: join(rig.home, 'none.git'), into: join(rig.home, 'no') }), /what to clone/)
  assert.equal(existsSync(join(rig.home, 'no')), false)
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const tab = await rig.tab(ws.id)
  await assert.rejects(rig.rpc('projectClone', { url: bare, into: join(rig.home, 'two'), from: { ws: ws.id, tab: tab.id } }), /clone a repository/)

  // #10: New project: a folder with git and a first commit, added; an empty one of yours taken, one with files refused
  const np = await rig.rpc('projectNew', { name: 'idea', into: join(rig.home, 'code') })
  assert.ok(np.path.endsWith('/code/idea') && np.git)
  assert.equal(execFileSync('git', ['log', '--format=%s'], { cwd: np.path, encoding: 'utf8' }).trim(), 'First commit')
  assert.equal(readFileSync(join(np.path, 'README.md'), 'utf8'), '# idea\n')
  mkdirSync(join(rig.home, 'code/empty'))
  writeFileSync(join(rig.home, 'code/empty/.DS_Store'), '') // Finder's: still an empty folder
  assert.equal((await rig.rpc('projectAdd', { path: join(rig.home, 'code/empty') })).git, false, 'added before as a plain folder')
  const made = await rig.rpc('projectNew', { name: 'empty', into: join(rig.home, 'code') })
  assert.ok(made.git, 'a git project now')
  assert.equal((await rig.rpc('state')).projects.find((x: { id: string }) => x.id === made.id).git, true, 'in the view too')
  assert.equal(execFileSync('git', ['ls-files'], { cwd: join(rig.home, 'code/empty'), encoding: 'utf8' }), 'README.md\n')
  assert.equal((await rig.rpc('projectNew', { name: 'rel', into: 'code' })).path, realpathSync(join(rig.home, 'code/rel')), 'a relative Into: under your home')
  // U371: inside another repository, said (a folder not made yet, one it ignores); outside one, nothing; made all the same
  assert.deepEqual(await rig.rpc('projectNewIn', { name: 'sub', into: join(rig.home, 'code') }), {})
  assert.deepEqual(await rig.rpc('projectNewIn', { name: 'sub', into: join(np.path, 'deep/er') }), { repo: 'idea', ignored: false })
  writeFileSync(join(np.path, '.gitignore'), 'tmp/\n')
  assert.deepEqual(await rig.rpc('projectNewIn', { name: 'sub', into: join(np.path, 'tmp') }), { repo: 'idea', ignored: true })
  assert.ok((await rig.rpc('projectNew', { name: 'sub', into: join(np.path, 'tmp') })).path.endsWith('/idea/tmp/sub'))
  await assert.rejects(rig.rpc('projectNewIn', { name: 'sub', from: { ws: ws.id, tab: tab.id } }), /read this Mac's folders/)
  await assert.rejects(rig.rpc('projectNew', { name: 'shop', into: join(rig.home, 'code') }), /already there with files in it/)
  for (const name of ['', '.x', '-x', 'a/b', '../up']) await assert.rejects(rig.rpc('projectNew', { name, into: join(rig.home, 'code') }), /a folder name/, name)
  await assert.rejects(rig.rpc('projectNew', { name: 'two', into: join(rig.home, 'code'), from: { ws: ws.id, tab: tab.id } }), /make a new project/)
})

test("S3: the view's secrets are your window's alone: the CLI's and an agent's state, and remote access's link, are masked; masks sent back change nothing", async t => {
  const rig = await world(t)
  await rig.rpc('settingsSet', { env: { API_KEY: 'fake-secret' }, webhook: { url: 'https://api.telegram.example/botfake-secret/sendMessage', format: 'json' }, presets: [{ name: 'mine', agent: 'claude', env: { TOKEN: 'fake-secret' } }] })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const tab = (await until(() => rig.tab(ws.id))).id
  await rig.rpc('projectSet', { id: p.id, config: { env: { PROJ: 'fake-secret' } } }) // a project's env too
  // /rpc's state (the CLI, MCP, an agent's laki ls --json): names and hosts, no values
  for (const from of [undefined, { ws: ws.id, tab }]) {
    const v = await rig.rpc('state', { from })
    assert.ok(!JSON.stringify(v).includes('fake-secret'), 'no secret in the view')
    assert.deepEqual([v.settings.env, v.settings.webhook.url, v.settings.presets[0].env], [{ API_KEY: '•••' }, 'https://api.telegram.example/•••', { TOKEN: '•••' }])
  }
  // your own window's: as they are
  const app = await connect(rig)
  const mine = (await until(() => app.events.findLast(m => m.ev === 'state'), 'its first state')).view as View
  assert.equal(mine.settings.env?.API_KEY, 'fake-secret')
  assert.match(mine.settings.webhook?.url ?? '', /botfake-secret/)
  // a masked view's Settings saving every key: the real ones stay
  const seen = (await rig.rpc('state')).settings
  await rig.rpc('settingsSet', { env: seen.env, webhook: seen.webhook, presets: seen.presets, agent: 'codex' })
  const kept = (await until(() => app.events.findLast(m => m.ev === 'state' && (m.view as View).settings.agent === 'codex'), 'saved')).view as View
  assert.deepEqual([kept.settings.env, kept.settings.presets?.[0].env], [{ API_KEY: 'fake-secret' }, { TOKEN: 'fake-secret' }])
  const proj = (await rig.rpc('state')).projects[0]
  assert.deepEqual(proj.config.env, { PROJ: '•••' })
  await rig.rpc('projectSet', { id: p.id, config: proj.config })
  assert.deepEqual((await rig.rpc('stateOwn')).projects[0].config.env, { PROJ: 'fake-secret' })
  // what settingsSet answers with: whole to you, masked to an agent
  assert.deepEqual((await rig.rpc('settingsSet', { from: { ws: ws.id, tab } })).env, { API_KEY: '•••' })
  assert.deepEqual((await rig.rpc('settingsSet', {})).env, { API_KEY: 'fake-secret' })
  // the whole view: stateOwn, never an agent's
  await assert.rejects(rig.rpc('stateOwn', { from: { ws: ws.id, tab } }), /an agent can't read the view's secrets/)
  assert.equal((await rig.rpc('stateOwn')).remote, undefined)
})

// WHO refusals: the first per method and port in daemon.log, the repeats one count line a minute (LAKI_WHO_LOG_MS)
test("a call refused as couldn't tell who's calling three times: one line, then one count line after the tick", async t => {
  const rig = await fresh(t, { env: { LAKI_WHO_LOG_MS: '2000' } }) // room for three calls, each an lsof and a ps of its own: a tick between two of them on a busy Mac makes two count lines
  const { port, token } = rig.info()
  const node = [process.execPath, '--experimental-strip-types', '--no-warnings']
  const post = `fetch('http://127.0.0.1:${port}/rpc', { method: 'POST', headers: { authorization: 'Bearer ${token}' }, body: ${JSON.stringify(JSON.stringify({ method: 'settingsSet', params: { nextPrompt: true } }))} }).then(r => r.json())`
  // one connection (fetch keeps it), detached: no terminal, in no tab
  const said = await new Promise<string>(ok => {
    const c = spawn(node[0], [...node.slice(1), '-e', `(async () => { const r = []; for (let i = 0; i < 3; i++) r.push((await ${post}).error); console.log(JSON.stringify(r)) })()`], { env: { ...rig.env }, detached: true, stdio: ['ignore', 'pipe', 'ignore'] })
    let out = ''
    c.stdout.on('data', d => (out += d))
    c.on('exit', () => ok(out))
  })
  assert.deepEqual(JSON.parse(said), Array(3).fill("couldn't tell who's calling: try again"), 'what the caller gets is the same')
  await until(() => rig.out.includes('more in the last minute'), 'the count line')
  const lines = rig.out.split('\n').filter(l => l.includes('settingsSet refused'))
  assert.equal(lines.length, 2, lines.join('\n'))
  assert.match(lines[0], /settingsSet refused: couldn't tell who's calling: try again \(port \d+\)$/)
  assert.match(lines[1], /settingsSet refused: 2 more in the last minute \(couldn't tell who's calling\)$/)
  await sleep(2500) // a tick with nothing more to count: no line
  assert.equal(rig.out.split('\n').filter(l => l.includes('settingsSet refused')).length, 2)
})

// S1: daemon.json's token says nothing of who calls: a process in no tab is you only with a terminal of its own (yours),
// else (an agent's setsid and double fork out of its tab) it's refused; the app's own token is you, from anywhere
test("S1: a detached process with daemon.json's token is refused what's yours; the CLI from a terminal and the app's window aren't", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, kind: 'local', name: 'one' })
  const tab = (await rig.rpc('tabNew', { ws: ws.id, kind: 'shell' })).id
  const { port, token } = rig.info()
  const cli = fileURLToPath(new URL('../src/cli/main.ts', import.meta.url))
  const node = [process.execPath, '--experimental-strip-types', '--no-warnings']
  const env = { ...rig.env } // no LAKI_APP_TOKEN: daemon.json's
  // setsid (detached): no terminal, its parent in no tab, not the daemon's
  const loose = (code: string) =>
    new Promise<string>(ok => {
      const c = spawn(node[0], [...node.slice(1), '-e', code], { env, detached: true, stdio: ['ignore', 'pipe', 'ignore'] })
      let out = ''
      c.stdout.on('data', d => (out += d))
      c.on('exit', () => ok(out))
    })
  const post = (method: string, params: object) => `fetch('http://127.0.0.1:${port}/rpc', { method: 'POST', headers: { authorization: 'Bearer ${token}' }, body: ${JSON.stringify(JSON.stringify({ method, params }))} }).then(r => r.json())`
  const calls = { tabNew: { ws: ws.id, cmd: 'touch pwned' }, settingsSet: { nextPrompt: true }, answer: { tab, n: 1 }, prAct: { ws: ws.id, act: 'merge' }, wsSet: { id: ws.id, name: 'taken' } }
  const said = JSON.parse(await loose(`Promise.all([${Object.entries(calls).map(([m, x]) => post(m, x)).join(', ')}, ${post('ping', {})}, ${post('appPair', {})}]).then(r => console.log(JSON.stringify(r)))`))
  for (const [i, m] of Object.keys(calls).entries()) assert.equal(said[i].error, "couldn't tell who's calling: try again", m)
  assert.equal(said[5].result, 'pong', 'what asks no one who: still answered')
  assert.match(said[6].error, /only Laki's app gets its token/)
  assert.ok(!existsSync(join(ws.path, 'pwned')))
  assert.equal((await rig.rpc('state')).settings.nextPrompt, undefined)
  // the CLI from a terminal of yours (script gives it one): you, once you allowed that terminal in the window
  const app = await connect(rig)
  const sh = pty([...node, cli, 'rename', ws.id, 'by-you'], env)
  const term = spawn(sh.file, sh.args, { env: sh.env, stdio: 'ignore' })
  const ask: any = await seen(app, (e: any) => e.ev === 'termAsk', 'the terminal asked about')
  await app.call('termAnswer', { req: ask.req, allow: true })
  await new Promise(ok => term.on('exit', ok))
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).name, 'by-you')
  // the same command detached: refused
  const d = await loose(`require('node:child_process').execFile(${JSON.stringify(node[0])}, ${JSON.stringify([...node.slice(1), cli, 'rename', ws.id, 'by-it'])}, (e, o, er) => console.log(er))`)
  assert.match(d, /couldn't tell who's calling/)
  // the app's window (its token, from main's conn): yours, no terminal needed
  await app.call('settingsSet', { nextPrompt: true })
  await app.call('wsSet', { id: ws.id, name: 'from-the-app' })
  assert.equal((await rig.rpc('state')).settings.nextPrompt, true)
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).name, 'from-the-app')
  app.close()
})

// S1, S12: the window's stream (/ws) with daemon.json's token: a process in no tab and no terminal (setsid) is closed
// 4401 and an agent tab's 4403, neither sent a state or an event; the app's window and a terminal of yours connect
test("S1: /ws with daemon.json's token: a detached process 4401, an agent tab's 4403, nothing sent; the app's window and your terminal connect", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  await until(async () => (await rig.screen(`${ws.id}/${tab.id}`)).includes('> '), 'its prompt')
  const { port, token } = rig.info()
  const js = join(rig.home, 'ws.js') // its close code and how many messages it got, into argv[2]'s file
  writeFileSync(js, `const w = new WebSocket('ws://127.0.0.1:${port}/ws'); w.onopen = () => w.send(JSON.stringify({ auth: '${token}' })); let n = 0; const end = code => (require('node:fs').writeFileSync(process.argv[2], JSON.stringify({ code, n })), process.exit(0)); w.onmessage = () => n++; w.onclose = e => end(e.code); setTimeout(() => end(0), 4000)`)
  const said = (f: string) => until(() => existsSync(f) && readFileSync(f, 'utf8').trim() && JSON.parse(readFileSync(f, 'utf8')), `${f} written`, 60000)
  const detached = join(rig.home, 'detached.json')
  spawn(process.execPath, [js, detached], { env: rig.env, detached: true, stdio: 'ignore' })
  assert.deepEqual(await said(detached), { code: 4401, n: 0 })
  const inTab = join(rig.home, 'in-tab.json')
  await rig.rpc('send', { target: `${ws.id}/${tab.id}`, text: `run ${process.execPath} ${js} ${inTab}` })
  assert.deepEqual(await said(inTab), { code: 4403, n: 0 })
  // a terminal of yours (script gives it one), not allowed yet: held, nothing sent, until you allow it; no window to
  // ask: refused, else asked (another test's window in this shared world: still held as the script ends) (S1; an
  // allowed one: test/terms-allow.test.ts)
  const term = join(rig.home, 'term.json')
  const sh = pty([process.execPath, js, term], rig.env)
  spawn(sh.file, sh.args, { env: sh.env, stdio: 'ignore' })
  const mine = await said(term)
  assert.equal(mine.n, 0, 'nothing sent')
  assert.ok([4403, 0].includes(mine.code), `refused or held: ${mine.code}`)
  const app = await connect(rig)
  await seen(app, (e: any) => e.ev === 'state', "the window's state")
  app.close()
  await until(() => /refused websocket .*an agent's tab/.test(rig.out), 'said in its log')
})

// S5: deny unless allowed: every method of api is classified (main.ts checks it as it loads; this reads its api's names)
test('S5: every api method is in FROM, CALLER or OPEN', () => {
  const s = readFileSync(fileURLToPath(new URL('../src/daemon/main.ts', import.meta.url)), 'utf8')
  const keys = apiKeys() // T14: satisfies Record<string, Handler>; a module's table spread in too
  const [from, caller, open] = [FROM, CALLER, OPEN]
  assert.ok(keys.length > 250, 'the api table read')
  assert.deepEqual(keys.filter(k => !from.has(k) && !caller.has(k) && !open.has(k)), [])
  assert.deepEqual(keys.filter(k => open.has(k) && (from.has(k) || caller.has(k))), [], 'in one class each')
  // the agent gate's own classes (gates.ts): an agent's, the user's, or a branch of agentNo's or boxNo's: once each
  const sets = [AGENT_OK, new Set(Object.keys(AGENT_NO)), AGENT_OWN]
  assert.deepEqual(keys.filter(k => sets.filter(x => x.has(k)).length !== 1), [], 'each in exactly one of AGENT_OK, AGENT_NO, AGENT_OWN')
  assert.deepEqual(sets.flatMap(x => [...x]).filter(k => !keys.includes(k)), [], 'every name listed is a method')
  assert.deepEqual(Object.keys(AGENT_NO).filter(k => !from.has(k) && !caller.has(k)), [], "a refusal reads a from the daemon filled in")
  const g = readFileSync(fileURLToPath(new URL('../src/daemon/rpcGates.ts', import.meta.url)), 'utf8') // E3: agentNo and boxNo moved there
  const gate = g.slice(g.indexOf('function boxNo(')) + s.slice(s.indexOf('const classed'), s.indexOf('const crossOk'))
  assert.deepEqual([...AGENT_OWN].filter(k => !gate.includes(`'${k}'`) && !/^(file|hunk)/.test(k)), [], 'AGENT_OWN: a branch of its own names it')
})

test("S5: what was never classified: Laki AI's key, the CLI, remote access, a test push, Resources, notes and to-dos are yours; PR links and ports its own; removals ask", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const one = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const two = await rig.rpc('wsNew', { project: p.id, kind: 'local', name: 'two' })
  const tab = (await until(() => rig.tab(one.id))).id
  const from = { ws: one.id, tab }
  const note = await rig.rpc('noteNew', { title: 'mine' })
  const no: [string, object][] = [
    ['aiKey', { key: 'fake-secret' }],
    ['aiEndpointKey', { key: 'fake-secret' }],
    ['aiEndpointTest', {}],
    ['settingsSet', { aiEndpoint: { url: 'https://example.com/v1', model: 'm' } }],
    ['cliInstall', {}],
    ['cliRemove', {}],
    ['remoteStop', {}],
    ['webhookTest', { url: 'https://example.com/x' }],
    ['resourceStop', { key: 'ai' }],
    ['flowTest', {}],
    ['noteList', {}],
    ['noteGet', { id: note.id }],
    ['noteFile', { id: note.id, name: 'x' }],
    ['noteNew', {}],
    ['noteSave', { id: note.id, md: 'x' }],
    ['noteUpload', { id: note.id, data: '' }],
    ['todoListGet', {}],
    ['todoListSave', { items: [] }],
    // what nobody had listed (gates.ts): the clock, accounts, skills, the user's chats and review marks
    ['archivedTidy', { now: 9e15 }],
    ['flowTick', { now: 9e15 }],
    ['accountAdd', { agent: 'claude', name: 'x' }],
    ['accountSet', { id: 'x', name: 'y' }],
    ['skillSet', { agent: 'claude', on: false }],
    ['prViewed', { ws: one.id, path: 'a', viewed: true }],
    ['sideState', { tab }],
    ['studioChats', {}],
    ['aiImage', { path: 'x' }],
    ['passkeyPin', { pin: '0000' }],
  ]
  for (const [m, x] of no) await assert.rejects(rig.rpc(m, { ...x, from }), /an agent can't .*: it's the user's \(ask them\)/, m)
  await assert.rejects(rig.rpc('tabSleep', { tab, from }), /only the helper tabs it opened/) // A18: its own helpers only
  for (const m of ['gitLock', 'gitUnlock']) await assert.rejects(rig.rpc(m, { ws: two.id, said: '', from }), /an agent can't/, m) // F280
  for (const m of ['prAttach', 'prDetach', 'prLabel']) await assert.rejects(rig.rpc(m, { ws: two.id, pr: '1', label: 'x', on: true, from }), /its own workspace's PR only/, m)
  await assert.rejects(rig.rpc('portKill', { ws: two.id, port: 1, from }), /its own workspace only/)
  await assert.rejects(rig.rpc('shipBody', { ws: two.id, from }), /its own workspace's PR description only/)
  // removals: asked in the app (none open here: refused)
  await assert.rejects(rig.rpc('noteRm', { id: note.id, from }), /says yes in Laki's window, and it isn't open/)
  await assert.rejects(rig.rpc('planRm', { project: p.id, kind: 'spec', slug: 'nope', from }), /isn't open/)
  await assert.rejects(rig.rpc('widgetRm', { id: 'nope', from }), /isn't open/)
  assert.equal((await rig.rpc('noteGet', { id: note.id })).title, 'mine', 'yours: kept')
  // a sandboxed agent: no Terminals workspace either
  const boxed = await rig.rpc('tabNew', { ws: one.id, preset: 'claude', sandbox: true, perm: '' })
  await assert.rejects(rig.rpc('quickNew', { kind: 'shells', from: { ws: one.id, tab: boxed.id } }), /a sandboxed agent can't open a terminal/)
  // yours: a test push never to your network's addresses; the rest as before
  await assert.rejects(rig.rpc('webhookTest', { url: 'https://192.168.1.2/hook' }), /on the internet/)
  await rig.rpc('noteRm', { id: note.id })
  await assert.rejects(rig.rpc('noteGet', { id: note.id }))
})

// S7: a page an agent wrote runs nowhere outside Laki's viewer (no browser either), and its Expose to the world asks you
// unless the project says who gets in, which then holds for every caller
test("S7: an agent's file in a browser is refused; its tunnel asks (a no leaves none); a project's expose holds for everyone", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const tab = (await until(() => rig.tab(ws.id))).id
  const from = { ws: ws.id, tab }
  await rig.rpc('fileNew', { ws: ws.id, path: 'page.html', from })
  for (const app of ['chrome', 'safari', 'default']) await assert.rejects(rig.rpc('openIn', { ws: ws.id, app, file: 'page.html', from }), /an agent can't open a file (in a browser|with its default app)/, app)
  await rig.rpc('openIn', { ws: ws.id, app: 'chrome', file: 'page.html' }) // yours
  symlinkSync(join(import.meta.dirname, 'cloudflared'), join(rig.home, 'bin/cloudflared'))
  // no window: refused; asked: a no, no tunnel
  await assert.rejects(rig.rpc('tunnelStart', { ws: ws.id, port: 5173, hours: 0, from }), /says yes in Laki's window, and it isn't open/)
  const app = await connect(rig)
  const going = rig.rpc('tunnelStart', { ws: ws.id, port: 5173, hours: 0, from }).then(() => '', e => String(e.message))
  const ask = await seen(app, m => m.ev === 'toolAsk' && m.cross === 'expose', 'asked in the app')
  assert.equal(ask.target, 'Expose localhost:5173 to the world?')
  assert.match(ask.text, /Anyone with the link, until you stop it/)
  await rig.rpc('widgetToolAnswer', { req: ask.req, allow: 'deny' })
  assert.match(await going, /the user said no/)
  assert.deepEqual((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).tunnels ?? [], [])
  // the project's expose: no ask, and only those, for you too
  await rig.rpc('projectSet', { id: p.id, config: { expose: 'me@x.dev, team.dev' } })
  await assert.rejects(rig.rpc('tunnelStart', { ws: ws.id, port: 5173 }), /lets in only me@x\.dev, \*@team\.dev \(its expose\), not anyone with the link/)
  await assert.rejects(rig.rpc('tunnelStart', { ws: ws.id, port: 5173, mails: ['you@y.dev'], from }), /not you@y\.dev/)
  const tn = await rig.rpc('tunnelStart', { ws: ws.id, port: 5173, mails: ['bob@team.dev'], from })
  assert.deepEqual(tn.mails, ['bob@team.dev'])
  assert.ok(!app.events.some(m => m.ev === 'toolAsk' && m.cross === 'expose' && m.req !== ask.req), 'not asked')
  await rig.rpc('tunnelStop', { ws: ws.id, port: 5173 })
  app.close()
})

// F14: a project's auto-answer rules are the user's: an agent can't add or change one; a matching ask is answered Allow
// as the user's click would (counted on the rule, said on the tab), a near miss and a risky command stay asked
test("F14: an agent can't add an auto-answer rule; a matching ask is answered, a near miss and the deny list aren't", async t => {
  const rig = await fresh(t, { env: { LAKI_ANSWER_HOLD_MS: '200' } }) // each answer holds its tab 0.2 s, not 1: the loop answers again soon
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const tab = await until(() => rig.tab(ws.id))
  await until(async () => /> $/m.test(await rig.screen(tab.id)), 'claude up')
  const from = { ws: ws.id, tab: tab.id }
  await assert.rejects(rig.rpc('projectSet', { id: p.id, allow: [{ tool: 'Bash', pattern: 'npm test' }], from }), /an agent can't change a project's auto-answer rules/)
  await assert.rejects(rig.rpc('projectSet', { id: p.id, allow: [{ tool: 'Bash', pattern: 'rm -rf build' }] }), /not a rule Laki takes/)
  await rig.rpc('projectSet', { id: p.id, allow: [{ tool: 'Bash', pattern: 'npm test' }, { tool: 'Bash', pattern: 'git' }] })
  const now = async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)
  // npm test: answered with Yes, no one asked
  await rig.rpc('send', { target: tab.id, text: 'perm bash :: npm test -- --watch' })
  await until(async () => /picked: Yes\b/.test(await rig.screen(tab.id)), 'answered Yes by the rule', 15000)
  const after = await until(async () => (t => t.allowed?.length && t)(await now()), 'the tab says so')
  assert.deepEqual(after.allowed.map((a: any) => [a.tool, a.what, a.rule]), [['Bash', 'npm test -- --watch', 'Bash: npm test']])
  assert.equal((await rig.rpc('state')).projects.find((x: any) => x.id === p.id).allow[0].hits, 1)
  // a near miss and a risky command under a matching rule (git …): asked as ever
  for (const cmd of ['npm testx', 'git push --force origin main']) {
    await rig.rpc('send', { target: tab.id, text: `perm bash :: ${cmd}` })
    await until(async () => (t => t.status === 'waiting' && t.ask?.what === cmd)(await now()), `${cmd} asked`)
    await sleep(450) // a matching rule answers within 0.2 s of its menu (autoAllow): none does
    assert.equal((await now()).status, 'waiting', cmd)
    await rig.rpc('answer', { tab: tab.id, pick: 'last' })
    await until(async () => (await now()).status !== 'waiting', 'answered No')
  }
  assert.equal((await now()).allowed.length, 1)
})

test("What its agents did: an agent's wsNew and a refused merge are logged with names and ids only; the log is yours; the newest 500 kept", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const one = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const tab = (await until(() => rig.tab(one.id))).id
  const from = { ws: one.id, tab }
  const made = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'helper', prompt: 'PROMPT-WORDS-NOT-LOGGED', from })
  await assert.rejects(rig.rpc('prAct', { ws: one.id, act: 'merge', from }), /an agent can't merge a PR as you/)
  await rig.rpc('screen', { target: tab, from }) // a read: not listed
  await rig.rpc('wsSet', { id: one.id, color: 'red' }) // yours: not listed
  let l = await rig.rpc('agentLog', { ws: one.id })
  assert.deepEqual(l.map((e: any) => [e.method, e.tab, e.ws, e.refused ?? 'ok']), [
    ['prAct', tab, one.id, "an agent can't merge a PR as you (turn on Merge when green yourself): it's the user's (ask them)"],
    ['wsNew', tab, one.id, 'ok'],
  ])
  assert.equal(l[0].what, `ws ${one.id}, act merge`)
  assert.equal(l[1].what, `project ${p.id}, preset claude, name helper`)
  assert.equal(JSON.stringify(l).includes('PROMPT-WORDS'), false, "a prompt's text isn't in it")
  assert.equal(readFileSync(join(rig.data, 'agent-log', `${one.id}.jsonl`), 'utf8').includes('PROMPT-WORDS'), false)
  assert.deepEqual(await rig.rpc('agentLog', { ws: made.id }), [])
  // the user's to read: an agent's own call is refused, and that's logged too
  await assert.rejects(rig.rpc('agentLog', { ws: one.id, from }), /an agent can't read what agents did/)
  const cli = await rig.cli('agent', 'log', 'one')
  assert.equal(cli.code, 0, cli.err)
  assert.match(cli.out, /prAct \(ws .*, act merge\) {2}refused: an agent can't merge/)
  // the newest 500, in memory and on disk, across a restart
  for (let i = 0; i < 520; i++) await rig.rpc('tabMode', { tab, mode: 'plan', from }).catch(() => {})
  l = await rig.rpc('agentLog', { ws: one.id })
  assert.equal(l.length, 500)
  assert.ok(readFileSync(join(rig.data, 'agent-log', `${one.id}.jsonl`), 'utf8').trim().split('\n').length <= 600)
  await rig.stop()
  await rig.start()
  assert.equal((await rig.rpc('agentLog', { ws: one.id })).length, 500)
  // gone with the workspace
  await rig.rpc('wsRm', { id: one.id })
  assert.equal(existsSync(join(rig.data, 'agent-log', `${one.id}.jsonl`)), false)
})

// F15: Always ask for holds a matching ask from a rule (its card says why); five Allows of one kind in a row suggest a
// rule once, a Deny or a failed Done check starts over, a risky command never; the globs and the pick are the user's
test("F15: an always-ask glob beats a rule; five allows suggest one rule; a deny or a failed check starts over; never a risky one; never an agent's", async t => {
  const rig = await fresh(t, { env: { LAKI_ANSWER_HOLD_MS: '200' } }) // an answer holds its tab 0.2 s, not 1
  const app = await connect(rig)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const tab = await until(() => rig.tab(ws.id))
  await until(async () => /> $/m.test(await rig.screen(tab.id)), 'claude up')
  const from = { ws: ws.id, tab: tab.id }
  const now = async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)
  await assert.rejects(rig.rpc('projectSet', { id: p.id, alwaysAsk: ['x/**'], from }), /an agent can't change what a project always asks for/)
  await rig.rpc('projectSet', { id: p.id, allow: [{ tool: 'Bash', pattern: 'npm test' }], alwaysAsk: ['**/migrations/**'] })
  const ask = async (cmd: string, pick: 'first' | 'last') => {
    await rig.rpc('send', { target: tab.id, text: `perm bash :: ${cmd}` })
    await until(async () => (x => x.status === 'waiting' && x.ask?.what === cmd && x.ask.options.length > 0)(await now()), `${cmd} asked`)
    await until(() => rig.rpc('answer', { tab: tab.id, pick }).then(() => true, (e: Error) => (/being answered/.test(e.message) ? false : Promise.reject(e))), 'answered')
    await until(async () => (await now()).status !== 'waiting', `${cmd} over`)
  }
  // a rule's command naming a held path: asked, and its card says why
  await rig.rpc('send', { target: tab.id, text: 'perm bash :: npm test db/migrations/001.sql' })
  const held = await until(async () => (x => x.status === 'waiting' && x)(await now()), 'asked')
  assert.equal(held.held, '**/migrations/**')
  await sleep(450) // a matching rule answers within 0.2 s of its menu (autoAllow): none does
  assert.equal((await now()).status, 'waiting')
  await rig.rpc('answer', { tab: tab.id, pick: 'last' })
  await until(async () => (await now()).status !== 'waiting', 'answered No')
  assert.equal((await now()).allowed, undefined, 'no rule answered it')
  const notices = () => app.events.filter((e: any) => e.ev === 'notice')
  // four allows, a deny, four more: none; a risky one five times: none
  for (let i = 0; i < 4; i++) await ask('npm run lint', 'first')
  await ask('npm run lint', 'last')
  for (let i = 0; i < 4; i++) await ask('npm run lint', 'first')
  for (let i = 0; i < 5; i++) await ask('rm -rf build', 'first')
  assert.equal(notices().length, 0)
  // a failed Done check starts it over: one more allow is the first again
  await rig.rpc('projectSet', { id: p.id, config: { test: 'exit 1', check: { steps: ['test'] } } })
  await rig.rpc('send', { target: tab.id, text: 'run echo hi > a.txt' }) // a turn that changed a file is checked
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id)?.check?.status === 'failed', 'the check fails')
  await rig.rpc('projectSet', { id: p.id, config: {} })
  await until(async () => (await now()).status === 'idle', 'its sent-back turn over')
  for (let i = 0; i < 4; i++) await ask('npm run lint', 'first')
  assert.equal(notices().length, 0)
  await ask('npm run lint', 'first')
  const n = await seen(app, (e: any) => e.ev === 'notice', 'the suggestion')
  assert.match(n.text, /You allowed npm run 5 times here: make it a rule\?/)
  assert.deepEqual(n.choices, ['Make it a rule', 'No', "Don't suggest again"])
  // the pick is the user's: an agent's is refused; the user's adds the rule, and the next one is answered by it
  await assert.rejects(rig.rpc('alertAnswer', { id: n.id, choice: 'Make it a rule', from }), /an agent can't answer the user's alert/)
  await rig.rpc('alertAnswer', { id: n.id, choice: 'Make it a rule' })
  await until(async () => (await rig.rpc('state')).projects.find((x: any) => x.id === p.id).allow.some((r: any) => r.tool === 'Bash' && r.pattern === 'npm run'), 'the rule')
  await rig.rpc('send', { target: tab.id, text: 'perm bash :: npm run build' })
  await until(async () => (await now()).allowed?.some((a: any) => a.what === 'npm run build'), 'answered by the new rule', 15000)
  assert.equal(notices().length, 1)
  assert.match(rig.out, /rule suggestion \S+: Bash npm run: Make it a rule/)
  app.close()
})

test("a project's MCP servers are the user's: an agent can't add one; the view shows their env masked", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const one = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const from = { ws: one.id, tab: (await until(() => rig.tab(one.id))).id }
  const mcp = [{ name: 'docs', command: 'npx', env: { DOCS_TOKEN: 'fake-secret' } }]
  await assert.rejects(rig.rpc('projectSet', { id: p.id, config: { mcp }, from }), /an agent can't change a project's scripts, env and settings/)
  await rig.rpc('projectSet', { id: p.id, config: { mcp } })
  const shown = (await rig.rpc('state')).projects.find((x: any) => x.id === p.id).config.mcp
  assert.deepEqual(shown, [{ name: 'docs', command: 'npx', env: { DOCS_TOKEN: '•••' } }])
  await rig.rpc('projectSet', { id: p.id, config: { mcp: shown } }) // sent back as the view had it: the value kept
  const sees = await rig.rpc('agentContext', { agent: 'claude', project: p.id })
  assert.deepEqual(sees.servers.filter((s: any) => s.scope === 'laki').map((s: any) => [s.name, s.command, s.env]), [['docs', 'npx', ['DOCS_TOKEN']]]) // What it sees: names only
})

// a window of another Laki than the daemon's (a build opened over the installed one's daemon): its refusal says so and
// what to do, still with "who's calling" (App's Restart reads it), and daemon.log has it once
test("another Laki's window: refused with which Laki is which, said once in the log", { skip: process.platform !== 'darwin' && 'macOS bundles' }, async t => {
  const rig = await world(t)
  const { port, token } = rig.info()
  const other = join(rig.home, 'Other', 'Laki.app')
  mkdirSync(join(other, 'Contents', 'MacOS'), { recursive: true })
  mkdirSync(join(other, 'Contents', 'Resources', 'app', 'out', 'main'), { recursive: true })
  writeFileSync(join(other, 'Contents', 'Resources', 'app', 'out', 'main', 'daemon.js'), '')
  const bin = join(other, 'Contents', 'MacOS', 'Laki')
  copyFileSync(process.execPath, bin, constants.COPYFILE_FICLONE) // its process: that bundle's binary
  const post = `fetch('http://127.0.0.1:${port}/rpc', { method: 'POST', headers: { authorization: 'Bearer ${token}' }, body: ${JSON.stringify(JSON.stringify({ method: 'settingsSet', params: { nextPrompt: true } }))} }).then(r => r.json()).then(r => console.log(r.error))`
  const call = () =>
    new Promise<string>(ok => {
      const c = spawn(bin, ['-e', post], { env: { ...rig.env }, detached: true, stdio: ['ignore', 'pipe', 'ignore'] })
      let out = ''
      c.stdout.on('data', d => (out += d))
      c.on('exit', () => ok(out.trim()))
    })
  const said = await call()
  assert.match(said, /^couldn't tell who's calling: this window is another Laki \(.*Other\/Laki\.app\) than the one Laki's daemon runs from/)
  assert.match(said, /Restart the daemon from this window/)
  await call()
  await until(() => rig.out.includes('settingsSet refused: couldn\'t tell who\'s calling: this window is another Laki'), 'in the log')
  assert.equal(rig.out.split('this window is another Laki').length - 1, 1, 'said once')
  assert.equal((await rig.rpc('state')).settings.nextPrompt, undefined)
})

// what any agent could stop or change for any workspace (OPEN once): its own workspace's share, tunnel and an extension's
// Always there only; another workspace's run, an extension's log and the spec editor's save ask the user (rmAsk)
test("an agent stops its own workspace's share and tunnel, takes back its own Always; another's run, an extension's log and a spec's save ask; you: any", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { workflows: true, specs: true })
  const one = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const two = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'two' })
  const tab = (await until(() => rig.tab(one.id))).id
  const tab2 = (await until(() => rig.tab(two.id))).id
  const from = { ws: one.id, tab }
  await assert.rejects(rig.rpc('shareStop', { tab: tab2, from }), /stop sharing its own workspace's tabs only/)
  await rig.rpc('shareStop', { tab, from })
  await rig.rpc('shareStop', { tab: tab2 })
  await assert.rejects(rig.rpc('tunnelStop', { ws: two.id, port: 5173, from }), /stop its own workspace's tunnels only/)
  await rig.rpc('tunnelStop', { ws: one.id, port: 5173, from })
  await rig.rpc('tunnelStop', { ws: two.id, port: 5173 })
  await assert.rejects(rig.rpc('widgetGrantRm', { id: 'links', action: 'open', ws: two.id, from }), /an extension's Always in its own workspace only/)
  await fixtureWidgets(rig)
  await rig.rpc('widgetGrantRm', { id: 'links', action: 'open', ws: one.id, from })
  await rig.rpc('widgetGrantRm', { id: 'links', action: 'open', ws: two.id })
  // asks: no window open here, so refused; yours as before
  await assert.rejects(rig.rpc('widgetLogClear', { id: 'links', from }), /clear the extension links's log the user says yes in Laki's window, and it isn't open/)
  await rig.rpc('widgetLogClear', { id: 'links' })
  const spec = await rig.rpc('planNew', { project: p.id, kind: 'spec', title: 'Mine' })
  const save = { project: p.id, kind: 'spec', slug: spec.slug, title: 'Gone', blocks: [], markdown: 'x' }
  await assert.rejects(rig.rpc('planSave', { ...save, from }), /overwrite the spec mine the user says yes .* isn't open/)
  assert.equal(readFileSync(join(spec.path, 'README.md'), 'utf8'), '# Mine\n\n', 'kept')
  await rig.rpc('planSave', save)
  // runs: its own workspace's as it is, another's asks (a yes stops it), yours any
  await rig.rpc('flowSave', { id: 'hold', text: '# Hold\n\nruns in: worktree · session: new\n\n## start\ninput: task\nnext: gate\n\n## gate\nask: Go on?\n- Yes → done\n- No → done\n\n## done\nend: success\n' })
  const held = async (ws: string) => {
    const r = await rig.rpc('flowStart', { workflow: 'hold', project: p.id, task: 'x', ws })
    return until(async () => (x => x.status === 'waiting' && x)(await rig.rpc('flowGet', { id: r.id })), 'the run waits at its ask')
  }
  const theirs = await held(two.id)
  await assert.rejects(rig.rpc('flowStop', { id: theirs.id, from }), new RegExp(`stop the workflow run ${theirs.id} \\(Hold\\) the user says yes .* isn't open`))
  await assert.rejects(rig.rpc('flowForget', { id: theirs.id, from }), /delete the workflow run .* isn't open/)
  const app = await connect(rig)
  const going = rig.rpc('flowStop', { id: theirs.id, from })
  const ask = await until(() => app.events.find(m => m.ev === 'toolAsk' && m.cross === 'remove'), 'asked in the app')
  assert.match(ask.text, /Its agents stay as they are/)
  await rig.rpc('widgetToolAnswer', { req: ask.req, allow: 'deny' })
  await assert.rejects(going, /the user said no/)
  assert.equal((await rig.rpc('flowGet', { id: theirs.id })).status, 'waiting', 'a no leaves it running')
  app.close()
  const mine = await held(one.id)
  assert.equal((await rig.rpc('flowStop', { id: mine.id, from })).status, 'stopped', 'its own: not asked')
  await rig.rpc('flowForget', { id: mine.id, from })
  assert.equal((await rig.rpc('flowStop', { id: theirs.id })).status, 'stopped', 'yours: any')
  await rig.rpc('flowForget', { id: theirs.id })
})

test("wsRestore: a sandboxed agent's refused; another's asks the user (a worker it started: not); Recording mode's hidden one is none", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const one = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const two = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'two' })
  const from = { ws: one.id, tab: (await until(() => rig.tab(one.id))).id }
  const worker = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'worker', caller: from })
  const boxed = await rig.rpc('tabNew', { ws: one.id, preset: 'claude', sandbox: true, perm: '' })
  for (const w of [two, worker]) await rig.rpc('wsArchive', { id: w.id })
  await assert.rejects(rig.rpc('wsRestore', { id: two.id, from: { ws: one.id, tab: boxed.id } }), /a sandboxed agent can't restore a workspace/)
  await assert.rejects(rig.rpc('wsRestore', { id: two.id, from }), /says yes in Laki's window, and it isn't open/)
  assert.ok(!(await rig.rpc('wsRestore', { id: worker.id, from })).archived, 'its own worker: unasked')
  // Recording mode: a private one is none, in a missing one's words, before any question
  await rig.rpc('wsSet', { id: two.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  await assert.rejects(rig.rpc('wsRestore', { id: two.id, from }), new RegExp(`no workspace ${two.id}`))
  await rig.rpc('settingsSet', { recording: false })
  const app = await connect(rig)
  const going = rig.rpc('wsRestore', { id: two.id, from })
  const ask = await until(() => app.events.find(m => m.ev === 'toolAsk' && m.cross === 'remove'), 'asked in the app')
  assert.match(ask.target, /restore the workspace two/)
  await rig.rpc('widgetToolAnswer', { req: ask.req, allow: 'once' })
  assert.ok(!(await going).archived)
})

// E19: a method anyone may call as it is (who: 'open') is one on purpose: each listed here with why. A new one with who
// 'open' fails until it's placed (two of 0.104.0's holes came in as open reads: progress, S64, and reviewAgentNotes,
// S68); and none of WRITES (what changes what an agent or Laki then acts on) may say read: true
const OPEN_OK: Record<string, string> = {
  accounts: "the accounts' names and limits: no secret, every tab's picker",
  agentCommands: "an agent's / commands: its own files' names",
  agentModels: 'the models each agent knows: public lists',
  agentVersions: 'the installed CLIs and their versions',
  aiHelp: "Laki's guide, by what a question is about",
  aiPermission: "claude -p's permission prompt: its card asks the user in the chat",
  aiQuestion: "the skill's laki_ask: a card for the user, only while an ask works",
  apps: "the editors and terminals on this Mac, for Open in",
  baseBranches: "a project's branches to start from",
  bgGet: "the window's background picture",
  branches: "a project's branch names",
  browse: "the agent browser's page: in Laki's own browser, its own gates (browse.ts)",
  browseDone: "Take over's Done: the browser's own flow",
  cliState: "the CLI's install state",
  clientWho: "a trusted client's own scopes (byClient, set by call())",
  cloudflared: 'whether cloudflared is installed',
  csMachines: "a codespace's machine types",
  detach: "a connection's own view",
  doctor: "laki doctor's checks",
  failDismiss: "the Reader's Dismiss of a failure line: a mark in the view",
  flowFixtures: "a workflow's fixtures (its file's)",
  flowGet: 'a run as the view shows it',
  flowHistory: "a workflow's saved versions",
  flowList: 'the workflows and their stats',
  flowTrash: 'the workflows in the trash',
  flowTrace: "a dry run's trace",
  ghCard: "a GitHub link's card: public facts",
  hook: "an agent's own hook: hookWho checks whose",
  hookList: "the hooks Laki keeps, Settings' list",
  hooksSeen: "each agent's last hook, Settings' line",
  issueList: "a project's issues (gh's)",
  keptList: "the Artifacts kept of deleted workspaces",
  layoutMove: "a window's own split",
  layoutSet: "a window's own split",
  modelStats: 'A19: laki_model_stats, the routing table',
  load: "the Mac's load and memory pressure",
  machineFree: 'free memory and disk: numbers only',
  meme: 'a picture of the day',
  memoryCompactLog: "the memory compactor's log lines",
  memoryRm: "a learned memory line: projectMemory's own checks (the user's lines are refused)",
  ping: 'a connection alive',
  prLabels: "a repo's labels",
  prList: "a project's open PRs",
  prRefresh: 'scans the PRs now: nothing changes but the view',
  projectFile: "a project's .laki.json as read",
  reminderAdd: 'a reminder: a line for the user later',
  reminderRm: 'a reminder: a line for the user later',
  reminderSet: 'a reminder: a line for the user later',
  remoteCheck: "Settings' Check: remote access's address from outside",
  reorder: 'the sidebar order',
  resize: "a terminal's size from a window",
  resources: "the Mac's processes per workspace",
  seen: "a connection's read marks",
  showDone: "a shown window's ✕",
  skills: 'the installed agent skills',
  skillsDid: "which skills this version's start updated",
  skillAudit: "the skills' checks",
  state: 'the view (Recording mode and agents: takesFrom, turnsSeen)',
  storageInfo: "Settings' storage folder size",
  tabFocus: "a window's focused tab",
  tabWake: 'wakes a sleeping tab: what any key does',
  termShells: 'the shells on this Mac',
  timer: 'a timer: a line for the user later',
  todoAdd: "a to-do on the Board: the user's to start (a write: never read)",
  todoRm: 'a to-do off the Board (a write: never read)',
  todoSet: "a to-do on the Board changed: the user's to start (a write: never read)",
  tunnelCheck: 'whether a named tunnel is ready',
  uiDo: "Laki AI's laki_ui: the window shows a page",
  unread: "a connection's unread marks",
  usage: 'the usage meters',
  usageDays: 'the usage ledger by day',
  view: "a connection's own view",
  viewTick: 'the long poll: a number that moves',
  voiceModels: "OpenRouter's speech models: a public list",
  voiceSpend: "Settings' voice minutes and dollars",
  widgetAnnotations: "extensions' notes on diff lines",
  widgetContext: "an extension's page's data",
  widgetEvents: "an extension's event log",
  widgetFiles: "an extension's files, as read",
  widgetFull: "an extension's full view",
  widgetLog: "an extension's log line (laki.log), nothing while its log is off",
  widgetLogs: "an extension's log",
  widgetMock: "the studio's sample data",
  widgetPush: "an extension's push: widgets.ts' own checks",
  widgetReload: 'extensions read again',
  widgetRemix: 'a copy of an extension, yours',
  widgetRender: "an extension's page",
  widgetRuns: "an extension's runs",
  widgetSlug: "the studio's first ask: a new one's id",
  widgetTools: "extensions' tools",
  widgetTrash: 'the extensions in the trash',
  widgetWhat: 'what an extension is',
  worktreeList: "a project's worktrees",
}
const WRITES = new Set(['progress', 'todoAdd', 'todoRm', 'todoSet', 'memoryRm']) // they change what an agent or Laki acts on next: never a read
function openGatesWrong(gates: Record<string, { who: string; read?: true }>) {
  const bad: string[] = []
  for (const [m, g] of Object.entries(gates)) {
    if (g.who === 'open' && !Object.hasOwn(OPEN_OK, m)) bad.push(`${m}: who 'open' unlisted: use who 'from', or add it to OPEN_OK with why`)
    if (WRITES.has(m) && g.read) bad.push(`${m}: a write, never read: true`)
  }
  return bad
}
test("E19: every who 'open' gate is in OPEN_OK on purpose; a write never says read; a new open one fails", async () => {
  const { GATES } = await import('../src/daemon/gates.ts')
  assert.deepEqual(openGatesWrong(GATES), [])
  assert.ok(!Object.hasOwn(OPEN_OK, 'progress') && !Object.hasOwn(OPEN_OK, 'reviewAgentNotes'), 'S64, S68: closed')
  assert.deepEqual(openGatesWrong({ ...GATES, fakeNew: { who: 'open', read: true } }), ["fakeNew: who 'open' unlisted: use who 'from', or add it to OPEN_OK with why"])
  assert.deepEqual(openGatesWrong({ ...GATES, todoRm: { who: 'open', read: true } }), ['todoRm: a write, never read: true'])
})
