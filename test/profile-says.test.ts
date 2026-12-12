import assert from 'node:assert/strict'
import { test } from 'node:test'
import { profileBadges } from '../src/shared/profileSays.ts'
import type { Preset } from '../src/shared/types.ts'

const words = (p: Preset, acct?: string) => profileBadges(p, acct).map(b => `${b.kind}:${b.text}${b.tone ? `!${b.tone}` : ''}`)

// U27: a profile's row in Settings says what it is, never what its env or flags hold
test('profileBadges: unset fields, each mode, bypass by its flags, a command, an account, nothing of env or args', () => {
  assert.deepEqual(words({ name: 'claude', agent: 'claude' }), ['perm:asks first'])
  assert.deepEqual(words({ name: 'x', agent: 'opencode' }), []) // no modes of Laki's: none said
  assert.deepEqual(words({ name: 'o', agent: 'claude', model: 'opus', effort: 'high', perm: 'auto', fast: true, sandbox: true }), ['model:opus', 'effort:high effort', 'perm:auto mode', 'fast:fast', 'sandbox:sandbox'])
  assert.deepEqual(words({ name: 'p', agent: 'claude', perm: 'plan' }), ['perm:plan mode!info'])
  assert.deepEqual(words({ name: 'e', agent: 'claude', perm: 'acceptEdits' }), ['perm:accept edits'])
  assert.deepEqual(words({ name: 'r', agent: 'codex', perm: 'plan' }), ['perm:read only!info'])
  assert.deepEqual(words({ name: 'y', agent: 'claude', perm: 'bypassPermissions' }), ['perm:bypass permissions!bad'])
  assert.deepEqual(words({ name: 'y', agent: 'codex', perm: 'bypassPermissions', off: true }), ['perm:bypass permissions!bad']) // off: still marked
  assert.deepEqual(words({ name: 'f', agent: 'claude', args: '--dangerously-skip-permissions' }), ['perm:bypass permissions!bad'])
  assert.deepEqual(words({ name: 'f', agent: 'codex', args: '--yolo', perm: 'plan' }), ['perm:bypass permissions!bad']) // its flags win over the mode
  assert.deepEqual(words({ name: 'f', agent: 'claude', args: '--permission-mode plan', perm: 'auto' }), ['perm:its flags'])
  assert.deepEqual(words({ name: 'w', agent: 'claude', account: 'a1b2' }, 'Work'), ['perm:asks first', 'account:Work'])
  assert.deepEqual(words({ name: 'w', agent: 'gemini', wrap: 'macos' }), ['perm:asks first', 'wrap:wrapper sandbox'])
  assert.deepEqual(words({ name: 'aider', agent: 'command', cmd: 'OPENAI_API_KEY=sk-fake-secret /opt/bin/aider --api-key fake-secret --model sonnet' }), ['cmd:aider'])
  assert.deepEqual(words({ name: 'acp', agent: 'command', cmd: '"agy" acp', acp: true }), ['cmd:agy', 'acp:ACP'])
  assert.deepEqual(words({ name: 'none', agent: 'command' }), [])
  // env and flags hold secrets: none of their text in any badge
  const all = profileBadges({ name: 's', agent: 'claude', model: 'opus', args: '--settings fake-secret-args', env: { ANTHROPIC_API_KEY: 'fake-secret-env' }, cmd: 'fake-secret-cmd' }).map(b => b.text).join(' ')
  assert.ok(!/fake-secret/.test(all), all)
})
