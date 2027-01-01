// Update description (ship.ts shipBody): Ship keeps the body of a PR it made and the diff's size then; the diff grown
// by a third, the sheet's draft says so; the new body goes on the PR (gh pr edit) only while the PR's is the one Laki
// wrote, else only with the user's pick (replace), never an agent's; laki ship --update-body does the same
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'
import { msgOf, msgParts } from '../src/shared/prTemplate.ts'
import { shipChecks, proofRenewed, shipDone, shipEdited, type ShipKept, shipOver } from '../src/renderer/src/text.ts'

test("Update description: an unchanged diff offers nothing, a grown one does; a hand-edited body stays until the user picks", async t => {
  const rig = await fresh(t)
  const git = (...a: string[]) => execFileSync('git', a, { cwd: rig.repo, env: rig.env })
  const remote = join(rig.home, 'remote.git')
  execFileSync('git', ['init', '-q', '--bare', remote], { env: rig.env })
  git('remote', 'add', 'origin', remote)
  git('push', '-q', 'origin', 'HEAD:main')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'body' })
  const pr = (body: string) => JSON.stringify({ number: 7, state: 'OPEN', url: 'https://github.com/o/r/pull/7', title: 'Add a', body, statusCheckRollup: [] })
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found') // no PR until gh pr create makes one
  writeFileSync(join(rig.env.FAKE_GH, 'pr-made.json'), pr('First words'))
  writeFileSync(join(ws.path, 'a.txt'), '1\n2\n3\n')
  const s = await rig.rpc('ship', { ws: ws.id, message: 'Add a', title: 'Add a', body: 'First words' })
  const x = await until(async () => (y => y?.status === 'exited' && y)((await rig.rpc('state')).tabs.find((y: { id: string }) => y.id === s.id)), 'ship done', 15000)
  assert.equal(x.code, 0, await rig.screen(s.id))
  const kept = await until(async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id).prBody, 'the body kept')
  assert.deepEqual({ ...kept, hash: undefined }, { pr: 7, files: 1, lines: 3, hash: undefined })

  // unchanged: nothing offered
  assert.equal((await rig.rpc('shipDraft', { ws: ws.id })).grown, undefined)
  // grown by a third or more: offered, the PR's body and the draft
  writeFileSync(join(ws.path, 'b.txt'), 'b\n')
  writeFileSync(join(ws.path, 'c.txt'), 'c\n')
  execFileSync('git', ['add', '-A'], { cwd: ws.path, env: rig.env })
  execFileSync('git', ['commit', '-qm', 'b and c'], { cwd: ws.path, env: rig.env })
  assert.deepEqual((await rig.rpc('shipDraft', { ws: ws.id })).grown, { was: { files: 1, lines: 3 }, now: { files: 3, lines: 5 } })
  const r = await rig.rpc('shipBody', { ws: ws.id })
  assert.deepEqual([r.current, r.edited], ['First words', false])
  await rig.rpc('shipBody', { ws: ws.id, body: 'New words' })
  const edits = () => readFileSync(rig.env.FAKE_LOG, 'utf8').split('\n').filter(l => l.startsWith('gh pr edit'))
  assert.deepEqual(edits(), ['gh pr edit --body=New words -R github.com/o/r -- https://github.com/o/r/pull/7'])
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), pr('New words'))
  assert.equal((await rig.rpc('shipDraft', { ws: ws.id })).grown, undefined, 'its size kept anew')

  // edited by hand: shown, not replaced without the pick; an agent can't pick
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), pr('Hand words'))
  const r2 = await rig.rpc('shipBody', { ws: ws.id })
  assert.deepEqual([r2.current, r2.edited], ['Hand words', true])
  await assert.rejects(rig.rpc('shipBody', { ws: ws.id, body: 'Newer' }), /isn't the one Laki wrote/)
  const cli = await rig.cli('ship', ws.id, '--update-body', '--body', 'Newer')
  assert.equal(cli.code, 1)
  assert.match(cli.out + cli.err, /someone edited it[\s\S]*Hand words[\s\S]*Newer[\s\S]*--replace/)
  const tab = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  await assert.rejects(rig.rpc('shipBody', { ws: ws.id, body: 'Newer', replace: true, from: { ws: ws.id, tab: tab.id } }), /user's pick/)
  assert.equal(edits().length, 1)
  const ok = await rig.cli('ship', ws.id, '--update-body', '--body', 'Newer', '--replace')
  assert.equal(ok.code, 0, ok.err)
  assert.equal(edits().at(-1), 'gh pr edit --body=Newer -R github.com/o/r -- https://github.com/o/r/pull/7')
})

