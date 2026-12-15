import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blocksToMarkdown, diagramToText, normalizeDiagram, restoreBlocks } from '../src/renderer/src/specmd.ts'
import { doneOf, nodeState, specMentions, stepsOf } from '../src/renderer/src/nodeState.ts'

test('V21 normalizeDiagram keeps a good ref (laki://, a PR URL, a step) and drops a bad one; the text says it', () => {
  const d = normalizeDiagram({ kind: 'roadmap', nodes: [
    { id: 'a', shape: 'item', label: 'Cart', ref: 'laki://ws/cart' },
    { id: 'b', shape: 'item', label: 'PR', ref: 'https://github.com/acme/shop/pull/57' },
    { id: 'c', shape: 'item', label: 'Docs', ref: 'step: write the docs' },
    { id: 'd', shape: 'item', label: 'Bad', ref: 'javascript:alert(1)' },
    { id: 'e', shape: 'item', label: 'Web', ref: 'https://example.com/' },
    { id: 'f', shape: 'item', label: 'Long', ref: `laki://ws/${'x'.repeat(600)}` },
  ], edges: [] })!
  assert.deepEqual(d.nodes.map(n => n.ref), ['laki://ws/cart', 'https://github.com/acme/shop/pull/57', 'step: write the docs', undefined, undefined, undefined])
  assert.match(diagramToText(d), /- \[item\] Cart \(links to laki:\/\/ws\/cart\)/)
})

test('V21 nodeState: a working workspace, a merged PR, a ticked step; something gone: none', () => {
  const view = {
    workspaces: [{ id: 'cart' }, { id: 'dark', pr: { number: 57, url: 'https://github.com/acme/shop/pull/57', state: 'MERGED', checks: 'pass' } }, { id: 'old', archived: true }],
    tabs: [{ workspace: 'cart', kind: 'agent', status: 'running' }],
  }
  const steps = stepsOf('# Spec\n\n- [x] Write the docs\n- [ ] Ship it\n')
  assert.deepEqual(steps, [{ text: 'Write the docs', done: true }, { text: 'Ship it', done: false }])
  assert.deepEqual(nodeState('laki://ws/cart', view), { mark: 'working', words: 'working' })
  assert.deepEqual(nodeState('https://github.com/acme/shop/pull/57', view), { mark: 'merged', words: '#57 merged' })
  assert.deepEqual(nodeState('laki://ws/dark', view)?.mark, 'merged')
  assert.deepEqual(nodeState('step: write  the docs', view, steps), { mark: 'done', words: 'done' })
  assert.deepEqual(nodeState('step: Ship it', view, steps)?.mark, 'open')
  assert.equal(nodeState('laki://ws/gone', view), undefined)
  assert.equal(nodeState('https://github.com/acme/shop/pull/1', view), undefined)
  assert.equal(nodeState('step: not there', view, steps), undefined)
  assert.equal(doneOf([{ ref: 'laki://ws/cart' }, { ref: 'step: Write the docs' }, {}], r => nodeState(r, view, steps)), '1 of 2 done')
  assert.equal(doneOf([{}], r => nodeState(r, view, steps)), undefined)
})

test('V23 nodeState: a merged PR whose agent is still at it is not done: it waits, failed or works; archived comes first', () => {
  const at = (tab?: object, archived = false) => nodeState('laki://ws/w', { workspaces: [{ id: 'w', archived, pr: { number: 7, url: 'u', state: 'MERGED', checks: 'pass' } }], tabs: [{ workspace: 'w', kind: 'agent', status: 'idle' }, ...(tab ? [{ workspace: 'w', kind: 'agent', ...tab }] : [])] })
  const done = (s: ReturnType<typeof at>) => doneOf([{ ref: 'x' }], () => s)
  assert.deepEqual([at(), done(at())], [{ mark: 'merged', words: '#7 merged' }, '1 of 1 done'])
  for (const [tab, mark, words] of [[{ status: 'waiting' }, 'asks', 'asks you'], [{ status: 'idle', failed: 'x' }, 'failed', 'failed'], [{ status: 'running' }, 'working', 'working']] as const)
    assert.deepEqual([at(tab), done(at(tab))], [{ mark, words: `#7 merged · ${words}` }, '0 of 1 done'])
  assert.deepEqual(at({ status: 'waiting' }, true), { mark: 'done', words: 'archived' })
})

test('U25 an @ mention: README.md carries [@name](laki://ws/<id>), and parsed back it stays that link', () => {
  const t = (text: string) => [{ type: 'text', text, styles: {} }]
  const old = [{ id: 'p', type: 'paragraph', content: [...t('Fix it in '), { type: 'link', href: 'laki://ws/w%201', content: t('@cart fix') }, ...t(' first')] }]
  const md = blocksToMarkdown(old as never)
  assert.match(md, /Fix it in \[@cart fix\]\(laki:\/\/ws\/w%201\) first/)
  // as the editor parses that line (SpecEditor's links keep laki://): the same block, so the old one itself comes back
  const parsed = [{ type: 'paragraph', content: [...t('Fix it in '), { type: 'link', href: 'laki://ws/w%201', content: t('@cart fix') }, ...t(' first')] }]
  const back = restoreBlocks(parsed as never, old as never)
  assert.equal((back[0] as { id?: string }).id, 'p')
  assert.equal(blocksToMarkdown(back), md)
})

test('U25 specMentions: live workspaces, their PRs, bots only with Bots on', () => {
  const view = {
    workspaces: [
      { id: 'w 1', name: 'cart', pr: { number: 42, url: 'https://github.com/a/b/pull/42', state: 'OPEN', checks: 'pass' } },
      { id: 'w2', archived: true },
    ],
    tabs: [],
    bots: [{ id: 'b1', name: 'Scout' }],
  }
  assert.deepEqual(specMentions(view), [
    { group: 'Workspaces', name: 'cart', href: 'laki://ws/w%201' },
    { group: 'PRs', name: '#42', href: 'https://github.com/a/b/pull/42', sub: 'cart' },
  ])
  assert.deepEqual(specMentions(view, true).at(-1), { group: 'Bots', name: 'Scout', href: 'laki://bots/b1' })
})
