// F118: Laki's shell tabs mark their commands (OSC 133) with nothing set up: the real /bin/zsh and /bin/bash, each with a
// HOME of its own, read as Laki keeps them (attach's cmds)
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { connect, fresh, until } from './helpers.ts'

async function shellTab(t: TestContext, shell: string, files: Record<string, string>, env?: Record<string, string>, off = false) {
  const rig = await fresh(t, { env })
  for (const [f, text] of Object.entries(files)) mkdirSync(join(rig.home, f, '..'), { recursive: true }), writeFileSync(join(rig.home, f), text)
  await rig.rpc('settingsSet', { termShell: shell, ...(off && { shellMarks: false }) })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'sh' })
  const tab = await until(async () => (await rig.rpc('state')).tabs.find((x: { workspace: string }) => x.workspace === ws.id), 'its shell')
  const app = await connect(rig)
  t.after(() => app.close())
  const cmds = async () => ((await app.call('attach', { tab: tab.id, cols: 100, rows: 30 })).cmds ?? []) as { cmd?: string; out?: number; exit?: number }[]
  const at = () => until(async () => (await cmds()).some(c => c.out === undefined), 'a prompt with its mark')
  const type = async (s: string) => rig.rpc('input', { tab: tab.id, data: `${s}\r` })
  // typed once a prompt is up, until it ended: the commands kept so far
  const run = async (s: string) => {
    await at()
    const n = (await cmds()).filter(c => c.exit !== undefined).length
    await type(s)
    return until(async () => (l => (l.length > n ? l : undefined))((await cmds()).filter(c => c.exit !== undefined)), `${s} to end`) as Promise<{ cmd?: string; exit?: number }[]>
  }
  const said = async (s: string, re: RegExp) => (await run(s), until(async () => re.exec(await rig.screen(`${ws.id}/${tab.id}`)), `${re} on the screen`))
  return { rig, ws, tab, cmds, type, run, said, screen: () => rig.screen(`${ws.id}/${tab.id}`) }
}
const list = (l: { cmd?: string; exit?: number }[]) => l.map(c => [c.cmd, c.exit])
const zsh = { skip: !existsSync('/bin/zsh') && 'no /bin/zsh here' }

test('F118 zsh: marks and exit codes from the first command; its own files, ZDOTDIR and history as without it, none changed', zsh, async t => {
  const files = { '.zshenv': 'export FROM_ENV=1\n', '.zprofile': 'export PATH="$HOME/mine:$PATH"\n', '.zshrc': "alias hi='echo alias-$FROM_ENV'\nPROMPT='%# '\nreturn\necho never\n" }
  const s = await shellTab(t, '/bin/zsh', files)
  assert.deepEqual(list(await s.run('true')), [['true', 0]])
  assert.deepEqual(list(await s.run('(exit 3)')).at(-1), ['(exit 3)', 3])
  await s.type('') // an empty line, and one of two pipes: no command, one command
  assert.equal((await s.run('echo a | cat')).length, 3)
  await s.said('hi', /^alias-1/m)
  await s.said('echo "zdot=[${ZDOTDIR-none}] left=[${LAKI_ZDOTDIR-none}]"', /^zdot=\[none\] left=\[none\]/m)
  await s.said('echo "path=${PATH%%:*}"', new RegExp(`^path=${s.rig.home}/mine`, 'm'))
  await s.said('[[ -o login ]] && echo "login=yes hist=$HISTFILE"', new RegExp(`^login=yes hist=(?!${s.rig.data})`, 'm'))
  for (const [f, text] of Object.entries(files)) assert.equal(readFileSync(join(s.rig.home, f), 'utf8'), text)
  assert.equal(statSync(join(s.rig.data, 'shell/zsh/.zshenv')).mode & 0o777, 0o600)
})

