import { test } from 'node:test'
import assert from 'node:assert/strict'
import { counted, kindOf, storageNote } from '../src/shared/storage.ts'

test('F14 kindOf: a known folder first, else the extension, else other; Laki own and scratch never counted', () => {
  for (const [path, kind] of [
    ['screenshots/home.txt', 'screenshots'], ['recordings/a.bin', 'recordings'], ['reports/x', 'reports'], ['data/q.md', 'data'],
    ['a.png', 'screenshots'], ['b.JPEG', 'screenshots'], ['c.webp', 'screenshots'], ['m.mov', 'recordings'], ['t.gif', 'recordings'], ['clip.webm', 'recordings'], ['clip.mp4', 'recordings'],
    ['r.html', 'reports'], ['r.htm', 'reports'], ['r.md', 'reports'], ['r.markdown', 'reports'], ['r.pdf', 'reports'],
    ['d.csv', 'data'], ['d.tsv', 'data'], ['d.json', 'data'], ['d.ndjson', 'data'], ['d.xlsx', 'data'], ['d.sqlite', 'data'], ['d.db', 'data'],
    ['review-1234/report.md', 'reports'], ['review-1234/notes', 'other'], ['Makefile', 'other'], ['screenshots', 'other'],
    ['proof/1/after.png', 'laki'], ['briefs/b.md', 'laki'], ['flows/f.json', 'laki'], ['chats/t.jsonl', 'laki'], ['canvas.html', 'laki'],
    ['scratch/a.png', 'scratch'], ['scratch/gen.py', 'scratch'],
  ] as const) assert.equal(kindOf(path), kind, path)
  assert.deepEqual(['screenshots/a.png', 'scratch/gen.py', 'proof/1/after.png'].filter(counted), ['screenshots/a.png'])
  const note = storageNote()
  assert.ok(note.length < 1600, `${note.length}`)
  for (const w of ['`screenshots/`', '`scratch/`', '7 days', '`proof/`', '`briefs/`', '`flows/`', '`chats/`', 'review-1234/', '[InternetShortcut]', "printf '[InternetShortcut]\\nURL=%s\\n'"]) assert.ok(note.includes(w), w)
})
