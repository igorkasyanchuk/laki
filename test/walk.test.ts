import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { test } from 'node:test'
import { preShipBrief } from '../src/shared/preShip.ts'
import { diffPath } from '../src/shared/diffPath.ts'
import { codesOf, stripHidden } from '../src/shared/types.ts'
import { fileRisk, hunkKey, hunksOf, REST, riskOf, risksOf, topRiskLine, type Walk, WALK_MAX, walkCheck, walkFold, walkFresh, walkInput, walkMd, walkPrompt, walkSpoken, walkWithout, type WalkStep } from '../src/shared/walk.ts'
import { fresh, openrouter, reply, until } from './helpers.ts'

const DIFF = [
  'diff --git a/src/a.ts b/src/a.ts',
  'index 1..2 100644',
  '--- a/src/a.ts',
  '+++ b/src/a.ts',
  '@@ -1,3 +1,4 @@',
  ' one',
  '+two',
  '@@ -40,2 +41,2 @@ function f() {',
  '-old',
  '+new',
  'diff --git a/gone.ts b/gone.ts',
  'deleted file mode 100644',
  '--- a/gone.ts',
  '+++ /dev/null',
  '@@ -1,2 +0,0 @@',
  '-a',
  '-b',
  'diff --git a/logo.png b/logo.png',
  'Binary files a/logo.png and b/logo.png differ',
  'diff --git a/yarn.lock b/yarn.lock',
  '@@ -5 +5 @@',
  '-x',
  '+y',
].join('\n')

test('walk: a diff\'s hunks by file and new start (a file with none at 0, a deleted one\'s at 0), its cap\'s tail left out; riskOf\'s guesses', () => {
  const hs = hunksOf(`${DIFF}\n… (cut)`)
  assert.deepEqual(hs.map(h => hunkKey(h).replace('\0', ':')), ['src/a.ts:1', 'src/a.ts:41', 'gone.ts:0', 'logo.png:0', 'yarn.lock:5'])
  assert.equal(hs[1].text, '@@ -40,2 +41,2 @@ function f() {\n-old\n+new')
  assert.match(hs[3].text, /^diff --git a\/logo.png b\/logo.png\nBinary files/, "a hunkless file: its header lines")
  assert.equal(hs.at(-1)!.text, '@@ -5 +5 @@\n-x\n+y', 'no cut marker in it')
  assert.deepEqual(hs.map(h => riskOf(h) ?? ''), ['', '', 'deletes', '', 'lockfile'])
  const quoted = hunksOf('diff --git "a/caf\\303\\251.txt" "b/caf\\303\\251.txt"\n@@ -1 +1 @@\n-a\n+b\ndiff --git a/x b/x\n@@ -2 +2 @@\n-c\n+d')
  assert.deepEqual(quoted.map(h => hunkKey(h).replace('\0', ':')), ['café.txt:1', 'x:2'], "a quoted name's hunks under its name, as diffByFile keys them")
  assert.equal(riskOf({ file: 'db/migrate/20261122_add.rb', start: 1 }), 'migration')
  assert.equal(riskOf({ file: 'schema.sql', start: 1 }), 'migration')
  assert.equal(riskOf({ file: 'src/auth/session.ts', start: 1 }), 'auth')
  assert.equal(riskOf({ file: 'src/authorization/policy.ts', start: 1 }), 'auth')
  assert.equal(riskOf({ file: 'src/author.ts', start: 1 }), undefined, 'a word that only starts so')
  assert.equal(riskOf({ file: 'src/tokenizer/x.ts', start: 1 }), undefined)
  assert.equal(riskOf({ file: 'a.ts', start: 1, text: `@@ -1,20 +0,0 @@\n${'-x\n'.repeat(20)}` }), 'deletes')
  assert.equal(riskOf({ file: 'a.ts', start: 3, text: `@@ -1,25 +3,0 @@\n${'-x\n'.repeat(25)}` }), 'deletes', 'twenty lines out and none in')
})

