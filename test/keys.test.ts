// Settings › Keys (shared/keys.ts): the keys in use over the defaults, a press to its action, what else has a key
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { ANSWER_KEYS, cmdClash, cmdFor, cmdLive, cmdMap, cmdOthers, COMMANDS, guestKey, hotkeyClash, keyClash, keyFor, keyLabel, keyMap, keyOk, KEYS, keyShow, overlayKeys, unshift } from '../src/shared/keys.ts'

import { extKeyTaken, sameKey } from '../src/shared/extKeys.ts'
const press = (key: string, code: string, mods: { meta?: boolean; alt?: boolean; ctrl?: boolean; shift?: boolean } = { meta: true }) => ({ key, code, metaKey: !!mods.meta, altKey: !!mods.alt, ctrlKey: !!mods.ctrl, shiftKey: !!mods.shift })

test('keys: the defaults, yours over them, none, and nothing that would be typed', () => {
  const d = keyMap()
  assert.equal(Object.keys(d).length, KEYS.length)
  assert.equal(d.palette, '⌘K')
  assert.equal(d.panel, '⌥⌘B')
  assert.deepEqual(keyMap(undefined), d)
  assert.deepEqual(keyMap('nope'), d)
  const m = keyMap({ palette: '⌥⌘K', newWs: '', help: 'K', find: '⇧F', next: 7, back: '⌘', unknown: '⌘Q' })
  assert.equal(m.palette, '⌥⌘K')
  assert.equal(m.newWs, '') // none
  assert.equal(m.help, '⌘/') // a key alone: the default
  assert.equal(m.find, '⌘F') // ⇧ alone doesn't count
  assert.equal(m.next, '⌘J') // not text
  assert.equal(m.back, '⌘[') // modifiers, no key
  assert.equal('unknown' in m, false)
  assert.ok(keyOk('⌃R') && keyOk('⌥X') && keyOk('⇧⌘Enter') && !keyOk('Enter') && !keyOk('⇧A') && !keyOk('') && !keyOk('⌘⌥K'))
})

test('keys: a press is its action, by the character first, then by the key; a rebound one leaves its old keys', () => {
  const d = keyMap()
  assert.equal(keyFor(press('k', 'KeyK'), d), 'palette')
  assert.equal(keyFor(press('K', 'KeyK', { meta: true, shift: true }), d), undefined) // ⇧⌘K isn't ⌘K
  assert.equal(keyFor(press('A', 'KeyA', { meta: true, shift: true }), d), 'artifacts')
  assert.equal(keyFor(press('Enter', 'Enter', { meta: true, shift: true }), d), 'full')
  assert.equal(keyFor(press('∫', 'KeyB', { meta: true, alt: true }), d), 'panel') // ⌥ changes the character: the key counts
  assert.equal(keyFor(press('л', 'KeyK'), d), 'palette') // another alphabet: the key
  assert.equal(keyFor(press('k', 'KeyV'), d), 'palette') // Dvorak's K (where QWERTY has V): the character wins
  assert.equal(keyFor(press('[', 'BracketLeft'), d), 'back')
  assert.equal(keyFor(press(',', 'Comma'), d), 'settings')
  // U305: the shifted bracket, as a US layout types it or as macOS gives it with ⌘; another layout's by its key's character
  const up = { meta: true, shift: true }
  assert.deepEqual([keyFor(press('}', 'BracketRight', up), d), keyFor(press('{', 'BracketLeft', up), d), keyFor(press(']', 'BracketRight', up), d)], ['tabNext', 'tabPrev', 'tabNext'])
  assert.equal(keyLabel(press('*', 'BracketRight', up)), '⇧⌘*', 'a German one stays')
  assert.equal(keyFor(press('}', 'BracketRight', up), keyMap({ tabNext: '⌃⌥N' })), undefined, 'rebound')
  assert.equal(keyMap({ help: '⇧⌘}' }).help, '⇧⌘]', 'recorded before: the same keys')
  assert.equal(unshift('⇧⌘}'), keyLabel(press('}', 'BracketRight', up)), "the element picker's too (settings.pickerKey, compared as it's pressed)")
  assert.equal(keyFor(press('k', 'KeyK', {}), d), undefined) // typed
  assert.equal(keyFor(press('e', 'KeyE'), d), undefined) // a fixed one: App's own
  const m = keyMap({ palette: '⌥⌘P', newWs: '' })
  assert.equal(keyFor(press('k', 'KeyK'), m), undefined) // the old keys do nothing now
  assert.equal(keyFor(press('π', 'KeyP', { meta: true, alt: true }), m), 'palette')
  assert.equal(keyFor(press('n', 'KeyN'), m), undefined) // none
  assert.equal(keyFor(press('p', 'KeyP'), m), 'files') // ⌘P stays the file finder's
  assert.equal(keyLabel(press(' ', 'Space', { ctrl: true, alt: true })), '⌃⌥Space')
})

