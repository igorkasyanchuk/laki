// P2: a view's change as a patch (shared/viewPatch.ts): the keys and items whose JSON changed, the ids' order when it
// did; applied, what didn't come keeps its object. No daemon: test:fast (api.test.ts has a daemon's patch)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { itemsKnown, sentEqual, viewDiff, viewPatch, viewSnap } from '../src/shared/viewPatch.ts'

const tab = (id: string, status = 'idle') => ({ id, workspace: 'w1', name: id, status })
const base = () => ({ settings: { theme: 'dark' }, presets: [{ name: 'claude' }], caps: ['a'], dnd: { until: 9 }, workspaces: [{ id: 'w1', name: 'one' }], tabs: [tab('t1'), tab('t2'), tab('t3')] })

test('viewDiff: the whole view first; then only what changed: a key, a tab by id, the order, a key gone; nothing: no message', () => {
  const first = viewDiff(undefined, base())
  assert.deepEqual(first.msg, { ev: 'state', view: base() })
  assert.equal(viewDiff(first.sent, base()).msg, undefined, 'the same: nothing sent')
  const v = base()
  v.tabs[1] = tab('t2', 'running')
  const one = viewDiff(first.sent, v)
  assert.deepEqual(one.msg, { ev: 'state', patch: {}, items: { tabs: { set: [tab('t2', 'running')] } } }, 'that tab only, no order')
  assert.ok(JSON.stringify(one.msg).length < 200)
  const w = { ...v, settings: { theme: 'light' }, tabs: [v.tabs[2], v.tabs[0]] } as Record<string, unknown>
  delete w.dnd
  assert.deepEqual(viewDiff(one.sent, w).msg, { ev: 'state', patch: { settings: { theme: 'light' } }, gone: ['dnd'], items: { tabs: { set: [], order: ['t3', 't1'] } } })
})

test("viewPatch: a patch onto the last view; what didn't come keeps its object; the order as sent, a tab gone with it", () => {
  const prev = base()
  const v = base()
  v.tabs = [v.tabs[0], tab('t2', 'waiting'), tab('t4')]
  v.settings = { theme: 'light' }
  const d = viewDiff(viewDiff(undefined, prev).sent, v)
  const next = viewPatch(prev, d.msg!)
  assert.deepEqual(next, v)
  assert.equal(next.tabs[0], prev.tabs[0], 'an unchanged tab: its old object')
  assert.equal(next.workspaces, prev.workspaces, 'an unchanged list: its old array')
  assert.equal(next.presets, prev.presets)
  assert.notEqual(next.settings, prev.settings)
  assert.deepEqual(viewPatch(prev, { ev: 'state', gone: ['dnd'] }).dnd, undefined)
})

test('viewSnap + sentEqual + viewDiff(last, v, snap): matches fresh viewDiff across unchanged, edited, reordered, and gone keys', () => {
  const v0 = base()
  const s0 = viewSnap(v0)
  assert.equal(sentEqual(undefined, s0), false)
  assert.equal(sentEqual(s0, viewSnap(base())), true)
  const first = viewDiff(undefined, v0, s0)
  assert.deepEqual(first.msg, { ev: 'state', view: v0 })
  assert.equal(first.sent, s0)
  assert.equal(viewDiff(first.sent, base(), viewSnap(base())).msg, undefined)

  const v1 = base()
  v1.tabs[1] = tab('t2', 'running')
  const s1 = viewSnap(v1)
  assert.equal(sentEqual(s0, s1), false)
  assert.deepEqual(viewDiff(first.sent, v1, s1).msg, viewDiff(first.sent, v1).msg)

  const v2 = { ...v1, settings: { theme: 'light' }, tabs: [v1.tabs[2], v1.tabs[0]] } as Record<string, unknown>
  delete v2.dnd
  const s2 = viewSnap(v2)
  assert.equal(sentEqual(s1, s2), false)
  assert.deepEqual(viewDiff(s1, v2, s2).msg, viewDiff(s1, v2).msg)
})

// R140: the bots by item too, for a client that says it takes them; the list may not be there (bots off)
test('bots by item: one of ten changed: that one; moved, added, removed, bots off and on: the whole view each time; an older client: the list whole', () => {
  const bot = (i: number, n = 0) => ({ id: `b${i}`, name: `Bot ${i}`, tasks: [{ id: 't', title: 'x'.repeat(200), n }] })
  const ten = Array.from({ length: 10 }, (_, i) => bot(i))
  const { bots: _, ...off } = { ...base(), bots: [] }
  const steps: [string, Record<string, unknown>, string][] = [
    ['one changed', { ...base(), bots: ten.map((b, i) => (i === 4 ? bot(4, 1) : b)) }, 'b4'],
    ['moved', { ...base(), bots: [...ten].reverse() }, 'b4'],
    ['one more', { ...base(), bots: [...ten, bot(10)] }, 'b10'],
    ['one less', { ...base(), bots: ten.slice(1) }, ''],
    ['bots off', off, ''],
    ['bots on, none yet', { ...base(), bots: [] }, ''],
    ['the first', { ...base(), bots: [bot(0)] }, 'b0'],
  ]
  const known = itemsKnown('workspaces,tabs,bots')
  let sent = viewDiff(undefined, { ...base(), bots: ten }, undefined, known).sent
  let view: Record<string, unknown> = { ...base(), bots: ten }
  for (const [what, v, only] of steps) {
    const d = viewDiff(sent, v, viewSnap(v), known)
    assert.equal(sentEqual(sent, d.sent), false, what)
    if (d.msg?.items?.bots) assert.deepEqual(d.msg.items.bots.set.map(x => x.id).join(), only, what)
    else assert.ok(d.msg?.gone?.includes('bots') || d.msg?.patch?.bots, what)
    view = viewPatch(view, JSON.parse(JSON.stringify(d.msg)))
    assert.deepEqual(view, v, what)
    sent = d.sent
    assert.equal(viewDiff(sent, v, undefined, known).msg, undefined, `${what}: again, nothing`)
  }
  // a window from before: nothing said of its lists
  const was = itemsKnown(null)
  assert.deepEqual(was, ['workspaces', 'tabs'])
  const old = viewDiff(viewDiff(undefined, { ...base(), bots: ten }, undefined, was).sent, steps[0][1], viewSnap(steps[0][1]), was)
  assert.deepEqual(old.msg, { ev: 'state', patch: { bots: steps[0][1].bots } })
})
