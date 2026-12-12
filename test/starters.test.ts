import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BYPASS, fromModels, hasStarter, placed, starterPreset, STARTERS } from '../src/shared/starters.ts'
import { AGENTS, EFFORTS, FAST, MODELS, PERMS, type Preset } from '../src/shared/types.ts'

// U28: every ready-made profile is one the tables allow: a new one they don't fails here
test('starters: each entry passes the agent tables, its name a plain one', () => {
  for (const agent of AGENTS)
    for (const e of STARTERS[agent] ?? []) {
      const at = `${agent} ${e.name}`
      if (e.model && MODELS[agent]) assert.ok(MODELS[agent]!.includes(e.model), `${at}: model ${e.model}`)
      if (e.effort) assert.ok(EFFORTS[agent]?.includes(e.effort), `${at}: effort ${e.effort}`)
      if (e.perm) assert.ok(PERMS[agent]?.some(p => p[0] === e.perm), `${at}: perm ${e.perm}`)
      if (e.fast) assert.ok(FAST[agent], `${at}: fast`)
      assert.match(e.name, /^[a-z0-9]+(-[a-z0-9]+)*$/, at)
      assert.ok(e.name.length <= 40 && !['shell', 'custom', 'none'].includes(e.name), at)
    }
  const names = AGENTS.flatMap(a => (STARTERS[a] ?? []).map(e => e.name))
  assert.equal(new Set(names).size, names.length, 'no two of one name')
})

test('fromModels: the agent list, default first, a top and a middle effort, 4 at most, never one modelCheck refuses', () => {
  const said = [
    { id: 'neon-2', name: 'Neon 2', efforts: ['low', 'medium', 'high', 'xhigh'] },
    { id: 'big', name: 'Big', def: true },
    { id: '-x', name: 'Bad' },
    { id: 'tiny', name: 'Tiny', efforts: ['low', 'high'] },
  ]
  assert.deepEqual(fromModels('codex', said), [
    { label: 'Big', name: 'big', model: 'big' },
    { label: 'Neon 2 · xhigh', name: 'neon-2-xhigh', model: 'neon-2', effort: 'xhigh' },
    { label: 'Neon 2 · medium · auto', name: 'neon-2-medium-auto', model: 'neon-2', effort: 'medium', perm: 'auto' },
    { label: 'Tiny · high', name: 'tiny-high', model: 'tiny', effort: 'high' },
  ])
  assert.deepEqual(fromModels('pi', [{ id: 'p/q', name: 'Q', efforts: ['low', 'medium', 'high'] }]).map(x => x.label), ['Q · high', 'Q · medium']) // pi has no auto mode
  assert.deepEqual(fromModels('claude', []), [])
})

test('starterPreset: a free name, the mode for all, accounts only where they exist, the sandbox and the wrapper', () => {
  const yolo = STARTERS.claude!.find(e => e.perm === BYPASS)!
  const base = { mac: true, sandboxNew: true, taken: [] }
  // bypass: never the agent's own sandbox; the wrapper on a Mac, none on Linux
  assert.deepEqual(starterPreset(yolo, { ...base, agent: 'claude' }), { name: 'claude-yolo', agent: 'claude', model: 'opus', effort: 'high', perm: BYPASS, wrap: 'macos' })
  assert.equal(starterPreset(yolo, { ...base, agent: 'claude', mac: false }).wrap, undefined)
  // a name taken: the next free one; a new install's sandbox for the others
  const opus = STARTERS.claude!.find(e => e.name === 'opus-high')!
  assert.deepEqual(starterPreset(opus, { ...base, agent: 'claude', taken: ['opus-high', 'opus-high-2'] }), { name: 'opus-high-3', agent: 'claude', model: 'opus', effort: 'high', sandbox: true })
  // the mode picked for all wins when the agent has it; bypass for all drops the sandbox
  assert.equal(starterPreset(opus, { ...base, agent: 'claude', perm: 'plan' }).perm, 'plan')
  assert.equal(starterPreset(opus, { ...base, agent: 'claude', perm: 'nope' }).perm, undefined)
  assert.equal(starterPreset(opus, { ...base, agent: 'claude', perm: BYPASS }).sandbox, undefined)
  // an account: claude's kept, gemini's dropped; gemini gets wrapNew's wrapper on a Mac
  assert.equal(starterPreset(opus, { ...base, agent: 'claude', account: 'acct-1' }).account, 'acct-1')
  const agy = starterPreset(STARTERS.gemini![0], { ...base, agent: 'gemini', account: 'acct-1' })
  assert.deepEqual(agy, { name: 'agy-auto', agent: 'gemini', perm: 'auto', wrap: 'macos' })
  assert.equal(starterPreset(STARTERS.pi![0], { ...base, agent: 'pi', mac: false }).wrap, undefined)
})

test('hasStarter and placed: a chip already there; new rows after their agent’s last', () => {
  const list: Preset[] = [{ name: 'claude', agent: 'claude' }, { name: 'codex', agent: 'codex', fast: true }, { name: 'c2', agent: 'claude', model: 'opus', effort: 'high' }]
  assert.ok(hasStarter(list, 'claude', STARTERS.claude!.find(e => e.name === 'opus-high')!))
  assert.ok(!hasStarter(list, 'claude', STARTERS.claude!.find(e => e.name === 'fable-medium')!))
  assert.ok(hasStarter(list, 'codex', STARTERS.codex!.find(e => e.name === 'codex-fast')!))
  assert.deepEqual(placed(list, [{ name: 'n1', agent: 'claude' }, { name: 'n2', agent: 'pi' }, { name: 'n3', agent: 'codex' }]).map(x => x.name), ['claude', 'codex', 'n3', 'c2', 'n1', 'n2'])
})
