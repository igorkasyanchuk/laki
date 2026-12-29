// V108: a PR's checks at a glance (Info.tsx Checks): what failed, runs or was cancelled, one by one; the passed and the
// skipped ones as a line each. FEW or less: every one, as nothing's gained by folding
import type { Check } from '../../shared/types'

const FEW = 6
const ORDER: Record<Check['state'], number> = { fail: 0, pending: 1, cancelled: 2, pass: 3, skip: 4 }
export function checksView(list: Check[] = []): { shown: Check[]; passed: Check[]; skipped: Check[]; slowest: number } {
  const all = [...list].sort((a, b) => ORDER[a.state] - ORDER[b.state] || (a.state === 'fail' ? Number(!!a.optional) - Number(!!b.optional) : 0))
  if (all.length <= FEW) return { shown: all, passed: [], skipped: [], slowest: 0 }
  const passed = all.filter(c => c.state === 'pass')
  return { shown: all.filter(c => ORDER[c.state] < 3), passed, skipped: all.filter(c => c.state === 'skip'), slowest: Math.max(0, ...passed.map(c => c.took ?? 0)) }
}
// a row's key: its name, and which one of that name (a matrix's may repeat)
export const checkKeys = (l: Check[]) => (n => l.map(c => (k => (n.set(c.name, k), `${c.name}#${k}`))((n.get(c.name) ?? 0) + 1)))(new Map<string, number>())
