import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { test } from 'node:test'
import { blocksToMarkdown, containerOf, diagramToText, layoutDiagram, liftDiagrams, normalizeDiagram, readmeBody, restoreBlocks, SEQ } from '../src/renderer/src/specmd.ts'
import { brainstormPrompt, PLAN_ASKS, PLAN_CHAT_IDLE, PLAN_TEMPLATES, planChat, planTemplates, specPrompt } from '../src/shared/plans.ts'
import { outView } from '../src/renderer/src/shownView.ts'
import { fresh, until } from './helpers.ts'

test('specs and brainstorms: on unless turned off, folders outside the repo, the editor’s save, files, agents’ output', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  assert.deepEqual(await rig.rpc('planList', {}), [], 'a fresh state: on with no setting')
  await rig.rpc('settingsSet', { specs: false })
  await assert.rejects(rig.rpc('planList', {}), /off: turn them on in Settings › General › Pages/)
  await rig.rpc('settingsSet', { specs: true })
  assert.deepEqual(await rig.rpc('planList', {}), [])

  // a new one: README.md with its title, a template's text under it (none: empty), in <data>/plans/<project>
  const s = await rig.rpc('planNew', { project: p.id, kind: 'spec', title: 'Export as CSV!', text: PLAN_TEMPLATES[0].text })
  assert.equal(s.slug, 'export-as-csv')
  assert.equal(s.path, join(rig.data, 'plans', p.id, 'specs', 'export-as-csv'))
  assert.match(readFileSync(join(s.path, 'README.md'), 'utf8'), /^# Export as CSV!\n\n## Goal\n[\s\S]*- \[ \] /)
  assert.equal(statSync(join(s.path, 'README.md')).mode & 0o777, 0o644, "the user's to share: not writeAtomic's 0600")
  assert.equal(readFileSync(join((await rig.rpc('planNew', { project: p.id, kind: 'spec', title: 'Blank' })).path, 'README.md'), 'utf8'), '# Blank\n\n', 'no template: empty')
  assert.equal((await rig.rpc('planNew', { project: p.id, kind: 'spec', title: 'Export as CSV' })).slug, 'export-as-csv-2', 'never a folder that’s there')
  const b = await rig.rpc('planNew', { project: p.id, kind: 'brainstorm', title: 'Login ideas', text: 'Magic links?' })
  assert.equal(readFileSync(join(b.path, 'README.md'), 'utf8'), '# Login ideas\n\nMagic links?\n')
  assert.equal((await rig.rpc('state')).projects[0].plans, join(rig.data, 'plans', p.id), 'the project keeps its folder')

  // no doc yet: the editor loads README.md
  let g = await rig.rpc('planGet', { project: p.id, kind: 'spec', slug: s.slug })
  assert.equal(g.doc, null)
  assert.equal(g.outside, true)
  assert.match(g.markdown, /## Goal/)

  // the editor's save: spec.json and README.md from its Markdown; a newer README.md (an agent's edit) wins again
  await rig.rpc('planSave', { project: p.id, kind: 'spec', slug: s.slug, title: 'CSV export', blocks: [{ type: 'paragraph' }], markdown: 'Rows as CSV.' })
  g = await rig.rpc('planGet', { project: p.id, kind: 'spec', slug: s.slug })
  assert.deepEqual(g.doc, { title: 'CSV export', blocks: [{ type: 'paragraph' }] })
  assert.equal(g.outside, false)
  assert.equal(g.plan.title, 'CSV export')
  assert.equal(readFileSync(join(s.path, 'README.md'), 'utf8'), '# CSV export\n\nRows as CSV.\n')
  const later = new Date(Date.now() + 5000)
  utimesSync(join(s.path, 'README.md'), later, later)
  assert.equal((await rig.rpc('planGet', { project: p.id, kind: 'spec', slug: s.slug })).outside, true)

  // a pasted image goes to files/, read back as a data URL
  const up = await rig.rpc('planUpload', { project: p.id, kind: 'spec', slug: s.slug, name: '../../shot one.png', data: Buffer.from('png!').toString('base64') })
  assert.match(up.path, /^files\/\w+-shot-one\.png$/)
  assert.equal((await rig.rpc('planFile', { project: p.id, kind: 'spec', slug: s.slug, path: up.path })).image, `data:image/png;base64,${Buffer.from('png!').toString('base64')}`)

  // an agent's output: text files beside the brief, never the editor's own, never outside the folder
  const w = { project: p.id, kind: 'brainstorm', slug: b.slug }
  await rig.rpc('planWrite', { ...w, path: 'ideas.md', text: '# Ideas\n```mermaid\nmindmap\n  root\n```\n' })
  await rig.rpc('planWrite', { ...w, path: 'prototype-cards.html', text: '<!doctype html><script>document.title="x"</script><p>cards</p>' })
  await assert.rejects(rig.rpc('planWrite', { ...w, path: 'README.md', text: 'x' }), /the user's/)
  await assert.rejects(rig.rpc('planWrite', { ...w, path: 'spec.json', text: '{}' }), /the user's/)
  // A21: a diagram the editor can't draw, or a file of another kind: refused, the guide named
  await assert.rejects(rig.rpc('planWrite', { ...w, path: 'flow.diagram.json', text: '{"nodes": "a"}' }), /not a diagram .*laki_guide\('diagram'\)/)
  await assert.rejects(rig.rpc('planWrite', { ...w, path: 'a.exe', text: 'x' }), /laki_guide\('brainstorm'\)/)
  await assert.rejects(rig.rpc('planWrite', { ...w, path: './README.md', text: 'x' }), /the user's/)
  await assert.rejects(rig.rpc('planWrite', { ...w, path: 'files/../spec.json', text: '{}' }), /the user's/)
  await assert.rejects(rig.rpc('planWrite', { ...w, path: '.chat.json', text: '{}' }), /the user's/, 'nor its chat')
  await assert.rejects(rig.rpc('planWrite', { ...w, path: 'run.sh', text: 'x' }), /only \.md/)
  await assert.rejects(rig.rpc('planWrite', { ...w, path: '../../x.md', text: 'x' }), /not a path in/)
  mkdirSync(join(rig.home, 'elsewhere'))
  symlinkSync(join(rig.home, 'elsewhere'), join(b.path, 'out'))
  await assert.rejects(rig.rpc('planWrite', { ...w, path: 'out/x.md', text: 'x' }), /not a path in/, 'not through a link either')
  await assert.rejects(rig.rpc('planFile', { ...w, path: '/etc/hosts' }), /not a path in/)
  await assert.rejects(rig.rpc('planGet', { ...w, slug: '../specs' }), /not a spec's name/)
  await assert.rejects(rig.rpc('planGet', { ...w, kind: 'task' }), /kind: spec or brainstorm/)
  g = await rig.rpc('planGet', w)
  assert.deepEqual(g.files.map((f: any) => f.path).sort(), ['ideas.md', 'prototype-cards.html'])

  // the list: newest first, files counted (the editor's own not)
  const list = await rig.rpc('planList', { project: p.id })
  assert.deepEqual(list.map((x: any) => x.slug).sort(), ['blank', 'export-as-csv', 'export-as-csv-2', 'login-ideas'])
  assert.equal(list.find((x: any) => x.slug === 'login-ideas').files, 2)

  // a prototype's page: the key, then its own CSP (sandboxed, no requests out)
  const { port } = rig.info()
  const { key: widgetKey } = await rig.rpc('planGet', { project: p.id, kind: 'brainstorm', slug: b.slug }) // this plan's key
  const url = `http://127.0.0.1:${port}/plan/${p.id}/brainstorm/${b.slug}/prototype-cards.html`
  assert.equal((await fetch(url)).status, 401)
  const other = (await rig.rpc('planGet', { project: p.id, kind: 'spec', slug: s.slug })).key
  assert.equal((await fetch(`${url}?key=${other}`)).status, 401) // another plan's key
  const res = await fetch(`${url}?key=${widgetKey}`)
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-security-policy')!, /^sandbox allow-scripts; default-src 'none'/)
  assert.ok(!/https?:/.test(res.headers.get('content-security-policy')!), 'no origin on the web: no font from Google either')
  assert.match(await res.text(), /<p>cards<\/p>/)
  assert.equal((await fetch(`http://127.0.0.1:${port}/plan/${p.id}/brainstorm/${b.slug}/..%2f..%2fspecs%2fexport-as-csv%2fREADME.html?key=${widgetKey}`)).status, 404)

  // Delete: the folder goes
  await rig.rpc('planRm', w)
  assert.equal(existsSync(b.path), false)
  await assert.rejects(rig.rpc('planGet', w), /no brainstorm login-ideas/)

  // off again: nothing answers, the page neither
  await rig.rpc('settingsSet', { specs: false })
  await assert.rejects(rig.rpc('planGet', { project: p.id, kind: 'spec', slug: s.slug }), /off/)
  writeFileSync(join(s.path, 'p.html'), '<p>x</p>')
  assert.equal((await fetch(`http://127.0.0.1:${port}/plan/${p.id}/spec/${s.slug}/p.html?key=${other}`)).status, 404)
})

test("specs: Recording mode hides a private project's, an upload is 10 MB at most, an agent's are its own project's", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const s = await rig.rpc('planNew', { project: p.id, kind: 'spec', title: 'Mine' })
  const ref = { project: p.id, kind: 'spec', slug: s.slug }
  // Recording mode: none of a private project's, listed or opened
  await rig.rpc('projectSet', { id: p.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  assert.deepEqual(await rig.rpc('planList', {}), [])
  await assert.rejects(rig.rpc('planGet', ref), /no spec mine in/)
  await rig.rpc('settingsSet', { recording: false })
  assert.equal((await rig.rpc('planList', {})).length, 1)
  await rig.rpc('projectSet', { id: p.id, private: false })
  // an upload past 10 MB: refused before it's written
  await assert.rejects(rig.rpc('planUpload', { ...ref, name: 'big.bin', data: Buffer.alloc((10 << 20) + 1).toString('base64') }), /a file up to 10 MB/)
  // an agent: its own project's only (none named: its own project's list)
  const other = join(rig.home, 'other')
  mkdirSync(other)
  execFileSync('git', ['init', '-q', '-b', 'main', other], { env: rig.env })
  execFileSync('git', ['-C', other, 'commit', '-q', '--allow-empty', '-m', 'init'], { env: rig.env })
  const q = await rig.rpc('projectAdd', { path: other })
  const ws = await rig.rpc('wsNew', { project: q.id, preset: 'claude', name: 'elsewhere' })
  const from = { ws: ws.id, tab: (await until(() => rig.tab(ws.id))).id }
  for (const [m, extra] of [['planGet', {}], ['planSave', { blocks: [] }], ['planUpload', { name: 'x.png', data: 'eA==' }], ['planEdit', { text: 'x' }]] as const) await assert.rejects(rig.rpc(m, { ...ref, ...extra, from }), /its own project's specs only/, m)
  await assert.rejects(rig.rpc('planList', { project: p.id, from }), /its own project's specs only/)
  assert.deepEqual(await rig.rpc('planList', { from }), [], "its own project's: none yet")
  const its = await rig.rpc('planNew', { project: q.id, kind: 'spec', title: 'Its own', from })
  assert.deepEqual((await rig.rpc('planList', { from })).map((x: any) => x.slug), [its.slug])
  assert.match((await rig.rpc('planGet', { project: q.id, kind: 'spec', slug: its.slug, from })).markdown, /# Its own/)
  assert.equal((await rig.rpc('planList', {})).length, 2, 'you: every project')
})

test('specs over MCP: list, read, new and write; the prompts name the folder', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { specs: true })
  const call = (id: number, name: string, args: object) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } })
  const msgs = [
    call(0, 'laki_more', { group: 'specs' }),
    call(1, 'laki_plan_new', { project: p.id, kind: 'brainstorm', title: 'Dark mode', text: 'Should it follow the OS?' }),
    call(2, 'laki_plan_write', { project: p.id, kind: 'brainstorm', slug: 'dark-mode', path: 'ideas.md', text: '# Two ways' }),
    call(3, 'laki_plans', {}),
    call(4, 'laki_plan_read', { project: p.id, kind: 'brainstorm', slug: 'dark-mode' }),
    call(5, 'laki_plan_write', { project: p.id, kind: 'brainstorm', slug: 'dark-mode', path: 'README.md', text: 'x' }),
    call(6, 'laki_plan_read', { project: p.id, kind: 'brainstorm', slug: 'dark-mode', file: 'ideas.md' }),
    call(7, 'laki_plan_read', { project: p.id, kind: 'brainstorm', slug: 'dark-mode', file: '../../x' }),
    call(8, 'laki_plan_edit', { project: p.id, kind: 'brainstorm', slug: 'dark-mode', edits: [{ find: 'follow the OS?', replace: 'follow the OS, or a switch?' }] }),
    call(9, 'laki_plan_read', { project: p.id, kind: 'brainstorm', slug: 'dark-mode' }),
  ]
  const r = await rig.cliIn(msgs.map(m => JSON.stringify(m)).join('\n') + '\n', 'mcp')
  const got = Object.fromEntries(r.out.trim().split('\n').map(l => JSON.parse(l)).map(m => [m.id, m]))
  const text = (n: number) => got[n].result.content[0].text
  assert.ok(!got[1].result.isError && !got[2].result.isError, text(1) + text(2))
  assert.equal(JSON.parse(text(3))[0].title, 'Dark mode')
  const read = JSON.parse(text(4))
  assert.match(read.readme, /Should it follow the OS\?/)
  assert.deepEqual(read.files, ['ideas.md (10 bytes)'])
  assert.equal(got[5].result.isError, true)
  assert.equal(text(6), '# Two ways') // one of its files, read
  assert.equal(got[7].result.isError, true, 'nothing outside its folder')
  assert.ok(!got[8].result.isError, text(8))
  assert.match(JSON.parse(text(9)).readme, /follow the OS, or a switch\?/, 'the brief itself, changed when asked')
  assert.match(specPrompt(JSON.parse(text(3))[0]), /laki plan edit \S+ spec dark-mode "- \[ \] <the step>" "- \[x\] <the step>"/)
  const plan = JSON.parse(text(3))[0]
  assert.match(specPrompt(plan), new RegExp(`${plan.path}/README\\.md`))
  assert.match(brainstormPrompt(plan), /laki_plan_read \(project \S+, kind brainstorm, slug dark-mode\)/)
})

test('templates: Laki’s two unless set; only whole ones from settings', () => {
  assert.equal(planTemplates({}), PLAN_TEMPLATES)
  assert.deepEqual(planTemplates({ planTemplates: [{ name: 'x' }, { name: 'Bug', kind: 'spec', text: '## Steps' }, { name: 'y', kind: 'task', text: '' }, null] as any }), [{ name: 'Bug', kind: 'spec', text: '## Steps' }])
  assert.deepEqual(planTemplates({ planTemplates: [] }), [], 'all removed: none')
})

test('a spec’s blocks as README.md, and back', () => {
  const text = (t: string, styles = {}) => ({ type: 'text', text: t, styles })
  const md = blocksToMarkdown([
    { type: 'heading', props: { level: 1 }, content: [text('Goal')] },
    { type: 'paragraph', content: [text('Rows as '), text('CSV', { bold: true }), text(', see '), { type: 'link', href: 'https://x.dev', content: [text('docs')] }] },
    { type: 'checkListItem', props: { checked: true }, content: [text('export')] },
    { type: 'checkListItem', props: { checked: false }, content: [text('import')], children: [{ type: 'bulletListItem', content: [text('later')] }] },
    { type: 'image', props: { url: 'files/a.png', caption: 'shot' } },
    { type: 'diagram', props: { data: JSON.stringify({ kind: 'flowchart', nodes: [{ id: 'a', shape: 'process', label: 'Cart' }, { id: 'b', shape: 'process', label: 'Pay' }], edges: [{ from: 'a', to: 'b', label: 'go', dashed: true }] }), png: 'files/d.png' } },
    { type: 'codeBlock', props: { language: 'sh' }, content: [text('## not a heading')] },
  ])
  assert.equal(
    md,
    '## Goal\n\nRows as **CSV**, see [docs](https://x.dev)\n\n- [x] export\n- [ ] import\n  - later\n\n![shot](files/a.png)\n\n```text\nDiagram type: flowchart\nNodes:\n- [process] Cart\n- [process] Pay\nEdges:\n- Cart --> Pay : go\n```\n\n![Diagram](files/d.png)\n\n```sh\n## not a heading\n```',
  )
  // README.md back: the title out, headings up a level, code left as it is
  assert.equal(readmeBody(`# CSV export\n\n${md}`).split('\n')[0], '# Goal')
  assert.match(readmeBody(`# T\n\n${md}`), /```sh\n## not a heading\n```/)
  // an agent's diagram file: only what draws
  assert.equal(normalizeDiagram({ nodes: 'x' }), null)
  const d = normalizeDiagram({ kind: 'state', nodes: [{ label: 'a', fill: 'url(x)', x: 'no' }, { id: 'n0' }, 7], edges: [{ from: 'n0' }, { from: 'n0', to: 'n1', fromSide: 'z' }] })!
  assert.deepEqual(d.nodes.map(n => n.id), ['n1', 'n0'])
  assert.equal(d.nodes[0].fill, undefined)
  assert.equal(d.nodes[0].x, undefined)
  assert.deepEqual(d.edges, [{ id: undefined, from: 'n0', to: 'n1', label: undefined, dashed: undefined, accent: undefined, fromSide: undefined, toSide: undefined, fromEnd: undefined, toEnd: undefined, line: undefined, bend: undefined }])
  // an arrow's ends, line and bend: only the ones the editor draws
  const e = normalizeDiagram({ dir: 'down', nodes: [{ id: 'a', in: 'z' }], edges: [{ from: 'a', to: 'a', fromEnd: 'many', toEnd: 'url(#x)', line: 'curve', bend: [4, 'x'] }, { from: 'a', to: 'a', bend: [4, -8] }] })!
  assert.deepEqual([e.dir, e.nodes[0].in, e.edges[0].fromEnd, e.edges[0].toEnd, e.edges[0].line, e.edges[0].bend, e.edges[1].bend], ['down', 'z', 'many', undefined, 'curve', undefined, [4, -8]])
  assert.equal(normalizeDiagram({ dir: 'up', nodes: [] })!.dir, undefined)
})

test('diagrams in words: arrows’ ways and ends, what sits in a lane, a sequence’s messages in order', () => {
  const n = (id: string, shape: string, more = {}) => ({ id, shape, label: id, ...more })
  assert.match(
    diagramToText({ kind: 'er', nodes: [n('users', 'entity'), n('orders', 'entity')], edges: [{ from: 'users', to: 'orders', fromEnd: 'one', toEnd: 'many' }, { from: 'users', to: 'orders', fromEnd: 'arrow' }, { from: 'users', to: 'orders', toEnd: 'none' }, { from: 'orders', to: 'users', fromEnd: 'arrow', toEnd: 'none', dashed: true }] }),
    /- users -- orders \[one to many\]\n- users <-> orders\n- users -- orders\n- orders <-- users$/,
  )
  // in a lane: by its `in`, or by where it sits
  const lanes = { kind: 'swimlane', nodes: [n('Sales', 'lane', { x: 0, y: 0, w: 600, h: 150 }), n('Ops', 'lane'), n('quote', 'process', { x: 40, y: 40, w: 160, h: 56 }), n('ship', 'process', { in: 'Ops' }), n('loose', 'note')], edges: [] }
  assert.deepEqual([...containerOf(lanes)], [['quote', 'Sales'], ['ship', 'Ops']])
  assert.match(diagramToText(lanes), /- \[lane\] Sales\n  - \[process\] quote\n- \[lane\] Ops\n  - \[process\] ship\n- \[note\] loose/)
  assert.match(diagramToText({ kind: 'sequence', nodes: [n('User', 'participant'), n('API', 'participant')], edges: [{ from: 'User', to: 'API', label: 'POST /login' }, { from: 'API', to: 'User', label: '200', dashed: true }] }), /Participants:\n- \[participant\] User\n- \[participant\] API\nMessages, in order \(--> a reply\):\n1\. User -> API : POST \/login\n2\. API --> User : 200/)
})

test('the automatic layout: layers, lanes, a tree, a mind map, a sequence, boards; Tidy lays every node out again', () => {
  const size = (n: { shape: string; w?: number; h?: number }): [number, number] => [n.w ?? (n.shape === 'column' ? 240 : n.shape === 'quadrant' ? 340 : 160), n.h ?? (n.shape === 'column' ? 420 : n.shape === 'quadrant' ? 240 : 56)]
  const n = (id: string, shape = 'process', more = {}) => ({ id, shape, label: id, ...more })
  const at = (d: ReturnType<typeof layoutDiagram>) => Object.fromEntries(d.nodes.map(x => [x.id, x]))
  const overlap = (d: ReturnType<typeof layoutDiagram>, skip: string[] = []) => {
    const ns = d.nodes.filter(x => !skip.includes(x.shape))
    return ns.some((a, i) => ns.some((b, j) => i < j && a.x! < b.x! + size(b)[0] && b.x! < a.x! + size(a)[0] && a.y! < b.y! + size(b)[1] && b.y! < a.y! + size(a)[1]))
  }
  // layers along the arrows, each centered on the others; a placed node stays, top down turns it
  let d = at(layoutDiagram({ kind: 'flowchart', nodes: [n('a'), n('b'), n('c'), n('kept', 'note', { x: 900, y: 900 })], edges: [{ from: 'a', to: 'b' }, { from: 'a', to: 'c' }] }, size))
  assert.deepEqual([d.a.x, d.b.x, d.c.x, d.kept.x, d.kept.y], [0, 240, 240, 900, 900])
  assert.equal(d.a.y! + 28, (d.b.y! + d.c.y! + 56) / 2, 'a between its two')
  d = at(layoutDiagram({ kind: 'flowchart', dir: 'down', nodes: [n('a'), n('b')], edges: [{ from: 'a', to: 'b' }] }, size))
  assert.ok(d.b.y! > d.a.y! && d.a.x === d.b.x)
  // lanes: each node in its lane's band, the lanes as wide as the flow and one under the other
  const lanes = layoutDiagram({ kind: 'swimlane', nodes: [n('L1', 'lane'), n('L2', 'lane'), n('a', 'process', { in: 'L1' }), n('b', 'process', { in: 'L2' }), n('c', 'process', { in: 'L1' })], edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }] }, size)
  d = at(lanes)
  assert.ok(d.L1.y! < d.a.y! && d.a.y! + 56 < d.L1.y! + d.L1.h! && d.c.y === d.a.y && d.L2.y === d.L1.y! + d.L1.h! && d.b.y! > d.L2.y! && d.L1.w === d.L2.w)
  assert.equal(overlap(lanes, ['lane']), false)
  assert.deepEqual([...containerOf(lanes)].sort(), [['a', 'L1'], ['b', 'L2'], ['c', 'L1']], 'laid out, each sits in its lane')
  // a zone wraps what's in it, and nothing else
  d = at(layoutDiagram({ kind: 'architecture', nodes: [n('vpc', 'zone'), n('api', 'service', { in: 'vpc' }), n('db', 'database', { in: 'vpc' }), n('stripe', 'external')], edges: [{ from: 'api', to: 'db' }, { from: 'api', to: 'stripe' }] }, size))
  assert.ok(d.vpc.x! < d.api.x! && d.vpc.x! + d.vpc.w! > d.db.x! + 160 && (d.stripe.y! >= d.vpc.y! + d.vpc.h! || d.stripe.x! >= d.vpc.x! + d.vpc.w!))
  // a tree: top down, a parent over the middle of its children
  const tree = layoutDiagram({ kind: 'tree', nodes: [n('goal'), n('t1'), n('t2'), n('t3'), n('t1a')], edges: [{ from: 'goal', to: 't1' }, { from: 'goal', to: 't2' }, { from: 'goal', to: 't3' }, { from: 't1', to: 't1a' }] }, size)
  d = at(tree)
  assert.ok(d.t1.y === d.t2.y && d.t2.y === d.t3.y && d.t1.y! > d.goal.y! && d.t1a.y! > d.t1.y! && d.t1.x! < d.t2.x! && d.t2.x! < d.t3.x!)
  assert.equal(d.goal.x, d.t2.x)
  assert.equal(overlap(tree), false)
  // a mind map: the topic in the middle, its branches to both sides
  const mind = layoutDiagram({ kind: 'mindmap', nodes: [n('topic'), n('b1'), n('b2'), n('b3'), n('i1')], edges: [{ from: 'topic', to: 'b1' }, { from: 'topic', to: 'b2' }, { from: 'topic', to: 'b3' }, { from: 'b2', to: 'i1' }] }, size)
  d = at(mind)
  assert.ok(d.b1.x! > d.topic.x! && d.b3.x! > d.topic.x! && d.b2.x! + 160 < d.topic.x! && d.i1.x! + 160 < d.b2.x!)
  assert.equal(overlap(mind), false)
  // a sequence: participants in a row, lifelines long enough for every message
  d = at(layoutDiagram({ kind: 'sequence', nodes: [n('User', 'participant'), n('API', 'participant'), n('why', 'note')], edges: Array.from({ length: 8 }, () => ({ from: 'User', to: 'API' })) }, size))
  assert.ok(d.User.y === 0 && d.API.x! >= 220 && d.User.h === d.API.h && d.User.h! >= SEQ.head + SEQ.step * 9 && d.why.x! > d.API.x!)
  // boards: a roadmap's columns side by side, a matrix's quadrants two by two, each item in its own
  const road = layoutDiagram({ kind: 'roadmap', nodes: [n('now', 'column'), n('next', 'column'), n('a', 'item', { in: 'now' }), n('b', 'item', { in: 'now' }), n('c', 'item', { in: 'next' })], edges: [] }, size)
  d = at(road)
  assert.ok(d.now.y === d.next.y && d.next.x! >= d.now.x! + d.now.w! && d.b.y! > d.a.y! + 56 && d.c.x! > d.next.x! && d.now.h === d.next.h)
  assert.deepEqual([...containerOf(road)].sort(), [['a', 'now'], ['b', 'now'], ['c', 'next']])
  d = at(layoutDiagram({ kind: 'matrix', nodes: ['q1', 'q2', 'q3', 'q4'].map(q => n(q, 'quadrant')), edges: [] }, size))
  assert.deepEqual([d.q1.x, d.q1.y, d.q2.x, d.q2.y, d.q3.x, d.q3.y, d.q4.x, d.q4.y], [0, 0, 340, 0, 0, 240, 340, 240])
  // Tidy: placed ones too, and each arrow's sides and bend forgotten
  const tidy = layoutDiagram({ kind: 'flowchart', nodes: [n('a', 'process', { x: 500, y: 500 }), n('b', 'process', { x: 0, y: 0 })], edges: [{ from: 'a', to: 'b', fromSide: 'l', toSide: 'r', bend: [10, 0], label: 'go' }] }, size, true)
  assert.deepEqual([at(tidy).a.x, at(tidy).b.x, tidy.edges], [0, 240, [{ from: 'a', to: 'b', label: 'go' }]])
})

test('README.md changed outside the editor: its blocks come back as themselves, a ```diagram block is a drawing', () => {
  const text = (t: string) => [{ type: 'text', text: t, styles: {} }]
  const flow = JSON.stringify({ kind: 'flowchart', nodes: [{ id: 'a', shape: 'process', label: 'Cart', x: 40, y: 8 }], edges: [] })
  const old = [
    { id: 'h', type: 'heading', props: { level: 1 }, content: text('Goal') },
    { id: 'p', type: 'paragraph', props: { textColor: 'red' }, content: text('Rows as CSV.') },
    { id: 'd', type: 'diagram', props: { kind: 'flowchart', data: flow, png: 'files/d.png' } },
    { id: 'f', type: 'file', props: { name: 'brief.pdf', url: 'files/brief.pdf' } },
    { id: 'c', type: 'checkListItem', props: { checked: false }, content: text('export') },
  ]
  const md = blocksToMarkdown(old)
  // as BlockNote parses that Markdown: a drawing is a code block and its picture, an attachment a line of text
  const parsed = [
    { type: 'heading', props: { level: 2 }, content: text('Goal') }, // (a level down in README.md: the editor's parse takes readmeBody's)
    { type: 'paragraph', content: text('Rows as CSV, one per order.') },
    { type: 'codeBlock', props: { language: 'text' }, content: text(md.match(/```text\n([\s\S]*?)\n```/)![1]) },
    { type: 'image', props: { url: 'files/d.png', name: 'Diagram' } },
    { type: 'paragraph', content: [...text('Attachment: '), { type: 'link', href: 'files/brief.pdf', content: text('brief.pdf') }] },
    { type: 'checkListItem', props: { checked: true }, content: text('export') },
  ]
  const back = restoreBlocks(parsed, old)
  assert.deepEqual(back.map(b => (b as any).id ?? b.type), ['heading', 'paragraph', 'd', 'f', 'checkListItem'], 'the drawing and the attachment themselves; what changed, as parsed')
  assert.equal(back[4].props!.checked, true)
  // an agent's drawing: a ```diagram block of its JSON, in place; one that isn't JSON stays to be seen
  const lifted = liftDiagrams('Before\n\n```diagram\n{"kind":"sequence","nodes":[{"id":"u","shape":"participant","label":"User"}],"edges":[]}\n```\n\n![Diagram](files/old.png)\n\n```diagram\nnot json\n```\n')
  assert.equal(lifted.diagrams.length, 1)
  assert.match(lifted.md, /Before\n\n\nLAKI-DIAGRAM-0\n\n\n!\[Diagram\]\(files\/old\.png\)\n\n```diagram\nnot json\n```/)
  const drawn = restoreBlocks([{ type: 'paragraph', content: text('Before') }, { type: 'paragraph', content: text('LAKI-DIAGRAM-0') }, { type: 'image', props: { url: 'files/old.png', name: 'Diagram' } }, { type: 'paragraph', content: text('After') }], old, lifted.diagrams)
  assert.deepEqual(drawn.map(b => b.type), ['paragraph', 'diagram', 'paragraph'], 'its old picture goes with it')
  assert.equal(JSON.parse(drawn[1].props!.data).nodes[0].label, 'User')
  assert.equal(drawn[1].props!.kind, 'sequence')
})

test('Laki AI changes a spec: exact edits or its whole body, undone in one step; the editor never writes over it; steps counted', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const s = await rig.rpc('planNew', { project: p.id, kind: 'spec', title: 'CSV export', text: '## Steps\n\n- [ ] Add the button\n- [ ] Write the rows\n' })
  const o = { project: p.id, kind: 'spec', slug: s.slug }
  const readme = () => readFileSync(join(s.path, 'README.md'), 'utf8')
  assert.deepEqual((await rig.rpc('planList', {}))[0].steps, [0, 2])
  let g = await rig.rpc('planGet', o)
  const saved = await rig.rpc('planSave', { ...o, title: 'CSV export', blocks: [{ type: 'paragraph' }], markdown: '## Steps\n\n- [ ] Add the button\n- [ ] Write the rows', seen: g.readmeAt })
  assert.equal((await rig.rpc('planGet', o)).undo, undefined)

  // an edit: its find there exactly once
  await assert.rejects(rig.rpc('planEdit', { ...o, edits: [{ find: '- [ ]', replace: '- [x]' }] }), /there 2 times: give more/)
  await assert.rejects(rig.rpc('planEdit', { ...o, edits: [{ find: 'no such', replace: '' }] }), /not in it/)
  assert.deepEqual(await rig.rpc('planEdit', { ...o, edits: [{ find: '- [ ] Add the button', replace: '- [ ] Add the button' }] }), { changed: false, folder: s.path })
  assert.equal((await rig.rpc('planEdit', { ...o, edits: [{ find: '- [ ] Add the button', replace: '- [x] Add the button' }] })).changed, true)
  assert.equal(readme(), '# CSV export\n\n## Steps\n\n- [x] Add the button\n- [ ] Write the rows\n')
  g = await rig.rpc('planGet', o)
  assert.ok(g.outside && g.undo && g.readmeAt > saved.readmeAt, 'newer than the doc: the page loads it, and can undo it')
  assert.deepEqual(g.plan.steps, [1, 2])

  // the open editor's save, from before the change: refused, never written over it; forced (Keep mine) it goes
  await assert.rejects(rig.rpc('planSave', { ...o, title: 'CSV export', blocks: [], markdown: 'mine', seen: saved.readmeAt }), /README.md changed outside the editor/)
  assert.match(readme(), /- \[x\] Add the button/)
  // the page's own save of what it loaded keeps the undo; a second change is undone with the first
  await rig.rpc('planSave', { ...o, title: 'CSV export', blocks: [{ type: 'heading' }], markdown: '## Steps\n\n- [x] Add the button\n- [ ] Write the rows', seen: g.readmeAt, keepUndo: true })
  await rig.rpc('planEdit', { ...o, title: 'CSV export, v2', text: '# a title line is dropped\n\n## Goal\n\nRows as CSV.\n' })
  assert.equal(readme(), '# CSV export, v2\n\n## Goal\n\nRows as CSV.\n')
  assert.equal((await rig.rpc('planGet', o)).plan.title, 'CSV export, v2', 'README.md’s title while it’s the newer')
  g = await rig.rpc('planUndo', o)
  assert.deepEqual([g.doc.blocks, g.outside, g.undo, g.plan.title], [[{ type: 'paragraph' }], false, undefined, 'CSV export'])
  assert.equal(readme(), '# CSV export\n\n## Steps\n\n- [ ] Add the button\n- [ ] Write the rows\n')
  await assert.rejects(rig.rpc('planUndo', o), /nothing to undo/)
  // the user's own edit ends the undo
  await rig.rpc('planEdit', { ...o, edits: [{ find: 'Write the rows', replace: 'Write every row' }] })
  await rig.rpc('planSave', { ...o, title: 'CSV export', blocks: [], markdown: 'mine' })
  assert.equal((await rig.rpc('planGet', o)).undo, undefined)
  // one with no doc yet (a new one): undo takes the doc away again
  const n = await rig.rpc('planNew', { project: p.id, kind: 'brainstorm', title: 'Idea', text: 'First.' })
  const on = { project: p.id, kind: 'brainstorm', slug: n.slug }
  await rig.rpc('planEdit', { ...on, edits: [{ find: 'First.', replace: 'Second.' }] })
  await rig.rpc('planSave', { ...on, title: 'Idea', blocks: [{ type: 'paragraph' }], markdown: 'Second.', keepUndo: true })
  g = await rig.rpc('planUndo', on)
  assert.deepEqual([g.doc, g.markdown], [null, '# Idea\n\nFirst.\n'])

  // the CLI's: a step ticked; the page's Delete of one file, never the editor's own
  await rig.rpc('planSave', { ...o, title: 'CSV export', blocks: [], markdown: '- [ ] Ship it' })
  assert.match((await rig.cli('plan', 'edit', p.id, 'spec', s.slug, '- [ ] Ship it', '- [x] Ship it')).out, /changed csv-export/)
  assert.match(readme(), /- \[x\] Ship it/)
  await rig.rpc('planWrite', { ...on, path: 'ideas.md', text: '# Ideas' })
  await assert.rejects(rig.rpc('planFileRm', { ...on, path: 'README.md' }), /not a file of it to delete/)
  await assert.rejects(rig.rpc('planFileRm', { ...on, path: '../../x' }), /not a path in/)
  await rig.rpc('planFileRm', { ...on, path: 'ideas.md' })
  assert.deepEqual((await rig.rpc('planGet', on)).files, [])
  await assert.rejects(rig.rpc('planWrite', { ...on, path: '.undo.json', text: '{}' }), /the user's/)
  assert.ok(PLAN_ASKS.spec.length && PLAN_ASKS.brainstorm.length)
})

test('Brainstorm with Laki AI: a chat of its own, in its folder; its ideas land there; 12 hours unused ends it', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { specs: true, ai: { on: true, backend: 'claude' } })
  const b = await rig.rpc('planNew', { project: p.id, kind: 'brainstorm', title: 'Dark mode', text: 'Should it follow the OS?' })
  const chat = planChat(b)
  const r = await rig.rpc('aiAsk', { text: brainstormPrompt(b), chat })
  assert.match(JSON.stringify(r), /wrote ideas\.md/)
  assert.equal(readFileSync(join(b.path, 'ideas.md'), 'utf8'), '# Two options')
  // its own conversation, kept in the brainstorm's folder (hidden from its files); the AI page's has none of it
  let st = await rig.rpc('aiState', { chat })
  assert.deepEqual(st.chat.map((m: any) => m.role), ['user', 'ai'])
  assert.equal((await rig.rpc('aiState', {})).chat.length, 0)
  assert.equal(JSON.parse(readFileSync(join(b.path, '.chat.json'), 'utf8')).chat.length, 2)
  assert.deepEqual((await rig.rpc('planGet', { project: p.id, kind: 'brainstorm', slug: b.slug })).files.map((f: any) => f.path), ['ideas.md'])
  // the claude session goes on in the next ask (--resume)
  await rig.rpc('aiAsk', { text: 'one more', chat })
  const log = () => readFileSync(join(rig.home, 'fake.log'), 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter((l: any) => l.bin === 'claude' && l.args[0] === '-p')
  assert.ok(log().at(-1).args.includes('--resume'))
  assert.ok(log().at(-1).args.some((a: string) => a.includes(`slug ${b.slug}`)), 'its instructions name the brainstorm')
  // and hold its brief as it is now, and its files: an ask that doesn't name it is about it
  writeFileSync(join(b.path, 'README.md'), '# Dark mode\n\nShould it follow the OS? Only on macOS.\n')
  await rig.rpc('aiAsk', { text: 'what do you think?', chat })
  const told = log().at(-1).args.find((a: string) => a.includes('This chat is about'))
  assert.match(told, /"Dark mode"[^]*<readme>\n# Dark mode\n\nShould it follow the OS\? Only on macOS\.\n<\/readme>\nFiles in its folder: ideas\.md\./)
  // 12 hours unused: it ends, kept as ended; Continue takes it up again; else the next ask starts a new chat
  await rig.rpc('aiTick', { now: Date.now() + PLAN_CHAT_IDLE + 60000 })
  st = await rig.rpc('aiState', { chat })
  assert.ok(st.ended)
  assert.ok(st.chat.some((m: any) => m.text === 'one more'), 'what was said stays to read')
  assert.ok(JSON.parse(readFileSync(join(b.path, '.chat.json'), 'utf8')).ended)
  await rig.rpc('aiContinue', { chat })
  assert.equal((await rig.rpc('aiState', { chat })).ended, undefined)
  await rig.rpc('aiTick', { now: Date.now() + PLAN_CHAT_IDLE + 60000 })
  await rig.rpc('aiAsk', { text: 'start over', chat })
  st = await rig.rpc('aiState', { chat })
  assert.equal(st.chat[0].text, 'start over')
  assert.ok(!st.chat.some((m: any) => m.text === 'one more'), 'a new chat, empty but for the new ask')
  assert.ok(!log().at(-1).args.includes('--resume'), 'a new chat: a new session')
  // a question left in an ended chat: its pick would start a new chat without it, so it's refused
  const b2 = await rig.rpc('planNew', { project: p.id, kind: 'brainstorm', title: 'Old question' })
  writeFileSync(join(b2.path, '.chat.json'), JSON.stringify({ chat: [{ role: 'ai', text: 'A or B?', at: 1, ask: { id: 'q1', options: ['A', 'B'] } }], at: 1 }))
  await assert.rejects(rig.rpc('aiAnswer', { id: 'q1', n: 0, chat: planChat(b2) }), /this chat ended/)
  assert.ok((await rig.rpc('aiState', { chat: planChat(b2) })).ended, 'ended as it was read: 12 hours past its last message')
  // deleted: its chat with it
  await rig.rpc('planRm', { project: p.id, kind: 'brainstorm', slug: b.slug })
  await assert.rejects(rig.rpc('aiState', { chat }), /no brainstorm dark-mode/)
  // R192: one whose end couldn't be written, let go of since: deleted, it isn't written again (an empty brainstorm back in the list)
  if (process.getuid?.() === 0) return
  const b3 = await rig.rpc('planNew', { project: p.id, kind: 'brainstorm', title: 'Full disk' })
  await rig.rpc('aiAsk', { text: 'hi', chat: planChat(b3) })
  chmodSync(b3.path, 0o500)
  await rig.rpc('aiTick', { now: Date.now() + PLAN_CHAT_IDLE + 60000 })
  assert.equal((await rig.rpc('saveRetry', {})).files?.length, 1, 'not saved')
  chmodSync(b3.path, 0o755)
  await rig.rpc('planRm', { project: p.id, kind: 'brainstorm', slug: b3.slug })
  assert.equal((await rig.rpc('saveRetry', {})).files, undefined)
  assert.equal(existsSync(b3.path), false)
})

test('F70: which view a spec’s file gets: JSON a tree, broken JSON its text, a CSV a table, a name Laki draws nothing for none', () => {
  const of = (path: string, text?: string) => outView(path, text)
  assert.deepEqual([of('data.json'), of('data.json', '{"a":1}'), of('data.JSON', '{"a":'), of('rows.csv', 'a,b'), of('notes.txt', '{}'), of('map.diagram.json', '{'), of('app.wasm')], ['json', 'json', 'text', 'csv', 'text', 'diagram', 'none'])
  assert.deepEqual(['a.md', 'a.mmd', 'a.html', 'a.svg'].map(p => of(p)), ['md', 'mermaid', 'page', 'image'])
})

test("U308: an attachment's path, size and kind to open it in Laki, a video's bytes too; out of files/, a link out and a missing one refused", async t => {
  const rig = await fresh(t)
  await rig.rpc('settingsSet', { specs: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const s = await rig.rpc('planNew', { project: p.id, kind: 'spec', title: 'Export' })
  const at = { project: p.id, kind: 'spec', slug: s.slug }
  const up = async (name: string, text: string) => (await rig.rpc('planUpload', { ...at, name, data: Buffer.from(text).toString('base64') })).path
  assert.match(await up('звіт.mp4', 'x'), /^files\/[a-z0-9]+-file\.mp4$/) // no Latin letter: its kind stays
  const open = (path: string) => rig.rpc('planFilePath', { ...at, path })
  const pdf = await open(await up('brief.pdf', '%PDF-not-really'))
  assert.deepEqual([pdf.kind, pdf.size, basename(pdf.path).replace(/^[a-z0-9]{8}-/, '')], ['pdf', 15, 'brief.pdf'])
  const clip = await open(await up('clip.mp4', 'mp4!'))
  assert.deepEqual([clip.kind, clip.src], ['video', `data:video/mp4;base64,${Buffer.from('mp4!').toString('base64')}`])
  assert.equal((await open(await up('call.m4a', 'x'))).kind, 'audio')
  const doc = await open(await up('plan.docx', 'zip'))
  assert.deepEqual([doc.kind, doc.src], ['file', undefined])
  const dir = dirname(doc.path)
  writeFileSync(join(rig.home, 'private.pdf'), 'x')
  symlinkSync(join(rig.home, 'private.pdf'), join(dir, 'out.pdf'))
  symlinkSync(doc.path, join(dir, 'in.pdf'))
  await assert.rejects(open('../x.pdf'), /not a path in|not one of its files/)
  await assert.rejects(open('/etc/hosts'), /not a path in/)
  await assert.rejects(open('README.md'), /not one of its files/)
  await assert.rejects(open('files/out.pdf'), /not a path in/)
  await assert.rejects(open('files/in.pdf'), /isn't there as a file/)
  await assert.rejects(open('files/gone.pdf'), /isn't there: moved or deleted/)
})
