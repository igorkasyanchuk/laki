import assert from 'node:assert/strict'
import { test } from 'node:test'
import { changeWords, cmdWords, convoNote, langOf, personalOutput, readLevel, riskSay, speakable, spokenNote } from '../src/shared/speak.ts'
import { holdLine, matchesRiskHold } from '../src/shared/walk.ts'

test('speakable: two sentences of plain prose, no code, links, paths, URLs or secrets, 240 at most', () => {
  assert.equal(speakable('**Done.** The tests pass now. I also renamed the helper.'), 'Done. The tests pass now.')
  assert.equal(speakable('Run it like this:\n```sh\nnpm test\n```\nThat runs every file.'), 'Run it like this: That runs every file.') // a code fence out
  assert.equal(speakable('Set `PORT` in [the config](https://x.test/doc) and see /Users/me/app/.env or src/app.ts.'), 'Set in the config and see or.')
  assert.equal(speakable('Your key is sk-abcdefghijklmnopqrstuv1234 and it works. Second one.'), 'Your key is and it works. Second one.') // a token: never read out
  assert.equal(speakable('# Title\n- one item\n- two items'), 'Title one item two items')
  assert.equal(speakable('Set max_retry_count to _three_ now.'), 'Set max retry count to three now.') // snake_case isn't emphasis
  const long = speakable(`${'word '.repeat(30)}ends here. ${'more '.repeat(60)}`)
  assert.equal(long, `${'word '.repeat(30)}ends here.`.replace(/\s+/g, ' ')) // cut at its sentence's end
  const one = speakable('x'.repeat(10) + ' ' + 'y '.repeat(200))
  assert.ok(one.length <= 241 && one.endsWith('…'), one) // no sentence end: a word's
  assert.equal(speakable('```\nonly code\n```'), '')
})

test('langOf: by its script, the user\'s languages first; Latin: theirs', () => {
  assert.equal(langOf('Привіт, як справи?', ['uk-UA', 'en-US']), 'uk')
  assert.equal(langOf('Привет, как дела?', ['en-US']), 'ru')
  assert.equal(langOf('こんにちは、世界', []), 'ja')
  assert.equal(langOf('你好世界', []), 'zh')
  assert.equal(langOf('Hello there', ['de-DE']), 'de-DE')
  assert.equal(langOf('Hello', []), undefined)
})

test('spokenNote: "<workspace> asks: <first sentence>", 20 words at most, never quiet, private, recording, dictating or in view', async () => {
  const { spokenNote, SPOKEN_WORDS } = await import('../src/shared/speak.ts')
  const { AGENT_SETTINGS_OK } = await import('../src/daemon/gates.ts')
  const ask = { kind: 'ask' as const, ws: 'web', text: 'May I run the tests? They take a minute.', on: true }
  assert.equal(spokenNote(ask), 'web asks: May I run the tests?')
  assert.equal(spokenNote({ ...ask, kind: 'done', text: 'Added the CSV export. Tests pass.' }), 'web finished: Added the CSV export.')
  assert.equal(spokenNote({ ...ask, text: '' }), 'web asks.')
  for (const k of ['quiet', 'recording', 'private', 'dictating', 'inView'] as const) assert.equal(spokenNote({ ...ask, [k]: true }), '', k)
  assert.equal(spokenNote({ ...ask, on: false }), '', 'off unless on')
  assert.equal(spokenNote({ ...ask, on: undefined }), '', 'unset: off')
  // a secret, code, a path or a link never said
  const s = spokenNote({ ...ask, text: 'Use sk-abcdefghijklmnopqrstuv1234 and `rm -rf /` at /Users/me/x.ts or https://x.dev/a now' })
  assert.doesNotMatch(s, /sk-|abcdef|rm -rf|\/Users|https/)
  // the 20-word cut
  const long = spokenNote({ ...ask, text: Array.from({ length: 40 }, (_, i) => `w${i}`).join(' ') + '.' })
  assert.equal(long.split(' ').length, SPOKEN_WORDS)
  assert.match(long, /^web asks: w0 w1 .* w17…$/)
  assert.ok(!AGENT_SETTINGS_OK.has('voice'), "the settings are the user's: an agent's settingsSet can't turn them on")
})

test("#H1: Out loud's Only on headphones: which outputs are yours alone, by their names; unknown or empty: not", () => {
  const table: [string, boolean][] = [
    ['AirPods Pro', true],
    ['Default - AirPods Pro (Bluetooth)', true],
    ['MacBook Pro Speakers', false],
    ['LG UltraFine Display Audio', false],
    ['Jabra Evolve2 65', false], // a headset that doesn't say so: not told apart from a speaker
    ['Jabra Evolve2 65 Hands-Free', true],
    ['Sony WH-1000XM5 Headphones', true],
    ['Galaxy Buds2', true],
    ['External Headphones', true],
    ['DELL U2723QE (HDMI)', false],
    ['', false],
  ]
  for (const [label, yours] of table) assert.equal(personalOutput(label), yours, label)
  assert.equal(spokenNote({ kind: 'ask', ws: 'web', text: 'May I run the tests?', on: true, silent: true }), '', 'silent: not on headphones')
  assert.equal(spokenNote({ kind: 'ask', ws: 'web', text: 'May I run the tests?', on: true }), 'web asks: May I run the tests?')
})

