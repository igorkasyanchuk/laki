// T1: which methods a trusted client may call, given its scopes (gates.ts clientMethod), over every method of api (the
// agent gate's three classes are all of them, main.ts checks so as it loads): the reads always, a scope's methods only
// with it, anything else never. No daemon: test:fast
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AGENT_NO, AGENT_OK, AGENT_OWN, CLIENT_READ, CLIENT_SCOPE, CLIENT_WS, clientMethod } from '../src/daemon/gates.ts'
import { SCOPES } from '../src/daemon/clients.ts'

const methods = [...Object.keys(AGENT_NO), ...AGENT_OWN, ...AGENT_OK]
const scopes = Object.keys(CLIENT_SCOPE)

test("T1: a client's methods: the reads, its scopes' own, nothing else even with every scope", () => {
  assert.ok(methods.length > 250, 'every method read')
  assert.deepEqual([...scopes].sort(), Object.keys(SCOPES).sort(), 'one list of scopes')
  for (const m of [...CLIENT_READ, ...Object.values(CLIENT_SCOPE).flat()]) assert.ok(methods.includes(m), `${m} is a method`)
  const theirs = new Set([...CLIENT_READ, ...Object.values(CLIENT_SCOPE).flat()])
  for (const m of methods) {
    if (theirs.has(m)) assert.equal(clientMethod(m, scopes), undefined, m)
    else assert.deepEqual(clientMethod(m, scopes), { scope: undefined }, `${m}: no client's`)
  }
  for (const m of CLIENT_READ) assert.equal(clientMethod(m, []), undefined, `${m}: a read, no scope`)
  // each scope's methods: with it alone, yes; with every other one, no, naming it
  for (const [s, ms] of Object.entries(CLIENT_SCOPE))
    for (const m of ms) {
      assert.equal(clientMethod(m, [s]), undefined, `${m} with ${s}`)
      assert.deepEqual(clientMethod(m, scopes.filter(x => x !== s)), { scope: s }, `${m} without ${s}`)
    }
  // a client starts from what an agent may do: none of the user's alone (AGENT_NO) in any scope
  assert.deepEqual([...theirs].filter(m => Object.hasOwn(AGENT_NO, m)), [], 'none of the user-only methods')
  // each says which parameter names its workspace (the daemon throws as it loads otherwise), and only those
  assert.deepEqual([...theirs].filter(m => !Object.hasOwn(CLIENT_WS, m)), [], 'in CLIENT_WS')
  assert.deepEqual(Object.keys(CLIENT_WS).filter(m => !theirs.has(m)), [], "CLIENT_WS: a client's methods only")
  assert.deepEqual(clientMethod('clientAdd', scopes), { scope: undefined })
  assert.deepEqual(clientMethod('nope', scopes), { scope: undefined }, 'an unknown name: no')
})

// laki mcp's tools for a trusted client (src/cli/mcp.ts CLIENT_TOOLS): each one's scope and the methods it names are
// ones gates.ts lets a client with that scope call, and its run in shared/tools.ts calls no other (its own rpc('…') and
// the helpers it goes through)
test("T1: laki mcp's client tools: their scope and methods as gates.ts allows them, each run calling only those", async () => {
  const { CLIENT_TOOLS } = await import('../src/cli/mcp.ts')
  const { tools } = await import('../src/shared/tools.ts')
  const { readFileSync } = await import('node:fs')
  const names = new Set(tools(async () => ({}) as never).map(t => t.name))
  const src = readFileSync(new URL('../src/shared/tools.ts', import.meta.url), 'utf8')
  const HELPERS: Record<string, string[]> = { state: ['state'], part: ['state'], askAgent: ['state', 'clientWho', 'send', 'viewTick', 'askNow'], waitTabs: ['state'] }
  for (const [tool, [scope, ...ms]] of Object.entries(CLIENT_TOOLS)) {
    assert.ok(names.has(tool), `${tool} is a tool`)
    assert.ok(scope === 'read' || scopes.includes(scope), `${tool}: ${scope} is a scope`)
    for (const m of ms) assert.ok(CLIENT_READ.has(m) || (scope !== 'read' && CLIENT_SCOPE[scope].includes(m)), `${tool}: a client with ${scope} may call ${m}`)
    const at = src.indexOf(`\n    name: '${tool}',`)
    const block = src.slice(at, src.indexOf('\n  },', at))
    const calls = [...block.matchAll(/\brpc(?:Any)?\s*(?:<[^()]*?>)?\(\s*'(\w+)'/g)].map(x => x[1])
    for (const [h, hm] of Object.entries(HELPERS)) if (new RegExp(`\\b${h}\\(rpc\\b`).test(block)) calls.push(...hm)
    assert.ok(/\bkit\(/.test(block) === false, `${tool}: kit() calls more than it says`)
    assert.deepEqual([...new Set(calls)].filter(m => !ms.includes(m)), [], `${tool}: its run calls only what it names`)
    assert.ok(calls.length, `${tool}: its calls found`)
  }
})

test('laki mcp scopesCache: kept ttl ms, asked again after (or after a drop), changed told only when the scopes move', async () => {
  const { scopesCache } = await import('../src/cli/mcp.ts')
  let t = 0
  let asks = 0
  let told = 0
  const answers = [['create', 'send'], ['send', 'create'], ['cmd'], ['cmd']]
  const c = scopesCache(async () => answers[asks++], 1000, () => told++, () => t)
  const tick = () => new Promise(ok => setImmediate(ok))
  assert.deepEqual(await c.get(), ['create', 'send'])
  await c.get()
  assert.equal(asks, 1, 'kept within ttl')
  t = 1000
  assert.deepEqual(await c.get(), ['send', 'create'])
  await tick()
  assert.equal(told, 0, 'the same scopes in another order: nothing to tell')
  c.drop()
  assert.deepEqual(await c.get(), ['cmd'])
  await tick()
  assert.equal(told, 1, 'moved: told once')
  t = 2500
  await c.get()
  await tick()
  assert.deepEqual([asks, told], [4, 1])
})
