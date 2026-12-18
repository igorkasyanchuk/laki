// Usage's cost per merged PR (daemon/meters.ts prCosts): the workspaces whose PR merged in the days asked, each with its
// whole cost from the ledger (its chats' rows) and its time from made to merged; those archived or deleted then with no
// merged PR and theirs (a deleted one the ledger has no rows of: unknown, never 0); the user's only (AGENT_NO)
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { dayOf } from '../src/daemon/share.ts'
import { BURN_CAP, BURN_MS, burnOf, burnPause } from '../src/daemon/cap.ts'
import { fresh, until } from './helpers.ts'

const line = (o: object) => `${JSON.stringify(o)}\n`
const ans = (id: string, i: number, o: number, model = 'claude-opus-5-5') =>
  line({ type: 'assistant', timestamp: new Date().toISOString(), cwd: '/tmp', requestId: `r_${id}`, message: { id, model, usage: { input_tokens: i, output_tokens: o } } })
const write = (f: string, s: string) => (mkdirSync(dirname(f), { recursive: true }), writeFileSync(f, s))

test('cost per merged PR: merged with cost and time to merge; archived and deleted without one; unknown where the ledger has none; not an agent’s', async t => {
  const rig = await fresh(t, { env: { LAKI_METER_MS: '200', LAKI_SCAN_AGAIN_MS: '100', LAKI_PR_SCAN_MS: '3600000' } })
  mkdirSync(rig.env.FAKE_GH)
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found for branch') // none but the one written below
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  // a workspace whose claude tab's chat is `chat` (its answers in its transcript)
  const mk = async (name: string, chat: string, text: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name })
    const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), `${name}'s chat`)
    write(join(dir, `${chat}.jsonl`), text)
    await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: chat } })
    return ws
  }
  const shipped = await mk('shipped', 'chat-s', ans('s1', 1_000_000, 0) + ans('s2', 10, 0, 'no-such-model-1'))
  const shelved = await mk('shelved', 'chat-a', ans('a1', 2_000_000, 0))
  const dropped = await mk('dropped', 'chat-d', ans('d1', 3_000_000, 0))
  const bare = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'bare' })
  const rows = async () => (await rig.rpc('usageDays')).rows as any[]
  await until(async () => (r => [shipped, shelved, dropped].every(w => r.some(x => x.ws === w.id)))(await rows()), 'each chat counted in its workspace', 20000)
  const cost = async (id: string) => (await rows()).filter(r => r.ws === id).reduce((n, r) => n + r.cost, 0)
  const [cs, ca, cd] = [await cost(shipped.id), await cost(shelved.id), await cost(dropped.id)]
  assert.ok(cs > 0 && ca > 0 && cd > 0, 'priced')

  // shipped's PR merges (gh's mergedAt); shelved is archived, dropped and bare deleted, none with a PR
  const merged = Date.now()
  writeFileSync(join(rig.env.FAKE_GH, `pr-${shipped.branch.replace(/\//g, '_')}.json`), JSON.stringify({ number: 7, state: 'MERGED', url: 'https://github.com/o/r/pull/7', mergedAt: new Date(merged).toISOString() }))
  await rig.rpc('prRefresh')
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === shipped.id)?.mergedAt === merged, 'its merge time kept', 10000)
  await rig.rpc('wsArchive', { id: shelved.id, force: true })
  await rig.rpc('wsRm', { id: dropped.id })
  await rig.rpc('wsRm', { id: bare.id })

  const today = dayOf(Date.now())
  const r = await rig.rpc('prCosts', { first: today, last: today })
  const round = (n: number) => Math.round(n * 1e4) / 1e4
  assert.equal(r.merged.length, 1)
  const m = r.merged[0]
  assert.deepEqual([m.ws, m.name, m.agent, m.cost, m.priced, m.at], [shipped.id, 'shipped', 'claude', round(cs), false, merged], 'its whole cost; some tokens with no price')
  assert.equal(m.took, merged - shipped.created, 'made to merged')
  // the Usage page's Models: the merge counted once, by its tab's agent and its chat's last model; no price, no cost
  const sc = (await rig.rpc('usageDays')).models as any[]
  assert.deepEqual(sc.map(x => [x.agent, x.model, x.runs, x.merged, x.costs]), [['claude', 'no-such-model-1', 0, 1, []]])
  const by = Object.fromEntries(r.closed.map((x: any) => [x.name, x]))
  assert.deepEqual(Object.keys(by).sort(), ['bare', 'dropped', 'shelved'])
  assert.deepEqual([by.shelved.how, by.shelved.cost, by.shelved.agent], ['archived', round(ca), 'claude'])
  assert.deepEqual([by.dropped.how, by.dropped.cost, by.dropped.agent], ['deleted', round(cd), 'claude'], 'a deleted one’s rows stay in the ledger')
  assert.equal(by.bare.how, 'deleted')
  assert.ok(!('cost' in by.bare), 'a deleted one with no rows: unknown, not 0')

  // other days: none of them; bad days refused; an agent can't read it
  assert.deepEqual(await rig.rpc('prCosts', { first: '2020-01-01', last: '2020-01-31' }), { merged: [], closed: [] })
  await assert.rejects(rig.rpc('prCosts', { first: 'yesterday', last: today }), /YYYY-MM-DD/)
  const tab = await rig.tab(shipped.id)
  await assert.rejects(rig.rpc('prCosts', { first: today, last: today, from: { ws: shipped.id, tab: tab.id } }), /cost and name/)
})

// X48: the burn cap: the last 10 minutes' spend records summed; past the cap, new turns pause (a running turn's share
// counts toward it only at twice the cap)
test('X48: twenty $1 records in 9 minutes pause; the same sum over 3 hours does not; a running turn alone only at twice the cap', () => {
  const now = 1_800_000_000_000
  const fast = Array.from({ length: 20 }, (_, i) => ({ at: now - i * 27e3, usd: 1 })) // 0 to 8.55 minutes ago
  const slow = Array.from({ length: 20 }, (_, i) => ({ at: now - i * 9 * 60e3, usd: 1 })) // across 3 hours
  assert.equal(burnOf(fast, now), 20)
  assert.equal(burnPause(burnOf(fast, now), burnOf(fast, now), BURN_CAP), true)
  assert.equal(burnOf(slow, now), 2, 'only the last 10 minutes')
  assert.equal(burnPause(burnOf(slow, now), burnOf(slow, now), BURN_CAP), false)
  assert.equal(burnPause(0, 20, BURN_CAP), false, 'in flight: shown, not paused')
  assert.equal(burnPause(0, 30, BURN_CAP), true, 'in flight past twice the cap')
  assert.equal(burnPause(100, 100, 0), false, 'off')
  assert.equal(BURN_MS, 10 * 60e3)
})
