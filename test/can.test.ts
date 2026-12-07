// laki can (src/cli/can.ts): gates.ts' table as groups per caller. No daemon: in test:fast
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { can, canGroups } from '../src/cli/can.ts'
import { AGENT_NO, AGENT_OK, AGENT_OWN, ANSWER_OK, CLIENT_READ, CLIENT_SCOPE, GATES, REMOTE_NO, REMOTE_OK, TELEGRAM_OK } from '../src/daemon/gates.ts'

const sizes = (who: Parameters<typeof canGroups>[0]) => Object.fromEntries(canGroups(who).map(g => [g.key, g.rows.length]))
const all = Object.keys(GATES).length

test('laki can: each group is the set gates.ts exports', () => {
  assert.deepEqual(sizes('agent'), { ok: AGENT_OK.size, own: AGENT_OWN.size, no: Object.keys(AGENT_NO).length })
  assert.deepEqual(sizes('phone'), { answer: ANSWER_OK.size, full: REMOTE_OK.size - ANSWER_OK.size, no: REMOTE_NO.size })
  const tg = Object.values(TELEGRAM_OK)
  assert.deepEqual(sizes('telegram'), { answer: tg.filter(x => x === 'answer').length, control: tg.filter(x => x === 'control').length, none: all - tg.length })
  const scoped = Object.entries(CLIENT_SCOPE).filter(([, m]) => m.length)
  assert.deepEqual(sizes('client'), { read: CLIENT_READ.size, ...Object.fromEntries(scoped.map(([s, m]) => [s, m.length])), none: all - CLIENT_READ.size - scoped.reduce((n, [, m]) => n + m.length, 0) })
  for (const who of ['agent', 'phone', 'telegram', 'client'] as const) assert.equal(canGroups(who).reduce((n, g) => n + g.rows.length, 0), all, `${who}: every method in one group`)
})

test('laki can: a never has its why, one method is one answer, the refused are only counted', () => {
  const [no, why] = Object.entries(AGENT_NO)[0]
  assert.ok(can('agent', undefined).includes(`  ${no}: ${why}`))
  assert.match(can('agent', no), new RegExp(`^${no}: never`))
  assert.ok(can('agent', no).includes(why))
  assert.deepEqual(JSON.parse(can('agent', no, true)), { who: 'agent', method: no, group: 'no', why })
  assert.equal(JSON.parse(can('phone', undefined, true)).length, all)
  const tg = can('telegram', undefined)
  assert.match(tg, /Refused \(\d+\)$/)
  assert.match(can('phone', undefined), /beyond the table: main\.ts remoteNo/)
})

test("laki can: a caller or a method it doesn't know is an error, with the nearest names", () => {
  assert.throws(() => can('agent', 'wsRmm'), /no method wsRmm in Laki's API\. Did you mean: .*wsRm/)
  assert.throws(() => can('nobody', undefined), /laki can <agent\|phone\|telegram\|client> \[method\]: nobody\?/)
  assert.throws(() => can(undefined, undefined), /laki can </)
})
