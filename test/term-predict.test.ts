// #9 predicted typing on an SSH tab (src/renderer/src/termPredict.ts) on a headless xterm, its screen a stand-in
// element: a guess shows once an echo matched on the line, goes as the echo draws it, a wrong one goes, and nothing
// shows after Enter (a password prompt next), with a hidden cursor, or on Auto while the echo is quick
import assert from 'node:assert/strict'
import { test } from 'node:test'
import headless from '@xterm/headless'
import type { Terminal } from '@xterm/xterm'
import { predictTyping, type PredictMode } from '../src/renderer/src/termPredict.ts'

type Fake = { hidden: boolean; text: string; className: string; style: Record<string, unknown> & { setProperty: () => void }; setAttribute: () => void; replaceChildren: (...c: { textContent: string }[]) => void; remove: () => void; append: (c: Fake) => void }
const fake = (): Fake => {
  const f: Fake = { hidden: false, text: '', className: '', style: { setProperty: () => {} }, setAttribute: () => {}, replaceChildren: (...c) => void (f.text = c.map(x => x.textContent).join('')), remove: () => {}, append: () => {} }
  return f
}
let made: Fake | undefined
Object.assign(globalThis, { document: { createElement: (t: string) => (t === 'span' ? { textContent: '' } : (made = fake())) }, performance })

function rig(mode: PredictMode) {
  const term = new headless.Terminal({ cols: 40, rows: 5, allowProposedApi: true })
  const screen = { ...fake(), clientWidth: 400, clientHeight: 100 }
  Object.assign(term, { element: { querySelector: () => screen } })
  const p = predictTyping(term as unknown as Terminal, () => mode)
  const echo = (s: string) => new Promise<void>(ok => term.write(s, () => (p.output(), ok())))
  return { term, p, echo, el: made! }
}

test('a guess shows once the line echoed, and goes as the echo draws it', async () => {
  const { p, echo, el } = rig('always')
  await echo('$ ')
  p.input('l')
  assert.equal(el.hidden, true) // nothing echoed yet on this line: not shown
  await echo('l')
  p.input('s')
  assert.equal(el.hidden, false)
  assert.equal(el.text, 's')
  p.input(' -')
  assert.equal(el.text, 's -')
  await echo('s')
  assert.equal(el.text, ' -') // what the echo drew goes
  await echo(' -')
  assert.equal(el.hidden, true)
})

test('a wrong guess goes; Enter ends trust (a password prompt shows nothing); a hidden cursor guesses nothing', async () => {
  const { p, echo, el } = rig('always')
  await echo('$ ')
  p.input('a')
  await echo('a')
  p.input('b')
  assert.equal(el.hidden, false)
  await echo('X') // not what was typed
  assert.equal(el.hidden, true)
  p.input('\r')
  await echo('\r\nPassword: ')
  p.input('s')
  p.input('e')
  assert.equal(el.hidden, true) // no echo: never shown
  await echo('\r\n$ \x1b[?25l') // a program hides the cursor
  p.input('q')
  await echo('q')
  p.input('w')
  assert.equal(el.hidden, true)
})

test('Auto: nothing while the echo is quick; Off: nothing at all', async () => {
  for (const mode of ['auto', 'off'] as const) {
    const { p, echo, el } = rig(mode)
    await echo('$ ')
    for (const k of 'abcdefg') (p.input(k), await echo(k))
    p.input('h')
    assert.equal(el.hidden, true, mode)
  }
})
