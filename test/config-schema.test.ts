// C66: .laki.json's keys (shared/configSchema.ts): docs/laki.schema.json in step, a misspelled key, a wrong kind and a file
// that isn't JSON said, what's right still used; $schema asks for no new trust. That the table and ProjectConfig have the
// same keys is the typecheck's (its satisfies)
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { CONFIG_KEYS, CONFIG_SCHEMA, configCheck, configRead } from '../src/shared/configSchema.ts'
import { fresh, until } from './helpers.ts'

test('C66: docs/laki.schema.json is what the table says: each key the file takes, with its words, no other', () => {
  assert.equal(readFileSync(new URL('../docs/laki.schema.json', import.meta.url), 'utf8'), `${JSON.stringify(CONFIG_SCHEMA, null, 2)}\n`, 'out of date: node --experimental-strip-types scripts/widget-schema.ts')
  const its = Object.entries(CONFIG_KEYS).filter(([, x]) => 'is' in x).map(([k]) => k)
  assert.deepEqual(Object.keys(CONFIG_SCHEMA.properties), ['$schema', ...its])
  assert.ok(Object.values(CONFIG_KEYS).every(x => !('does' in x) || x.does.length > 10))
})

test('C66: what is wrong in a .laki.json', () => {
  assert.deepEqual(configCheck({ $schema: 'x', setup: 'npm ci', env: { A: 'b' }, ports: { 3000: 'web' }, copy: ['.env*'], submodules: false, check: { minutes: 5 }, skills: { deny: ['x'] } }), [])
  assert.deepEqual(configCheck({ setUp: 'npm i', teardwon: 'x', zzzzzz: 1 }), ['setUp: no such key (did you mean setup?)', 'teardwon: no such key (did you mean teardown?)', 'zzzzzz: no such key'])
  assert.deepEqual(configCheck({ setup: 5, copy: '.env', env: { PORT: 3000 }, submodules: 'no', skills: [] }), ['setup: text in quotes goes here', 'copy: a list of texts goes here', 'env: { "NAME": "text" } goes here', 'submodules: true or false goes here', 'skills: { "allow": [], "deny": [] } goes here'])
  assert.deepEqual(configCheck({ mcp: [], constructor: 1 }), ["mcp: not read from the file, set it in Laki's settings of this project", 'constructor: no such key'])
  const broken = configRead(`{\n  "setup": "npm i",\n  "env": { "A": "${'fake'}-value" },\n}\n`)
  assert.deepEqual(broken, { c: {}, bad: ['not valid JSON, so nothing in it is used: line 4, column 1 (a comma after the last item)'] })
  assert.match(configRead(`{\n  "setup": 'npm i',\n  "run": "x"\n}\n`).bad[0], /line 2, column 12$/, 'a token V8 gives no position for')
  assert.match(configRead('{ "setup": ').bad[0], /line 1, column \d+$/)
  assert.deepEqual(configRead('[]').bad, ['not a JSON object, so nothing in it is used'])
  assert.deepEqual(configRead('{"$schema":"x","run":"y"}'), { c: { run: 'y' }, bad: [] })
})

test("C66: a project says what's wrong in its .laki.json, its right keys work, and $schema asks for no new trust", async t => {
  const rig = await fresh(t)
  const file = join(rig.repo, '.laki.json')
  const put = (o: object | string) => writeFileSync(file, typeof o === 'string' ? o : JSON.stringify(o))
  put({ setUp: 'x', run: 'npm run dev' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const its = async () => (await rig.rpc('state')).projects.find((x: any) => x.id === p.id)
  assert.deepEqual((await its()).cfgBad, ['setUp: no such key (did you mean setup?)'])
  assert.match(rig.out, /\.laki\.json: setUp: no such key \(did you mean setup\?\)/)
  put({ run: 'npm run dev' })
  await until(async () => !(await its()).cfgBad, 'right again: nothing said')
  await rig.trust(p.id)
  assert.equal((await its()).cfgWait, undefined)
  put({ $schema: 'https://example.com/laki.schema.json', run: 'npm run dev' })
  await until(async () => (await rig.rpc('projectFile', { ref: p.id }).catch(() => ({ $schema: 1 })))?.$schema, 'the file with $schema')
  const v = await its()
  assert.deepEqual([v.cfgBad, v.cfgWait], [undefined, undefined], 'still trusted, nothing to say')
  put('{ "run": "x", }')
  await until(async () => /not valid JSON.*line 1.*a comma after the last item/.test((await its()).cfgBad?.[0] ?? ''), 'broken: where')
  // a project on an SSH host (fakes/ssh: this Mac): the same
  const far = await rig.rpc('projectAdd', { path: `devbox:${rig.repo}` })
  const bad = async () => (await rig.rpc('projectFile', { id: far.id }), (await rig.rpc('state')).projects.find((x: any) => x.id === far.id).cfgBad)
  assert.match((await bad())[0], /not valid JSON.*line 1/)
  put({ setUp: 'x' })
  assert.deepEqual(await bad(), ['setUp: no such key (did you mean setup?)'])
  put({ setup: 'x' })
  assert.equal(await bad(), undefined)
})
