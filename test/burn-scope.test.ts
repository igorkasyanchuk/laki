// U241: the 10-minute spend cap by scope: a project's or a bot's own holds its workspaces alone, the rest are in the
// global one; who spent it, three at most; in this process, no daemon
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { onlyProjects } from '../src/shared/types.ts'

const home = mkdtempSync(join(tmpdir(), 'laki-burn-'))
Object.assign(process.env, { HOME: home, LAKI_HOME: join(home, 'data') }) // core reads them as it loads: never yours
mkdirSync(join(home, 'data'))
const later = globalThis.setTimeout // each notice waits 30 minutes for its answer: the test's end doesn't
globalThis.setTimeout = ((f: () => void, ms?: number, ...a: []) => (t => ((ms ?? 0) > 60e3 && t.unref(), t))(later(f, ms, ...a))) as typeof setTimeout
const core = await import('../src/daemon/core.ts')
core.load()
const { rtOf, state } = core
const { burnOver, burnTick, burnView, capOver, topOf } = await import('../src/daemon/cap.ts')
process.on('exit', () => rmSync(home, { recursive: true, force: true }))

test('topOf: by bot where a workspace has one, three at most, only the last 10 minutes', () => {
  const now = 1_800_000_000_000
  const evs = [['a', 3], ['b', 2], ['c', 4], ['d', 1], ['e', 9]].map(([ws, usd]) => ({ at: ws === 'e' ? now - 11 * 60e3 : now, usd: usd as number, ws: ws as string }))
  const who = (ws: string) => (ws === 'a' || ws === 'b' ? { key: 'bot:x', name: 'Rex' } : { key: ws, name: ws.toUpperCase() })
  assert.deepEqual(topOf(evs, now, who), [{ name: 'Rex', usd: 5 }, { name: 'C', usd: 4 }, { name: 'D', usd: 1 }])
  assert.equal(topOf(Array.from({ length: 5 }, (_, i) => ({ at: now, usd: 1 + i, ws: `w${i}` })), now, ws => ({ key: ws, name: ws })).length, 3)
})

test('a project’s own cap stops its workspaces alone, a bot’s goes before it; the global one counts the rest; a running turn at twice; none of its own: as before', () => {
  const ws = (id: string, project: string, bot?: string) => ({ id, name: id, project, kind: 'worktree', path: '/tmp', branch: id, base: 'main', created: 0, port: 0, ...(bot && { fromBot: { id: bot, name: bot } }) }) as unknown as (typeof state.workspaces)[number]
  state.projects.push({ id: 'shop', name: 'Shop', path: '/tmp' } as never, { id: 'web', name: 'Web', path: '/tmp' } as never)
  state.workspaces.push(ws('s1', 'shop'), ws('s2', 'shop', 'rex'), ws('w1', 'web'), ws('w2', 'web'))
  state.bots = [{ id: 'rex', name: 'Rex' } as never]
  const cost: Record<string, number> = { s1: 0, s2: 0, w1: 0, w2: 0 }
  let now = 1_800_000_000_000
  const spend = (o: Record<string, number>) => (Object.entries(o).forEach(([k, n]) => (cost[k] += n)), burnTick((now += 5000), Object.entries(cost).map(([w, c]) => ({ ws: w, cost: c }))))
  const over = () => ['s1', 's2', 'w1', 'w2'].filter(capOver)
  spend({})
  // LIMITS: off till you set one: nothing is paused, however fast
  spend({ s1: 900, w1: 900 })
  assert.deepEqual([over(), burnView(), burnOver()], [[], undefined, false])
  now += 11 * 60e3
  spend({})
  state.settings = { ...state.settings, burnCap: 15 }
  // none of its own: everyone's in the global one
  spend({ s1: 9, w1: 7 })
  assert.deepEqual([over(), burnView()?.top?.map(x => x.name), burnView()?.of], [['s1', 's2', 'w1', 'w2'], ['s1', 'w1'], undefined])
  now += 11 * 60e3
  spend({})
  assert.deepEqual([over(), burnView()], [[], undefined], 'its 10 minutes over: lifted')
  // Shop has its own: past it, only its workspaces; its spend isn't the global one's
  state.projects.find(p => p.id === 'shop')!.burnCap = 5
  spend({ s1: 6, w1: 14 })
  assert.deepEqual([over(), burnView()?.of, burnOver()], [['s1', 's2'], 'Shop', false])
  // the bot's own: its workspace is out of Shop's
  state.bots![0].burnCap = 50
  spend({ s2: 20 })
  assert.deepEqual(over(), ['s1'])
  // its cap taken away: in the global one again, which its $6 and Web's $14 pass
  delete state.projects.find(p => p.id === 'shop')!.burnCap
  spend({})
  assert.deepEqual([over(), burnView()?.usd, burnView()?.of], [['s1', 'w1', 'w2'], 20, undefined])
  // a running turn's alone: at twice the cap
  now += 11 * 60e3
  spend({})
  state.tabs.push({ id: 't1', workspace: 'w1', kind: 'agent', preset: 'claude', name: 'claude' } as never)
  rtOf('t1').status = 'running'
  spend({ w1: 20 })
  assert.deepEqual([over(), burnView()?.flying], [[], 20])
  spend({ w1: 10 })
  assert.ok(over().includes('w2'))
  rtOf('t1').status = 'idle'
})