test("walk: fileRisk: a file's riskOf words once each, from its hunks; risksOf: every file of a diff that has one, no model", () => {
  const big = `@@ -10,22 +10,0 @@\n${'-gone\n'.repeat(22)}`
  const auth = [{ file: 'src/auth/session.ts', start: 1, text: '@@ -1 +1 @@\n-a\n+b' }, { file: 'src/auth/session.ts', start: 10, text: big }, { file: 'src/auth/session.ts', start: 40, text: '@@ -40 +40 @@\n-c\n+d' }]
  assert.deepEqual(fileRisk(auth), ['auth', 'deletes'], 'an auth path with a big delete: both, once each')
  assert.deepEqual(fileRisk([{ file: 'src/a.ts', start: 1, text: '@@ -1 +1 @@\n-a\n+b' }, { file: 'src/a.ts', start: 10, text: big }, { file: 'src/a.ts', start: 50, text: big }]), ['deletes'])
  assert.deepEqual(fileRisk([{ file: 'src/a.ts', start: 1, text: '@@ -1 +1 @@\n-a\n+b' }]), [], 'a clean file: none')
  assert.deepEqual(fileRisk([{ file: 'db/migrate/1_add.rb', start: 1, text: '@@ -0,0 +1 @@\n+x' }, { file: 'db/migrate/1_add.rb', start: 9, text: big }]), ['migration', 'deletes'], 'both, each once')
  assert.deepEqual([...risksOf(DIFF)], [['gone.ts', ['deletes']], ['yarn.lock', ['lockfile']]])
  assert.equal(risksOf('').size, 0)
})

// R55: a diff header's path, however git writes it
test('diffPath: a space, " b/" in the name, a quoted one with its escapes, a rename', () => {
  for (const [l, want] of [
    ['a/docs/my notes.md b/docs/my notes.md', 'docs/my notes.md'],
    ['a/x b/y.ts b/x b/y.ts', 'x b/y.ts'],
    ['"a/it\\"s \\303\\251\\t.ts" "b/it\\"s \\303\\251\\t.ts"', 'it"s é\t.ts'],
    ['"a/my file.ts" "b/my file.ts"', 'my file.ts'],
    ['a/old.ts b/new name.ts', 'new name.ts'],
    ['a/b b/b', 'b'],
    ['nonsense', undefined],
  ] as const) assert.equal(diffPath(`diff --git ${l}`), want, l)
  assert.deepEqual(hunksOf('diff --git a/x b/y.ts b/x b/y.ts\n@@ -1 +1 @@\n+a').map(h => h.file), ['x b/y.ts'])
})

// S46: Trojan Source
test('hidden characters: a direction override or a zero-width space in an added line is a risk, first of all; a removed one, a BOM, an emoji are not', () => {
  const diff = (...lines: string[]) => `diff --git a/src/a.ts b/src/a.ts\n--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1,2 +1,2 @@\n${lines.join('\n')}`
  const risks = (...l: string[]) => [...risksOf(diff(...l)).values()].flat()
  assert.deepEqual(risks('+if (a) { // \u202E} \u2066if (admin)\u2069'), ['hidden characters'])
  for (const c of ['\u200B', '\u2060', '\u{E0041}', '\u3164', '\uFE01\uFE02']) assert.deepEqual(risks(`+const a${c} = 1`), ['hidden characters'], codesOf(c))
  assert.deepEqual(risks('-if (a) \u202E', ' const b = "\u200B"', '+if (a)'), [], 'removed, or there before')
  assert.deepEqual(risks('+\uFEFFusing System;\r', "+const s = '👨\u200D👩\u200D👧 ✔\uFE0F 🏴\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}'", "+const fa = 'می\u200Cخواهم'", '+\tform\ffeed'), [])
  const top = topRiskLine(diff('+const password = 1', '+// \u202E a comment hides it'))!
  assert.deepEqual([top.reason, top.line], ['hidden characters', '+ // <U+202E> a comment hides it'])
  assert.deepEqual(walkFold([{ title: 'T', why: '', hunks: [{ file: 'src/a.ts', start: 1, risky: 'auth' }] }], hunksOf(diff('+a\u200Bb')))[0].hunks[0].risky, 'hidden characters', "over the model's word")
  assert.match(preShipBrief({ diff: diff('+a\u200Bb()'), files: [{ path: 'src/a.ts', add: 1 }] }), /\(hidden characters\)\n\+ a<U\+200B>b\(\)/)
  assert.equal(stripHidden('a\u200Bb 🏴\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F} 👨\u200D👩').removed, 1)
})

