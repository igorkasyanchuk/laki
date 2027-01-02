// The numbers the docs state, kept true (and a few source facts: OPEN's handlers, line lengths, any): AGENTS.md's API range, src/shared/AGENTS.md's achievements count, docs/api-history.md's last entry,
// and the themes count in docs/features.md and docs/guide.md (no daemon: in test:fast)
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { builtinModules } from 'node:module'
import { join } from 'node:path'
import { test } from 'node:test'
import { AGENT_SETTINGS_NO, AGENT_SETTINGS_OK, OPEN, REMOTE_KEYS, GATES, REMOTE_NO, SLACK_OK, TELEGRAM_OK } from '../src/daemon/gates.ts'
import { THEMES } from '../src/renderer/src/themes.ts'
import { ACHIEVEMENTS } from '../src/shared/achievements.ts'
import { mcpRuleOk } from '../src/shared/ask.ts'
import { GROUPS } from '../src/shared/tools.ts'
import { AGENT_NAMES, API } from '../src/shared/types.ts'
import { BACKUP_KEEP, BACKUP_PART, DATA_PLAIN, DATA_SECRETS } from '../src/daemon/dir.ts'

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')

test("the docs' numbers: API's range and last entry, the achievements, the themes", () => {
  const agents = read('AGENTS.md')
  assert.equal(Number(/what each `API` number added, 1 to (\d+)/.exec(agents)?.[1]), API, 'AGENTS.md: "1 to N" is src/shared/types.ts API')
  const last = read('docs/api-history.md').trimEnd().split('\n').reverse().find(l => /^\d+: /.test(l))
  assert.equal(Number(last?.split(':')[0]), API, "docs/api-history.md's last entry is API")
  assert.equal(Number(/the achievements \((\d+)\)/.exec(read('src/shared/AGENTS.md'))?.[1]), ACHIEVEMENTS.length, 'src/shared/AGENTS.md: achievements (N)')
  const looks = THEMES.filter(t => t.look).length
  assert.match(read('docs/features.md'), new RegExp(`\\b${THEMES.length} themes, ${looks} of which`), 'docs/features.md: N themes, M of which change shapes')
  assert.match(read('docs/guide.md'), new RegExp(`\\b${THEMES.length} themes\\b`), 'docs/guide.md: N themes')
})

// E12: every file or folder the daemon makes in the data folder is named on docs/trust.md; these say why they aren't: made
// again from something else, gone within a run, or the test rig's
const DATA_UNSAID = new Set([
  'ai', 'check', 'claude-plugin', 'cloudflared', 'gh-shim', 'hooks-late', 'login-path', 'models-cache.json', 'opencode', 'pi', 'scratch', 'shared-skills', 'shell', 'ssh', 'statusline', 'statusline.sh', 'tool-gates', // Laki's own plumbing: no words of yours
  'children.json', 'daemon.lock', 'hook-deliveries.json', 'mcp-share.key', 'net-proxy.json', 'pty.json', 'starts.json', // what runs now
  '.ext-', // F300: an extension being installed
  '.backup-', '.restore-', 'restore.json', 'trash', // a backup or a restore under way; Linux's Trash
  'flows', 'sessions', 'projects', // a run's scratch; an agent's own folders (an account's)
  'worktrees', // the first row: ~/.laki/worktrees
  'out.txt', 'opencode.db', '.claude.json', // an agent's own
  'screens-captured', 'test-disk-full', 'test-disk-low', 'test-load', 'test-slow-folder', // the rig's
])
test("docs/trust.md names what the daemon keeps in the data folder", () => {
  const page = read('docs/trust.md')
  const at = new URL('../src/daemon/', import.meta.url).pathname
  const found = new Map<string, string>()
  for (const f of readdirSync(at).filter(f => f.endsWith('.ts'))) for (const m of readFileSync(join(at, f), 'utf8').matchAll(/\bjoin\(dir, '([^'/]+)'/g)) found.set(m[1], f)
  assert.ok(found.size > 60, `${found.size} names? the scan found too few`)
  const named = (n: string) => [n, `${n}/`].some(x => page.includes(`\`${x}\``)) || page.includes(`\`${n}/`)
  assert.deepEqual([...found].filter(([n]) => !DATA_UNSAID.has(n) && !named(n)).map(([n, f]) => `${n} (${f})`), [], 'say on docs/trust.md what it holds (or why not, in DATA_UNSAID)')
  assert.deepEqual([...DATA_UNSAID].filter(n => !found.has(n)), [], 'DATA_UNSAID: gone from the code')
})

// E17: a laki_… tool named in a prompt or a doc is one there is (shared/tools.ts GROUPS): a removed or renamed one is
// taught to every agent otherwise
const NOT_TOOLS = new Set([
  'laki_more', // mcp.ts' own: the groups not listed at first
  'laki_yourname_bot', // a Telegram bot's name
  'laki_runs', 'laki_ended', // the metrics page's
  'laki_permission', // claude's permission tool (mcp.ts)
])
test('every laki_ tool named in the prompts and the docs is one of GROUPS', () => {
  const tools = new Set(Object.values(GROUPS).flatMap(g => g.tools))
  const files = ['src/daemon/bots.ts', 'src/daemon/skill.ts', 'src/daemon/ai.ts', 'src/shared/usage.ts', 'README.md', ...readdirSync(new URL('../docs', import.meta.url)).filter(f => f.endsWith('.md') && !['api-history.md', 'release-notes.md'].includes(f)).map(f => `docs/${f}`)]
  const gone = files.flatMap(f => {
    const text = f.endsWith('.ts') ? read(f).replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '') : read(f) // a comment may tell what was
    return [...new Set([...text.matchAll(/\blaki_[a-z0-9_]*[a-z0-9](?![a-z0-9_*])/g)].map(m => m[0]))].filter(n => !tools.has(n) && !NOT_TOOLS.has(n)).map(n => `${f}: ${n}`)
  })
  assert.deepEqual(gone, [], 'name the tool there is now, or say in NOT_TOOLS what it is')
})

