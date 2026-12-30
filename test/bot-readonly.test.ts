// A355: a bot at Ask me with "Read-only commands without asking": a command that only reads, decided on all of it, runs with
// no card, logged in its Activity, its output masked; each trick, a path outside its folders or a secret's file: the card.
// Off by default. laki_health's resources: the Mac's busiest processes, names alone
import assert from 'node:assert/strict'
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import type { AiMsg } from '../src/shared/types.ts'
import { plainWords, readOnlyCmd } from '../src/shared/readOnlyCmd.ts'
import { fresh, openrouter, reply, until } from './helpers.ts'

test('A355: readOnlyCmd: only what it knows in full; its paths back; every trick is a no', () => {
  const yes: [string, string[]][] = [
    ['pwd', []], ['ls -lah src', ['src']], ['ls', []], ["cat 'a file.txt'", ['a file.txt']], ['head -n 20 a.log', ['a.log']], ['head -20 a.log', ['a.log']], ['tail -n50 a.log b.log', ['a.log', 'b.log']],
    ['grep -in "two words" src/a.ts', ['src/a.ts']], ['cat a.log | grep -c ERROR', ['a.log']], ['cat a | sort -rn | uniq -c | head -5', ['a']], ["cut -d ',' -f 1,2 a.csv", ['a.csv']], ['du -sh -d 1 .', ['.']],
    ['ps -Ao pid,pcpu,rss,comm -r', []], ['ps -axo pid=,%mem -c', []], ['top -l 1 -n 10 -o cpu', []], ['lsof -nP -iTCP -sTCP:LISTEN', []], ['date +%s', []], ['sysctl -n hw.memsize', []], ['cat -- -odd', ['-odd']], ['wc -l a', ['a']],
  ]
  for (const [cmd, paths] of yes) assert.deepEqual(readOnlyCmd(cmd), paths, cmd)
  const no = [
    '', ' ', 'rm -rf a', 'ls; rm a', 'ls && rm a', 'ls & rm a', 'ls || rm a', 'ls\nrm a', 'ls > a', 'ls >> a', 'cat < a', 'cat <(ls)', 'ls 2>&1', 'ls $(rm a)', 'ls `rm a`', 'cat "$(rm a)"', 'cat "`rm a`"', 'cat $HOME/x', 'cat "$HOME/x"', 'ls ~', 'ls *', 'ls a?', 'ls [ab]', 'ls {a,b}',
    'cat a | tee b', 'cat a | sh', 'cat a |& cat', 'cat a |', '| cat a', 'PATH=. ls', 'env', 'printenv', 'set', 'env ls', '/bin/ls', './ls', 'l\\s', "ls '", 'ls "a', '(ls)', '! ls', 'ls # x', 'cat a\tb',
    'ps e', 'ps eww', 'ps -E', 'ps -e', 'ps aux', 'ps -ef', 'ps -o pid,args', 'ps -o command', 'ps -o pid -o environ', 'ps', 'sort -o a b', 'sort -no a b', 'sort --output=a b', 'sort -T /tmp a', 'uniq a b', 'date 010100002027', 'date -s x', 'hostname evil', 'sysctl kern.x=1', 'sysctl -w a=1', 'sysctl kern.procargs2.12',
    'tail -f a', 'tail -F a', 'top', 'top -l 0', 'top -l 5', 'vm_stat 1', 'grep -r x .', 'grep -R x .', 'grep -f p a', 'grep --include=x y', 'cat a -n', 'find . -delete', 'git log', 'awk 1 a', 'sed -n 1p a', 'xargs ls', 'curl x', 'less a', 'cat --help', 'ls --color', "cat ''", 'head -n x a', `ls ${'a'.repeat(1001)}`, 'cat "a\u200bb"', 'constructor', 'toString', '__proto__',
  ]
  for (const cmd of no) assert.equal(readOnlyCmd(cmd), undefined, JSON.stringify(cmd))
  assert.deepEqual(plainWords("a 'b c'd | e"), [['a', 'b cd'], ['e']])
})

