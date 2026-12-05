// Who may call what, pinned (test/fixtures/gates-snapshot.json): each access set gates.ts makes from GATES, by sorted
// name, a record's values too (AGENT_NO's why, TELEGRAM_OK's level, CLIENT_WS' parameter). It was taken from the sets
// main.ts and gates.ts listed by hand before GATES; a change on purpose writes it again with UPDATE_SNAPSHOT=1
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import * as g from '../src/daemon/gates.ts'

const FILE = join(import.meta.dirname, 'fixtures', 'gates-snapshot.json')
const names = (s: Iterable<string>) => [...s].sort()
const byKey = <T>(o: Record<string, T>) => Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]]))

test('GATES: the access sets made from it, as pinned', () => {
  const now = {
    FROM: names(g.FROM),
    CALLER: names(g.CALLER),
    OPEN: names(g.OPEN),
    ANSWER: names(g.ANSWER_OK),
    ANSWER_NO: names(g.ANSWER_NO),
    READS: names(g.READS),
    AGENT_OK: names(g.AGENT_OK),
    AGENT_OWN: names(g.AGENT_OWN),
    AGENT_NO: byKey(g.AGENT_NO),
    REMOTE_OK: names(g.REMOTE_OK),
    REMOTE_NO: names(g.REMOTE_NO),
    TELEGRAM_OK: byKey(g.TELEGRAM_OK),
    CLIENT_READ: names(g.CLIENT_READ),
    CLIENT_SCOPE: Object.fromEntries(Object.entries(g.CLIENT_SCOPE).map(([s, m]) => [s, names(m)])),
    CLIENT_WS: byKey(g.CLIENT_WS),
  }
  const text = JSON.stringify(now, null, 1)
  if (process.env.UPDATE_SNAPSHOT === '1') writeFileSync(FILE, `${text}\n`)
  assert.deepEqual(JSON.parse(text), JSON.parse(readFileSync(FILE, 'utf8')), 'the access sets as pinned: UPDATE_SNAPSHOT=1 writes them again')
})
