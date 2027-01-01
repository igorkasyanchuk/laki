// U70: the keys a radiogroup's or a tablist's role promises (renderer roving.ts, ui.tsx useRoving): arrows step and
// wrap, Home and End jump, any other key is left alone
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { pageFindAt, rovingNext } from '../src/renderer/src/roving.ts'

test('U70: rovingNext: arrows move and wrap, Home and End jump, another key or no items: none', () => {
  assert.equal(rovingNext('ArrowRight', 0, 3), 1)
  assert.equal(rovingNext('ArrowDown', 1, 3), 2)
  assert.equal(rovingNext('ArrowRight', 2, 3), 0, 'past the last: the first')
  assert.equal(rovingNext('ArrowLeft', 0, 3), 2, 'before the first: the last')
  assert.equal(rovingNext('ArrowUp', 2, 3), 1)
  assert.equal(rovingNext('Home', 2, 3), 0)
  assert.equal(rovingNext('End', 0, 3), 2)
  assert.equal(rovingNext('ArrowRight', -1, 3), 1, 'none picked: from the first')
  assert.equal(rovingNext('Enter', 1, 3), undefined)
  assert.equal(rovingNext('a', 1, 3), undefined)
  assert.equal(rovingNext('ArrowRight', 0, 0), undefined)
  assert.equal(rovingNext('ArrowLeft', 0, 1), 0)
})

test('U70: the Board look and the conflict files use it; a bot card opens on Space too; the Viewed box is named', () => {
  const src = (f: string) => readFileSync(new URL(`../src/renderer/src/${f}`, import.meta.url), 'utf8')
  assert.match(src('Board.tsx'), /role="radiogroup" aria-label="Look" onKeyDown=\{looks\.onKeyDown\}/)
  assert.match(src('Conflicts.tsx'), /role="tablist" aria-label="Conflicted files" onKeyDown=\{tabs\.onKeyDown\}/)
  assert.match(src('Bots.tsx'), /<button type="button" className="bot-card-open" aria-label=\{`Open \$\{b\.name\}'s chat`\}/) // a button: Enter and Space are its own
  assert.match(src('FullReview.tsx'), /aria-label=\{`Mark \$\{f\.path\} viewed`\}/)
})

test('U304: ⌘F on a page: the text last clicked in, else its filter, else its text; none: the key goes on', () => {
  assert.equal(pageFindAt({ last: true, filter: true, text: true }), 'last')
  assert.equal(pageFindAt({ last: false, filter: true, text: true }), 'filter')
  assert.equal(pageFindAt({ last: false, filter: false, text: true }), 'text')
  assert.equal(pageFindAt({ last: false, filter: false, text: false }), undefined)
})
