// Leave or Stay, the agent browser's: --leave reaches main's op (laki browser … --leave, and in a batch step), and a
// page that asks to stay answers with why (main's will-prevent-unload: the fake app here says it)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { connect, fresh } from './helpers.ts'

test('browser --leave goes to the op; a page that asks to stay says so', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, local: true })
  const app = await connect(rig)
  t.after(() => app.close())
  app.notify('view', { tab: null, tabs: [], focused: false, browse: true })
  const ops: any[] = []
  // main's part, faked: a page with unsaved changes stays unless the op leaves it
  const relay = setInterval(() => {
    for (const m of app.events.splice(0)) {
      if (m.ev !== 'browse') continue
      ops.push(m)
      app.call('browseDone', m.leave ? { id: m.req, ok: true, result: { url: m.home, title: '', changed: [] } } : { id: m.req, ok: false, error: 'the page asked to stay (its unsaved changes): nothing done; --leave leaves it anyway' })
    }
  }, 20)
  t.after(() => clearInterval(relay))
  const stay = await rig.cli('browser', ws.id, 'reload')
  assert.notEqual(stay.code, 0)
  assert.match(stay.err, /asked to stay.*--leave/)
  const left = await rig.cli('browser', ws.id, 'reload', '--leave')
  assert.equal(left.code, 0, left.err)
  assert.deepEqual(ops.map(m => [m.op, m.leave]), [['reload', undefined], ['reload', true]])
})
