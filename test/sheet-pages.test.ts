// test:sheet's pages (src/shared/sheetPages.ts): every one, wide and on the phone, names what must show and what must
// not, so a page added later without a forbidden selector fails npm run check
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { frameNew, SHEET_PAGES, SHEET_PHONE, sheetSel } from '../src/shared/sheetPages.ts'

test('every sheet page has a selector that must show and one that must not', () => {
  for (const [pages, phone] of [[SHEET_PAGES, false], [SHEET_PHONE, true]] as const)
    for (const p of pages) {
      const s = sheetSel(p, phone)
      assert.ok(s?.want.trim(), `${p}${phone ? ' (phone)' : ''}: no selector that must show`)
      assert.ok(s?.not.trim(), `${p}${phone ? ' (phone)' : ''}: no selector that must not show`)
      assert.notEqual(s!.want, s!.not, p)
    }
  assert.ok(SHEET_PHONE.every(p => (SHEET_PAGES as readonly string[]).includes(p)), 'a phone page is a wide one too')
})

test('Projects and the Reader forbid the Review tab, left open by the page before', () => {
  for (const p of ['projects', 'reader']) for (const phone of [false, true]) assert.match(sheetSel(p, phone)!.not, /\.full-review\b/)
  assert.match(sheetSel('projects', true)!.not, /\.board\b.*\.bots-page\b/) // the phone's walk ends on the Board, then a bot
  assert.equal(sheetSel('nope'), undefined)
})

test('Needs you, the Calendar and Usage on the sheet; Needs you (in the drawer) and New workspace on the phone too', () => {
  for (const p of ['needs-you', 'calendar', 'usage']) assert.ok((SHEET_PAGES as readonly string[]).includes(p), p)
  for (const p of ['needs-you', 'new-workspace']) assert.ok((SHEET_PHONE as readonly string[]).includes(p), p)
  assert.match(sheetSel('needs-you', true)!.want, /\.app\.narrow \.sidebar /) // the phone's sidebar is a drawer it opens
  assert.match(sheetSel('calendar')!.not, /\.palette-input/) // ⌘K opened it
})

test("E144: a reloaded page is another frame with the new version's text, not the same one, none, or one still showing the old", () => {
  assert.deepEqual([undefined, { same: true, text: 'Two, longer' }, { same: false, text: 'One' }, { same: false, text: 'Two, longer' }].map(x => frameNew(x, 'Two')), [false, false, false, true])
})
