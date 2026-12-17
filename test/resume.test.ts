// shared/resume.ts: a tab's resume command in a plain terminal
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resumeCmd } from '../src/shared/resume.ts'

test("each agent's resume command; an added account's folder in front; none without a chat, for an agent with no resume, or for an ID that isn't one", () => {
  const id = '3f2a1c9e-0000-4000-8000-000000000001'
  assert.deepEqual(['claude', 'codex', 'gemini', 'grok', 'opencode', 'pi'].map(preset => resumeCmd({ preset, resumeId: id } as never)), [`claude --resume ${id}`, `codex resume ${id}`, `agy --conversation=${id}`, `grok --resume ${id}`, `opencode --session ${id}`, `pi --session ${id}`])
  assert.equal(resumeCmd({ preset: 'claude', resumeId: id }, "/Users/me/it's mine"), `CLAUDE_CONFIG_DIR='/Users/me/it'\\''s mine' claude --resume ${id}`)
  assert.equal(resumeCmd({ preset: 'codex', resumeId: id }, '/a/b'), `CODEX_HOME=/a/b codex resume ${id}`)
  assert.equal(resumeCmd({ preset: 'claude' }), undefined)
  assert.equal(resumeCmd({ preset: 'acp', resumeId: id }), undefined)
  assert.equal(resumeCmd({ preset: 'constructor', resumeId: id }), undefined)
  for (const bad of ['--dangerously-skip-permissions', 'x; rm -rf ~', 'a b', '$(id)', '']) assert.equal(resumeCmd({ preset: 'claude', resumeId: bad }), undefined, bad)
})
