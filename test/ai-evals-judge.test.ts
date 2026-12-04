// scripts/ai-evals.ts' comparison: the first tool call (after lookups) against what an ask expects
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { callOf, type Expect, judge } from '../scripts/ai-evals.ts'
import { toolGroup } from '../src/shared/tools.ts'

test("eval:ai's judge: the tool and a few arguments, in any order and case; lookups first skipped; a wrong tool fails", () => {
  const send = { id: 's', ask: 'tell it', tool: ['laki_send'], args: { target: 'a1', text: 'tax' } }
  assert.equal(judge(send, [{ name: 'laki_send', args: { text: 'Also round the TAX', target: 'a1' } }]).pass, true, 'its arguments in another order')
  assert.match(judge(send, [{ name: 'laki_new_workspace', args: {} }]).why, /called laki_new_workspace, not laki_send/)
  assert.match(judge(send, [{ name: 'laki_send', args: { target: 'a1', text: 'shipping' } }]).why, /without text: "tax"/)
  assert.equal(judge(send, [{ name: 'laki_state', args: {} }, { name: 'laki_send', args: { target: 'a1', text: 'tax' } }]).pass, true, 'a lookup first: the next call is the one')
  assert.equal(judge({ id: 'q', ask: 'what runs', tool: ['laki_state'] }, [{ name: 'laki_state', args: {} }, { name: 'laki_send', args: {} }]).pass, true, 'a lookup expected: the first')
  assert.match(judge(send, []).why, /no tool called/)
  const rm = { id: 'r', ask: 'archive it', tool: ['laki_archive', 'laki_remove'], asks: true }
  assert.match(judge(rm, [{ name: 'laki_archive', args: {} }]).why, /without asking first/)
  assert.equal(judge(rm, [{ name: 'laki_remove', args: {} }], true).pass, true)
  assert.deepEqual(callOf('laki_send {"target":"a1","text":"hi"}'), { name: 'laki_send', args: { target: 'a1', text: 'hi' } })
  assert.deepEqual(callOf('laki_state'), { name: 'laki_state', args: {} })
})

test("eval:ai's release asks: about a dozen, each tool group the evals have at least once; release.sh runs them, its key never in a command line", () => {
  const asks = JSON.parse(readFileSync(new URL('../scripts/ai-evals.json', import.meta.url), 'utf8')) as Expect[]
  const rel = asks.filter(e => e.release)
  assert.ok(rel.length >= 10 && rel.length <= 14, `${rel.length} release asks`)
  const groups = (l: Expect[]) => new Set(l.map(e => toolGroup(e.tool[0])))
  assert.deepEqual([...groups(rel)].sort(), [...groups(asks)].sort())
  const sh = readFileSync(new URL('../scripts/release.sh', import.meta.url), 'utf8')
  assert.match(sh, /LAKI_SKIP_EVAL/)
  assert.match(sh, /npm run eval:ai -- --release --model "\$EVAL_MODEL"/)
  assert.deepEqual(sh.match(/\$\{?OPENROUTER_API_KEY[^}]*\}?/g), ['${OPENROUTER_API_KEY:+set}'], 'only whether it is set')
})
