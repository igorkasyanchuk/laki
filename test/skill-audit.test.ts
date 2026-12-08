// Your skills' audit (src/shared/skillAudit.ts): a SKILL.md's front matter read with no YAML library, what it costs,
// and what's wrong with it
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { auditSkills, daysFrom, DESC_MAX, frontMatter, skillIndex, tokensOf, ymd } from '../src/shared/skillAudit.ts'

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
    { pdf: { n: 3, last: '2026-12-01' }, old: { n: 1, last: '2026-10-01' } },
    '2026-12-08',
  )
  const by = (path: string) => a.skills.find(s => s.path === path)!
  assert.deepEqual(by('/a/pdf/SKILL.md').flags, ['duplicate'])
  assert.deepEqual(by('/a/pdf/SKILL.md').also, ['/b/pdf/SKILL.md'])
  assert.equal(by('/a/pdf/SKILL.md').loads, 3)
  assert.equal(by('/a/pdf/SKILL.md').tokens, tokensOf('---\nname: pdf\ndescription: Read PDFs\n---\n' + 'x'.repeat(400)))
  assert.equal(by('/a/pdf/SKILL.md').meta, tokensOf('pdf: Read PDFs'))
  assert.deepEqual(by('/a/blank/SKILL.md').flags, ['no-description', 'unused'])
  assert.deepEqual([by('/a/pdf/SKILL.md').last, by('/a/pdf/SKILL.md').ago], ['2026-12-01', 7])
  assert.deepEqual(by('/a/old/SKILL.md').flags, ['long-description', 'name-differs', 'idle']) // loaded by its folder's name, 68 days ago
  assert.equal(by('/a/blank/SKILL.md').last, undefined)
  // the start-up tokens of the ones no chat loaded in 30 days: never (blank) and long ago (legacy)
  assert.deepEqual(a.idle, { n: 2, meta: by('/a/blank/SKILL.md').meta + by('/a/old/SKILL.md').meta })
  assert.equal(by('/a/old/SKILL.md').name, 'legacy')
  assert.deepEqual(a.skills.map(s => s.name), ['blank', 'legacy', 'pdf', 'pdf'])
  assert.equal(a.meta, a.skills.reduce((n, s) => n + s.meta, 0))
})

test('ymd: a local day as YYYY-MM-DD; daysFrom across a month and a DST change', () => {
  assert.equal(ymd(new Date(2026, 0, 5, 23, 59).getTime()), '2026-01-05')
  assert.equal(daysFrom('2026-10-30', '2026-11-02'), 3)
  assert.equal(daysFrom('2026-03-28', '2026-03-30'), 2)
  assert.equal(daysFrom('2026-12-08', '2026-12-08'), 0)
})

test("skillIndex: Share my skills' table for codex and grok: its front matter's name and first description line, a | or a line break kept out of the cells, the SKILL.md", () => {
  assert.equal(skillIndex([]), '')
  const t = skillIndex([
    { name: 'deploy', path: '/h/.claude/skills/deploy/SKILL.md', text: '---\nname: deploy\ndescription: |\n  Ship to fly | render\n  second line\n---\nbody' },
    { name: 'notes', path: '/h/.agents/skills/notes/SKILL.md', text: 'no front matter' },
    { name: 'big', path: '/h/.codex/skills/big/SKILL.md', text: `---\nname: Big One\ndescription: ${'w'.repeat(300)}\n---\n` },
  ])
  const rows = t.split('\n').filter(l => l.startsWith('| ') && !l.startsWith('| Skill') && !l.startsWith('| ---'))
  assert.deepEqual(rows.slice(0, 2), ['| deploy | Ship to fly \\| render | /h/.claude/skills/deploy/SKILL.md |', '| notes | — | /h/.agents/skills/notes/SKILL.md |'])
  assert.match(rows[2], /^\| Big One \| w{199}… \| \/h\/\.codex\/skills\/big\/SKILL\.md \|$/)
  assert.match(t, /^Skills from the user's other agents, shared by Laki/)
})
