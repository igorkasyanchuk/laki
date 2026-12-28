// What Laki reads itself to say whether something waited for still holds, with no model: a skipped run's reason (R173,
// runCheck.ts) and a bot's check-in (A188, botWhen.ts). undefined: can't tell (offline, gh signed out)
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { type SkipOn, skipTime } from '../shared/runStart.ts'
import type { Project, Workspace } from '../shared/types.ts'
import { checks, ghCount, prOf, state, tabStatus } from './core.ts'
import { ghRun } from './ghAccount.ts'
import { repoOf } from './inbound.ts'

export type Fact = { holds: boolean; now: string }
// its: the workspaces it may name; repo: where a release is looked for; p: whose repo that is (C52: asked as its GitHub account)
export async function holds(on: SkipOn, its: Workspace[], repo: () => Promise<string | undefined>, from: number, now: number, p?: Project): Promise<Fact | undefined> {
  const ws = () => its.find(w => w.id === on.ref || w.name === on.ref)
  if (on.kind === 'time') return (t => (t === undefined ? undefined : t > now ? { holds: true, now: `it’s not ${on.ref} yet` } : { holds: false, now: `it’s past ${on.ref}` }))(skipTime(on.ref, from))
  if (on.kind === 'pr') {
    const pr = its.map(w => prOf(w.id)).find(p => p?.number === Number(on.ref))
    return pr && (pr.state === 'OPEN' ? { holds: true, now: `PR #${on.ref} is open` } : { holds: false, now: `PR #${on.ref} is ${pr.state.toLowerCase()}` })
  }
  if (on.kind === 'workspace') {
    const w = ws()
    if (!w || w.archived) return { holds: false, now: `${on.ref} is ${w ? 'archived' : 'gone'}` }
    return state.tabs.some(t => t.workspace === w.id && t.kind === 'agent' && ['running', 'waiting'].includes(tabStatus(t.id))) ? { holds: true, now: `an agent works in ${on.ref}` } : { holds: false, now: `nothing works in ${on.ref}` }
  }
  if (on.kind === 'check') {
    const w = ws()
    if (!w) return
    return checks.get(w.id)?.status === 'checking' || prOf(w.id)?.checks === 'pending' ? { holds: true, now: `${on.ref}’s checks run` } : { holds: false, now: `${on.ref}’s checks are over` }
  }
  const at = await repo()
  if (!at) return
  for (const tag of [`v${on.ref}`, on.ref]) {
    const args = ['api', `repos/${at}/releases/tags/${tag}`]
    ghCount(args)
    const e = await ghRun(p ?? { path: homedir() }, 'gh', args, { cwd: homedir(), timeout: 20_000 }).then(x => JSON.parse(String(x.stdout)) as { draft?: boolean }, (e: Error & { stderr?: unknown }) => e)
    if (!(e instanceof Error)) return e.draft === false ? { holds: false, now: `release ${on.ref} is published` } : { holds: true, now: `release ${on.ref} is a draft` }
    if (!/\b404\b|not found/i.test(`${e.message} ${String(e.stderr ?? '')}`)) return // offline, signed out
  }
  return { holds: true, now: `release ${on.ref} isn’t published` }
}
// where a project's releases go: where it says so, else its own repo
export const releaseRepo = async (p: Project | undefined, now: number) => p && (releasesOf(p.host ? undefined : p.path) ?? (await repoOf(p, now).catch(() => undefined)))
// electron-builder's build.publish: a repo of their own
export function releasesOf(path?: string) {
  try {
    const f = path && join(path, 'package.json')
    if (!f || !existsSync(f)) return
    const pub = [(JSON.parse(readFileSync(f, 'utf8')) as { build?: { publish?: unknown } }).build?.publish].flat().find(x => !!x && typeof x === 'object' && (x as { provider?: string }).provider === 'github') as { owner?: string; repo?: string } | undefined
    return pub && /^[\w.-]+\/[\w.-]+$/.test(`${pub.owner}/${pub.repo}`) ? `${pub.owner}/${pub.repo}` : undefined
  } catch {
    return undefined // not JSON: the project's own repo
  }
}
