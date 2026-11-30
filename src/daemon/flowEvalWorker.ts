// A workflow case block's js: expression (workflow.ts js), off the daemon's thread and out of its memory: node:vm alone
// is no sandbox (a host function reaches the daemon's Function, then its process, the app's token and every secret in
// memory), so it runs here, in a worker with an empty environment that holds none of them. The variables come as JSON
// and its helpers (vars, num, json) are made inside the context, so no function of this realm is in reach either; vm's
// timeout ends a loop (while(true){}) at 200 ms, workflow.ts terminates the worker past that. Its own build entry
// (out/main/flowEvalWorker.js); imported outside a worker (test/load-order.test.ts) it does nothing. A matches test's
// regex too (kind 'regex': want against v, case-insensitive), so a pattern that backtracks for ever, (a+)+$, holds up this
// thread, never the daemon's. ponytail: what escapes vm here has the worker's own process (node's modules, the files you
// can read): what a run: block can do too
import { runInNewContext } from 'node:vm'
import { parentPort } from 'node:worker_threads'

const MS = 200
const HELPERS = `const vars = Object.freeze(JSON.parse(VARS)); const num = k => (typeof vars[k] === 'string' && vars[k].trim() ? Number(vars[k]) : NaN); const json = k => { try { return JSON.parse(vars[k] ?? '') } catch { return undefined } };`
if (parentPort)
  parentPort.on('message', (m: { id: number; kind?: 'regex'; expr?: string; vars?: Record<string, string>; v?: string; want?: string }) => {
    try {
      const result =
        m.kind === 'regex'
          ? !!runInNewContext('new RegExp(want, "i").test(v)', Object.assign(Object.create(null), { v: String(m.v ?? ''), want: String(m.want ?? '') }), { timeout: MS })
          : !!runInNewContext(`${HELPERS}\n!!(${m.expr}\n)`, Object.assign(Object.create(null), { VARS: JSON.stringify(m.vars ?? {}) }), { timeout: MS })
      parentPort!.postMessage({ id: m.id, ok: true, result })
    } catch (e) {
      parentPort!.postMessage({ id: m.id, ok: false, error: String((e as Error)?.message ?? e) })
    }
  })
