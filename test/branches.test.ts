// F279: every session's branch in one call (daemon/branchRows.ts wsOverview), and an update of many, a wsUpdate each
// (shared/branches.ts): clean ones merged, an agent asked only where it conflicts, the rest skipped with why
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { type BranchRow, bulkDo, bulkText, bulkUpdate, type Overview, overviewText } from '../src/shared/branches.ts'
import { type Rpc, tools } from '../src/shared/tools.ts'
import { fresh, until } from './helpers.ts'

test('F279: what an update of many does with a row', () => {
  const row = (o: Partial<BranchRow> = {}): BranchRow => ({ ws: 'a', name: 'a', project: 'p', branch: 'laki/a', base: 'origin/main', behind: 2, clean: true, tabs: [], active: 0, ...o })
  const agent = (status: string, o = {}) => ({ id: 't', name: 'claude', agent: 'claude', status, ...o })
  const did = (o?: Partial<BranchRow>) => (x => `${x.do}: ${x.why}`)(bulkDo(row(o)))
  assert.equal(did(), 'merge: git merge origin/main')
  assert.equal(did({ clean: undefined }), 'merge: git merge origin/main', "git couldn't say: it tries, and puts back what stops")
  assert.equal(did({ behind: 0 }), 'skip: up to date')
  assert.equal(did({ base: undefined }), 'skip: no base branch')
  assert.equal(did({ dirty: 3 }), 'skip: 3 files not committed')
  assert.equal(did({ op: 'rebase' }), 'skip: a rebase is paused there')
  assert.equal(did({ tabs: [agent('running')] }), 'skip: claude is at work')
  assert.equal(did({ tabs: [agent('running', { me: true })] }), 'merge: git merge origin/main', "the agent's own turn asks")
  assert.equal(did({ tabs: [agent('waiting')], clean: false }), 'skip: claude waits for your answer')
  assert.equal(did({ clean: false, conflicts: ['x', 'y'], more: 1 }), 'skip: conflicts in 3 files, and no agent there')
  assert.equal(did({ clean: false, conflicts: ['x'], tabs: [agent('idle', { asleep: true })] }), 'ask: conflicts in 1 file: its agent is asked')
  assert.equal(did({ far: true, says: 'on an SSH host: not read here' }), 'skip: on an SSH host: not read here')
  assert.equal(did({ says: 'fetching origin/main: gone' }), 'skip: fetching origin/main: gone')
  // 25 sessions in one short answer, a line each
  const text = overviewText({ rows: Array.from({ length: 25 }, (_, i) => row({ ws: `w${i}`, name: `w${i}`, tabs: [agent('idle')] })) })
  assert.ok(text.split('\n').length === 25 && text.length < 4000, String(text.length))
})

test('F279: laki_update_branch of many: an empty list beside only is none given; a rebase of many is refused', async () => {
  const asked: [string, unknown][] = []
  const tool = tools((async (m: string, p: unknown) => (asked.push([m, p]), { rows: [] })) as unknown as Rpc).find(x => x.name === 'laki_update_branch')!
  await tool.run({ ws: '', list: [], only: 'behind', rebase: false })
  assert.deepEqual(asked, [['wsOverview', { only: 'behind' }]])
  await assert.rejects(async () => tool.run({ ws: '', list: [] }), /ws, or for many: list or only/)
  await assert.rejects(async () => tool.run({ only: 'behind', rebase: true }), /one ws at a time/)
})

