// A running claude's permission mode (tabMode): by its own shift-tab, read back from its footer; what's refused.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { claudeMode } from '../src/shared/types.ts'
import { fresh, sleep, until } from './helpers.ts'

test('claudeMode: the footer as claude draws it, an answer that mentions a mode is no footer', () => {
  assert.equal(claudeMode('  ? for shortcuts'), 'default')
  assert.equal(claudeMode('╰───╯\n  ⏵⏵ accept edits on (shift+tab to cycle)'), 'acceptEdits')
  assert.equal(claudeMode('  ⏸ plan mode on'), 'plan')
  assert.equal(claudeMode('  ⏵⏵ auto mode on'), 'auto')
  assert.equal(claudeMode('  ⏵⏵ bypass permissions on'), 'bypassPermissions')
  assert.equal(claudeMode('> I turned plan mode on for you'), 'default')
  assert.equal(claudeMode('> plan mode on'), 'default', 'typed in its prompt')
  assert.equal(claudeMode('────────────\n❯ \n────────────\n  plan mode on'), 'default')
  // S9: no footer on screen (no input box, no hint): not known, never taken for Ask
  for (const s of ['plan mode on', 'I turned plan mode on for you', '', 'Showing detailed transcript · ctrl+o to toggle']) assert.equal(claudeMode(s), undefined, s)
  assert.equal(claudeMode('some answer\n  ? for shortcuts'), 'default')
  assert.equal(claudeMode("  ⏵⏵ don't ask on"), 'dontAsk')
})

const started = async (rig: any, o: object = {}) => {
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', local: true, ...o })
  await until(async () => /> /.test(await rig.screen((await rig.tab(ws.id)).id)), 'claude up')
  const tab = (await rig.tab(ws.id)).id
  await until(async () => (await rig.tab(ws.id)).mode, 'its mode read')
  return { ws, tab }
}

test('tabMode: goes to the mode asked by shift-tab, mid-turn too, and the view says what is on; Bypass only where it can be had', async t => {
  const rig = await fresh(t)
  const { ws, tab } = await started(rig)
  const view = () => rig.tab(ws.id)
  assert.equal((await view()).mode, 'default')
  assert.match((await view()).bypassNo, /started with Bypass/)
  assert.deepEqual(await rig.rpc('tabMode', { tab, mode: 'plan' }), { mode: 'plan' })
  assert.equal((await view()).mode, 'plan')
  assert.match(await rig.screen(tab), /plan mode on/)
  await rig.rpc('tabMode', { tab, mode: 'plan' }) // already there: nothing pressed
  assert.deepEqual(await rig.rpc('tabMode', { tab, mode: 'default' }), { mode: 'default' })

  // a press in its terminal is seen too
  await rig.rpc('input', { tab, data: '\x1b[Z' })
  await until(async () => (await view()).mode === 'acceptEdits', 'read off the screen', 10000)
  await rig.rpc('tabMode', { tab, mode: 'default' })

  await assert.rejects(rig.rpc('tabMode', { tab, mode: 'bypassPermissions' }), /Only a tab started with Bypass/)
  assert.equal((await view()).mode, 'default', 'nothing pressed')
  await assert.rejects(rig.rpc('tabMode', { tab, mode: 'nope' }), /no permission mode called nope/)

  // two picks at once: one presses, the other is told
  const both = await Promise.allSettled([rig.rpc('tabMode', { tab, mode: 'plan' }), rig.rpc('tabMode', { tab, mode: 'plan' })])
  assert.ok(both.some(x => x.status === 'fulfilled')) // the second one is told, or came after the first was done
  assert.equal((await view()).mode, 'plan', 'not past it')
  await rig.rpc('tabMode', { tab, mode: 'default' })

  // mid-turn
  await rig.rpc('send', { target: tab, text: 'slow one' })
  await until(async () => (await view()).status === 'running', 'its turn')
  assert.deepEqual(await rig.rpc('tabMode', { tab, mode: 'acceptEdits' }), { mode: 'acceptEdits' })

  // it asks: answer first
  await rig.rpc('hook', { tab, state: 'waiting', payload: { message: 'Claude needs your permission' } })
  await assert.rejects(rig.rpc('tabMode', { tab, mode: 'plan' }), /asking you something/)

  const shell = await rig.rpc('tabNew', { ws: ws.id })
  await assert.rejects(rig.rpc('tabMode', { tab: shell.id, mode: 'plan' }), /only a running Claude Code tab/)
})

