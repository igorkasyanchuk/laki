// R9: daemon.log's last 24 hours by shape (shared/logSummary.ts): numbers, addresses, ports, ids and paths as
// placeholders, "N more in the last minute" folded into its shape, the window, the top 5, 100 or more flagged; the
// diagnostics' text redacted after. No daemon
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { logShape, logSummaryText, summarizeLog } from '../src/shared/logSummary.ts'
import { diagRedact } from '../src/shared/secrets.ts'

const now = Date.parse('2026-12-11T12:00:00.000Z')
const at = (h: number, msg: string) => `${new Date(now - h * 3600e3).toISOString()} ${msg}`

test('R9: a shape: numbers, addresses, ports, ids and paths as placeholders', () => {
  assert.equal(logShape('refused websocket http://127.0.0.1:5199'), 'refused websocket http://<ip>:<port>')
  assert.equal(logShape('laki daemon on 127.0.0.1:61234 (pid 4321, data /Users/me/.laki)'), 'laki daemon on <ip>:<port> (pid <n>, data <path>)')
  assert.equal(logShape('tab t3k9x2ab: hook done 12 s late'), 'tab <id>: hook done <n> s late')
  assert.equal(logShape('the event loop was blocked for 1.25 s'), 'the event loop was blocked for <n> s')
})

test("R9: the last 24 hours only, N more folded into its shape, the top 5, 100 or more flagged; once isn't a repeat", () => {
  const log = [
    at(30, 'presence refused: too old'), // past the day
    ...Array.from({ length: 3 }, (_, i) => at(5, `refused websocket 10.0.0.${i} app://laki`)),
    at(4, 'refused websocket 10.0.0.9 app://laki: 120 more in the last minute'),
    at(3, 'attach refused: 7 more in the last minute (couldn\'t tell who\'s calling)'),
    at(3, 'attach refused: couldn\'t tell who\'s calling: try again (port 50111)'),
    at(2, 'gh: 4 calls'),
    at(2, 'gh: 9 calls'),
    at(1, 'a one-off'),
    '    at Object.<anonymous> (/x.js:1:1)', // a stack's line
    ...['a', 'b', 'c', 'd', 'e'].flatMap(w => [at(1, `minor ${w} x`), at(1, `minor ${w} x`)]),
  ].join('\n')
  const s = summarizeLog(log, now)
  assert.equal(s.length, 5, 'the top 5')
  assert.deepEqual(s[0], { shape: 'refused websocket <ip> app://laki', count: 123, firstAt: now - 5 * 3600e3, lastAt: now - 4 * 3600e3, flagged: true })
  assert.deepEqual(s[1].shape, "attach refused: couldn't tell who's calling: try again (port <n>)", 'the shape its words start, though it came after')
  assert.equal(s[1].count, 8)
  assert.equal(summarizeLog(at(1, 'lone: 3 more in the last minute'), now)[0].shape, 'lone', 'none: its own')
  assert.deepEqual(s.slice(2).map(x => [x.shape, x.count]), [['minor a x', 2], ['minor b x', 2], ['minor c x', 2]], 'a tie: the newest first (gh: <n> calls, 2 hours ago, past the 5)')
  assert.ok(!s.some(x => /too old|one-off/.test(x.shape)))
  assert.ok(!s[1].flagged)
  assert.equal(summarizeLog(log, now, { warnAt: 2 }).filter(x => x.flagged).length, 5)
  assert.equal(logSummaryText([]), '(nothing repeated)')
  assert.match(logSummaryText(s), /^● 123× refused websocket <ip> app:\/\/laki \(07:00 to 08:00 UTC\)\n· 8× /)
})

test('R9: the diagnostics redact the summary: a key in a shape, a home folder', () => {
  const log = [at(1, 'sent with ANTHROPIC_API_KEY=fake-secret to /Users/me/x'), at(1, 'sent with ANTHROPIC_API_KEY=fake-secret to /Users/me/y')].join('\n')
  const text = diagRedact(logSummaryText(summarizeLog(log, now)), ['/Users/me'])
  assert.ok(!text.includes('fake-secret'), text)
  assert.match(text, /2× sent with ANTHROPIC_API_KEY=•••• to <path>/)
})
