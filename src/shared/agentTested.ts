// The agents' CLI versions this Laki was last checked with (npm run agent:tested rewrites TESTED, before a release,
// once the flows were tried by hand or with test:ui). Laki reads some of their states off the screen by their words
// (screens.ts): an installed one newer than this is marked in Versions and laki doctor, never refused
import type { Agent } from './types.ts'

export const TESTED: Partial<Record<Agent, string>> = {
  claude: '2.1.340',
  codex: '0.171.0',
  gemini: '1.5.27',
  grok: '1.0.106',
  opencode: '1.19.5',
  cursor: '2026.12.15',
}
// x.y.z (a pre-release's tail ignored): a < b
export const older = (a: string, b: string) => {
  const n = (v: string) => [...v.split(/[.+-]/), '', ''].slice(0, 3).map(x => Number(x) || 0) // 1.2 is 1.2.0
  const [x, y] = [n(a), n(b)]
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i]
  return false
}
// an installed version newer than the one checked (none checked: never)
export const newerThanTested = (agent: string, version?: string) => (t => !!t && !!version && older(t, version))(TESTED[agent as Agent])
