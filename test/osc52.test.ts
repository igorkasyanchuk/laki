// OSC 52 (shared/osc52.ts): a program's copy, parsed: a valid payload, a read request, an oversized one, bad base64,
// an empty target (the default: the clipboard)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clipHash, OSC52_MAX, osc52, pasteAsks, pasteSafe } from '../src/shared/osc52.ts'

const b64 = (s: string) => Buffer.from(s).toString('base64')

test('osc52: a valid payload', () => {
  assert.deepEqual(osc52(`c;${b64('hi there')}`), { text: 'hi there' })
  assert.deepEqual(osc52(`c;${b64('héllo ✓\n  two\r\n')}`), { text: 'héllo ✓\n  two\r\n' }, 'UTF-8, whitespace and line ends as they are')
  assert.deepEqual(osc52(`s;${b64('sel')}`), { text: 'sel' })
  assert.deepEqual(osc52(`pc;${b64('both')}`), { text: 'both' })
  assert.deepEqual(osc52(`c;${b64('ab').replace(/=+$/, '')}`), { text: 'ab' }, 'padding left out (tmux)')
})

test('osc52: an empty target is the clipboard', () => {
  assert.deepEqual(osc52(`;${b64('x')}`), { text: 'x' })
})

test('osc52: a read request is refused', () => {
  assert.equal(osc52('c;?'), undefined)
  assert.equal(osc52(';?'), undefined)
})

test('osc52: oversized is dropped', () => {
  assert.deepEqual(osc52(`c;${b64('a'.repeat(OSC52_MAX))}`), { text: 'a'.repeat(OSC52_MAX) })
  assert.equal(osc52(`c;${b64('a'.repeat(OSC52_MAX + 1))}`), undefined)
  assert.equal(osc52(`c;${'A'.repeat(1 << 20)}`), undefined)
})

test('osc52: bad base64, other targets and nothing are dropped', () => {
  assert.equal(osc52('c;not base64!'), undefined)
  assert.equal(osc52('c;A'), undefined)
  assert.equal(osc52('c;'), undefined)
  assert.equal(osc52(b64('no targets')), undefined)
  assert.equal(osc52(`p;${b64('primary only')}`), undefined)
  assert.equal(osc52(`x;${b64('?')}`), undefined)
})

test("paste guard: asks only for a program's copy from another tab with a line break; the safe paste can't run", () => {
  const cmd = 'echo one\nrm -rf ~/x\n'
  const last = { hash: clipHash(cmd), tab: 'a', at: 1 }
  assert.equal(pasteAsks(last, cmd, 'b'), true, "another tab's program copied it, two lines")
  assert.equal(pasteAsks(last, cmd, 'a'), false, 'back into the tab it came from')
  assert.equal(pasteAsks(undefined, cmd, 'b'), false, 'no program copied anything')
  assert.equal(pasteAsks(last, 'echo one\nrm -rf ~/y\n', 'b'), false, 'your own copy: another text')
  const one = 'ls -la'
  assert.equal(pasteAsks({ hash: clipHash(one), tab: 'a', at: 1 }, one, 'b'), false, 'one line')
  const ran = 'rm -rf ~/x\n'
  assert.equal(pasteAsks({ hash: clipHash(ran), tab: 'a', at: 1 }, ran, 'b'), true, 'one line that ends in a break runs on paste')
  assert.equal(pasteAsks({ hash: clipHash('a\rb'), tab: 'a', at: 1 }, 'a\rb', 'b'), true, 'a carriage return too')
  assert.notEqual(clipHash('ab'), clipHash('ba'))
  assert.equal(pasteSafe(cmd), '\x1b[200~echo one\rrm -rf ~/x\x1b[201~', 'the final break gone, bracketed')
  assert.equal(pasteSafe('a\x1b[201~\nb\r\n\n'), '\x1b[200~a\rb\x1b[201~', "a bracket in it can't end the paste early")
  assert.equal(pasteSafe('echo one\r\nrm -rf ~/x\rls\n', false), 'echo one rm -rf ~/x ls', 'no bracketed paste mode: one line, no break to run it')
})
