// A351: "isn't done" is said to the bot that asked once for each reason, not on every look or every new ask about the same
// workspace; a new reason or the work picked up again says it anew; kept over a restart; put off with why. In this
// process, no daemon
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import type { Bot, Workspace } from '../src/shared/types.ts'
import { tmp } from './tmp.ts'

const home = tmp({ after: (f?: unknown) => void process.on('exit', f as () => void) } as Parameters<typeof tmp>[0], 'owed')
Object.assign(process.env, { HOME: home, LAKI_HOME: join(home, 'data') }) // core reads them as it loads: never yours
mkdirSync(join(home, 'data'))
const core = await import('../src/daemon/core.ts')
core.load()
const { state } = core
const { botOwes, joinTick } = await import('../src/daemon/bots.ts')
const { botWake } = await import('../src/daemon/botWork.ts')

const events = (id: string): string[] => {
  try {
    return (JSON.parse(readFileSync(join(home, 'data', 'bots', id, 'events.json'), 'utf8')) as { text: string }[]).map(e => e.text)
  } catch {
    return []
  }
}
const lines = () => events('a').filter(x => /isn't done/.test(x))

test('A351: asked again about a workspace it follows no more: one line; archived: one more; followed again and let go: said anew; put off: later', () => {
  const ws = { id: 'w1', name: 'login', project: 'p', kind: 'worktree', path: home, branch: 'x', base: 'main', created: 1, port: 0, fromBot: { id: 'b', name: 'Beta', unfollowed: true } } as unknown as Workspace
  Object.assign(state, { settings: { bots: true, ai: { on: true } }, projects: [{ id: 'p', name: 'shop', path: home }], workspaces: [ws], bots: [{ id: 'a', name: 'Alpha', about: '' }, { id: 'b', name: 'Beta', about: '' }] as Bot[] })
  const b = () => state.bots!.find(x => x.id === 'b')!
  const ask = () => (botOwes('b', { bot: 'a', name: 'Alpha' }, 'w1'), joinTick(Date.now()), joinTick(Date.now()))
  ask()
  assert.equal(lines().length, 1)
  assert.match(lines()[0], /What you asked Beta for \("login"\) isn't done: it follows that workspace no more/)
  assert.equal(b().owes, undefined)
  ws.name = 'login 2' // the same line said again would read otherwise: no twin the queue drops (A352)
  ask()
  assert.equal(lines().length, 1, 'not again')
  assert.equal(b().owes, undefined, 'dropped, not kept for the next look')
  assert.equal(b().owedSaid?.length, 1)
  // over a restart: what was said is in the state
  state.bots = JSON.parse(JSON.stringify(state.bots))
  ask()
  const again = () => lines().length
  const n = again()
  ws.archived = true
  ask()
  assert.equal(again(), n + 1, 'a new reason: said')
  assert.match(lines().at(-1)!, /its workspace was archived/)
  // picked up again: the mark goes, and the next end is said
  delete ws.archived
  delete ws.fromBot!.unfollowed
  ask()
  assert.equal(b().owedSaid?.length, 0)
  assert.equal(b().owes?.length, 1, 'still at work')
  // put off by the one that asked: nothing till then
  assert.throws(() => botWake({ bot: 'a', quiet: 'w1', in: '2h' }), /why it can wait/)
  botWake({ bot: 'a', quiet: 'w1', in: '2h', note: 'the owner is away' })
  ws.fromBot!.unfollowed = true
  const was = again()
  joinTick(Date.now())
  assert.equal(again(), was)
  assert.equal(b().owes?.length, 1, 'kept till then')
  state.bots!.find(x => x.id === 'a')!.owedQuiet![0].until = 1
  joinTick(Date.now())
  assert.equal(b().owes, undefined)
  assert.equal(b().owedSaid?.length, 1)
})
