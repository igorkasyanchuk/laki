// The bubbles' island (floaterAt notch) and replies from the bubbles: shared/island.ts' pure parts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dropText } from '../src/renderer/src/text.ts'
import { askerAfter, askersOf, atWorkOf, capFloats, extraName, islandGrow, followDelay, FOLLOW_IDLE, FOLLOW_IDLE_S, FOLLOW_MAX, FOLLOW_MS, cardQueue, cardRect, floatChip, flowChip, coversScreen, DONE_FOLD, dotsText, fullScreen, hasNotch, islandDisplay, lifeStep, NOTCH, NOTCH_MAX, NOTCH_MIN, notchOf, type Pin, PIN_GRACE, type PinEv, pillRect, pinStep, pinWhat, plainLine, plainLines, replyOf, tookText, type Win, WING } from '../src/shared/island.ts'

// a MacBook's built-in screen (a 38-point menu bar around its notch), an external one (24), one with a full-screen app
const macbook = { bounds: { x: 0, y: 0, width: 1512, height: 982 }, workArea: { x: 0, y: 38, width: 1512, height: 944 }, internal: true }
const external = { bounds: { x: 1512, y: 0, width: 2560, height: 1440 }, workArea: { x: 1512, y: 24, width: 2560, height: 1416 }, internal: false }
const fullApp = { bounds: { x: 0, y: 0, width: 1512, height: 982 }, workArea: { x: 0, y: 0, width: 1512, height: 982 }, internal: true }

test('island: a notch from the menu bar, the pill in it or under the menu bar, the card under the pill', () => {
  assert.equal(hasNotch(macbook), true)
  assert.equal(hasNotch(external), false)
  assert.equal(hasNotch({ ...macbook, internal: false }), false) // only the built-in screen has one
  assert.equal(hasNotch({ ...macbook, workArea: { ...macbook.workArea, y: 24 } }), false) // an older MacBook: a plain menu bar
  assert.equal(fullScreen(fullApp), true)
  assert.equal(fullScreen(macbook), false)
  assert.equal(islandDisplay([external, macbook], external), macbook) // the built-in one first
  assert.equal(islandDisplay([external], external), external) // else the main one
  assert.equal(islandDisplay([external, macbook], external, 'main'), external, "Main: the menu bar's screen")
  assert.equal(islandDisplay([external, macbook], macbook, 'pointer', external), external, "Pointer: the one it's on")
  assert.equal(islandDisplay([external, macbook], external, 'pointer'), external, 'none known: the main one')
  const p = pillRect(macbook)
  assert.deepEqual(p, { x: Math.round(756 - (NOTCH + 2 * WING) / 2), y: 0, width: NOTCH + 2 * WING, height: 38 })
  // Settings' Notch width: the wings either side of it, still centered; 160 to 240, else the default
  for (const [w, want] of [[220, 220], [100, NOTCH_MIN], [999, NOTCH_MAX], [Number.NaN, NOTCH], [undefined, NOTCH], [181.6, 182]] as const) {
    assert.equal(notchOf(w), want, String(w))
    const r = pillRect(macbook, w)
    assert.equal(r.width, want + 2 * WING)
    assert.ok(Math.abs(r.x + r.width / 2 - 756) <= 0.5, `centered at ${w}`)
  }
  assert.deepEqual(pillRect(external, 230), pillRect(external), 'no notch: its width changes nothing')
  const q = pillRect(external)
  assert.equal(q.y, 24) // under the menu bar
  assert.equal(q.x + q.width / 2, 1512 + 1280) // centered
  const c = cardRect(p, 180)
  assert.equal(c.width, 400)
  assert.equal(c.x + c.width / 2, p.x + p.width / 2)
  assert.equal(c.y, p.y + p.height + 4)
  // a notch: the card grows out of the pill, flush with the screen's top (its padding clears the notch); no notch: under it
  const f = cardRect(p, 180, hasNotch(macbook))
  assert.ok(hasNotch(macbook))
  assert.deepEqual([f.y, f.height, f.x + f.width / 2], [p.y, 180, p.x + p.width / 2])
  const g = cardRect(q, 180, hasNotch(external))
  assert.equal(g.y, q.y + q.height + 4)
})

