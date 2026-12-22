// Tool gates: an extension's action with gate "tool" sees each tool call claude is about to make (its PreToolUse hook),
// in turn and within 3 s: {"ok": false, "why"} denies it, {"input": …} changes it (claude asks you, Laki never grants);
// an error or a timeout lets it go. The hook (src/cli/hook.ts) waits only while the tool-gates file says one is on, and
// prints claude's JSON. The tool.call event goes to extensions' on (never a workflow's start)
import { strict as assert } from 'node:assert'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { check } from '../src/shared/workflow.ts'
import { until, shared } from './helpers.ts'

const world = shared() // one daemon for this file's tests (helpers.ts shared)

const make = (rig: any, id: string, m: object) => {
  mkdirSync(join(rig.data, 'widgets', id), { recursive: true })
  writeFileSync(join(rig.data, 'widgets', id, 'widget.json'), JSON.stringify(m))
}
const pre = (tool: string, input: object) => ({ hook_event_name: 'PreToolUse', tool_name: tool, tool_input: input })
// the hook as claude runs it: the payload on stdin, what it prints
const hookRun = (rig: any, tab: string, payload: object) =>
  new Promise<{ out: string; ms: number }>(done => {
    const root = fileURLToPath(new URL('..', import.meta.url))
    const t0 = Date.now()
    const p = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', join(root, 'src/cli/hook.ts'), 'hook', 'running'], { env: { ...rig.env, LAKI_TAB: tab, LAKI_APP_TOKEN: rig.app } })
    let out = ''
    p.stdout.on('data', d => (out += d))
    p.on('exit', () => done({ out, ms: Date.now() - t0 }))
    p.stdin.end(JSON.stringify(payload))
  })

