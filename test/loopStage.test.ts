// the loop rail's stages (shared/loopStage.ts): each transition from what the view has
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type LoopIn, loopStages } from '../src/shared/loopStage.ts'

const states = (w: LoopIn) => Object.fromEntries(loopStages(w).map(s => [s.id, s.state]))

test('loopStages: a new workspace waits at every stage; its agent working is the active one', () => {
  assert.deepEqual(states({ agents: ['idle'] }), { agent: 'pending', check: 'pending', review: 'pending', ship: 'pending', pr: 'pending' })
  assert.deepEqual(states({ agents: [] }), { agent: 'pending', check: 'pending', review: 'pending', ship: 'pending', pr: 'pending' })
  assert.deepEqual(states({ agents: ['running'], stat: { files: 2, dirty: 2 } }), { agent: 'active', check: 'pending', review: 'pending', ship: 'pending', pr: 'pending' })
})

test('loopStages: an agent that asks is a warn, ahead of a running one', () => {
  const s = loopStages({ agents: ['running', 'waiting'], stat: { files: 1, dirty: 1 } })
  assert.equal(s[0].state, 'warn')
  assert.match(s[0].tip, /asks you/)
})

test('loopStages: the Done check checking, failed, over, with notes and passed', () => {
  const at = (check: LoopIn['check']) => states({ agents: ['idle'], stat: { files: 1, dirty: 1 }, check }).check
  assert.equal(at({ status: 'checking', tries: 1 }), 'active')
  assert.equal(at({ status: 'failed', tries: 1 }), 'warn')
  assert.equal(at({ status: 'over', tries: 3 }), 'warn')
  assert.equal(at({ status: 'passed', tries: 1, review: { agent: 'codex', state: 'note', note: 'x' } }), 'warn')
  assert.equal(at({ status: 'passed', tries: 1 }), 'done')
  assert.match(loopStages({ agents: [], check: { status: 'failed', tries: 2 } })[1].tip, /try 2 of 3/)
})

test('loopStages: changes and an idle agent are ready to review and to ship; reviewed is done', () => {
  assert.deepEqual(states({ agents: ['idle'], stat: { files: 3, dirty: 3 }, check: { status: 'passed', tries: 1 } }), { agent: 'done', check: 'done', review: 'active', ship: 'active', pr: 'pending' })
  assert.equal(states({ agents: ['idle'], stat: { files: 3, dirty: 3 }, reviewed: { at: 1 } }).review, 'done')
  assert.match(loopStages({ agents: ['idle'], stat: { files: 1, dirty: 1 } })[2].tip, /Ready to review: 1 file$/)
})

test('loopStages: a PR open, its checks running, failing, in conflict; changes not on it yet', () => {
  const pr = { number: 7, state: 'OPEN', checks: 'pending' as const }
  assert.deepEqual(states({ agents: ['idle'], stat: { files: 2, dirty: 0, ahead: 0 }, pr }), { agent: 'done', check: 'pending', review: 'active', ship: 'done', pr: 'active' })
  assert.equal(states({ agents: ['idle'], pr: { ...pr, checks: 'fail' } }).pr, 'warn')
  assert.equal(states({ agents: ['idle'], pr: { ...pr, checks: 'pass', conflict: true } }).pr, 'warn')
  assert.equal(states({ agents: ['idle'], stat: { files: 2, dirty: 1 }, pr }).ship, 'active')
  assert.equal(states({ agents: ['idle'], pr: { ...pr, review: 'APPROVED' } }).review, 'done')
  assert.equal(states({ agents: ['idle'], pr: { ...pr, review: 'CHANGES_REQUESTED' } }).review, 'warn')
  assert.match(loopStages({ agents: [], pr: { ...pr, checks: '', draft: true } })[4].tip, /PR #7 open \(draft\)/)
})

test('loopStages: merged is the whole loop done, but for a stage that still needs you; closed is a warn', () => {
  assert.deepEqual(states({ agents: ['exited'], pr: { number: 7, state: 'MERGED', checks: 'pass' } }), { agent: 'done', check: 'done', review: 'done', ship: 'done', pr: 'done' })
  assert.equal(states({ agents: ['idle'], check: { status: 'over', tries: 3 }, pr: { number: 7, state: 'MERGED', checks: 'pass' } }).check, 'warn')
  assert.equal(states({ agents: ['idle'], pr: { number: 7, state: 'CLOSED', checks: '' } }).pr, 'warn')
})