// a sentence added in the middle of a bullet splits its list: the line after one ending in a period goes on in
// lowercase ("…, with *Stop*." then "a Dock and menu bar count…"). Put the new sentence at the bullet's end instead
test('docs/features.md: no bullet goes on in lowercase after a line that ends a sentence', () => {
  const lines = read('docs/features.md').split('\n')
  const bad = lines.flatMap((l, i) => (i && /^\s+[a-z]/.test(l) && /\.$/.test(lines[i - 1]) && /^(\s+\S|- )/.test(lines[i - 1]) ? [`${i + 1}: ${l.trim().slice(0, 60)}`] : []))
  assert.deepEqual(bad, [], 'a continuation line in lowercase after a period (a sentence inserted mid-list?)')
})

// every laki command (src/cli/main.ts' top-level cases) in the CLI's usage (src/shared/usage.ts: its own line, or an
// alternative on another's, laki daemon | stop) and in docs/guide.md; the plural or other spellings of one, and laki hook
// (agents' hooks call it, never people), are not commands of their own
const CLI_NOT_OWN = new Set(['hook', 'plans', 'presets', 'flows', 'workflow', 'widgets'])
test('every laki command in its usage and docs/guide.md', () => {
  const cmds = [...read('src/cli/main.ts').matchAll(/^ {4}case '([a-z-]+)':/gm)].map(m => m[1]).filter(c => !CLI_NOT_OWN.has(c))
  assert.ok(cmds.length > 40, `${cmds.length} commands found: has main.ts' switch moved?`)
  const [usage, guide] = [read('src/shared/usage.ts'), read('docs/guide.md')]
  const missing = (text: string) => cmds.filter(c => !new RegExp(`(laki|\\|) ${c}\\b`).test(text))
  assert.deepEqual(missing(usage), [], 'src/shared/usage.ts: a line for each (or an alternative on one: laki daemon | stop)')
  assert.deepEqual(missing(guide), [], "docs/guide.md: each in the CLI's table or its section")
})

// every agent Laki runs is named where people look first: the README's line under its title and docs/features.md
test('every agent (AGENT_NAMES) in the README and docs/features.md', () => {
  const [readme, features] = [read('README.md'), read('docs/features.md')]
  const hero = /<p align="center"><b>[^]*?<\/p>/.exec(readme)?.[0] ?? '' // its one-line pitch, the agents under it
  for (const name of Object.values(AGENT_NAMES)) {
    const word = new RegExp(`\\b${name}\\b`)
    assert.match(hero, word, `README.md's line under its title: ${name}`)
    assert.match(features, word, `docs/features.md: ${name}`)
  }
})

// no line over 1,000 characters in the daemon's, main's or the renderer's source: a diff, a review or a blame can't
// show one. Broken where it changes nothing: between items, or in a string with a line continuation (a backslash and a
// newline, which its value hasn't). iconPacks.ts (generated) is shared's, outside these
test('no line over 1,000 characters in src/daemon, src/main or src/renderer/src', () => {
  const long: string[] = []
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.tsx?$/.test(f) && f !== 'iconPacks.ts') readFileSync(p, 'utf8').split('\n').forEach((l, i) => l.length > 1000 && long.push(`${p}:${i + 1} (${l.length})`))
    }
  }
  for (const d of ['daemon', 'main', 'renderer/src']) walk(new URL(`../src/${d}/`, import.meta.url).pathname)
  assert.deepEqual(long, [], 'break these lines where it changes nothing: between items, or a string with a line continuation')
})

// type holes: ": any" and "as any" in src, counted with one regex, never above test/any-baseline.txt
test('no more any in src than test/any-baseline.txt', () => {
  const src = new URL('../src/', import.meta.url).pathname
  let n = 0
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.tsx?$/.test(f)) n += readFileSync(p, 'utf8').match(/:\s*any\b|\bas\s+any\b/g)?.length ?? 0
    }
  }
  walk(src)
  const base = Number(read('test/any-baseline.txt').trim())
  assert.ok(n <= base, `${n} ": any" or "as any" in src, the baseline ${base}: remove the any you added (a real type, unknown, a narrower one), or raise test/any-baseline.txt to ${n} on purpose in the same commit`)
})

