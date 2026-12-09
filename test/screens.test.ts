// The words Laki reads off an agent's terminal (src/shared/screens.ts) against screens captured from the real CLIs
// (laki dev capture: test/fixtures/screens/<agent>-<state>-<version>.txt, two lines of header first); a neutral one
// matches none. No daemon. And newerThanTested (agentTested.ts): which installed CLI is newer than Laki was checked with
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { BUSY, CHAT_GONE, escEnded, SCREEN_STATES } from '../src/shared/screens.ts'
import { newerThanTested, older, TESTED } from '../src/shared/agentTested.ts'

const dir = join(import.meta.dirname, 'fixtures/screens')
const files = readdirSync(dir).filter(f => f.endsWith('.txt'))

test('screen fixtures: each one is recognized as its state; a neutral one as none', () => {
  assert.ok(files.length >= 5, `${files.length} fixtures`)
  for (const f of files) {
    const m = /^([a-z]+)-([a-z][a-z0-9-]*)-(\d[\w.+-]*)\.txt$/.exec(f)
    assert.ok(m, `${f}: <agent>-<state>-<version>.txt`)
    const [, agent, state] = m
    const [h1, h2, ...body] = readFileSync(join(dir, f), 'utf8').split('\n')
    assert.match(`${h1}\n${h2}`, /^# [a-z]+ \S+\n# captured \d{4}-\d\d-\d\d/, `${f}: its header`)
    const text = body.join('\n')
    if (state === 'neutral') {
      for (const [s, is] of Object.entries(SCREEN_STATES)) assert.equal(is(text, agent), false, `${f} is no ${s}`)
      continue
    }
    assert.ok(SCREEN_STATES[state], `${f}: a state screens.ts knows (${Object.keys(SCREEN_STATES).join(', ')})`)
    assert.equal(SCREEN_STATES[state](text, agent), true, `${f} reads as ${state}`)
  }
})

test("Esc's end: below the last line that says it still works, not above it; a chat gone by each CLI's words", () => {
  assert.equal(escEnded('⏺ Interrupted · What should Claude do instead?\n> ', 'claude'), true)
  assert.equal(escEnded('■ Conversation interrupted\n✶ Working (esc to interrupt)', 'codex'), false, 'a turn works again below it')
  assert.equal(escEnded('User declined to answer questions', 'claude'), true)
  assert.equal(escEnded('> hello', 'claude'), false)
  assert.ok(BUSY.claude.test('✶ Thinking… (esc to interrupt)'))
  assert.ok(!CHAT_GONE.test('Resume a conversation'))
})

test('newerThanTested: an installed version past the one checked; none checked, or none installed: never', () => {
  assert.ok(TESTED.claude)
  const [a, b, c] = TESTED.claude!.split('.').map(Number)
  assert.equal(newerThanTested('claude', `${a}.${b}.${c + 1}`), true)
  assert.equal(newerThanTested('claude', `${a}.${b + 1}.0`), true)
  assert.equal(newerThanTested('claude', TESTED.claude), false, 'the same')
  assert.equal(newerThanTested('claude', `${a}.${b}.${c}-beta.1`), false, "a pre-release's tail ignored")
  assert.equal(newerThanTested('claude', '0.0.1'), false)
  assert.equal(newerThanTested('claude', undefined), false)
  assert.equal(newerThanTested('frob', '99.0.0'), false, 'none checked')
  assert.equal(older('1.9.0', '1.10.0'), true, 'by number, not text')
})
