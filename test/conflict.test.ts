// F17: a conflicted file's markers (shared/conflict.ts): read into places, written back with each one's pick
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { conflictDrafts, parseConflict, placesIn, type Take, takeParts, takeText } from '../src/shared/conflict.ts'

const take = (text: string, ...t: Take[]) => takeParts(parseConflict(text)!, t)

test('parseConflict: merge and diff3 markers, two places, the lines around them', () => {
  const text = 'a\n<<<<<<< HEAD\nmine 1\n=======\ntheirs 1\ntheirs 2\n>>>>>>> main\nb\n<<<<<<< HEAD\n||||||| 1a2b3c4\nwas\n=======\nnew\n>>>>>>> main\n'
  const parts = parseConflict(text)!
  assert.deepEqual(parts, ['a\n', { mine: 'mine 1\n', theirs: 'theirs 1\ntheirs 2\n', line: 2 }, 'b\n', { mine: '', base: 'was\n', theirs: 'new\n', line: 9 }])
  assert.equal(take(text, 'mine', 'theirs'), 'a\nmine 1\nb\nnew\n')
  assert.equal(take(text, 'both', 'mine'), 'a\nmine 1\ntheirs 1\ntheirs 2\nb\n')
  assert.equal(take(text, { text: 'edited\n' }, 'both'), 'a\nedited\nb\nnew\n')
  assert.equal(take(text, 'mine'), undefined, 'one not picked yet')
  // a rebase: git's first side is the branch it goes onto, yours the second
  assert.deepEqual(placesIn(parseConflict(text, true)!).map(p => [p.mine, p.theirs]), [['theirs 1\ntheirs 2\n', 'mine 1\n'], ['new\n', '']])
})

test('parseConflict: CRLF kept, no newline at the end, a ======= that is text', () => {
  const crlf = 'a\r\n<<<<<<< HEAD\r\nx\r\n=======\r\ny\r\n>>>>>>> main\r\nz'
  assert.deepEqual(placesIn(parseConflict(crlf)!), [{ mine: 'x\r\n', theirs: 'y\r\n', line: 2 }])
  assert.equal(take(crlf, 'mine'), 'a\r\nx\r\nz')
  assert.equal(take(crlf, 'both'), 'a\r\nx\r\ny\r\nz')
  const end = '<<<<<<< HEAD\nx\n=======\ny\n>>>>>>> main' // the last marker the file's last bytes
  assert.equal(take(end, 'theirs'), 'y\n')
  assert.equal(takeText({ mine: 'x', theirs: 'y\r\n', line: 1 }, 'both'), 'x\r\ny\r\n', "a side with no newline doesn't run into the other")
  const md = 'Title\n=======\n\n<<<<<<< HEAD\nx\n=======\ny\n>>>>>>> main\nEnd\n=======\n'
  assert.deepEqual(parseConflict(md), ['Title\n=======\n\n', { mine: 'x\n', theirs: 'y\n', line: 4 }, 'End\n=======\n'])
  assert.deepEqual(parseConflict('no markers\n========\n'), ['no markers\n========\n'])
  assert.deepEqual(parseConflict(''), [])
})

test("parseConflict: markers that can't be read for sure: none, never a guess", () => {
  for (const bad of ['<<<<<<< HEAD\nx\n', '<<<<<<< HEAD\nx\n=======\ny\n', '<<<<<<< HEAD\nx\n>>>>>>> main\n', '<<<<<<< a\n<<<<<<< b\n=======\n>>>>>>> b\n=======\n>>>>>>> a\n', '<<<<<<< HEAD\nTitle\n=======\nx\n=======\ny\n>>>>>>> main\n'])
    assert.equal(parseConflict(bad), undefined, bad)
})

