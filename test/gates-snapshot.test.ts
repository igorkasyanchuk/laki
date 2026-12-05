// Who may call what, pinned (test/fixtures/gates-snapshot.json): each access set by sorted name, a record's values too
// (AGENT_NO's why, TELEGRAM_OK's level, CLIENT_WS' parameter). main.ts' FROM, CALLER, OPEN, ANSWER, ANSWER_NO and READS
// are read from its source; gates.ts' are imported. A refactor of where they live must leave it equal; a change on
// purpose writes it again with UPDATE_SNAPSHOT=1
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { AGENT_NO, AGENT_OK, AGENT_OWN, CLIENT_READ, CLIENT_SCOPE, CLIENT_WS, REMOTE_NO, REMOTE_OK, TELEGRAM_OK } from '../src/daemon/gates.ts'

const FILE = join(import.meta.dirname, 'fixtures', 'gates-snapshot.json')
const src = readFileSync(join(import.meta.dirname, '../src/daemon/main.ts'), 'utf8')
const lit = (n: string) => new Set([...new RegExp(`^const ${n} = new Set\\(\\[([\\s\\S]*?)\\]\\)`, 'm').exec(src)![1].matchAll(/'(\w+)'/g)].map(m => m[1]))
const words = (n: string) => new Set(new RegExp(`^const ${n} = new Set\\('([^']*)'`, 'm').exec(src)![1].replace(/\\\n/g, '').split(' '))
const answer = () => {
  const at = src.indexOf('\nconst ANSWER: Record')
  const body = src.slice(at, src.indexOf('\n}\n', at))
  return new Set([...[...body.matchAll(/^ {2}(\w+):/gm)].map(m => m[1]), .../Object\.fromEntries\('([^']*)'/.exec(body)![1].replace(/\\\n/g, '').split(' ')])
}
const names = (s: Iterable<string>) => [...s].sort()
const byKey = <T>(o: Record<string, T>) => Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]]))

test('the access sets, as pinned', () => {
  const now = {
    FROM: names(lit('FROM')),
    CALLER: names(lit('CALLER')),
    OPEN: names(lit('OPEN')),
    ANSWER: names(answer()),
    ANSWER_NO: names(lit('ANSWER_NO')),
    READS: names(words('READS')),
    AGENT_OK: names(AGENT_OK),
    AGENT_OWN: names(AGENT_OWN),
    AGENT_NO: byKey(AGENT_NO),
    REMOTE_OK: names(REMOTE_OK),
    REMOTE_NO: names(REMOTE_NO),
    TELEGRAM_OK: byKey(TELEGRAM_OK),
    CLIENT_READ: names(CLIENT_READ),
    CLIENT_SCOPE: Object.fromEntries(Object.entries(CLIENT_SCOPE).map(([s, m]) => [s, names(m)])),
    CLIENT_WS: byKey(CLIENT_WS),
  }
  assert.ok(now.FROM.length > 300 && now.ANSWER.length > 100 && now.READS.length > 100, "main.ts' sets read")
  const text = JSON.stringify(now, null, 1)
  if (process.env.UPDATE_SNAPSHOT === '1') writeFileSync(FILE, `${text}\n`)
  assert.deepEqual(JSON.parse(text), JSON.parse(readFileSync(FILE, 'utf8')), 'the access sets as pinned: UPDATE_SNAPSHOT=1 writes them again')
})
