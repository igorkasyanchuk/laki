// F24: an LCOV report over a diff (shared/lcov.ts): each added line marked as a test ran it, none did, or the file changed
// since; a file's `14/18 tested`, which puts an ask for the rest into the agent's prompt. It only reads a report that's
// there: no test is run, and nothing waits for one
import { useEffect, useMemo, useState } from 'react'
import { askTests, type Coverage, covered } from '../../shared/lcov'
import { changeLine, type DiffLine, type FileDiff } from './Diff'
import { ago } from './Info'
import type { PanelApi } from './SidePanel'

const added = (l: DiffLine) => l.new !== undefined && !l.ctx && changeLine(l)
export type Covers = { cls: (path: string, l: DiffLine) => string; pill: (path: string, fd: FileDiff | undefined) => React.ReactNode }
// on: the diff's new side is the worktree as it is now (not a PR's, a past turn's); files: the diff's
export function useCoverage(api: Pick<PanelApi, 'coverage' | 'toPrompt'>, files: { path: string }[] | undefined, on: boolean): Covers {
  const [c, setC] = useState<Coverage | null>(null)
  useEffect(() => {
    let live = true
    if (!on || !api.coverage || !files?.length) return setC(null)
    api.coverage(files.slice(0, 500).map(f => f.path)).then(r => live && setC(r), () => live && setC(null))
    return () => void (live = false)
  }, [files, on])
  return useMemo(() => {
    const by = new Map(Object.entries(c?.files ?? {}).map(([p, f]) => [p, { hit: new Set(f.hit), miss: new Set(f.miss), f }]))
    return {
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
  }, [c, api])
}
