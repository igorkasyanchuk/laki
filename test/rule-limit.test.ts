// A361: rules longer than an agent reads (Codex's project_doc_max_bytes): which file is cut, the first heading past it
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { CODEX_DOC_MAX, codexDocMax, cutSays, headingPast, ruleCut, shortenAsk } from '../src/shared/ruleLimit.ts'
import { fresh } from './helpers.ts'

const long = (n: number) => `${'A rule, in a line of its own.\n'.repeat(Math.ceil(n / 30))}`.slice(0, n - 1) + '\n'
const doc = `# Shop\n${long(30_000)}\`\`\`sh\n${long(4000)}# not a heading\n\`\`\`\n## Releasing ##\ntag it\n## Later\n`

test('A361: Codex’s limit from its config, the heading past it, one file cut or a later one', () => {
  assert.equal(codexDocMax(''), CODEX_DOC_MAX)
  assert.equal(codexDocMax('model = "x"\nproject_doc_max_bytes = 65_536 # more\n[profiles.a]\n'), 65536)
  assert.equal(codexDocMax('[profiles.a]\nproject_doc_max_bytes = 1\n'), CODEX_DOC_MAX, 'a table’s is not the top’s')
  assert.equal(headingPast(doc, CODEX_DOC_MAX), 'Releasing', 'a comment in a code fence is no heading')
  assert.equal(headingPast('# Правила\nтак\n## Далі\n', 5), 'Далі', 'in bytes')
  const f = (path: string, text: string) => ({ path, at: `~/${path}`, size: Buffer.byteLength(text), text })
  const cut = (limit: number, ...files: ReturnType<typeof f>[]) => ruleCut(files, limit, p => files.find(x => x.path === p)!.text)
  assert.equal(cut(100_000, f('AGENTS.md', doc)), undefined, 'under it: nothing')
  const one = cut(CODEX_DOC_MAX, f('AGENTS.md', doc))!
  assert.deepEqual([one.path, one.heading, one.limit], ['AGENTS.md', 'Releasing', CODEX_DOC_MAX])
  assert.equal(cutSays(one), 'Codex reads the first 32 KB of these 33 KB: nothing from “Releasing” on')
  assert.match(shortenAsk(one), /^Shorten ~\/AGENTS\.md: .*everything from “Releasing” on is never read/)
  // two files: the first whole, the second past the rest
  const two = cut(50, f('AGENTS.md', '# One\nshort\n'), f('api/AGENTS.md', `# Two\n${long(60)}# Three\n`))!
  assert.deepEqual([two.path, two.heading], ['api/AGENTS.md', 'Three'])
  assert.deepEqual([cut(12, f('AGENTS.md', '# One\nshort\n'), f('api/AGENTS.md', '# Two\n'))!.heading], ['Two'], 'a file that starts past it')
})

test('A361: What Codex sees and Settings’ health say it; within the limit, a raised one, or another agent: nothing', async t => {
  const rig = await fresh(t, { env: { LAKI_HEALTH_MS: '1' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const cut = async (agent = 'codex') => (await rig.rpc('agentContext', { agent, project: p.id })).cut
  const row = async () => (await rig.rpc('health')).find((r: { id: string }) => r.id.startsWith('rules:'))
  writeFileSync(join(rig.repo, 'AGENTS.md'), '# Shop\nshort\n')
  assert.equal(await cut(), undefined)
  assert.equal(await row(), undefined)
  writeFileSync(join(rig.repo, 'AGENTS.md'), doc)
  assert.equal((await cut()).heading, 'Releasing')
  assert.match((await row()).what, /^repo's rules \(AGENTS\.md\) are too long\. Codex reads the first 32 KB of these 33 KB: nothing from “Releasing” on/)
  assert.equal(await cut('claude'), undefined, 'no documented limit: no word')
  mkdirSync(join(rig.home, '.codex'), { recursive: true })
  writeFileSync(join(rig.home, '.codex/config.toml'), 'project_doc_max_bytes = 65536\n')
  assert.equal(await cut(), undefined, 'your own limit')
  assert.equal(await row(), undefined)
})
