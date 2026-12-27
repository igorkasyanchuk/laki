// E43: where a release stands, each row with its proof: what's merged, the build at hand, the dry run, the real run, its
// platforms, draft, page and Homebrew, and which Laki runs now. Nothing reads ready by an exit code alone: a build of
// another commit, a stage that never ran, GitHub not reached say so. Pure (release-run.ts `state` gathers the facts and
// prints it, its worker asks `missing`): test/release-state.test.ts
import type { Run, StageId } from './release-run.ts'

export type Build = { sha?: string; tree?: string; dirty?: boolean; version?: string; at?: string; from?: string }
export type RunFacts = Pick<Run, 'mode' | 'job' | 'status' | 'sha' | 'args' | 'stages'> & Partial<Pick<Run, 'version' | 'skips' | 'ask' | 'error' | 'draft' | 'live' | 'files' | 'endedAt'>> & { tree?: string; crashed?: boolean }
export type Facts = {
  main?: { sha: string; tree: string }
  prs?: string[] // merged since the last tag, "#28 title"
  build?: Build // dist's, in this checkout
  dry?: RunFacts
  real?: RunFacts
  page?: { state: 'draft' | 'live' | 'none' | 'away'; url?: string; checked?: string /* read signed out: what was wrong, '' for nothing */ }
  tap?: { version?: string } | 'away'
  now?: Build & { api?: number } // the daemon that runs
}
export type Row = { id: string; label: string; state: 'ok' | 'run' | 'wait' | 'bad' | 'skipped' | 'unknown' | 'todo'; words: string; proof?: string }

const PLATFORMS = [['mac-arm64', 'macOS Apple silicon'], ['mac-x64', 'macOS Intel'], ['linux-arm64', 'Linux arm64'], ['linux-x64', 'Linux x64']] as const
export const skippedOf = (args: string[]) => (args.find(a => a.startsWith('--skip='))?.slice(7).split(',') ?? []).filter(p => PLATFORMS.some(x => x[0] === p))
// E82: macOS Intel and Linux are made in every tenth minor only (0.120.0, 0.130.0, 1.0.0); a release between them is Apple
// silicon alone, unless --intel or --linux asks for the rest (a hotfix), or --skip names what to leave out itself. One
// npm works out by itself (a pre… bump, '' here) isn't due. The answer goes into the run's args, so its plan, report
// and state say what was left out
export const due = (v: string) => (([major, minor, patch]) => patch === 0 && minor % 10 === 0 && (major > 0 || minor >= 120))(v.split('-')[0].split('.').map(Number))
export function withPlatforms(args: string[], v: string): string[] {
  if (due(v) || args.some(a => a.startsWith('--skip='))) return args
  const off = PLATFORMS.map(p => p[0]).filter(p => p !== 'mac-arm64' && !args.includes(p === 'mac-x64' ? '--intel' : '--linux'))
  return off.length ? [...args, `--skip=${off.join(',')}`] : args
}
export const platformsOf = (args: string[]) => (off => ({ made: PLATFORMS.filter(p => !off.includes(p[0])).map(p => p[1]), left: PLATFORMS.filter(p => off.includes(p[0])).map(p => p[1]) }))(skippedOf(args))
// the stages this run was asked not to do: a platform left out, LAKI_SKIP_*, --no-upload, --from
const MAC: StageId[] = ['build', 'window', 'sheet', 'sign', 'verify', 'smoke', 'memory']
const FROM: Record<string, StageId> = { build: 'version', sign: 'sign', smoke: 'smoke', upload: 'files' }
export function unwanted(r: Pick<RunFacts, 'args' | 'skips' | 'stages'>): StageId[] {
  const off = skippedOf(r.args)
  const all = (os: string) => PLATFORMS.filter(p => p[0].startsWith(os)).every(p => off.includes(p[0]))
  const from = FROM[r.args.find(a => a.startsWith('--from='))?.slice(7) ?? '']
  const before = from ? r.stages.slice(0, r.stages.findIndex(s => s.id === from)).map(s => s.id) : []
  return [
    ...before,
    ...(all('mac') ? MAC : []),
    ...(off.includes('mac-arm64') ? (['memory'] as const) : []), // measured on this Mac's own build alone
    ...(all('linux') ? (['linux'] as const) : []),
    ...(r.args.includes('--no-upload') ? (['commit', 'upload'] as const) : []),
    ...(r.skips ?? []).flatMap((k): StageId[] => ({ LAKI_SKIP_UI: ['window' as const], LAKI_SKIP_MEM: ['memory' as const] })[k] ?? []),
    ...(r.args.includes('--sheet') || r.skips?.includes('LAKI_WITH_SHEET') ? [] : (['sheet'] as const)), // E113: only when asked for
    'publish', 'tap', // a run of their own
  ]
}
// the stages that should have been done and weren't, by what they left: an exit 0 says nothing of them
export const missing = (r: Pick<RunFacts, 'args' | 'skips' | 'stages'>): StageId[] => (no => r.stages.filter(s => s.state !== 'done' && !no.includes(s.id)).map(s => s.id))(unwanted(r))

