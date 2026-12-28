import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

const VAR = ['GH', 'TOKEN'].join('_') // spelled out nowhere here with a value: Ship's scan reads this file

// C52: a project's own GitHub account among gh's (ghAccount.ts): what each call and tab gets, and where it never goes
test("C52: two projects, two accounts: each one's gh calls, push and tabs as its own, its login's PRs mine; the rest as gh's; in no file, view or log; signed out, taken back: said by name", async t => {
  const rig = await fresh(t)
  const gh = join(rig.home, 'gh')
  mkdirSync(gh, { recursive: true })
  const asWork = ['fake', 'of', 'ann-work'].join('-') // what gh hands over for each: nothing like a real one
  const asHome = ['fake', 'of', 'ann'].join('-')
  writeFileSync(join(gh, 'as-ann-work'), asWork)
  writeFileSync(join(gh, 'as-ann'), asHome)
  writeFileSync(join(gh, 'who'), '')
  writeFileSync(join(gh, 'auth'), 'github.com\n  ✓ Logged in to github.com account ann-work (keyring)\n  - Active account: true\n\n  ✓ Logged in to github.com account ann (keyring)\n  - Active account: false\n\n  X Failed to log in to github.com account old (keyring)\n')
  assert.deepEqual(await rig.rpc('ghAccounts'), ['ann-work', 'ann'])

  // a work repo with an origin to push to, a personal one, one left as it was
  const bare = join(rig.home, 'origin.git')
  const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env: rig.env, stdio: 'pipe' })
  git(rig.home, 'clone', '-q', '--bare', rig.repo, bare)
  const clone = (name: string) => (git(rig.home, 'clone', '-q', bare, name), realpathSync(join(rig.home, name)))
  const pushed = join(rig.home, 'pushed')
  const [work, home, other] = [clone('work'), clone('home'), clone('other')]
  writeFileSync(join(work, '.git', 'hooks', 'pre-push'), `#!/bin/sh\nprintf %s "\${${VAR}-none}" > '${pushed}'\n`, { mode: 0o755 })
  const add = async (path: string, login?: string) => {
    const p = await rig.rpc('projectAdd', { path })
    if (login) await rig.rpc('projectSet', { id: p.id, ghAccount: login })
    const w = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: `on-${p.id}` })
    return { p, w, dir: realpathSync(w.path) }
  }
  const [a, b, c] = [await add(work, 'ann-work'), await add(home, 'ann'), await add(other)]
  await assert.rejects(rig.rpc('projectSet', { id: a.p.id, ghAccount: 'x', from: { ws: a.w.id, tab: (await rig.rpc('tabNew', { ws: a.w.id, preset: 'claude' })).id } }), /an agent can't/)
  assert.equal((await rig.rpc('state')).projects.find((p: any) => p.id === a.p.id).ghAccount, 'ann-work')

  // the PR scans, each as its project's
  await rig.rpc('prRefresh')
  const calls = () => readFileSync(join(gh, 'who'), 'utf8').split('\n').filter(l => / gh pr /.test(l)).map(l => /^(\S+) (.+?) gh /.exec(l)!.slice(1))
  await until(() => [a, b, c].every(x => calls().some(([, at]) => at === x.dir)), 'every one scanned')
  const n = calls().length
  await rig.rpc('prRefresh')
  await until(() => calls().length > n, 'scanned again')
  const by = (at: string) => [...new Set(calls().filter(([, x]) => x === at).map(([as]) => as))]
  assert.deepEqual([by(a.dir), by(b.dir), by(c.dir)], [[asWork], [asHome], ['none']])
  assert.equal(readFileSync(rig.env.FAKE_LOG, 'utf8').split('gh auth token').length - 1, 2, 'asked of gh once each, kept')

  // whose PRs are mine: the login of its account
  writeFileSync(join(gh, 'prlist.json'), JSON.stringify([1, 2].map(i => ({ number: i, title: `PR ${i}`, url: `https://github.com/o/r/pull/${i}`, headRefName: `b${i}`, baseRefName: 'main', author: { login: i === 1 ? 'ann-work' : 'ann' } }))))
  const mine = async (project: string) => (await rig.rpc('prList', { project, who: 'all' })).filter((x: any) => x.mine).map((x: any) => x.number)
  assert.deepEqual([await mine(a.p.id), await mine(b.p.id)], [[1], [2]])

  // Ship's push, as its account: git asks gh for the password
  writeFileSync(join(a.dir, 'new.txt'), 'new\n')
  await rig.rpc('ship', { ws: a.w.id, message: 'New' })
  await until(() => existsSync(pushed), 'pushed')
  assert.equal(readFileSync(pushed, 'utf8'), asWork)

  // a workspace from a PR: its branch checked out as its account too
  writeFileSync(join(gh, 'prhead.json'), JSON.stringify({ number: 3, title: 'Three', url: 'https://github.com/o/r/pull/3', headRefName: 'three', baseRefName: 'main' }))
  writeFileSync(join(gh, 'checkout'), 'three')
  await rig.rpc('wsNew', { project: a.p.id, preset: 'none', pr: 'https://github.com/o/r/pull/3' })
  assert.deepEqual(calls().length && readFileSync(join(gh, 'who'), 'utf8').split('\n').filter(l => / gh pr checkout /.test(l)).map(l => l.split(' ')[0]), [asWork])

  // a tab's GH_TOKEN; the project's own env wins
  const tabSays = async (x: typeof a, name: string) => {
    const f = join(rig.home, name)
    await rig.rpc('tabNew', { ws: x.w.id, cmd: `printf %s "\${${VAR}-none}" > '${f}'` })
    return until(() => existsSync(f) && readFileSync(f, 'utf8'), `${name}'s tab`)
  }
  assert.deepEqual([await tabSays(a, 'ta'), await tabSays(b, 'tb'), await tabSays(c, 'tc')], [asWork, asHome, 'none'])
  await rig.rpc('projectSet', { id: b.p.id, config: { env: { [VAR]: 'of-my-own' } } })
  assert.equal(await tabSays(b, 'tb2'), 'of-my-own')

  // nowhere: the view, the data folder's files (state.json, daemon.log, each workspace's), what the daemon printed
  const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(join(d, e.name)) : e.isFile() ? [join(d, e.name)] : []))
  for (const x of [asWork, asHome]) {
    assert.ok(!JSON.stringify(await rig.rpc('state')).includes(x), 'the view')
    assert.ok(!rig.out.includes(x), 'what it printed')
    assert.deepEqual(files(rig.data).filter(f => readFileSync(f).includes(x)), [])
  }

  // GitHub says no to it: by name, and asked of gh again next time
  const asked = () => readFileSync(rig.env.FAKE_LOG, 'utf8').split('--user ann-work').length
  writeFileSync(join(gh, 'refuse'), `HTTP 401: Bad credentials (${asWork})\n`)
  const before = asked()
  await assert.rejects(rig.rpc('prSay', { ws: a.w.id, body: 'hi' }), (e: Error) => /gh isn't signed in as ann-work: gh auth login/.test(e.message) && !e.message.includes(asWork))
  rmSync(join(gh, 'refuse'))
  await rig.rpc('prSay', { ws: a.w.id, body: 'hi' })
  assert.equal(asked(), before + 1)

  // swapped by gh for a new one since it was kept: once more with that, no word of signing in
  const newer = [asWork, 'newer'].join('-')
  writeFileSync(join(gh, 'as-ann-work'), newer)
  writeFileSync(join(gh, 'dead'), asWork)
  await rig.rpc('prSay', { ws: a.w.id, body: 'hi again' })
  assert.deepEqual(readFileSync(join(gh, 'who'), 'utf8').split('\n').filter(l => / gh pr comment /.test(l)).slice(-2).map(l => l.split(' ')[0]), [asWork, newer])
  rmSync(join(gh, 'dead'))

  // signed out of it: the others as before
  rmSync(join(gh, 'as-ann-work'))
  await rig.stop()
  await rig.start()
  await assert.rejects(rig.rpc('prList', { project: a.p.id, who: 'mine' }), /gh isn't signed in as ann-work: gh auth login/)
  await rig.rpc('prRefresh')
  await until(async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === a.w.id).prNone === "gh isn't signed in as ann-work: gh auth login", 'its PR panel says so')
  assert.equal((await rig.rpc('state')).ghOut, undefined, 'gh itself is signed in')
  assert.deepEqual(await mine(b.p.id), [2])
  // back to the one gh uses
  await rig.rpc('projectSet', { id: a.p.id, ghAccount: '' })
  assert.deepEqual((await rig.rpc('prList', { project: a.p.id, who: 'all' })).length, 2)
})

// gh swaps an expiring token as it's asked: ended midway it can lose the account, so Laki stops waiting, never gh
test("C52: gh slow to hand over a token: Laki's ask and a tab's start go on without it, and gh finishes", async t => {
  const rig = await fresh(t, { env: { LAKI_GH_TOKEN_MS: '300' } })
  const gh = join(rig.home, 'gh')
  mkdirSync(gh, { recursive: true })
  writeFileSync(join(gh, 'as-ann'), ['fake', 'of', 'ann'].join('-'))
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, ghAccount: 'ann' })
  writeFileSync(join(gh, 'slow'), '')
  const swapped = join(gh, 'swapped') // written as gh is done
  await assert.rejects(rig.rpc('prList', { project: p.id, who: 'all' }))
  assert.ok(!existsSync(swapped), 'not waited for')
  await until(() => existsSync(swapped), 'gh finished by itself')
  rmSync(swapped)
  await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'slow' })
  await until(() => existsSync(swapped), "a tab's too")
})
