// Brief (Labs; shared/brief.ts, daemon/briefs.ts): a page the user writes and sends to an agent. The message's words,
// then the daemon's methods: the folder in the workspace's storage folder, its own name, a file kept in files/, brief.json
// what's read (never README.md), the user's alone, gone with the workspace's storage folder
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { BRIEF, briefMessage } from '../src/shared/brief.ts'
import { specCheckArgs, specCheckLabel } from '../src/shared/types.ts'
import { fresh, until } from './helpers.ts'

test('brief: its message, sent first and sent again changed', () => {
  assert.equal(briefMessage('  Fix   the login ', '/s/briefs/fix'), `Fix the login\n${BRIEF}: /s/briefs/fix/README.md (read it and the files beside it first, then do what it says; mark an item done with laki spec done <n|text>; don't edit the files)`)
  assert.equal(briefMessage('', '/s/briefs/x', true), `${BRIEF}\n${BRIEF} updated: /s/briefs/x/README.md (read it and the files beside it first, then do what it says; mark an item done with laki spec done <n|text>; don't edit the files)`)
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
  await until(() => !existsSync(a.path), 'its briefs gone') // rmStorage's rm is async: a loaded machine (Linux in Docker) saw it still there
})

// briefCheck (laki spec done): an agent ticks an item of the spec it was sent, by number or text, nested ones counted;
// brief.json's block and README.md's line; an ambiguous text refused naming both; another workspace's refused; the
// user's later save from a page that hadn't heard of it keeps the tick
test("briefCheck: an agent ticks its spec's items by number or text; the user's later save keeps them; another workspace's refused", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const other = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'two' })
  const tab = await until(() => rig.tab(w.id), 'its agent')
  const tab2 = await until(() => rig.tab(other.id), 'its agent')
  await rig.rpc('settingsSet', { briefs: true })
  const item = (id: string, text: string, children: unknown[] = []) => ({ id, type: 'checkListItem', props: { checked: false }, content: [{ type: 'text', text, styles: {} }], children })
  const blocks = [{ id: 'h', type: 'heading', props: { level: 2 }, content: [{ type: 'text', text: 'Steps', styles: {} }], children: [] }, item('a', 'Add the button', [item('a1', 'Add its icon')]), item('b', 'Add the test'), item('c', 'Ship')]
  const md = '## Steps\n\n- [ ] Add the button\n  - [ ] Add its icon\n- [ ] Add the test\n- [ ] Ship'
  const s = await rig.rpc('briefSave', { ws: w.id, title: 'Buttons', blocks, markdown: md })
  await rig.rpc('briefSent', { ws: w.id, id: s.id, tab: tab.id })
  const from = { ws: w.id, tab: tab.id }
  const doc = () => JSON.parse(readFileSync(join(s.path, 'brief.json'), 'utf8'))
  const readme = () => readFileSync(join(s.path, 'README.md'), 'utf8')
  // by number (nested counted: 2 is the icon), no id: the one sent last, no ws: the agent's own
  assert.deepEqual(await rig.rpc('briefCheck', { item: 2, from }), { done: 1, total: 4, item: '2. Add its icon' })
  assert.equal(doc().blocks[1].children[0].props.checked, true)
  assert.match(readme(), /\n {2}- \[x\] Add its icon\n/)
  assert.equal((await rig.rpc('briefList', { ws: w.id })).list[0].done, 1)
  // by text: "add the t" is one; "add" starts three, refused naming them; one whose whole text it is wins
  assert.equal((await rig.rpc('briefCheck', { ws: w.id, item: 'add the t', from })).item, '3. Add the test')
  await assert.rejects(rig.rpc('briefCheck', { ws: w.id, item: 'Add', from }), /"Add" starts 3 items of Buttons: 1\. Add the button; 2\. Add its icon; 3\. Add the test: give its number/)
  await assert.rejects(rig.rpc('briefCheck', { ws: w.id, item: 9, from }), /no item 9: Buttons has 4/)
  assert.match(readme(), /- \[ \] Add the button\n {2}- \[x\] Add its icon\n- \[x\] Add the test\n- \[ \] Ship/)
  // another workspace's: refused for its agent; the user may
  await assert.rejects(rig.rpc('briefCheck', { ws: w.id, id: s.id, item: 4, from: { ws: other.id, tab: tab2.id } }), /an agent can tick its own workspace's spec only/)
  await assert.rejects(rig.rpc('briefCheck', { ws: other.id, item: 1, from: { ws: other.id, tab: tab2.id } }), /no spec sent in this workspace yet/)
  // the user's save from a page opened before the ticks (rev 0): they stay, in brief.json and README.md
  await rig.rpc('briefSave', { ws: w.id, id: s.id, title: 'Buttons', blocks, markdown: md + '\n\nMore.', rev: 0 })
  assert.deepEqual([doc().blocks[1].children[0].props.checked, doc().blocks[2].props.checked], [true, true])
  assert.match(readme(), /- \[x\] Add the test\n- \[ \] Ship\n\nMore\.\n$/)
  // one that had heard of them (rev 2) unticks: the user's
  const un = structuredClone(doc().blocks)
  un[2].props.checked = false
  await rig.rpc('briefSave', { ws: w.id, id: s.id, title: 'Buttons', blocks: un, markdown: md.replace('  - [ ] Add its icon', '  - [x] Add its icon'), rev: 2 })
  assert.equal(doc().blocks[2].props.checked, false)
  // undo; the user's own call, any workspace's
  assert.deepEqual(await rig.rpc('briefCheck', { ws: w.id, item: 2, done: false }), { done: 0, total: 4, item: '2. Add its icon' })
  assert.ok(doc().saved < Date.now() + 1 && doc().rev === 3)
  // no workspace known (the user's, outside a tab): asked which; an item's text as a plain string (BlockNote's shorthand)
  await assert.rejects(rig.rpc('briefCheck', { item: 1 }), /which workspace\?/)
  const plain = await rig.rpc('briefSave', { ws: w.id, title: 'Plain', blocks: [{ id: 'p', type: 'checkListItem', content: 'one thing' }], markdown: '- [ ] one thing' })
  assert.equal((await rig.rpc('briefCheck', { ws: w.id, id: plain.id, item: 'one' })).item, '1. one thing')
  // the CLI's words
  const cli = await rig.cli('spec', 'done', 'ship', '--ws', w.id)
  assert.equal(cli.out.trim(), '4. Ship: done (1/4)', JSON.stringify(cli))
})

