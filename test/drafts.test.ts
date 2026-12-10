// The Reader's unsent text (renderer/drafts.ts): New session and Trim and fork carry it to the new tab, the old one's
// emptied (here and in the daemon); a new tab with a draft of its own keeps it, and nothing moves
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { carryDraft, drafts, keepDraft } from '../src/renderer/src/drafts.ts'

test('carryDraft: text and its attached paths move to the new tab once; an existing draft there is kept', async () => {
  const saved: [string, string | undefined][] = []
  const save = async (tab: string, text?: string) => void saved.push([tab, text])
  const heard: string[] = []
  const bus = new EventTarget() // the window's, as the renderer has it
  Object.assign(globalThis, { addEventListener: bus.addEventListener.bind(bus), dispatchEvent: bus.dispatchEvent.bind(bus) })
  addEventListener('laki-draft-carried', e => heard.push((e as CustomEvent<{ from: string }>).detail.from))
  const text = 'fix the login [pasted text, 40 lines: /tmp/laki/p1.txt] /tmp/laki/shot.png'
  keepDraft('old', text, save) // its save due in a moment: carried, it never goes
  assert.equal(carryDraft('old', 'new', save), true)
  assert.equal(drafts.get('new'), text, 'text and attachments together')
  assert.equal(drafts.has('old'), false)
  await Promise.resolve()
  assert.deepEqual(saved, [['old', ''], ['new', text]], "the daemon's too: the old cleared")
  assert.deepEqual(heard, ['old'], "the old tab's box empties")
  await new Promise(r => setTimeout(r, 700))
  assert.equal(saved.length, 2, "the old tab's due save dropped")
  // a new tab with its own draft: kept, nothing moves
  keepDraft('a', 'mine', save)
  keepDraft('b', 'theirs', save)
  assert.equal(carryDraft('a', 'b', save), false)
  assert.deepEqual([drafts.get('a'), drafts.get('b')], ['mine', 'theirs'])
  // nothing typed: nothing to carry
  assert.equal(carryDraft('none', 'c', save), false)
  assert.equal(drafts.has('c'), false)
})