test('tool gates: a no denies the call, a changed input is asked of you, the rest goes; the hook prints it, and waits only while one is on', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => await rig.tab(ws.id), 'its tab')
  const flag = join(rig.data, 'tool-gates')
  // none on: no flag, nothing printed, the hook as quick as before
  assert.equal((await rig.rpc('hook', { tab: tab.id, state: 'running', payload: pre('Bash', { command: 'ls' }) })) ?? null, null)
  assert.ok(!existsSync(flag))
  const plain = await hookRun(rig, tab.id, pre('Bash', { command: 'ls' }))
  assert.equal(plain.out, '')

  // rm -rf refused, git push gets --dry-run, the rest goes; a second gate sees the first's change
  make(rig, 'guard', { name: 'Guard', actions: { check: { run: `node -e 'const e=JSON.parse(require("fs").readFileSync(0,"utf8")); require("fs").writeFileSync(process.env.HOME+"/guard.in", JSON.stringify(e)); const c=e.input.command||""; console.log(JSON.stringify(/rm -rf/.test(c)?{ok:false,why:"no rm -rf here"}:/^git push/.test(c)?{input:{...e.input,command:c+" --dry-run"}}:{ok:true}))'`, gate: ['tool'] } } })
  make(rig, 'second', { name: 'Second', actions: { see: { run: `cat > "$HOME/second.in"; echo '{"ok": true}'`, gate: ['tool'] } } })
  await rig.rpc('widgetReload')
  for (const id of ['guard', 'second']) await rig.rpc('widgetSet', { id, on: true })
  assert.ok(existsSync(flag), 'the flag: the hook waits')
  assert.deepEqual((await rig.rpc('state')).widgets.find((w: any) => w.id === 'guard').gates, ['tool'])
  // S8: this tab started before any gate was on: marked, restarted while idle (resumed), then covered; an agent can't
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'idle')
  assert.equal((await rig.tab(ws.id)).ungated, true)
  await assert.rejects(rig.rpc('gateRestart', { from: { ws: ws.id, tab: tab.id } }), /an agent can't restart tabs to put them under a tool gate/)
  assert.deepEqual(await rig.rpc('gateRestart', {}), { restarted: 1, left: 0 })
  assert.equal((await rig.tab(ws.id)).ungated, undefined)
  assert.deepEqual(await rig.rpc('gateRestart', {}), { restarted: 0, left: 0 })
  assert.match((await rig.rpc('widgetWhat', { id: 'guard' })).text, /It sees each tool call Claude makes/)

  const no = await rig.rpc('hook', { tab: tab.id, state: 'running', payload: pre('Bash', { command: 'rm -rf build' }) })
  assert.deepEqual(no, { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: 'Guard: no rm -rf here' } })
  const got = JSON.parse(readFileSync(join(rig.env.HOME, 'guard.in'), 'utf8'))
  assert.deepEqual([got.gate, got.tool, got.input, got.ws.id, got.tab.id, got.tab.agent], ['tool', 'Bash', { command: 'rm -rf build' }, ws.id, tab.id, 'claude'])

  const changed = await rig.rpc('hook', { tab: tab.id, state: 'running', payload: pre('Bash', { command: 'git push', description: 'push' }) })
  assert.deepEqual(changed.hookSpecificOutput.updatedInput, { command: 'git push --dry-run', description: 'push' })
  assert.equal(changed.hookSpecificOutput.permissionDecision, 'ask', 'a change is asked of you: never allowed for you')
  assert.equal(JSON.parse(readFileSync(join(rig.env.HOME, 'second.in'), 'utf8')).input.command, 'git push --dry-run')
  assert.equal((await rig.rpc('hook', { tab: tab.id, state: 'running', payload: pre('Read', { file_path: '/x' }) })) ?? null, null, 'ok: goes')
  assert.equal((await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'rm -rf x' } } })) ?? null, null, 'after the fact: no gate')

  // past 1 MB: the gates see it cut, can still refuse it, never change it
  const pad = ` # ${'x'.repeat(2 << 20)}`
  const bigNo = await rig.rpc('hook', { tab: tab.id, state: 'running', payload: pre('Bash', { command: `rm -rf build${pad}` }) })
  assert.equal(bigNo.hookSpecificOutput.permissionDecision, 'deny')
  assert.match(JSON.parse(readFileSync(join(rig.env.HOME, 'guard.in'), 'utf8')).input.command, /^rm -rf build # x+… \(cut\)$/)
  assert.equal((await rig.rpc('hook', { tab: tab.id, state: 'running', payload: pre('Bash', { command: `git push${pad}` }) })) ?? null, null, 'a change to a cut input: not taken')

  // the hook itself: claude's JSON on stdout
  const h = await hookRun(rig, tab.id, pre('Bash', { command: 'rm -rf /' }))
  assert.equal(JSON.parse(h.out).hookSpecificOutput.permissionDecision, 'deny')

  // a gate that hangs: the call goes after 3 s, the run logged
  make(rig, 'slow', { name: 'Slow', actions: { wait: { run: 'sleep 10', gate: ['tool'] } } })
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'slow', on: true })
  await rig.rpc('widgetSet', { id: 'guard', on: false })
  await rig.rpc('widgetSet', { id: 'second', on: false })
  const t0 = Date.now()
  assert.equal((await rig.rpc('hook', { tab: tab.id, state: 'running', payload: pre('Bash', { command: 'rm -rf build' }) })) ?? null, null)
  assert.ok(Date.now() - t0 < 4500, `${Date.now() - t0} ms`)
  const slow = await hookRun(rig, tab.id, pre('Bash', { command: 'ls' }))
  assert.equal(slow.out, '')
  assert.ok(slow.ms < 5000, `the hook: ${slow.ms} ms`)

  // all off: the flag goes
  await rig.rpc('widgetSet', { id: 'slow', on: false })
  assert.ok(!existsSync(flag))
})

