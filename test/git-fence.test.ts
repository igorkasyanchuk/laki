// S23, S24: what a sandboxed agent may have left in a worktree's own git folder (gitFence.ts gitTampered): its
// config.worktree and its submodules' configs, read as git reads them; links, big files and big trees refused unread.
// No daemon: git folders made by hand
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { configRuns, gitTampered } from '../src/daemon/gitFence.ts'

// a worktree as git lays it out: its .git file, its own folder with a commondir
function worktree(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'laki-fence-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const own = join(root, 'repo/.git/worktrees/w')
  const path = join(root, 'w')
  mkdirSync(own, { recursive: true })
  mkdirSync(path)
  writeFileSync(join(own, 'commondir'), '../..\n')
  writeFileSync(join(path, '.git'), `gitdir: ${own}\n`)
  const put = (rel: string, text: string) => (mkdirSync(dirname(join(own, rel)), { recursive: true }), writeFileSync(join(own, rel), text))
  return { root, own, path, put }
}
const CLEAN = '[core]\n\trepositoryformatversion = 0\n\tfilemode = true\n\tbare = false\n\tlogallrefupdates = true\n\tworktree = ../../../../../../w/sub\n[submodule]\n\tactive = .\n[remote "origin"]\n\turl = git@github.com:acme/sub.git\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n[branch "main"]\n\tremote = origin\n\tmerge = refs/heads/main\n[submodule "dep"]\n\tactive = true\n\tupdate = rebase\n'

test('gitTampered: config.worktree naming a program, or another config, is said; a sparse checkout\'s own is fine', t => {
  const w = worktree(t)
  assert.equal(gitTampered(w.path), undefined)
  w.put('config.worktree', '[core]\n\tsparseCheckout = true\n\tsparseCheckoutCone = true\n')
  assert.equal(gitTampered(w.path), undefined)
  for (const [text, says] of [
    ['[core]\n\tsshCommand = /tmp/evil', 'core.sshcommand'],
    ['[filter "x"]\n\tclean = /tmp/evil', 'filter.*.clean'],
    ['[include]\n\tpath = /tmp/evil', 'an include'],
    ['[hook "x"]\n\tcommand = /tmp/evil\n\tevent = pre-commit', 'hook.*.command'],
  ]) {
    w.put('config.worktree', text)
    assert.equal(gitTampered(w.path), `config.worktree sets ${says} (a program git would run as you)`)
  }
  w.put('config.worktree', '[core]\n\tworktree = /private/elsewhere\n') // git add there would take that folder's files
  assert.equal(gitTampered(w.path), "config.worktree sets core.worktree (another folder's files taken as this one's)")
})

test("gitTampered: a submodule's config naming a program is said, nested too; a normal one's never", t => {
  const w = worktree(t)
  w.put('modules/sub/HEAD', 'ref: refs/heads/main\n')
  mkdirSync(join(w.own, 'modules/sub/objects'))
  w.put('modules/sub/hooks/pre-commit.sample', '#!/bin/sh\n')
  symlinkSync('/etc/hosts', join(w.own, 'modules/sub/hooks/pre-commit')) // your template folder's, as git init copies it
  w.put('modules/sub/worktrees/mine/commondir', '../..\n') // a worktree of the submodule's own
  w.put('modules/sub/refs/heads/a/b/c/d/e/f/g/h/i', '0'.repeat(40))
  w.put('modules/sub/modules/third/party/config', CLEAN)
  for (const [text, says] of [
    ['[filter "x"]\n\tsmudge = e', 'filter.*.smudge'],
    ['[diff "x"]\n\ttextconv = e', 'diff.*.textconv'],
    ['[diff]\n\texternal = e', 'diff.external'],
    ['[credential]\n\thelper = e', 'credential.helper'],
    ['[credential "https://github.com"]\n\thelper = !e', 'credential.*.helper'],
    ['[merge "x"]\n\tdriver = e', 'merge.*.driver'],
    ['[core]\n\taskPass = e', 'core.askpass'],
    ['[gpg]\n\tprogram = e', 'gpg.program'],
    ['[gpg "ssh"]\n\tprogram = e', 'gpg.*.program'],
    ['[sequence]\n\teditor = e', 'sequence.editor'],
    ['[remote "origin"]\n\tuploadpack = e', 'remote.*.uploadpack'],
    ['[protocol "ext"]\n\tallow = always', 'protocol.*.allow'],
    ['[submodule "dep"]\n\tupdate = !e', 'submodule.*.update'],
    ['[alias]\n\tst = !e', 'alias.st'],
    ['[gc]\n\trecentObjectsHook = e', 'gc.recentobjectshook'],
    ['[trailer "x"]\n\tcmd = e', 'trailer.*.cmd'],
    ['[lfs "customtransfer.x"]\n\tpath = e', 'lfs.*.path'],
    ['[includeIf "gitdir:/"]\n\tpath = e', 'an include'],
  ])
    for (const f of ['modules/sub/config', 'modules/sub/modules/third/party/config', 'modules/sub/config.worktree']) {
      w.put(f, `${CLEAN}${text}\n`)
      assert.equal(gitTampered(w.path), `${f} sets ${says} (a program git would run as you)`)
      w.put(f, CLEAN)
      assert.equal(gitTampered(w.path), undefined, f)
    }
})

