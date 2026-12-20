// C14: a full-screen agent's turn as Laki keeps it (daemon/turnKeep.ts): a short one as it was; a long one its head,
// its newest rows and one line between that says what was skipped and where the whole of it is, written there masked.
// No daemon: in test:fast
import assert from 'node:assert/strict'
import { existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { TURN_HEAD, TURN_MAX, TurnKeep } from '../src/daemon/turnKeep.ts'

test('TurnKeep: a short turn unchanged; a 2 MB turn keeps its first and last lines and one marker, and writes the whole of it', t => {
  const dir = mkdtempSync(join(tmpdir(), 'laki-turn-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'turns', 'tab1.txt')
  const short = new TurnKeep(file)
  for (const x of ['one', 'two', 'three']) short.push(x)
  assert.deepEqual(short.lines(['now']), ['one', 'two', 'three', 'now'])
  assert.equal(existsSync(file), false, 'nothing written for a short turn')

  const long = new TurnKeep(file)
  const row = (i: number) => `row ${String(i).padStart(6, '0')} ${'x'.repeat(88)}` // 100 characters
  const n = 20_000 // 2 MB
  long.push('ERROR: the first failure, API_KEY=sk-ant-api03-' + 'a'.repeat(40))
  for (let i = 1; i < n; i++) long.push(row(i))
  const got = long.lines(['the screen now'])
  assert.match(got[0], /^ERROR: the first failure/, 'its first line kept')
  assert.equal(got.at(-2), row(n - 1), 'its last line kept')
  assert.equal(got.at(-1), 'the screen now')
  const marks = got.filter(l => l.startsWith('… skipped'))
  assert.equal(marks.length, 1)
  assert.match(marks[0], new RegExp(`^… skipped \\d+ KB, full text: ${file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`))
  const kept = got.filter(l => !l.startsWith('… skipped')).reduce((a, l) => a + l.length + 1, 0)
  assert.ok(kept <= TURN_MAX + 64 && kept > TURN_MAX - 200, `about TURN_MAX kept (${kept})`)
  assert.ok(got.slice(0, got.indexOf(marks[0])).reduce((a, l) => a + l.length + 1, 0) <= TURN_HEAD, 'the head within its share')
  const whole = readFileSync(file, 'utf8').split('\n')
  assert.equal(whole.length - 1, n + 1, 'every row, and the screen now')
  assert.equal(whole[n - 1], row(n - 1))
  assert.doesNotMatch(whole[0], /sk-ant-api03-a{40}/, 'its secrets masked')
  // a new turn writes it anew: the old part gone
  const again = new TurnKeep(file)
  again.push('short')
  assert.equal(existsSync(`${file}.part`), false)
})

// review: its files only you read; a folder it can't write (a file where its folder should be) never throws out of push
test('TurnKeep: its files 0600; one it cannot write stops writing, push never throws, the marker names no file', t => {
  const dir = mkdtempSync(join(tmpdir(), 'laki-turn-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const row = 'x'.repeat(1023)
  const ok = new TurnKeep(join(dir, 'turns', 'a.txt'))
  for (let i = 0; i < (TURN_MAX >> 10) + 50; i++) ok.push(`${i} ${row}`)
  assert.match(ok.lines().join('\n'), /full text: /)
  assert.equal(statSync(join(dir, 'turns', 'a.txt')).mode & 0o777, 0o600)
  assert.equal(statSync(join(dir, 'turns', 'a.txt.part')).mode & 0o777, 0o600)
  writeFileSync(join(dir, 'blocked'), 'a file, not a folder')
  const no = new TurnKeep(join(dir, 'blocked', 'turns', 'b.txt'))
  assert.doesNotThrow(() => { for (let i = 0; i < (TURN_MAX >> 10) + 50; i++) no.push(`${i} ${row}`) })
  const out = no.lines()
  assert.ok(out.some(l => /^… skipped \d+ KB$/.test(l)), 'skipped said, no file named')
})

// S65: its storage folder is the agent's to write too: a link it put there never turns the daemon's write into a write
// of a file of yours (the turn file, its .part, the turns folder, a hard link)
test('TurnKeep: turns/<tab>.txt, its .part or the turns folder as a link, or a hard link: the file outside unchanged', t => {
  const dir = mkdtempSync(join(tmpdir(), 'laki-turn-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const outside = join(dir, 'yours.txt')
  writeFileSync(outside, 'yours\n')
  const storage = join(dir, 'storage')
  mkdirSync(join(storage, 'turns'), { recursive: true })
  const long = (k: InstanceType<typeof TurnKeep>) => {
    for (let i = 0; i < (TURN_MAX >> 10) + 50; i++) k.push(`${i} ${'x'.repeat(1023)}`)
    return k.lines(['now'])
  }
  // the turn file a link: the copy replaces the link, never writes through it
  const file = join(storage, 'turns', 'a.txt')
  symlinkSync(outside, file)
  assert.ok(long(new TurnKeep(file)).some(l => /full text: /.test(l)))
  assert.equal(readFileSync(outside, 'utf8'), 'yours\n')
  assert.equal(lstatSync(file).isSymbolicLink(), false, 'the link replaced by the copy')
  // its .part a link, put there once the turn began: nothing more written, the marker names no file
  const b = join(storage, 'turns', 'b.txt')
  const k = new TurnKeep(b)
  symlinkSync(outside, `${b}.part`)
  assert.ok(long(k).some(l => /^… skipped \d+ KB$/.test(l)))
  assert.equal(readFileSync(outside, 'utf8'), 'yours\n')
  // a hard link to yours as its .part: refused before it's emptied
  const c = join(storage, 'turns', 'c.txt')
  const kc = new TurnKeep(c)
  linkSync(outside, `${c}.part`)
  assert.ok(long(kc).some(l => /^… skipped \d+ KB$/.test(l)))
  assert.equal(readFileSync(outside, 'utf8'), 'yours\n')
  // the turns folder a link out of the storage folder: nothing written there
  const away = join(dir, 'away')
  mkdirSync(away)
  const s2 = join(dir, 'storage2')
  mkdirSync(s2)
  symlinkSync(away, join(s2, 'turns'))
  assert.ok(long(new TurnKeep(join(s2, 'turns', 'd.txt'))).some(l => /^… skipped \d+ KB$/.test(l)))
  assert.equal(existsSync(join(away, 'd.txt.part')), false)
  assert.equal(existsSync(join(away, 'd.txt')), false)
})