test('keys: what else has them', () => {
  const d = keyMap()
  for (const x of KEYS) assert.equal(keyClash(x.id, d), '', x.id) // the defaults clash with nothing
  const m = keyMap({ palette: '⌘P', help: '⌃⌥⌘L', find: '⌘C', next: '⌃R', later: '' })
  assert.equal(keyClash('palette', m), 'Find a file') // another of them
  assert.equal(keyClash('files', m), 'Palette')
  assert.equal(keyClash('help', m), '') // the hotkey's only when given
  assert.equal(keyClash('help', m, [['⌃⌥⌘L', 'the global hotkey']]), 'the global hotkey')
  assert.equal(keyClash('find', m), 'Copy') // a fixed one
  assert.match(keyClash('next', m), /terminal/) // ⌃ alone: the terminal's
  assert.equal(keyClash('later', m), '') // none clashes with nothing
  assert.equal(keyClash('later', keyMap({ later: '', back: '' })), '')
  assert.equal(keyShow('⇧⌘Enter'), '⇧⌘⏎')
  assert.equal(keyShow('⌘ArrowUp'), '⌘↑')
})

test('hold ⌘: a badge for each key whose button is on screen, yours over the default, the rest in the strip', () => {
  const o = overlayKeys({ palette: '⇧⌘P', later: '' }, new Set(['sidebar', 'palette', 'later', 'full']))
  assert.deepEqual(o.badges, { sidebar: '⌘B', palette: '⇧⌘P', full: '⇧⌘⏎' }) // later unbound: no badge
  assert.deepEqual(o.strip.find(([, l]) => l === 'Find a file'), ['⌘P', 'Find a file'])
  assert.ok(!o.strip.some(([, l]) => l === 'Send a message later')) // unbound: not in the strip either
  assert.ok(!o.strip.some(([, l]) => l === 'Palette')) // on screen: a badge, not a strip entry
  assert.equal(o.strip.length, KEYS.filter(x => x.key).length - 4) // layout has none by default
})

test('⌘K commands: none has a key until given one; a press finds it; clashes as for the others; every id the palette uses is listed, and each listed one is used', () => {
  assert.deepEqual(cmdMap(), {})
  assert.deepEqual(cmdMap({ ship: '⌥⌘Y', bird: 'B', nope: '⌘Y', board: 7 }), { ship: '⌥⌘Y' }, 'known commands, keys Laki may take')
  const m = cmdMap({ ship: '⌥⌘Y' })
  assert.equal(cmdFor(press('y', 'KeyY', { meta: true, alt: true }), m), 'ship')
  assert.equal(cmdFor(press('y', 'KeyY'), m), undefined)
  const keys = keyMap()
  assert.equal(cmdClash('ship', m, keys), '')
  assert.equal(cmdClash('ship', cmdMap({ ship: '⌘K' }), keys), 'Palette')
  assert.equal(cmdClash('ship', cmdMap({ ship: '⌘O' }), keys), 'Open a project')
  assert.deepEqual(cmdLive({ ship: '⌘C', bird: '⌘Q', board: '⌘1', start: '⌥⌘X' }), { start: '⌥⌘X' }, 'a fixed key runs no command: Copy and Quit stay')
  assert.equal(cmdClash('ship', cmdMap({ ship: '⌥⌘X', bird: '⌥⌘X' }), keys), 'Bird view')
  assert.match(cmdClash('ship', cmdMap({ ship: '⌃R' }), keys), /terminal/)
  assert.equal(cmdClash('ship', cmdMap({}), keys), '')
  assert.deepEqual(cmdOthers(m), [['⌥⌘Y', COMMANDS.find(c => c.id === 'ship')!.label]])
  assert.equal(keyClash('palette', keyMap({ palette: '⌥⌘Y' }), cmdOthers(m)), COMMANDS.find(c => c.id === 'ship')!.label)

  const src = readFileSync(new URL('../src/renderer/src/Palette.tsx', import.meta.url), 'utf8')
  const used = new Set([...src.matchAll(/\bid: '([\w-]+)'/g)].map(x => x[1]))
  const ids = COMMANDS.map(c => c.id).filter(id => !/^(layout|script)-/.test(id))
  assert.deepEqual(ids.filter(id => !used.has(id)), [], 'listed, not in the palette')
  assert.deepEqual([...used].filter(id => !ids.includes(id)), [], 'in the palette, not listed')
  assert.equal(new Set(COMMANDS.map(c => c.id)).size, COMMANDS.length)
})

