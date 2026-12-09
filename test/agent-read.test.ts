// S16: what an agent reads of a workspace through the daemon (main.ts' OWN_READS: files, a database, a diff, commits,
// blame, kept turns, a PR's files, storage's too) is its own or a worker's it started, as its sandbox reads no other
// worktree; you read any. Its caller is its process's (FROM), never a from it typed: its tab's token without one is it
import assert from 'node:assert/strict'
import { cpSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { fresh, until, shared } from './helpers.ts'

const world = shared() // one daemon for this file's tests (helpers.ts shared)

const NO = /an agent can read its own workspace's files, diffs and turns only/

test("S16: an agent reads its own workspace's files, database and diff, a worker's too, never another's; you read any", async t => {
  const rig = await world(t)
  const repo2 = join(rig.home, 'repo2')
  cpSync(rig.repo, repo2, { recursive: true })
  const p1 = await rig.rpc('projectAdd', { path: rig.repo })
  const p2 = await rig.rpc('projectAdd', { path: repo2 })
  const a = await rig.rpc('wsNew', { project: p1.id, preset: 'claude', name: 'a' })
  const b = await rig.rpc('wsNew', { project: p2.id, preset: 'claude', name: 'b' })
  const tab = (await until(() => rig.tab(a.id), 'its agent')).id
  const tabB = (await until(() => rig.tab(b.id), "b's agent")).id
  for (const w of [a, b]) {
    const d = new DatabaseSync(join(w.path, 'x.db'))
    d.exec('CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT)')
    d.close()
  }
  const from = { ws: a.id, tab }
  const reads = (ws: string): [string, object][] => [
    ['fileRead', { ws, path: 'README.md' }],
    ['dbRead', { ws, path: 'x.db' }],
    ['diff', { ws }],
  ]
  // another workspace's: refused, its storage folder's too, and a tab of another's beside its own ws
  for (const [m, p] of reads(b.id)) await assert.rejects(rig.rpc(m, { ...p, from }), NO, m)
  await assert.rejects(rig.rpc('fileRead', { ws: b.id, path: 'a.txt', storage: true, from }), NO, 'storage')
  await assert.rejects(rig.rpc('turnDiff', { ws: a.id, tab: tabB, from }), NO, "another's tab")
  for (const m of ['commits', 'turnList', 'prFiles']) await assert.rejects(rig.rpc(m, { ws: b.id, from }), NO, m)
  // its own: as before
  assert.match((await rig.rpc('fileRead', { ws: a.id, path: 'README.md', from })).text, /\w/)
  assert.ok(JSON.stringify(await rig.rpc('dbRead', { ws: a.id, path: 'x.db', from })).includes('notes'))
  await rig.rpc('diff', { ws: a.id, from })
  // yours: any
  for (const ws of [a.id, b.id]) for (const [m, p] of reads(ws)) await rig.rpc(m, p)
  // a worker it started (laki new from its tab): its to read, as laki diff <ws> in an orchestrator's plan
  const w = await rig.rpc('wsNew', { project: p2.id, preset: 'claude', name: 'worker', caller: from })
  await rig.rpc('diff', { ws: w.id, from })
  // the caller is the process's: the agent's own token, with no from said, is that agent all the same
  const said = join(rig.home, 'tab-token')
  await until(async () => (await rig.rpc('screen', { target: `${a.id}/${tab}` })).includes('> '), 'its prompt')
  await rig.rpc('send', { target: `${a.id}/${tab}`, text: `run cat "$LAKI_TAB_TOKEN_FILE" > ${said}` })
  const token = (await until(() => existsSync(said) && readFileSync(said, 'utf8').trim(), 'its token', 60000)) as string
  const post = async (method: string, params: object) => {
    const r = await fetch(`http://127.0.0.1:${rig.info().port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ method, params }) })
    return (await r.json()) as { result?: any; error?: string }
  }
  for (const [m, p] of [...reads(b.id), ['files', { ws: b.id }], ['fileSearch', { ws: b.id, q: 'x' }], ['artifactList', { ws: b.id }], ['commitDiff', { ws: b.id, sha: 'HEAD' }], ['blame', { ws: b.id, path: 'README.md' }]] as [string, object][])
    assert.match((await post(m, p)).error ?? '', NO, `${m}: no from said`)
  assert.ok(Array.isArray((await post('files', { ws: a.id })).result?.files), 'its own files')
  assert.match((await post('fileRead', { ws: a.id, path: 'README.md' })).result?.text ?? '', /\w/)
  // what was OPEN (a Preview pick's files, Delete's question, a row's diff size, overlaps, a check's log, a file's page on
  // its site): another's refused, with a from said or not; its own and yours as before
  const more = (ws: string): [string, object][] => [['sourceGuess', { ws, words: ['README'] }], ['wsPeek', { id: ws }], ['wsStat', { ws }], ['splitPlan', { ws }], ['overlapCheck', { ws }], ['prLog', { ws, job: '1' }], ['fileWeb', { ws, path: 'README.md' }]]
  for (const [m, q] of more(b.id)) {
    await assert.rejects(rig.rpc(m, { ...q, from }), NO, m)
    assert.match((await post(m, q)).error ?? '', NO, `${m}: no from said`)
    assert.doesNotMatch(await rig.rpc(m, q).then(() => '', e => String(e.message)), /an agent can/, `${m}: yours`)
  }
  for (const [m, q] of more(a.id)) assert.doesNotMatch((await post(m, q)).error ?? '', /an agent can/, `${m}: its own`)
  // development mode's runs, every workspace's: yours; another's log: refused, with no from said too
  assert.match((await post('scriptLogs', {})).error ?? '', /an agent can't read every workspace's setup and teardown runs/)
  assert.match((await post('logs', { key: `ws:${b.id}` })).error ?? '', /its own workspace's log only/)
  assert.ok(Array.isArray((await post('logs', { key: `ws:${a.id}` })).result), 'its own log')
})

// development mode's logs: a workspace's log (logs { key: 'ws:<id>' }) is an agent's own workspace's or a worker's it
// started, as OWN_READS; Recording mode's hidden one answers as an unknown one; the setup and teardown runs (scriptLogs) are yours
test("S16: an agent reads its own workspace's log, a worker's too, never another's nor the script runs; a hidden one's is as unknown; you read any", async t => {
  const rig = await fresh(t, { config: { setup: 'echo set up' } })
  await rig.rpc('settingsSet', { devMode: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'a' })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'b' })
  const tab = (await until(() => rig.tab(a.id), 'its agent')).id
  const from = { ws: a.id, tab }
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'worker', caller: from })
  const all = await until(async () => (r => r.length >= 3 && r)(await rig.rpc('scriptLogs')), 'three setups ran')
  assert.deepEqual(new Set(all.map((r: { ws: string }) => r.ws)), new Set([a.id, b.id, w.id]), 'yours: every run')
  await assert.rejects(rig.rpc('scriptLogs', { from }), /an agent can't read every workspace's setup and teardown runs/) // AGENT_NO: yours
  await until(async () => (await rig.rpc('logs', { key: `ws:${b.id}` })).length, "b's log")
  await assert.rejects(rig.rpc('logs', { key: `ws:${b.id}`, from }), /an agent can read its own workspace's log only/)
  assert.ok((await rig.rpc('logs', { key: `ws:${a.id}`, from })).length, 'its own')
  await rig.rpc('logs', { key: `ws:${w.id}`, from })
  assert.ok((await rig.rpc('logs', { key: `ws:${b.id}` })).length, 'yours: any')
  await assert.rejects(rig.rpc('logs', { key: 'new', from }), /its own workspace's log only/) // every wsNew's asks, other projects' prompts too
  assert.ok(Array.isArray(await rig.rpc('logs', { key: 'new' })), 'yours')
  await rig.rpc('logs', { key: 'widget:x', from }) // an extension's: as before
  // Recording mode: b hidden is no workspace, in an unknown one's words, and its runs are left out
  await rig.rpc('settingsSet', { recording: true })
  await rig.rpc('wsSet', { id: b.id, private: true })
  const unknown = await rig.rpc('logs', { key: 'ws:zzzzzzzz', from }).then(() => '', e => String(e.message))
  const hidden = await rig.rpc('logs', { key: `ws:${b.id}`, from }).then(() => '', e => String(e.message))
  assert.equal(hidden.replace(b.id, 'X'), unknown.replace('zzzzzzzz', 'X'))
  assert.match(hidden, /^no workspace /)
})

test("S17: wsFork and prFix are an agent's own workspace's (its tab's token, no from said); a sandboxed one's fork goes into a sandbox only", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'a' }) // its first claude tab: no sandbox
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'b' })
  await until(() => rig.tab(a.id), 'its agent')
  const boxed = (await rig.rpc('tabNew', { ws: a.id, preset: 'claude', sandbox: true, perm: '' })).id
  const said = join(a.path, '.tab-token')
  await until(async () => (await rig.rpc('screen', { target: `${a.id}/${boxed}` })).includes('> '), 'its prompt')
  await rig.rpc('send', { target: `${a.id}/${boxed}`, text: `run cat "$LAKI_TAB_TOKEN_FILE" > ${said}` })
  const token = (await until(() => existsSync(said) && readFileSync(said, 'utf8').trim(), 'its token', 60000)) as string
  const post = async (method: string, params: object) => {
    const r = await fetch(`http://127.0.0.1:${rig.info().port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ method, params }) })
    return ((await r.json()) as { error?: string }).error ?? ''
  }
  const count = async () => (await rig.rpc('state')).workspaces.length
  const n = await count()
  // another workspace's: no fork, no prompt into its agent
  assert.match(await post('wsFork', { id: b.id }), /an agent can fork its own workspace only/)
  assert.match(await post('prFix', { ws: b.id, what: 'review' }), /an agent can send its own workspace's PR fixes to its agent only/)
  // its own: the fork would go on as a's first claude tab (outside a sandbox) or a terminal: refused
  assert.match(await post('wsFork', { id: a.id }), /a sandboxed agent can't fork a workspace into a terminal or an agent outside a sandbox/)
  assert.equal(await count(), n, 'no workspace made')
  assert.doesNotMatch(await post('prFix', { ws: a.id, what: 'review' }), /an agent can|sandboxed/, 'its own: past the gate (gh then says what it says)')
  // yours: any
  assert.doesNotMatch(await rig.rpc('prFix', { ws: b.id, what: 'review' }).then(() => '', e => String(e.message)), /an agent can|sandboxed/)
})
