// U2: the scope Review and Changes open on (text.ts prFirst, Diff.tsx useScope): a linked PR's diff from GitHub when the
// worktree has nothing the PR hasn't; its Branch while it has (uncommitted files, commits past the PR's head), as Ship
// pushes it; a pick of yours wins either way. No daemon: test:fast
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prFirst } from '../src/renderer/src/text.ts'

test('review scope: a linked PR opens on its diff when clean, on Branch with local work; your pick wins', () => {
  assert.equal(prFirst(true, null, true), true, 'linked, clean: the PR')
  assert.equal(prFirst(true, null, true, false), true)
  assert.equal(prFirst(true, null, true, true), false, 'linked, dirty or ahead: Branch')
  assert.equal(prFirst(true, null, false, false), false, 'its own PR, not linked: Branch')
  assert.equal(prFirst(true, true, true, true), true, 'you picked the PR: kept')
  assert.equal(prFirst(true, false, true, false), false, 'you picked Branch: kept')
  assert.equal(prFirst(false, true, true, false), false, 'no PR (a GitLab one): never')
})
