// R170: Laki's own files set aside (one it couldn't parse or read), as Settings' Needs attention says them
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setAsideRows } from '../src/daemon/setAside.ts'
import { fresh } from './helpers.ts'

test('R170: setAsideRows: both kinds, in words, the newest of a kind with a count; an old one, a link, an odd name: none', t => {
  const d = mkdtempSync(join(tmpdir(), 'laki-aside-'))
  t.after(() => rmSync(d, { recursive: true, force: true }))
  const now = new Date(2026, 11, 24, 10, 12).getTime()
  const put = (p: string) => (mkdirSync(join(d, p, '..'), { recursive: true }), writeFileSync(join(d, p), 'x'))
  put(`prompts.json.broken-${now}`)
  put(`notes/a.json.unread-${now - 5000}`)
  put(`notes/b.json.broken-${now - 60_000}`)
  put(`bots/b1/threads/t1.json.broken-${now - 1000}`)
  put(`odd.json.unread-${now - 2000}`)
  put(`state.json.broken-${now - 3000}`)
  put(`todo-list.json.broken-${now - 31 * 86_400_000}`) // old
  put('canvas.json.broken-12') // no time of ours
  put('elsewhere/x.json.broken-1766500000000')
  symlinkSync(join(d, 'elsewhere'), join(d, 'turns'))
  symlinkSync(join(d, 'elsewhere', 'x.json.broken-1766500000000'), join(d, `mail.json.broken-${now}`))
  const rows = setAsideRows(d, now)
  assert.deepEqual(rows.map(r => r.what), [
    "Your prompt history couldn't be read on Dec 24, 10:12: started empty, the file is kept",
    "A bot's chat couldn't be read on Dec 24, 10:11: started empty, the file is kept",
    "odd.json couldn't be read on Dec 24, 10:11: started empty, the file is kept",
    "Laki's projects and workspaces couldn't be read on Dec 24, 10:11: its newest good copy was used, the file is kept",
    "A note couldn't be read on Dec 24, 10:11 (and 1 more): started empty, the file is kept",
  ])
  assert.deepEqual([rows[4].id, rows[4].path], [`aside:notes/a.json.unread-${now - 5000}`, join(d, `notes/a.json.unread-${now - 5000}`)])
  for (let i = 0; i < 60; i++) put(`review-notes/w${i}.json.broken-${now - i}`)
  assert.match(setAsideRows(d, now).find(r => /review comments/.test(r.what))!.what, /\(and \d\d more\)/)
  assert.deepEqual(setAsideRows(join(d, 'bots'), now), [], 'nothing there')
})

test('R170: a prompt history that does not parse is a line of Needs attention, with the file kept', async t => {
  const rig = await fresh(t, { env: { LAKI_HEALTH_MS: '1', ANTHROPIC_API_KEY: 'fake-secret', OPENAI_API_KEY: 'fake-secret' } })
  const aside = async () => (await rig.rpc('health')).filter((r: { id: string }) => r.id.startsWith('aside:'))
  assert.deepEqual(await aside(), [])
  await rig.stop()
  writeFileSync(join(rig.data, 'prompts.json'), '{ not json')
  await rig.start()
  await rig.rpc('prompts')
  const [row, ...more] = await aside()
  const kept = readdirSync(rig.data).find(n => n.startsWith('prompts.json.broken-'))!
  assert.deepEqual([more.length, row.id, row.path, row.section], [0, `aside:${kept}`, join(rig.data, kept), 'general'])
  assert.match(row.what, /^Your prompt history couldn't be read on /)
})
