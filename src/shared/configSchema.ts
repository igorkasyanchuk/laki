// C66: .laki.json's keys, one table: what each takes and a line of words. docs/laki.schema.json (scripts/widget-schema.ts
// writes it) completes and checks them in an editor; configRead says what's misspelled, of the wrong kind or not JSON.
// Never a refusal: what's right still works. The daemon's (core.ts cfgRead); the window draws its strings alone
import type { ProjectConfig } from './types.ts'
import { nearest } from './usage.ts'

type Kind = 'string' | 'boolean' | 'strings' | 'map' | 'check' | 'skills'
type Key = { is: Kind; does: string } | { app: true } // app: Laki's own project settings' alone, never read from the file
// satisfies: a key ProjectConfig has and this doesn't, or the other way round, fails the typecheck
export const CONFIG_KEYS = {
  setup: { is: 'string', does: 'Runs once in each new worktree, before its agent starts: npm install' },
  teardown: { is: 'string', does: 'Runs before a worktree is deleted or archived' },
  suspend: { is: 'string', does: 'Runs once every agent of a workspace sleeps' },
  resume: { is: 'string', does: 'Runs as an agent of a sleeping workspace wakes' },
  run: { is: 'string', does: "The ▷ Run script, a dev server: npm run dev -- --port $PORT" },
  test: { is: 'string', does: "Run ▾'s and the Done check's tests" },
  lint: { is: 'string', does: "Run ▾'s and the Done check's lint" },
  format: { is: 'string', does: "Run ▾'s Format" },
  deploy: { is: 'string', does: "Run ▾'s Deploy" },
  expose: { is: 'string', does: 'Who may open a permanent tunnel: *@team.com' },
  env: { is: 'map', does: "Every session's environment variables" },
  copy: { is: 'strings', does: "Files git doesn't keep that a new worktree needs, as gitignore patterns: .env*" },
  clone: { is: 'strings', does: 'Folders cloned whole into a new worktree: node_modules' },
  ports: { is: 'map', does: "Names for the status bar's ports: { \"3000\": \"web\" }" },
  submodules: { is: 'boolean', does: "false: a new worktree's submodules aren't checked out" },
  branchPrefix: { is: 'string', does: "What its new worktrees' branches start with" },
  trailers: { is: 'strings', does: "Lines a Ship's commit ends with: Token: value" },
  ticket: { is: 'string', does: "A command that prints the workspace's ticket" },
  check: { is: 'check', does: 'The Done check: its steps and minutes' },
  skills: { is: 'skills', does: 'The skills its agents are given: allow, deny' },
  testOne: { is: 'string', does: 'Runs one failed test: {file} and {name} go in, quoted' },
  testFiles: { is: 'string', does: 'Runs whole test files: {files} goes in, quoted' },
  coverage: { is: 'string', does: "The LCOV report's path in the worktree: coverage/lcov.info" },
  buildOutput: { is: 'strings', does: 'Build folders a sweep may clear' },
  actions: { app: true },
  templates: { app: true },
  prompts: { app: true },
  mcp: { app: true },
  ticketTitle: { app: true },
  worktrees: { app: true },
  pr: { app: true },
  mergeMethod: { app: true },
  mergeText: { app: true },
  simulator: { app: true },
  layout: { app: true },
  workflows: { app: true },
} satisfies Record<keyof ProjectConfig, Key>
const KEYS = Object.entries(CONFIG_KEYS) as [string, Key][]

const text = { type: 'string' }
const texts = { type: 'array', items: text }
const SHAPE: Record<Kind, object> = {
  string: text,
  boolean: { type: 'boolean' },
  strings: texts,
  map: { type: 'object', additionalProperties: text },
  check: { type: 'object' },
  skills: { type: 'object', properties: { allow: texts, deny: texts }, additionalProperties: false },
}
export const CONFIG_SCHEMA = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: "Laki's .laki.json",
  description: "What a repository gives Laki: scripts, env and files for its workspaces. Laki runs none of it until you trust the file",
  type: 'object',
  properties: { $schema: text, ...Object.fromEntries(KEYS.flatMap(([k, x]) => ('is' in x ? [[k, { description: x.does, ...SHAPE[x.is] }]] : []))) },
  additionalProperties: false,
}

const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const WANTS: Record<Kind, string> = { string: 'text in quotes', boolean: 'true or false', strings: 'a list of texts', map: '{ "NAME": "text" }', check: 'an object', skills: '{ "allow": [], "deny": [] }' }
const fits = (is: Kind, v: unknown) => (is === 'string' || is === 'boolean' ? typeof v === is : is === 'strings' ? Array.isArray(v) && v.every(x => typeof x === 'string') : is === 'map' ? plain(v) && Object.values(v).every(x => typeof x === 'string') : plain(v))
export const configCheck = (c: Record<string, unknown>): string[] =>
  Object.entries(c).flatMap(([k, v]) => {
    if (k === '$schema') return []
    const key = Object.hasOwn(CONFIG_KEYS, k) ? CONFIG_KEYS[k as keyof typeof CONFIG_KEYS] : undefined
    const word = k.slice(0, 60)
    if (!key) return ((near: string | undefined) => [`${word}: no such key${near ? ` (did you mean ${near}?)` : ''}`])(nearest(k.toLowerCase(), KEYS.flatMap(([x, y]) => ('is' in y ? [x.toLowerCase()] : []))).flatMap(n => KEYS.filter(([x]) => x.toLowerCase() === n).map(([x]) => x))[0])
    if ('app' in key) return [`${word}: not read from the file, set it in Laki's settings of this project`]
    return fits(key.is, v) ? [] : [`${word}: ${WANTS[key.is]} goes here`]
  })
// where an unexpected token is (V8 names it with no position): the shortest start of the text that has it already. None: its end
function badAt(raw: string) {
  const has = (n: number) => { try { JSON.parse(raw.slice(0, n)) } catch (e) { return /^Unexpected token/.test((e as Error).message) } }
  if (!has(raw.length)) return raw.length
  let [ok, bad] = [0, raw.length]
  while (bad - ok > 1) (m => (has(m) ? (bad = m) : (ok = m)))((ok + bad) >> 1)
  return bad - 1
}
// the file as text: its keys ($schema left out, so an editor's line asks for no new trust) and what's wrong with it. Where
// the JSON breaks, never what's written there: an env value may be a secret
export function configRead(raw: string): { c: Record<string, unknown>; bad: string[] } {
  if (!raw) return { c: {}, bad: [] } // none, or not ours to read
  raw = raw.replace(/^\uFEFF/, '')
  let j: unknown
  try {
    j = JSON.parse(raw)
  } catch (e) {
    const at = Number(/position (\d+)/.exec((e as Error).message)?.[1] ?? badAt(raw))
    const before = raw.slice(0, at)
    const comma = /,\s*$/.test(before) && /^\s*[}\]]/.test(raw.slice(at))
    return { c: {}, bad: [`not valid JSON, so nothing in it is used: line ${before.split('\n').length}, column ${at - before.lastIndexOf('\n')}${comma ? ' (a comma after the last item)' : ''}`] }
  }
  if (!plain(j)) return { c: {}, bad: ['not a JSON object, so nothing in it is used'] }
  const { $schema: _, ...c } = j
  return { c, bad: configCheck(c) }
}
