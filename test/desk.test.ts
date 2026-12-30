import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { DESK_COLS, deskCell, deskLayout } from '../src/shared/types.ts'
import { DESK_H, DESK_STEPS, type DeskStep, deskStep, nudge } from '../src/renderer/src/arrange.ts'
import { deskBack, deskSame, type DeskState } from '../src/renderer/src/deskUndo.ts'
import { undoBack, undoNew, undoPush, undoRedo } from '../src/renderer/src/undoStack.ts'
import { type Held, heldFailed, heldSaved, heldSeen } from '../src/renderer/src/held.ts'
import { fixtureWidgets, fresh } from './helpers.ts'

test("the Desk's tiles: each in its cell, gaps kept, one in the way pushed down, unplaced ones as the flow put them", () => {
  const at = (l: ReturnType<typeof deskLayout>) => Object.fromEntries(l.map(t => [t.id, [t.x, t.y, t.w, t.h]]))
  // none placed (before cells): row by row, as the grid's flow did
  assert.deepEqual(at(deskLayout([{ id: 'a', w: 4, h: 6 }, { id: 'b', w: 6, h: 2 }, { id: 'c', w: 4, h: 3 }])), { a: [0, 0, 4, 6], b: [4, 0, 6, 2], c: [4, 2, 4, 3] }, "c doesn't fit beside b: under it, as CSS grid's sparse flow")
  // a gap stays where it was left, a new one too: it goes under the placed ones, not into the gap
  assert.deepEqual(at(deskLayout([{ id: 'a', w: 4, h: 2, x: 8, y: 10 }, { id: 'n', w: 4, h: 6 }])), { a: [8, 10, 4, 2], n: [0, 12, 4, 6] })
  // the one dragged keeps its cell; one it overlaps moves down past it, and one under that past it in turn
  const l = deskLayout(
    [
      { id: 'a', w: 4, h: 4, x: 0, y: 0 },
      { id: 'b', w: 4, h: 4, x: 0, y: 4 },
      { id: 'c', w: 4, h: 2, x: 2, y: 2 },
    ],
    'c',
  )
  assert.deepEqual(at(l), { c: [2, 2, 4, 2], a: [0, 4, 4, 4], b: [0, 8, 4, 4] })
  // a tab never arranged (none placed): its first drag pins the others where the flow had them, then moves the one
  // dragged (Desk.tsx' at); only one it overlaps moves down
  const base = deskLayout([{ id: 'a', w: 4, h: 6 }, { id: 'b', w: 6, h: 2 }, { id: 'c', w: 4, h: 3 }])
  assert.deepEqual(at(deskLayout(base.map(t => (t.id === 'a' ? { ...t, x: 8, y: 0 } : t)), 'a')), { a: [8, 0, 4, 6], b: [4, 6, 6, 2], c: [4, 2, 4, 3] })
  // out of the grid: back in it; a new one in the first spot it fits after the placed ones
  assert.deepEqual(at(deskLayout([{ id: 'a', w: 20, h: 0, x: -3, y: -1 }, { id: 'n', w: 4, h: 6 }])), { a: [0, 0, 12, 1], n: [0, 1, 4, 6] })
})

test('V35: the cell a held tile is over: the nearest one, inside the grid, and the others make room', () => {
  const t = { x: 2, y: 1, w: 4, h: 6 }
  const at = (dx: number, dy: number) => Object.values(deskCell(t, dx, dy, 80, 50))
  assert.deepEqual(at(0, 0), [2, 1])
  assert.deepEqual([at(39, 24), at(41, 26)], [[2, 1], [3, 2]], 'half a cell on: the next')
  assert.deepEqual([at(-9999, -9999), at(9999, 100)], [[0, 0], [8, 3]], 'never out of the grid')
  const tiles = [{ id: 'a', ...t }, { id: 'b', x: 6, y: 0, w: 4, h: 4 }, { id: 'c', x: 0, y: 8, w: 3, h: 3 }]
  const held = { ...tiles[0], ...deskCell(t, 320, -60, 80, 50) }
  const laid = deskLayout([held, ...tiles.slice(1)], 'a')
  assert.deepEqual(laid.find(x => x.id === 'a'), { id: 'a', x: 6, y: 0, w: 4, h: 6 }, 'where it is held')
  assert.equal(laid.find(x => x.id === 'b')!.y, 6, 'the one under it moves down')
  assert.deepEqual([laid.find(x => x.id === 'c')!.x, laid.find(x => x.id === 'c')!.y], [0, 8], 'one out of its way stays')
})