test("A355: at Ask me with the switch on, a command that only reads runs with no card, masked and in its Activity; others, and with it off, ask; the Mac's processes by name", { skip: process.platform !== 'darwin' }, async t => {
  const fake = ['ghp', 'fakesecret'.repeat(4).slice(0, 36)].join('_') // a token's shape, made here
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: ['sk', 'or', 'v1', 'fake'].join('-') })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  writeFileSync(join(rig.repo, 'a.txt'), `line one\n${fake}\n`)
  writeFileSync(join(rig.repo, '.env'), 'X=1\n')
  writeFileSync(join(rig.home, 'outside.txt'), 'not yours')
  symlinkSync(join(rig.home, 'outside.txt'), join(rig.repo, 'link.txt'))
  // a linked folder: out/../a.txt is its parent's to the shell, never the repo's own a.txt
  mkdirSync(join(rig.home, 'else', 'in'), { recursive: true })
  writeFileSync(join(rig.home, 'else', 'a.txt'), 'not yours either')
  symlinkSync(join(rig.home, 'else', 'in'), join(rig.repo, 'out'))
  const b = await rig.rpc('botAdd', { name: 'Reader', projects: [p.id], level: 'ask' })
  const chat = `bot:${b.id}`
  const open = async () => ((await rig.rpc('aiState', { chat })).chat as AiMsg[]).findLast(m => m.ask?.perm && m.ask.picked === undefined)
  const answers = () => or.hits.at(-1)!.body.messages.at(-1).content as string
  // the command's card: denied here, so nothing past the list ever runs; or its result with none
  const run = async (cmd: string) => {
    or.answers.push(reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name: 'laki_bot_run', arguments: JSON.stringify({ cmd, cwd: rig.repo }) } }] }), reply({ content: 'Done.' }))
    let over = false
    const turn = rig.rpc('botAsk', { id: b.id, text: 'run it' }).finally(() => (over = true))
    const card = await until(async () => over || (await open()), `${cmd}: a card or its end`)
    if (over || card === true) return await turn, 'ran'
    await rig.rpc('aiAnswer', { chat, id: (card as AiMsg).ask!.id, n: (card as AiMsg).ask!.options.length - 1 })
    return await turn, 'asked'
  }
  assert.equal(await run('cat a.txt'), 'asked', 'off by default')
  const { port, token } = rig.info()
  const plain = await fetch(`http://127.0.0.1:${port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ method: 'botSet', params: { id: b.id, readOnly: true } }) }).then(x => x.json()) as { error?: string }
  assert.match(String(plain.error), /only Laki's window sets a bot's level/)
  await rig.rpc('botSet', { id: b.id, readOnly: true })
  assert.equal(await run('cat a.txt'), 'ran')
  const got = JSON.parse(answers()) as { exit: number; out: string }
  assert.equal(got.exit, 0)
  assert.match(got.out, /^line one\n/)
  assert.ok(!answers().includes(fake), 'masked')
  assert.equal(await run('cat a.txt | wc -l'), 'ran')
  for (const cmd of ['cat .env', 'cat link.txt', `cat ${join(rig.home, 'outside.txt')}`, 'cat ../outside.txt', 'cat out/../a.txt', 'cat nothere', 'cat a.txt; id', 'cat a.txt > b.txt', 'git status', 'ps e']) assert.equal(await run(cmd), 'asked', cmd)
  const acts = (await rig.rpc('botActs', { id: b.id })).acts as { kind: string; label: string }[]
  const ran = acts.filter(x => x.kind === 'run').map(x => x.label)
  assert.deepEqual(ran.toSorted(), ['cat a.txt', 'cat a.txt | wc -l'])
  // Laki's health: the busiest processes, by name: no arguments
  const r = await rig.rpc('resources')
  assert.ok(r.top.length >= 5)
  for (const x of r.top) assert.ok(x.pid > 0 && x.name && !/ --?\w/.test(x.name), x.name)
})
