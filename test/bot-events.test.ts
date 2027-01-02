// R391: a bot's queue of events past EVENTS_MAX: what it drops and what it never does. In this process, no daemon
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import type { Bot, Tab, Workspace } from '../src/shared/types.ts'
import { tmp } from './tmp.ts'

const home = tmp({ after: (f?: unknown) => void process.on('exit', f as () => void) } as Parameters<typeof tmp>[0], 'events')
Object.assign(process.env, { HOME: home, LAKI_HOME: join(home, 'data') }) // core reads them as it loads: never yours
mkdirSync(join(home, 'data'))
const core = await import('../src/daemon/core.ts')
core.load()
const { state } = core
const { evAdd, joinTick } = await import('../src/daemon/bots.ts')

type Ev = { text: string; hold?: string; cut?: number; lost?: number; follow?: string[] }
const queue = (): Ev[] => JSON.parse(readFileSync(join(home, 'data', 'bots', 'b', 'events.json'), 'utf8'))

test('R391: a join’s held results stay past 25 other events, their waits too; the rest are cut and counted; held ones have a limit of their own', () => {
  const ws = { id: 'w', name: 'noise', project: 'p', kind: 'worktree', path: home, branch: 'x', base: 'main', created: 1, port: 0 } as unknown as Workspace
  const waits = ['f1', 'f2', 'f3'].map(id => ({ id, bot: 'b', name: 'Lead', state: 'told' as const, at: 1 }))
  Object.assign(state, {
    settings: { bots: true, botsPaused: true }, projects: [{ id: 'p', name: 'shop', path: home }], workspaces: [ws],
    tabs: [{ id: 't', workspace: 'w', name: 'claude', kind: 'agent', preset: 'claude', follows: waits }] as unknown as Tab[],
    bots: [{ id: 'b', name: 'Lead', about: '', joins: [{ id: 'j1', at: 1, by: 2, tabs: [], done: [] }] }] as unknown as Bot[],
  })
  const follows = () => state.tabs[0].follows?.map(f => f.id) ?? []
  evAdd('b', { ws: 'w', hold: 'j1', to: '', text: '- part 1 is in', follow: ['f1'] })
  evAdd('b', { ws: 'w', hold: 'j1', to: '', text: '- part 2 is in', follow: ['f2'] })
  evAdd('b', { ws: 'w', text: '- news 0', follow: ['f3'] })
  for (let i = 1; i < 25; i++) evAdd('b', { ws: 'w', text: `- news ${i}` })
  const q = queue()
  assert.deepEqual(q.filter(e => e.hold).map(e => e.text), ['- part 1 is in', '- part 2 is in'])
  assert.deepEqual([q[0].cut, q.filter(e => !e.hold && !e.cut).length, q.at(-1)!.text], [5, 20, '- news 24'])
  assert.deepEqual(follows(), ['f1', 'f2'], 'the cut one’s wait is over, theirs aren’t')
  for (let i = 3; i <= 65; i++) evAdd('b', { ws: 'w', hold: 'j1', to: '', text: `- part ${i} is in` })
  const held = queue().filter(e => e.hold)
  assert.deepEqual([held.length, held[0].text, held.at(-1)!.text, queue()[0].cut], [60, '- part 6 is in', '- part 65 is in', 10], 'one left behind grows no file forever')
})

test('R391: the join over with 20 other events there: what it held is let go and still all there, the next updates push out none of it', () => {
  const ws = { id: 'w', name: 'noise', project: 'p', kind: 'worktree', path: home, branch: 'x', base: 'main', created: 1, port: 0 } as unknown as Workspace
  Object.assign(state, { workspaces: [ws], tabs: [], bots: [{ id: 'b', name: 'Lead', about: '', joins: [{ id: 'j2', at: 1, by: 2, tabs: [], done: [] }] }] as unknown as Bot[] })
  for (let i = 1; i <= 3; i++) evAdd('b', { ws: 'w', hold: 'j2', to: '', text: `- result ${i}` })
  for (let i = 0; i < 25; i++) evAdd('b', { ws: 'w', text: `- later ${i}` })
  joinTick(Date.now())
  assert.equal(state.bots![0].joins, undefined, 'its time was up')
  evAdd('b', { ws: 'w', text: '- one more' })
  const q = queue()
  assert.deepEqual(q.filter(e => /result/.test(e.text)).map(e => [e.text, e.hold]), [['- result 1', undefined], ['- result 2', undefined], ['- result 3', undefined]])
  assert.equal(q.filter(e => /you wait on together/.test(e.text)).length, 1)
})
