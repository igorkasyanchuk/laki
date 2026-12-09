// npm run agent:tested: TESTED (src/shared/agentTested.ts) set to the agents' CLIs installed here, read as Versions
// reads them (agentCli.ts: each one's --version, its first x.y.z); one not installed keeps its line. Run it before a
// release, once the flows were tried by hand or with test:ui (docs/release.md). --check (npm run dmg's): each installed
// one newer than TESTED, a warning; nothing written, never a failure
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { AGENTS, agentBin } from '../src/shared/types.ts'
import { newerThanTested, TESTED } from '../src/shared/agentTested.ts'

const file = new URL('../src/shared/agentTested.ts', import.meta.url)
const installed: Record<string, string> = {}
for (const a of AGENTS) {
  try {
    const v = /\d+\.\d+\.\d+[\w.+-]*/.exec(execFileSync(agentBin(a), ['--version'], { encoding: 'utf8', timeout: 8000, stdio: ['ignore', 'pipe', 'ignore'] }))?.[0]
    if (v) installed[a] = v
  } catch {} // not installed: its line kept
}
if (process.argv.includes('--check')) {
  for (const [a, v] of Object.entries(installed)) if (newerThanTested(a, v)) console.log(`\x1b[33mWARNING: ${a} ${v} is newer than Laki was checked with (${TESTED[a as keyof typeof TESTED]}): try its flows, then npm run agent:tested\x1b[0m`)
} else {
  const now: Record<string, string> = Object.fromEntries(AGENTS.flatMap(a => (installed[a] ?? TESTED[a] ? [[a, installed[a] ?? TESTED[a]!]] : [])))
  const src = readFileSync(file, 'utf8')
  const block = `export const TESTED: Partial<Record<Agent, string>> = {\n${Object.entries(now).map(([a, v]) => `  ${a}: '${v}',`).join('\n')}\n}`
  const next = src.replace(/export const TESTED: Partial<Record<Agent, string>> = \{[^}]*\}/, block)
  if (next === src) console.log('TESTED: as it was')
  else writeFileSync(file, next), console.log(`TESTED: ${Object.entries(now).map(([a, v]) => `${a} ${v}`).join(', ')}`)
}
