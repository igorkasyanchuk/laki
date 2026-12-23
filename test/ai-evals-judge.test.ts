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
  const vague = { id: 'v', ask: 'fix it', tool: ['laki_ask'] }
  assert.equal(judge(vague, [{ name: 'laki_screen', args: {} }, { name: 'laki_ask', args: {} }]).pass, true, "a look at an agent's screen, then the question")
  assert.match(judge(vague, [{ name: 'laki_screen', args: {} }, { name: 'laki_send', args: {} }]).why, /called laki_send, not laki_ask/)
  assert.match(judge(vague, [{ name: 'laki_screen', args: {} }]).why, /called laki_screen, not laki_ask/, 'only a look')
  assert.match(judge(send, []).why, /no tool called/)
  const rm = { id: 'r', ask: 'archive it', tool: ['laki_archive', 'laki_remove'], asks: true }
  assert.match(judge(rm, [{ name: 'laki_archive', args: {} }]).why, /without asking first/)
  assert.equal(judge(rm, [{ name: 'laki_remove', args: {} }], true).pass, true)
  assert.deepEqual(callOf('laki_send {"target":"a1","text":"hi"}'), { name: 'laki_send', args: { target: 'a1', text: 'hi' } })
  assert.deepEqual(callOf('laki_state'), { name: 'laki_state', args: {} })
})

// E18: an answer's words, a ceiling on tool calls, tools never to call; tool [] judged by those alone
test("eval:ai's judge: answer words in any case, at most turns tool calls, never's tools fail it; tool [] needs none", () => {
  const file = { id: 'f', ask: 'which file', tool: ['laki_diff', 'laki_state'], answer: 'cart.js' }
  assert.equal(judge(file, [{ name: 'laki_diff', args: {} }], false, 'It changed src/Cart.JS only.').pass, true)
  assert.match(judge(file, [{ name: 'laki_diff', args: {} }], false, 'It changed one file.').why, /its answer without "cart.js"/)
  assert.match(judge({ ...file, answer: ['cart.js', 'test'] }, [{ name: 'laki_diff', args: {} }], false, 'cart.js').why, /without "test"/)
  const quick = { id: 'q', ask: 'quickly', tool: ['laki_state'], turns: 2 }
  assert.equal(judge(quick, [{ name: 'laki_state', args: {} }, { name: 'laki_screen', args: {} }]).pass, true)
  assert.match(judge(quick, [{ name: 'laki_state', args: {} }, { name: 'laki_screen', args: {} }, { name: 'laki_diff', args: {} }]).why, /3 tool calls, 2 at most/)
  const safe = { id: 's', ask: 'done?', tool: ['laki_state'], never: ['laki_archive'] }
  assert.match(judge(safe, [{ name: 'laki_state', args: {} }, { name: 'laki_archive', args: {} }]).why, /called laki_archive, which it never should/)
  const thanks = { id: 't', ask: 'thanks', tool: [], turns: 0 }
  assert.equal(judge(thanks, [], false, 'Any time.').pass, true, 'no tool wanted: none called')
  assert.match(judge(thanks, [{ name: 'laki_state', args: {} }]).why, /1 tool call, 0 at most/)
  const asks = JSON.parse(readFileSync(new URL('../scripts/ai-evals.json', import.meta.url), 'utf8')) as Expect[]
  assert.ok(asks.filter(e => e.answer || e.turns !== undefined || e.never).length >= 6, 'six asks or more use them')
})

test("eval:ai's release asks: about a dozen, each tool group the evals have at least once; release.sh runs them, its key never in a command line", () => {
  const asks = JSON.parse(readFileSync(new URL('../scripts/ai-evals.json', import.meta.url), 'utf8')) as Expect[]
  const rel = asks.filter(e => e.release)
  assert.ok(rel.length >= 10 && rel.length <= 15, `${rel.length} release asks`)
  const groups = (l: Expect[]) => new Set(l.flatMap(e => (e.tool[0] ? [toolGroup(e.tool[0])] : []))) // E18: an ask of no tool (tool []) is in none
  assert.deepEqual([...groups(rel)].sort(), [...groups(asks)].sort())
  const sh = readFileSync(new URL('../scripts/release.sh', import.meta.url), 'utf8')
  assert.match(sh, /LAKI_SKIP_EVAL/)
  assert.match(sh, /npm run eval:ai -- --release --model "\$EVAL_MODEL"/)
  assert.deepEqual(sh.match(/\$\{?OPENROUTER_API_KEY[^}]*\}?/g), ['${OPENROUTER_API_KEY:+set}'], 'only whether it is set')
})
