// U73: the Bots list's and the Workflows index's quick filter (renderer listFilter.ts): words in a name, group, project
// or state, any case; nothing typed keeps all; the arrows' pick stays inside the matches
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { listMatch, matchWords, stepIn } from '../src/renderer/src/listFilter.ts'

const bots = [
  { name: 'Release lead', group: 'Release', state: 'working', projects: ['shop'] },
  { name: 'Reviewer', group: 'Release', state: 'asks needs you', projects: ['blog'] },
  { name: 'Docs bot', group: undefined, state: 'idle', off: true, projects: [] as string[] },
]
const words = (b: (typeof bots)[number]) => [b.name, b.group, b.state, b.off && 'off', ...b.projects]

test('U73: the matcher finds by name, group, project and state, every word, any case; nothing typed: all', () => {
  assert.deepEqual(listMatch(bots, '', words), bots)
  assert.deepEqual(listMatch(bots, '   ', words), bots)
  assert.deepEqual(listMatch(bots, 'REVIEW', words).map(b => b.name), ['Reviewer'], 'by name')
  assert.deepEqual(listMatch(bots, 'release', words).map(b => b.name), ['Release lead', 'Reviewer'], 'by group')
  assert.deepEqual(listMatch(bots, 'asks', words).map(b => b.name), ['Reviewer'], 'by state')
  assert.deepEqual(listMatch(bots, 'working', words).map(b => b.name), ['Release lead'])
  assert.deepEqual(listMatch(bots, 'off', words).map(b => b.name), ['Docs bot'])
  assert.deepEqual(listMatch(bots, 'shop', words).map(b => b.name), ['Release lead'], 'by project')
  assert.deepEqual(listMatch(bots, 'release asks', words).map(b => b.name), ['Reviewer'], 'every word')
  assert.equal(matchWords('x', [undefined, false, null, '']), false)
})

test('U73: the arrows stay inside the matches; none: -1', () => {
  assert.equal(stepIn(-1, 3, 'ArrowDown'), 0)
  assert.equal(stepIn(0, 3, 'ArrowDown'), 1)
  assert.equal(stepIn(2, 3, 'ArrowDown'), 2, 'the last stays')
  assert.equal(stepIn(0, 3, 'ArrowUp'), 0, 'the first stays')
  assert.equal(stepIn(2, 3, 'ArrowUp'), 1)
  assert.equal(stepIn(1, 0, 'ArrowDown'), -1)
  const bot = readFileSync(new URL('../src/renderer/src/Bots.tsx', import.meta.url), 'utf8')
  const wf = readFileSync(new URL('../src/renderer/src/Workflows.tsx', import.meta.url), 'utf8')
  assert.match(bot, /aria-label="Filter bots: name, group, project or state"/)
  assert.match(wf, /aria-label="Filter workflows: name, group, project or state"/)
  assert.doesNotMatch(readFileSync(new URL('../src/renderer/src/styles.css', import.meta.url), 'utf8'), /\.list-filter/, 'its CSS in the lazy pages')
})