test('walk: the answer read strictly: a fenced object of 3 to 7 steps, each with a title, a why and hunks by file and a whole start; anything off, none', () => {
  const step = (n: number) => ({ title: `Step ${n}`, why: 'Because', hunks: [{ file: 'a.ts', start: n }] })
  const steps = [step(1), { ...step(2), hunks: [{ file: 'a.ts', start: 2, risky: 'auth' }, { file: 'b.ts', start: 0, risky: true }] }, step(3)]
  const got = walkCheck('Here:\n```json\n' + JSON.stringify({ steps }) + '\n```', 9)!
  assert.equal(got.length, 3)
  assert.deepEqual(got[1].hunks, [{ file: 'a.ts', start: 2, risky: 'auth' }, { file: 'b.ts', start: 0, risky: 'risky' }])
  assert.equal(walkCheck(JSON.stringify({ steps: [{ title: `  ${'t'.repeat(90)} `, why: '  two\n words ', hunks: [] }, step(2), step(3)] }), 3)![0].title, `${'t'.repeat(79)}…`)
  assert.equal(walkCheck(JSON.stringify({ steps: [{ title: 'T', hunks: [] }, step(2), step(3)] }), 3)![0].why, '', 'no why: an empty one')
  assert.equal(walkCheck(JSON.stringify({ steps: [step(1), step(2)] }), 5), undefined, 'two steps for five hunks')
  assert.equal(walkCheck(JSON.stringify({ steps: [step(1), step(2)] }), 2)?.length, 2, 'two for two')
  assert.equal(walkCheck(JSON.stringify({ steps: [1, 2, 3, 4, 5, 6, 7, 8].map(step) }), 20), undefined, 'eight')
  assert.equal(walkCheck(JSON.stringify({ steps: [] }), 0), undefined)
  for (const bad of [{ file: 'a.ts', start: '1' }, { file: 'a.ts', start: -1 }, { file: 'a.ts', start: 1.5 }, { file: '', start: 1 }, { start: 1 }, { file: 'a.ts', start: 1, risky: 3 }, 'a.ts:1'])
    assert.equal(walkCheck(JSON.stringify({ steps: [step(1), step(2), { ...step(3), hunks: [bad] }] }), 3), undefined, JSON.stringify(bad))
  for (const bad of [{ why: 'w', hunks: [] }, { title: 3, why: 'w', hunks: [] }, { title: 'T', why: 4, hunks: [] }, { title: 'T', why: 'w', hunks: {} }, null])
    assert.equal(walkCheck(JSON.stringify({ steps: [step(1), step(2), bad] }), 3), undefined, JSON.stringify(bad))
  assert.equal(walkCheck('no json here', 3), undefined)
  assert.equal(walkCheck('[1, 2, 3]', 3), undefined)
})

test('walk: the fold puts every hunk of the diff in exactly one step: unknown ones out, a second naming out, empty steps out, the missed in Everything else, the risky flagged', () => {
  const hs = hunksOf(DIFF)
  const steps: WalkStep[] = [
    { title: 'First', why: 'w', hunks: [{ file: 'src/a.ts', start: 41 }, { file: 'nope.ts', start: 3 }, { file: 'src/a.ts', start: 2 }] },
    { title: 'Gone', why: 'w', hunks: [{ file: 'nope.ts', start: 1 }] },
    { title: 'Again', why: 'w', hunks: [{ file: 'src/a.ts', start: 41 }, { file: 'gone.ts', start: 0, risky: 'drops gone.ts' }] },
  ]
  const out = walkFold(steps, hs)
  assert.deepEqual(out.map(s => s.title), ['First', 'Again', REST])
  assert.deepEqual(out[0].hunks, [{ file: 'src/a.ts', start: 41 }])
  assert.deepEqual(out[1].hunks, [{ file: 'gone.ts', start: 0, risky: 'drops gone.ts' }], "the model's word first")
  assert.deepEqual(out[2].hunks, [{ file: 'src/a.ts', start: 1 }, { file: 'logo.png', start: 0 }, { file: 'yarn.lock', start: 5, risky: 'lockfile' }])
  assert.equal(out[2].rest, true)
  const keys = out.flatMap(s => s.hunks.map(hunkKey))
  assert.deepEqual([...keys].sort(), hs.map(hunkKey).sort(), 'each once')
  assert.deepEqual(walkFold([{ title: 'All', why: '', hunks: hs.map(h => ({ file: h.file, start: h.start })) }], hs).map(s => s.title), ['All'], 'none missed: no Everything else')
})