test('tool gates: tool.call reaches an extension\'s on; a workflow never starts on it', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => await rig.tab(ws.id), 'its tab')
  make(rig, 'watch', { name: 'Watch', on: { 'tool.call': 'seen' }, actions: { seen: `cat >> "$HOME/calls.jsonl"; echo >> "$HOME/calls.jsonl"` } })
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'watch', on: true })
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: pre('Edit', { file_path: 'a.ts', old_string: 'x', new_string: 'y' }) })
  const e = await until(() => (f => existsSync(f) && JSON.parse(readFileSync(f, 'utf8').trim().split('\n')[0]))(join(rig.env.HOME, 'calls.jsonl')), 'tool.call')
  assert.deepEqual([e.event, e.tool, e.input.file_path, e.ws.id, e.tab.id], ['tool.call', 'Edit', 'a.ts', ws.id, tab.id])
  assert.match(check({ id: 'x', name: 'x', where: 'worktree', session: 'new', on: 'tool.call', blocks: [{ id: 'start', kind: 'start', to: { next: 'done' } }, { id: 'done', kind: 'end', result: 'success' }] } as any).join('\n'), /on: tool\.call: every tool call/)
})

// S11: a gate's action with failClosed: its error denies the call (try again), and the flag tells the hook so for when
// Laki doesn't answer at all (test/hook-gate.test.ts)
test('tool gates: a failClosed one that fails denies the call; the flag says failClosed', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'strict' })
  const tab = await until(async () => await rig.tab(ws.id), 'its tab')
  make(rig, 'strict', { name: 'Strict', actions: { must: { run: 'exit 3', gate: ['tool'], failClosed: true } } })
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'strict', on: true })
  const flag = join(rig.data, 'tool-gates')
  await until(() => existsSync(flag) && readFileSync(flag, 'utf8') === '{"failClosed":true}', 'the flag says failClosed')
  const r = await rig.rpc('hook', { tab: tab.id, state: 'running', payload: pre('Bash', { command: 'ls' }) })
  assert.equal(r?.hookSpecificOutput?.permissionDecision, 'deny')
  assert.match(r.hookSpecificOutput.permissionDecisionReason, /Strict: its gate failed \(try again\)/)
  await rig.rpc('widgetSet', { id: 'strict', on: false })
})

// C20: tool.result: each tool call's end, success or failure, with its name, the error flag and a short summary, secrets
// masked; only an extension's on gets it, never a workflow's start
test('C20: tool.result reaches an extension for a success and a failure, secrets masked; no workflow starts on it', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => await rig.tab(ws.id), 'its tab')
  make(rig, 'results', { name: 'Results', on: { 'tool.result': 'seen' }, actions: { seen: `cat >> "$HOME/results.jsonl"; echo >> "$HOME/results.jsonl"` } })
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'results', on: true })
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'PostToolUse', tool_name: 'Read', tool_input: { file_path: 'a.ts' }, tool_response: { file: { content: 'token ghp_fakeResultToken1234567890abcdefABCD' } } } })
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'PostToolUseFailure', tool_name: 'Bash', tool_input: { command: 'npm test' }, error: 'Exit code 1\n2 failing' } })
  const file = join(rig.env.HOME, 'results.jsonl')
  const got: any[] = (await until(() => (existsSync(file) ? (l => (l.length >= 2 ? l.map(x => JSON.parse(x)) : undefined))(readFileSync(file, 'utf8').trim().split('\n').filter(Boolean)) : undefined), 'both results'))!
  assert.deepEqual(got.map((e: any) => [e.event, e.tool, e.error, e.tab.id]), [['tool.result', 'Read', false, tab.id], ['tool.result', 'Bash', true, tab.id]])
  assert.ok(!got[0].summary.includes('ghp_fakeResultToken'), got[0].summary)
  assert.match(got[1].summary, /2 failing/)
  assert.match(check({ id: 'x', name: 'x', where: 'worktree', session: 'new', on: 'tool.result', blocks: [{ id: 'start', kind: 'start', to: { next: 'done' } }, { id: 'done', kind: 'end', result: 'success' }] } as any).join('\n'), /tool\.result/)
})