test("Q14 convoNote: a conversation reads an agent's finish or ask whatever Speak asks and Speak when done say; never Quiet, Recording mode, a private workspace or speakers when only headphones", () => {
  assert.equal(convoNote({ kind: 'done', ws: 'fix-cart', text: 'Done. The cart totals are fixed and tested.' }), 'fix-cart finished: Done. The cart totals are fixed and tested.')
  assert.equal(convoNote({ kind: 'ask', ws: 'shop', text: 'npm install left-pad' }), 'shop asks: npm install left-pad')
  for (const o of [{ quiet: true }, { recording: true }, { private: true }, { silent: true }]) assert.equal(convoNote({ kind: 'done', ws: 'x', text: 'Done.', ...o }), '', JSON.stringify(o))
  assert.equal(convoNote({ kind: 'done', ws: 'x', text: 'See `src/app.ts`: ```diff\n+1\n```' }), 'x finished: See:', 'no code or paths read out')
})


test("Q15 What Conversation reads: each kind's level, the stricter where two meet, secrets never", () => {
  const ws = 'shop'
  const q = { kind: 'ask' as const, ws, text: 'Which database? Pick the one you run.', options: ['Postgres', 'SQLite'] }
  assert.equal(convoNote(q), 'shop asks: Which database? Pick the one you run. Options: Postgres, SQLite.', 'questions on Whole: its options, to answer by voice')
  const longQ = convoNote({ ...q, text: 'Which one should the cache use for now. '.repeat(18), options: ['Use Postgres for the cache layer', 'Use SQLite with WAL mode on', 'Keep the in-memory map as it is'] })
  assert.ok(longQ.endsWith('Options: Use Postgres for the cache layer, Use SQLite with WAL mode on, Keep the in-memory map as it is.') && longQ.length <= 1200, 'a long question leaves its options room')
  assert.equal(convoNote(q, { ask: 'summary' }), 'shop asks: Which database?')
  assert.equal(convoNote(q, { ask: 'skip' }), 'shop asks.')
  assert.equal(convoNote({ ...q, command: 'cd web && NODE_ENV=x npm install left-pad --save', options: ['Yes', 'No'] }), 'shop asks to run npm install. Options: Yes, No.')
  assert.equal(convoNote({ ...q, command: 'npm install left-pad' }, { command: 'skip', ask: 'summary' }), 'shop asks to run a command.')
  assert.equal(convoNote({ ...q, command: 'npm i x', options: ['Yes'] }, { ask: 'skip' }), 'shop asks.', 'questions on Skip: the stricter wins')
  assert.equal(convoNote({ ...q, options: undefined, file: 'src/cart/total.ts', diff: { add: 3, del: 1 } }), 'shop asks to change total.ts, 3 lines in and 1 out.')
  assert.equal(convoNote({ ...q, options: undefined, file: 'src/cart/total.ts', diff: { add: 3, del: 1 } }, { diff: 'skip' }), 'shop asks to change a file.')
  // a finish: two sentences, Laki AI's sum, or none; its changes as a line
  const done = { kind: 'done' as const, ws, text: 'Done. The totals round right. I added tests. And docs.', changes: { n: 3, files: ['src/cart/a.ts', 'src/cart/b.ts', 'src/cart/x/c.ts'] } }
  assert.equal(convoNote(done), 'shop finished: Done. The totals round right. It changed 3 files in src/cart.')
  assert.equal(convoNote({ ...done, sum: 'It fixed the cart totals.' }, { long: 'summary', diff: 'skip' }), 'shop finished: It fixed the cart totals.')
  assert.equal(convoNote(done, { long: 'skip', diff: 'skip' }), 'shop finished.')
  assert.equal(convoNote({ ...done, text: 'Short one.', sum: 'never used' }, { long: 'summary' }), 'shop finished: Short one. It changed 3 files in src/cart.', 'not long: read as it is')
  // code and paths: skipped, or said as a code block and a file's name; a secret never, in any of them
  const code = { kind: 'done' as const, ws, text: 'Set `PORT` in src/app.ts: ```js\nlisten()\n``` key sk-abcdefghijklmnopqrstuv1234 there.' }
  assert.equal(convoNote(code), 'shop finished: Set in: key there.')
  assert.equal(convoNote(code, { code: 'summary' }), 'shop finished: Set PORT in app.ts: (a code block) key there.')
  assert.doesNotMatch(convoNote({ ...q, command: 'curl -H sk-abcdefghijklmnopqrstuv1234' }) + cmdWords('sk-abcdefghijklmnopqrstuv1234 run'), /sk-|abcdef/)
  assert.equal(cmdWords('/usr/bin/git push --force origin main'), 'git push')
  assert.equal(cmdWords('deploy a3f9c0d2e8b14f6a9c7e5d3b1a0f2e4c'), 'deploy', 'a token of no known shape: not read')
  assert.equal(changeWords({ n: 1, files: ['README.md'] }), 'It changed README.md.')
  assert.equal(readLevel({ diff: 'whole' }, 'diff'), 'summary', "a level a kind doesn't have: its default")
})

