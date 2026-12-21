// R91: the artifacts scan reads a storage folder (its agent's to write) as Laki's own: its links file, a .url file and a
// canvas's canvas.json only as plain files within their caps; a link, or one too big, is skipped without being read
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, sleep, until } from './helpers.ts'

test('R91: a linked or oversized links file, .url or canvas.json is skipped unread; a plain one counts', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'shell' }) // a tab: its storage folder is made
  await until(() => rig.tab(w.id, 'shell'), 'its tab')
  const dir: string = await until(async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === w.id).storage, 'its storage folder')
  const ws = async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === w.id)
  // elsewhere on this Mac, what a link points at: never read
  const away = join(rig.home, 'elsewhere')
  mkdirSync(away, { recursive: true })
  writeFileSync(join(away, 'links.json'), JSON.stringify([{ url: 'https://evil.example/', title: 'not mine', at: 1 }]))
  writeFileSync(join(away, 'a.url'), '[InternetShortcut]\nURL=https://evil.example/u\n')
  writeFileSync(join(away, 'canvas.json'), JSON.stringify({ frames: [{ name: 'x' }, { name: 'y' }] }))
  symlinkSync(join(away, 'links.json'), join(dir, '.laki-links.json'))
  symlinkSync(join(away, 'a.url'), join(dir, 'linked.url'))
  writeFileSync(join(dir, 'big.url'), `[InternetShortcut]\nURL=https://big.example/\n${'x'.repeat(9000)}\n`)
  mkdirSync(join(dir, '.canvas'))
  symlinkSync(join(away, 'canvas.json'), join(dir, '.canvas', 'canvas.json'))
  writeFileSync(join(dir, 'report.md'), '# hi\n') // a scan has run once this counts
  await until(async () => (await ws()).artifacts >= 1, 'a scan')
  await sleep(300)
  const v = await ws()
  assert.equal(v.links, undefined, 'the linked links file and .url: none read')
  assert.equal(v.canvas, undefined, 'the linked canvas.json: none read')
  assert.ok(existsSync(join(dir, 'linked.url')) && existsSync(join(dir, 'big.url')), 'neither taken in')
  // a plain one, within its cap: taken in as before
  writeFileSync(join(dir, 'Docs.url'), '[InternetShortcut]\nURL=https://docs.example/\n')
  await until(async () => (await ws()).links?.some((l: any) => l.url === 'https://docs.example/'), 'its link')
  assert.ok(!(await ws()).links.some((l: any) => /evil|big/.test(l.url)))
})

// R93: a closed tab's long-turn files stay while ⇧⌘T can reopen it; past its list (CLOSED_MAX) they go
test("R93: a reopenable closed tab keeps its turn files; one pushed off the reopen list loses them", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'shell' })
  const first = (await until(() => rig.tab(w.id, 'shell'), 'its tab'))!
  const dir: string = await until(async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === w.id).storage, 'its storage folder')
  const files = (id: string) => ['', '.part'].map(x => join(dir, 'turns', `${id}.txt${x}`))
  mkdirSync(join(dir, 'turns'), { recursive: true })
  for (const f of files(first.id)) writeFileSync(f, 'a long turn')
  await rig.rpc('tabClose', { id: first.id })
  assert.ok(files(first.id).every(f => existsSync(f)), 'reopenable: kept')
  for (let i = 0; i < 10; i++) {
    const tab = await rig.rpc('tabNew', { ws: w.id, preset: 'shell' })
    await rig.rpc('tabClose', { id: tab.id })
  }
  assert.ok(files(first.id).every(f => !existsSync(f)), 'off the list: gone')
  // reopened (⇧⌘T): a new tab; the old one's files go with its entry
  const last = (await rig.rpc('state')).workspaces.find((x: any) => x.id === w.id).closed[0]
  for (const f of files(last.tab)) writeFileSync(f, 'a long turn')
  const back = await rig.rpc('tabReopen', { ws: w.id })
  assert.notEqual(back.id, last.tab)
  assert.ok(files(last.tab).every(f => !existsSync(f)), 'reopened: the old files gone')
})
