// F122: the command that runs one failed test alone, by the runner whose output named it (testFails.ts), or the project's
// own (.laki.json's testOne, {file} and {name} put in quoted). Quoted for sh: a name is the test output's word, never the
// shell's; one with a line break or a control character gets none, nor one whose file isn't known (but go's: every package)
import type { FailedTest, Runner } from './testFails.ts'

const q = (s: string) => (/^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, "'\\''")}'`)
const re = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const file = (f: string) => (f.startsWith('-') ? `./${f}` : f)
export function testCmd(runner: Runner | undefined, t: FailedTest, own?: string): string | undefined {
  if (!t.name || /[\x00-\x1f\x7f]/.test(t.name + (t.file ?? ''))) return
  if (own?.trim()) return !t.file && own.includes('{file}') ? undefined : own.replace(/\{(file|name)\}/g, (_, k) => q(k === 'file' ? file(t.file!) : t.name))
  if (runner === 'go') return `go test ${t.file?.includes('/') ? q(`./${t.file.slice(0, t.file.lastIndexOf('/'))}`) : './...'} -run ${q(t.name.split('/').map(p => `^${re(p)}$`).join('/'))}`
  if (!runner || !t.file) return
  const f = q(file(t.file))
  const full = re(t.name.replaceAll(' › ', ' '))
  return {
    node: `node --test --test-name-pattern=${q(`${re(t.name)}$`)} ${f}`, // no ^: a nested one's whole name starts with its parents'
    jest: `npx jest ${f} -t ${q(`${full}$`)}`,
    vitest: `npx vitest run ${f} -t ${q(`${full}$`)}`,
    pytest: `pytest ${q(`${file(t.file)}::${t.name}`)}`,
    rspec: t.line ? `bundle exec rspec ${q(`${file(t.file)}:${t.line}`)}` : undefined,
  }[runner]
}

// F112: the command that runs whole test files: the project's own (testFiles, {files} put in quoted), else by the files'
// kind, for JavaScript by the runner package.json's test script names. None: the project has to say
export function filesCmd(files: string[], own?: string, script = ''): string | undefined {
  if (!files.length || files.some(f => /[\x00-\x1f\x7f]/.test(f))) return
  const all = files.map(f => q(file(f))).join(' ')
  if (own?.trim()) return own.includes('{files}') ? own.replaceAll('{files}', () => all) : undefined
  const every = (r: RegExp) => files.every(f => r.test(f))
  if (every(/_test\.go$/)) return `go test ${[...new Set(files.map(f => q(f.includes('/') ? `./${f.slice(0, f.lastIndexOf('/'))}` : '.')))].join(' ')}`
  if (every(/\.py$/)) return `pytest ${all}`
  if (every(/_spec\.rb$/)) return `bundle exec rspec ${all}`
  if (!every(/\.[cm]?[jt]sx?$/)) return
  if (/\bvitest\b/.test(script)) return `npx vitest run ${all}`
  if (/\bjest\b/.test(script)) return `npx jest --runTestsByPath ${all}`
  if (/\bnode\b.*--test\b/.test(script)) return `node --test ${all}`
}