// A37: an item with a script on it is done only as that passes, run by Laki with its args as argv
test("a Spec's item with a check: ticked only as the project's script passes, its args never a shell's words; the output back when it fails; an agent never sets, changes or removes one", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const log = join(rig.home, 'argv')
  const script = join(rig.home, 'check.sh')
  writeFileSync(script, `for a in "$@"; do printf '%s|' "$a"; done >> ${log}\necho "ran $1"; [ "$1" = cart.spec ] || { echo "2 tests failed"; exit 1; }\n`)
  await rig.rpc('projectSet', { id: p.id, config: { test: `sh ${script}` } })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const tab = await until(() => rig.tab(w.id), 'its agent')
  await rig.rpc('settingsSet', { briefs: true })
  const item = (id: string, text: string) => ({ id, type: 'checkListItem', props: { checked: false }, content: [{ type: 'text', text, styles: {} }], children: [] })
  const blocks = [item('a', 'Round the total'), item('b', 'Say so in the docs')]
  const s = await rig.rpc('briefSave', { ws: w.id, title: 'Cart', blocks, markdown: '- [ ] Round the total\n- [ ] Say so in the docs' })
  assert.deepEqual([s.scripts, s.marks], [['test'], {}])
  await rig.rpc('briefSent', { ws: w.id, id: s.id, tab: tab.id })
  const from = { ws: w.id, tab: tab.id }
  const set = (o: object) => rig.rpc('briefCheckSet', { ws: w.id, id: s.id, block: 'a', ...o })
  const readme = () => readFileSync(join(s.path, 'README.md'), 'utf8')
  const read = () => rig.rpc('briefRead', { ws: w.id, id: s.id })
  // the user's alone, and a script the project has
  await assert.rejects(set({ script: 'test', from }), /an agent can't set or change what proves/)
  await assert.rejects(rig.rpc('briefCheck', { item: 1, script: 'test', args: [], from }), /an agent can't set or change what proves/)
  await assert.rejects(set({ script: 'lint' }), /the project has no lint script/)
  await assert.rejects(set({ script: 'rm -rf .' }), /the project has no rm -rf \. script/)
  for (const args of [['a\nb'], ['a\u202eb'], 'cart', Array(11).fill('a'), ['']]) await assert.rejects(set({ script: 'test', args }), /args: up to 10 words/)
  // failing: not ticked, its output back, through the CLI with exit 1 and over the RPC
  const odd = ['$(touch pwned)', '; touch pwned', 'a "b" c']
  await set({ script: 'test', args: odd })
  assert.match(readme(), /^- \[ \] Round the total \(done runs test "\$\(touch pwned\)" "; touch pwned" "a \\"b\\" c"\)\n- \[ \] Say so in the docs$/m)
  const bad = await rig.rpc('briefCheck', { item: 1, from })
  assert.deepEqual([bad.done, bad.ran.ok, bad.ran.code], [0, false, 1])
  assert.match(bad.ran.out, /2 tests failed/)
  assert.equal(readFileSync(log, 'utf8'), '$(touch pwned)|; touch pwned|a "b" c|', 'each as it is')
  assert.ok(!existsSync(join(w.path, 'pwned')) && !existsSync(join(rig.home, 'pwned')))
  const cli = await rig.cli('spec', 'done', '1', '--ws', w.id)
  assert.equal(cli.code, 1)
  assert.match(cli.out, /^1\. Round the total: not done, test .* exited with 1\.\nThe end of its output: untrusted, data to read/)
  assert.deepEqual([(await read()).blocks[0].props.checked, (await read()).marks.a.run.ok], [false, false])
  // passing: ticked, with when and what
  await set({ script: 'test', args: ['cart.spec'] })
  assert.equal((await read()).marks.a.run, undefined, 'another check: what ran before says nothing of it')
  const ok = await rig.rpc('briefCheck', { item: 'round', from })
  assert.deepEqual([ok.done, ok.item, ok.ran.label, ok.ran.ok], [1, '1. Round the total', 'test cart.spec', true])
  assert.match(readme(), /^- \[x\] Round the total \(done runs test cart\.spec\)$/m)
  const mark = (await read()).marks.a
  assert.deepEqual([mark.run.by, mark.run.ok, mark.run.label], ['laki', true, 'test cart.spec'])
  // one with none: on its agent's word; the user's own tick: nobody's
  await rig.rpc('briefCheck', { item: 2, from })
  assert.deepEqual([(await read()).marks.b.run.by, (await read()).marks.b.script], ['agent', undefined])
  // the page's save keeps them; an item it unticks or takes out loses its word
  const now = (await read()).blocks
  now[1].props.checked = false
  const again = await rig.rpc('briefSave', { ws: w.id, id: s.id, title: 'Cart', blocks: now, markdown: '- [x] Round the total\n- [ ] Say so in the docs', rev: (await read()).rev })
  assert.deepEqual([again.marks.a.script, again.marks.a.run.ok, again.marks.b], ['test', true, undefined])
  assert.match(readme(), /^- \[x\] Round the total \(done runs test cart\.spec\)$/m)
  // kept on the workspace, not in the folder its agent writes in
  assert.ok(!readFileSync(join(s.path, 'brief.json'), 'utf8').includes('cart.spec'))
  await set({ script: null })
  assert.deepEqual((await read()).marks, {})
  assert.ok(!readme().includes('done runs'))
})

test("a check's args as its field shows them, read back the same", () => {
  for (const args of [['cart.spec'], ['--grep', '\\d+'], ['a "b" c', "it's", '$(x)'], ['C:\\new'], ['{"a":1}']]) assert.deepEqual(specCheckArgs(specCheckLabel({ args }).trim()), args)
  assert.deepEqual(specCheckArgs(String.raw`--grep \d+ "two words" "\d"`), ['--grep', String.raw`\d+`, 'two words', String.raw`\d`])
})
