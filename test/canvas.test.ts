// #8: a workspace's canvas (daemon/canvas.ts): frames put at their sizes, laid out after each other or where asked, a
// name again replaces its page and keeps its place; moved, kept as an artifact, exported as one page, removed; served
// as an artifact (the sandbox CSP); laki canvas from stdin; an agent's own workspace only
import assert from 'node:assert/strict'
import { cpSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

test('#8 canvas: put, read, move, keep, export, rm; served sandboxed; laki canvas; an agent draws on its own only', async t => {
  const rig = await fresh(t)
  const repo2 = join(rig.home, 'repo2')
  cpSync(rig.repo, repo2, { recursive: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const p2 = await rig.rpc('projectAdd', { path: repo2 })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'a' })
  const other = await rig.rpc('wsNew', { project: p2.id, preset: 'none', name: 'b' })
  const page = (s: string) => `<!doctype html><title>${s}</title><h1>${s}</h1>`
  assert.deepEqual((await rig.rpc('canvasRead', { ws: ws.id })).frames, [])
  await assert.rejects(rig.rpc('canvasPut', { ws: ws.id, frames: [{ name: '../x', html: page('x') }] }), /a frame's name/)
  await assert.rejects(rig.rpc('canvasPut', { ws: ws.id, frames: [{ name: 'x', html: page('x'), size: 'huge' }] }), /size phone, tablet/)
  const r = await rig.rpc('canvasPut', { ws: ws.id, frames: [{ name: 'signup-1', html: page('one'), title: 'Sign up' }, { name: 'landing.html', html: page('land'), size: 'desktop' }] })
  assert.deepEqual(r.frames.map((f: any) => [f.name, f.w, f.h, f.x, f.y]), [['signup-1', 390, 844, 0, 0], ['landing', 1440, 900, 470, 0]], 'a phone by default; the next after the rightmost')
  await rig.rpc('canvasPut', { ws: ws.id, frames: [{ name: 'signup-1', html: page('one again') }, { name: 'signup-2', html: page('two'), x: 0, y: 1000 }] })
  const read = await rig.rpc('canvasRead', { ws: ws.id, name: 'signup-1' })
  assert.match(read.html, /one again/)
  assert.deepEqual(read.frames.map((f: any) => [f.name, f.title, f.x, f.y]), [['signup-1', 'Sign up', 0, 0], ['landing', undefined, 470, 0], ['signup-2', undefined, 0, 1000]], 'a name again: its page replaced, its place and title kept')
  await rig.rpc('canvasMove', { ws: ws.id, name: 'signup-2', x: 2000, y: 40 })
  assert.deepEqual((await rig.rpc('canvasMove', { ws: ws.id, name: 'signup-2', x: 2000, y: 40, size: '768x1024' })).frames.filter((f: any) => f.name === 'signup-2').map((f: any) => [f.x, f.y, f.w, f.h]), [[2000, 40, 768, 1024]], 'V33: another size')
  await assert.rejects(rig.rpc('canvasMove', { ws: ws.id, name: 'signup-2', x: 1, y: 1, size: '9x9' }), /size phone, tablet/)
  await rig.rpc('canvasMove', { ws: ws.id, name: 'signup-2', x: 2000, y: 40, size: 'phone' })
  // the view counts its frames (the Canvas tab shows); not among its Artifacts until kept
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id)?.canvas === 3, 'the view counts 3 frames')
  const w = (await rig.rpc('state')).workspaces.find((x: any) => x.id === ws.id)
  assert.deepEqual(await rig.rpc('artifactList', { ws: ws.id }), [])
  // served as an artifact is: the sandbox CSP
  const res = await fetch(`http://127.0.0.1:${rig.info().port}/artifact/${w.artKey}/${ws.id}/.canvas/signup-1.html`)
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-security-policy') ?? '', /^sandbox allow-scripts;/)
  assert.match(await res.text(), /one again/)
  // Keep as artifact, twice: -2; export: one page among the Artifacts
  assert.deepEqual(await rig.rpc('canvasKeep', { ws: ws.id, name: 'landing' }), { path: 'landing.html' })
  assert.deepEqual(await rig.rpc('canvasKeep', { ws: ws.id, name: 'landing' }), { path: 'landing-2.html' })
  assert.deepEqual(await rig.rpc('canvasExport', { ws: ws.id }), { path: 'canvas.html', frames: 3 })
  const exported = readFileSync(join(w.storage, 'canvas.html'), 'utf8')
  assert.equal(exported.match(/<iframe sandbox="allow-scripts"/g)?.length, 3)
  assert.match(exported, /left:2040px;top:104px;width:390px;height:844px/, 'at its place, the canvas shifted to start at the padding')
  // laki canvas, its HTML from stdin
  const put = await rig.cliIn(page('cli'), 'canvas', ws.id, 'put', 'from-cli', '--size', '1280x800', '--at', '0,2000', '--title', 'From the CLI')
  assert.equal(put.code, 0, put.err)
  assert.match(put.out, /from-cli: 1280×800 at 0,2000 \(4 on the canvas\)/)
  const ls = await rig.cli('canvas', ws.id, 'read')
  assert.match(ls.out, /from-cli {2}1280×800 {2}at 0,2000 {2}From the CLI/)
  assert.deepEqual(await rig.rpc('canvasRm', { ws: ws.id, names: ['signup-2', 'nope'] }), { removed: ['signup-2'] })
  assert.ok(!existsSync(join(w.storage, '.canvas', 'signup-2.html')))
  // an agent: its own workspace's canvas, never another's
  const tab = (await until(() => rig.tab(ws.id), 'its agent')).id
  const from = { ws: ws.id, tab }
  assert.equal((await rig.rpc('canvasRead', { ws: ws.id, from })).frames.length, 3)
  await rig.rpc('canvasPut', { ws: ws.id, from, frames: [{ name: 'by-agent', html: page('agent') }] })
  await assert.rejects(rig.rpc('canvasPut', { ws: other.id, from, frames: [{ name: 'x', html: page('x') }] }), /its own workspace/)
  await assert.rejects(rig.rpc('canvasRead', { ws: other.id, from }), /its own workspace/)
})
