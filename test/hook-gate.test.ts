// S11: laki hook's tool gate with Laki not answering (no daemon here: test:fast): it lets the call go by default, and
// denies it, try again, when the tool-gates file says {"failClosed":true}; it never fails (exit 0) or hangs
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const hook = (home: string) =>
  new Promise<{ out: string; code: number | null; ms: number }>(done => {
    const t0 = Date.now()
    const p = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', fileURLToPath(new URL('../src/cli/hook.ts', import.meta.url)), 'hook', 'running'], { env: { PATH: process.env.PATH, HOME: home, LAKI_HOME: home, LAKI_TAB: 't1' } })
    let out = ''
    p.stdout.on('data', d => (out += d))
    p.on('exit', code => done({ out, code, ms: Date.now() - t0 }))
    p.stdin.end(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'ls' } }))
  })

test("laki hook: a tool gate with no Laki to answer: goes by default, a fail-closed one's denies; exit 0 either way", async t => {
  const home = mkdtempSync(join(tmpdir(), 'laki-hookgate-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  for (const body of ['', '{}']) {
    writeFileSync(join(home, 'tool-gates'), body)
    const r = await hook(home)
    assert.deepEqual([r.out, r.code], ['', 0], `fail-open with ${JSON.stringify(body)}`)
  }
  writeFileSync(join(home, 'tool-gates'), '{"failClosed":true}')
  const r = await hook(home)
  assert.equal(r.code, 0)
  assert.ok(r.ms < 3600 + 1500, `${r.ms} ms`)
  const j = JSON.parse(r.out)
  assert.equal(j.hookSpecificOutput.hookEventName, 'PreToolUse')
  assert.equal(j.hookSpecificOutput.permissionDecision, 'deny')
  assert.match(j.hookSpecificOutput.permissionDecisionReason, /didn't answer: try again once Laki is back/)
})
