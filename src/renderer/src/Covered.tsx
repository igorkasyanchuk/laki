// F24: an LCOV report over a diff (shared/lcov.ts): each added line marked as a test ran it, none did, or the file changed
// since; a file's `14/18 tested`, which puts an ask for the rest into the agent's prompt. It only reads a report that's
// there: no test is run, and nothing waits for one
import { useEffect, useMemo, useState } from 'react'
import { askTests, askTestsAll, type Coverage, covered, type DiffCov, diffCov } from '../../shared/lcov'
import { changeLine, type DiffLine, type FileDiff } from './Diff'
import { ago } from './Info'
import type { PanelApi } from './SidePanel'
import './covered.css'

const added = (l: DiffLine) => l.new !== undefined && !l.ctx && changeLine(l)
export type Covers = { report: Coverage | null; cls: (path: string, l: DiffLine) => string; pill: (path: string, fd: FileDiff | undefined) => React.ReactNode }
// on: the diff's new side is the worktree as it is now (not a PR's, a past turn's); files: the diff's
export function useCoverage(api: Pick<PanelApi, 'coverage' | 'toPrompt'>, files: { path: string }[] | undefined, on: boolean): Covers {
  const [c, setC] = useState<Coverage | null>(null)
  useEffect(() => {
    let live = true
    if (!on || !api.coverage || !files?.length) return setC(null)
    api.coverage(files.slice(0, 500).map(f => f.path)).then(r => live && setC(r), () => live && setC(null))
    return () => void (live = false)
  }, [files, on])
  const by = useMemo(() => new Map(Object.entries(c?.files ?? {}).map(([p, f]) => [p, { hit: new Set(f.hit), miss: new Set(f.miss), f }])), [c])
  return {
    report: c,
    cls: (path, l) => (x => (!x || !added(l) ? '' : x.hit.has(l.new!) ? (x.f.old ? ' cov-old' : ' cov-hit') : x.miss.has(l.new!) ? (x.f.old ? ' cov-old' : ' cov-miss') : ''))(by.get(path)),
    pill: (path, fd) => {
      const f = by.get(path)?.f
      const n = f && fd && covered(fd.lines.flatMap(l => (added(l) ? [l.new!] : [])), f)
      if (!f || !n?.of) return null
      const from = `${c!.path}, ${ago(c!.at)}`
      if (f.old) return <span className="cov-pill old" data-tip={`${from}: older than this change, so run the tests again`}>old coverage</span>
      if (!n.missed.length) return <span className="cov-pill" data-tip={`Every added line it knows, a test ran (${from})`}>{n.hit}/{n.of} tested</span>
      return (
        <button type="button" className="cov-pill miss" data-tip={`Ask for tests on these lines: into the agent's prompt, you send it (${from})`} onClick={e => (e.stopPropagation(), void api.toPrompt(askTests(path, n.missed)))}>
          {n.hit}/{n.of} tested
        </button>
      )
    },
  }
}

// U49: the whole diff's, for Review's head: files in the order drawn, their lines
export function useDiffCov(c: Coverage | null, files: { path: string }[], byFile: Map<string, FileDiff>): DiffCov | undefined {
  return useMemo(() => (c ? diffCov(files.map(f => [f.path, byFile.get(f.path)?.lines.flatMap(l => (added(l) ? [l.new!] : [])) ?? []] as const), c) : undefined), [c, files.map(f => f.path).join('\n'), byFile])
}
// 112/140 tested · next ↓: the next block no test ran (u), and an ask for tests on all of them in one
export function CovTotal({ n, report, onNext, toPrompt }: { n?: DiffCov; report: Coverage | null; onNext: () => void; toPrompt: PanelApi['toPrompt'] }) {
  if (!n || !report || (!n.of && !n.stale)) return null
  const from = `${report.path}, ${ago(report.at)}${n.stale ? `; ${n.stale} file${n.stale === 1 ? '' : 's'} changed after it, not counted` : ''}`
  if (!n.of) return <span className="cov-pill old" data-tip={`${from}: run the tests with coverage again`}>old coverage</span>
  if (!n.left.length) return <span className="cov-pill" data-tip={`Every added line it knows, a test ran (${from})`}>{n.hit}/{n.of} tested</span>
  return (
    <span className="cov-total">
      <button type="button" className="cov-pill miss" data-tip={`Go to the next added lines no test ran (u; ⇧U the ones before). ${from}`} onClick={onNext}>
        {n.hit}/{n.of} tested · next ↓
      </button>
      <button type="button" className="link small" data-tip={`Ask for tests on all ${n.of - n.hit} lines: into the agent's prompt, you send it`} onClick={() => void toPrompt(askTestsAll(n.left))}>
        Ask for tests
      </button>
    </span>
  )
}
