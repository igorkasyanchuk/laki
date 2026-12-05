// Claude Code deletes a chat's transcript after its cleanupPeriodDays (30 by default); Laki's Reader, resume and search
// read them. Its tabs' --settings file carries settings.chatKeepDays (CHAT_KEEP_DAYS unset); ~/.claude/settings.json
// is never written. An archived workspace keeps its own copy (storage.ts keepChats, test/agents.test.ts)
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { CHAT_KEEP_DAYS } from '../src/shared/types.ts'
import { fresh, until } from './helpers.ts'

test("a Claude tab's --settings keeps its transcripts settings.chatKeepDays (a year unset); a change rewrites it; ~/.claude untouched", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'work' })
  const started = await until(() => existsSync(rig.env.FAKE_LOG) && rig.fakeLog().find((l: any) => l.bin === 'claude'), 'claude started')
  const file = started.args[started.args.indexOf('--settings') + 1]
  const days = () => JSON.parse(readFileSync(file, 'utf8')).cleanupPeriodDays
  assert.equal(CHAT_KEEP_DAYS, 365)
  assert.equal(days(), 365)
  await rig.rpc('settingsSet', { chatKeepDays: 90 })
  assert.equal(days(), 90)
  await rig.rpc('settingsSet', { chatKeepDays: 0 }) // nonsense: the default (claude wants at least 1)
  assert.equal(days(), 365)
  assert.ok(!existsSync(join(rig.home, '.claude', 'settings.json')), 'never the user’s own settings')
})
