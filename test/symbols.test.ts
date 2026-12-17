// F27: a name looked up from the Review tab by text (shared/symbols.ts)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { declares, rankSymbolMatches, shortPaths, symbolAt, SYMBOL_DECLS, SYMBOL_FILES, SYMBOL_HITS } from '../src/shared/symbols.ts'

const hit = (line: number, text: string) => ({ line, text })

test('symbols: the identifier under a click, in any part of it', () => {
  const l = '  const total = roundCents(sum, 2) // $x'
  for (const i of [8, 10, 13]) assert.equal(symbolAt(l, i), 'total', String(i))
  assert.equal(symbolAt(l, l.indexOf('Cents')), 'roundCents')
  assert.equal(symbolAt(l, l.indexOf('2')), undefined, 'a number')
  assert.equal(symbolAt(l, l.indexOf('=')), undefined)
  assert.equal(symbolAt(l, l.indexOf('$x') + 1), '$x')
  assert.equal(symbolAt('', 0), undefined)
  assert.equal(symbolAt('наша_сума = 1', 3), 'наша_сума')
})

test('symbols: a declaration by how its line reads, TypeScript, Python, Go, Rust and Ruby', () => {
  for (const [name, text] of [
    ['cart', 'export const cart = new Map()'], ['Cart', 'export type Cart = { id: string }'], ['Cart', 'export default class Cart extends Base {'],
    ['total', 'async function total(x) {'], ['gen', 'function* gen() {'], ['Kind', 'enum Kind { A }'], ['Api', 'interface Api {'],
    ['total', '    def total(self, items):'], ['total', '  def self.total(items)'], ['Cart', 'class Cart(Base):'],
    ['Total', 'func Total(items []Item) int {'], ['Total', 'func (c *Cart) Total() int {'], ['Cart', 'type Cart struct {'],
    ['total', 'pub fn total(&self) -> u32 {'], ['sum', 'let mut sum = 0;'],
  ]) assert.ok(declares(name, text), text)
  for (const [name, text] of [
    ['total', 'return total(x)'], ['total', 'const sum = total(x)'], ['total', '// function total(x) was here'], ['total', '# def total(x):'], ['total', ' * class total'],
    ['total', 'const totals = 1'], ['total', 'const total_old = 1'], ['cart', 'myconst cart = 1'], ['a.b', 'const axb = 1'],
  ]) assert.ok(!declares(name, text), text)
})

test('symbols: declarations first, then uses by file; files the branch did not change marked, and after its own; capped', () => {
  const r = rankSymbolMatches('total', [
    { path: 'a/report.ts', hits: [hit(3, "import { total } from './cart'"), hit(9, 'show(total(items))')] },
    { path: 'src/cart.ts', hits: [hit(1, 'export function total(items: Item[]) {'), hit(8, '  return total(rest)')] },
    { path: 'lib/total.py', hits: [hit(2, 'def total(items):')] },
  ], ['src/cart.ts'])
  assert.deepEqual(r.decls.map(d => [d.path, d.line, !!d.untouched]), [['src/cart.ts', 1, false], ['lib/total.py', 2, true]])
  assert.deepEqual(r.uses.map(u => [u.path, u.hits.length, !!u.untouched]), [['src/cart.ts', 1, false], ['a/report.ts', 2, true]])
  assert.deepEqual([r.total, r.untouched, r.more], [5, 1, 0])

  assert.deepEqual(rankSymbolMatches('x', [], []), { decls: [], uses: [], more: 0, total: 0, untouched: 0 })
  const many = rankSymbolMatches('total', Array.from({ length: 60 }, (_, i) => ({ path: `f${i}.ts`, hits: [hit(1, 'const total = 1'), ...Array.from({ length: 10 }, (_, k) => hit(k + 2, 'total()'))] })), [])
  assert.deepEqual([many.decls.length, many.uses.length, many.more, many.uses[0].hits.length, many.total], [SYMBOL_DECLS, SYMBOL_FILES, 20, SYMBOL_HITS, 660])
  assert.equal(many.uses[0].more, 4)
  assert.equal(many.uses.find(u => u.path === `f${SYMBOL_DECLS}.ts`)!.more, 5, 'a declaration past the cap is in its file')
})

test('symbols: files of one name told apart by as few folders as it takes', () => {
  const s = shortPaths(['src/daemon/index.ts', 'src/main/index.ts', 'src/cart.ts', 'src/daemon/index.ts'])
  assert.deepEqual([...s], [['src/daemon/index.ts', 'daemon/index.ts'], ['src/main/index.ts', 'main/index.ts'], ['src/cart.ts', 'cart.ts']])
  // the same folder twice: one more; a file at the top has only its name, the other's folder says which
  assert.deepEqual([...shortPaths(['a/api/index.ts', 'b/api/index.ts', 'index.ts']).values()], ['a/api/index.ts', 'b/api/index.ts', 'index.ts'])
  assert.deepEqual([...shortPaths([])], [])
})
