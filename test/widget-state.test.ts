// U346: an extension drawn again with new data keeps what you did in it (shared/widgetState.ts), its own listeners
// (uiBehave) bound all along, over the kit's own HTML in a small DOM (mini-dom.ts)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { uiBehave } from '../src/shared/widget.ts'
import { viewDrawn, viewRestore, viewState } from '../src/shared/widgetState.ts'
import { uiHtml } from '../src/shared/widgetUi.ts'
import { El, parse } from './mini-dom.ts'

const spec = {
  type: 'stack',
  children: [
    { type: 'table', each: 'prs', filter: true, select: true, sortable: true, bulk: [{ label: 'Close', run: 'close' }], columns: [{ title: 'N', value: '{{n}}' }, { title: 'Title', value: '{{t}}' }] },
    { type: 'tabs', tabs: [{ label: 'One', children: [{ type: 'text', value: 'a' }] }, { label: 'Two', children: [{ type: 'text', value: 'b' }] }] },
    { type: 'secret', label: 'Key', value: '{{k}}' },
    { type: 'accordion', multiple: true, each: 'log', title: '{{t}}', children: [{ type: 'text', value: '{{t}}' }] },
    { type: 'form', fields: [{ id: 'who', label: 'Who', default: '{{who}}' }, { id: 'why', label: 'Why', default: '{{why}}' }, { id: 'now', label: 'Now', type: 'bool' }], submit: { label: 'Send', run: 'send' } },
    { type: 'input', label: 'Add', run: 'add' },
  ],
}
const data = (more: object = {}) => ({ prs: [{ id: 'a', n: 1, t: 'login page' }, { id: 'b', n: 2, t: 'cart' }, { id: 'c', n: 3, t: 'login form' }], k: 'fake-value', log: [{ t: 'first' }, { t: 'second' }], who: 'ann', why: 'none', ...more })
function view(d: object, send: (m: Record<string, unknown>) => unknown = () => undefined, ui: object = spec) {
  const root = new El('root')
  uiBehave(root as never, send)
  let drawn: boolean[] = []
  const draw = (now: object, keep = true) => {
    const s = keep ? viewState(root as never, drawn) : undefined
    root.replaceChildren(...parse(uiHtml(ui as never, { data: now, config: {}, at: 0 }, { full: true })))
    drawn = viewDrawn(root as never)
    if (s) viewRestore(root as never, s)
    return s
  }
  draw(d, false)
  const q = (s: string) => root.querySelector(s)!
  const all = (s: string) => root.querySelectorAll(s)
  const type = (e: El, v: string) => ((e.value = v), e.dispatchEvent({ type: 'input' }))
  const tick = (id: string, on = true) => ((e: El) => ((e.checked = on), e.dispatchEvent({ type: 'change' })))(all('[data-sel]').find(x => x.value === id)!)
  const ticked = () => all('[data-sel]').filter(x => x.checked).map(x => x.value)
  return { root, draw, q, all, type, tick, ticked }
}

