// CODEOWNERS (src/shared/codeowners.ts): GitHub's documented patterns, the last match winning, owners as gh takes them
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { codeowners, ownersOf } from '../src/shared/codeowners.ts'

const FILE = `# the default owners
*       @global-owner1 @global-owner2
*.js    @js-owner #This is an inline comment.
*.go docs@example.com
*.txt @octo-org/octocats
/build/logs/ @doctocat
docs/*  docs@example.com @docs-owner
apps/ @octocat
/docs/ @doctocat
/scripts/ @doctocat @octocat
**/logs @octocat
/apps/ @octocat
/apps/github
/src/a?c.ts @qmark
!negated @nobody
[ab].md @nobody
`
const rules = codeowners(FILE)
const of = (...paths: string[]) => ownersOf(rules, paths)

test('codeowners: the last match wins; anchors, folders, *, ** and ?; inline comments; emails left out; no owners: nobody', () => {
  assert.deepEqual(of('README.md'), ['global-owner1', 'global-owner2'], '*: everything')
  assert.deepEqual(of('src/index.js'), ['js-owner'], 'any depth, its comment not an owner')
  assert.deepEqual(of('main.go'), [], 'an email only: nobody gh can request')
  assert.deepEqual(of('notes/a.txt'), ['octo-org/octocats'], 'a team as org/team')
  assert.deepEqual(of('build/logs/x/y.log'), ['octocat'], 'a folder, everything under it (**/logs wins after)')
  assert.deepEqual(of('docs/getting-started.md'), ['doctocat'], '/docs/ after docs/*')
  assert.deepEqual(of('lib/docs/intro.md'), ['global-owner1', 'global-owner2'], 'docs/*: a / in the middle anchors it at the root')
  assert.deepEqual(of('docs/a/b.md'), ['doctocat'], '/docs/: everything under it')
  assert.deepEqual(of('x/apps/y/z.md'), ['octocat'], 'apps/: at any depth')
  assert.deepEqual(of('apps/github/app.ts'), [], '/apps/github: no owners, nobody')
  assert.deepEqual(of('apps/other/app.ts'), ['octocat'])
  assert.deepEqual(of('a/b/logs/today.txt'), ['octocat'], '**/logs: any folder named logs')
  assert.deepEqual(of('src/abc.ts', 'src/abbc.ts'), ['qmark', 'global-owner1', 'global-owner2'], '? is one character')
  assert.deepEqual(of('scripts/deploy.sh', 'src/index.js', 'scripts/x.sh'), ['doctocat', 'octocat', 'js-owner'], 'each once, in order')
  assert.ok(!of('negated', 'a.md').includes('nobody'), '! and [ ] lines skipped')
})

test('codeowners: docs/* only its own files; a pattern naming a folder owns what is under it; / the whole repo', () => {
  const r = codeowners('/ @root\ndocs/* @a\n')
  assert.deepEqual(ownersOf(r, ['docs/x.md']), ['a'])
  assert.deepEqual(ownersOf(r, ['docs/deep/x.md']), ['root'], 'not deeper')
  const r2 = codeowners('/ @root\n/src/lib @b\n\\#odd @hash\n')
  assert.deepEqual(ownersOf(r2, ['src/lib/a/b.ts', 'src/library.ts']), ['b', 'root'], 'src/lib owns under it, not src/library')
  assert.deepEqual(ownersOf(r2, ['#odd']), ['hash'], '\\# is a literal #')
  assert.deepEqual(ownersOf(codeowners(''), ['a']), [])
})