test('Closes #n: a workspace from an issue of its repo ships a body ending in it; --no-close, a body that says fixes #42 and another repo\'s issue add none', async t => {
  const { closesSaid, issueOfRemote, withCloses, withoutCloses } = await import('../src/shared/prTemplate.ts')
  assert.equal(withoutCloses(`${withCloses('Words', 42)}\n\n## Checked by Laki\n\nok`, 42), 'Words\n\n## Checked by Laki\n\nok', 'the line out with the proof after it')
  assert.equal(withoutCloses('Closes #420', 42), 'Closes #420')
  assert.ok(issueOfRemote('https://gitlab.com/acme/web/shop/-/issues/5', ['git@gitlab.com:acme/web/shop.git']), "a GitLab subgroup's")
  assert.ok(issueOfRemote('https://github.com/O/R/issues/5', ['https://github.com/o/r', 'x']))
  assert.ok(!issueOfRemote('https://github.com/o/r/issues/5', ['git@github.com:o/r2.git', '/tmp/remote.git']))
  assert.equal(withCloses('## Task\n\nFix it\n', 42), '## Task\n\nFix it\n\nCloses #42')
  assert.equal(withCloses('', 42), 'Closes #42')
  for (const said of ['Fixes #42', 'this resolved #42.', 'closes: #42', 'CLOSE #42']) assert.ok(closesSaid(said, 42), said)
  assert.ok(!closesSaid('fixes #420', 42) && !closesSaid('see #42', 42))
  assert.equal(withoutCloses(withCloses('Words', 42), 42), 'Words')

  const rig = await fresh(t)
  const git = (...a: string[]) => execFileSync('git', a, { cwd: rig.repo, env: rig.env })
  const remote = join(rig.home, 'remote.git')
  execFileSync('git', ['init', '-q', '--bare', remote], { env: rig.env })
  git('remote', 'add', 'origin', 'https://github.com/o/r.git') // o/r's, as set; pushed to the bare one (insteadOf)
  git('config', `url.${remote}.insteadOf`, 'https://github.com/o/r.git')
  git('push', '-q', 'origin', 'HEAD:main')
  const gh = rig.env.FAKE_GH
  mkdirSync(gh, { recursive: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  writeFileSync(join(gh, 'issue.json'), JSON.stringify({ number: 42, title: 'Login loops', body: 'Sign in twice.', url: 'https://github.com/o/r/issues/42' }))
  const ws = await rig.rpc('wsNew', { project: p.id, issue: '42', preset: 'none' })
  assert.deepEqual((await rig.rpc('shipDraft', { ws: ws.id })).closes, { number: 42, title: 'Login loops' })
  const log = () => readFileSync(rig.env.FAKE_LOG, 'utf8')
  const ship = async (o: object, file: string) => {
    writeFileSync(join(gh, 'pr.json'), 'no pull requests found') // gh pr create each time
    writeFileSync(join(ws.path, file), `${file}\n`)
    const s = await rig.rpc('ship', { ws: ws.id, message: `Add ${file}`, ...o })
    const x = await until(async () => (y => y?.status === 'exited' && y)((await rig.rpc('state')).tabs.find((y: { id: string }) => y.id === s.id)), 'ship done', 15000)
    assert.equal(x.code, 0, await rig.screen(s.id))
    return log().split('gh pr create').at(-1)!
  }
  assert.match(await ship({}, 'a.txt'), /^ --title Add a\.txt --body ## Changes\n\n- Add a\.txt\n\n1 file, \+1, -0\n\nCloses #42 --head /)
  assert.match(await ship({ close: false }, 'b.txt'), /^ --fill/, '--no-close: gh fills it as before')
  assert.match(await ship({ title: 'Fix', body: 'This fixes #42 for good' }, 'c.txt'), /^ --title Fix --body This fixes #42 for good --head /)
  assert.deepEqual([(await rig.cli('ship', ws.id, '-m', 'x', '--no-close', '--json')).code], [0])

  writeFileSync(join(gh, 'issue.json'), JSON.stringify({ number: 5, title: 'Elsewhere', body: '', url: 'https://github.com/other/x/issues/5' }))
  const other = await rig.rpc('wsNew', { project: p.id, issue: 'https://github.com/other/x/issues/5', preset: 'none' })
  assert.equal((await rig.rpc('shipDraft', { ws: other.id })).closes, undefined, "another repo's issue: no tick")
})

test("the ticket's key in Ship's PR title: drafted, not when the branch has it, not with the setting off; the commit message stays plain", async t => {
  const rig = await fresh(t, { env: { LAKI_TICKET_TICK_MS: '300' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ticket = 'echo "ENG-412 Login loops"'
  await rig.rpc('projectSet', { id: p.id, config: { ticket } })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'Fix the login' })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'eng-412-fix' })
  const c = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'eng-4120-x' }) // another key's branch
  assert.match(b.branch, /eng-412-fix/)
  await rig.rpc('wsSet', { id: b.id, name: 'Fix it' }) // its branch keeps the key
  for (const w of [a, b, c]) await until(async () => (await rig.rpc('state')).workspaces.find((x: { id: string; ticket?: unknown }) => x.id === w.id && x.ticket), 'its ticket', 8000)
  for (const w of [a, b, c]) writeFileSync(join(w.path, 'x.txt'), 'x\n')
  assert.equal((await rig.rpc('shipDraft', { ws: c.id })).title, 'ENG-412: Changes on laki/eng-4120-x', 'ENG-412 whole, not in eng-4120')
  const da = await rig.rpc('shipDraft', { ws: a.id })
  assert.deepEqual([da.title, da.message], ['ENG-412: Changes on laki/fix-the-login', 'Changes on laki/fix-the-login'])
  assert.equal((await rig.rpc('shipDraft', { ws: b.id })).title, 'Fix it')
  await rig.rpc('projectSet', { id: p.id, config: { ticket, ticketTitle: false } })
  assert.equal((await rig.rpc('shipDraft', { ws: a.id })).title, 'Changes on laki/fix-the-login')
})

test("commit trailers: a project's lines end Ship's commit once, {{agent}} filled; one the message has isn't doubled; a malformed one is refused", async t => {
  const { withTrailers, trailersToAdd } = await import('../src/shared/prTemplate.ts')
  const so = 'Signed-off-by: Ana <ana@example.com>'
  assert.equal(withTrailers('Fix it\n', [so]), `Fix it\n\n${so}`)
  assert.equal(withTrailers('Fix it\n\nRefs: ENG-1', [so]), `Fix it\n\nRefs: ENG-1\n${so}`, 'in the trailers already there')
  assert.equal(withTrailers(`Fix it\n\nsigned-off-by: Ana <ana@example.com>`, [so]), `Fix it\n\nsigned-off-by: Ana <ana@example.com>`)
  assert.deepEqual(trailersToAdd('Fix it\n\nSigned-off-by: Bo <bo@example.com>', [so]), [so], 'another value: added')

  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await assert.rejects(rig.rpc('projectSet', { id: p.id, config: { trailers: ['Signed off by Ana'] } }), /commit trailer "Signed off by Ana"\? one line, Token: value/)
  await assert.rejects(rig.rpc('projectSet', { id: p.id, config: { trailers: ['A: 1', 'B: 2', 'C: 3', 'D: 4', 'E: 5', 'F: 6'] } }), /5 at most/)
  await rig.rpc('projectSet', { id: p.id, config: { trailers: [so, 'Co-Authored-By: {{agent}} <noreply@example.com>', 'Refs: {{nope}}', ''] } }) // a variable with no value: that line out
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'tr' })
  const tab = await until(async () => (await rig.rpc('state')).tabs.find((x: { workspace: string; kind: string }) => x.workspace === ws.id && x.kind === 'agent'), 'its agent')
  const all = [so, 'Co-Authored-By: Claude Code <noreply@example.com>']
  const trailers = () => execFileSync('git', ['log', '-1', '--format=%(trailers)'], { cwd: ws.path, env: rig.env }).toString().trim().split('\n')
  const ship = async (message: string, file: string) => {
    writeFileSync(join(ws.path, file), `${file}\n`)
    const s = await rig.rpc('ship', { ws: ws.id, message, mode: 'commit' })
    const x = await until(async () => (y => y?.status === 'exited' && y)((await rig.rpc('state')).tabs.find((y: { id: string }) => y.id === s.id)), 'ship done', 15000)
    assert.equal(x.code, 0, await rig.screen(s.id))
  }
  writeFileSync(join(ws.path, 'a.txt'), 'a\n')
  assert.deepEqual((await rig.rpc('shipDraft', { ws: ws.id })).trailers, all, `the sheet's + line (${tab.id})`)
  await ship('Add a', 'a.txt')
  assert.deepEqual(trailers(), all)
  await ship(`Add b\n\n${so}`, 'b.txt')
  assert.deepEqual(trailers(), all, 'the one it had, once')
  // U189: with a body: a blank line before it, the trailers after it
  await ship(msgOf('Add c', 'It was missing.\nNobody noticed.'), 'c.txt')
  assert.equal(execFileSync('git', ['log', '-1', '--format=%B'], { cwd: ws.path, env: rig.env }).toString().trim(), `Add c\n\nIt was missing.\nNobody noticed.\n\n${all.join('\n')}`)
})

