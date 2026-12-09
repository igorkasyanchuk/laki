// #2: build output of idle workspaces cleared (buildOut.ts, through diskTidy 'build'): only git-ignored folders of the
// list, inside the worktree (never a link out of it), not written in 3 days, not where an agent works; Xcode's
// DerivedData of an idle worktree and of a deleted one, never another app's or the shared caches
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

test('build output: the idle worktree’s ignored build folders and DerivedData go; links, tracked, recent, busy and others stay', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', name: 'alpha' })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', name: 'beta' })
  for (const w of [a, b]) await until(async () => (await rig.tab(w.id))?.status === 'idle', 'idle')
  const path = async (id: string) => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === id).path as string
  const [pa, pb] = [await path(a.id), await path(b.id)]
  const now = Date.now() + 4 * 86400e3 // the sweep's clock: 4 days on
  const old = (Date.now() - 86400e3) / 1000
  const make = (dir: string, at = old) => {
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'out.o'), 'x'.repeat(4096))
    utimesSync(join(dir, 'out.o'), at, at)
    utimesSync(dir, at, at)
  }
  const outside = join(rig.home, 'outside')
  for (const root of [pa, pb]) {
    writeFileSync(join(root, '.gitignore'), 'ios/build/\n.next/\nandroid/\n.turbo/\n.svelte-kit/\n')
    make(join(root, 'ios/build'))
    make(join(root, '.next'))
    make(join(root, 'target')) // not ignored: stays
    make(join(root, '.turbo'), (now - 3600e3) / 1000) // written an hour before the sweep: stays
  }
  make(outside)
  make(join(pa, '.svelte-kit')) // ignored, but a file in it tracked (git add -f): stays
  execFileSync('git', ['-C', pa, 'add', '-f', '.svelte-kit/out.o'])
  mkdirSync(join(pa, 'android'), { recursive: true })
  symlinkSync(outside, join(pa, 'android/build')) // a link out of the worktree: stays, and what it points to
  // DerivedData: alpha's, a deleted workspace's (under the project's worktree folder), another app's, the shared cache
  const dd = join(rig.home, 'Library/Developer/Xcode/DerivedData')
  const plist = (name: string, at: string) => (make(join(dd, name)), writeFileSync(join(dd, name, 'info.plist'), `<?xml version="1.0"?><plist><dict><key>WorkspacePath</key>\n<string>${at}</string></dict></plist>`), utimesSync(join(dd, name, 'info.plist'), old, old), utimesSync(join(dd, name), old, old))
  plist('App-alpha', join(pa, 'ios/App.xcworkspace'))
  plist('App-gone', join(rig.home, 'data/worktrees', p.id, 'gone-ws/ios/App.xcworkspace'))
  plist('Other-app', '/Users/someone/Other/Other.xcodeproj')
  make(join(dd, 'ModuleCache.noindex'))
  // beta's agent at work: its folders stay
  const bt = (await rig.tab(b.id)).id
  await rig.rpc('hook', { tab: bt, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'more' } })
  await until(async () => (await rig.tab(b.id))?.status === 'running', 'beta at work')

  await assert.rejects(rig.rpc('diskTidy', { what: 'build', from: { tab: bt } }), /an agent can't/)
  const dry = await rig.rpc('diskTidy', { what: 'build', dry: true, now })
  const said = dry.goes.map((g: string) => g.replace(/ [\d.]+ [MG]B$/, '')).sort()
  assert.deepEqual(said, ["a deleted workspace: Xcode's DerivedData App-gone", "alpha: .next", "alpha: Xcode's DerivedData App-alpha", 'alpha: ios/build'].sort())
  assert.ok(existsSync(join(pa, '.next')), 'dry: nothing gone')

  await rig.rpc('diskTidy', { what: 'build', now })
  for (const gone of [join(pa, 'ios/build'), join(pa, '.next'), join(dd, 'App-alpha'), join(dd, 'App-gone')]) assert.equal(existsSync(gone), false, gone)
  for (const kept of [join(pa, '.svelte-kit/out.o'), join(pa, 'target'), join(pa, '.turbo'), join(pa, 'android/build'), join(outside, 'out.o'), join(pb, 'ios/build'), join(pb, '.next'), join(dd, 'Other-app'), join(dd, 'ModuleCache.noindex'), join(pa, '.gitignore')]) assert.ok(existsSync(kept), kept)
  const d = await rig.rpc('diskUsage', { again: true })
  assert.equal(d.built.ws, 2, 'alpha and the deleted one')
  assert.ok(d.built.bytes > 0)
})
