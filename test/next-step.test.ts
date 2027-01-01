// One next step (shared/nextStep.ts): the one thing a workspace needs from you, in order: an ask, its plan, a check over
// to you, a closed PR, conflicts, CI, a review, the radar, merge, look, ship; busy while an agent or CI works.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { needsSorted } from '../src/renderer/src/text.ts'
import { badgeOf, botWaits, nextStep, boardCol, counted, needsTab, overUsual, probablyDone, reviewQueue, signedOutNow, usual, usualText, waitsElsewhere } from '../src/shared/nextStep.ts'
import type { TabView, WorkspaceView } from '../src/shared/types.ts'

const ws = (o: object = {}) => ({ id: 'w', kind: 'worktree', ...o }) as unknown as WorkspaceView
const tab = (o: object) => ({ id: 't', workspace: 'w', name: 'claude', kind: 'agent', status: 'idle', done: false, ...o }) as unknown as TabView
const pr = (o: object = {}) => ({ number: 7, state: 'OPEN', url: 'u', checks: 'pass', ...o })
const id = (w: WorkspaceView, tabs: TabView[] = [], o = {}) => nextStep(w, tabs, { merge: true, ...o })?.id

test('nextStep: what waits for you comes first, then what broke, then what moves it on', () => {
  assert.equal(id(ws({ pr: pr({ checks: 'fail' }) }), [tab({ status: 'waiting', ask: { options: [{ n: 1, label: 'Yes' }], at: 1 } })]), 'answer')
  assert.equal(id(ws(), [tab({ status: 'waiting', planAsk: '1. a' })]), 'plan')
  const working = nextStep(ws(), [tab({ status: 'running', plan: { items: [{ text: 'Fix the total', state: 'now' }] } })])!
  assert.deepEqual([working.id, working.label, working.busy], ['working', 'Fix the total', true])
  assert.equal(id(ws({ check: { status: 'over', tries: 3, steps: [{ name: 'test', state: 'fail' }] } })), 'check')
  const quiet = nextStep(ws({ check: { status: 'failed', quiet: true, tries: 0, steps: [{ name: 'test', state: 'fail' }] }, stat: { add: 1, del: 0, files: 1, dirty: 1 } }), [tab({ done: true })])! // F91: laki check's
  assert.deepEqual([quiet.id, quiet.tip], ['check', "test failed: its agent wasn't told"])
  assert.equal(id(ws({ pr: pr({ state: 'MERGED' }) })), 'archive')
  assert.equal(id(ws({ pr: pr({ conflict: true, checks: 'fail' }) })), 'conflict')
  assert.equal(id(ws({ pr: pr({ checks: 'fail' }) })), 'ci')
  const setup = ws({ setupFail: { code: 3, tab: 's', at: 1, lines: ['npm ERR! no'] }, stat: { add: 1, del: 0, files: 1, dirty: 1 } }) // F82
  assert.deepEqual([nextStep(setup, [tab({})])!.label, nextStep(setup, [tab({})])!.tip, boardCol(setup, [])], ['Run setup again', 'Its setup script ended with code 3: npm ERR! no', 'fix'])
  assert.deepEqual([id(setup, [tab({ status: 'running' })]), id(setup, [tab({ status: 'waiting' })]), id(ws({ ...setup, setup: true }))], ['working', 'answer', 'ship'])
  const redPR = { pr: pr({ checks: 'fail', base: 'main', baseRed: { sha: 'b1', names: ['test', 'lint'] } }) }
  const red = nextStep(ws({ ...redPR, autoFix: true }), [])! // F81
  assert.deepEqual([red.id, red.label, red.busy, red.tip], ['wait', 'Red on main too', true, '#7: test, lint fail there as well: Fix failing CI waits until that passes'])
  const yours = nextStep(ws(redPR), [])! // F98: the switch off: yours to send
  assert.deepEqual([yours.id, yours.label, yours.tone, yours.tip], ['ci', 'Fix CI', 'ask', "Fails on main too: test, lint. Not this branch's, it seems: a click still sends #7's to the agent"])
  assert.equal(id(ws({ pr: pr({ review: 'CHANGES_REQUESTED' }) })), 'review')
  assert.equal(id(ws({ pr: pr({ checks: 'pending' }) })), 'wait')
  assert.equal(id(ws({ pr: pr({ checks: 'cancelled' }) })), 'wait') // never Merge: they didn't pass
  assert.equal(id(ws({ pr: pr() })), 'merge')
  assert.equal(id(ws({ pr: pr() }), [], { merge: false }), 'wait') // the project doesn't let the app merge
  assert.equal(id(ws({ pr: pr({ review: 'REVIEW_REQUIRED' }) })), 'wait')
  assert.equal(id(ws({ stat: { add: 3, del: 0, files: 1, dirty: 1 } }), [tab({ done: true })]), 'look')
  assert.equal(id(ws({ stat: { add: 3, del: 0, files: 1, dirty: 1 } }), [tab({})]), 'ship')
  assert.equal(id(ws({ kind: 'local', stat: { add: 3, del: 0, files: 1, dirty: 1 } })), undefined) // no ship from a folder
  assert.equal(id(ws({ stat: { add: 0, del: 0, files: 0, dirty: 0 } })), undefined)
  assert.equal(id(ws({ archived: true, pr: pr({ checks: 'fail' }) })), undefined)
})

