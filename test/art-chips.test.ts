// U26: the Artifacts strip's chips and filter (renderer/artChips.ts)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { artPick, artStale, csvHead, inSight, lakiRows } from '../src/renderer/src/artChips.ts'

const files = [
  { path: 'screenshots/home.png', size: 1, at: 9 },
  { path: 'shot-2.jpg', size: 1, at: 8 },
  { path: 'reports/review.html', size: 1, at: 7 },
  { path: 'data/sales.csv', size: 1, at: 6 },
  { path: 'notes.txt', size: 1, at: 5 },
  { path: 'proof/100/after.png', size: 1, at: 4 },
  { path: 'proof/200/checks.md', size: 1, at: 3 },
  { path: 'briefs/login/brief.json', size: 1, at: 2 },
  { path: 'flows/signup.json', size: 1, at: 1 },
  { path: 'canvas.html', size: 1, at: 1 },
  { path: 'scratch/gen.py', size: 1, at: 10 },
  { path: 'chats/a.json', size: 1, at: 10 },
]
const links = [{ path: 'Deploy preview.url', title: 'Deploy preview', at: 11 }]
const paths = (r: { cards: { path: string }[] }) => r.cards.map(c => c.path)

test('chips: counts per kind, Laki and scratch kept apart', () => {
  const r = artPick(files, links, 'all')
  assert.deepEqual(r.counts, { all: 6, links: 1, screenshots: 2, reports: 1, data: 1, laki: 5 })
  assert.deepEqual(paths(r), ['Deploy preview.url', 'screenshots/home.png', 'shot-2.jpg', 'reports/review.html', 'data/sales.csv', 'notes.txt'])
})

test('a kind, a word, both, none', () => {
  assert.deepEqual(paths(artPick(files, links, 'screenshots')), ['screenshots/home.png', 'shot-2.jpg'])
  assert.deepEqual(paths(artPick(files, links, 'all', 'deploy')), ['Deploy preview.url']) // a link's title
  assert.deepEqual(paths(artPick(files, links, 'all', 'REV')), ['Deploy preview.url', 'reports/review.html']) // the title's "preview" too
  assert.deepEqual(paths(artPick(files, links, 'screenshots', 'home png')), ['screenshots/home.png']) // every word
  const none = artPick(files, links, 'data', 'home')
  assert.deepEqual(none.cards, [])
  assert.equal(none.counts.data, 1) // the words leave the counts alone
  assert.deepEqual(paths(artPick(files, links, 'laki')), ['proof/100/after.png', 'proof/200/checks.md', 'briefs/login/brief.json', 'flows/signup.json', 'canvas.html'])
})

test('From Laki rows', () => {
  assert.deepEqual(lakiRows(files), { proof: 2, briefs: ['login'], flows: 1, canvas: true })
  assert.deepEqual(lakiRows([]), { proof: 0, briefs: [], flows: 0, canvas: false })
})

test('a Data card: the first lines, the rows past the head', () => {
  assert.deepEqual(csvHead('a,b\n1,2\n\n3,4\n', false), { rows: [['a', 'b'], ['1', '2'], ['3', '4']], total: 2 })
  assert.deepEqual(csvHead('x\ty\n1\t2', true, 1), { rows: [['x', 'y']], total: 1 })
  assert.deepEqual(csvHead('', false), { rows: [], total: 0 })
})

test('R159: artStale: a rewritten or removed file goes, then the ones used longest ago past the cap; in sight or shown big: kept', () => {
  const live = new Set(['a@2', 'b@1', 'c@1', 'd@1'])
  assert.deepEqual(artStale(['a@1', 'a@2', 'b@1'], live, new Set()), ['a@1'], 'the old version')
  assert.deepEqual(artStale(['b@1', 'a@2', 'c@1', 'd@1'], live, new Set(), 2), ['b@1', 'a@2'], 'used longest ago first')
  assert.deepEqual(artStale(['b@1', 'a@2', 'c@1', 'd@1'], live, new Set(['b@1']), 2), ['a@2', 'c@1'], 'shown big: kept')
  assert.deepEqual(artStale(['b@1', 'a@2', 'c@1'], live, live, 1), [], 'all in sight: none, or they would be read again and again')
  assert.deepEqual(artStale(['a@1'], live, new Set(['a@1'])), [], 'shown as it was rewritten: till its new one is')
  // the strip's card and Larger's of one file: Larger's scrolled away or closed, the strip's is in view still
  const m = new Map<string, number>()
  inSight(m, 'b@1', true), inSight(m, 'b@1', true), inSight(m, 'b@1', false)
  assert.deepEqual([...m.keys()], ['b@1'])
  inSight(m, 'b@1', false)
  assert.equal(m.size, 0)
})

test('artNewer (U152): the page shown was written again since; another file’s time says nothing', async () => {
  const { artNewer } = await import('../src/renderer/src/artChips.ts')
  assert.deepEqual([artNewer({ path: 'a.html', at: 5 }, { path: 'a.html', at: 4 }), artNewer({ path: 'a.html', at: 4 }, { path: 'a.html', at: 4 }), artNewer({ path: 'b.html', at: 9 }, { path: 'a.html', at: 4 })], [true, false, false])
})
