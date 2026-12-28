// F172: do a Done check's failed tests fail on the commit the branch started from too (verify.ts; the project's
// check.baseFails)? Each is run alone there (testOne.ts), in a detached worktree in <data>/base/<project>, made as
// prove.ts' is (dependency folders cloned in, a port block of its own), kept for an hour between checks. Any doubt says no,
// so the agent hears of it as ever: another failure, no command to run one alone, a module that isn't there, a time out, a
// setup script that does more than install dependencies. ponytail: a test that fails there for another reason of the
// Mac's (a service that's down) reads as known; compare the two outputs if that's seen
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { type FailedTest, type TestFails, testFails } from '../shared/testFails.ts'
import type { Workspace } from '../shared/types.ts'
import { allocPort, git, log, projectConfig, state, wsLog } from './core.ts'
import { dir } from './dir.ts'
import { dropOld, makeOld, MISSING } from './prove.ts'
import { step } from './verify.ts'

export const BASE_TESTS = 10
const ALL_MIN = Number(process.env.LAKI_BASE_MIN) || 3 // for all of them; tests' shorter
const IDLE = 60 * 60e3
const KNOWN_MAX = 2000
const baseDir = () => join(dir, 'base')
// a setup script that only installs what's cloned in anyway
const DEPS_ONLY = /^\s*(npm (ci|i|install)|yarn( install)?|pnpm (i|install)|bun install|bundle install)( --?[\w=-]+)*\s*$/

const known = new Map<string, boolean>() // by base commit and test, while Laki runs
const made = new Map<string, { sha: string; ws: Workspace; idle?: NodeJS.Timeout }>() // by project
const lines = new Map<string, Promise<unknown>>() // one check at a time, a project
const keyOf = (sha: string, t: FailedTest) => `${sha}|${t.file ?? ''}|${t.name}`

async function dropBase(project: string) {
  clearTimeout(made.get(project)?.idle)
  made.delete(project)
  await dropOld(state.projects.find(p => p.id === project), join(baseDir(), project))
}
async function at(ws: Workspace, sha: string): Promise<Workspace> {
  const was = made.get(ws.project)
  if (was?.sha === sha && existsSync(was.ws.path)) return clearTimeout(was.idle), was.ws
  await dropBase(ws.project)
  const there = await makeOld(ws, join(baseDir(), ws.project), sha)
  made.set(ws.project, { sha, ws: there })
  return there
}
// the ones of these that fail there too; undefined: it can't be said. go: false as its check was stopped
export async function failsOnBase(ws: Workspace, f: TestFails, go: () => boolean): Promise<{ sha: string; tests: FailedTest[] } | undefined> {
  const setup = projectConfig(ws).setup
  if (ws.kind !== 'worktree' || ws.host || !f.tests.length || f.tests.length > BASE_TESTS || f.failed > f.tests.length || (setup?.trim() && !DEPS_ONLY.test(setup))) return
  const run = (lines.get(ws.project) ?? Promise.resolve()).then(() => look(ws, f, go))
  lines.set(ws.project, run.catch(() => {}))
  return run.catch(e => void wsLog(ws, `check: its failed tests weren't tried on the base: ${(e as Error).message}`))
}
async function look(ws: Workspace, f: TestFails, go: () => boolean) {
  const sha = await git(ws, 'merge-base', ws.base, 'HEAD')
  const end = Date.now() + ALL_MIN * 60e3
  const tests: FailedTest[] = []
  try {
    for (const t of f.tests) {
      const k = keyOf(sha, t)
      if (!known.has(k)) {
        if (!go()) return
        const left = (end - Date.now()) / 60e3
        if (!t.cmd || left <= 0) continue
        const there = { ...(await at(ws, sha)), port: allocPort() }
        const r = await step(there, 'prove', t.cmd, false, [], 'on the base', left)
        if (r.late || !go()) continue // nothing said, nothing kept
        if (known.size >= KNOWN_MAX) known.clear()
        known.set(k, r.code !== 0 && !MISSING.test(r.raw) && !!testFails(r.raw || r.out)?.tests.some(x => x.name === t.name))
      }
      if (known.get(k)) tests.push(t)
    }
  } finally {
    const m = made.get(ws.project)
    if (m) clearTimeout(m.idle), (m.idle = setTimeout(() => void dropBase(ws.project).catch(e => log(`base ${ws.project}: ${(e as Error).message}`)), IDLE).unref())
  }
  return { sha, tests }
}
// at a start (a daemon before this one's), and as a project goes
export async function baseTidy() {
  for (const id of existsSync(baseDir()) ? readdirSync(baseDir()) : [])
    if (!made.has(id) || !state.projects.some(p => p.id === id))
      await dropBase(id).catch(e => (log(`base ${id}: ${(e as Error).message}`), rmSync(join(baseDir(), id), { recursive: true, force: true })))
}