const at8 = (s?: string) => s?.slice(0, 8) ?? '?'
function runRow(id: string, label: string, r: RunFacts | undefined, f: Facts): Row {
  if (!r) return { id, label, state: 'todo', words: id === 'dry' ? 'no rehearsal kept' : 'not started' }
  const proof = `${at8(r.sha)}${r.endedAt ? `, ${new Date(r.endedAt).toISOString().slice(0, 16).replace('T', ' ')} UTC` : ''}`
  if (r.crashed) return { id, label, state: 'bad', words: 'stopped without a word (its process is gone)', proof }
  if (r.status === 'running') return r.ask ? { id, label, state: 'wait', words: `waits for you: ${r.ask}`, proof } : { id, label, state: 'run', words: `${r.stages.filter(s => s.state === 'done').length} of ${r.stages.length} stages`, proof }
  if (r.status === 'failed' || r.status === 'stopped') return { id, label, state: 'bad', words: r.error ?? r.status, proof }
  const no = r.job === 'release' ? missing(r) : []
  if (no.length) return { id, label, state: 'bad', words: `not ready: ${no.join(', ')} didn’t run`, proof }
  if (r.tree && f.main && r.tree !== f.main.tree && r.status !== 'published') return { id, label, state: 'bad', words: `stale: of ${at8(r.sha)}, main is at ${at8(f.main.sha)}`, proof }
  return { id, label, state: 'ok', words: id === 'dry' ? 'a rehearsal: nothing left this Mac' : r.status === 'published' ? 'published' : r.status === 'built' ? 'built, not uploaded' : 'a draft', proof }
}
const buildSays = (b: Build | undefined, main: Facts['main']): Pick<Row, 'state' | 'words' | 'proof'> => {
  if (!b) return { state: 'todo', words: 'none in this checkout' }
  const proof = [b.version, at8(b.sha), b.at?.slice(0, 16).replace('T', ' ')].filter(Boolean).join(', ')
  if (!b.sha || !b.tree) return { state: 'unknown', words: 'it doesn’t say its commit', proof }
  if (b.dirty) return { state: 'bad', words: 'built with changes not committed', proof }
  if (!main) return { state: 'unknown', words: 'origin/main not known', proof }
  return b.tree === main.tree ? { state: 'ok', words: 'of main as it is', proof } : { state: 'bad', words: `stale: main is at ${at8(main.sha)}`, proof }
}
export function releaseState(f: Facts): { rows: Row[]; ready: boolean } {
  const r = f.real
  const plats = r && platformsOf(r.args)
  const page = f.page
  const v = r?.version
  const rows: Row[] = [
    { id: 'merged', label: 'Merged', ...(f.main ? { state: 'ok' as const, words: f.prs ? (f.prs.length ? f.prs.join(', ') : 'nothing since the last release') : 'its PRs not known', proof: `main at ${at8(f.main.sha)}` } : { state: 'unknown' as const, words: 'origin/main not known' }) },
    { id: 'build', label: 'Build here', ...buildSays(f.build, f.main) },
    runRow('dry', 'Rehearsed', f.dry, f),
    runRow('real', 'Release run', r, f),
    { id: 'platforms', label: 'Platforms', ...(plats ? { state: plats.left.length ? 'skipped' as const : 'ok' as const, words: [plats.made.join(', '), plats.left.length && `not in this release: ${plats.left.join(', ')}`].filter(Boolean).join('; ') } : { state: 'todo' as const, words: '' }) },
    { id: 'page', label: 'GitHub', ...(!r?.draft && !r?.live ? { state: 'todo' as const, words: '' } : !page || page.state === 'away' ? { state: 'unknown' as const, words: 'GitHub not reached' } : page.state === 'none' ? { state: 'bad' as const, words: 'no such release there' } : page.state === 'draft' ? { state: 'wait' as const, words: 'a draft: publish it', proof: page.url } : page.checked === '' ? { state: 'ok' as const, words: 'live, its downloads read signed out', proof: page.url } : { state: page.checked === undefined ? 'unknown' as const : 'bad' as const, words: `live, but not checked: ${page.checked ?? 'its downloads weren’t read'}`, proof: page.url }) },
    { id: 'tap', label: 'Homebrew', ...(r?.status !== 'published' ? { state: 'todo' as const, words: '' } : !f.tap || f.tap === 'away' ? { state: 'unknown' as const, words: 'the tap not reached' } : f.tap.version === v ? { state: 'ok' as const, words: `the cask is ${v}` } : { state: 'bad' as const, words: `the cask is ${f.tap.version ?? 'not there'}, not ${v}` }) },
    { id: 'now', label: 'Running now', ...(f.now ? { state: 'ok' as const, words: [f.now.version, f.now.sha && at8(f.now.sha), f.now.dirty && 'changes not committed', f.now.api && `API ${f.now.api}`].filter(Boolean).join(' · '), proof: f.now.from } : { state: 'unknown' as const, words: 'no Laki answered' }) },
  ]
  const of = (id: string) => rows.find(x => x.id === id)!.state
  return { rows, ready: of('real') === 'ok' && (r!.status !== 'published' || (of('page') === 'ok' && of('tap') === 'ok')) }
}
export const MARKS: Record<Row['state'], string> = { ok: '✓', run: '●', wait: '!', bad: '✗', skipped: '–', unknown: '?', todo: '○' }
export const stateText = (f: Facts, s = releaseState(f)) => [
  `Laki ${f.real?.version ?? ''}: ${s.ready ? (f.real!.status === 'published' ? 'live and checked' : 'ready to publish') : 'not ready'}`.replace(' :', ':'),
  ...s.rows.map(r => `${MARKS[r.state]} ${r.label.padEnd(12)} ${r.words}${r.proof ? `  (${r.proof})` : ''}`.trimEnd()),
].join('\n')