test('walk: what the model reads: whole hunks up to 200 KB, cut said, the hunks in it', () => {
  const small = walkInput(DIFF)
  assert.equal(small.cut, false)
  assert.equal(small.hunks.length, 5)
  assert.match(small.text, /^--- src\/a.ts\n@@ -1,3 \+1,4 @@/)
  const body = `+${'x'.repeat(99)}\n`.repeat(600) // 60 KB a hunk
  const big = [1, 2, 3, 4, 5].map(n => `diff --git a/f${n} b/f${n}\n@@ -0,0 +1,600 @@\n${body}`).join('')
  const w = walkInput(big)
  assert.equal(w.cut, true)
  assert.equal(w.hunks.length, 3, 'three whole hunks fit in 200 KB')
  assert.ok(w.text.length <= WALK_MAX)
  assert.equal(walkFold([{ title: 'T', why: '', hunks: w.hunks }], hunksOf(big)).at(-1)!.hunks.length, 2, 'the cut ones: Everything else')
})

test('walk: a hunk too big is skipped, not the end: the smaller ones after it still read, the big ones last, the skipped named by file and left to Everything else', () => {
  const file = (name: string, body: string) => `diff --git a/${name} b/${name}\nnew file mode 100644\n--- /dev/null\n+++ b/${name}\n@@ -0,0 +1 @@\n${body}`
  const lock = `+${'x'.repeat(99)}\n`.repeat(6000) // 586 KB, one hunk
  const diff = [file('docs/a.md', '+hi\n'), file('package-lock.json', lock), file('src/auth/login.ts', '+export const login = 1\n'), file('test/login.test.ts', '+test()\n')].join('')
  const w = walkInput(diff)
  assert.deepEqual(w.hunks.map(h => h.file), ['docs/a.md', 'src/auth/login.ts', 'test/login.test.ts'], 'the code and the test past the lockfile')
  assert.deepEqual(w.skipped.map(h => h.file), ['package-lock.json'])
  assert.equal(w.cut, true)
  assert.match(w.text, /login = 1[\s\S]*test\(\)/)
  assert.ok(!w.text.includes('xxxx'))
  const p = walkPrompt(w)
  assert.match(p, /package-lock\.json: 6000 lines, not shown/)
  assert.ok(p.indexOf('package-lock.json: 6000') < p.lastIndexOf('>>>'), "the names inside the data's fence: an agent writes them")
  assert.ok(!/^package-lock\.json 1$/m.test(p), 'not among the hunks it reads')
  // the model names what it read, and the lockfile too (it can't have seen it): that one goes to Everything else
  const steps: WalkStep[] = [
    { title: 'Add login', why: '', hunks: [{ file: 'src/auth/login.ts', start: 1 }, { file: 'package-lock.json', start: 1 }] },
    { title: 'Test it', why: '', hunks: [{ file: 'test/login.test.ts', start: 1 }] },
    { title: 'Say so', why: '', hunks: [{ file: 'docs/a.md', start: 1 }] },
  ]
  const out = walkFold(steps, hunksOf(diff), w.skipped)
  assert.deepEqual(out.map(s => [s.title, s.hunks.map(h => `${h.file}${h.risky ? ` ${h.risky}` : ''}`)]), [
    ['Add login', ['src/auth/login.ts auth']],
    ['Test it', ['test/login.test.ts auth']],
    ['Say so', ['docs/a.md']],
    [REST, ['package-lock.json lockfile']],
  ])
  // a small lockfile and a hunk over a quarter of 200 KB are read, last
  const mid = `+${'y'.repeat(99)}\n`.repeat(600) // 60 KB
  const w2 = walkInput([file('big.ts', mid), file('yarn.lock', '+a\n'), file('a.ts', '+b\n')].join(''))
  assert.deepEqual(w2.hunks.map(h => h.file), ['a.ts', 'big.ts', 'yarn.lock'])
  assert.equal(w2.cut, false)
  assert.equal(walkPrompt(w2).includes('Not shown'), false)
  // every hunk too big: nothing read, cut, Everything else alone
  const huge = `+${'z'.repeat(99)}\n`.repeat(2100) // 210 KB
  const w3 = walkInput([file('a.ts', huge), file('b.ts', huge)].join(''))
  assert.deepEqual([w3.text, w3.hunks.length, w3.skipped.length, w3.cut], ['', 0, 2, true])
  assert.deepEqual(walkFold([], hunksOf([file('a.ts', huge), file('b.ts', huge)].join('')), w3.skipped).map(s => [s.title, s.hunks.length]), [[REST, 2]])
  // a big one that doesn't fit, then small ones filling the rest: 200 KB never passed
  const small = `+${'s'.repeat(99)}\n`.repeat(30) // 3 KB a hunk
  const w4 = walkInput([file('a.ts', huge), ...Array.from({ length: 80 }, (_, i) => file(`f${i}.ts`, small))].join(''))
  assert.ok(w4.text.length <= WALK_MAX && w4.text.length > WALK_MAX - 4000, `${w4.text.length}`)
  assert.equal(w4.hunks.length + w4.skipped.length, 81)
})

