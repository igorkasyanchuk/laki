// F173: why a CI job failed, from its log: its runner (it stopped, was lost, ran out of disk), the network in a step that
// installs or fetches, tests this project knows as flaky (Project.flakes), or the code. Only what is sure is not the code: a
// test that prints ETIMEDOUT, one failed test nobody knows, a step Laki can't tell: code. Pure. said: Laki's own words
import { ciErrors } from './ciLog.ts'
import { type FailedTest, FAILS_MAX, testFails } from './testFails.ts'

export type CiWhy = { kind: 'runner' | 'network' | 'flaky' | 'code'; said: string; tests?: Flaky[] /* flaky: these, as the project has them */ }
type Flaky = { name: string; file?: string }
const CODE: CiWhy = { kind: 'code', said: '' }
const ERR = String.raw`^(?:##\[error\]|(?:npm |pnpm |yarn )?err(?:or|!)|.*\b(?:error|failed|fatal|cannot|ENOSPC)\b)`
const RUNNER: [RegExp, string][] = [
  [/^(?:##\[error\])?The (?:self-)?\S*\s?runner\b.*received a shutdown signal/i, 'its runner was shut down'],
  [/^(?:##\[error\])?The (?:self-)?\S*\s?runner\b.*lost communication with the server/i, 'its runner was lost'],
  [new RegExp(`${ERR}.*No space left on device`, 'i'), 'its runner ran out of disk'],
]
const NET = /\b(ECONNRESET|ETIMEDOUT|EAI_AGAIN)\b|(?:\bE|\bHTTP(?:Error)?(?:\/\d(?:\.\d)?)?:? |\bstatus(?: code)?[ :=]+|\berror: )(503|429)\b|\b(503)(?=:? Service Unavailable)|\b(429)(?=:? Too Many Requests)/i
const TRIES = /\bwarn(?:ing)?\b|\bretry(?:ing)?\b/i // it goes on after these
// what a step runs, by its own script (##[group]Run …, GitLab's $ …), else by its name
const FETCH = /\b(?:npm (?:ci|i|install)|pnpm (?:i|install|fetch)|yarn(?: install)?(?= |$)|bun (?:i|install)|pip3? (?:install|download)|uv (?:sync|pip|lock)|poetry install|bundle(?: install)?(?= |$)|gem install|cargo fetch|go mod download|composer install|apt(?:-get)? (?:update|install)|brew (?:update|install)|docker (?:pull|login)|git (?:clone|fetch|submodule)|curl|wget|actions\/(?:checkout|setup-[\w-]+|cache|download-artifact))/i
const NAMED = /^(?:set ?up|checkout|install|fetch|download|pull|restore|initialize containers)\b/i
const WORK = /\b(?:tests?|spec|build|lint|check|typecheck|tsc|make|jest|vitest|pytest|e2e)\b/i
const fetches = (s: string) => FETCH.test(s) && !WORK.test(s)

// each line's command: whether it's one that only installs or fetches
function inFetch(lines: string[]): boolean[] {
  let on = false
  return lines.map((l, i) => {
    const step = /^▸ (.*)/.exec(l)?.[1]
    if (step !== undefined) on = (NAMED.test(step) || fetches(step)) && !WORK.test(step)
    else if (l.startsWith('##[group]Run ')) {
      const end = lines.findIndex((x, j) => j > i && /^(?:shell: |with:$|##\[(?:end)?group\])/.test(x))
      on = fetches(lines.slice(i, end < 0 ? i + 1 : end).join('\n').slice(13))
    } else if (/^\$ \S/.test(l)) on = fetches(l)
    return on
  })
}

export function ciWhy(log: string, flakes: readonly Flaky[] = []): CiWhy {
  const lines = log.trimEnd().split('\n').map(l => l.slice(0, 2000))
  const fails = testFails(lines.join('\n'))
  if (fails) {
    const known = (t: FailedTest) => flakes.find(f => f.name === t.name.slice(0, 300) && (f.file === t.file || (!!f.file && !!t.file && t.file.endsWith(`/${f.file}`))))
    if (!fails.tests.length || fails.failed > fails.tests.length || fails.tests.length >= FAILS_MAX || !fails.tests.every(known)) return CODE
    return { kind: 'flaky', said: fails.tests.length === 1 ? 'a known flaky test' : `${fails.tests.length} known flaky tests`, tests: fails.tests.map(t => (f => ({ name: f.name, ...(f.file && { file: f.file }) }))(known(t)!)) }
  }
  for (const [re, said] of RUNNER) if (lines.some(l => re.test(l))) return { kind: 'runner', said }
  const fetch = inFetch(lines)
  const net = lines.findIndex((l, i) => fetch[i] && NET.test(l) && !TRIES.test(l))
  if (net < 0 || ciErrors(lines).some(i => !fetch[i])) return CODE // an error in a step that does more: that one may be why
  const m = NET.exec(lines[net])!
  return { kind: 'network', said: `the network, ${(m[1] ?? m[2] ?? m[3] ?? m[4]).toUpperCase()} while installing` }
}
// several failing jobs: none of them the code, else the code
export function ciWhyAll(all: CiWhy[]): CiWhy {
  if (!all.length || all.some(w => w.kind === 'code')) return CODE
  const tests = all.flatMap(w => w.tests ?? [])
  return { kind: all[0].kind, said: [...new Set(all.map(w => w.said))].join(', '), ...(tests.length && { tests }) }
}
