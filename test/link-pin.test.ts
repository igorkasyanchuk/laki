// a link pinned to a workspace's Links (artifacts.ts linkPin): first in its links, kept in its storage folder (a restart
// and an archive keep it); http(s) only, no user or password, 8 at most; unpinned: one you pasted goes, an agent's stays
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fresh, until } from './helpers.ts'

test('linkPin: pinned first; refused: not http(s), a user or password, a ninth; unpin: a pasted one goes, an agent one stays; an agent may not', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'w' })
  const storage: string = await until(async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === w.id).storage, 'its storage')
  const linksOf = async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === w.id).links ?? []
  // an agent's published link, kept before
  writeFileSync(join(storage, '.laki-links.json'), JSON.stringify([{ url: 'https://preview.example.com/', title: 'Preview', at: 1 }]))
  await rig.rpc('linkPin', { ws: w.id, url: 'http://localhost:3000/admin', title: '  Admin\n dashboard ' })
  let ls = await linksOf()
  assert.deepEqual(ls.map((l: any) => [l.url, l.title, !!l.pin]), [['http://localhost:3000/admin', 'Admin dashboard', true], ['https://preview.example.com/', 'Preview', false]])
  await rig.rpc('linkPin', { ws: w.id, url: 'https://preview.example.com' })
  assert.deepEqual((await linksOf()).filter((l: any) => l.pin).length, 2, 'the same link, its slash aside: pinned as it is')
  for (const [url, err] of [['ftp://x.example.com/f', /http\(s\)/], ['javascript:alert(1)', /http\(s\)/], ['not a link', /http\(s\)/], ['https://me:secret@example.com/', /user or password/]] as const)
    await assert.rejects(rig.rpc('linkPin', { ws: w.id, url }), err, url)
  for (let i = 0; i < 6; i++) await rig.rpc('linkPin', { ws: w.id, url: `https://e.example.com/${i}` })
  await assert.rejects(rig.rpc('linkPin', { ws: w.id, url: 'https://e.example.com/9' }), /8 pinned links at most/)
  // unpinned: yours goes, the agent's stays a link
  await rig.rpc('linkPin', { ws: w.id, url: 'http://localhost:3000/admin', pin: false })
  await rig.rpc('linkPin', { ws: w.id, url: 'https://preview.example.com/', pin: false })
  ls = await linksOf()
  assert.ok(!ls.some((l: any) => l.url.includes('localhost')), 'the pasted one gone')
  assert.deepEqual(ls.find((l: any) => l.url.startsWith('https://preview')), { path: 'link:https://preview.example.com/', url: 'https://preview.example.com/', title: 'Preview', at: 1 })
  // an agent: the user's alone
  const ag = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'ag' })
  const tab = (await until(() => rig.tab(ag.id), 'its agent')).id
  await assert.rejects(rig.rpc('linkPin', { ws: ag.id, url: 'https://x.example.com/', from: { ws: ag.id, tab } }), /pin a link/)
  // archived: kept in its folder
  await rig.rpc('wsArchive', { id: w.id })
  assert.equal(JSON.parse(readFileSync(join(storage, '.laki-links.json'), 'utf8')).filter((l: any) => l.pin).length, 6)
})