test('U346: nothing done: nothing kept; a filter, ticks, a tab, a fold, a field and the caret come back with the new data', () => {
  const v = view(data())
  assert.equal(v.draw(data()), undefined, 'nothing the user did')
  v.type(v.q('[data-filter]'), 'login')
  v.tick('a'), v.tick('c')
  v.all('[role="tablist"] input')[1].checked = true
  const acc = () => v.all('.k-ad')
  acc()[1].open = true
  v.q('.k-sc').open = true
  v.type(v.q('[name="who"]'), 'bob')
  v.q('[name="now"]').checked = true
  v.type(v.q('[data-inbox] input'), 'half a wo')
  v.q('[name="who"]').focus()
  v.q('[name="who"]').setSelectionRange(1, 2)
  // a new row first, a new default for a field nobody touched
  v.draw(data({ prs: [{ id: 'z', n: 9, t: 'login again' }, ...data().prs], why: 'because', log: [{ t: 'zeroth' }, { t: 'first' }, { t: 'second' }] }))
  assert.equal(v.q('[data-filter]').value, 'login')
  assert.deepEqual(v.all('tr[data-row]').filter(r => !r.hidden).map(r => r.querySelector('[data-sel]')!.value), ['z', 'a', 'c'], 'the rows as it says, the new one too')
  assert.deepEqual(v.ticked(), ['a', 'c'], "by the row's id")
  assert.deepEqual([v.q('[data-bulk]').hidden, v.q('[data-bulk-n]').textContent], [false, '2 selected'])
  assert.deepEqual(v.all('[role="tablist"] input').map(x => x.checked), [false, true])
  assert.deepEqual(acc().map(x => x.open), [true, false, true], 'the one you opened, one further down now (the first is drawn open)')
  assert.equal(v.q('.k-sc').open, false, 'a secret shown closes')
  assert.deepEqual([v.q('[name="who"]').value, v.q('[name="why"]').value, v.q('[name="now"]').checked], ['bob', 'because', true], 'the untouched one: the new data’s')
  assert.equal(v.q('[data-inbox] input').value, 'half a wo')
  assert.deepEqual([v.root.activeElement === v.q('[name="who"]'), v.q('[name="who"]').selectionStart, v.q('[name="who"]').selectionEnd], [true, 1, 2])
  // and once more, over a draw of its own
  v.draw(data())
  assert.deepEqual([v.ticked(), v.q('[data-filter]').value, v.q('[name="who"]').value], [['a', 'c'], 'login', 'bob'])
  // a row gone: its tick with it, no error; the last one gone: the bar hides
  v.draw(data({ prs: [{ id: 'c', n: 3, t: 'login form' }] }))
  assert.deepEqual([v.ticked(), v.q('[data-bulk-n]').textContent], [['c'], '1 selected'])
  v.draw(data({ prs: [{ id: 'b', n: 2, t: 'cart' }] }))
  assert.deepEqual([v.ticked(), v.q('[data-bulk]').hidden], [[], true])
})

