// Your skills' audit (src/shared/skillAudit.ts): a SKILL.md's front matter read with no YAML library, what it costs,
// and what's wrong with it
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { auditSkills, DESC_MAX, frontMatter, tokensOf } from '../src/shared/skillAudit.ts'

test('frontMatter: flat keys, quoted, folded and literal blocks, a value going on on indented lines; none without ---', () => {
  assert.deepEqual(frontMatter('---\nname: "pdf"\ndescription: \'Read PDFs: forms too\'\n---\nbody'), { name: 'pdf', description: 'Read PDFs: forms too' })
  assert.deepEqual(frontMatter('---\r\nname: x\r\ndescription: >-\r\n  one\r\n  two\r\nlicense: MIT\r\n---\r\n'), { name: 'x', description: 'one two', license: 'MIT' })
  assert.deepEqual(frontMatter('---\ndescription: |\n  line one\n  line two\nname: y\n---'), { description: 'line one\nline two', name: 'y' })
  assert.deepEqual(frontMatter('---\ndescription: starts here\n  and goes on\n\n  after a gap\n---\n'), { description: 'starts here and goes on after a gap' })
  assert.equal(frontMatter('# no front matter\n---\nname: x\n---'), null)
})

test('auditSkills: tokens by characters / 4, the same name in two places, a missing or long description, a name not its folder, loads', () => {
  const f = (folder: string, path: string, text: string, agents = ['claude']) => ({ folder, path, agents, text })
  const a = auditSkills(
    [
      f('pdf', '/a/pdf/SKILL.md', '---\nname: pdf\ndescription: Read PDFs\n---\n' + 'x'.repeat(400)),
      f('pdf', '/b/pdf/SKILL.md', '---\nname: pdf\ndescription: Also PDFs\n---\n', ['codex']),
      f('blank', '/a/blank/SKILL.md', '---\nname: blank\n---\n'),
      f('old', '/a/old/SKILL.md', `---\nname: legacy\ndescription: ${'d'.repeat(DESC_MAX + 1)}\n---\n`),
    ],
    { pdf: 3, old: 1 },
  )
  const by = (path: string) => a.skills.find(s => s.path === path)!
  assert.deepEqual(by('/a/pdf/SKILL.md').flags, ['duplicate'])
  assert.deepEqual(by('/a/pdf/SKILL.md').also, ['/b/pdf/SKILL.md'])
  assert.equal(by('/a/pdf/SKILL.md').loads, 3)
  assert.equal(by('/a/pdf/SKILL.md').tokens, tokensOf('---\nname: pdf\ndescription: Read PDFs\n---\n' + 'x'.repeat(400)))
  assert.equal(by('/a/pdf/SKILL.md').meta, tokensOf('pdf: Read PDFs'))
  assert.deepEqual(by('/a/blank/SKILL.md').flags, ['no-description', 'unused'])
  assert.deepEqual(by('/a/old/SKILL.md').flags, ['long-description', 'name-differs']) // loaded by its folder's name
  assert.equal(by('/a/old/SKILL.md').name, 'legacy')
  assert.deepEqual(a.skills.map(s => s.name), ['blank', 'legacy', 'pdf', 'pdf'])
  assert.equal(a.meta, a.skills.reduce((n, s) => n + s.meta, 0))
})
