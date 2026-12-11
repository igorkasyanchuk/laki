// A6: laki browser snapshot: the page's interactive elements, each a line with a ref (e13) that the element ops take
// (--ref, or as the selector). The lines' roles, names and states (shared/browserSnap.ts, pure), never a field's value;
// browse's checks, and what reaches the app (main's part faked, as browse-leave.test.ts does)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isRef, nameOf, REF_ATTR, refGone, refSel, roleOf, SNAP, snapLine, snapText } from '../src/shared/browserSnap.ts'
import { connect, fresh } from './helpers.ts'

test('snapshot lines: a role from the tag or the page, a name as a screen reader says it, the state, never a value', () => {
  assert.equal(roleOf({ tag: 'a' }), 'link')
  assert.equal(roleOf({ tag: 'input', type: 'submit' }), 'button')
  assert.equal(roleOf({ tag: 'input', type: 'checkbox' }), 'checkbox')
  assert.equal(roleOf({ tag: 'input', type: 'email' }), 'textbox')
  assert.equal(roleOf({ tag: 'select' }), 'combobox')
  assert.equal(roleOf({ tag: 'div', role: 'tab' }), 'tab', "the page's own role wins")
  assert.equal(nameOf({ tag: 'button', label: 'Close dialog', text: '×' }), 'Close dialog', 'aria-label first')
  assert.equal(nameOf({ tag: 'input', type: 'email', label: '', placeholder: 'you@example.com' }), 'you@example.com')
  assert.equal(nameOf({ tag: 'input', type: 'submit', button: 'Sign in' }), 'Sign in')
  assert.equal(nameOf({ tag: 'a', text: 'x'.repeat(200) }).length, 80, '80 characters at most')
  // a password field: its words, whether it's filled, never what's in it (button: only a submit's own words)
  const pw = snapLine('e3', { tag: 'input', type: 'password', label: 'Password', button: 'hunter2', filled: true })
  assert.equal(pw, '[e3] textbox "Password" type=password filled')
  assert.doesNotMatch(pw, /hunter2/)
  assert.equal(snapLine('e1', { tag: 'input', type: 'checkbox', label: 'Remember me', checked: true }), '[e1] checkbox "Remember me" checked')
  assert.equal(snapLine('e2', { tag: 'button', text: 'Menu', expanded: false, disabled: true }), '[e2] button "Menu" collapsed disabled')
  assert.equal(snapLine('e4', { tag: 'select', label: 'Country', chosen: 'Ukraine' }), '[e4] combobox "Country" "Ukraine" chosen')
  assert.equal(snapText({ els: [{ tag: 'a', text: 'Docs' }], total: 302 }, 300), '[e1] link "Docs"\n(2 more not listed: 300 at most; scroll or open a narrower page)')
  assert.equal(snapText({ els: [], total: 0 }), '(no interactive elements)')
  assert.ok(isRef('e13') && isRef(' e1 ') && !isRef('e') && !isRef('#e13') && !isRef('button') && !isRef(13))
  assert.equal(refSel('e13'), `[${REF_ATTR}="e13"]`)
  assert.match(refGone('e13'), /run snapshot again/)
  // SNAP runs in the page: a field's value only as filled (a boolean), a submit's as its words; it marks what it lists
  const src = String(SNAP)
  assert.equal(src.match(/\.value\b/g)?.length, 2, 'a submit button\'s words, and filled')
  assert.match(src, /filled: !!\(/)
  assert.match(src, /setAttribute\(attr, `e\$\{total\}`\)/)
  assert.match(src, /removeAttribute\(attr\)/, 'the marks before gone: an old ref finds nothing')
})

test('browser snapshot and --ref: checked here, then the ref goes to the app (and an e13 given as the selector too)', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, local: true })
  for (const [q, re] of [
    [{ op: 'click', ref: 'x1' }, /a ref from snapshot \(e13\)/],
    [{ op: 'click', ref: 'e1', selector: 'button' }, /a CSS selector or --ref, not both/],
    [{ op: 'text', ref: 'e1' }, /--ref is for click/],
    [{ op: 'click' }, /a CSS selector, or --ref e13 from snapshot/],
  ] as const) await assert.rejects(rig.rpc('browse', { ws: ws.id, ...q }), re, JSON.stringify(q))
  const app = await connect(rig)
  t.after(() => app.close())
  app.notify('view', { tab: null, tabs: [], focused: false, browse: true })
  const ops: any[] = []
  const relay = setInterval(() => {
    for (const m of app.events.splice(0)) {
      if (m.ev !== 'browse') continue
      ops.push(m)
      app.call('browseDone', { id: m.req, ok: true, result: m.op === 'snapshot' ? { url: m.home, title: '', snapshot: '[e1] button "Save"', count: 1 } : { url: m.home, title: '', changed: [] } })
    }
  }, 20)
  t.after(() => clearInterval(relay))
  const snap = await rig.cli('browser', ws.id, 'snapshot')
  assert.equal(snap.code, 0, snap.err)
  assert.equal(snap.out.trim(), '[e1] button "Save"')
  for (const args of [['click', '--ref', 'e1'], ['click', 'e2'], ['fill', '--ref', 'e3', 'hello', 'world'], ['drag', '--ref', 'e4', 'e5']]) {
    const r = await rig.cli('browser', ws.id, ...args)
    assert.equal(r.code, 0, `${args.join(' ')}: ${r.err}`)
  }
  assert.deepEqual(
    ops.map(m => [m.op, m.ref, m.selector, m.text, m.to]),
    [
      ['snapshot', undefined, undefined, undefined, undefined],
      ['click', 'e1', undefined, undefined, undefined],
      ['click', 'e2', undefined, undefined, undefined],
      ['fill', 'e3', undefined, 'hello world', undefined],
      ['drag', 'e4', undefined, undefined, 'e5'],
    ],
  )
})
