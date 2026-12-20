// U79: a tab's tooltip names its plan (TabBar.tsx tabTip's line, shared/todos.ts planTip): how many done, then the step
// under way, else the first to do
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { planTip, type TabPlan } from '../src/shared/todos.ts'

test('planTip: k/n done and the first open step', () => {
  const p = (states: TabPlan['items'][number]['state'][]): TabPlan => ({ items: states.map((state, i) => ({ text: `step ${i + 1}`, state })) }) as TabPlan
  assert.equal(planTip(p(['done', 'now', 'todo'])), 'Plan: 1/3 done · step 2')
  assert.equal(planTip(p(['done', 'skip', 'todo'])), 'Plan: 1/3 done · step 3', 'none under way: the first to do')
  assert.equal(planTip(p(['done', 'done'])), 'Plan: 2/2 done', 'all done: no step')
})