// B9: a finish's riskiest changed line, said after its words; X26: your phrases in a turn's changes
test('riskSay: a finish names the file, why and its line, in words; no secret, no code marks; none: as before', () => {
  const risk = { file: 'src/auth/session.ts', reason: 'auth', line: '+ if (user.role === "admin") return true' }
  const done = { kind: 'done' as const, ws: 'fix-cart', text: 'Done. The cart is fixed.' }
  assert.equal(riskSay(risk), 'Look at session.ts, auth: added if user.role admin return true.')
  assert.equal(spokenNote({ ...done, on: true, risk }), `${spokenNote({ ...done, on: true })} ${riskSay(risk)}`)
  assert.equal(spokenNote({ ...done, on: true }), 'fix-cart finished: Done.')
  assert.equal(spokenNote({ ...done, kind: 'ask', on: true, risk }), 'fix-cart asks: Done.', 'a finish only')
  assert.equal(spokenNote({ ...done, on: true, risk, recording: true }), '')
  const changes = { n: 2, files: ['src/auth/session.ts', 'src/auth/x.ts'] }
  assert.equal(convoNote({ ...done, changes }), 'fix-cart finished: Done. The cart is fixed. It changed 2 files in src/auth.')
  assert.equal(convoNote({ ...done, changes: { ...changes, risk } }), 'fix-cart finished: Done. The cart is fixed. It changed 2 files in src/auth. Look at session.ts, auth: added if user.role admin return true.')
  assert.equal(convoNote({ ...done, changes: { ...changes, risk }, recording: true }), '')
  assert.equal(convoNote({ ...done, changes: { ...changes, risk } }, { diff: 'skip' }), 'fix-cart finished: Done. The cart is fixed.')
  const said = riskSay({ file: 'a/.env', reason: 'auth', line: `- TOKEN=ghp_${'a1B2'.repeat(9)} ••••` })
  assert.match(said, /^Look at .*, auth: removed /)
  assert.ok(!/ghp_|a1B2/.test(said), said)
  assert.equal(riskSay(undefined), '')
})
test('Risk Hold: your phrases in a line, any case, whole words, never a test file; the first such line of a diff, its secrets masked', () => {
  const at = (line: string, phrases: string[], file = 'db/x.sql') => matchesRiskHold({ file, line }, phrases)
  assert.equal(at('+ drop   table users;', ['rm -rf', 'DROP TABLE']), 'DROP TABLE')
  assert.equal(at('+ git push --force origin', ['push --force']), 'push --force')
  assert.equal(at('+ sh -c "rm -rf $DIR"', ['rm -rf']), 'rm -rf')
  for (const [line, phrases] of [['+ a dropdown', ['drop']], ['+ ok', []], ['+ ok', ['', '  ']], ['+ alarm -rf', ['rm -rf']], ['+ a.c', ['a.*c']]] as [string, string[]][]) assert.equal(at(line, phrases), undefined, line)
  for (const file of ['test/db.sql', 'src/db.test.ts', 'spec/a.rb']) assert.equal(at('+ DROP TABLE x', ['DROP TABLE'], file), undefined, file)
  assert.equal(matchesRiskHold(undefined, ['x']), undefined)
  const diff = (file: string, ...lines: string[]) => `diff --git a/${file} b/${file}\n--- a/${file}\n+++ b/${file}\n@@ -1 +1,${lines.length} @@\n${lines.join('\n')}\n`
  const key = `ghp_${'a1B2'.repeat(9)}`
  const d = diff('test/a.test.sh', '+rm -rf /') + diff('docs/a.md', '-rm -rf old') + diff('bin/clean.sh', '+set -e', `+  rm -rf "$DIR" # ${key}`)
  const hit = holdLine(d, ['DROP TABLE', 'rm -rf'])!
  assert.deepEqual([hit.file, hit.reason], ['bin/clean.sh', 'rm -rf'], 'what it took out, and a test, are not held')
  assert.equal(hit.n, 2, 'its line in the file')
  assert.match(hit.line, /^\+ rm -rf "\$DIR" #/)
  assert.ok(!hit.line.includes(key))
  assert.equal(holdLine(d, ['truncate']), undefined)
})