test('a workspace of a project with its own cap, deleted: its spend stays that project’s, never the global one’s', () => {
  const now = 1_900_000_000_000
  burnTick(now, []) // the last test's: over
  state.projects.find(p => p.id === 'shop')!.burnCap = 100
  state.workspaces.push({ id: 's3', name: 's3', project: 'shop', kind: 'worktree', path: '/tmp', branch: 's3', base: 'main', created: 0, port: 0 } as never)
  burnTick(now + 1000, [{ ws: 's3', cost: 0 }])
  burnTick(now + 2000, [{ ws: 's3', cost: 40 }])
  state.workspaces = state.workspaces.filter(w => w.id !== 's3')
  burnTick(now + 3000, [])
  assert.deepEqual([burnOver(), burnView()], [false, undefined])
  delete state.projects.find(p => p.id === 'shop')!.burnCap
})

test('a queue the pause held goes when the project’s own cap is taken away, not only when the pause lifts', () => {
  const now = 2_000_000_000_000
  state.projects.find(p => p.id === 'shop')!.burnCap = 5
  state.workspaces.push({ id: 's4', name: 's4', project: 'shop', kind: 'worktree', path: '/tmp', branch: 's4', base: 'main', created: 0, port: 0 } as never)
  state.tabs.push({ id: 't2', workspace: 's4', kind: 'agent', preset: 'claude', name: 'claude', queue: ['next'], heldWhy: 'failed' /* a mark: queueResume clears it */ } as never)
  burnTick(now, [{ ws: 's4', cost: 100 }])
  burnTick(now + 1000, [{ ws: 's4', cost: 106 }])
  assert.equal(capOver('s4'), true)
  assert.equal(state.tabs.find(t => t.id === 't2')!.heldWhy, 'failed', 'held')
  delete state.projects.find(p => p.id === 'shop')!.burnCap
  burnTick(now + 2000, [{ ws: 's4', cost: 106 }])
  assert.equal(capOver('s4'), false)
  assert.equal(state.tabs.find(t => t.id === 't2')!.heldWhy, undefined, 'its queue was resumed')
})

test('View.burn for a client kept to some projects: how much, never whose', () => {
  const v = { projects: [{ id: 'web' }, { id: 'shop' }], workspaces: [], tabs: [], burn: { usd: 6, cap: 5, over: 1, top: [{ name: 'Secret deal', usd: 6 }], of: 'Shop' } }
  assert.deepEqual(onlyProjects(v as never, ['web']).burn, { usd: 6, cap: 5, over: 1, of: 'a project or a bot' })
})