test('F279: the overview after one fetch, its filters, a bulk update; no message to a clean one, none woken; an agent\'s own only', async t => {
  const rig = await fresh(t)
  const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env: rig.env, encoding: 'utf8' }).trim()
  writeFileSync(join(rig.repo, 'same.txt'), 'one\n')
  git(rig.repo, 'add', '.'), git(rig.repo, 'commit', '-qm', 'same')
  const bare = join(rig.home, 'origin.git')
  git(rig.home, 'clone', '-q', '--bare', rig.repo, bare)
  git(rig.repo, 'remote', 'add', 'origin', bare), git(rig.repo, 'fetch', '-q', 'origin')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const make = async (name: string) => (await rig.rpc('wsNew', { project: p.id, base: 'origin/main', name, preset: 'claude' })) as { id: string; path: string }
  const [clean, conflict, dirty, busy, asleep] = [await make('clean'), await make('conflict'), await make('dirty'), await make('busy'), await make('asleep')]
  const tab = async (id: string) => until(() => rig.tab(id), 'its agent')
  for (const w of [clean, conflict, dirty, busy, asleep]) {
    const x = await tab(w.id)
    if (w === busy) {
      // A running hook alone goes idle on a quiet screen. The fake's slow turn lasts until Esc.
      await rig.rpc('send', { target: x.id, text: 'slow' })
      await until(async () => (await rig.screen(x.id)).includes('esc to interrupt'), 'busy working')
    }
    await rig.rpc('hook', { tab: x.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x', session_id: `chat-${w.id}` } })
    if (w !== busy) await rig.rpc('hook', { tab: x.id, state: 'done', payload: { last_assistant_message: 'done', session_id: `chat-${w.id}` } })
    await until(async () => (await rig.tab(w.id)).status === (w === busy ? 'running' : 'idle'), `${w.id} ready`)
  }
  await rig.rpc('tabSleep', { tab: (await tab(asleep.id)).id })
  writeFileSync(join(conflict.path, 'same.txt'), 'theirs\n'), git(conflict.path, 'commit', '-qam', 'theirs')
  writeFileSync(join(dirty.path, 'note.txt'), 'x')
  // someone pushes to main
  const other = join(rig.home, 'other')
  git(rig.home, 'clone', '-q', bare, other)
  writeFileSync(join(other, 'same.txt'), 'two\n'), writeFileSync(join(other, 'new.txt'), 'new\n')
  git(other, 'add', '.'), git(other, 'commit', '-qm', 'moved'), git(other, 'push', '-q', 'origin', 'HEAD:main')
  // each git fetch counted
  const count = join(rig.home, 'fetches')
  mkdirSync(join(rig.home, 'bin'), { recursive: true })
  const real = execFileSync('/usr/bin/which', ['git'], { encoding: 'utf8' }).trim()
  writeFileSync(join(rig.home, 'bin/git'), `#!/bin/sh\ncase " $* " in *" fetch "*) echo "$*" >> ${count} ;; esac\nexec ${real} "$@"\n`)
  chmodSync(join(rig.home, 'bin/git'), 0o755)
  const o: Overview = await rig.rpc('wsOverview', {})
  assert.equal(readFileSync(count, 'utf8').trim().split('\n').length, 1, 'one fetch for the repository')
  rmSync(join(rig.home, 'bin/git'))
  const row = (l: Overview, id: string) => l.rows.find(r => r.ws === id)!
  assert.deepEqual([clean, conflict, dirty, busy].map(w => (r => [r.behind, r.ahead, r.dirty, r.clean, r.conflicts])(row(o, w.id))), [[1, 0, 0, true, undefined], [1, 1, 0, false, ['same.txt']], [1, 0, 1, true, undefined], [1, 0, 0, true, undefined]])
  assert.equal(row(o, asleep.id).tabs[0].asleep, true)
  const ids = async (only: string) => ((await rig.rpc('wsOverview', { only })) as Overview).rows.map(r => r.ws).sort()
  assert.deepEqual([await ids('conflict'), await ids('dirty'), (await ids('behind')).length], [[conflict.id], [dirty.id], 5])
  // an agent sees its own, updates its own
  const from = { ws: clean.id, tab: (await rig.tab(clean.id)).id }
  const mine: Overview = await rig.rpc('wsOverview', { from })
  assert.deepEqual([mine.rows.map(r => r.ws), mine.others], [[clean.id], 4])
  const theirs = await bulkUpdate((m, q) => rig.rpc(m, { ...q, from }), [row(o, asleep.id)])
  assert.deepEqual(theirs.map(x => [x.did, x.why]), [['failed', 'an agent can update its own workspace only']])
  // the daemon looks again: a row as it was a while ago doesn't get past it
  await assert.rejects(rig.rpc('wsUpdate', { ws: dirty.id, bulk: true }), /1 file not committed/)
  await assert.rejects(rig.rpc('wsUpdate', { ws: busy.id, bulk: true }), /is at work/)
  const said = async (id: string) => rig.screen((await rig.tab(id)).id)
  const done = await bulkUpdate((m, q) => rig.rpc(m, q), o.rows)
  const by = Object.fromEntries(done.map(x => [x.ws, [x.did, x.why]]))
  assert.deepEqual(by, { [clean.id]: ['merged', 'origin/main'], [asleep.id]: ['merged', 'origin/main'], [conflict.id]: ['asked', 'conflicts in 1 file'], [dirty.id]: ['skipped', '1 file not committed'], [busy.id]: ['skipped', 'claude: x is at work'] })
  assert.match(bulkText(done), /Nothing was pushed\./)
  assert.ok(existsSync(join(clean.path, 'new.txt')) && existsSync(join(asleep.path, 'new.txt')) && !existsSync(join(dirty.path, 'new.txt')))
  await until(async () => (await said(conflict.id)).includes('merging it in conflicts'), 'its agent asked')
  for (const w of [clean, dirty, busy]) assert.doesNotMatch(await said(w.id), /merging it in conflicts|git merge/)
  assert.equal((await rig.tab(asleep.id)).asleep, true, 'not woken')
  assert.equal(git(bare, 'branch', '--list', '*clean*'), '', 'nothing pushed')
  // the CLI: a line each; many only planned without --yes
  assert.match((await rig.cli('branches', '--behind')).out, /busy \[busy\].*1 behind origin\/main.*claude: x running/)
  assert.match((r => r.out + r.err)(await rig.cli('update', '--behind', '--rebase', '--yes')), /--rebase: one workspace at a time/)
  assert.match((r => r.out + r.err)(await rig.cli('update', busy.id, '--rebase')), /is at work in/, 'one, rebased: its own path, not a plan of many')
  assert.match((await rig.cli('update', '--behind')).out, /dirty \[dirty\]: skipped: 1 file not committed[\s\S]*|skipped/)
  // a base gone from the remote: said in its rows, the call goes on
  git(bare, 'branch', '-m', 'main', 'trunk')
  const lost: Overview = await rig.rpc('wsOverview', {})
  assert.match(row(lost, clean.id).says ?? '', /^fetching origin\/main: /)
  assert.equal(bulkDo(row(lost, dirty.id)).do, 'skip')
})
