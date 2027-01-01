// E45: npm run mem -- --big: the demo world as full as a working day, and what the last release measured. bigBefore, while
// no daemon runs: Laki AI's chat of 600 messages and a 20,000-line diff; bigGrow, over the app's own daemon: 5,000
// coloured lines in every shell, then each tab shown once and Review on the big diff last. The 25 workspaces, a fake agent
// and a shell each, are the demo's (LAKI_DEMO_MANY). memRuns and memChange: one JSON line a run (dist/mem-runs.jsonl, a release run's beside its runs), and the change since the version before
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const BIG_WORKSPACES = 25
const LINES = 5000
export function bigBefore(data: string, ws: { path: string }) {
  const at = Date.now() - 86400e3
  writeFileSync(join(data, 'ai-chat.json'), JSON.stringify({ at, chat: Array.from({ length: 600 }, (_, n) => ({ role: n % 2 ? 'ai' : 'user', text: `Message ${n}. ${'What the cart does with a discount, and why. '.repeat(n % 2 ? 12 : 2)}`, at: at + n * 1000 })) }), { mode: 0o600 })
  writeFileSync(join(ws.path, 'big.txt'), Array.from({ length: 20_000 }, (_, n) => `line ${n}: ${'x'.repeat(n % 60)}`).join('\n'))
}
type Rpc = (method: string, params?: object) => Promise<any>
type Row = { id: string; workspace: string; kind: string }
export async function bigGrow(rpc: Rpc, home: string, big: string, sleep: (ms: number) => Promise<unknown>) {
  const script = join(home, 'lines.mjs')
  writeFileSync(script, `process.stdout.write(Array.from({ length: ${LINES} }, (_, n) => '\\u001b[3' + (n % 8) + 'm' + 'build ' + n + '\\u001b[0m ' + '.'.repeat(n % 70)).join('\\n') + '\\n')\n`)
  const tabs = ((await rpc('state')) as { tabs: Row[] }).tabs
  const shells = tabs.filter(t => t.kind === 'shell')
  for (const t of shells) await rpc('send', { target: t.id, text: `node ${script}` })
  for (const t of tabs) await rpc('uiDo', { do: 'show', tab: t.id }), await sleep(300)
  await rpc('uiDo', { do: 'show', ws: big })
  await rpc('uiDo', { do: 'panel', ws: big, panel: 'changes' })
  return { shells: shells.length, tabs: tabs.length }
}

export type MemRun = { version: string; sha: string; at: number; world: 'small' | 'big'; mb: Record<string, number> }
// what moved since the newest run of another version in the same world, in words ('' with none before)
export function memChange(now: MemRun, before: readonly MemRun[]): string {
  const was = before.filter(r => r.version !== now.version && r.world === now.world).sort((a, b) => b.at - a.at)[0]
  const rows = Object.entries(now.mb).flatMap(([k, mb]) => (b => (b ? [`${k} ${b} to ${mb} MB (${mb >= b ? '+' : ''}${Math.round((mb / b - 1) * 100)}%)`] : []))(was?.mb[k]))
  return rows.length ? `memory since ${was.version}${now.world === 'big' ? ', the big world' : ''}: ${rows.join(', ')}` : ''
}
export const memRuns = (text: string): MemRun[] =>
  text.split('\n').flatMap(l => {
    try {
      const r = JSON.parse(l) as MemRun
      return typeof r?.version === 'string' && typeof r.at === 'number' && !!r.mb ? [r] : []
    } catch {
      return [] // a torn or empty line
    }
  })