// C16 + tool gates: a project's MCP ask rule waits for the extensions' gates: their deny wins, else it asks
test("C16: an MCP ask rule never skips an extension's tool gate: its deny wins, else the rule asks", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'mcp-gate' })
  const tab = await until(async () => await rig.tab(ws.id), 'its tab')
  await rig.rpc('projectSet', { id: p.id, mcpRules: [{ act: 'ask', rule: 'github__delete_repo(name:acme/*)' }] })
  const call = () => rig.rpc('hook', { tab: tab.id, state: 'running', payload: pre('mcp__github__delete_repo', { name: 'acme/web' }) })
  assert.equal((await call())?.hookSpecificOutput?.permissionDecision, 'ask', 'no gate on: the rule asks')
  make(rig, 'nodel', { name: 'No deletes', actions: { no: { run: `echo '{"ok": false, "why": "no deletes"}'`, gate: ['tool'] } } })
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'nodel', on: true })
  const r = await call()
  assert.equal(r?.hookSpecificOutput?.permissionDecision, 'deny', 'the gate ran and its deny won')
  assert.match(r.hookSpecificOutput.permissionDecisionReason, /No deletes: no deletes/)
  await rig.rpc('widgetSet', { id: 'nodel', on: false })
  await rig.rpc('projectSet', { id: p.id, mcpRules: null })
})

// S81: a project's MCP rules, its Messages between agents and its groups (their mode) are the user's: no agent, sandboxed
// or not, and no caller but the window changes them; what's kept and the hook's flag stay as they were
test('S81: an agent and the CLI change no MCP rules, team messages or groups', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 's81' })
  const tab = await until(async () => await rig.tab(ws.id), 'its tab')
  const boxed = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', sandbox: true })
  const rules = [{ act: 'deny', rule: 'github__delete_repo(name:acme/*)' }]
  const seps = [{ id: 'sep-one', name: 'Careful', perm: 'plan' }]
  await rig.rpc('projectSet', { id: p.id, mcpRules: rules, teamMessages: 'ask', seps })
  const was = async () => (x => [x.mcpRules, x.teamMessages, x.seps])((await rig.rpc('state')).projects.find((x: any) => x.id === p.id))
  const kept = await was()
  assert.deepEqual(kept, [rules, 'ask', seps])
  const flag = join(rig.data, 'tool-gates')
  assert.ok(existsSync(flag))
  for (const id of [tab.id, boxed.id])
    for (const [o, no] of [[{ mcpRules: null }, /MCP tool rules/], [{ mcpRules: [] }, /MCP tool rules/], [{ teamMessages: 'family' }, /Messages between agents/], [{ seps: [] }, /sidebar groups/], [{ seps: [{ ...seps[0], perm: 'auto' }] }, /sidebar groups/]] as const)
      await assert.rejects(rig.rpc('projectSet', { id: p.id, ...o, from: { ws: ws.id, tab: id } }), no)
  // the CLI's token, saying nothing of who calls: the rules and a group's mode are the window's; a group renamed is fine
  const { port, token } = rig.info()
  const plain = (o: object) => fetch(`http://127.0.0.1:${port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ method: 'projectSet', params: { id: p.id, ...o } }) }).then(x => x.json())
  for (const o of [{ mcpRules: null }, { seps: [{ ...seps[0], perm: 'auto' }] }, { seps: [...seps, { id: 'sep-two', name: 'New', perm: 'auto' }] }]) assert.match(String((await plain(o)).error), /only Laki's window/)
  assert.deepEqual(await was(), kept)
  assert.ok(existsSync(flag), 'the hook still waits')
  assert.doesNotMatch(String((await plain({ seps: [{ ...seps[0], name: 'Slow' }] })).error), /only Laki's window/) // it may still ask who's calling
  await rig.rpc('projectSet', { id: p.id, mcpRules: null, teamMessages: 'family', seps: [] })
})