test('parseConflict: a >>>>>>> that is the file\'s own text (R46): before the first place always; after one, only when a side had it and not the closing line', () => {
  assert.deepEqual(parseConflict('>>>>>>> quote\nx\n======='), ['>>>>>>> quote\nx\n======='], 'a ======= with no newline at the end too')
  const place = '<<<<<<< HEAD\nx\n=======\ny\n>>>>>>> main\n'
  assert.deepEqual(parseConflict(`>>>>>>> quote\n${place}`), ['>>>>>>> quote\n', { mine: 'x\n', theirs: 'y\n', line: 2 }])
  const after = `${place}z\n>>>>>>> quote\nend\n`
  assert.equal(parseConflict(after), undefined, 'which of the two closed it is not known')
  assert.deepEqual(parseConflict(after, false, ['>>>>>>> quote']), [{ mine: 'x\n', theirs: 'y\n', line: 1 }, 'z\n>>>>>>> quote\nend\n'])
  // the quote is in a side: the first > is the side's own, so nothing is sure
  const inside = '<<<<<<< HEAD\nx\n=======\ny\n>>>>>>> quote\nz\n>>>>>>> main\n'
  assert.equal(parseConflict(inside, false, ['>>>>>>> quote']), undefined)
  assert.equal(parseConflict(`${place}x\n>>>>>>> main\n`, false, ['>>>>>>> main']), undefined, "git's label and the file's own line are the same")
  assert.equal(parseConflict('<<<<<<< HEAD\nx\n=======', false, ['>>>>>>> quote']), undefined, 'one not closed')
})

// R51
test('conflictDrafts: picks and Edit text by workspace and file, for the file as it was read; on disk too; saved or over: gone', () => {
  let text = ''
  const disk = { read: () => text, write: (s: string) => void (text = s) }
  const a = conflictDrafts(disk)
  a.set('w1', 'a.ts', { was: 'x', takes: ['mine', undefined, { text: 'mine\n' }] })
  a.set('w2', 'a.ts', { was: 'x', takes: ['theirs'] })
  assert.deepEqual(a.get('w1', 'a.ts', 'x'), ['mine', undefined, { text: 'mine\n' }])
  // a reload: from the disk; each workspace and file its own
  const b = conflictDrafts(disk)
  assert.deepEqual(b.get('w1', 'a.ts', 'x'), ['mine', undefined, { text: 'mine\n' }])
  assert.deepEqual(b.get('w2', 'a.ts', 'x'), ['theirs'])
  assert.equal(b.get('w1', 'b.ts', 'x'), undefined)
  // the file changed since: forgotten, there too
  assert.equal(b.get('w2', 'a.ts', 'y'), undefined)
  assert.equal(b.get('w2', 'a.ts', 'x'), undefined)
  // another window's kept as this one writes; saved, or the merge over: gone
  b.set('w1', 'b.ts', { was: 'x', takes: ['both'] })
  a.set('w3', 'c.ts', { was: 'x', takes: ['mine'] })
  assert.deepEqual(conflictDrafts(disk).get('w1', 'b.ts', 'x'), ['both'])
  a.drop('w3', 'c.ts')
  b.drop('w1')
  assert.deepEqual([b.get('w1', 'a.ts', 'x'), b.get('w1', 'b.ts', 'x'), text], [undefined, undefined, ''])
  a.set('w1', 'a.ts', { was: 'x', takes: [undefined] })
  assert.equal(text, '', 'nothing picked: nothing kept')
  // past the cap the oldest goes from the disk, not from memory; a broken or refused disk: memory alone
  a.set('w', 'old', { was: 'x', takes: ['mine'] }, 1)
  a.set('w', 'big', { was: 'x', takes: [{ text: 'b'.repeat(399_990) }] }, 2)
  assert.deepEqual([conflictDrafts(disk).get('w', 'old', 'x'), a.get('w', 'old', 'x')], [undefined, ['mine']])
  const c = conflictDrafts({ read: () => '{"w\\u0000a":{"was":1}', write: () => {} })
  c.set('w', 'a', { was: 'x', takes: ['mine'] })
  assert.deepEqual(c.get('w', 'a', 'x'), ['mine'])
})
