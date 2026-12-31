// F270: what every `laki` command loads before it runs: out/main/cli.js and its static imports (scripts/size.ts' walk).
// The MCP server, the agents' tools, workflows and the UI kit are import()ed by the commands that use them. Reads the
// build when there is one no older than the CLI's sources
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'
import { firstLoad } from '../scripts/size.ts'

const CLI_KB = 545 // 518 on 31 Dec 2026 (1,550 before F270), and 5%
const root = new URL('../', import.meta.url).pathname
const out = `${root}out/main/`
const newest = Math.max(...['src/cli/', 'src/shared/'].flatMap(d => readdirSync(root + d).filter(f => f.endsWith('.ts')).map(f => statSync(root + d + f).mtimeMs)))

test('laki loads only what every command needs', { skip: (!existsSync(`${out}cli.js`) || statSync(`${out}cli.js`).mtimeMs < newest) && 'no build of these sources' }, () => {
  const files: Record<string, string> = {}
  for (const f of readdirSync(out, { recursive: true, encoding: 'utf8' })) if (f.endsWith('.js')) files[f] = readFileSync(out + f, 'utf8')
  const js = firstLoad('<script src="cli.js">', files).js.map(p => ({ p, kb: Buffer.byteLength(files[p]) / 1000 })).sort((a, b) => b.kb - a.kb)
  const kb = Math.round(js.reduce((n, f) => n + f.kb, 0))
  assert.ok(js.length > 1, 'cli.js imports its chunks')
  assert.ok(kb <= CLI_KB, `laki's static imports are ${kb} KB, ${CLI_KB} at most: ${js.slice(0, 4).map(f => `${f.p} ${Math.round(f.kb)}`).join(', ')}. Import it in the command that needs it (src/cli/main.ts lazyTools)`)
})