test('U103: the Ship sheet opened again: your title and body over the new draft, the rest as the draft says; a file gone is dropped, a new one ticked', () => {
  const draft = { message: 'Add a', title: 'Add a', body: '', base: 'main', reviewers: '', draft: false, off: [] }
  const kept = shipEdited({ ...draft, title: 'A total', body: 'Why', off: ['gone.txt', 'b.txt'] }, draft)
  assert.deepEqual(kept, { title: 'A total', body: 'Why', off: ['gone.txt', 'b.txt'] })
  const next = { ...draft, message: 'Add a and c', title: 'Add a and c' }
  assert.deepEqual(shipOver(next, kept, ['a.txt', 'b.txt', 'c.txt']), { ...next, title: 'A total', body: 'Why', off: ['b.txt'] })
  assert.deepEqual([shipEdited(draft, draft), shipOver(next, {}, ['a.txt'])], [{}, next])
  assert.deepEqual(shipEdited({ ...draft, draft: true, reviewers: 'ann' }, draft), { draft: true, reviewers: 'ann' })
})

test("U103: the kept words go with a ship that ended well, never with one that failed or whose tab was closed; the Done check's section is the current one", () => {
  const kept = new Map<string, ShipKept>([['a', { fields: { title: 'A' }, tab: 't1' }], ['b', { fields: { title: 'B' }, tab: 't2' }], ['c', { fields: { title: 'C' } }]])
  shipDone([{ id: 't1' }, { id: 't2' }], kept) // both at work
  assert.equal(kept.size, 3)
  shipDone([{ id: 't1', code: 0 }, { id: 't2', code: 1 }], kept)
  shipDone([], kept) // both tabs closed
  const asked: string[][] = []
  shipDone([{ id: 't9', code: 0 }], new Map<string, ShipKept>([['w9', { fields: { reviewers: 'ann,bob' }, tab: 't9', project: 'shop' }]]), (...x) => void asked.push(x)) // U188
  assert.deepEqual(asked, [['shop', 'ann,bob']])
  assert.deepEqual([...kept.keys()], ['b', 'c'])
  assert.deepEqual([proofRenewed('Why\n\n4 passed', '4 passed', '5 passed for $5'), proofRenewed('Why\n\n4 passed', '4 passed')], ['Why\n\n5 passed for $5', 'Why'])
})