test("an agent can't press Shift-Tab by input, whole or split, nor by send; its plain Esc and the user's own Shift-Tab still work", async t => {
  const rig = await fresh(t)
  const { ws, tab } = await started(rig)
  const from = { ws: ws.id, tab }
  const no = /an agent can't change a permission mode/
  const mode = async () => (await rig.tab(ws.id)).mode
  for (const data of ['\x1b[Z', 'x\x1b[Zy', '\x1b[1;2Z', '\x1b[1:2Z', '\x1b[9;2u', '\x1b[27;2;9~']) await assert.rejects(rig.rpc('input', { tab, data, from }), no, JSON.stringify(data))
  await assert.rejects(rig.rpc('input', { tab, data: '\x1b[9:9;2u', from }), no, "kitty's form with alternate keys")
  // bytes as an array: "27,91,90" to a pattern, Shift-Tab once node-pty writes it
  for (const data of [[27, 91, 90], { 0: 27 }, 9, null]) await assert.rejects(rig.rpc('input', { tab, data, from }), /data must be a string/, JSON.stringify(data))
  await assert.rejects(rig.rpc('input', { tab, data: [27, 91, 90] }), /data must be a string/, "the user's too: no caller sends one")
  await assert.rejects(rig.rpc('send', { target: tab, text: ['!ls'], enter: false, from }), /text must be a string/)
  await rig.rpc('input', { tab, data: '\x1b', from }) // a plain Esc
  await assert.rejects(rig.rpc('input', { tab, data: '[Z', from }), no, 'the rest of it, in a second call')
  await assert.rejects(rig.rpc('send', { target: tab, text: '[Z', enter: false, from }), no, 'the rest of it, by send')
  await rig.rpc('input', { tab, data: '[', from })
  await assert.rejects(rig.rpc('input', { tab, data: 'Z', from }), no, 'in three')
  await rig.rpc('input', { tab, data: 'a', from }) // anything else, and it's only text
  await rig.rpc('input', { tab, data: '[Z', from })
  await rig.rpc('send', { target: tab, text: '\x1b[Z', enter: false, from }) // typeInto strips it: no key
  await rig.rpc('input', { tab, data: '\x1b', from })
  await rig.rpc('send', { target: tab, text: 'x', enter: false, from })
  await assert.rejects(rig.rpc('input', { tab, data: '[Z', from }), no, 'a send may only be queued: it ends nothing')
  await rig.rpc('input', { tab, data: 'b', from })
  await assert.rejects(rig.rpc('queueNow', { tab, from }), /nothing is queued/)
  await assert.rejects(rig.rpc('input', { tab, data: '[Z', from }), no, "queueNow's Esc counts")
  await rig.rpc('input', { tab, data: 'c', from })
  await sleep(400)
  assert.equal(await mode(), 'default', 'nothing pressed')

  await rig.rpc('input', { tab, data: '\x1b[Z' })
  await until(async () => (await mode()) === 'acceptEdits', 'the user pressed it', 10000)
})

