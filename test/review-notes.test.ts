// F47: an agent's notes on its own diff's lines (laki_review_note, daemon/reviewNotes.ts): its own workspace only, read
// by the Review tab with stale once its lines change, Got it hides one
import assert from 'node:assert/strict'
import { statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { forAgent, suggestionFor } from '../src/renderer/src/suggest.ts'
import { forGitHub } from '../src/shared/reviewNotes.ts'
import { fresh, until } from './helpers.ts'

test("review notes: an agent's note on line 42 of its own workspace is listed; an edit there makes it stale; another workspace's agent is refused; Got it hides it", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'notes' })
  const other = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'other' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  const otab = await until(() => rig.tab(other.id), 'the other agent')
  const lines = Array.from({ length: 60 }, (_, i) => `line ${i + 1}`)
  writeFileSync(join(ws.path, 'app.js'), lines.join('\n'))
  const r = await rig.rpc('reviewNote', { from: { ws: ws.id, tab: tab.id }, path: 'app.js', line: 42, text: 'Kept the old check: the API still sends nulls here.', kind: 'risk' })
  assert.equal(r.ok, true)
  assert.equal(statSync(join(rig.data, 'agent-notes', `${ws.id}.json`)).mode & 0o777, 0o600)
  let { notes } = await rig.rpc('reviewAgentNotes', { ws: ws.id })
  assert.deepEqual(notes.map((n: any) => [n.path, n.line, n.kind, n.agent, n.stale]), [['app.js', 42, 'risk', tab.name, undefined]])
  // refused: not from an agent, another workspace's agent (its own files only), no such line, a path outside
  await assert.rejects(rig.rpc('reviewNote', { path: 'app.js', line: 42, text: 'x' }), /only an agent adds a review note/)
  await assert.rejects(rig.rpc('reviewNote', { from: { ws: other.id, tab: otab.id }, path: join(ws.path, 'app.js'), line: 42, text: 'x' }), /a file in your workspace/)
  await assert.rejects(rig.rpc('reviewNote', { from: { ws: ws.id, tab: tab.id }, path: 'app.js', line: 400, text: 'x' }), /no such line/)
  await assert.rejects(rig.rpc('reviewNote', { from: { ws: ws.id, tab: tab.id }, path: '../escape.js', line: 1, text: 'x' }), /a file in your workspace/)
  assert.equal((await rig.rpc('reviewAgentNotes', { ws: other.id })).notes.length, 0, "the other's has none")
  // S68: another workspace's agent reads none of them; Recording mode's hidden one is none to it; its own and you: any
  await assert.rejects(rig.rpc('reviewAgentNotes', { ws: ws.id, from: { ws: other.id, tab: otab.id } }), /its own workspace's files, diffs and turns only/)
  assert.equal((await rig.rpc('reviewAgentNotes', { ws: ws.id, from: { ws: ws.id, tab: tab.id } })).notes.length, 1, 'its own agent')
  await rig.rpc('wsSet', { id: ws.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  await assert.rejects(rig.rpc('reviewAgentNotes', { ws: ws.id, from: { ws: other.id, tab: otab.id } }), new RegExp(`^Error: no workspace ${ws.id}$`))
  assert.equal((await rig.rpc('reviewAgentNotes', { ws: ws.id })).notes.length, 1, 'the window: any')
  assert.equal((await rig.rpc('reviewAgentNotes', { ws: ws.id, from: { ws: ws.id, tab: tab.id } })).notes.length, 1, 'its own, hidden or not')
  await rig.rpc('settingsSet', { recording: false })
  // the lines around it edited: stale
  lines[41] = 'line 42, changed'
  writeFileSync(join(ws.path, 'app.js'), lines.join('\n'))
  ;({ notes } = await rig.rpc('reviewAgentNotes', { ws: ws.id }))
  assert.equal(notes[0].stale, true)
  // Got it: gone from the list; never an agent's to dismiss
  const { AGENT_NO } = await import('../src/daemon/gates.ts')
  assert.ok(Object.hasOwn(AGENT_NO, 'reviewNoteHide'))
  await rig.rpc('reviewNoteHide', { ws: ws.id, id: notes[0].id })
  assert.equal((await rig.rpc('reviewAgentNotes', { ws: ws.id })).notes.length, 0)
  // 50 at most a workspace, the newest kept
  for (let i = 1; i <= 52; i++) await rig.rpc('reviewNote', { from: { ws: ws.id, tab: tab.id }, path: 'app.js', line: (i % 60) + 1, text: `note ${i}` })
  ;({ notes } = await rig.rpc('reviewAgentNotes', { ws: ws.id }))
  assert.equal(notes.length, 50)
  assert.equal(notes.at(-1).text, 'note 52')
})

// U81: the agents' notes grouped once (shared/reviewNotes.ts agentNotesBy): by line for the diff's rows, a count per file
// for the list (not stale ones), a risk or a question said
test('agentNotesBy: by path:line, per file the not stale ones, a risk or a question among them', async () => {
  const { agentNotesBy } = await import('../src/shared/reviewNotes.ts')
  const n = (path: string, line: number, kind: 'why' | 'risk' | 'question', stale?: true) => ({ id: `${path}${line}${kind}`, path, line, text: 'x', kind, hash: 'h', at: 1, ...(stale && { stale }) })
  const g = agentNotesBy([n('a.ts', 3, 'why'), n('a.ts', 3, 'question'), n('a.ts', 9, 'why', true), n('b.ts', 1, 'risk'), n('c.ts', 2, 'why', true)])
  assert.equal(g.at.get('a.ts:3')?.length, 2)
  assert.equal(g.at.get('a.ts:9')?.length, 1, 'a stale one still under its line (folded there)')
  assert.deepEqual(g.files.get('a.ts'), { n: 2, risk: false, question: true })
  assert.deepEqual(g.files.get('b.ts'), { n: 1, risk: true, question: false })
  assert.equal(g.files.get('c.ts'), undefined, 'only stale: no count')
  assert.equal(g.n, 3)
})

test("F265: a comment with a suggestion, in an agent's words: the lines and the code; GitHub's as written; one without: as it was", () => {
  const at = { path: 'src/a.ts', line: 14, side: 'RIGHT' as const }
  const body = `Shorter:\n\n${suggestionFor(['const a = 1', 'const b = 2'])}`
  assert.equal(forAgent({ ...at, startLine: 12, body }), 'Shorter:\n\nReplace lines 12-14 of src/a.ts with:\n```\nconst a = 1\nconst b = 2\n```')
  assert.equal(forAgent({ ...at, body: suggestionFor(['x']) }), 'Replace line 14 of src/a.ts with:\n```\nx\n```')
  assert.equal(forAgent({ ...at, startLine: 12, body: suggestionFor([]) }), 'Delete lines 12-14 of src/a.ts.')
  assert.equal(forGitHub(body), body)
  assert.equal(forAgent({ ...at, body: 'Why?\n```ts\nx\n```' }), 'Why?\n```ts\nx\n```')
  assert.equal(forAgent({ ...at, side: 'LEFT', body }), body)
})
