// MCP's readOnlyHint (shared/tools.ts mcpHints) lets a client run a tool without asking: every tool marked does: 'read'
// calls only daemon methods that change nothing (gates.ts READ_METHODS). Its run's own rpc('name') calls are read from
// its source; one that hands rpc to a helper (state, waitTabs, kit) is in HELPED with the methods that helper calls
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { READ_METHODS } from '../src/daemon/gates.ts'
import { skillTools, tools } from '../src/shared/tools.ts'

const HELPED: Record<string, string[]> = {
  laki_state: ['state'], // state()
  laki_guide: [], // A21: its text, no daemon
  laki_wait: ['state'], // waitTabs()
  laki_workflows: ['state'], // kit()
  laki_find: ['state'], // state()
  laki_project: ['state'], // kit()
  laki_actions: ['state'], // kit()
  laki_templates: ['state'], // kit()
  laki_extension_guide: [], // widgetFormat: no call
}

test("every MCP tool marked read only calls only methods that change nothing (READ_METHODS)", () => {
  const rpc = (() => Promise.resolve({})) as never
  const read = [...tools(rpc), ...skillTools(rpc)].filter(t => t.does === 'read')
  assert.ok(read.length >= 20, 'the read tools are found')
  for (const t of read) {
    const src = t.run.toString().replace(/\bpart\(\s*rpc\s*,/g, "rpc('state',") // F276: part(rpc, …) is state, some of its keys
    const direct = [...src.matchAll(/\brpc(?:Any)?\s*(?:<[^>]*>)?\s*\(\s*['"`](\w+)/g)].map(m => m[1]) // rpc<T>('name') too: its type stripped to spaces
    const handsRpc = /(?<![.\w])\w+\(\s*rpc\s*[,)]/.test(src) // a helper given rpc: its calls aren't in this source
    assert.ok(Object.hasOwn(HELPED, t.name) || (direct.length && !handsRpc), `${t.name}: marked read, but its run calls ${handsRpc ? 'a helper with rpc' : 'no rpc'}: list it in HELPED with the methods its helper calls`)
    for (const m of [...direct, ...(HELPED[t.name] ?? [])]) assert.ok(READ_METHODS.has(m), `${t.name} is marked read but calls ${m}: mark it does: 'write', or add ${m} to READ_METHODS if it changes nothing`)
  }
  for (const k of Object.keys(HELPED)) assert.ok(read.some(t => t.name === k), `HELPED's ${k}: no such read tool any more`)
})