test('One next step: Continue for a turn that ended on an API error, after an ask and what works', () => {
  const failed = { id: 't', workspace: 'w', kind: 'agent', status: 'idle', name: 'claude', failed: 'API Error: 500' } as unknown as TabView
  assert.equal(id({ id: 'w', kind: 'worktree' } as WorkspaceView, [failed]), 'continue')
  assert.equal(id({ id: 'w', kind: 'worktree' } as WorkspaceView, [failed, { ...failed, id: 'u', failed: undefined, status: 'waiting' } as TabView]), 'answer')
})

test('A132: a bot’s helper: a finish and an API error are its bot’s; what only you can do is yours; touched, it is any tab', () => {
  const his = (o = {}) => tab({ byBot: 'b1', delegated: true, needAt: 1, ...o })
  const yours = (t: TabView) => [needsTab(t), counted(t, 2), boardCol(ws(), [t]) === 'answer']
  assert.deepEqual(yours(his({ done: true })), [false, false, false], 'even from a daemon that says done')
  assert.deepEqual(yours(his({ failed: 'API Error: 500' })), [false, false, false])
  assert.deepEqual(yours(his({ failed: "Didn't resume after the restart", status: 'exited' })), [true, true, true], 'its bot heard nothing of it')
  for (const o of [{ status: 'waiting' }, { secret: { label: 'KEY' } }, { riskHeld: { at: 1, reason: 'DROP TABLE', file: 'a.sql' } }, { loop: { cmd: 'npm test', n: 3, since: 1 }, status: 'running' }, { signedOut: { agent: 'claude', step: 'out', at: 1 } }]) assert.deepEqual(yours(his(o)), [true, true, true], JSON.stringify(o))
  assert.equal(needsTab(tab({ byBot: 'b1', userTouched: true, done: true, needAt: 1 })), true)
  // its API error is no Continue of yours, and hides nothing that is: CI to fix, a PR to merge
  const failed = his({ failed: 'API Error: 500' })
  const pr = (o: object) => ws({ pr: { number: 7, state: 'OPEN', ready: true, ...o } })
  assert.deepEqual([nextStep(ws(), [failed])?.id, nextStep(pr({ checks: 'fail' }), [failed])?.id, boardCol(pr({ checks: 'fail' }), [failed]), boardCol(pr({ checks: 'pass' }), [failed], { merge: true })], [undefined, 'ci', 'fix', 'merge'])
})

test('U121: a signed-out agent waits for your sign-in: not finished, not a review; an MCP server that wants one is no stop', () => {
  const out = (step = 'out', o = {}) => tab({ done: true, needAt: 1, signedOut: { agent: 'claude', step, at: 1 }, ...o })
  const changed = ws({ stat: { add: 3, del: 0, files: 1, dirty: 1 } })
  assert.deepEqual([nextStep(changed, [out()])!.id, nextStep(changed, [out()])!.label], ['signin', 'Sign in'])
  assert.deepEqual([nextStep(changed, [out('opened')])!.id, nextStep(changed, [out('opened')])!.label], ['answer', 'Finish signing in'])
  assert.equal(id(changed, [out('in')]), 'look') // signed in: as before
  assert.deepEqual([signedOutNow(out()), signedOutNow(out('in')), signedOutNow(tab({}))], [true, false, false])
  assert.equal(needsTab(out('out', { done: false })), true)
  assert.equal(probablyDone(out()), false) // a day later still yours to do
  assert.equal(probablyDone(tab({ done: true, needAt: 1 })), true)
  assert.equal(boardCol(changed, [out()]), 'answer')
  assert.equal(id(changed, [tab({ done: true, mcpAuth: { names: ['linear'] } })]), 'look')
})