test('Allow / Deny the newest ask: suggested keys clash with nothing; one of Laki’s keys, another global hotkey or a fixed one is named', () => {
  const d = keyMap()
  assert.equal(ANSWER_KEYS.allow.label, 'Allow the newest ask')
  assert.equal(ANSWER_KEYS.deny.label, 'Deny the newest ask')
  for (const k of [ANSWER_KEYS.allow.key, ANSWER_KEYS.deny.key]) assert.equal(hotkeyClash(k, d, [['⌃⌥⌘L', 'the global hotkey']]), '', k)
  assert.equal(hotkeyClash('⌥⌘F', d), 'Search chats') // Laki's own: its press would never reach the window
  assert.equal(hotkeyClash('⌃⌥⌘L', d, [['⌃⌥⌘L', 'the global hotkey']]), 'the global hotkey')
  assert.equal(hotkeyClash('⌘Q', d), 'Quit')
  assert.equal(hotkeyClash('', d), '') // none set
})

test('U177: the panes’ keys: ⌃⌘ and an arrow, none taken by another default or a fixed key', () => {
  const m = keyMap({})
  for (const id of ['paneLeft', 'paneRight', 'paneUp', 'paneDown'] as const) assert.deepEqual([keyShow(m[id]).replace(/^⌃⌘./, ''), keyClash(id, m)], ['', ''], id)
})

test("U301: in a page, Laki's keys for getting around are Laki's, a site's own and what's typed the page's; as Settings › Keys has them; off: none", () => {
  const d = keyMap()
  const both = (p: ReturnType<typeof press>, m = d) => [guestKey(p, m, 'preview'), guestKey(p, m, 'browser')]
  assert.deepEqual(both(press('j', 'KeyJ')), ['next', 'next'])
  assert.deepEqual(both(press('3', 'Digit3')), ['3', '3'])
  assert.deepEqual(both(press('b', 'KeyB')), ['sidebar', 'sidebar'])
  assert.deepEqual(both(press('∫', 'KeyB', { meta: true, alt: true })), ['panel', 'panel'])
  assert.deepEqual(both(press('Tab', 'Tab', { ctrl: true })), ['flipWs', 'flipWs'])
  for (const [k, c, id] of [['k', 'KeyK', 'palette'], ['[', 'BracketLeft', 'back'], [']', 'BracketRight', 'forward']]) assert.deepEqual(both(press(k, c)), [id, undefined], `${id}: a site's own`)
  // typed, or a key of the page's
  for (const p of [press('j', 'KeyJ', {}), press('3', 'Digit3', {}), press('J', 'KeyJ', { shift: true }), press('Dead', 'KeyE', { alt: true }), press('c', 'KeyC'), press('l', 'KeyL'), press('0', 'Digit0'), press('!', 'Digit1', { meta: true, shift: true })]) assert.deepEqual(both(p), [undefined, undefined], p.key)
  const mine = keyMap({ next: '⌥⌘J' })
  assert.deepEqual(both(press('∆', 'KeyJ', { meta: true, alt: true }), mine), ['next', 'next'])
  assert.deepEqual(both(press('j', 'KeyJ'), mine), [undefined, undefined], "its old keys are the page's")
  assert.equal(guestKey(press('j', 'KeyJ'), d, 'preview', false), undefined, 'the switch off')
})

test("U341: an extension's key and Laki's, one way of writing them", () => {
  assert.ok(sameKey('Alt+Cmd+B', '⌥⌘B') && sameKey('Ctrl+Alt+Shift+Cmd+ArrowUp', '⌃⌥⇧⌘ArrowUp') && sameKey('Alt+Enter', '⌥Enter'))
  assert.ok(!sameKey('Alt+B', '⌥⌘B') && !sameKey('', ''))
  const k = (ext: string, project?: string) => ({ ext, name: ext, action: 'a', title: 'A', key: 'Alt+Cmd+E', ...(project && { project }) })
  assert.equal(extKeyTaken(k('x', 'p1'), { all: [k('y', 'p2'), k('x', 'p1')] }), undefined, 'each in its own project')
  assert.equal(extKeyTaken(k('x'), { all: [k('x')] }), undefined, 'itself')
})