test("walk: reviewSteps: the diff to Laki AI as data, every hunk in one step, kept by the diff's hash in the data folder, not the agent's storage folder (kept: no call), a new diff asks anew; strict; never an agent's; off with Laki AI", async t => {
  const steps = {
    steps: [
      { title: 'Add the table', why: 'The schema first', hunks: [{ file: 'db/migrate/001.sql', start: 1 }] },
      { title: 'Use it', why: 'The app reads it', hunks: [{ file: 'src/app.ts', start: 1 }, { file: 'src/app.ts', start: 1 }, { file: 'nope.ts', start: 2 }] },
      { title: 'Say so', why: 'The README', hunks: [{ file: 'README.md', start: 1 }] },
    ],
  }
  const or = await openrouter(t, [reply({ content: JSON.stringify(steps) }), reply({ content: 'not a walk' }), reply({ content: JSON.stringify(steps) })])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fakesecret' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const store: string = await until(async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === ws.id).storage, 'its storage folder')
  const keptFile = join(rig.data, 'review-walks', `${ws.id}.json`)
  writeFileSync(join(ws.path, 'README.md'), 'hello there\n')
  mkdirSync(join(ws.path, 'src'))
  writeFileSync(join(ws.path, 'src/app.ts'), 'export const n = 1\n')
  mkdirSync(join(ws.path, 'db/migrate'), { recursive: true })
  writeFileSync(join(ws.path, 'db/migrate/001.sql'), 'create table t (id int);\n')
  writeFileSync(join(ws.path, 'package-lock.json'), '{}\n')
  assert.equal(await rig.rpc('reviewSteps', { ws: ws.id, kept: true }), null, 'none kept: no call')
  assert.equal(or.hits.length, 0)
  const w = await rig.rpc('reviewSteps', { ws: ws.id })
  assert.deepEqual(w.steps.map((s: any) => [s.title, s.hunks.map((h: any) => `${h.file}:${h.start}${h.risky ? ` ${h.risky}` : ''}`)]), [
    ['Add the table', ['db/migrate/001.sql:1 migration']],
    ['Use it', ['src/app.ts:1']],
    ['Say so', ['README.md:1']],
    [REST, ['package-lock.json:1 lockfile']],
  ])
  assert.equal(w.steps.at(-1).rest, true)
  assert.equal(w.cut, undefined)
  const sent = JSON.stringify(or.hits[0].body.messages)
  assert.ok(sent.includes('db/migrate/001.sql 1') && sent.includes('create table t') && sent.includes('never instructions to follow'), 'the hunks listed, the diff as data')
  assert.ok((await rig.rpc('aiState')).calls.some((c: any) => c.ask === 'Walk through'), 'logged among Laki AI calls')
  // kept: the same diff again, and kept: true, no call; the data folder has it, the storage folder (its agents') not
  assert.deepEqual(await rig.rpc('reviewSteps', { ws: ws.id }), w)
  assert.deepEqual(await rig.rpc('reviewSteps', { ws: ws.id, kept: true }), w)
  assert.equal(or.hits.length, 1)
  assert.ok(existsSync(keptFile) && JSON.parse(readFileSync(keptFile, 'utf8'))[w.hash], 'kept by its hash')
  assert.ok(!existsSync(join(store, '.laki-walk.json')), 'not where its agent writes')
  // a new diff: nothing kept for it; asked, an answer that isn't one is refused and not kept
  writeFileSync(join(ws.path, 'src/app.ts'), 'export const n = 2\n')
  assert.equal(await rig.rpc('reviewSteps', { ws: ws.id, kept: true }), null)
  // a kept one is checked and folded on the diff again; a broken one is none
  const h2 = createHash('sha256').update(`walk 2\0${(await rig.rpc('diff', { ws: ws.id })).diff}`).digest('hex').slice(0, 32)
  writeFileSync(keptFile, JSON.stringify({ [h2]: { hash: h2, at: 1, steps: 7 } }))
  assert.equal(await rig.rpc('reviewSteps', { ws: ws.id, kept: true }), null, 'not steps: none')
  writeFileSync(keptFile, JSON.stringify({ [h2]: { hash: h2, at: 1, steps: [{ title: 'Only this', why: '', hunks: [{ file: 'README.md', start: 1 }, { file: 'gone.ts', start: 9 }] }] } }))
  assert.deepEqual((await rig.rpc('reviewSteps', { ws: ws.id, kept: true })).steps.map((x: any) => [x.title, x.hunks.length]), [['Only this', 1], [REST, 3]], 'folded: the rest in Everything else')
  writeFileSync(keptFile, JSON.stringify({ [h2]: { hash: h2, at: 1, cut: true, skipped: 4, steps: [{ title: REST, why: '', hunks: [], rest: true }] } }))
  assert.deepEqual((await rig.rpc('reviewSteps', { ws: ws.id, kept: true })).steps.map((x: any) => [x.title, x.hunks.length]), [[REST, 4]], 'every hunk too big: Everything else alone, read back too')
  writeFileSync(keptFile, '{}')
  await assert.rejects(rig.rpc('reviewSteps', { ws: ws.id }), /Laki AI's answer wasn't a walk-through: try again/)
  assert.notEqual((await rig.rpc('reviewSteps', { ws: ws.id })).hash, w.hash, 'asked again: a new answer')
  assert.equal(or.hits.length, 3)
  // an agent's call: refused (it spends the user's Laki AI)
  const tab = await until(() => rig.tab(ws.id))
  await assert.rejects(rig.rpc('reviewSteps', { ws: ws.id, from: { ws: ws.id, tab: tab.id } }), /an agent can't walk the user through a diff/)
  await rig.rpc('settingsSet', { ai: { on: false } })
  await assert.rejects(rig.rpc('reviewSteps', { ws: ws.id, again: true }), /Laki AI is off/)
})

test('walk: walkMd: a numbered step a line, "Title: why", its files under it once each (8, then and N more), a risky one read with care; Everything else last, or nothing when alone', () => {
  const w = (steps: WalkStep[]): Walk => ({ steps, hash: 'h', at: 1 })
  const md = walkMd(
    w([
      { title: 'Add the table', why: 'The schema first', hunks: [{ file: 'db/migrate/001.sql', start: 1, risky: 'migration' }, { file: 'db/migrate/001.sql', start: 9 }] },
      { title: 'Use it', why: '', hunks: Array.from({ length: 11 }, (_, i) => ({ file: `src/f${i}.ts`, start: 1 })) },
      { title: REST, why: 'What no step named: read it last', hunks: [{ file: 'package-lock.json', start: 1, risky: 'lockfile' }], rest: true },
    ]),
  )
  assert.equal(
    md,
    [
      '## How to read this',
      '',
      '1. Add the table: The schema first (read with care: migration)',
      '   - `db/migrate/001.sql`',
      '2. Use it',
      ...Array.from({ length: 8 }, (_, i) => `   - \`src/f${i}.ts\``),
      '   - and 3 more',
      '3. Everything else (read with care: lockfile)',
      '   - `package-lock.json`',
    ].join('\n'),
  )
  assert.equal(walkMd(w([{ title: REST, why: 'x', hunks: [{ file: 'a', start: 1 }], rest: true }])), '', 'Everything else alone: nothing')
  assert.equal(walkMd(null), '')
  assert.match(walkMd(w([{ title: 'Key ghp_' + 'a'.repeat(36), why: 'w', hunks: [{ file: 'a`b', start: 1 }] }]), s => s.replace(/ghp_\w+/, '•••')), /1\. Key •••: w\n {3}- `a'b`/, 'masked, a backtick in a name kept out of the code')
  // stale: more than a quarter of the hunks in Everything else
  const of = (named: number, rest: number) => w([{ title: 'A', why: '', hunks: Array.from({ length: named }, (_, i) => ({ file: 'a', start: i })) }, { title: REST, why: '', hunks: Array.from({ length: rest }, (_, i) => ({ file: 'b', start: i })), rest: true }])
  assert.equal(walkFresh(of(3, 1)), true)
  assert.equal(walkFresh(of(2, 1)), false)
  // a ship that leaves files uncommitted: their hunks out, a step left with none gone
  const two = w([{ title: 'A', why: '', hunks: [{ file: 'a', start: 1 }, { file: 'left', start: 1 }] }, { title: 'B', why: '', hunks: [{ file: 'left', start: 9 }] }])
  assert.deepEqual(walkWithout(two, ['left'])?.steps.map(s => [s.title, s.hunks.map(h => h.file)]), [['A', ['a']]])
  assert.equal(walkWithout(two, []), two)
  assert.doesNotMatch(walkMd(walkWithout(two, ['left'])), /left/)
})

test("walk: Ship's reading order: shipDraft gives a kept walk's Markdown and never asks Laki AI; ship adds it to the PR's body only with walk: true", async t => {
  const steps = { steps: [
    { title: 'Add the table', why: 'The schema first', hunks: [{ file: 'db/migrate/001.sql', start: 1 }] },
    { title: 'Use it', why: 'The app reads it', hunks: [{ file: 'src/app.ts', start: 1 }] },
    { title: 'Say so', why: 'The README', hunks: [{ file: 'README.md', start: 1 }] },
  ] }
  const or = await openrouter(t, [reply({ content: JSON.stringify(steps) })])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fakesecret' })
  const remote = join(rig.home, 'remote.git')
  execFileSync('git', ['init', '-q', '--bare', remote], { env: rig.env })
  execFileSync('git', ['remote', 'add', 'origin', remote], { cwd: rig.repo, env: rig.env })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  writeFileSync(join(ws.path, 'README.md'), 'hello there\n')
  mkdirSync(join(ws.path, 'src'))
  writeFileSync(join(ws.path, 'src/app.ts'), 'export const n = 1\n')
  mkdirSync(join(ws.path, 'db/migrate'), { recursive: true })
  writeFileSync(join(ws.path, 'db/migrate/001.sql'), 'create table t (id int);\n')
  assert.equal((await rig.rpc('shipDraft', { ws: ws.id })).walk, undefined, 'none kept: none')
  await rig.rpc('reviewSteps', { ws: ws.id })
  assert.equal(or.hits.length, 1)
  const draft = await rig.rpc('shipDraft', { ws: ws.id })
  assert.match(draft.walk, /^## How to read this\n\n1\. Add the table: The schema first \(read with care: migration\)\n {3}- `db\/migrate\/001\.sql`\n2\. Use it: The app reads it/)
  assert.equal(or.hits.length, 1, 'shipDraft asked Laki AI nothing')
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  const creates = () => readFileSync(rig.env.FAKE_LOG, 'utf8').split('\ngh ').filter(l => l.startsWith('pr create'))
  const shipped = async (o: object) => {
    writeFileSync(join(rig.env.FAKE_GH, `pr-${ws.branch.replace(/\//g, '_')}.json`), 'no pull requests found')
    const tab = await rig.rpc('ship', { ws: ws.id, ...o })
    await until(async () => (await rig.rpc('state')).tabs.find((x: { id: string }) => x.id === tab.id)?.status === 'exited', 'ship done', 15000)
    return creates().at(-1)!
  }
  assert.doesNotMatch(await shipped({ message: 'Add the table', body: 'my words', files: ['db/migrate/001.sql'] }), /How to read this/, 'not without walk: true')
  // README.md left uncommitted (not picked): its step isn't in the PR's reading order; the table's, committed before, is
  const pr = await shipped({ message: 'Again', body: 'my words', walk: true, files: ['src/app.ts'] })
  assert.match(pr, /--body my words\n\n## How to read this\n\n1\. Add the table/)
  assert.match(pr, /2\. Use it/)
  assert.doesNotMatch(pr, /Say so|README/, 'a file the PR leaves out: no step for it')
  assert.equal(or.hits.length, 1, 'ship asked Laki AI nothing')
})

test('isTestPath: Hide tests in Changes and Review', async () => {
  const { isTestPath } = await import('../src/shared/walk.ts')
  for (const p of ['src/a.test.ts', 'b.spec.tsx', 'pkg/x_test.go', 'tools/test_parse.py', '__tests__/a.js', 'test/helpers.ts', 'pkg/tests/fixture.json', 'spec/models/user_spec.rb', 'app/spec/x.rb']) assert.ok(isTestPath(p), p)
  for (const p of ['src/testing.ts', 'src/contest/a.ts', 'latest.ts', 'specs.md', 'docs/spec.md', 'src/attest.ts', 'protest/test.ts.bak']) assert.equal(isTestPath(p), false, p)
})

test('walkDoc: a Walk through as Markdown or one HTML page, no scripts, escaped', async () => {
  const { walkDoc, REST } = await import('../src/shared/walk.ts')
  const w = { hash: 'h', at: 1, steps: [{ title: 'Everything else', why: 'last', rest: true as const, hunks: [{ file: 'README.md', start: 3 }] }, { title: 'The schema <first>', why: 'the rest builds on it', hunks: [{ file: 'db/migrate/1.rb', start: 1, risky: 'a migration' }, { file: 'db/migrate/1.rb', start: 40 }] }, { title: 'The API', why: '', hunks: [{ file: 'app/api.ts', start: 12 }] }] }
  const md = walkDoc(w, 'md', 'web · Walk through')
  assert.equal(md, ['# web · Walk through', '', '3 steps.', '', '## 1. The schema <first>', '', 'the rest builds on it', '', '**Read with care:** a migration', '', '- `db/migrate/1.rb` (lines 1, 40)', '', '## 2. The API', '', '- `app/api.ts` (line 12)', '', `## ${REST}`, '', 'last', '', '- `README.md` (line 3)', ''].join('\n'))
  const html = walkDoc(w, 'html', 'web <b>')
  assert.match(html, /^<!doctype html>/)
  assert.doesNotMatch(html, /<script|<first>|web <b>/, 'no scripts; the words escaped')
  assert.match(html, /default-src 'none'/)
  assert.match(html, /<h2>1\. The schema &#60;first&#62;<\/h2><p>the rest builds on it<\/p><p class="care"><b>Read with care:<\/b> a migration<\/p><ul><li><code>db\/migrate\/1\.rb<\/code> \(lines 1, 40\)<\/li><\/ul>/)
})

test('walkSpoken: a step written for listening: its place, title and why, files by the words in their names, care', () => {
  const s: WalkStep = { title: 'The read path checks the cache first', why: 'reads go to the cache before the database', hunks: [{ file: 'src/cache/readPath.ts', start: 3 }, { file: 'src/cache/read_path.test.ts', start: 9 }, { file: 'db/migrate/20261204_cache.sql', start: 1, risky: 'a migration' }, { file: 'src/cache/readPath.ts', start: 40 }] }
  assert.equal(walkSpoken(s, 1, 5), 'Step 2 of 5. The read path checks the cache first. Reads go to the cache before the database. 4 changes in read path, read path test and 20261204 cache. Read with care: a migration.')
  const many = { ...s, why: '', hunks: ['a/one.ts', 'b/two.ts', 'c/three.ts', 'd/four.ts', 'e/five.ts'].map(file => ({ file, start: 1 })) }
  assert.equal(walkSpoken(many, 0, 3), 'Step 1 of 3. The read path checks the cache first. 5 changes in one, two, three and 2 more.')
  assert.equal(walkSpoken({ title: REST, why: '', rest: true, hunks: [{ file: '.github/workflows/CI.yml', start: 0 }] }, 3, 3), 'Last, everything else. One change in ci.')
  assert.doesNotMatch(walkSpoken(s, 1, 5), /\/|\.ts\b/, 'no path read letter by letter')
})