test('U122: a merged or closed PR with files left uncommitted: look at them, before Archive', () => {
  const left = nextStep(ws({ pr: pr({ state: 'MERGED' }), stat: { add: 3, del: 0, files: 2, dirty: 2 } }), [])!
  assert.deepEqual([left.id, left.label, left.tone], ['look', '2 files left', 'ask'])
  assert.match(left.tip!, /#7 is merged, 2 files aren't committed/)
  assert.equal(nextStep(ws({ pr: pr({ state: 'CLOSED' }), stat: { add: 3, del: 0, files: 1, dirty: 1 } }), [])!.label, '1 file left')
  assert.equal(id(ws({ pr: pr({ state: 'MERGED' }), stat: { add: 3, del: 0, files: 2, dirty: 0 } })), 'archive')
  assert.equal(id(ws({ pr: pr({ state: 'MERGED' }) })), 'archive') // not scanned: as before
  const v = { workspaces: [ws({ project: 'p', pr: pr({ state: 'MERGED' }), stat: { add: 3, del: 0, files: 2, dirty: 2 } })], tabs: [], projects: [{ id: 'p' }], settings: {} }
  assert.deepEqual(reviewQueue(v as never), []) // Changes', not a review
})

test("U5: the Board's columns follow the next step, and hold what the sidebar's Needs you counts", () => {
  const col = (w: WorkspaceView, tabs: TabView[] = []) => boardCol(w, tabs, { merge: true })
  assert.equal(col(ws({ pr: pr({ checks: 'fail' }) })), 'fix')
  assert.equal(col(ws({ pr: pr({ conflict: true }) })), 'fix')
  assert.equal(col(ws(), [tab({ status: 'waiting', ask: { options: [] } })]), 'answer')
  assert.equal(col(ws({ pr: pr() }), [tab({ status: 'waiting' })]), 'answer') // an ask first, whatever its PR
  assert.equal(col(ws(), [tab({ status: 'running' })]), 'working')
  assert.equal(col(ws({ setup: true })), 'working')
  assert.equal(col(ws(), [tab({ done: true })]), 'review')
  assert.equal(col(ws({ pr: pr() })), 'merge')
  assert.equal(col(ws({ pr: pr({ checks: 'pending' }) })), 'merge')
  assert.equal(col(ws({ pr: pr({ state: 'MERGED' }) })), 'done')
  assert.equal(col(ws()), 'done')
  // every workspace the sidebar counts is in Answer, Review or Fix: never in Working, Merge or Done
  const cases: [WorkspaceView, TabView[]][] = [
    [ws(), [tab({ status: 'waiting' })]],
    [ws(), [tab({ failed: 'API error' }), tab({ id: 'u', status: 'running' })]],
    [ws(), [tab({ done: true }), tab({ id: 'u', status: 'running' })]],
    [ws({ pr: pr() }), [tab({ done: true })]],
    [ws({ pr: pr({ state: 'MERGED' }) }), [tab({ done: true })]],
    [ws({ pr: pr({ checks: 'fail' }) }), [tab({ done: true })]],
    [ws(), [tab({ secret: { what: 'a token' } })]],
    [ws(), [tab({})]],
    [ws({ pr: pr() }), [tab({ status: 'running' })]],
  ]
  const needs = cases.filter(([, tabs]) => tabs.some(needsTab))
  assert.equal(needs.length, 7)
  for (const [w, tabs] of cases) assert.equal(['answer', 'review', 'fix'].includes(col(w, tabs)), tabs.some(needsTab), JSON.stringify([w, tabs]))
})

test('usual: the median of the turns that ran 20 s or more, once there are 5; its words; past twice it and 5 minutes', () => {
  assert.equal(usual([60, 120, 180, 240]), undefined) // 4: too few
  assert.equal(usual([60, 120, 180, 240, 10, 19]), undefined) // the short ones don't count
  assert.equal(usual([300, 60, 180, 120, 240]), 180) // odd: the middle one
  assert.equal(usual([60, 120, 180, 240, 300, 301]), 210) // even: the two middle ones' mean
  assert.equal(usual([20, 20, 20, 20, 21]), 20) // 20 s counts
  assert.equal(usualText(240, 360), '4 min · usually 6')
  assert.equal(usualText(10, 25), '1 min · usually 1') // never 0 min
  assert.equal(overUsual(719, 360), false)
  assert.equal(overUsual(720, 360), true)
  assert.equal(overUsual(200, 60), false) // under 5 minutes
  assert.equal(overUsual(300, 60), true)
})

test('waitsElsewhere: the edge glow, for an ask waiting in a tab that is not the focused one, the window in use', () => {
  const v = (o: object = {}) => ({ projects: [{ id: 'p' }], settings: {}, workspaces: [ws({ id: 'a', project: 'p' }), ws({ id: 'b', project: 'p' })], tabs: [tab({ id: 't1', workspace: 'a' }), tab({ id: 't2', workspace: 'b', status: 'waiting' })], ...o }) as never
  assert.equal(waitsElsewhere(v(), 't1', true), true, 'waiting in another tab')
  assert.equal(waitsElsewhere(v(), 't2', true), false, 'only in the focused tab')
  assert.equal(waitsElsewhere(v(), 't1', false), false, 'the window not in use')
  assert.equal(waitsElsewhere(v({ dnd: { until: 9 } }), 't1', true), false, 'Do not disturb')
  assert.equal(waitsElsewhere(v({ tabs: [tab({ id: 't2', workspace: 'b', secret: { name: 'KEY' } })] }), 't1', true), true, 'a secret request')
  const hidden = v({ settings: { recording: true }, workspaces: [ws({ id: 'a', project: 'p' }), ws({ id: 'b', project: 'p', private: true })] })
  assert.equal(waitsElsewhere(hidden, 't1', true), false, "Recording mode's hidden workspace")
  assert.equal(waitsElsewhere(v({ settings: { recording: true } }), 't1', true), true, 'Recording mode, not private: still')
  assert.equal(waitsElsewhere(v({ workspaces: [ws({ id: 'b', project: 'p', muted: true })] }), 't1', true), false, 'muted')
  assert.equal(waitsElsewhere(v({ workspaces: [ws({ id: 'b', project: 'p', archived: true })] }), 't1', true), false, 'archived')
  assert.equal(waitsElsewhere(v({ tabs: [tab({ id: 't2', workspace: 'b', status: 'running' })] }), 't1', true), false, 'none waits')
})

test("reviewQueue: the other workspaces to review, a green PR first, then the oldest change; none archived, hidden or busy", () => {
  const stat = { add: 1, del: 0, files: 2, dirty: 0 }
  const w = (id: string, o: object = {}) => ({ id, kind: 'worktree', project: 'p', created: 100, stat, ...o }) as unknown as WorkspaceView
  const done = (ws: string, needAt: number) => tab({ id: `t-${ws}`, workspace: ws, done: true, needAt })
  const v = {
    projects: [{ id: 'p' }, { id: 'q', private: true }, { id: 'f', git: false }],
    settings: { recording: true },
    workspaces: [w('cur'), w('old'), w('new'), w('green', { pr: pr() }), w('red', { pr: pr({ checks: 'fail' }) }), w('waits', { created: 7, pr: pr({ review: 'REVIEW_REQUIRED', checks: undefined }) }), w('ci', { pr: pr({ checks: 'pending' }) }), w('draft', { pr: pr({ draft: true }) }), w('gone', { archived: true }), w('hid', { private: true }), w('hidp', { project: 'q' }), w('folder', { project: 'f' }), w('busy'), w('unscanned', { stat: undefined }), w('nothing', { stat: { add: 0, del: 0, files: 0, dirty: 0 } })],
    tabs: [done('cur', 1), done('old', 5), done('new', 9), done('gone', 1), done('hid', 1), done('hidp', 1), done('folder', 1), done('unscanned', 1), done('nothing', 1), tab({ id: 't-busy', workspace: 'busy', status: 'running' })], // unscanned, nothing: no Review tab
  } as any
  assert.deepEqual(reviewQueue(v, 'cur').map(x => x.id), ['green', 'old', 'waits', 'new']) // waits: no finish, by when it was made
  // Recording mode off: the private ones are back
  assert.deepEqual(reviewQueue({ ...v, settings: {} }, 'cur').map(x => x.id).sort(), ['green', 'hid', 'hidp', 'new', 'old', 'waits'])
})

test("quickReplies: a phone Reader's taps by how the turn ended; none while it works or asks; never a ! command", async () => {
  const { quickReplies } = await import('../src/shared/nextStep.ts')
  const labels = (t: object) => quickReplies(t as never).map(q => q.label)
  assert.deepEqual(labels({ status: 'running' }), [])
  assert.deepEqual(labels({ status: 'waiting' }), [])
  assert.deepEqual(labels({ status: 'idle', failed: 'overloaded' }), ['Retry', 'Show the error'])
  assert.deepEqual(labels({ status: 'idle', changes: { files: 2 } }), ['Run the tests', 'Explain the diff', 'Continue'])
  assert.deepEqual(labels({ status: 'idle' }), ['Continue', 'Sum up'])
  assert.deepEqual(labels({ status: 'exited', asleep: true }), ['Continue', 'Sum up'])
  assert.deepEqual(labels({ status: 'idle', changes: {}, suggest: 'Add a test for the parser' }), ['Add a test for the parser', 'Run the tests', 'Explain the diff', 'Continue'])
  assert.deepEqual(labels({ status: 'idle', suggest: '!rm -rf build' }), ['Continue', 'Sum up'], 'a command from one tap: never')
  assert.equal(quickReplies({ status: 'idle', suggest: 'x'.repeat(60) } as never)[0].label.length, 40)
})

test('quick replies on a selection: none unless you set them, five at most, an empty one or a wrong shape left out', async () => {
  const { SEL_EXAMPLES, SEL_REPLIES_MAX, selReplies } = await import('../src/shared/nextStep.ts')
  for (const v of [undefined, null, 'x', {}, [null, 1, { icon: '👍' }, { text: '  ' }, { text: 3 }]]) assert.deepEqual(selReplies(v), [])
  assert.deepEqual(selReplies([{ icon: ' 🔧 ', text: ' Fix this ' }, { text: 'Why?', icon: '' }]), [{ text: 'Fix this', icon: '🔧' }, { text: 'Why?' }])
  assert.equal(selReplies([...SEL_EXAMPLES, ...SEL_EXAMPLES]).length, SEL_REPLIES_MAX)
  assert.equal(selReplies([{ icon: '👩‍👩‍👧‍👦', text: 'x' }])[0].icon, '👩‍👩‍👧‍👦', 'a joined emoji whole')
})

test("U50: a turn Risk Hold holds waits for you: after a question, before what works or a PR; in Needs you and the Board's Answer, seen or not, till you keep or undo it", () => {
  const held = { file: 'db/x.sql', line: '+ DROP TABLE users', n: 3, reason: 'DROP TABLE', at: 5, before: 'a', after: 'b' }
  const t = tab({ riskHeld: held, done: false, needAt: 5 })
  const st = nextStep(ws({ pr: pr() }), [tab({ id: 'u', status: 'running' }), t], { merge: true })!
  assert.deepEqual([st.id, st.tab, st.tone, st.label], ['answer', 't', 'ask', "Keep or undo claude's turn"])
  assert.match(st.tip!, /DROP TABLE in db\/x\.sql/)
  assert.equal(nextStep(ws(), [t, tab({ id: 'q', status: 'waiting' })])!.tab, 'q', 'a question first')
  assert.equal(boardCol(ws({ pr: pr() }), [t], { merge: true }), 'answer')
  assert.equal(needsTab(t), true, 'its finish seen: still held')
  assert.equal(probablyDone({ ...t, done: true } as TabView, 5 + 2 * 864e5), false, 'not folded away after a day')
  assert.equal(waitsElsewhere({ workspaces: [ws()], tabs: [t], projects: [], settings: {} } as never, 'other', true), true)
  // the list: with the questions, the oldest first, over the finished ones
  const l = [tab({ id: 'd', done: true, needAt: 90 }), tab({ id: 'q', status: 'waiting', needAt: 7 }), t]
  assert.deepEqual(needsSorted(l, 60, 100).map(x => x.id), ['t', 'q', 'd'])
})

// B38: a bot that asks counts once wherever an agent that does is counted, whatever it asks with
const botOf = (o: object) => ({ id: 'b1', name: 'Helper', about: '', state: 'asks', at: 5, ask: { id: 'q1', text: 'Merge it?', options: ['Yes', 'No'] }, ...o })
const botView = (bots: object[], settings = {}) => ({ workspaces: [], tabs: [], projects: [], settings, bots }) as never
test('B38: a bot that asks is one in botWaits and the badge; off, Notifications: Off, no longer asking or Bots off: none', () => {
  const [b, ...rest] = botWaits(botView([botOf({})]))
  assert.deepEqual([b.tab, b.text, b.ask, b.opts, rest.length], ['@bot:b1', 'Merge it?', 'q1', [{ n: 0, label: 'Yes' }, { n: 1, label: 'No' }], 0])
  assert.equal(badgeOf(botView([botOf({})])), 1)
  for (const o of [{ off: true }, { notify: 'off' }, { state: 'working' }, { state: 'idle', ask: undefined }]) assert.equal(badgeOf(botView([botOf(o)])), 0, JSON.stringify(o))
  assert.equal(badgeOf({ workspaces: [], tabs: [], projects: [], settings: {} } as never), 0, 'Bots off: none in the view')
  assert.equal(badgeOf(botView([botOf({ notify: 'asks' })])), 1)
})
test('B38: two questions, or a kept card and its question, are one; a permission to read in full, a secret: no options; Recording mode: its name alone', () => {
  const ask = { id: 'q2', text: 'Which?', options: ['a', 'b'], thread: { id: 't1', title: 'Docs' } }
  const two = botWaits(botView([botOf({ asks: [{ id: 'q1', text: 'Merge it?', options: ['Yes', 'No'] }, ask] })]))
  assert.deepEqual(two.map(x => x.text), ['Merge it? And 1 more.'])
  const card = { id: 'c1', at: 1, until: Date.now() + 1000, text: 'Delete the branch?', ws: ['w9'] }
  const kept = botWaits(botView([botOf({ cards: [card], ask: { id: 'c1', text: 'Delete the branch?', options: [], open: true } })]))
  assert.equal(kept.length, 1)
  assert.match(kept[0].text, /^Delete the branch\? Until/)
  assert.deepEqual([kept[0].opts, kept[0].at], [[], 1])
  for (const o of [{ open: true }, { vault: true }]) assert.deepEqual(botWaits(botView([botOf({ ask: { id: 'q1', text: 'x', options: [], ...o } })]))[0].opts, [])
  const rec = botWaits(botView([botOf({})], { recording: true }))
  assert.deepEqual([rec[0].name, rec[0].text, rec[0].opts], ['Helper', '', []])
  // its one card is of a private workspace: in Recording mode it asks nothing
  const hid = { workspaces: [{ id: 'w9', project: 'p', private: true }], tabs: [], projects: [{ id: 'p' }], settings: { recording: true }, bots: [botOf({ cards: [card], ask: { id: 'c1', text: 'Delete the branch?', options: [], open: true } })] } as never
  assert.equal(badgeOf(hid), 0)
})

test('F173: a failed CI run again before the agent: says why, until it passes or is sent', () => {
  const pr = { number: 7, url: 'u', state: 'OPEN', checks: 'pending', head: 'c1' }
  const rerun = { head: 'c1', why: 'its runner was lost', at: Date.now(), jobs: ['1'] }
  const step = (p: object, fix: object, o: object = { autoFix: true }) => nextStep(ws({ pr: { ...pr, ...p }, fix: { pr: 7, rerun, ...fix }, ...o }), [])
  assert.deepEqual([step({}, {})?.label, step({}, {})?.tip], ['CI re-run', 'CI re-run: its runner was lost. Nothing is sent to the agent unless it fails again'])
  assert.equal(step({ checks: 'fail' }, {})?.label, 'CI re-run', 'its old result still shown')
  const list = (job: number) => ({ checks: 'fail', list: [{ name: 'test', state: 'fail', url: `https://github.com/o/r/actions/runs/5/job/${job}` }] })
  assert.equal(step(list(1), {})?.label, 'CI re-run', 'the job it re-ran')
  assert.equal(step(list(2), {})?.label, 'Fix CI', 'its new job failed, and no agent was there to send it to')
  assert.equal(step(list(1), { rerun: { ...rerun, at: 1 } })?.label, 'Fix CI', 'nothing new for long')
  assert.equal(step({ checks: 'fail' }, { ci: 'c1' })?.label, 'Fix CI', 'sent')
  assert.equal(step({ head: 'c2' }, {})?.label, 'CI runs', "another commit's")
  assert.equal(step({}, {}, {})?.label, 'CI runs', 'the switch off')
})
