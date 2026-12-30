// A352: a bot's queue of events (bots.ts evAdd) holds no twins: the same words about the same workspace take the earlier
// one's place, with the waits it ended; one already going out stays. In this process, no daemon
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import type { Bot } from '../src/shared/types.ts'
import { tmp } from './tmp.ts'

const home = tmp({ after: (f?: unknown) => void process.on('exit', f as () => void) } as Parameters<typeof tmp>[0], 'queue')
Object.assign(process.env, { HOME: home, LAKI_HOME: join(home, 'data') }) // core reads them as it loads: never yours
mkdirSync(join(home, 'data'))
const core = await import('../src/daemon/core.ts')
core.load()
const { evAdd } = await import('../src/daemon/bots.ts')
type Kept = { ws: string; text: string; follow?: string[]; cut?: number }
const kept = () => JSON.parse(readFileSync(join(home, 'data', 'bots', 'a', 'events.json'), 'utf8')) as Kept[]

test('A352: ten equal events are one, its waits all in it; another text, workspace or thread stays; the cut line counts what was cut', () => {
  core.state.bots = [{ id: 'a', name: 'Alpha', about: '' }] as Bot[]
  for (let i = 0; i < 10; i++) evAdd('a', { ws: 'w1', text: '- idle', follow: [`f${i % 3}`] })
  assert.deepEqual(kept().map(e => [e.ws, e.text, e.follow]), [['w1', '- idle', ['f0', 'f1', 'f2']]])
  evAdd('a', { ws: 'w2', text: '- idle' })
  evAdd('a', { ws: 'w1', text: '- done' })
  evAdd('a', { ws: 'w1', text: '- idle', thread: 't1' })
  assert.equal(kept().length, 4)
  evAdd('a', { ws: 'w1', text: '- idle' })
  assert.deepEqual(kept().map(e => e.text), ['- idle', '- done', '- idle', '- idle'], 'the newer one at the end')
  assert.deepEqual(kept().at(-1)!.follow, ['f0', 'f1', 'f2'])
  // past the queue's length: the cut line counts events, not the twins that were replaced
  for (let i = 0; i < 200; i++) evAdd('a', { ws: 'w9', text: `- step ${i}` }), evAdd('a', { ws: 'w9', text: `- step ${i}` })
  const l = kept()
  assert.equal(l[0].cut, 204 - (l.length - 1))
  // one on its way out isn't touched: the same words after it are news
  const e = evAdd('a', { ws: 'w3', text: '- red' })
  e.out = true
  evAdd('a', { ws: 'w3', text: '- red' })
  assert.equal(kept().filter(x => x.ws === 'w3').length, 2)
})