test('V41: the card going to another height: a window as tall as the taller, the shape clipped in it, clicks on what is drawn only', () => {
  const g = islandGrow(32, 232)!
  assert.deepEqual([g.win, g.solid], [232, 32])
  assert.match(g.clip0, /^inset\(0px 0px 200px 0px round 0px 0px 22px 22px\)$/)
  assert.match(g.clip1, /^inset\(0px 0px 0px 0px /)
  const s = islandGrow(232, 120)!
  assert.deepEqual([s.win, s.solid, /0px 0px (\d+)px/.exec(s.clip0)![1], /0px 0px (\d+)px/.exec(s.clip1)![1]], [232, 120, '0', '112'], 'smaller: from whole to clipped, then the window follows')
  assert.equal(islandGrow(200, 210), undefined, 'a line more: at once')
  assert.equal(islandGrow(0, 200), undefined, 'nothing drawn before')
})

test('island: asks first, then finished ones, each newest first; the dots', () => {
  const items = [
    { tab: 'a', status: 'done', at: 1 },
    { tab: 'b', status: 'waiting', at: 2 },
    { tab: 'c', status: 'running' },
    { tab: 'd', status: 'done', at: 5 },
    { tab: 'e', status: 'waiting', at: 4 },
    { tab: 'f', status: 'idle', at: 9 },
  ]
  assert.deepEqual(cardQueue(items).map(x => x.tab), ['e', 'b', 'd', 'a'])
  assert.equal(dotsText(0, 3), '1 of 3')
  assert.equal(dotsText(0, 1), '')
})

test('island: an ask never folds by time; a finished one at 6 s, held while the pointer is on it, folded as it leaves', () => {
  const ask = { kind: 'ask' as const, shownAt: 0, over: false, touched: false }
  assert.equal(lifeStep(ask, 'tick', 3600e3).fold, false)
  assert.equal(lifeStep(lifeStep(ask, 'enter', 1).life, 'leave', 2).fold, false) // stays until you answer
  assert.equal(lifeStep(ask, 'esc', 1).fold, true)
  const done = { kind: 'done' as const, shownAt: 0, over: false, touched: false }
  assert.equal(lifeStep(done, 'tick', DONE_FOLD - 1).fold, false)
  assert.equal(lifeStep(done, 'tick', DONE_FOLD).fold, true)
  const held = lifeStep(done, 'enter', 100).life
  assert.equal(lifeStep(held, 'tick', 60e3).fold, false) // hover holds it
  assert.equal(lifeStep(held, 'leave', 60e3).fold, true) // leaving after a hover folds it
  assert.equal(lifeStep(done, 'leave', 10).fold, false) // never on it: its time decides
})

test("a reply's words: the answer's first lines as plain text, how long the turn took, options or text", () => {
  const md = '## Done\n\nAdded **14 tests** for `/auth`, all green.\n- Opened [PR #212](https://github.com/o/r/pull/212).\n```ts\ncode()\n```\nMore'
  assert.deepEqual(plainLines(md, 3), ['Done', 'Added 14 tests for /auth, all green.', 'Opened PR #212.'])
  assert.deepEqual(plainLines(undefined), [])
  // emphasis goes; underscores inside a word stay
  assert.deepEqual(plainLines('Fixed parse_line_end in test_utils.py, _really_ **now**'), ['Fixed parse_line_end in test_utils.py, really now'])
  assert.equal(plainLines('x'.repeat(400), 1)[0].length, 160)
  assert.equal(tookText(252e3), '4m 12s')
  assert.equal(tookText(9e3), '9s')
  assert.equal(tookText(3700e3), '1h 1m')
  assert.equal(tookText(undefined), '')
  assert.equal(replyOf({ status: 'waiting', ask: { options: [{}, {}] } }), 'options') // typed keys would pick one
  assert.equal(replyOf({ status: 'waiting' }), 'text')
  assert.equal(replyOf({ status: 'done' }), 'text')
})

test('U22: plainLine: Markdown and laki:// links out of a one-line preview, the words kept', () => {
  const md = [
    '### Готово / Done',
    '',
    'Зробив **виправлення** у [Neon](laki://ws/ws-n31z?tab=2b891aae), see `inline_code` and parse_line_end.',
    '- [x] tests pass',
    '> ~~old~~ new',
    '```ts',
    'const secret = 1',
    '```',
    '| file | +/- |',
    '|---|:-:|',
    '| a.ts | 2 |',
    'See [wiki](https://en.wikipedia.org/wiki/Foo_(bar)), [](https://example.com/a/b?q=1) and laki://ws/x',
  ].join('\n')
  assert.deepEqual(plainLines(md, 9), ['Готово / Done', 'Зробив виправлення у Neon, see inline_code and parse_line_end.', 'tests pass', 'old new', 'file · +/-', 'a.ts · 2', 'See wiki, example.com/a/b and'])
  const one = plainLine(md)
  assert.ok(!/[*`#[\]|]|laki:\/\/|const secret/.test(one), one) // no marks, no link, no code body (prose around it)
  assert.ok(one.startsWith('Готово / Done Зробив виправлення у Neon'))
  assert.equal(plainLine('```js\n\nconst x = 1\nmore\n```'), 'const x = 1') // only code: its first line
  assert.equal(plainLine('Fixed parse_line_end and snake_case_x in _really_ **now**'), 'Fixed parse_line_end and snake_case_x in really now')
  assert.equal(plainLine('Привіт '.repeat(40), 30), `${'Привіт '.repeat(5).slice(0, 29).trimEnd()}…`) // cut at max with …
  assert.equal(plainLine('word '.repeat(10), 30).length <= 30, true)
  assert.equal(plainLine(undefined), '')
  assert.equal(plainLine('***\n---'), '') // rules only
})

// Q4: an edge bubble's card pinned to answer from
test('Q4: pinStep: a waiting circle pins, the pinned one again or one at work opens, Esc, blur, the answer, its ask gone unpin', () => {
  let p: Pin = { tab: '' }
  const go = (ev: PinEv, now = 1000) => {
    const r = pinStep(p, ev, now)
    p = r.pin
    return r.open
  }
  assert.equal(go({ kind: 'click', tab: 'a', waiting: false }), 'a', 'not waiting: opens, as before')
  assert.equal(p.tab, '')
  assert.equal(go({ kind: 'click', tab: 'w', waiting: true }), undefined)
  assert.equal(p.tab, 'w', 'pinned')
  assert.equal(go({ kind: 'click', tab: 'x', waiting: true }), undefined)
  assert.equal(p.tab, 'x', 'another waiting one: pinned instead')
  assert.equal(go({ kind: 'click', tab: 'x', waiting: true }), 'x', 'the pinned one again (a double click): opens')
  assert.equal(p.tab, '')
  for (const kind of ['esc', 'answered'] as const) {
    go({ kind: 'click', tab: 'w', waiting: true })
    go({ kind })
    assert.equal(p.tab, '', kind)
  }
  // a press on the bar blurs the card first: its click on the pinned circle still opens it, just after
  go({ kind: 'click', tab: 'w', waiting: true })
  go({ kind: 'blur' }, 2000)
  assert.equal(p.tab, '')
  assert.equal(go({ kind: 'click', tab: 'w', waiting: true }, 2000 + PIN_GRACE - 1), 'w')
  go({ kind: 'click', tab: 'w', waiting: true }, 3000)
  go({ kind: 'blur' }, 3000)
  assert.equal(go({ kind: 'click', tab: 'w', waiting: true }, 3000 + PIN_GRACE + 1), undefined, 'later: a new click pins it again')
  assert.equal(p.tab, 'w')
  go({ kind: 'list', waiting: ['w', 'y'] })
  assert.equal(p.tab, 'w', 'still asking')
  go({ kind: 'list', waiting: ['y'] })
  assert.equal(p.tab, '', 'answered elsewhere')
})

test('Q4: pinWhat: a command its first 3 lines, longer is cut (no buttons then)', () => {
  assert.deepEqual(pinWhat('npm test'), { shown: 'npm test', cut: false })
  assert.deepEqual(pinWhat('a\nb\nc'), { shown: 'a\nb\nc', cut: false })
  assert.deepEqual(pinWhat('a\nb\nc\nrm -rf /'), { shown: 'a\nb\nc', cut: true })
  const long = pinWhat('x'.repeat(500))
  assert.equal(long.cut, true)
  assert.equal(long.shown.length, 400)
})

// Q9: what a drop on a bubble sends: your words, the text, then each path on its own line (quoted with a space)
test('Q9: dropText: the words, the dropped text, the paths, as a paste gives them', () => {
  assert.equal(dropText('', { paths: ['/tmp/a.png'] }), '/tmp/a.png')
  assert.equal(dropText('fix this', { paths: ['/tmp/a.png', '/Users/me/My Notes/b.txt'] }), 'fix this\n\n/tmp/a.png\n"/Users/me/My Notes/b.txt"')
  assert.equal(dropText(' look ', { text: 'https://example.com/x', paths: [] }), 'look\n\nhttps://example.com/x')
  assert.equal(dropText('', { text: '  ', paths: [] }), '')
})

test('island over a full-screen app with the menu bar hiding on its own: the front ordinary window on its screen covers it', () => {
  const self = 99
  const full: Win = [1, 0, 1, 0, 0, 1512, 982] // a video full screen
  const zoomedUnder: Win = [2, 0, 1, 0, 38, 1512, 944] // under a menu bar that shows
  const small: Win = [3, 0, 1, 200, 140, 900, 500]
  const elsewhere: Win = [4, 0, 1, 1512, 0, 2560, 1440] // full screen on the external one
  assert.equal(coversScreen([full, small], macbook, self), true)
  assert.equal(coversScreen([[1, 0, 1, 0.5, 0, 1512.5, 982]], macbook, self), true) // within a point
  assert.equal(coversScreen([small, full], macbook, self), false) // the front one is a window
  assert.equal(coversScreen([zoomedUnder], macbook, self), false)
  assert.equal(coversScreen([elsewhere, small], macbook, self), false) // another screen's full-screen app: the front one here is small
  assert.equal(coversScreen([elsewhere], external, self), true)
  assert.equal(coversScreen([[self, 0, 1, 0, 0, 1512, 982], small], macbook, self), false) // Laki's own window doesn't count
  assert.equal(coversScreen([[5, 25, 1, 0, 0, 1512, 982], [6, 0, 0, 0, 0, 1512, 982], small], macbook, self), false) // the menu bar's layer, an unseen window: skipped
  assert.equal(coversScreen([], macbook, self), false)
})

test("island: the pill's workflow chip: the runs going, amber when one asks you, each by name and the block it's on in its tip", () => {
  assert.equal(flowChip(undefined), undefined)
  assert.equal(flowChip([{ name: 'a', status: 'done' }, { name: 'b', status: 'queued' }]), undefined, 'none going: no chip')
  const c = flowChip([
    { name: 'Deploy', status: 'running', block: 'Build' },
    { name: 'Nightly', status: 'waiting', wait: { kind: 'ask' } },
    { name: 'Fix', status: 'paused', wait: { kind: 'hold' } },
    { name: 'Old', status: 'failed' },
  ])
  assert.deepEqual(c, { n: 3, asks: true, tip: 'Deploy: on Build\nNightly: asks you\nFix: paused' })
  assert.equal(flowChip([{ name: 'w', status: 'waiting', wait: { kind: 'timer' } }])?.asks, false, 'waiting for a time: not an ask')
  assert.equal(flowChip([{ name: 'x', status: 'waiting', wait: { kind: 'agent-ask' } }])?.asks, true, "its agent's ask is yours")
  const many = flowChip(Array.from({ length: 7 }, (_, i) => ({ name: `r${i}`, status: 'running' })))!
  assert.equal(many.n, 7)
  assert.match(many.tip, /r4: running\n2 more$/)
})

test("floatChip: a card's diff and cost, either alone, none with nothing changed or spent", () => {
  assert.equal(floatChip({ add: 12, del: 3 }, 0.4213), '+12 −3 · $0.42')
  assert.equal(floatChip({ add: 0, del: 4 }, 0), '+0 −4')
  assert.equal(floatChip(undefined, 1.5), '$1.50')
  assert.equal(floatChip({ add: 0, del: 0 }, 0.001), undefined)
})

test("Follow active display's looks: each second while the pointer moves, backing off to 4 s while it's still, 15 s once the Mac is idle", () => {
  assert.equal(followDelay(FOLLOW_MS, true, 0), FOLLOW_MS)
  assert.deepEqual([1000, 2000, 4000].map(ms => followDelay(ms, false, 5)), [2000, 4000, FOLLOW_MAX])
  assert.equal(followDelay(FOLLOW_MAX, true, 5), FOLLOW_MS, 'moving again: back to each second')
  assert.equal(followDelay(FOLLOW_MS, true, FOLLOW_IDLE_S), FOLLOW_IDLE, 'idle: a look every 15 s')
  assert.equal(followDelay(FOLLOW_IDLE, false, 2), FOLLOW_MAX, 'awake again, the pointer still')
})

test('M9: flowWaits: the runs that ask you, the oldest first, in Needs you and its count; gone once answered; an agent\'s ask, a muted workspace\'s and a simulated one aside', async () => {
  const { badgeOf, flowWaits } = await import('../src/shared/nextStep.ts')
  const run = (id: string, o: object = {}) => ({ id, name: id, project: 'p', status: 'waiting', at: 5, wait: { kind: 'ask', question: 'Which?', options: ['A', 'B'] }, ...o }) as never
  const v = (flows: never[]) => ({ projects: [{ id: 'p' }], settings: {}, workspaces: [{ id: 'a', project: 'p' }, { id: 'm', project: 'p', muted: true }], tabs: [{ id: 't', workspace: 'a', kind: 'agent', status: 'idle', done: true }], flows }) as any
  const some = v([run('late'), run('first', { at: 1, ws: 'a', wait: { kind: 'confirm', question: 'Merge its PR?', options: ['Do it', 'Stop the run'] } }), run('its-agents', { wait: { kind: 'agent-ask', question: 'x', options: [] } }),
    run('muted', { ws: 'm' }), run('sim', { sim: { mode: 'ask' } }), run('timer', { wait: { kind: 'timer', until: 9 } }), run('going', { status: 'running', wait: undefined })])
  assert.deepEqual(flowWaits(some).map(r => r.id), ['first', 'late'])
  assert.equal(badgeOf(some), 3, 'two runs and the finished turn')
  const after = v([run('late', { status: 'running', wait: undefined }), run('first', { status: 'done', wait: undefined })])
  assert.deepEqual(flowWaits(after), [])
  assert.equal(badgeOf(after), 1)
  assert.equal(badgeOf({ ...some, settings: { recording: true }, projects: [{ id: 'p', private: true }] }), 0, "Recording mode: a private project's neither")
})

test("B8: a run's question as a card has it: in the chip, checked by main; a spoken yes or no picks one of two harmless choices, never a confirm's", async () => {
  const { flowAsks, flowAsksOk } = await import('../src/shared/island.ts')
  const { flowSpoken } = await import('../src/shared/talk.ts')
  const { parseLink } = await import('../src/renderer/src/links.ts')
  const r = { id: 'r1', workflow: 'pick', source: 'project', project: 'p1', name: 'Pick', status: 'waiting', quick: true as const, wait: { kind: 'ask', question: 'Go on?', options: ['Yes', 'No'] } }
  const [a] = flowAsks([r])
  assert.deepEqual({ ...a, to: '' }, { id: 'r1', name: 'Pick', kind: 'ask', q: 'Go on?', options: ['Yes', 'No'], to: '', quick: true })
  assert.deepEqual(parseLink(a.to), { to: 'workflows', id: 'pick', source: 'project', project: 'p1', open: 'r1' })
  assert.equal(flowChip([r])!.ask, undefined, 'none given: a chip as before')
  assert.deepEqual(flowChip([r], [r])!.ask, [a])
  assert.deepEqual(flowAsksOk([a, { ...a, id: '../x' }, { ...a, options: [] }, { ...a, options: [1] }, { ...a, to: 'https://x' }, null, 'x']), [a])
  assert.deepEqual([flowSpoken(a, 'yes'), flowSpoken(a, 'no')], [0, 1])
  assert.deepEqual([flowSpoken({ ...a, options: ['No', 'Yes'] }, 'yes'), flowSpoken({ ...a, options: ['No', 'Blue'] }, 'yes'), flowSpoken({ ...a, options: ['Blue', 'Green'] }, 'no')], [1, 1, 1])
  assert.equal(flowSpoken({ ...a, quick: undefined }, 'yes'), undefined, 'one that ships: by a click')
  assert.equal(flowSpoken({ ...a, kind: 'confirm' }, 'yes'), undefined)
  assert.equal(flowSpoken({ ...a, options: ['A', 'B', 'C'] }, 'yes'), undefined)
})

test("B29: a workspace's other waiting agents get an island card and a name of their own, no bubble; Bubbles at most counts bubbles", () => {
  // as appFloats.ts builds them
  const list = (ws: string, tabs: { tab: string; name: string; status: string; at?: number }[]) => atWorkOf(tabs).map(({ t, extra }) => ({ ...t, name: extra ? extraName(ws, t.name) : ws, ...(extra && { extra }) }))
  const bubbles = (l: { extra?: boolean }[]) => l.filter(f => !f.extra).length
  const two = list('cart', [{ tab: 'a', name: 'claude', status: 'waiting', at: 1 }, { tab: 'b', name: 'codex', status: 'waiting', at: 2 }])
  assert.deepEqual([bubbles(two), cardQueue(two).map(f => f.name)], [1, ['cart · codex', 'cart']])
  const mixed = list('cart', [{ tab: 'a', name: 'claude', status: 'running' }, { tab: 'b', name: 'codex', status: 'waiting' }])
  assert.deepEqual([mixed.map(f => f.tab), bubbles(mixed), cardQueue(mixed).length], [['b'], 1, 1], 'the one that asks, the one at work aside')
  assert.deepEqual([atWorkOf([{ status: 'running' }, { status: 'running' }]).length, atWorkOf([{ status: 'idle' }]).length], [1, 0])
  // a cap of 2 bubbles: the extras don't use it up
  const many = capFloats([...two, ...list('docs', [{ tab: 'c', name: 'claude', status: 'waiting' }]), ...list('site', [{ tab: 'd', name: 'claude', status: 'running' }])], 2)
  assert.deepEqual(many.map(f => f.tab), ['a', 'b', 'c'])
})

test('B35: a workspace whose agents wait: counted on its circle, switched on its card in the list\'s order, the next one shown as one is answered', () => {
  const items = [{ tab: 'a', ws: 'w', status: 'waiting' }, { tab: 'x', ws: 'v', status: 'waiting' }, { tab: 'b', ws: 'w', status: 'waiting', extra: true }, { tab: 'c', ws: 'w', status: 'running' }, { tab: 'd', status: 'waiting' }]
  assert.deepEqual([askersOf(items, 'w').map(x => x.tab), askersOf(items, 'v'), askersOf(items), askersOf([], 'w')], [['a', 'b'], [], [], []], 'one alone: no count')
  assert.deepEqual([askerAfter(items, 'w', 'a'), askerAfter(items, 'w', 'b'), askerAfter(items, 'v', 'x'), askerAfter(items, undefined, 'd')], ['b', 'a', undefined, undefined])
  const at = (p: Pin, ev: PinEv, next?: string) => pinStep(p, ev, 1, next).pin.tab
  assert.equal(at({ tab: 'a' }, { kind: 'to', tab: 'b' }), 'b')
  assert.equal(at({ tab: 'a' }, { kind: 'answered' }, 'b'), 'b')
  assert.equal(at({ tab: 'a' }, { kind: 'list', waiting: ['b'] }, 'b'), 'b', 'answered elsewhere')
  assert.equal(at({ tab: 'a' }, { kind: 'list', waiting: ['a', 'b'] }, 'b'), 'a', 'it still waits')
  assert.deepEqual([at({ tab: 'a' }, { kind: 'esc' }, 'b'), at({ tab: 'a' }, { kind: 'blur' }, 'b'), at({ tab: '' }, { kind: 'list', waiting: [] }, 'b'), at({ tab: '' }, { kind: 'answered' }, 'b')], ['', '', '', ''], 'closed: nothing comes up by itself')
})
