// S51: what an agent, a bot and Laki AI may put on your screen (daemon/showFile.ts), by laki show's buttons: their own
// files by their real path, nothing else on this Mac, and the same words for a file that's refused as for none
import assert from 'node:assert/strict'
import { mkdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { kindOfFile, showDenied } from '../src/daemon/showFile.ts'
import { fresh } from './helpers.ts'

test('showDenied, kindOfFile: git, env, secrets and kept chats however they are written', () => {
  for (const p of ['.git/config', 'a/.GIT/HEAD', '.env', 'x/.ENV', '.env.local', '.Laki-Secrets/key', '.vault/a']) assert.ok(showDenied(p, false), p)
  for (const p of ['chats/a.jsonl', 'Chats/a', '.laki-links.json', 'x/.hidden']) assert.ok(showDenied(p, true), p)
  for (const p of ['src/app.ts', 'chats/ui.html', '.github/x.yml', 'environment.md']) assert.ok(!showDenied(p, false), p)
  assert.ok(!showDenied('scratch/show/a/index.html', true))
  assert.deepEqual(['a.PNG', 'a.mov', 'a.htm', 'a.md', 'a.pdf', 'a.ts', 'a'].map(kindOfFile), ['image', 'video', 'page', 'md', 'pdf', 'text', 'file'])
})

test("laki show: an agent's own workspace, its storage folder and its worker's; never ~/.ssh, a link out, an .env, secrets, another workspace, a hidden one", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const me = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'me' })
  const tab = (await rig.tab(me.id)).id
  const from = { ws: me.id, tab }
  const worker = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'worker', caller: from })
  const other = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'other' })
  const all = async () => (await rig.rpc('state')).workspaces
  const of = async (id: string) => (await all()).find((w: any) => w.id === id)
  const [a, b, c] = [await of(me.id), await of(worker.id), await of(other.id)]
  const put = (f: string, text = 'fake-secret') => (mkdirSync(join(f, '..'), { recursive: true }), writeFileSync(f, text), f)
  const key = put(join(rig.home, '.ssh', 'id_rsa'))
  for (const f of ['report.html', 'src/app.ts', '.ENV', '.env.local', '.laki-secrets/key']) put(join(a.path, f))
  put(join(a.storage, 'screenshots', 'login.png')), put(join(a.storage, 'chats', 'old.jsonl'))
  put(join(b.path, 'theirs.md')), put(join(c.path, 'not-yours.md'))
  symlinkSync(key, join(a.path, 'key.txt')), symlinkSync(join(rig.home, '.ssh'), join(a.path, 'keys'))
  const show = (open: string | string[]) => rig.rpc('show', { text: 'look', open, from })
  const card = async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab).card

  const said = await show([join(a.path, 'report.html'), join(a.storage, 'screenshots', 'login.png'), join(b.path, 'theirs.md'), a.path])
  assert.deepEqual(said.open, [{ label: 'Open report.html', kind: 'file' }, { label: 'Open login.png', kind: 'file' }, { label: 'Open theirs.md', kind: 'file' }, { label: 'Show in Finder', kind: 'folder' }], 'no path of the disk goes back')
  assert.deepEqual((await card()).open[0].view, { ws: me.id, path: 'report.html', wt: true }, "its page: in Laki's viewer")
  assert.equal((await card()).open[1].view, undefined)

  const gone = (f: string) => `${f}: not a file you can show (one of your workspace's, or of its storage folder, $LAKI_STORAGE_FOLDER)`
  const refused = [key, join(a.path, '..', '..', '.ssh', 'id_rsa'), join(a.path, 'key.txt'), join(a.path, 'keys', 'id_rsa'), join(a.path, '.ENV'), join(a.path, '.env'), join(a.path, '.env.local'), join(a.path, '.git'), join(a.path, '.laki-secrets', 'key'), join(a.storage, 'chats', 'old.jsonl'), join(c.path, 'not-yours.md'), join(rig.data, 'daemon.json')]
  for (const f of [...refused, join(a.path, 'never-there.md')]) await assert.rejects(show(f), (e: Error) => [gone(f), `${f}: Laki shows no temp files: save it in $LAKI_STORAGE_FOLDER/screenshots/ and show that`].includes(e.message), f)
  await assert.rejects(show('/tmp/shot.png'), /save it in \$LAKI_STORAGE_FOLDER\/screenshots\//)
  // Recording mode: a private worker's is none
  await rig.rpc('wsSet', { id: worker.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  await assert.rejects(show(join(b.path, 'theirs.md')))
  await rig.rpc('settingsSet', { recording: false })
  // S53: a Terminals agent's folder is your home: its files, never a key or a sign-in there, nor Laki's own token; a
  // project's .npmrc neither
  const home = await rig.rpc('quickNew', { kind: 'shells' })
  const agent = await rig.rpc('tabNew', { ws: home.id, preset: 'claude' })
  const at = (await of(home.id)).path
  assert.equal(realpathSync(at), realpathSync(rig.home), 'its folder is home')
  const there = { ws: home.id, tab: agent.id }
  const said2 = (f: string) => rig.rpc('show', { text: 'look', open: f, from: there })
  for (const f of ['.ssh/id_rsa', '.netrc', '.kube/config', '.aws/credentials', '.docker/config.json', '.codex/auth.json', 'app/.npmrc']) {
    put(join(rig.home, f))
    for (const way of [f, f.toUpperCase()]) await assert.rejects(said2(join(rig.home, way)), /not a file you can show|no temp files/, way)
  }
  await assert.rejects(said2(join(rig.data, 'daemon.json')), /not a file you can show|no temp files/)
  put(join(rig.home, 'app', 'notes.md'))
  assert.equal((await said2(join(rig.home, 'app', 'notes.md'))).open[0].label, 'Open notes.md')
  // you, from a terminal of yours: any file there is
  const mine = await rig.rpc('show', { text: 'look', open: key, tab })
  assert.equal(mine.open[0].target, key)
})