test("R53: a change of My Desk's shows until it's saved, goes back when it fails, and another window's newer one wins", () => {
  const h: Held<string> = { v: 'mine', n: 2, key: 'old' }
  assert.equal(heldFailed(h, 2), null, 'not saved: the settings again, at once')
  assert.equal(heldFailed(h, 1), h, "an older save's failure says nothing about this one")
  assert.equal(heldSeen(h, 'theirs'), h, 'still on its way: a change that comes meanwhile waits')
  assert.equal(heldSaved(h, 2, 'theirs'), null, 'saved, and the settings moved on before the answer')
  const ok = heldSaved(h, 2, 'old')
  assert.deepEqual(ok, { ...h, saved: true }, 'saved: no snapping back before the settings say so')
  assert.equal(heldSeen(ok, 'old'), ok)
  assert.equal(heldSeen(ok, 'not what was sent'), null, 'whatever they say then')
  assert.equal(heldSaved(h, 1, 'theirs'), h)
})

test("U349: a step of My Desk's layout back and on: fitted to what's there now", () => {
  const a = { id: 'a', w: 4, h: 6, x: 0, y: 0 }
  const b = { id: 'b', w: 4, h: 3, tab: 't2', x: 4, y: 2 }
  const tabs = [{ id: 't1', name: 'One' }, { id: 't2', name: 'Two' }]
  const was = { tiles: [a, b], tabs }
  // moved, then undone and redone: the same layout both ways
  const now = { tiles: [{ ...a, x: 8 }, b], tabs }
  const back = undoBack(undoPush(undoNew<DeskState>(), was), now)!
  assert.deepEqual(deskBack(back[1], now, ['a', 'b']), was)
  assert.deepEqual(deskBack(undoRedo(back[0], was)![1], was, ['a', 'b']), now)
  // a tab removed, its tiles sent to the first: undone, it's back with its tiles in their cells
  assert.deepEqual(deskBack(was, { tiles: [a, { id: 'b', w: 4, h: 3, tab: 't1' }], tabs: [tabs[0]] }, ['a', 'b']), was)
  // an extension that left since: as it's kept now, never put back; one placed since: stays where it is
  const c = { id: 'c', w: 2, h: 2, tab: 't1', x: 9, y: 9 }
  assert.deepEqual(deskBack(was, { tiles: [{ ...a, x: 8 }, c], tabs }, ['a', 'c']).tiles, [a, c])
  // one placed in a tab made since (undone, it's gone): the first tab, its cell let go
  assert.deepEqual(deskBack(was, { tiles: [a, b, { ...c, tab: 'new' }], tabs: [...tabs, { id: 'new', name: 'New' }] }, ['a', 'b', 'c']).tiles[2], { id: 'c', w: 2, h: 2, tab: 't1' })
  assert.equal(deskSame(was, { tiles: [{ ...a }, { ...b }], tabs: [...tabs] }), true)
  assert.equal(deskSame(was, now), false)
})
test('extensions: in several places at once (desk among them)', async t => {
  const rig = await fresh(t)
  await fixtureWidgets(rig)
  const of = async (id: string) => (await rig.rpc('state')).widgets.find((w: any) => w.id === id)
  let w = await of('my-prs')
  assert.deepEqual([w.place, w.places, w.on], ['side', ['side'], false], "widget.json's place (none: the sidebar), off until turned on")
  await assert.rejects(rig.rpc('widgetSet', { id: 'my-prs', place: ['side', 'nowhere'] }), /no place nowhere: side, top/, 'an unknown place refused')
  w = await rig.rpc('widgetSet', { id: 'my-prs', place: ['side', 'desk', 'side'] })
  assert.deepEqual(w.places, ['side', 'desk'], 'each place once')
  assert.equal(w.place, 'side')
  assert.equal(w.button, undefined, 'a tile where it has a preview')
  w = await rig.rpc('widgetSet', { id: 'my-prs', place: ['rail'] })
  assert.deepEqual([w.places, w.button], [['rail'], true])
  w = await rig.rpc('widgetSet', { id: 'my-prs', place: [] })
  assert.deepEqual(w.places, ['side'], "none: widget.json's again")
})

