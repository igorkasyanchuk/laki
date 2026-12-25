// U73: the Bots list's and the Workflows index's quick filter (renderer listFilter.ts): words in a name, group, project
// or state, any case; nothing typed keeps all; the arrows' pick stays inside the matches
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { botRows, listMatch, matchWords, sideWhy, sideWords, stepIn } from '../src/renderer/src/listFilter.ts'

const bots = [
  { name: 'Release lead', group: 'Release', state: 'working', projects: ['shop'] },
  { name: 'Reviewer', group: 'Release', state: 'asks needs you', projects: ['blog'] },
  { name: 'Docs bot', group: undefined, state: 'idle', off: true, projects: [] as string[] },
]
const words = (b: (typeof bots)[number]) => [b.name, b.group, b.state, b.off && 'off', ...b.projects]

test('U73: the matcher finds by name, group, project and state, every word, any case; nothing typed: all', () => {
  assert.deepEqual(listMatch(bots, '', words), bots)
  assert.deepEqual(listMatch(bots, '   ', words), bots)
  assert.deepEqual(listMatch(bots, 'REVIEW', words).map(b => b.name), ['Reviewer'], 'by name')
  assert.deepEqual(listMatch(bots, 'release', words).map(b => b.name), ['Release lead', 'Reviewer'], 'by group')
  assert.deepEqual(listMatch(bots, 'asks', words).map(b => b.name), ['Reviewer'], 'by state')
  assert.deepEqual(listMatch(bots, 'working', words).map(b => b.name), ['Release lead'])
  assert.deepEqual(listMatch(bots, 'off', words).map(b => b.name), ['Docs bot'])
  assert.deepEqual(listMatch(bots, 'shop', words).map(b => b.name), ['Release lead'], 'by project')
  assert.deepEqual(listMatch(bots, 'release asks', words).map(b => b.name), ['Reviewer'], 'every word')
  assert.equal(matchWords('x', [undefined, false, null, '']), false)
})

test('U73: the arrows stay inside the matches; none: -1', () => {
  assert.equal(stepIn(-1, 3, 'ArrowDown'), 0)
  assert.equal(stepIn(0, 3, 'ArrowDown'), 1)
  assert.equal(stepIn(2, 3, 'ArrowDown'), 2, 'the last stays')
  assert.equal(stepIn(0, 3, 'ArrowUp'), 0, 'the first stays')
  assert.equal(stepIn(2, 3, 'ArrowUp'), 1)
  assert.equal(stepIn(1, 0, 'ArrowDown'), -1)
  const bot = readFileSync(new URL('../src/renderer/src/Bots.tsx', import.meta.url), 'utf8')
  const wf = readFileSync(new URL('../src/renderer/src/Workflows.tsx', import.meta.url), 'utf8')
  assert.match(bot, /aria-label="Filter bots: name, group, project or state"/)
  assert.match(wf, /aria-label="Filter workflows: name, group, project or state"/)
  assert.doesNotMatch(readFileSync(new URL('../src/renderer/src/styles.css', import.meta.url), 'utf8'), /\.list-filter/, 'its CSS in the lazy pages')
})

test("U143: the sidebar's filter finds a workspace by its ticket, a tab, its project, words from different ones; says which ticket or tab when its row doesn't", () => {
  const w = { id: 'ws1', name: 'fix-cart-total', branch: 'laki/fix-cart', ticket: { key: 'PAY-482', title: 'Cart total off by a cent' }, pr: { number: 42, title: 'Round to cents', author: 'ann' } }
  const tabs = [{ name: 'claude' }, { name: 'server logs', alias: 'logs' }]
  const hit = (q: string) => matchWords(q, sideWords(w, tabs, 'shop'))
  for (const q of ['pay-482', 'cent', 'server', '@logs', 'shop', '#42', 'cart ann', 'fix PAY-482', 'laki/ shop server']) assert.ok(hit(q), q)
  assert.ok(!hit('fix nowhere'), 'every word')
  assert.ok(matchWords('#7', sideWords({ id: 'x', prUrl: 'https://github.com/a/b/pull/7' }, [])), "a PR's link alone")
  const why = (q: string) => sideWhy(q, w, tabs, 'shop')
  assert.deepEqual([why('482'), why('cart logs'), why('fix'), why('ann'), why('')], ['PAY-482 Cart total off by a cent', 'server logs @logs', undefined, undefined, undefined])
})

test('botRows (U153): a pinned lead unfolds its helpers under it, the filter finds a folded one, in the order they’re drawn', () => {
  const b = (id: string, o: object = {}) => ({ id, ...o }) as { id: string; under?: string; pinned?: number; group?: string }
  const all = [b('triage'), b('lead', { pinned: 2 }), b('notes', { under: 'lead' }), b('tests', { under: 'lead' }), b('star', { under: 'lead', pinned: 1 }), b('zed', { group: 'Ops' }), b('zed-helper', { under: 'zed' }), b('orphan', { under: 'gone' })]
  const rows = (o: { unfolded?: string[]; open?: string; q?: string }) => (r => [r.pinned.map(x => x.id).join(' '), r.listed.map(x => x.id).join(' ')])(botRows(all, { unfolded: [], q: '', words: x => [x.id], ...o }))
  assert.deepEqual(rows({}), ['star lead', 'triage orphan zed'], 'folded; a helper with no lead is a row of its own')
  assert.deepEqual(rows({ unfolded: ['lead', 'zed'] }), ['star lead notes tests', 'triage orphan zed zed-helper'], 'the pinned helper once')
  assert.deepEqual(rows({ open: 'tests' }), ['star lead notes tests', 'triage orphan zed'], 'the open one is never hidden')
  assert.deepEqual(rows({ q: 'notes' }), ['notes', ''], 'a folded helper, its lead not added')
  assert.deepEqual(rows({ q: 'ZED' }), ['', 'zed zed-helper'])
  assert.deepEqual(rows({ q: 'nothing' }), ['', ''])
})