test('U346: scrolled tables by their place; a view whose shape changed is skipped, no error', () => {
  const v = view(data())
  const t = v.q('.k-table')
  t.scrollTop = 40
  const s = viewState(v.root as never, viewDrawn(v.root as never), [t] as never)!
  assert.deepEqual(s.scrolls, [{ i: 0, of: 1, q: '.k-table', top: 40, left: 0 }])
  t.setAttribute('class', 'w-1/2') // a template's own class: no selector as it is, in a browser
  t.scrollTop = 40
  Object.assign(globalThis, { CSS: { escape: (c: string) => c.replace(/[^\w-]/g, '\\$&') } })
  assert.doesNotThrow(() => viewState({ querySelectorAll: (q: string) => (assert.equal(/\.w-1\//.test(q), false, q), v.root.querySelectorAll(q)) } as never, [], [t] as never))
  Reflect.deleteProperty(globalThis, 'CSS')
  v.draw(data(), false)
  viewRestore(v.root as never, s)
  assert.equal(v.q('.k-table').scrollTop, 40)
  const full = { ...s, filters: [[3, 'x']], ticks: [[4, ['a']]], tabs: [[7, 1]], unfolded: [9], chips: [[2, 'x']], fields: [{ form: 5, name: 'who', value: 'x' }], boxes: [[8, 'x']], rows: [[6, 300]], folds: [{ i: 9, of: 40, words: 'gone', n: 0, open: true }], focus: { kind: 'field', i: 4, name: 'x' } }
  v.root.replaceChildren(...parse('<p>gone</p>'))
  assert.doesNotThrow(() => viewRestore(v.root as never, full as never))
})

test('U346: a form just sent starts empty, drawn again before or after its action ends; one refused keeps its words', async () => {
  const later: ((ok: unknown) => void)[] = []
  const v = view(data(), m => (m.laki === 'run' ? new Promise(ok => later.push(ok)) : undefined))
  const send = () => v.q('[data-submit]').click()
  const who = () => v.q('[name="who"]').value
  const end = async (ok: unknown) => (later.shift()!(ok), await new Promise(r => setImmediate(r)))
  v.type(v.q('[name="who"]'), 'bob')
  send()
  await end(undefined)
  assert.equal(who(), 'bob', 'as it is till the new data')
  v.draw(data({ who: 'cid' }))
  assert.equal(who(), 'cid', 'sent, then drawn')
  v.type(v.q('[name="who"]'), 'dan')
  send()
  v.draw(data({ who: 'eve' }))
  assert.equal(who(), 'dan', 'drawn while it runs: kept')
  await end(undefined)
  assert.equal(who(), 'eve', 'then it went: the data’s own')
  v.type(v.q('[name="who"]'), 'fay')
  send()
  await end(false)
  v.draw(data())
  assert.equal(who(), 'fay', 'refused: kept')
  // typed again after it was sent: a new one
  send()
  await end(undefined)
  v.type(v.q('[name="who"]'), 'gus')
  v.draw(data())
  assert.equal(who(), 'gus')
  // an input's box the same: emptied where it is now
  v.type(v.q('[data-inbox] input'), 'milk')
  v.q('[data-inbox] [data-run]').click()
  v.draw(data())
  assert.equal(v.q('[data-inbox] input').value, 'milk')
  await end(undefined)
  assert.equal(v.q('[data-inbox] input').value, '')
})

test('U346: a form and a box in a row stay with that row: a new one above it takes neither the words nor the keyboard, nor is it emptied by a send', async () => {
  const rows = { type: 'stack', children: [{ type: 'accordion', multiple: true, each: 'prs', title: '{{t}}', children: [
    { type: 'form', fields: [{ id: 'pr', label: 'PR', default: '{{n}}' }, { id: 'msg', label: 'Comment' }], submit: { label: 'Comment', run: 'comment' } },
    { type: 'input', label: 'Note', run: 'note' },
    { type: 'button', label: 'Merge', run: 'merge', arg: '{{n}}' },
  ] }] }
  const [a, b, c] = [{ id: 'a', n: 7, t: 'login' }, { n: 8, t: 'cart' }, { n: 9, t: 'new' }] // b, c: no id of their own
  const later: ((ok: unknown) => void)[] = []
  const v = view({ prs: [a, b] }, m => (m.laki === 'run' ? new Promise(ok => later.push(ok)) : undefined), rows)
  const said = () => v.all('[data-form]').map(f => f.querySelectorAll('input').map(i => i.value))
  const notes = () => v.all('[data-inbox] input').map(i => i.value)
  v.type(v.all('[name="msg"]')[0], 'close it')
  v.type(v.all('[data-inbox] input')[1], 'half')
  v.all('[name="msg"]')[0].focus()
  v.draw({ prs: [c, a, b] })
  assert.deepEqual([said(), notes()], [[['9', ''], ['7', 'close it'], ['8', '']], ['', '', 'half']])
  assert.equal(v.root.activeElement, v.all('[name="msg"]')[1])
  // sent, and a row more before its action ends: the one that was sent is empty then
  v.all('[data-submit]')[1].click()
  v.all('[data-inbox] [data-run]')[2].click()
  v.draw({ prs: [{ n: 10, t: 'newer' }, c, a, b] })
  later.forEach(ok => ok(undefined))
  await new Promise(r => setImmediate(r))
  assert.deepEqual([said().map(x => x[1]), notes()], [['', '', '', ''], ['', '', '', '']])
  // its row gone: what was typed goes with it, and the keyboard is on no other row's button
  v.type(v.all('[name="msg"]')[2], 'again')
  v.draw({ prs: [c, b] })
  assert.deepEqual(said().map(x => x[1]), ['', ''])
  v.all('[data-run="merge"]')[1].focus()
  v.draw({ prs: [c, a] })
  assert.equal(v.root.activeElement, null)
})