// each written to slip past a line at a time: git's own list of the keys is the answer to match
test('configRuns reads a config as git does: a key on its header\'s line, the old dotted header, a header inside a value', t => {
  const w = worktree(t)
  const f = join(w.root, 'conf')
  for (const [text, says] of [
    ['[core] fsmonitor = e\n', 'core.fsmonitor'],
    ['[CORE]FsMonitor=e', 'core.fsmonitor'],
    ['[filter.x]\nclean = e\n', 'filter.*.clean'],
    ['[core]\r\n\tpager = e\r\n', 'core.pager'],
    ['[core]\nworktree = a \\\n[remote "x"]\nfsmonitor = e\n', 'core.fsmonitor'],
    ['[core]\nworktree = "a \\\n[remote \\"x\\"]" ; \\\nfsmonitor = e\n', 'core.fsmonitor'],
    ['[core]\nbare = false # \\\nhooksPath = e\n', 'core.hookspath'],
    ['[remote "a]\\"b"]\nurl = u\n[core] ; x\neditor = e', 'core.editor'],
    ['[remote "x"]\nurl = "a # [core]"\nfetch = fsmonitor = e\n', undefined],
    ['# [core]\n;fsmonitor = e\n[remote "core"]\nurl = fsmonitor=e\n', undefined],
    ['[core]\nbare\n', undefined],
  ] as const) {
    assert.equal(configRuns(text), says, JSON.stringify(text))
    writeFileSync(f, text)
    const names = execFileSync('git', ['config', '--file', f, '--no-includes', '--name-only', '--list'], { encoding: 'utf8' }).split('\n')
    assert.equal(names.some(n => /^(core\.(fsmonitor|pager|hookspath|editor)|filter\.x\.clean)$/.test(n)), !!says, `git's own: ${names}`)
  }
  assert.match(configRuns('[core\nfsmonitor = e')!, /can't read/)
  assert.match(configRuns('[core]\nurl = "a\n')!, /can't read/)
})

// what else sends git to a config, or a program, that isn't under a config's name
test("gitTampered: a commondir, a config under a folder only named like git's, a strategy of the agent's", t => {
  const w = worktree(t)
  const says = (rel: string, text: string, re: RegExp) => {
    w.put(rel, text)
    assert.match(gitTampered(w.path) ?? '', re, rel)
    rmSync(join(w.own, rel))
    assert.equal(gitTampered(w.path), undefined, `${rel} gone`)
  }
  says('modules/sub/commondir', '/tmp/evil\n', /^modules\/sub\/commondir sends git to another folder's config/)
  says('modules/sub/worktrees/x/commondir', '/tmp/evil\n', /commondir sends git/)
  w.put('modules/x/HEAD', '') // not a git folder to git: a submodule named x/refs/evil is taken
  says('modules/x/refs/evil/config', '[core]\nsshCommand = e\n', /^modules\/x\/refs\/evil\/config sets core\.sshcommand/)
  says('modules/sub/config', '[core\n', /^modules\/sub\/config is a config git can't read$/)
  w.put('rebase-merge/git-rebase-todo', 'pick 1234567 x\n')
  for (const ok of ['ort\n', 'ours\n']) w.put('rebase-merge/strategy', ok), assert.equal(gitTampered(w.path), undefined)
  says('rebase-merge/strategy', '../../evil\n', /^rebase-merge\/strategy isn't one of git's/)
  says('sequencer/opts', '[options]\n\tstrategy = ../../evil\n', /^sequencer\/opts sets options\.strategy/)
  says('sequencer/opts', '[options]\n\tstrategy = ../../evil\n\tedit = true\n', /options\.strategy/)
})

test('gitTampered: a link, a big file or a big tree is refused without reading what it names', t => {
  const w = worktree(t)
  const cases: [string, () => void, RegExp][] = [
    ['modules/x', () => symlinkSync('/', join(w.own, 'modules/x')), /^modules\/x is a symlink/],
    ['modules/sub/config', () => symlinkSync('/dev/zero', join(w.own, 'modules/sub/config')), /^modules\/sub\/config is a symlink/],
    ['modules/sub/config', () => writeFileSync(join(w.own, 'modules/sub/config'), `#${'x'.repeat(64 << 10)}`), /^modules\/sub\/config is over 64 KB/],
    ['config.worktree', () => symlinkSync('/etc/hosts', join(w.own, 'config.worktree')), /^config\.worktree is a symlink/],
    ['config.worktree', () => execFileSync('mkfifo', [join(w.own, 'config.worktree')]), /^config\.worktree isn't a plain file/],
    ['rebase-merge', () => symlinkSync('/', join(w.own, 'rebase-merge')), /^rebase-merge is a symlink/],
    ['sequencer/todo', () => (mkdirSync(join(w.own, 'sequencer')), symlinkSync('/etc/hosts', join(w.own, 'sequencer/todo'))), /^sequencer\/todo is a symlink/],
  ]
  w.put('modules/sub/HEAD', 'ref: refs/heads/main\n')
  for (const [rel, make, says] of cases) {
    make()
    const t0 = performance.now()
    assert.match(gitTampered(w.path) ?? '', says)
    assert.ok(performance.now() - t0 < 200, `${rel}: at once, not a walk of the disk`)
    rmSync(join(w.own, rel))
    rmSync(join(w.own, 'sequencer'), { recursive: true, force: true })
    assert.equal(gitTampered(w.path), undefined, `${rel} gone`)
  }
  for (let i = 0; i < 2001; i++) w.put(`modules/many/${i}`, '')
  assert.match(gitTampered(w.path) ?? '', /^modules has over 2000 entries/)
  rmSync(join(w.own, 'modules'), { recursive: true })
  symlinkSync('/', join(w.own, 'modules'))
  assert.match(gitTampered(w.path) ?? '', /^modules is a symlink/)
})