test('V94: what the Ship sheet says first: a chip each, what is in the way before what runs, what is fine last', () => {
  const of = (o: Partial<Parameters<typeof shipChecks>[0]>) => shipChecks({ overlaps: 0, behind: 0, base: 'main', ...o }).map(x => `${x.tone} ${x.text}${x.act ? ` [${x.act}]` : ''}`)
  assert.deepEqual(of({ check: 'passed' }), ['ok Done check passed', 'ok No overlaps', 'ok Up to date with main'])
  assert.deepEqual(of({}), ['ok No overlaps', 'ok Up to date with main'], 'no Done check: nothing of it')
  assert.deepEqual(of({ check: 'failed', overlaps: 1, behind: 2 }), ['bad Done check failed', 'warn 1 overlap with other work [See them]', 'warn 2 commits behind main [Update from main]'])
  assert.equal(of({ check: 'known' })[0], 'warn Done check red, not by this branch', 'F172')
  assert.deepEqual(of({ check: 'checking', behind: 1 }), ['warn 1 commit behind main [Update from main]', 'run Done check running', 'ok No overlaps'])
  assert.deepEqual(of({ check: 'over', grown: { was: { files: 2, lines: 30 }, now: { files: 9, lines: 400 } }, files: 20 }), ['bad Done check failed', 'warn PR description written at 2 files, 30 lines; now 9, 400 [Update description]', 'plain 20 files in one PR [Split into stack…]', 'ok No overlaps', 'ok Up to date with main'])
})

test('U189: a commit message in two parts and back: no body as it was, CRLF, trailers in the body, a paste of several lines', () => {
  assert.deepEqual(msgParts('Fix it'), { subject: 'Fix it', body: '' })
  assert.deepEqual(msgParts('Fix it\r\n\r\nWhy.\r\nMore.'), { subject: 'Fix it', body: 'Why.\nMore.' })
  assert.deepEqual(msgParts('Fix it\nWhy, with no blank line'), { subject: 'Fix it', body: 'Why, with no blank line' })
  assert.equal(msgOf('Fix it', '  \n'), 'Fix it')
  for (const m of ['Fix it', 'Fix it\n\nWhy.\n\nRefs: ENG-1', '', '\n\nonly a body']) assert.equal((p => msgOf(p.subject, p.body))(msgParts(m)), m)
})