test('the laki command for any shell: installed where it can write, run from anywhere, removed (only its own)', async t => {
  const spots = mkdtempSync('/tmp/laki-cli-')
  t.after(() => rmSync(spots, { recursive: true, force: true }))
  const rig = await fresh(t, { env: { LAKI_CLI_DIRS: `${spots}/nope:${spots}/bin2` } })
  let s = await rig.rpc('cliState')
  assert.deepEqual([s.path, s.to], [undefined, `${spots}/bin2/laki`], 'none to write in: the last, made')
  s = await rig.rpc('cliInstall')
  assert.deepEqual([s.path, s.current, s.onPath], [`${spots}/bin2/laki`, true, false])
  const text = readFileSync(s.path, 'utf8')
  assert.match(text, /LAKI_HOME=/)
  assert.match(text, /Settings › General › Command line/)
  // another copy's launcher (an app bundle this daemon isn't of): left as the daemon starts; another data dir's too
  // (the same bundle's after an update: units-more's launcherOurs)
  await rig.stop()
  const other = text.replace(/(exec \/usr\/bin\/env .*?'LAKI_HOME=[^']*') '[^']*'/, "$1 '/Applications/Laki.app/Contents/MacOS/Laki'")
  writeFileSync(s.path, other)
  await rig.start()
  assert.equal(readFileSync(s.path, 'utf8'), other, "another copy's: left")
  await rig.stop()
  writeFileSync(s.path, text.replace(/LAKI_HOME=[^']*/, 'LAKI_HOME=/elsewhere'))
  await rig.start()
  assert.match(readFileSync(s.path, 'utf8'), /LAKI_HOME=\/elsewhere/, "another Laki's: left")
  writeFileSync(s.path, text)
  s = await rig.rpc('cliRemove')
  assert.equal(s.path, undefined)
  assert.ok(!existsSync(join(spots, 'bin2/laki')))

  // another laki where it would go (an npm link's symlink): never written through, a spot further on, else refused
  mkdirSync(join(spots, 'nope'))
  writeFileSync(join(spots, 'target.js'), 'npm link target\n')
  symlinkSync(join(spots, 'target.js'), join(spots, 'nope/laki'))
  s = await rig.rpc('cliInstall')
  assert.equal(s.path, `${spots}/bin2/laki`, 'past the other one')
  assert.equal(readFileSync(join(spots, 'target.js'), 'utf8'), 'npm link target\n')
  await rig.rpc('cliRemove')
  symlinkSync(join(spots, 'target.js'), join(spots, 'bin2/laki'))
  await assert.rejects(rig.rpc('cliInstall'), /another laki/)
  assert.equal(readFileSync(join(spots, 'target.js'), 'utf8'), 'npm link target\n')
  rmSync(join(spots, 'target.js')) // links to nothing now: still not written through
  await assert.rejects(rig.rpc('cliInstall'), /another laki/)
  assert.ok(!existsSync(join(spots, 'target.js')))
})

// U71: the keyboard's ways for what a drag does: My Desk's Arrange keeps a tile inside the grid at every step (off at an
// edge), Workflows' arrow keys move the picked blocks 10 px, 50 with Shift, never past the top or left
test('U71: Arrange keeps a tile inside the grid for every step, off at the edges; a Workflows nudge moves by 10 and 50', () => {
  const steps = Object.keys(DESK_STEPS) as DeskStep[]
  const inside = (b: { x: number; y: number; w: number; h: number }) => b.x >= 0 && b.y >= 0 && b.w >= 2 && b.h >= 2 && b.h <= DESK_H && b.x + b.w <= DESK_COLS
  // a walk of every step from many places and sizes: each one taken lands inside
  for (const x of [0, 3, 8, 10]) for (const w of [2, 4, DESK_COLS - x]) for (const h of [2, 6, DESK_H]) for (const y of [0, 5]) {
    const t = { x, y, w, h }
    if (!inside(t)) continue
    for (const s of steps) (to => !to || assert.ok(inside(to), `${s} from ${JSON.stringify(t)}: ${JSON.stringify(to)}`))(deskStep(t, s))
  }
  assert.deepEqual(deskStep({ x: 2, y: 3, w: 4, h: 6 }, 'right'), { x: 3, y: 3, w: 4, h: 6 })
  assert.deepEqual(deskStep({ x: 2, y: 3, w: 4, h: 6 }, 'taller'), { x: 2, y: 3, w: 4, h: 7 })
  assert.equal(deskStep({ x: 0, y: 0, w: 4, h: 6 }, 'left'), undefined, 'at the left edge: off')
  assert.equal(deskStep({ x: 0, y: 0, w: 4, h: 6 }, 'up'), undefined, 'at the top: off')
  assert.equal(deskStep({ x: DESK_COLS - 4, y: 0, w: 4, h: 6 }, 'right'), undefined, 'at the right edge: off')
  assert.equal(deskStep({ x: DESK_COLS - 4, y: 0, w: 4, h: 6 }, 'wider'), undefined)
  assert.equal(deskStep({ x: 0, y: 0, w: 2, h: 2 }, 'narrower'), undefined, 'the smallest: off')
  assert.equal(deskStep({ x: 0, y: 0, w: 2, h: DESK_H }, 'taller'), undefined)
  const pos = new Map<string, [number, number]>([['a', [100, 40]], ['b', [5, 200]]])
  assert.deepEqual(nudge(pos, ['a'], 'ArrowRight'), [['a', [110, 40]]], 'by 10')
  assert.deepEqual(nudge(pos, ['a', 'b'], 'ArrowDown', true), [['a', [100, 90]], ['b', [5, 250]]], 'Shift: by 50, every picked one')
  assert.deepEqual(nudge(pos, ['b'], 'ArrowLeft', true), [['b', [0, 200]]], 'never past the left')
  assert.equal(nudge(pos, ['a'], 'Enter'), undefined)
  assert.equal(nudge(pos, [], 'ArrowUp'), undefined, 'none picked: the canvas scrolls')
})

// V60: My Desk's tabs from the keyboard: ← → between them (wrapping, roving.ts as every tablist), ⌘1…⌘9 the n-th
test('V60: the next Desk tab by ← →, Home and End; ⌘1…⌘9 the n-th while there are that many; the page has a big title and a glass edge', async () => {
  const { digitTab, rovingNext } = await import('../src/renderer/src/roving.ts')
  assert.equal(rovingNext('ArrowRight', 2, 3), 0)
  assert.equal(rovingNext('ArrowLeft', 0, 3), 2)
  assert.equal(rovingNext('End', 0, 3), 2)
  assert.equal(digitTab('1', 3), 0)
  assert.equal(digitTab('3', 3), 2)
  assert.equal(digitTab('4', 3), undefined, 'no 4th tab')
  assert.equal(digitTab('0', 3), undefined)
  assert.equal(digitTab('a', 3), undefined)
  const src = readFileSync(join(import.meta.dirname, '../src/renderer/src/Desk.tsx'), 'utf8')
  assert.match(src, /title="My Desk"\n\s+big\n/)
  assert.match(src, /import '\.\/pagetitle\.css'/)
  assert.match(src, /<ScrollEdge glass \/>/)
  assert.match(readFileSync(join(import.meta.dirname, '../src/renderer/src/keydown.ts'), 'utf8'), /\.desk-tabs > \[role=tab\]/)
})