test('F118 zsh: a ZDOTDIR of yours, in the environment or by your .zshenv, is read and kept', zsh, async t => {
  const s = await shellTab(t, '/bin/zsh', { '.zshenv': 'export ZDOTDIR="$HOME/cfg"\n', 'cfg/.zshrc': "PROMPT='mine> '\n" })
  await s.said('echo "zdot=$ZDOTDIR"', new RegExp(`mine> [\\s\\S]*^zdot=${s.rig.home}/cfg`, 'm'))
  // the environment's (Settings' env)
  mkdirSync(join(s.rig.home, 'other'))
  writeFileSync(join(s.rig.home, 'other/.zshrc'), "PROMPT='other> '\n")
  await s.rig.rpc('settingsSet', { env: { ZDOTDIR: join(s.rig.home, 'other') } })
  const tab = await s.rig.rpc('tabNew', { ws: s.ws.id, preset: 'shell' })
  await until(async () => (await s.rig.screen(`${s.ws.id}/${tab.id}`)).includes('other> '), 'its prompt')
  await s.rig.rpc('input', { tab: tab.id, data: 'echo "zdot=$ZDOTDIR"\r' })
  await until(async () => (await s.rig.screen(`${s.ws.id}/${tab.id}`)).includes(`\nzdot=${s.rig.home}/other`), 'yours')
})

test('F118 zsh: another integration there: one set of marks, its own', zsh, async t => {
  const s = await shellTab(t, '/bin/zsh', { '.zshrc': "PROMPT='%# '\nprecmd() { print -n '\\e]133;D;'$?'\\a\\e]133;A\\a\\e]133;B\\a' }\npreexec() { print -n '\\e]133;C\\a' }\n" })
  await s.run('true')
  await s.said('echo "mine=${precmd_functions[(I)_laki*]}${preexec_functions[(I)_laki*]}"', /^mine=00/m)
})

test('F118 bash: marks and exit codes, macOS’s 3.2 too; a login bash’s files, PROMPT_COMMAND and $_ as without it; nothing of its own in a file', { skip: !existsSync('/bin/bash') && 'no /bin/bash here' }, async t => {
  const files = { '.bash_profile': 'export PATH="$HOME/mine:$PATH"\nalias hi="echo alias-ok"\nPS1="\\$ "\nPROMPT_COMMAND=\'last=$?;\'\nreturn 0\n' }
  const s = await shellTab(t, '/bin/bash', files, { BASH_SILENCE_DEPRECATION_WARNING: '1' })
  assert.deepEqual(list(await s.run('true')), [['true', 0]])
  assert.deepEqual(list(await s.run('sh -c "exit 3"')).at(-1), ['sh -c "exit 3"', 3])
  await s.said('echo "last=$last"', /^last=3/m) // yours sees the exit code
  await s.type('')
  await s.said('hi', /^alias-ok/m)
  assert.equal((await s.cmds()).filter(c => c.out !== undefined).length, 4, 'an empty line is none')
  await s.said('echo "path=${PATH%%:*}"', new RegExp(`^path=${s.rig.home}/mine`, 'm'))
  await s.run('echo one two')
  await s.said('echo "arg=$_"', /^arg=two/m)
  await s.run('{ echo in; echo out; } > made.txt; for i in 1 2; do echo $i; done | cat >> made.txt')
  assert.equal(readFileSync(join(s.ws.path, 'made.txt'), 'utf8'), 'in\nout\n1\n2\n')
  for (const [f, text] of Object.entries(files)) assert.equal(readFileSync(join(s.rig.home, f), 'utf8'), text)
})

test('F118: off in Settings: no marks, nothing written', zsh, async t => {
  const s = await shellTab(t, '/bin/zsh', { '.zshrc': "PROMPT='mine> '\n" }, undefined, true)
  await until(async () => (await s.screen()).includes('mine> '), 'its prompt')
  await s.type('echo "up=${ZDOTDIR-none}"')
  await until(async () => (await s.screen()).includes('\nup=none'), 'it ran')
  assert.deepEqual(await s.cmds(), [])
  assert.ok(!existsSync(join(s.rig.data, 'shell')))
})
