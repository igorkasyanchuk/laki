// Brief (Labs; shared/brief.ts, daemon/briefs.ts): a page the user writes and sends to an agent. The message's words,
// then the daemon's methods: the folder in the workspace's storage folder, its own name, a file kept in files/, brief.json
// what's read (never README.md), the user's alone, gone with the workspace's storage folder
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { BRIEF, briefMessage } from '../src/shared/brief.ts'
import { fresh, until } from './helpers.ts'

test('brief: its message, sent first and sent again changed', () => {
  assert.equal(briefMessage('  Fix   the login ', '/s/briefs/fix'), `Fix the login\n${BRIEF}: /s/briefs/fix/README.md (read it and the files beside it first, then do what it says; don't edit it)`)
  assert.equal(briefMessage('', '/s/briefs/x', true), `${BRIEF}\n${BRIEF} updated: /s/briefs/x/README.md (read it and the files beside it first, then do what it says; don't edit it)`)
})

test('briefs in the daemon: in the storage folder, a name of its own, files kept in files/, brief.json read back, the user\'s alone, gone with the workspace', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const tab = await until(() => rig.tab(w.id), 'its agent')
  await assert.rejects(rig.rpc('briefList', { ws: w.id }), /Spec in the tab bar is off/)
  await rig.rpc('settingsSet', { briefs: true })
  assert.deepEqual(await rig.rpc('briefList', { ws: w.id }), { list: [] })
  const blocks = [{ type: 'checkListItem', content: 'one' }]
  const a = await rig.rpc('briefSave', { ws: w.id, title: 'Fix the login', blocks, markdown: '- [ ] one' })
  const storage = (await rig.rpc('state')).workspaces.find((x: { id: string }) => x.id === w.id).storage
  assert.equal(a.id, 'fix-the-login')
  assert.equal(a.path, join(storage, 'briefs', 'fix-the-login'))
  assert.equal(readFileSync(join(a.path, 'README.md'), 'utf8'), '# Fix the login\n\n- [ ] one\n')
  assert.deepEqual(JSON.parse(readFileSync(join(a.path, 'brief.json'), 'utf8')).blocks, blocks)
  const b = await rig.rpc('briefSave', { ws: w.id, title: 'Fix the login', blocks: [], markdown: '' })
  assert.equal(b.id, 'fix-the-login-2', 'the same title: a name of its own')
  // a file: in files/, its name made safe; a path out of the folder refused
  const up = await rig.rpc('briefUpload', { ws: w.id, id: a.id, name: '../../x.png', data: Buffer.from('png').toString('base64') })
  assert.match(up.path, /^files\/[a-z0-9]+-x\.png$/)
  assert.equal(readFileSync(join(a.path, up.path), 'utf8'), 'png')
  await assert.rejects(rig.rpc('briefFile', { ws: w.id, id: a.id, path: '../../../state.json' }), /not a path in the/)
  await assert.rejects(rig.rpc('briefRead', { ws: w.id, id: '../x' }), /not a spec's name/)
  // README.md changed by someone else: the editor still gets brief.json's
  writeFileSync(join(a.path, 'README.md'), '# Theirs\n')
  const r = await rig.rpc('briefRead', { ws: w.id, id: a.id })
  assert.deepEqual([r.title, r.blocks], ['Fix the login', blocks])
  // sent: when and to which tab, kept through a save
  const s = await rig.rpc('briefSent', { ws: w.id, id: a.id, tab: tab.id })
  assert.equal(s.sent.tab, tab.id)
  await rig.rpc('briefSave', { ws: w.id, id: a.id, title: 'Fix the login', blocks, markdown: '- [x] one' })
  const list = (await rig.rpc('briefList', { ws: w.id })).list
  assert.deepEqual(list.map((x: { id: string }) => x.id), ['fix-the-login', 'fix-the-login-2'], 'newest first')
  assert.equal(list[0].sent.tab, tab.id)
  // an agent: none of them
  const from = { ws: w.id, tab: tab.id }
  for (const [m, x] of [['briefList', {}], ['briefRead', { id: a.id }], ['briefFile', { id: a.id, path: up.path }], ['briefSave', { title: 'x', blocks: [], markdown: '' }], ['briefSent', { id: a.id, tab: tab.id }], ['briefUpload', { id: a.id, name: 'y', data: '' }], ['briefRm', { id: a.id }]] as const)
    await assert.rejects(rig.rpc(m, { ws: w.id, ...x, from }), /an agent can't .*: it's the user's/, m)
  await rig.rpc('briefRm', { ws: w.id, id: b.id })
  assert.ok(!existsSync(b.path))
  // the workspace removed: its briefs go with its storage folder
  await rig.rpc('wsRm', { id: w.id, dropArtifacts: true })
  assert.ok(!existsSync(a.path))
})
