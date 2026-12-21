// C14: a full-screen agent's turn as Laki keeps it (daemon/turnKeep.ts): a short one as it was; a long one its head,
// its newest rows and one line between that says what was skipped and where the whole of it is, written there masked.
// No daemon: in test:fast
import assert from 'node:assert/strict'
import { existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { CUT_LINE, TURN_FILE_MAX, TURN_HEAD, TURN_MAX, TurnKeep, turnDrop } from '../src/daemon/turnKeep.ts'
import { createIn, readIn, readStorage, writeNoFollow } from '../src/daemon/storageIO.ts'
import { execFileSync } from 'node:child_process'
import { scrollbackSet, Session, termOpts } from '../src/daemon/session.ts'
import { SCROLLBACK } from '../src/shared/types.ts'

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

// R85: the whole turn's copy is bounded (TURN_FILE_MAX, its cut line last), a PEM key split over rows masked whole, and
// a second lines() mid-turn writes the same whole (its .part stays for it: laki screen --reply reads a turn more than once)
test('TurnKeep: a 30 MB turn leaves at most 20 MB ending with the cut line; a PEM key over 20 rows has no base64 row; lines() twice the same', t => {
  const dir = mkdtempSync(join(tmpdir(), 'laki-turn-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const big = join(dir, 'turns', 'big.txt')
  const k = new TurnKeep(big)
  const row = 'y'.repeat(99)
  for (let i = 0; i < 300_000; i++) k.push(row)
  assert.ok(k.lines(['now']).some(l => l.endsWith(`full text: ${big}`)))
  assert.ok(statSync(big).size <= TURN_FILE_MAX, `${statSync(big).size} bytes`)
  assert.ok(readFileSync(big, 'utf8').endsWith(`${CUT_LINE}\n`), 'its cut line last')
  // a PEM key's rows, each its own, dropped into the file: none of its base64 there
  const pem = join(dir, 'turns', 'pem.txt')
  const p = new TurnKeep(pem)
  const b64 = Array.from({ length: 20 }, (_, i) => `MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQ${String(i).padStart(14, '0')}`)
  p.push('before the key')
  p.push('-----BEGIN PRIVATE KEY-----')
  for (const r of b64) p.push(r)
  p.push('-----END PRIVATE KEY-----')
  p.push('after the key')
  for (let i = 0; i < (TURN_MAX >> 10) + 80; i++) p.push(`${i} ${'z'.repeat(1023)}`)
  p.lines()
  const text = readFileSync(pem, 'utf8')
  assert.ok(text.includes('before the key') && text.includes('after the key'))
  assert.ok(!/MIIEvQ/.test(text), 'no base64 row of it')
  // twice mid-turn: the same whole, nothing lost or doubled
  const two = join(dir, 'turns', 'two.txt')
  const w = new TurnKeep(two)
  for (let i = 0; i < (TURN_MAX >> 10) + 50; i++) w.push(`${i} ${'q'.repeat(1023)}`)
  w.lines(['a'])
  const first = readFileSync(two, 'utf8')
  w.lines(['a'])
  assert.equal(readFileSync(two, 'utf8'), first)
  w.push('later')
  w.lines()
  assert.equal(readFileSync(two, 'utf8').split('\n').filter(Boolean).length, (TURN_MAX >> 10) + 51, 'each row once')
})

// R89: a FIFO (or a device) its agent put in place of one of Laki's files in the storage folder: read and write return at
// once (O_NONBLOCK, a plain file only), said once and skipped; the daemon never waits on it
test('R89: a FIFO in place of a storage file: readStorage and writeNoFollow return at once', () => {
  const dir = mkdtempSync(join(tmpdir(), 'laki-fifo-'))
  const names = ['.laki-copied.json', '.laki-opinion.json', 'README.md']
  for (const n of names) execFileSync('mkfifo', [join(dir, n)])
  const t0 = Date.now()
  const said: string[] = []
  for (const n of names) assert.equal(readStorage(dir, join(dir, n), 1 << 20, m => said.push(m)), undefined)
  for (const n of names) assert.equal(readStorage(dir, join(dir, n), 1 << 20, m => said.push(m)), undefined) // once each
  assert.throws(() => writeNoFollow(dir, join(dir, 'README.md'), 'x'))
  assert.ok(Date.now() - t0 < 1000, 'within a second')
  assert.equal(said.length, 3)
  assert.match(said[0], /not a plain file: skipped/)
  assert.equal(readStorage(dir, join(dir, 'none.json'), 10, m => said.push(m)), undefined, 'none there: nothing said')
  writeFileSync(join(dir, 'ok.json'), '{}')
  assert.equal(readStorage(dir, join(dir, 'ok.json'), 10, m => said.push(m)), '{}')
  rmSync(dir, { recursive: true })
})

// E20: storageIO.ts' four calls, each fed what an agent may put at a name of its storage folder: a link to a file of
// yours, a link to nothing, a hard link to yours, a FIFO, a folder that's a link out. Your files stay as they were,
// nothing is made outside, nothing waits
test('E20: storageIO: links, a dangling link, a hard link, a FIFO and a linked folder, for every call', () => {
  const top = mkdtempSync(join(tmpdir(), 'laki-sio-'))
  const root = join(top, 'storage')
  const out = join(top, 'out')
  mkdirSync(root)
  mkdirSync(out)
  const yours = join(out, 'yours.txt')
  writeFileSync(yours, 'mine')
  const ghost = join(out, 'ghost.txt')
  const cases: [string, (p: string) => void][] = [
    ['a link', p => symlinkSync(yours, p)],
    ['a link to nothing', p => symlinkSync(ghost, p)],
    ['a hard link', p => linkSync(yours, p)],
    ['a FIFO', p => execFileSync('mkfifo', [p])],
  ]
  const t0 = Date.now()
  for (const [what, make] of cases) {
    const name = what.replace(/\W+/g, '-')
    const at = join(root, `${name}.json`)
    make(at)
    assert.throws(() => writeNoFollow(root, at, 'x'), Error, `writeNoFollow: ${what}`)
    assert.throws(() => readIn(root, at, 1 << 20), Error, `readIn: ${what}`)
    assert.equal(readStorage(root, at, 1 << 20, () => {}), undefined, `readStorage: ${what}`)
    assert.equal(createIn(root, n => join(root, n > 1 ? `${name}-${n}.json` : `${name}.json`), 'new'), join(root, `${name}-2.json`), `createIn: ${what}`)
  }
  // a folder that's a link out of the storage folder: every call refused, nothing made in it
  symlinkSync(out, join(root, 'lk'))
  const via = join(root, 'lk', 'f.json')
  assert.throws(() => writeNoFollow(root, via, 'x'), /outside its storage folder/)
  assert.throws(() => readIn(root, join(root, 'lk', 'yours.txt'), 1 << 20), /a link out of its storage folder/)
  assert.equal(readStorage(root, join(root, 'lk', 'yours.txt'), 1 << 20, () => {}), undefined)
  assert.throws(() => createIn(root, () => via, 'x'), /a link out of its storage folder/)
  assert.ok(Date.now() - t0 < 1000, 'nothing waited')
  assert.equal(readFileSync(yours, 'utf8'), 'mine', 'yours as it was')
  assert.ok(!existsSync(ghost) && !existsSync(join(out, 'f.json')), 'nothing made outside')
  rmSync(top, { recursive: true })
})

// C18: Settings' history: a larger one keeps more of a terminal's lines in what's saved; out of 1,000 to 50,000: 5,000
test('C18: the saved screen keeps more lines with a larger scrollback; a live terminal follows a change', async t => {
  const run = async () => {
    const s = new Session('h', '/bin/sh', ['-c', 'seq 1 12000; sleep 30'], { cwd: tmpdir(), env: process.env as Record<string, string>, cols: 40, rows: 10 })
    t.after(() => s.kill())
    for (let i = 0; i < 200 && !s.allText().includes('12000'); i++) await new Promise(r => setTimeout(r, 50))
    return s
  }
  t.after(() => scrollbackSet(undefined))
  scrollbackSet(999999)
  assert.equal(termOpts.scrollback, SCROLLBACK, 'out of range: the default')
  const small = await run()
  const lines = (x: Session) => x.saved()!.split(/\r?\n/).length
  assert.ok(lines(small) <= SCROLLBACK + 20, String(lines(small)))
  scrollbackSet(20000)
  const big = await run()
  assert.ok(lines(big) >= 12000, String(lines(big)))
  scrollbackSet(2000, [big])
  assert.equal(big.term.options.scrollback, 2000, 'a live one follows')
  assert.ok(lines(big) <= 2000 + 20, String(lines(big)))
})

// R92: a long turn's file rewritten only for what's new: a second lines() with no new output writes nothing; more output
// adds only the .part's new bytes and the new rest, the content as a whole rewrite would have it
test('R92: lines() again with nothing new leaves the turn file as it is; new rows add to it, the same as whole', t => {
  const dir = mkdtempSync(join(tmpdir(), 'laki-turn-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'turns', 'tab1.txt')
  const k = new TurnKeep(file)
  const row = (i: number) => `row ${String(i).padStart(6, '0')} ${'x'.repeat(88)}`
  for (let i = 0; i < 8000; i++) k.push(row(i))
  k.lines(['now'])
  const a = statSync(file)
  const text = readFileSync(file, 'utf8')
  k.lines(['now'])
  const b = statSync(file)
  assert.deepEqual([b.ino, b.mtimeMs, readFileSync(file, 'utf8')], [a.ino, a.mtimeMs, text], 'nothing new: not written again')
  for (let i = 8000; i < 16000; i++) k.push(row(i))
  k.lines(['later'])
  const c = statSync(file)
  assert.equal(c.ino, a.ino, 'added to, not replaced')
  const got = readFileSync(file, 'utf8')
  const fresh = new TurnKeep(join(dir, 'turns', 'tab2.txt'))
  for (let i = 0; i < 16000; i++) fresh.push(row(i))
  fresh.lines(['later'])
  assert.equal(got, readFileSync(join(dir, 'turns', 'tab2.txt'), 'utf8'), 'the same as a whole rewrite')
})

// R93: a tab's long-turn files removed by name: a link there goes, never what it points at; turns/ a link out: none
test('R93: turnDrop removes a tab\'s three files, a link as a link; nothing through a turns folder that links out', t => {
  const root = mkdtempSync(join(tmpdir(), 'laki-drop-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const st = join(root, 'storage')
  const away = join(root, 'away')
  mkdirSync(join(st, 'turns'), { recursive: true })
  mkdirSync(away)
  writeFileSync(join(away, 'mine.txt'), 'yours')
  writeFileSync(join(st, 'turns', 't1.txt'), 'a')
  writeFileSync(join(st, 'turns', 't1.txt.part'), 'b')
  symlinkSync(join(away, 'mine.txt'), join(st, 'turns', 't1.txt.tmp'))
  writeFileSync(join(st, 'turns', 't2.txt'), 'other tab')
  turnDrop(st, 't1')
  assert.ok(!existsSync(join(st, 'turns', 't1.txt')) && !existsSync(join(st, 'turns', 't1.txt.part')) && !lstatSync(join(st, 'turns', 't1.txt.tmp'), { throwIfNoEntry: false }), 'the three gone')
  assert.equal(readFileSync(join(away, 'mine.txt'), 'utf8'), 'yours', 'the link went, not its file')
  assert.ok(existsSync(join(st, 'turns', 't2.txt')), "another tab's stays")
  const st2 = join(root, 'storage2')
  mkdirSync(st2)
  writeFileSync(join(away, 't3.txt'), 'outside')
  symlinkSync(away, join(st2, 'turns'))
  turnDrop(st2, 't3')
  assert.equal(readFileSync(join(away, 't3.txt'), 'utf8'), 'outside', 'turns/ a link out: nothing removed')
  turnDrop(st, '../x')
})