// E20: Laki's own reads and writes in a storage folder go through daemon/storageIO.ts (no link followed, no FIFO waited
// on, plain files only): a line elsewhere in src/daemon with a raw fs call and a storage path is counted, never above
// test/storage-fs-baseline.txt (lower it as they move; raise it only on purpose, with why, in the same commit)
const STORAGE_FS = /\b(?:writeFileSync|readFileSync|copyFileSync|appendFileSync|openSync|rmSync|renameSync|mkdirSync|readFile|writeFile|copyFile|appendFile|rm|mkdir|cpSync|symlinkSync|linkSync)\(/
const storageFsCount = (files: { name: string; text: string }[]) => files.filter(f => f.name !== 'storageIO.ts').flatMap(f => f.text.split('\n')).filter(l => STORAGE_FS.test(l) && /storage|\.canvas\b|storageOf\(/.test(l) && !/^\s*\/\//.test(l)).length
test('E20: no more raw fs calls on storage paths in src/daemon than test/storage-fs-baseline.txt', () => {
  const d = new URL('../src/daemon/', import.meta.url).pathname
  const files = readdirSync(d).filter(f => f.endsWith('.ts')).map(name => ({ name, text: readFileSync(join(d, name), 'utf8') }))
  const n = storageFsCount(files)
  const base = Number(read('test/storage-fs-baseline.txt').trim())
  assert.ok(n <= base, `${n} raw fs calls on a storage folder's paths in src/daemon, the baseline ${base}: go through storageIO.ts (writeNoFollow, readIn, readStorage, createIn, inRoot), or raise the baseline on purpose`)
  assert.equal(storageFsCount([...files, { name: 'new.ts', text: "writeFileSync(join(ws.storage, 'x.json'), data)" }]), n + 1, 'a new one is counted')
})

// E25: the MCP tool rules the guide and the features list show are ones Laki takes
test("the docs' MCP tool rules are ones Settings accepts", () => {
  const eg = ['docs/guide.md', 'docs/features.md'].flatMap(f => [...read(f).matchAll(/`(?:deny|ask)\s+([^`]+)`/g)].map(m => m[1]))
  assert.ok(eg.length >= 3, `${eg.length} examples found`)
  assert.deepEqual(eg.filter(x => !mcpRuleOk(x)), [])
})

// E24: a button that calls a method remote access refuses shows on a phone and only fails there. Each file and method here
// is in test/remote-calls-baseline.txt with why a phone never meets it, both ways (names in the call's first argument, a
// ?: of two too, and a wrapper's parameter typed as method names: 'a' | 'b'). E28: every page but Settings' own files
const remoteCalls = (files: { name: string; text: string }[]) =>
  [...new Set(files.flatMap(f => [...f.text.matchAll(/\b(?:call|rpc|callAny|rpcAny)(?:<[^(]*?>)?\(([^,)]*)/g)].flatMap(m => [...m[1].matchAll(/'(\w+)'/g)].flatMap(x => (REMOTE_NO.has(x[1]) ? [`${f.name} ${x[1]}`] : [])))
    .concat([...f.text.matchAll(/: ('\w+'(?: \| '\w+')+)/g)].map(m => m[1].match(/\w+/g)!).filter(l => l.every(x => Object.hasOwn(GATES, x))).flatMap(l => l.filter(x => REMOTE_NO.has(x)).map(x => `${f.name} ${x}`)))))].sort()
test('E24: no button calls what remote access refuses, unless test/remote-calls-baseline.txt says why a phone never meets it', () => {
  const files = readdirSync(new URL('../src/renderer/src/', import.meta.url)).filter(f => /\.tsx$/.test(f) && !/^Settings/.test(f)).map(name => ({ name, text: read(`src/renderer/src/${name}`) }))
  const base = read('test/remote-calls-baseline.txt').split('\n').filter(l => l && !l.startsWith('#')).map(l => /^(\S+ \w+): \S/.exec(l)?.[1] ?? `${l} (no why)`)
  const now = remoteCalls(files)
  assert.deepEqual(now.filter(x => !base.includes(x)), [], "gate the button on the window bridge, or change the method's remote class (gates.ts); hidden on a phone: add it to test/remote-calls-baseline.txt with why")
  assert.deepEqual(base.filter(x => !now.includes(x)), [], 'gone from the code: take it out of test/remote-calls-baseline.txt')
  assert.deepEqual(remoteCalls([{ name: 'New.tsx', text: "a && call<{ x?: 1 }>(b ? 'goalClear' : 'goalSet', {}); api.call('state')" }]), ['New.tsx goalSet'], 'a new one is found')
  assert.deepEqual(remoteCalls([{ name: 'New.tsx', text: "const act = (method: 'botVaultRm' | 'state', o: object) => 1; type T = 'info' | 'device'" }]), ['New.tsx botVaultRm'], "a wrapper's names too, not any union")
})

// S85: a full-access method the phone's own page (Phone.tsx) calls only fails at Answer only: each has what keeps it away
// there (words of the source that must stay)
const PHONE_FULL: Record<string, [string, RegExp]> = {
  stopAll: ['src/renderer/src/Phone.tsx', /!api\.answerOnly && <StopAll /],
  noteNew: ['src/shared/talk.ts', /t\.kind === 'note' [^\n]*\n\s+if \(o\.answerOnly\) return \{ none/],
  settingsSet: ['src/shared/talk.ts', /t\.kind === 'note' [^\n]*\n\s+if \(o\.answerOnly\) return \{ none/], // the note named Voice, kept as it's made
  noteSave: ['src/shared/talk.ts', /t\.kind === 'note' [^\n]*\n\s+if \(o\.answerOnly\) return \{ none/],
}
const fullCalls = (text: string) => [...new Set([...text.matchAll(/\b(?:call|rpc|callAny|rpcAny)(?:<[^(]*?>)?\(([^,)]*)/g)].flatMap(m => [...m[1].matchAll(/'(\w+)'/g)].map(x => x[1])).filter(m => Object.hasOwn(GATES, m) && GATES[m as keyof typeof GATES].remote === 'full'))].sort()
test('S85: a full-access call in Phone.tsx is behind api.answerOnly', () => {
  assert.deepEqual(fullCalls(read('src/renderer/src/Phone.tsx')), Object.keys(PHONE_FULL).sort(), 'gate it on api.answerOnly and add it to PHONE_FULL (or take out the one gone)')
  for (const [m, [f, re]] of Object.entries(PHONE_FULL)) assert.match(read(f), re, `${m}: what keeps it from an answer-only phone is gone`)
  assert.deepEqual(fullCalls("api.call('wsRm', { id }); call('state')"), ['wsRm'], 'a new one is found')
})

// E2: empty catches in the renderer ('.catch(() => {})', any spacing), held to test/quiet-catch-baseline.txt both ways:
// a click's refusal shown nowhere is a bug; a background call's says why in a comment
test('no more empty catches in the renderer than test/quiet-catch-baseline.txt', () => {
  const src = new URL('../src/renderer/src/', import.meta.url).pathname
  let n = 0
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.tsx?$/.test(f)) n += readFileSync(p, 'utf8').match(/\.catch\(\s*\(\s*\)\s*=>\s*\{\s*\}\s*\)/g)?.length ?? 0
    }
  }
  walk(src)
  const base = Number(read('test/quiet-catch-baseline.txt').trim())
  assert.ok(n <= base, `${n} empty catches in src/renderer/src, the baseline ${base}: a new empty catch in the renderer: tell the user (toast the error) or, for a background call, say why in a comment and raise test/quiet-catch-baseline.txt in the same commit`)
  assert.ok(n >= base, `${n} empty catches in src/renderer/src, the baseline ${base}: fewer, good: lower test/quiet-catch-baseline.txt to ${n} in the same commit`)
})

// E47: a test's temp folder is test/tmp.ts' tmp(t, name), which removes it; the ones made on their own (a module's own
// data folder, before the daemon's code loads) held to test/tmp-baseline.txt both ways
test('no more mkdtempSync in the tests than test/tmp-baseline.txt: tmp(t, name)', () => {
  const n = readdirSync(new URL('.', import.meta.url).pathname).filter(f => f.endsWith('.test.ts')).reduce((n, f) => n + read(`test/${f}`).split('mkdtemp' + 'Sync(').length - 1, 0)
  const base = Number(read('test/tmp-baseline.txt').trim())
  assert.ok(n <= base, `${n} mkdtempSync calls in test/*.test.ts, the baseline ${base}: use tmp(t, name) of test/tmp.ts, which removes it`)
  assert.ok(n >= base, `${n}, the baseline ${base}: fewer, good: lower test/tmp-baseline.txt to ${n} in the same commit`)
})

// T14: the api table's handlers whose params are typed ((p: In<typeof fn>), or a shape of their own): their calls get
// params and results checked. Never fewer than this floor (raise it as more are typed; lower it only on purpose)
const TYPED_MIN = 453
test(`main.ts' api: ${TYPED_MIN} handlers with typed params at least`, () => {
  const table = read('src/daemon/main.ts').split('\nconst api = {')[1].split('\n} satisfies Record<string, Handler>')[0]
  // (p: In<typeof fn>), (p: { … }), ({ caller, ...p }: In<…> & { … }), (p: Parameters<…>[1]): a type after the params;
  // () => …: none to check
  const n = table.match(/^  \w+: (async )?(\(\)|\((_?p|\{[^}]*\}): (In<typeof [\w.]+>|\{[^}]*\}|Parameters<typeof [\w.]+>\[\d\])[^)]*\)) =>/gm)?.length ?? 0
  assert.ok(n >= TYPED_MIN, `${n} handlers with typed params, the floor ${TYPED_MIN}: type the params of the one you changed (p: In<typeof fn>), or lower TYPED_MIN on purpose`)
})

// T14: a daemon call by a name made at run time (conn.ts rpcAny, the window's callAny) skips the typecheck's name and
// params: kept to the few that must, never above this ceiling (lower it as they go; raise it only on purpose)
// core.ts is the model and keeps growing: past CORE_MAX lines, put the new code in a topic module of its own (ship.ts,
// archive.ts, wrapBox.ts, gitFence.ts, stateSave.ts, openIn.ts, hosts.ts…), as src/daemon/AGENTS.md lists them. Lowering it is always fine, in the same commit
const CORE_MAX = 4600
test(`core.ts: ${CORE_MAX} lines at most`, () => {
  const n = readFileSync(new URL('../src/daemon/core.ts', import.meta.url), 'utf8').split('\n').length - 1
  assert.ok(n <= CORE_MAX, `core.ts has ${n} lines, CORE_MAX ${CORE_MAX}: put the new code in a topic module of its own (src/daemon/AGENTS.md), or move some out`)
})

// the other files that keep growing: past each one's MAX lines, put the new code in a module of its own (main.ts:
// pwaServe.ts, remoteLine.ts and the like, src/daemon/AGENTS.md; Settings.tsx: a Settings*.tsx section; App.tsx: an
// App*.tsx part or a hook (appRoutes.ts, appFloats.ts, pageZoom.ts); Workflows.tsx: WorkflowsInspector.tsx and the like;
// styles.css: a lazy page's own file). Lowering one is always fine, in the same commit
const MAX_LINES: [string, number][] = [
  ['src/daemon/main.ts', 2600], // MAIN_MAX
  ['src/renderer/src/Settings.tsx', 3070], // SETTINGS_MAX
  ['src/renderer/src/App.tsx', 2400], // APP_MAX
  ['src/renderer/src/styles.css', 4500], // STYLES_MAX
  ['src/renderer/src/panels.tsx', 3150], // a dialog opened now and then: panelsRare.tsx (F271)
  ['src/renderer/src/Workflows.tsx', 2400], // the inspector: WorkflowsInspector.tsx (E3)
  ['src/daemon/workflow.ts', 2950],
  ['src/daemon/ai.ts', 2700],
]
for (const [f, max] of MAX_LINES)
  test(`${f}: ${max} lines at most`, () => {
    const n = read(f).split('\n').length - 1
    assert.ok(n <= max, `${f} has ${n} lines, its max ${max}: put the new code in a module of its own, or move some out`)
  })

// the rig's clock: LAKI_NOW is read only by shared/clock.ts (clockSet: the rig's daemon alone), never a module of its own
test('LAKI_NOW is read only through shared/clock.ts', () => {
  const src = new URL('../src/', import.meta.url).pathname
  const bad: string[] = []
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.tsx?$/.test(f) && p.slice(src.length) !== 'shared/clock.ts' && /env\.LAKI_NOW|['"`]LAKI_NOW['"`]/.test(readFileSync(p, 'utf8'))) bad.push(p.slice(src.length)) // a read, not a comment's word
    }
  }
  walk(src)
  assert.deepEqual(bad, [], 'read the clock (shared/clock.ts now) instead')
})

const RPC_ANY_MAX = 10
test(`rpcAny and callAny: ${RPC_ANY_MAX} uses at most`, () => {
  const src = new URL('../src/', import.meta.url).pathname
  const own = new Set(['shared/conn.ts', 'renderer/src/api.ts', 'shared/api.ts']) // where they're made and said
  let n = 0
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.tsx?$/.test(f) && !own.has(p.slice(src.length))) n += readFileSync(p, 'utf8').match(/\b(rpcAny|callAny)\b/g)?.length ?? 0
    }
  }
  walk(src)
  assert.ok(n <= RPC_ANY_MAX, `${n} uses of rpcAny or callAny in src, the ceiling ${RPC_ANY_MAX}: call rpc or call by a name the typecheck knows, or raise RPC_ANY_MAX on purpose`)
})

// every bare import in src (static, dynamic, require; a package's subpath counts as the package) is one package.json
// names, or node's own or electron: one that only arrives through another package (katex through mermaid) must be named
// too, so an update of that one can't take it away. ObjC.import(…) in JXA strings isn't one
test("src imports only packages package.json names", () => {
  const pkg = JSON.parse(read('package.json'))
  const have = new Set([...Object.keys(pkg.dependencies), ...Object.keys(pkg.devDependencies), ...Object.keys(pkg.optionalDependencies), 'electron', ...builtinModules])
  const src = new URL('../src/', import.meta.url).pathname
  const bad: string[] = []
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.[cm]?[tj]sx?$/.test(f))
        for (const m of readFileSync(p, 'utf8').matchAll(/^\s*(?:import|export)\b[^;'"`]*?\bfrom\s*['"]([^'"\s]+)['"]|^\s*import\s*['"]([^'"\s]+)['"]|(?<![.\w])(?:import|require)\(\s*['"]([^'"\s]+)['"]\s*\)/gm)) {
          const spec = (m[1] ?? m[2] ?? m[3]).replace(/\?.*$/, '')
          if (/^[./]/.test(spec) || spec.startsWith('node:')) continue
          const name = spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/')
          if (!have.has(name)) bad.push(`${p.slice(src.length)}: ${spec}`)
        }
    }
  }
  walk(src)
  assert.deepEqual(bad, [], "name each in package.json (the version the lock already has), or don't import it")
})

// SECURITY.md's paragraph on what settings an agent can change, by their names in Settings, against gates.ts
const CAN: Record<string, string[]> = { 'the theme': ['theme'], fonts: ['fontFamily', 'fontSize', 'uiFont'], 'the accent': ['accent'], corners: ['radius'], density: ['density'], glass: ['glass'], icons: ['iconPack'], "the sidebar's rows": ['sideStyle', 'rowMarks'], 'the rail': ['railOrder', 'railHide'], 'where the tabs are': ['tabsAt'], 'the status bar': ['statusBar'], 'saved layouts': ['layouts'], "the Reader's switch": ['reader'] }
const CANT: Record<string, string[]> = { 'Global memory': ['memory'], "workflows' variables": ['flowVars'], 'where storage folders and worktrees go': ['storageDir', 'worktrees'], notifications: ['notify', 'notifyOn'], env: ['env'], profiles: ['presets'], 'the phone webhook': ['webhook'], 'extension folders': ['widgetDirs', 'widgetDev'], 'PR prompts': ['prPrompts'], actions: ['actions'], 'prompt templates': ['templates'], "Laki AI's": ['ai', 'aiEndpoint'], voice: ['voice'], keys: ['keys', 'cmdKeys'], '*When everything is done*': ['whenDone'], 'the Done check': ['doneCheck'], 'Recording mode': ['recording'], '*Guess my next prompt*': ['nextPrompt'], 'keep awake': ['keepAwake'], 'how long storage files, archived workspaces and pasted images are kept': ['storageDays', 'archivedDays', 'imageDays'], "memory's compaction": ['memoryCompact'], updates: ['updateCheck', 'updateDelay'], 'the background picture': ['background'] }
test("SECURITY.md: the settings it says an agent can and can't change are gates.ts'", () => {
  const para = /- An agent can change only ([\s\S]*?)\n- /.exec(read('SECURITY.md'))?.[1].replace(/\s+/g, ' ') ?? ''
  const [can, cant] = para.split('Every other setting is yours')
  assert.ok(cant, "SECURITY.md: the paragraph's two halves")
  for (const [name, keys] of Object.entries(CAN)) {
    assert.ok(can.includes(name), `SECURITY.md says an agent can change ${name}`)
    for (const k of keys) assert.ok(AGENT_SETTINGS_OK.has(k) && !AGENT_SETTINGS_NO.has(k) && !REMOTE_KEYS.test(k), `${name}: ${k} is an agent's (AGENT_SETTINGS_OK)`)
  }
  for (const [name, keys] of Object.entries(CANT)) {
    assert.ok(cant.includes(name), `SECURITY.md says an agent can't change ${name}`)
    for (const k of keys) assert.ok(!AGENT_SETTINGS_OK.has(k) && (AGENT_SETTINGS_NO.has(k) || REMOTE_KEYS.test(k)), `${name}: ${k} is the user's`)
  }
})

// S5: an OPEN method runs with no caller looked up, so one that names a workspace or a tab (p.ws, p.tab, p.id with findWs)
// (a findWs or core.ws… call's) would read or act on any workspace for any agent: it goes in FROM or CALLER (its gate decides), or is named here with why
const OPEN_NAMES: Record<string, string> = {
  unread: "a tab's ● mark, the app's own view state",
  seen: "a tab's ● mark, the app's own view state",
  showDone: "a tab's ✕ on its finish, the app's own view state",
  baseBranches: "a project's branch names (Changes' base menu): no file, no diff",
  prLabels: "the repo's label names (the PR menu's): no workspace's work",
  tabWake: 'a sleeping tab woken as a pane looks at it: nothing read, nothing typed',
  resize: "the connection's own size of a tab it attached",
  detach: "the connection's own attach of a tab",
  widgetTools: "the extensions' tools a workspace's agents get: names, no data",
  prRefresh: "a workspace's PR asked again now (as every one already is): nothing returned but whether it was",
}
test("S5: OPEN handlers that name a workspace or a tab are justified (OPEN_NAMES) or in FROM or CALLER", () => {
  const src = read('src/daemon/main.ts')
  const open = OPEN
  const api = src.slice(src.indexOf('\nconst api = {'), src.indexOf('\n} satisfies Record<string, Handler>'))
  const parts = api.split(/\n(?= {2}(?:async )?['"]?(\w+)['"]?\??\s*[:(])/)
  const named: string[] = []
  for (let i = 1; i < parts.length; i += 2)
    if (open.has(parts[i]) && (/\bp\??\.(ws|tab)\b/.test(parts[i + 1]) || (/\bp\??\.id\b/.test(parts[i + 1]) && /findWs|\bcore\.ws\w*\(/.test(parts[i + 1])))) named.push(parts[i])
  assert.ok(named.length, 'the scan finds what it looks for')
  assert.deepEqual(named.filter(k => !OPEN_NAMES[k]), [], 'OPEN handlers naming a workspace or a tab: move them to FROM (and AGENT_OWN, readsOwn) or say why in OPEN_NAMES')
  assert.deepEqual(Object.keys(OPEN_NAMES).filter(k => !named.includes(k)), [], "OPEN_NAMES' stale names (no longer OPEN, or no longer naming one)")
})

// AGENTS.md is read into every agent's session: the root stays a map (its Files rows live in each folder's AGENTS.md),
// and every source file of the daemon, main and shared is named somewhere an agent reads
test('AGENTS.md: the root at most 20,000 bytes; every .ts in src/daemon, src/main and src/shared named in an AGENTS.md or docs/dev', () => {
  const root = new URL('..', import.meta.url).pathname
  assert.ok(statSync(join(root, 'AGENTS.md')).size <= 20_000, `AGENTS.md is ${statSync(join(root, 'AGENTS.md')).size} bytes: move a folder's details to its own AGENTS.md`)
  const walk = (d: string): string[] => readdirSync(join(root, d), { withFileTypes: true }).flatMap(e => (e.name === 'node_modules' || e.name.startsWith('.') || ['dist', 'out'].includes(e.name) ? [] : e.isDirectory() ? walk(join(d, e.name)) : e.name === 'AGENTS.md' ? [join(d, e.name)] : []))
  const docs = [...walk('.'), ...(readdirSync(join(root, 'docs/dev'), { recursive: true }) as string[]).filter(f => f.endsWith('.md')).map(f => `docs/dev/${f}`)].map(read).join('\n') // its pages and their topics' files
  const missing = ['src/daemon', 'src/main', 'src/shared'].flatMap(d => readdirSync(join(root, d)).filter(f => f.endsWith('.ts')).filter(f => !docs.includes(`${d.slice(4)}/${f}`) && !new RegExp(`[\`(]${f.replace('.', '\\.')}\\b`).test(docs)).map(f => `${d}/${f}`))
  assert.deepEqual(missing, [], 'name each in its folder\'s AGENTS.md (a row of its table) or the docs/dev page of its part')
})

// each folder's Files table: a row (or a mention) for every source file in it, and no row for one that's gone
test("each folder's AGENTS.md names every source file in it, and no row names a file that's gone", () => {
  const root = new URL('..', import.meta.url).pathname
  for (const d of ['bin', 'scripts', 'src/cli', 'src/daemon', 'src/main', 'src/preload', 'src/ptyhost', 'src/renderer/src', 'src/shared']) {
    const md = read(`${d}/AGENTS.md`)
    const files = readdirSync(join(root, d), { withFileTypes: true }).filter(e => e.isFile() && /\.(tsx?|css|[cm]?js|sh|swift|json)$/.test(e.name)).map(e => e.name)
    assert.deepEqual(files.filter(f => !new RegExp(`[\`/ (]${f.replace(/\./g, '\\.')}\\b`).test(md)), [], `${d}/AGENTS.md: add a row (| \`${d}/<file>\` | what |)`)
    const rows = [...md.matchAll(/^\| `([^`]+)` \|/gm)].map(m => m[1]).filter(f => !f.endsWith('/'))
    assert.deepEqual(rows.filter(f => !existsSync(join(root, f))), [], `${d}/AGENTS.md: rows for files that are gone`)
  }
})

test("docs: the theme and look counts features.md and the guide state are themes.ts' (THEMES, and those with a look)", () => {
  const themes = readFileSync(new URL('../src/renderer/src/themes.ts', import.meta.url), 'utf8').split('export const THEMES')[1].split('\n]')[0]
  const total = [...themes.matchAll(/\bid: '[\w-]+'/g)].length
  const looks = new Set([...themes.matchAll(/\blook: '([\w-]+)'/g)].map(m => m[1])).size
  const files = readdirSync(new URL('../src/renderer/src/looks/', import.meta.url)).filter(f => f.endsWith('.css')).map(f => f.slice(0, -4))
  assert.ok(total > 50 && looks > 50, `${total} themes, ${looks} looks read`)
  assert.equal(files.filter(f => f !== 'frosted').length, looks, 'a look file for each look a theme names (frosted: a Design)')
  const features = readFileSync(new URL('../docs/features.md', import.meta.url), 'utf8')
  assert.match(features, new RegExp(`\\b${total} themes, ${looks} of which change shapes`), 'docs/features.md')
  const guide = readFileSync(new URL('../docs/guide.md', import.meta.url), 'utf8')
  assert.match(guide, new RegExp(`\\b${total} themes\\b`), 'docs/guide.md')
  assert.match(guide, new RegExp(`\\b${looks} that also change shapes`), 'docs/guide.md: its looks')
})


// E48: what the docs say about where code is: no line numbers (they move), helper.md's `path` `symbol` pairs in their files,
// ticks.ts' header the loops there are
const lineRefs = (text: string) => text.match(/\b[\w-]+\.tsx?:\d+/g) ?? []
const lostPairs = (text: string, file: (p: string) => string) => [...text.matchAll(/`(src\/[\w./-]+\.tsx?)` `(\w+)`/g)].filter(m => !new RegExp(`\\b(?:function|const|let|class) ${m[2]}\\b`).test(file(m[1]))).map(m => `${m[1]} ${m[2]}`)
const loopsSaid = (header: string) => [...header.matchAll(/^\/\/ {3}(\w+) +\d+ (?:s|min|h) +(?:pause|slow|keep) /gm)].map(m => m[1]).sort()
test('docs/dev and AGENTS.md: no file.ts:123; helper.md names what is there; ticks.ts lists every loop', () => {
  const root = new URL('..', import.meta.url).pathname
  const pages = [...(readdirSync(join(root, 'docs/dev'), { recursive: true }) as string[]).filter(f => f.endsWith('.md')).map(f => `docs/dev/${f}`), ...['AGENTS.md', ...['bin', 'build', 'scripts', 'test', 'src/cli', 'src/daemon', 'src/main', 'src/preload', 'src/ptyhost', 'src/renderer/src', 'src/shared'].map(d => `${d}/AGENTS.md`)].filter(f => existsSync(join(root, f)))]
  assert.deepEqual(pages.flatMap(f => lineRefs(read(f)).map(x => `${f}: ${x}`)), [], 'name the function instead: lines move')
  assert.deepEqual(lostPairs(read('docs/dev/helper.md'), read), [], "docs/dev/helper.md: not in that file now")
  const files = (readdirSync(join(root, 'src/daemon')) as string[]).filter(f => f.endsWith('.ts'))
  const loops = files.flatMap(f => [...read(`src/daemon/${f}`).matchAll(/\bregister\('(\w+)'/g)].map(m => m[1])).sort()
  assert.deepEqual(loopsSaid(read('src/daemon/ticks.ts')), [...new Set(loops)], "ticks.ts' header: a line for each register(), none for one that's gone")
  // the checks themselves
  assert.deepEqual(lineRefs('see core.ts:285 and `core.ts` `x`'), ['core.ts:285'])
  assert.deepEqual(lostPairs('`src/a.ts` `up`, `src/a.ts` `gone`', () => 'async function up() {}'), ['src/a.ts gone'])
  assert.deepEqual(loopsSaid('//   aTick  2 s    pause  x\n//   bTick 6 h slow   y\n// Not here: z'), ['aTick', 'bTick'])
})

// docs/dev: what an agent reads before changing a part, a page per part, each split by topic into a folder of its own
// (docs/dev/<part>/): no file over 40 KB, and every topic's file linked from its part's page, the index
test('docs/dev: no file over 40 KB; every topic file linked from its index', () => {
  const dev = new URL('../docs/dev/', import.meta.url).pathname
  const all = (readdirSync(dev, { recursive: true }) as string[]).filter(f => f.endsWith('.md'))
  assert.deepEqual(all.filter(f => statSync(join(dev, f)).size > 40 * 1024), [], 'split it by its headings or bold leads (docs/dev/<part>/<topic>.md)')
  const unlinked = all.filter(f => f.includes('/')).filter(f => !(i => existsSync(i) && readFileSync(i, 'utf8').includes(`](${f})`))(join(dev, `${f.split('/')[0]}.md`)))
  assert.deepEqual(unlinked, [], 'a line for each in its part\'s index: - [Topic](<part>/<topic>.md): what is in it')
})

// a name in backticks in docs/dev and the AGENTS.md files is in the code: a renamed one is renamed there too
const NOT_OURS = new Set(['effectiveAppearance' /* AppKit's */])
test('docs/dev and AGENTS.md: every camelCase name in backticks is in the code', () => {
  const root = new URL('..', import.meta.url).pathname
  const walk = (d: string, re: RegExp): string[] => readdirSync(join(root, d), { withFileTypes: true }).flatMap(e => (e.name === 'node_modules' || e.name.startsWith('.') || ['dist', 'out'].includes(e.name) ? [] : e.isDirectory() ? walk(join(d, e.name), re) : re.test(e.name) ? [join(d, e.name)] : []))
  const code = [...['src', 'scripts', 'native', 'test', 'build', 'bin'].flatMap(d => walk(d, /\.(tsx?|[mc]?js|swift|sh|css|json|html)$/)).filter(f => !f.endsWith('docs.test.ts')), 'electron.vite.config.ts', 'package.json', 'tsconfig.json']
  const names = new Set(code.flatMap(f => read(f).match(/[A-Za-z_$][\w$]*/g) ?? []))
  const gone = [...walk('docs/dev', /\.md$/), ...walk('.', /^AGENTS\.md$/)].flatMap(f =>
    [...read(f).matchAll(/`([a-z][a-z0-9]*(?:[A-Z][a-z0-9]*)+)(?:\(\))?`/g)].map(m => m[1]).filter(n => !names.has(n) && !NOT_OURS.has(n)).map(n => `${f}: ${n}`))
  assert.deepEqual(gone, [], "give it the name it has now, or leave it out (not Laki's own: NOT_OURS)")
})

test('docs/trust.md says what Cloud live sends while you speak, as long as there is one', () => {
  if (!/liveEngine\?:.*'cloud'|LiveEngine = .*'cloud'/.test(read('src/shared/types.ts'))) return
  const row = read('docs/trust.md').split('\n').find(l => l.startsWith('|') && l.includes('Cloud live')) ?? ''
  for (const w of ['openrouter.ai', 'speaking', 'vocabulary', 'files', 'Live transcription']) assert.ok(row.includes(w), `its row names ${w}`)
})

// SECURITY.md's Telegram levels against gates.ts' TELEGRAM_OK: each method the chat may call has the words people say for
// it, and none of them is in the list of what's never Telegram's (a new method there: give it its words here)
const TG_WORDS: Record<string, RegExp> = {
  botAskWait: /\bwaiting for you\b/i, aiQuestion: /\bLaki AI\b/i, aiMerge: /\bmerge/i, aiRelay: /\byour own words\b/i, answer: /\banswers? asks\b/i, branches: /\bbranch(es)?\b/i, chatRead: /\breply\b/i, chatSearch: /\bsearch\b/i, diff: /\bdiff\b/i, dndSet: /\bDo not disturb\b/i,
  prAct: /\bmerge/i, screen: /\bscreen\b/i, send: /\bmessages?\b/i, state: /\bstate\b/i, stopAll: /\bstop/i, voiceText: /\bvoice\b/i, wsNew: /\bworkspace\b/i,
}
test("SECURITY.md: no method TELEGRAM_OK allows is called never Telegram's", () => {
  const sec = read('SECURITY.md').replace(/\s+/g, ' ')
  const never = /\. ([^.]*) are never Telegram's/.exec(sec)?.[1]
  assert.ok(never, "SECURITY.md's Telegram section: its \"… are never Telegram's\" sentence")
  for (const m of Object.keys(TELEGRAM_OK)) {
    assert.ok(TG_WORDS[m], `TELEGRAM_OK's ${m}: give it its words in test/docs.test.ts TG_WORDS and say what it does in SECURITY.md's Telegram section`)
    const said: string | undefined = never.split(/,| and /).map(x => x.trim()).find(x => TG_WORDS[m].test(x) && !/\b(any other|other)\b/i.test(x))
    assert.equal(said, undefined, `SECURITY.md says "${said}" is never Telegram's, but TELEGRAM_OK allows ${m} (${TELEGRAM_OK[m]})`)
  }
})

// E35: Slack's the same: each method SLACK_OK allows is said in SECURITY.md's Slack section, in none of what's never
// Slack's, and one of Telegram's Control level isn't in it
test("SECURITY.md: every method SLACK_OK allows is in the Slack section, none is called never Slack's", () => {
  const sec = (/### Slack\n([^]*?)\n### /.exec(read('SECURITY.md'))?.[1] ?? '').replace(/\s+/g, ' ')
  const never = /\. ([^.]*) are never Slack's/.exec(sec)?.[1]
  assert.ok(never, "SECURITY.md's Slack section: its \"… are never Slack's\" sentence")
  const does = sec.replace(never, '')
  for (const m of SLACK_OK) {
    assert.ok(TG_WORDS[m]?.test(does), `SLACK_OK's ${m}: say what it does in SECURITY.md's Slack section (its words: TG_WORDS)`)
    const said: string | undefined = never.split(/,| and /).map(x => x.trim()).find(x => TG_WORDS[m].test(x) && !/\b(any other|other)\b/i.test(x))
    assert.equal(said, undefined, `SECURITY.md says "${said}" is never Slack's, but SLACK_OK allows ${m}`)
  }
  assert.deepEqual(Object.keys(TELEGRAM_OK).filter(m => TELEGRAM_OK[m] === 'control' && SLACK_OK.has(m)), ['stopAll'], 'a Control act: only every turn stopped, with its count')
  assert.match(read('src/daemon/main.ts'), /slackHooks\.call = [^]{0,400}!SLACK_OK\.has\(method\)/, 'the gate reads it')
})

// the guide's project memory numbers are the code's (shared/types.ts MEMORY_MAX: each list, the learned one's oldest going past it)
test('guide: project memory as MEMORY_MAX says', async () => {
  const { MEMORY_MAX } = await import('../src/shared/types.ts')
  const guide = read('docs/guide.md')
  assert.ok(guide.includes(`two lists of ${MEMORY_MAX} each`) && guide.includes(`past ${MEMORY_MAX} the oldest goes`), `docs/guide.md: Project memory's lists are ${MEMORY_MAX} each`)
})

// E21: every name a daemon module puts in the data folder (join(dir, '<name>'), dir: dir.ts' own or dataDir()'s, or
// join(dataDir(), '<name>')) is in one of
// DATA_SECRETS (an agent's Read never sees it), BACKUP_KEEP (a backup carries it) or DATA_PLAIN (neither); a name made
// from a template (`quota-${x}`) by its fixed start
test('E21: every data-folder name in src/daemon is a secret, backed up or plain', () => {
  const glob = (g: string) => new RegExp(`^${g.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`)
  const lists = [...DATA_SECRETS, ...BACKUP_KEEP, ...BACKUP_PART, ...DATA_PLAIN]
  const listed = (n: string, prefix: boolean) => lists.some(g => glob(g).test(n) || (prefix && g.startsWith(n)))
  const unlisted = (srcs: [string, string][]) => {
    const out: string[] = []
    for (const [f, s] of srcs) {
      const own = /import \{[^}]*\bdir\b[^}]*\} from '\.\/dir\.ts'/.test(s) || /const dir = dataDir\(\)/.test(s)
      for (const m of s.matchAll(/join\(\s*(dir|dataDir\(\))\s*,\s*(['`])([^'`$/]+)(\$\{)?/g)) if ((own || m[1] !== 'dir') && !listed(m[3], !!m[4])) out.push(`${m[3]} (${f})`)
    }
    return [...new Set(out)]
  }
  const root = new URL('../src/daemon/', import.meta.url).pathname
  assert.deepEqual(unlisted(readdirSync(root).filter(f => f.endsWith('.ts')).map(f => [f, readFileSync(join(root, f), 'utf8')])), [], 'classify each: dir.ts DATA_SECRETS, BACKUP_KEEP or DATA_PLAIN')
  assert.deepEqual(unlisted([['x.ts', "import { dir } from './dir.ts'\nconst f = join(dir, 'brand-new.json')"]]), ['brand-new.json (x.ts)'], 'a new name fails')
  assert.deepEqual(unlisted([['y.ts', "const dir = dataDir()\nconst f = join(dir, 'early.log'), g = join(dataDir(), 'other.json')"]]), ['early.log (y.ts)', 'other.json (y.ts)'], 'through dataDir() too')
})

// R386: Node holds AbortSignal.any's sources weakly: a timeout made in its list goes at the next GC and never fires, so a
// server that stops answering holds its call (a client's webhooks, Telegram's poll) until Laki restarts
test('no AbortSignal.timeout inside AbortSignal.any: conn.ts abortAfter holds it', () => {
  const bad = readdirSync(new URL('../src', import.meta.url), { recursive: true })
    .map(String)
    .filter(f => /\.tsx?$/.test(f) && f !== join('shared', 'conn.ts'))
    .flatMap(f => read(`src/${f}`).split('\n').flatMap((l, i) => (/AbortSignal\.any\(.*AbortSignal\.timeout\(/.test(l) ? [`src/${f}:${i + 1}`] : [])))
  assert.deepEqual(bad, [], 'abortAfter(ms, signal) from src/shared/conn.ts')
})

// call is handed on by itself (addProject(api.call, …), useAskPop): unbound it reads the window's desktop off nothing and throws
test('api.ts: call is bound to its connection', () => {
  assert.match(read('src/renderer/src/api.ts'), /^    this\.call = this\.call\.bind\(this\)/m)
})