test('tabMode: a tab started with Bypass can come back to it; a mode its build never shows is said, not assumed; the policy refuses', async t => {
  const policy = join(mkdtempSync(join(tmpdir(), 'laki-policy-')), 'policy.json')
  t.after(() => rmSync(dirname(policy), { recursive: true, force: true }))
  writeFileSync(policy, '{}')
  const rig = await fresh(t, { env: { LAKI_POLICY: policy, FAKE_MODE_LINE: '1' } })
  const { ws, tab } = await started(rig, { perm: 'bypassPermissions' })
  await until(async () => (await rig.tab(ws.id)).mode === 'bypassPermissions', 'its footer read') // read before the footer is drawn: default, on a busy Mac
  assert.equal((await rig.tab(ws.id)).bypassNo, undefined)
  await rig.rpc('tabMode', { tab, mode: 'default' })
  assert.deepEqual(await rig.rpc('tabMode', { tab, mode: 'bypassPermissions' }), { mode: 'bypassPermissions' })
  await rig.rpc('tabMode', { tab, mode: 'plan' })

  // its sandbox rules Bypass out
  const boxed = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', sandbox: true, perm: '' })
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === boxed.id)?.mode, 'read')
  assert.match((await rig.rpc('state')).tabs.find((x: any) => x.id === boxed.id).bypassNo, /sandbox/)
  await assert.rejects(rig.rpc('tabMode', { tab: boxed.id, mode: 'bypassPermissions' }), /sandbox/)

  writeFileSync(policy, JSON.stringify({ bypass: false }))
  await rig.stop()
  await rig.start()
  const plain = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', perm: '' })
  const seen = await until(async () => (x => x?.mode && x)((await rig.rpc('state')).tabs.find((x: any) => x.id === plain.id)), 'read')
  assert.match(seen.bypassNo, /managed policy/)
  await assert.rejects(rig.rpc('tabMode', { tab: plain.id, mode: 'bypassPermissions' }), /managed policy/)
})

test('tabMode: a build whose footer never changes is told, nothing is assumed', async t => {
  const rig = await fresh(t, { env: { FAKE_NO_MODES: '1' } })
  const { ws, tab } = await started(rig)
  await assert.rejects(rig.rpc('tabMode', { tab, mode: 'plan' }), /didn't change mode/)
  assert.equal((await rig.tab(ws.id)).mode, 'default')
})

test("#6: a worker its agent starts with no --perm starts in the agent's mode now, a codex one too; its own --perm wins", async t => {
  const rig = await fresh(t)
  const { ws, tab } = await started(rig)
  await rig.rpc('tabMode', { tab, mode: 'plan' })
  const lead = await rig.tab(ws.id)
  const worker = async (o: object) => {
    const w = await rig.rpc('wsNew', { project: ws.project, prompt: 'x', caller: { ws: ws.id, tab }, ...o })
    return (await rig.rpc('state')).tabs.find((x: any) => x.workspace === w.id && x.kind === 'agent')
  }
  const one = await worker({ preset: 'claude', name: 'one' })
  assert.equal(one.perm, 'plan')
  assert.equal(one.permFrom, lead.name)
  assert.equal((await worker({ preset: 'codex', name: 'two' })).perm, 'plan') // codex's Read only: the same id
  const ct = await rig.rpc('tabNew', { ws: ws.id, preset: 'codex', caller: { ws: ws.id, tab } }) // a tab takes no lead's mode: Settings' codex mode (A83)
  assert.equal((await rig.rpc('state')).tabs.find((x: any) => x.id === ct.id).perm, 'auto')
  const own = await worker({ preset: 'claude', name: 'three', perm: 'acceptEdits' })
  assert.equal(own.perm, 'acceptEdits')
  assert.equal(own.permFrom, undefined)
  await rig.rpc('tabMode', { tab, mode: 'default' }) // Ask: not a mode it passes on (PERMS has none): its profile's
  assert.equal((await worker({ preset: 'claude', name: 'four' })).perm, undefined)
  const yours = await rig.rpc('wsNew', { project: ws.project, preset: 'claude', name: 'yours' }) // yours: no lead
  assert.equal((await rig.rpc('state')).tabs.find((x: any) => x.workspace === yours.id).perm, undefined)
})
