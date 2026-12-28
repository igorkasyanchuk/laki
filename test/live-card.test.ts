import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LIVE0, liveNext, type LiveState } from '../src/renderer/src/liveCard.ts'

const run = (s: LiveState, ...e: Parameters<typeof liveNext>[1][]) => e.reduce(liveNext, s)

test("U310: a card a step opened folds once it's quiet; one you opened stays, whatever comes; hidden till its next step", () => {
  assert.equal(run(LIVE0, 'frame').open, 'auto')
  assert.equal(run(LIVE0, 'frame', 'quiet').open, false)
  assert.equal(run(LIVE0, 'frame', 'quiet', 'open', 'quiet').open, 'you', 'opened from the pill a minute later: it stays')
  assert.deepEqual(run(LIVE0, 'open', { at: 7 }, 'frame', 'quiet'), { open: 'you', gone: false, at: 7 }, 'a new step never shuts or moves what you look at')
  assert.equal(run(LIVE0, 'frame', { at: 7 }, 'quiet').open, 'you', 'a step looked back at makes it yours')
  assert.deepEqual(run(LIVE0, 'open', 'fold', 'frame', 'quiet').open, false)
  assert.deepEqual(run(LIVE0, 'open', 'hide'), { open: false, gone: true, at: null })
  assert.deepEqual(run(LIVE0, 'open', 'hide', 'frame'), { open: 'auto', gone: false, at: null })
})
