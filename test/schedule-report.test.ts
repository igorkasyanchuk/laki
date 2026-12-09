// #5 Report to: a scheduled run's end as a message to an agent's tab (queued, its turn after), its maker by default for
// an agent's task, quiet on "Nothing to report", and to you (the scheduled event) when its target is gone
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { connect, fresh, until } from './helpers.ts'

test('report to: an agent tab gets the run end; Nothing to report is quiet; an agent-made task reports to its maker; gone: to me', async t => {
  const rig = await fresh(t, { env: { LAKI_RUN_ENDED_MS: '200' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const lead = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'lead here', name: 'lead' })
  const leadTab = (await rig.tab(lead.id)).id
  await until(async () => (await rig.tab(lead.id)).status === 'idle', 'the lead idle')
  const app = await connect(rig)
  t.after(() => app.close())
  const screen = () => rig.screen(leadTab)
  const task = (prompt: string, o: object = {}) => rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'new', prompt, when: 'every day at 3am', ...o })

  await assert.rejects(task('x', { reportTo: 'nobody-here' }), /report to nobody-here\?/)
  await assert.rejects(task('x', { reportTo: 'maker' }), /no agent made this task/)
  const deps = await task('verbatim Two packages are 3 majors behind: react, vite', { reportTo: leadTab, name: 'Deps' })
  assert.equal(deps.reportTo, leadTab)
  await rig.rpc('scheduleRun', { id: deps.id })
  await until(async () => /A report from the scheduled task "Deps"[\s\S]*is done/.test(await screen()), 'the report in the lead')
  assert.match(await screen(), /Two packages are 3 majors behind/)

  // nothing to report: quiet
  const quiet = await task('verbatim Nothing to report.', { reportTo: leadTab, name: 'Quiet' })
  await rig.rpc('scheduleRun', { id: quiet.id })
  await until(async () => ((await rig.rpc('state')).runs ?? []).some((r: { schedule: string; state?: string }) => r.schedule === quiet.id && r.state === 'done'), 'its run done')
  await new Promise(r => setTimeout(r, 800))
  assert.doesNotMatch(await screen(), /task "Quiet"/)

  // an agent's task reports to that agent (its maker), unset
  const made = await rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'new', prompt: 'verbatim All green', when: 'every day at 3am', name: 'Made', from: { ws: lead.id, tab: leadTab } })
  assert.equal(made.madeBy, leadTab)
  assert.equal(made.reportTo, undefined, 'the default: its maker')
  await rig.rpc('scheduleSet', { id: made.id, on: true })
  await rig.rpc('scheduleRun', { id: made.id })
  await until(async () => /task "Made"[\s\S]*All green/.test(await screen()), 'the maker got it')

  // its target gone: to me, saying why
  await rig.rpc('tabClose', { id: leadTab })
  app.events.splice(0)
  await rig.rpc('scheduleRun', { id: deps.id })
  await until(() => app.events.some((m: { ev: string; text?: string }) => m.ev === 'scheduled' && /Deps is done\. Its report came to you: its agent tab is gone/.test(m.text ?? '')), 'to me, saying why')
})
