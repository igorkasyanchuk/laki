// #1: an MCP server's form or link (claude's Elicitation hook) as a card: its fields, the content sent back
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { elicitContent, elicitOf, elicitOut, fieldStart } from '../src/shared/elicit.ts'

test('#1 elicit: a form becomes fields of their types; a link only on the web; the content checked and typed', () => {
  const v = elicitOf({ mcp_server_name: 'shop-db', message: 'Which environment?', mode: 'form', requested_schema: { type: 'object', required: ['env'], properties: {
    env: { type: 'string', enum: ['staging', 'prod'], enumNames: ['Staging', 'Production'], title: 'Environment' },
    ro: { type: 'boolean', title: 'Read only', default: true },
    rows: { type: 'integer', minimum: 1, maximum: 100 },
    reason: { type: 'string', maxLength: 20 },
  } } }, 'e1', 5)!
  assert.deepEqual(v.fields.map(f => [f.name, f.type, f.required]), [['env', 'enum', true], ['ro', 'boolean', false], ['rows', 'integer', false], ['reason', 'string', false]])
  assert.equal(v.fields[0].options![1].label, 'Production')
  assert.equal(fieldStart(v.fields[1]), true)
  assert.deepEqual(elicitContent(v.fields, { ro: true }), { error: 'Environment is needed' })
  assert.deepEqual(elicitContent(v.fields, { env: 'dev' }), { error: 'Environment: pick one of the list' })
  assert.deepEqual(elicitContent(v.fields, { env: 'prod', rows: '1.5' }), { error: 'rows: a whole number' })
  assert.deepEqual(elicitContent(v.fields, { env: 'prod', rows: '500' }), { error: 'rows: 1 to 100' })
  assert.deepEqual(elicitContent(v.fields, { env: 'prod', ro: false, rows: '7', reason: ' order #812 ' }), { content: { env: 'prod', ro: false, rows: 7, reason: 'order #812' } })
  assert.deepEqual(elicitOut('accept', { a: 1 }), { hookSpecificOutput: { hookEventName: 'Elicitation', action: 'accept', content: { a: 1 } } })
  assert.deepEqual(elicitOut('decline', { a: 1 }), { hookSpecificOutput: { hookEventName: 'Elicitation', action: 'decline' } })
  assert.equal(elicitOf({ mcp_server_name: 'gh', mode: 'url', url: 'https://github.com/login/device', message: 'Sign in' }, 'e2')?.url, 'https://github.com/login/device')
  assert.equal(elicitOf({ mcp_server_name: 'gh', mode: 'url', url: 'file:///etc/passwd' }, 'e3'), undefined)
  assert.equal(elicitOf({ mcp_server_name: 'x', requested_schema: { properties: { o: { type: 'object' } } } }, 'e4'), undefined) // nested: claude's own dialog
})

test("#1 elicit: claude's hook waits while the card is up; Accept sends the checked values, a link's Terminal leaves it to claude's dialog", async t => {
  const { fresh, until } = await import('./helpers.ts')
  const { readFileSync } = await import('node:fs')
  const { join } = await import('node:path')
  const rig = await fresh(t)
  const h = JSON.parse(readFileSync(join(rig.data, 'claude-settings.json'), 'utf8')).hooks.Elicitation[0].hooks[0]
  assert.match(h.command, / hook elicit$/)
  assert.ok(h.timeout > 600) // longer than the hook's own wait
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', local: true })
  const tab = await until(async () => (x => x?.status === 'idle' && x)(await rig.tab(ws.id)), 'first turn')
  const form = { hook_event_name: 'Elicitation', mcp_server_name: 'shop-db', message: 'Which environment?', mode: 'form', requested_schema: { type: 'object', required: ['env'], properties: { env: { type: 'string', enum: ['staging', 'prod'] }, rows: { type: 'integer' } } } }
  const held = rig.rpc('hook', { tab: tab.id, state: 'elicit', payload: form })
  const shown = await until(async () => (x => x?.elicit && x)(await rig.tab(ws.id)), 'its card')
  assert.equal(shown.status, 'waiting')
  assert.deepEqual(shown.elicit.fields.map((f: any) => f.name), ['env', 'rows'])
  await assert.rejects(rig.rpc('elicitAnswer', { tab: tab.id, id: shown.elicit.id, action: 'accept', values: { rows: '3' } }), /env is needed/)
  await rig.rpc('elicitAnswer', { tab: tab.id, id: shown.elicit.id, action: 'accept', values: { env: 'staging', rows: '3' } })
  assert.deepEqual(await held, { hookSpecificOutput: { hookEventName: 'Elicitation', action: 'accept', content: { env: 'staging', rows: 3 } } })
  assert.equal((await rig.tab(ws.id)).elicit, undefined)
  await assert.rejects(rig.rpc('elicitAnswer', { tab: tab.id, id: shown.elicit.id, action: 'decline' }), /answered or is gone/)

  // its turn ends first (Esc, Stop): the card goes, the hook prints nothing
  const stale = rig.rpc('hook', { tab: tab.id, state: 'elicit', payload: form })
  await until(async () => (await rig.tab(ws.id)).elicit, 'a second card')
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop' } })
  assert.ok(!(await stale)?.hookSpecificOutput)
  assert.equal((await rig.tab(ws.id)).elicit, undefined)

  const link = rig.rpc('hook', { tab: tab.id, state: 'elicit', payload: { hook_event_name: 'Elicitation', mcp_server_name: 'github', mode: 'url', url: 'https://github.com/login/device', message: 'Sign in' } })
  const l = await until(async () => (await rig.tab(ws.id)).elicit, 'the link card')
  assert.equal(l.url, 'https://github.com/login/device')
  await rig.rpc('elicitAnswer', { tab: tab.id, id: l.id, action: 'terminal' })
  assert.ok(!(await link)?.hookSpecificOutput) // nothing printed: claude asks in its own dialog
})
