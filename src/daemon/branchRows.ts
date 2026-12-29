// F279: the state of every session in one call (wsOverview): its branch against its base after one fetch a repository, its
// PR as the last scan has it, its tabs, its artifacts. Reads and fetches only: no agent woken, no model asked, no worktree
// touched. An update of many is one wsUpdate each (shared/branches.ts bulkUpdate)
import { existsSync } from 'node:fs'
import { BRANCH_FILES, branchIs, type BranchOnly, type BranchRow, type Overview } from '../shared/branches.ts'
import type { Project, Workspace } from '../shared/types.ts'
import { artifactList } from './artifacts.ts'
import { agentCaller, agentTab, firstLine, git, prs, recHidden, state, tabsOf, tabStatus } from './core.ts'
import { mergeCheck } from './files.ts'
import { SAFE_GIT } from './gitFence.ts'
import { opOf } from './pr.ts'
import { asleep } from './resources.ts'

const AT_ONCE = 4 // workspaces read at a time
const names = (e: unknown) => firstLine((e as { stderr?: string }).stderr || (e as Error).message)

// each repository's bases that are its remote's, fetched together once; a branch gone there fails its rows alone
async function fetched(p: Project, wss: Workspace[]) {
  const failed = new Map<string, string>()
  const bases = [...new Set(wss.flatMap(w => (w.base && /^origin\/(.+)/.exec(w.base)?.[1]) || []))]
  // refs/heads/: a branch may be named --upload-pack=…, which git would read as an option and run
  const get = (l: string[]) => git(p, ...SAFE_GIT, 'fetch', 'origin', ...l.map(b => `refs/heads/${b}`))
  if (bases.length)
    await get(bases).catch(async e => {
      if (bases.length === 1) return void failed.set(`origin/${bases[0]}`, names(e))
      for (const b of bases) await get([b]).catch(x => failed.set(`origin/${b}`, names(x)))
    })
  return failed
}

async function rowOf(w: Workspace, failed: Map<string, string>, me?: string): Promise<BranchRow> {
  const pr = prs.get(w.id)
  const mine = tabsOf(w.id)
  const row: BranchRow = {
    ws: w.id, name: w.name ?? w.id, project: w.project, ...(w.branch && { branch: w.branch }), ...(w.kind === 'worktree' && w.base && { base: w.base }),
    ...(pr && { pr: { number: pr.number, state: pr.state, ...(pr.conflict && { conflict: true as const }), ...(pr.behind && { behind: true as const }), ...(pr.checks && { checks: pr.checks }) } }),
    tabs: mine.map(t => ({ id: t.id, name: t.name, ...(t.kind === 'agent' && { agent: t.preset ?? 'agent' }), status: tabStatus(t.id), ...(asleep.has(t.id) && { asleep: true as const }), ...(t.id === me && { me: true as const }) })),
    active: Math.max(w.created, w.touchedAt ?? 0, ...mine.map(t => t.usedAt ?? 0)),
  }
  if (w.codespace !== undefined || w.host) return { ...row, far: true, says: w.codespace !== undefined ? "a codespace: not read here" : 'on an SSH host: not read here' }
  if (!existsSync(w.path)) return { ...row, far: true, says: 'its folder is gone' }
  try {
    const read = (...a: string[]) => git(w, ...SAFE_GIT, '--no-optional-locks', ...a)
    const dirty = (await read('status', '--porcelain')).split('\n').filter(Boolean).length
    const op = opOf(w.path)?.kind
    const arts = await artifactList(w.id, true)
    const [behind, ahead] = row.base ? (await read('rev-list', '--left-right', '--count', `${w.base}...HEAD`)).trim().split(/\s+/).map(Number) : []
    const m = behind ? await mergeCheck(w) : undefined
    const why = row.base && failed.get(row.base)
    return {
      ...row, ...(row.base && { behind, ahead }), dirty, ...(op && { op }), ...(m?.clean !== undefined && { clean: m.clean }),
      ...(m?.conflicts?.length && { conflicts: m.conflicts.slice(0, BRANCH_FILES).map(c => c.path), ...((m.more ?? 0) + m.conflicts.length > BRANCH_FILES && { more: (m.more ?? 0) + m.conflicts.length - BRANCH_FILES }) }),
      ...(arts.length && { artifacts: { n: arts.length, last: [...arts].sort((a, b) => b.at - a.at)[0].path } }),
      ...(why && { says: `fetching ${row.base}: ${why}` }),
    }
  } catch (e) {
    return { ...row, far: true, says: `git: ${names(e)}` }
  }
}

// an agent's: its own workspace and its workers', as its other reads (rpcGates.ts OWN_READS); a bot's: main.ts botReads
export async function wsOverview(o: { project?: string; ws?: string[]; only?: BranchOnly; from?: { ws?: unknown; tab?: unknown } } = {}): Promise<Overview> {
  const me = agentCaller(o.from)
  const live = state.workspaces.filter(w => {
    const p = state.projects.find(x => x.id === w.project)
    return !w.archived && !recHidden(w.id) && !!p && !p.kind && p.git !== false && (!o.project || p.id === o.project || p.name === o.project) && (!Array.isArray(o.ws) || o.ws.includes(w.id) || (!!w.name && o.ws.includes(w.name)))
  })
  const seen = me ? live.filter(w => w.id === me || w.from === me) : live
  const failed = new Map<string, Map<string, string>>()
  await Promise.all(state.projects.map(async p => {
    const wss = seen.filter(w => w.project === p.id && !w.host && w.codespace === undefined)
    if (wss.length && !p.host) failed.set(p.id, await fetched(p, wss))
  }))
  const rows: BranchRow[] = []
  const left = [...seen]
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let w = left.shift(); w; w = left.shift()) rows.push(await rowOf(w, failed.get(w.project) ?? new Map(), agentTab(o.from)?.id))
  }))
  return { rows: rows.filter(r => branchIs(r, o.only)).sort((a, b) => b.active - a.active), ...(live.length > seen.length && { others: live.length - seen.length }) }
}
