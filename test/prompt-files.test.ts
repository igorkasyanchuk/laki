// C12: the files a prompt came with, paths only (daemon/pasted.ts askedFiles): its hook payload's attachments and what
// Laki's own box sent with it, each inside its workspace (or its storage folder, or Laki's kept files of it); the
// view's askedFiles, till the next prompt
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { keepHow } from '../src/renderer/src/text.ts'
import { fresh } from './helpers.ts'

test("a prompt's files: two attachments stored, none without; one outside the workspace dropped; Laki's box's own pictures too", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'files' })
  const tab = (await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })).id
  mkdirSync(join(ws.path, 'shots'), { recursive: true })
  for (const f of ['a.png', 'b.png']) writeFileSync(join(ws.path, 'shots', f), 'x')
  const away = join(rig.home, 'away.png')
  writeFileSync(away, 'x')
  const asked = async () => (await rig.rpc('state')).tabs.find((x: { id: string }) => x.id === tab).askedFiles
  const prompt = (payload: object) => rig.rpc('hook', { tab, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'look', ...payload } })
  await prompt({ attachments: [{ path: join(ws.path, 'shots', 'a.png') }, 'shots/b.png', { filePath: away }, 42] })
  assert.deepEqual(await asked(), [join(ws.path, 'shots', 'a.png'), join(ws.path, 'shots', 'b.png')], 'both of its own, the one outside dropped')
  await rig.rpc('hook', { tab, state: 'idle' })
  await prompt({})
  assert.equal(await asked(), undefined, 'none: none')
  // Laki's box: its kept picture sent with the text, its next prompt's
  const kept = await rig.rpc('imageSave', { data: Buffer.from('png').toString('base64'), ext: 'png', ws: ws.id })
  await rig.rpc('hook', { tab, state: 'idle' })
  await rig.rpc('send', { target: tab, text: 'hush with a picture', attached: [kept, away] })
  await prompt({})
  assert.deepEqual(await asked(), [kept], "its own kept picture; never a path outside")
})

test('U135: what is dropped on a box: a picture and a file kept, a folder and one too big by their own path where the agent can read it, else why not', () => {
  const MB = 1 << 20
  const how = (type: string, size: number, o: { dir?: boolean; at?: string; files?: boolean } = {}) => keepHow({ type, size, dir: o.dir }, { files: o.files !== false, at: () => o.at })
  assert.deepEqual([how('image/png', 5), how('application/pdf', 5), how('image/svg+xml', 5)], [{ ext: 'png' }, { ext: undefined }, { ext: undefined }], 'kept')
  assert.deepEqual([how('', 96, { dir: true, at: '/u/src' }), how('image/jpeg', 21 * MB, { at: '/u/a.jpg' }), how('text/csv', 26 * MB, { at: '/u/a.csv' })], [{ at: '/u/src' }, { at: '/u/a.jpg' }, { at: '/u/a.csv' }], 'read where it is')
  assert.match(how('', 96, { dir: true }).no!, /a folder goes in by its path/)
  assert.deepEqual([how('image/jpeg', 21 * MB).no, how('text/csv', 26 * MB).no, how('text/csv', 5, { files: false }).no], ['over 20 MB', 'over 25 MB', 'PNG, JPEG, GIF or WebP only'])
  assert.equal(how('text/csv', 26 * MB, { files: false, at: '/u/a.csv' }).no, 'PNG, JPEG, GIF or WebP only')
})
