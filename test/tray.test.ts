// Q8: the menu bar icon's state (shared/tray.ts stateOf), its words, and its four pictures drawn to PNGs: a screenshot
// of the menu bar can't be taken here, so each picture is checked as a file (made, not empty, none the same)
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { crc32, deflateSync } from 'node:zlib'
import { TURN_LINE, topRiskLine, turnLines } from '../src/shared/walk.ts'
import { agentShown, answerCall, changedPath, noAt, PEEK_FILES, PEEK_MAX, peekOf, plainCards, RISK_LINE, riskOk, bounceOf, changesText, dockProgress, hhmm, INBOX_ASKS, INBOX_DONE, INBOX_WORKING, inboxCards, inboxOf, quietChoices, quietLets, quietSummary, stateOf, TRAY_PX, TRAY_STATES, trayBitmap, trayTip, trayTitle } from '../src/shared/tray.ts'

const tab = (o: object) => ({ id: Math.random().toString(36).slice(2), workspace: 'w1', kind: 'agent', status: 'idle', done: false, ...o }) as any
const view = (tabs: any[], workspaces: any[] = [{ id: 'w1' }]) => ({ tabs, workspaces }) as any

test('Q8 stateOf: blocked over waiting over working over idle; muted, archived and shells aside', () => {
  const now = 1_000_000
  assert.deepEqual(stateOf(view([]), now), { state: 'idle', needs: 0, working: 0, blocked: 0 })
  assert.equal(stateOf(view([tab({ kind: 'shell', status: 'running' })]), now).state, 'idle', "a shell's command isn't an agent working")
  assert.deepEqual(stateOf(view([tab({ status: 'running' }), tab({ status: 'running' })]), now), { state: 'working', needs: 0, working: 2, blocked: 0 })
  assert.equal(stateOf(view([tab({ status: 'running' }), tab({ status: 'waiting' })]), now).state, 'waiting')
  assert.equal(stateOf(view([tab({ status: 'idle', done: true })]), now).state, 'waiting', 'finished, not looked at')
  assert.deepEqual(stateOf(view([tab({ status: 'waiting' }), tab({ status: 'idle', limit: now + 60e3 })]), now), { state: 'blocked', needs: 1, working: 0, blocked: 1 })
  assert.equal(stateOf(view([tab({ status: 'idle', limit: now - 1 })]), now).state, 'idle', 'a limit past its reset')
  assert.equal(stateOf(view([tab({ status: 'idle', failed: 'API Error: 529 overloaded' })]), now).state, 'blocked')
  assert.equal(stateOf(view([tab({ status: 'idle', done: true, signedOut: { agent: 'claude', step: 'out', at: 1 } })]), now).state, 'blocked') // U121
  assert.equal(stateOf(view([tab({ status: 'idle', done: true, signedOut: { agent: 'claude', step: 'in', at: 1 } })]), now).state, 'waiting')
  // muted tabs and muted or archived workspaces say nothing, as the Dock's count
  assert.equal(stateOf(view([tab({ status: 'waiting', muted: true })]), now).state, 'idle')
  assert.equal(stateOf(view([tab({ status: 'waiting' })], [{ id: 'w1', muted: true }]), now).state, 'idle')
  assert.equal(stateOf(view([tab({ status: 'running' })], [{ id: 'w1', archived: true }]), now).state, 'idle')
})

test("B15: a thinking screen is the thinking phase, a tool's (grep, a command) is working; the tray counts it, its tip says so, never its words", async () => {
  const { busyPhase } = await import('../src/shared/screens.ts')
  const { readFileSync } = await import('node:fs')
  const foot = '\n────\n❯ \n────\n  ⏵⏵ auto mode on (shift+tab to cycle) · esc to interrupt'
  assert.equal(busyPhase(readFileSync(new URL('./fixtures/screens/claude-busy-2.1.340.txt', import.meta.url), 'utf8'), 'claude'), 'thinking')
  assert.equal(busyPhase(`⏺ I'll look for the config.\n\n✶ Pondering… (12s · ↓ 1.2k tokens · thinking)${foot}`, 'claude'), 'thinking')
  assert.equal(busyPhase(`⏺ Bash(grep -rn "secret: hunter2" src)\n  ⎿  Running…\n\n✶ Pondering… (14s · ↓ 1.3k tokens)${foot}`, 'claude'), undefined, 'a command runs')
  assert.equal(busyPhase(`⏺ Search(pattern: "thinking")\n\n· Searching… (3s · ↑ 20 tokens)${foot}`, 'claude'), undefined, 'the word in a tool call is not the phase')
  assert.equal(busyPhase('✶ Pondering… (12s · thinking)\n❯ ', 'claude'), undefined, 'not at work: no esc to interrupt')
  assert.equal(busyPhase('⠋ - Thinking - s1 - grok\nhi', 'grok'), 'thinking')
  assert.equal(busyPhase('⠋ - Running - s1 - grok\nhi', 'grok'), undefined)
  assert.equal(busyPhase('• Working (5s • esc to interrupt)', 'codex'), undefined)
  const now = 1_000_000
  const i = stateOf(view([tab({ status: 'running', phase: 'thinking' }), tab({ status: 'running' }), tab({ status: 'idle', phase: 'thinking' })]), now)
  assert.deepEqual(i, { state: 'working', needs: 0, working: 2, blocked: 0, thinking: 1 })
  assert.equal(trayTip(i), 'Laki: 2 working (1 thinking)')
})

test("B18: a finished turn's thinking for the bubble's chip: how long and what, from your last message on; a push and the peek never have it", async () => {
  const { turnThought, peekOf } = await import('../src/shared/tray.ts')
  const { pushText } = await import('../src/daemon/push.ts')
  const said = [{ who: 'you', text: 'old' }, { who: 'think', text: 'an old thought', took: 9000 }, { who: 'agent', text: 'old answer' }, { who: 'you', text: 'fix the test' }, { who: 'think', text: 'It fails on a null.', took: 30_400 }, { who: 'tool', text: 'Read a.ts' }, { who: 'think', text: 'Guard it.', took: 9_600 }, { who: 'agent', text: 'Fixed.' }]
  assert.deepEqual(turnThought(said), { s: 40, text: 'It fails on a null.\n\nGuard it.' })
  assert.equal(turnThought(said.slice(0, 4)), undefined, 'none this turn')
  const last = 'Fixed.' // the view's t.last: the answer alone (chatRead without think)
  const p = pushText({ event: 'done', workspace: 'w', tab: 't', agent: 'claude', question: last })
  assert.ok(!p.text.includes('null') && !JSON.stringify(peekOf(last, undefined)).includes('null'))
})

test('Q8 its words: the tooltip and the title', () => {
  assert.equal(trayTip({ needs: 2, working: 3, blocked: 0 }), 'Laki: 2 need you, 3 working')
  assert.equal(trayTip({ needs: 1, working: 0, blocked: 1 }), 'Laki: 1 needs you, 1 blocked')
  assert.equal(trayTip({ needs: 0, working: 0, blocked: 0 }), 'Laki')
  assert.deepEqual([trayTitle({ needs: 2, blocked: 0 }), trayTitle({ needs: 2, blocked: 1 }), trayTitle({ needs: 0, blocked: 1 }), trayTitle({ needs: 0, blocked: 0 })], ['2', '2!', '!', ''])
})

// a BGRA bitmap as a PNG (RGBA, 8 bits, no filter): what nativeImage would make of it
function png(bgra: Buffer, w: number, h: number) {
  const raw = Buffer.alloc((w * 4 + 1) * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [s, d] = [(y * w + x) * 4, y * (w * 4 + 1) + 1 + x * 4]
      raw[d] = bgra[s + 2]
      raw[d + 1] = bgra[s + 1]
      raw[d + 2] = bgra[s]
      raw[d + 3] = bgra[s + 3]
    }
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(8)
    head.writeUInt32BE(data.length)
    head.write(type, 4, 'ascii')
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])))
    return Buffer.concat([head, data, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w)
  ihdr.writeUInt32BE(h, 4)
  ihdr.set([8, 6, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

test('Q8 its four pictures: template images (black, alpha only), each drawn, none the same; waiting is the mark as it was', t => {
  const dir = mkdtempSync(join(tmpdir(), 'laki-tray-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const ink = (b: Buffer) => Array.from({ length: b.length / 4 }, (_, i) => b[i * 4 + 3]).reduce((n, a) => n + a, 0)
  const seen = new Set<string>()
  const inks: Record<string, number> = {}
  for (const s of TRAY_STATES) {
    const b = trayBitmap(s)
    assert.equal(b.length, TRAY_PX * TRAY_PX * 4)
    for (let i = 0; i < b.length; i += 4) assert.deepEqual([b[i], b[i + 1], b[i + 2]], [0, 0, 0], `${s}: black, its alpha alone (a template image)`)
    inks[s] = ink(b)
    assert.ok(inks[s] > 255 * 40, `${s}: drawn`)
    const file = join(dir, `${s}.png`)
    writeFileSync(file, png(b, TRAY_PX, TRAY_PX))
    const f = readFileSync(file)
    assert.ok(f.length > 100 && f.subarray(1, 4).toString() === 'PNG', `${s}.png`)
    seen.add(f.toString('base64'))
  }
  assert.equal(seen.size, TRAY_STATES.length, 'four different pictures')
  // the outline has less ink than the filled mark; working and blocked each add to theirs
  assert.ok(inks.idle < inks.waiting && inks.idle < inks.working && inks.waiting < inks.blocked)
  // U8 quiet: each state slashed, a picture of its own; Q9 drop: the filled mark framed, another
  const b64 = (b: Buffer) => b.toString('base64')
  const plain = new Set(TRAY_STATES.map(s => b64(trayBitmap(s))))
  for (const s of TRAY_STATES) {
    const q = trayBitmap(s, { quiet: true })
    assert.ok(!plain.has(b64(q)), `${s}, quiet: not one of the four`)
    assert.ok(ink(q) > 255 * 40, `${s}, quiet: drawn`)
    for (let i = 0; i < q.length; i += 4) assert.deepEqual([q[i], q[i + 1], q[i + 2]], [0, 0, 0], `${s}, quiet: a template image`)
  }
  const drop = trayBitmap('idle', { drop: true })
  assert.ok(!plain.has(b64(drop)) && b64(drop) !== b64(trayBitmap('idle', { quiet: true })), 'drop: a picture of its own')
  assert.ok(ink(drop) > inks.waiting, 'drop: the filled mark and its frame')
  writeFileSync(join(dir, 'quiet.png'), png(trayBitmap('idle', { quiet: true }), TRAY_PX, TRAY_PX))
})

test('U8 quiet: the tooltip says until when; the choices; the summary as it ends, nothing when nothing happened', () => {
  const now = new Date(2026, 10, 18, 14, 0).getTime()
  const until = now + 30 * 60e3
  assert.equal(trayTip({ needs: 2, working: 0, blocked: 0, quiet: until }, 'Laki', now), `Laki: quiet until ${hhmm(until)}, 2 need you`)
  assert.equal(trayTip({ needs: 0, working: 0, blocked: 0, quiet: now - 1 }, 'Laki', now), 'Laki', 'over: not said')
  const c = quietChoices(now)
  assert.deepEqual(c.map(x => x.label), ['for 30 minutes', 'for 1 hour', 'until tomorrow 9:00'])
  assert.deepEqual(c[2].o, { until: new Date(2026, 10, 19, 9, 0).getTime() })
  assert.deepEqual(quietChoices(new Date(2026, 10, 18, 1, 30).getTime())[2], { label: 'until 9:00', o: { until: new Date(2026, 10, 18, 9, 0).getTime() } }, 'after midnight: this morning')
  const r = (kind: string, text = '') => ({ kind, text }) as any
  assert.equal(quietSummary([r('wait'), r('wait'), r('done'), r('done'), r('done'), r('pr', 'checks fail')]), 'While it was quiet: 2 agents are waiting, 3 finished, 1 check failed')
  assert.equal(quietSummary([r('wait'), r('pr', 'merged'), r('pr', 'checks fail'), r('pr', 'checks fail')]), 'While it was quiet: 1 agent is waiting, 2 checks failed, 1 PR moved')
  assert.equal(quietSummary([]), '', 'nothing happened: nothing said')
  // what still comes: an important ask's card and laki alert's; a finish's, a limit's, a plain notification: not
  assert.deepEqual([quietLets({ ask: true }), quietLets({ alert: 'a1' }), quietLets({}), quietLets(undefined)], [true, true, false, false])
})

test('U15 dockProgress: none, a Ship (its pct or unknown), workflow runs by blocks visited, their mean', () => {
  assert.equal(dockProgress({ tabs: [tab({ status: 'running' })] } as any), -1, 'an agent at work is no progress bar')
  assert.equal(dockProgress({ tabs: [tab({ kind: 'ship', status: 'running' })] } as any), 2, "a Ship with no pct: macOS's indeterminate")
  assert.equal(dockProgress({ tabs: [tab({ kind: 'ship', status: 'running', progress: { pct: 40 } })] } as any), 0.4)
  assert.equal(dockProgress({ tabs: [tab({ kind: 'ship', status: 'exited' })] } as any), -1, 'a Ship done: the bar goes')
  const run = (visits: string[], steps?: number, status = 'running') => ({ status, steps, visits: Object.fromEntries(visits.map(v => [v, 1])) })
  assert.equal(dockProgress({ tabs: [], flows: [run(['a'], 4)] } as any), 0.25)
  assert.equal(dockProgress({ tabs: [], flows: [run(['a', 'b'], 2)] } as any), 0.99, 'never full while it runs')
  assert.equal(dockProgress({ tabs: [], flows: [run(['a'], 4), run(['a', 'b', 'c'], 4)] } as any), 0.5, 'two runs: their mean')
  assert.equal(dockProgress({ tabs: [], flows: [run(['a'])] } as any), 2, "an older daemon's run, no steps: unknown")
  assert.equal(dockProgress({ tabs: [], flows: [run(['a'], 4, 'waiting')] } as any), -1, 'waiting on you is no progress')
  const q = (statuses: string[], o = {}) => ({ project: 'p', at: 0, items: statuses.map((status, i) => ({ ws: `w${i}`, pr: i, status })), ...o })
  assert.equal(dockProgress({ tabs: [], mergeQueues: [q(['merged', 'checking', 'waiting', 'waiting'])] } as any), 0.25, 'a merge queue: its merged share')
  assert.equal(dockProgress({ tabs: [], mergeQueues: [q(['merged', 'stopped'], { stopped: 'x' }), q(['merged'], { done: 1 })] } as any), -1, 'stopped or done: no bar')
})

test('U15 bounceOf: once as a workspace starts waiting, Laki not in front; muted, Do not disturb and the setting', () => {
  const v = (tabs: any[], o: any = {}) => ({ tabs, workspaces: o.workspaces ?? [{ id: 'w1' }, { id: 'w2' }], settings: o.settings ?? {}, dnd: o.dnd }) as any
  const w1 = tab({ status: 'waiting' })
  assert.equal(bounceOf(null, v([w1]), false).bounce, false, 'the first view: nothing bounces')
  let r = bounceOf(new Set(), v([w1]), false)
  assert.equal(r.bounce, true)
  assert.deepEqual([...r.now], ['w1'])
  assert.equal(bounceOf(r.now, v([w1, tab({ status: 'waiting' })]), false).bounce, false, 'the same workspace waiting on: once')
  assert.equal(bounceOf(r.now, v([w1, tab({ workspace: 'w2', status: 'waiting' })]), false).bounce, true, 'another workspace: again')
  assert.equal(bounceOf(new Set(), v([w1]), true).bounce, false, 'Laki in front: no bounce')
  assert.equal(bounceOf(new Set(), v([w1], { settings: { dockBounce: false } }), false).bounce, false, 'turned off')
  assert.equal(bounceOf(new Set(), v([tab({ status: 'waiting', muted: true })]), false).bounce, false, 'a muted tab')
  assert.equal(bounceOf(new Set(), v([w1], { workspaces: [{ id: 'w1', muted: true }] }), false).bounce, false, 'a muted workspace')
  assert.equal(bounceOf(new Set(), v([w1], { dnd: { until: 9 } }), false).bounce, false, 'Do not disturb')
  assert.equal(bounceOf(new Set(), v([w1], { dnd: { until: 9 }, workspaces: [{ id: 'w1', important: true }] }), false).bounce, true, 'Do not disturb lets an important one through')
  r = bounceOf(new Set(['w1']), v([]), false)
  assert.equal(bounceOf(r.now, v([w1]), false).bounce, true, 'answered, then waiting again: it bounces again')
})

test('inboxOf: the asks first, oldest first, with their choices; then 3 at work; muted, archived and shells aside', () => {
  const ws = [{ id: 'w1', name: 'login' }, { id: 'w2', muted: true }, { id: 'w3', archived: true }]
  const opts = Array.from({ length: 12 }, (_, i) => ({ n: i + 1, label: 'opt ' + i }))
  const tabs = [
    tab({ id: 'a', name: 'claude', status: 'waiting', needAt: 20, ask: { options: opts, at: 1, question: 'Run  the\ntests?' } }),
    tab({ id: 'b', name: 'codex', status: 'waiting', needAt: 10 }),
    ...Array.from({ length: 5 }, (_, i) => tab({ id: 'r' + i, name: 'gemini', status: 'running' })),
    tab({ id: 'm', status: 'waiting', muted: true }),
    tab({ id: 'x', status: 'waiting', workspace: 'w2' }),
    tab({ id: 'y', status: 'waiting', workspace: 'w3' }),
    tab({ id: 's', kind: 'shell', status: 'waiting' }),
  ]
  const l = inboxOf(view(tabs, ws), t => (t === 'b' ? 'Which branch?' : undefined))
  assert.deepEqual(l.map(i => i.tab), ['b', 'a', 'r0', 'r1', 'r2'])
  assert.deepEqual(l[0], { tab: 'b', title: 'login · codex', body: 'Which branch?', kind: 'ask' })
  assert.equal(l[1].body, 'Run the tests?')
  assert.equal(l[1].options!.length, 9, 'keys 1-9')
  assert.equal(l.filter(i => i.kind === 'working').length, INBOX_WORKING)
  const many = inboxOf(view(Array.from({ length: 20 }, (_, i) => tab({ id: 'q' + i, status: 'waiting' }))))
  assert.equal(many.length, INBOX_ASKS)
  assert.deepEqual(inboxOf(view([tab({ status: 'idle' })])), [])
})

test('inboxOf: then the finished ones (done, idle), the newest first, 3 at most: a Reply each; one at work or waiting again is not one', () => {
  const tabs = [
    ...Array.from({ length: 5 }, (_, i) => tab({ id: 'd' + i, status: 'idle', done: true, needAt: i, progress: { pct: 100, note: `Did  ${i}` } })),
    tab({ id: 'w', status: 'waiting', done: true }),
    tab({ id: 'r', status: 'running', done: true }),
    tab({ id: 'i', status: 'idle' }),
  ]
  const l = inboxOf(view(tabs, [{ id: 'w1', name: 'login' }]))
  assert.deepEqual(l.map(i => `${i.tab}:${i.kind}`), ['w:ask', 'r:working', 'd4:done', 'd3:done', 'd2:done'])
  assert.equal(l.filter(i => i.kind === 'done').length, INBOX_DONE)
  assert.equal(l[2].body, 'Did 4')
})

test("inboxOf: a finished turn's files ride on its card (a sum, a line a file); none when it changed nothing", () => {
  const files = Array.from({ length: 14 }, (_, i) => ({ path: `src/f${i}.ts`, add: i, del: 1, status: 'M' }))
  const l = inboxOf(view([tab({ id: 'd', status: 'idle', done: true, needAt: 2, changes: { at: 1, add: 91, del: 14, n: 20, files } }), tab({ id: 'z', status: 'idle', done: true, needAt: 1, changes: { at: 1, add: 0, del: 0, n: 0, files: [] } })]))
  const [d, z] = l
  assert.equal(d.diff!.split('\n')[0], '20 files · +91 −14')
  assert.equal(d.diff!.split('\n')[1], 'M src/f0.ts  +0 −1')
  assert.equal(d.diff!.split('\n').at(-1), '… 8 more', '12 files shown of 20')
  assert.equal(z.diff, undefined, 'no changes: no files box')
  assert.equal(changesText({ at: 1, add: 1, del: 0, n: 1, files: [{ path: 'a', add: 1, del: 0, status: 'A' }] }), '1 file · +1 −0\nA a  +1 −0')
  // B25: a changed line under a file that has one, as the diff's own; none past Everything (What a push says)
  const one = { at: 1, add: 2, del: 0, n: 2, files: [{ path: 'a.ts', add: 1, del: 0, status: 'M', line: '+ return total' }, { path: 'b.ts', add: 1, del: 0, status: 'M' }] }
  assert.equal(changesText(one), '2 files · +2 −0\nM a.ts  +1 −0\n+ return total\nM b.ts  +1 −0')
  assert.ok(!inboxOf(view([tab({ id: 'd', status: 'idle', done: true, needAt: 2, changes: one })]), undefined, false, undefined, true)[0].diff!.includes('return total'))
})

test("B28: whose agents get a bubble: not a muted tab's, nor a muted or archived workspace's; a bot's whose agent needs you (not muted in the view) does", () => {
  const w = (o = {}) => ({ id: 'w', ...o }) as any
  assert.ok(agentShown(w(), tab({})))
  assert.ok(agentShown(w({ fromBot: { id: 'b' }, muted: false }), tab({ status: 'waiting' })))
  for (const [ws, t] of [[w({ muted: true }), tab({})], [w({ archived: true }), tab({})], [w(), tab({ muted: true })], [w(), tab({ kind: 'shell' })], [undefined, tab({})]] as const) assert.equal(agentShown(ws, t), false)
})

test('inboxCards: a finished one keeps its diff (cut at 4,000) and its Reply; a working one gets none', () => {
  const [done, work] = inboxCards([{ tab: 't', kind: 'done', title: 'Done', body: 'ok', diff: 'x'.repeat(5000) }, { tab: 'w', kind: 'working', title: 'W', body: '', diff: 'y' }])
  assert.equal(done.reply, true)
  assert.equal(done.diff!.length, 4000)
  assert.equal(done.tone, 'ok')
  assert.equal(work.diff, undefined)
  assert.equal(inboxCards([{ tab: 't', kind: 'done', title: 'D', body: '' }])[0].diff, undefined, 'no diff: no box')
})

test("inboxOf: an ask as the cards on screen have it: an Edit's diff, a command's ? (Laki AI on), each standing choice's scope", () => {
  const ws = [{ id: 'w1', name: 'login' }]
  const menu = [{ n: 1, label: 'Yes' }, { n: 2, label: "Yes, and don't ask again for: rm *" }, { n: 3, label: 'No' }]
  const tabs = [
    tab({ id: 'e', name: 'claude', preset: 'claude', status: 'waiting', needAt: 1, ask: { options: [{ n: 1, label: 'Yes' }, { n: 2, label: 'No' }], at: 1, tool: 'Edit', what: 'a.ts', diff: '-old\n+new' } }),
    tab({ id: 'c', name: 'claude', preset: 'claude', status: 'waiting', needAt: 2, ask: { options: menu, at: 1, tool: 'Bash', what: 'rm -rf build' } }),
  ]
  const [edit, cmd] = inboxOf(view(tabs, ws), undefined, true)
  assert.equal(edit.diff, '-old\n+new')
  assert.equal(cmd.at, 1, "which ask it is: an explanation is that one's")
  assert.equal(edit.explain, undefined, 'an Edit has no ? (a command has)')
  assert.equal(cmd.explain, true)
  assert.deepEqual(cmd.options!.map(o => o.scope), [undefined, "Yes, and don't ask again for: rm *", undefined], 'the standing one carries its words: the card shows its rule, broad in the warning color')
  assert.equal(inboxOf(view(tabs, ws))[1].explain, undefined, 'Laki AI off: no ?')
})

test('inboxOf and inboxCards: Allow N safe marks only the plain permission asks bulkOk passes, by their own time', () => {
  const yn = [{ n: 1, label: 'Yes' }, { n: 2, label: 'No' }]
  const tabs = [
    tab({ id: 'ok', status: 'waiting', needAt: 1, ask: { options: yn, at: 5, tool: 'Bash', what: 'npm test' } }),
    tab({ id: 'risky', status: 'waiting', needAt: 2, ask: { options: yn, at: 5, tool: 'Bash', what: 'rm -rf /' } }),
    tab({ id: 'always', status: 'waiting', needAt: 3, ask: { options: [{ n: 1, label: "Yes, and don't ask again for: npm *" }, { n: 2, label: 'No' }], at: 5, tool: 'Bash', what: 'npm test' } }),
    tab({ id: 'secret', status: 'waiting', needAt: 4, secret: { id: 's', label: 'KEY' }, ask: { options: yn, at: 5, tool: 'Bash', what: 'npm test' } }),
    tab({ id: 'outside', status: 'waiting', needAt: 5, ask: { options: yn, at: 5, tool: 'Edit', what: '/etc/hosts' } }),
    tab({ id: 'boxed', status: 'waiting', needAt: 6, sandbox: true, ask: { options: yn, at: 5, tool: 'Edit', what: '/etc/hosts' } }),
    tab({ id: 'untimed', status: 'waiting', needAt: 7, ask: { options: yn, tool: 'Bash', what: 'npm test' } }),
    tab({ id: 'cut', status: 'waiting', needAt: 8, ask: { options: yn, at: 5, tool: 'Bash', what: 'npm run a very long one…' } }),
    tab({ id: 'nomenu', status: 'waiting', needAt: 9, ask: { options: [], at: 5, tool: 'Bash', what: 'npm test' } }),
  ]
  const l = inboxOf(view(tabs))
  assert.deepEqual(l.filter(i => i.safe).map(i => i.tab), ['ok', 'boxed'], 'never risky, a standing choice, a secret, outside its worktree unsandboxed, an untimed, a cut one or one with no yes to send')
  const cards = inboxCards(l)
  assert.deepEqual(cards.filter(c => c.safe).map(c => c.tab), ['ok', 'boxed'])
  assert.equal(inboxCards([{ tab: 'x', kind: 'ask', title: 'X', body: '', safe: true }])[0].safe, undefined, 'none without its time: main could not tell it the same ask')
  assert.equal(inboxCards([{ tab: 'x', kind: 'done', title: 'X', body: '', at: 1, safe: true }])[0].safe, undefined, 'an ask only')
})

test("quietUntil: today's time within a day; past it, the day too (laki quiet on's week)", async () => {
  const { quietUntil, hhmm } = await import('../src/shared/tray.ts')
  const now = Date.UTC(2026, 11, 1, 12)
  assert.equal(quietUntil(now + 3600e3, now), `until ${hhmm(now + 3600e3)}`)
  assert.match(quietUntil(now + 7 * 864e5, now), new RegExp(`^until \\S+ ${hhmm(now + 7 * 864e5).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`))
})

test("Peek: the last answer in a line, a secret's shape masked, cut to 240; the top 5 files by lines changed; none for a private project's in Recording mode; main's check keeps it text", () => {
  const files = [1, 50, 3, 40, 2, 30, 9].map((n, i) => ({ path: `src/f${i}.ts`, status: 'M', add: n, del: 1 }))
  const c = { at: 1, add: 135, del: 7, n: 7, files } as any
  const long = `Done.\n\n<script>alert(1)</script> key sk-ant-api03-${'a'.repeat(40)} ${'word '.repeat(80)}`
  const p = peekOf(long, c)!
  assert.equal(p.summary.length, PEEK_MAX)
  assert.ok(p.summary.endsWith('…') && !p.summary.includes('\n'))
  assert.ok(p.summary.includes('<script>alert(1)</script>'), 'as written: the pages show it by textContent, never as HTML')
  assert.ok(!p.summary.includes('a'.repeat(40)), 'the key masked')
  assert.deepEqual(p.files.map(f => f.path), ['src/f1.ts', 'src/f3.ts', 'src/f5.ts', 'src/f6.ts', 'src/f2.ts'])
  assert.equal(p.files.length, PEEK_FILES)
  assert.equal(peekOf('short', undefined)!.summary, 'short')
  assert.equal(peekOf(long, c, true), undefined, 'hidden: nothing of it')
  assert.equal(peekOf('', undefined), undefined)
  // inboxOf: a finished one's Peek, none for a hidden project's
  const view = { workspaces: [{ id: 'w1', project: 'p1', name: 'one' }, { id: 'w2', project: 'secret', name: 'two' }], tabs: [{ id: 't1', workspace: 'w1', kind: 'agent', name: 'claude', status: 'idle', done: true, needAt: 2, last: 'Fixed it', changes: c }, { id: 't2', workspace: 'w2', kind: 'agent', name: 'claude', status: 'idle', done: true, needAt: 1, last: 'Private words', changes: c }] } as any
  const items = inboxOf(view, undefined, false, p => p === 'secret')
  assert.equal(items.find(i => i.tab === 't1')!.peek!.summary, 'Fixed it')
  assert.equal(items.find(i => i.tab === 't2')!.peek, undefined)
  // main's check: a page's peek cut and typed, junk dropped
  const [card] = inboxCards([{ tab: 't1', kind: 'done', title: 'x', body: 'y', peek: { summary: 'z'.repeat(999), files: [{ path: 'a', add: -3, del: 'x' }, null, { path: 7 }] } }])
  assert.deepEqual(card.peek, { summary: 'z'.repeat(PEEK_MAX), files: [{ path: 'a', add: 0, del: 0 }] })
  assert.equal(inboxCards([{ tab: 't1', kind: 'ask', title: 'x', body: 'y', peek: { summary: 'z' } }])[0].peek, undefined, "an ask's: none")
})

// B1: a file's diff as git writes it, each change a line with its sign
const fileDiff = (file: string, lines: string[], head = '@@ -1,3 +1,4 @@') => [`diff --git a/${file} b/${file}`, 'index 1..2 100644', `--- a/${file}`, `+++ b/${file}`, head, ...lines].join('\n')

test('the riskiest changed line: auth before a migration before a delete before a lock file, a test last; a line that decides something, with its sign', () => {
  const auth = fileDiff('src/auth/session.ts', [' const a = 1', "+import { x } from './x'", '+// allow admins', '+}', '+  const n = 2', '+  if (user.role === "admin") return true', '-  return false'])
  const sql = fileDiff('db/migrate/2_drop.sql', ['+-- tidy', '+DROP TABLE users;'])
  const gone = fileDiff('src/guard.ts', ['-export function guard() {', '-  return check()', '-}'], '@@ -1,3 +0,0 @@')
  const lock = fileDiff('package-lock.json', ['+      "resolved": "https://registry.npmjs.org/left-pad"'])
  const plain = fileDiff('src/view.ts', ['+const color = "red"'])
  const inTest = fileDiff('test/auth.test.ts', ['+assert.ok(allow)'])
  assert.deepEqual(topRiskLine([plain, lock, gone, sql, inTest, auth].join('\n')), { file: 'src/auth/session.ts', reason: 'auth', n: 6, line: '+ if (user.role === "admin") return true' })
  assert.deepEqual(topRiskLine([plain, lock, gone, sql, inTest].join('\n')), { file: 'db/migrate/2_drop.sql', reason: 'migration', n: 2, line: '+ DROP TABLE users;' })
  assert.deepEqual(topRiskLine([lock, gone].join('\n')), { file: 'src/guard.ts', reason: 'deletes', line: '- return check()' })
  assert.equal(topRiskLine([plain, lock].join('\n'))!.reason, 'lockfile')
  assert.equal(topRiskLine(inTest)!.file, 'test/auth.test.ts', 'a test when nothing else has a mark')
  assert.equal(topRiskLine(plain), undefined)
  assert.equal(topRiskLine(''), undefined)
  assert.equal(topRiskLine(fileDiff('src/auth.ts', ['+}', '+', '+// a note'])), undefined, 'nothing to read in it')
  const long = topRiskLine(fileDiff('src/auth.ts', [`+  return allow(${'user, '.repeat(60)})`]))!.line
  assert.ok(long.length <= RISK_LINE && long.endsWith('…'), long)
})

test("B25: a changed line of each file asked for, the one that says most, a secret in it masked, 80 characters at most; none where only marks changed", () => {
  const diff = [fileDiff('src/a.ts', ["+import { x } from './x'", '+  const n = 2', '+  if (!cart) return 0']), fileDiff('config.yml', [`+token: ghp_${'a1B2'.repeat(9)}`]), fileDiff('src/b.ts', ['+}']), fileDiff('src/c.ts', [`+const all = [${'one, '.repeat(40)}]`]), fileDiff('src/d.ts', ['+const d = 1'])].join('\n')
  const l = turnLines(diff, ['src/a.ts', 'config.yml', 'src/b.ts', 'src/c.ts'])
  assert.equal(l.get('src/a.ts'), '+ if (!cart) return 0')
  assert.match(l.get('config.yml')!, /^\+ token: /)
  assert.ok(!l.get('config.yml')!.includes('a1B2'))
  assert.deepEqual([l.has('src/b.ts'), l.has('src/d.ts')], [false, false], 'nothing to read, not asked for')
  assert.ok(l.get('src/c.ts')!.length <= TURN_LINE && l.get('src/c.ts')!.endsWith('…'))
})

test("the riskiest line shows no secret: a key's shape, a key's block, a weak password by its name", () => {
  const key = `sk-ant-api03-${'a1B2'.repeat(10)}`
  const line = (file: string, ...l: string[]) => topRiskLine(fileDiff(file, l))?.line ?? ''
  assert.ok(!line('src/auth.ts', `+  return login("${key}")`).includes('a1B2a1B2'))
  for (const [file, l] of [
    ['src/auth.ts', "+  const password = 'hunter2'"], ['src/auth.ts', '+  return login({ "password": "hunter2" })'], ['src/auth.ts', '+  setPassword(`hunter2`)'],
    ['db/migrate/1.sql', "+CREATE USER app IDENTIFIED BY 'hunter2';"], ['config/secrets.yml', '+  db_password: hunter2'], ['secrets/.env', '+API_KEY=hunter2'], ['src/auth.sh', '+export DB_PASSWORD=hunter2'], ['src/auth.ts', "+  token: 'hunter2 and a line that never ends"],
    ['src/auth.ts', "+  return login('admin', 'hunter2')"], ['db/migrate/2.sql', "+INSERT INTO users VALUES ('a@b.c', 'hunter2');"], ['src/auth.ts', "+  headers: { authorization: 'Basic hunter2hunter2' }"], ['auth/nginx.conf', '+  proxy_set_header Authorization Basic hunter2hunter2;'],
  ]) assert.ok(line(file, l).includes('••••') && !line(file, l).includes('hunter2'), `${file}: ${line(file, l)}`)
  const body = Array.from({ length: 4 }, (_, i) => `+${String(i).repeat(2)}${'MIIEvQIBADANBg'.repeat(4)}`)
  const fake = (w: string) => `+-----${w} PRIVATE KEY-----`
  assert.ok(!line('secrets/server.pem', fake('BEGIN'), ...body, fake('END')).includes('MIIEv'))
  assert.ok(!line('secrets/server.pem', ...body).includes('MIIEv'), "a block's middle alone")
  assert.equal(line('src/auth.ts', '+  if (req.token === user.token) return next()'), '+ if (req.token === user.token) return next()', 'code that only names one is as it is')
})

test("a finished card has the turn's riskiest line, in the Inbox and on the island; none for a clean turn, a private project's, or with What a push says past Everything", () => {
  const risk = { file: 'src/auth.ts', reason: 'auth', line: '+ return true' }
  const c = { at: 1, add: 1, del: 0, n: 1, files: [{ path: 'src/auth.ts', status: 'M', add: 1, del: 0 }], risk } as any
  assert.deepEqual(peekOf('Done', c)!.risk, risk)
  assert.equal(peekOf('Done', c, true), undefined)
  assert.deepEqual(peekOf('Done', c, false, true), { summary: 'Done', files: [{ path: 'src/auth.ts', add: 1, del: 0 }] })
  assert.deepEqual(peekOf('Done', { ...c, risk: undefined }), { summary: 'Done', files: [{ path: 'src/auth.ts', add: 1, del: 0 }] }, 'a clean one as it was')
  assert.deepEqual([undefined, {}, { webhook: {} }, { webhook: { detail: 'titles' } }, { webhook: { detail: 'none' } }].map(s => plainCards(s as any)), [false, false, false, true, true])
  const view = { workspaces: [{ id: 'w1', project: 'p1', name: 'one' }], tabs: [{ id: 't1', workspace: 'w1', kind: 'agent', name: 'claude', status: 'idle', done: true, needAt: 2, last: 'Fixed it', changes: c }] } as any
  assert.deepEqual(inboxCards(inboxOf(view))[0].peek!.risk, risk)
  assert.equal(inboxCards(inboxOf(view, undefined, false, undefined, true))[0].peek!.risk, undefined)
  // main's check: cut, masked again, junk dropped
  assert.equal(riskOk({ file: 'a', reason: 'auth', line: `+ x sk-ant-api03-${'b2C3'.repeat(10)}` })!.line.includes('b2C3b2C3'), false)
  assert.equal(riskOk({ file: 'a', reason: 'auth', line: 'x'.repeat(500) })!.line.length, RISK_LINE)
  for (const no of [undefined, null, 'x', {}, { file: 'a', reason: 'b' }, { file: 'a', reason: 'b', line: '' }, { file: 1, reason: 'b', line: 'x' }]) assert.equal(riskOk(no), undefined)
})

test("B8: the Inbox has the workflow runs that wait on you, under the agents' asks and over what's at work, with their choices", () => {
  const run = (id: string, o: object = {}) => ({ id, workflow: 'w', source: 'yours', project: 'p', name: id, status: 'waiting', at: 1, wait: { kind: 'ask', question: 'Which?', options: ['A', 'B'] }, ...o })
  const view = {
    workspaces: [{ id: 'a', name: 'fix', project: 'p' }],
    tabs: [{ id: 't1', workspace: 'a', kind: 'agent', name: 'claude', status: 'running' }, { id: 't2', workspace: 'a', kind: 'agent', name: 'codex', status: 'waiting' }],
    flows: [run('pick'), run('ship', { at: 2, wait: { kind: 'confirm', question: 'Open a PR?', options: ['Do it', 'Stop the run'] } }), run('going', { status: 'running', wait: undefined })],
  } as any
  assert.deepEqual(stateOf({ ...view, tabs: [] }), { state: 'waiting', needs: 2, working: 0, blocked: 0 }, 'the icon says one waits')
  const items = inboxOf(view)
  assert.deepEqual(items.map(i => i.run?.id ?? i.tab), ['t2', 'pick', 'ship', 't1'])
  const cards = inboxCards(items)
  assert.deepEqual(cards.map(c => c.title), ['fix · codex', 'Workflow pick', 'Workflow ship', 'fix · claude'])
  assert.deepEqual(cards[1].actions, [{ text: 'A', flow: { id: 'pick', n: 0, q: 'Which?' } }, { text: 'B', flow: { id: 'pick', n: 1, q: 'Which?' } }])
  assert.deepEqual([cards[1].click, cards[2].click], [undefined, true], "a confirm's: no key answers it")
  assert.match(cards[2].body, /^Open a PR\? \(before it does something others see\)$/)
  assert.deepEqual(inboxCards([{ tab: '', title: 'x', body: 'y', kind: 'ask', run: { id: 'a b', q: 'x', options: ['A'], to: 'laki://workflows/w' } }]), [], 'not a run: no card')
})

test('U44: a risk line opens its own file in Changes: a path inside the workspace, nothing that leads out of it', () => {
  assert.deepEqual(['src/auth.ts', 'a b/ü.ts', '..foo/bar..ts', '.env'].map(changedPath), ['src/auth.ts', 'a b/ü.ts', '..foo/bar..ts', '.env'])
  for (const bad of ['../x', 'a/../../x', 'a/..', '..', '/etc/passwd', '~/x', 'C:\\x', 'a\\..\\b', 'a\nb', 'a\0b', '', 'x'.repeat(301), 5, null, undefined, {}]) assert.equal(changedPath(bad), undefined, String(bad))
})

test("B12: an ask card's no takes words: which choice it is, and what its click sends", () => {
  const opts = (...l: string[]) => l.map((label, i) => ({ n: i + 1, label }))
  const [ask, question, done] = inboxCards([
    { tab: 'a', kind: 'ask', title: 'fix-cart', body: 'npm test', options: opts('Yes', "Yes, and don't ask again", 'No, and tell Claude what to do differently (esc)') },
    { tab: 'b', kind: 'ask', title: 'docs', body: 'Which?', options: opts('Postgres', 'SQLite') },
    { tab: 'c', kind: 'done', title: 'x', body: 'done' },
  ])
  assert.deepEqual([noAt(ask), noAt(question), noAt(done)], [2, -1, -1])
  assert.equal(noAt({ ...ask, click: true }), -1, "a workflow's confirm takes none")
  assert.deepEqual(answerCall('a', ask.actions[2], '  use vitest '), { tab: 'a', n: 3, label: 'No, and tell Claude what to do differently (esc)', say: 'use vitest' })
  for (const none of ['', '   ', undefined, 5]) assert.deepEqual(answerCall('a', ask.actions[2], none), { tab: 'a', n: 3, label: 'No, and tell Claude what to do differently (esc)' }, 'a plain no')
  assert.deepEqual(answerCall('a', { pick: 'last' }, 'why'), { tab: 'a', pick: 'last', say: 'why' })
})

test('B16: an agent’s windows that wait are counted; one Recording mode hides, and a muted workspace’s, aside', () => {
  const p = (id: string, o: object = {}) => ({ id, title: 't', name: 'n', at: 1, till: 2, ...o })
  const v = { ...view([tab({ status: 'running' })], [{ id: 'w1' }, { id: 'quiet', muted: true }]), popups: [p('a', { ws: 'w1' }), p('b'), p('c', { hid: true }), p('d', { ws: 'quiet' })] }
  assert.deepEqual(stateOf(v as never, 5), { state: 'waiting', needs: 2, working: 1, blocked: 0 })
})

// B19: the title beside the icon: someone waiting, its count as before; one agent working alone, its tab's name (cut
// at 12) and the Dock bar's percent when known; two or more, "2 working"; nobody, nothing
test('B19: trayTitle: waiting keeps the count; one working, its name and percent; two, a count; none, empty', () => {
  assert.equal(trayTitle({ needs: 2, blocked: 0, working: 1, who: 'fix-cart' }), '2', 'someone waits: the count')
  assert.equal(trayTitle({ needs: 0, blocked: 0, working: 1, who: 'fix-cart-total-now' }), 'fix-cart-to…')
  assert.equal(trayTitle({ needs: 0, blocked: 0, working: 1, who: 'ship', progress: 0.42 }), 'ship 42%')
  assert.equal(trayTitle({ needs: 0, blocked: 0, working: 1, who: 'ship', progress: 2 }), 'ship', 'unknown: no percent')
  assert.equal(trayTitle({ needs: 0, blocked: 0, working: 1, who: 'ship', progress: 0 }), 'ship', 'not under way yet: no percent')
  assert.equal(trayTitle({ needs: 0, blocked: 0, working: 2, who: 'x' }), '2 working')
  assert.equal(trayTitle({ needs: 0, blocked: 0, working: 0 }), '')
  const t = (id: string, status: string) => ({ id, name: id, workspace: 'w', kind: 'agent', status, done: false }) as never
  const one = stateOf({ tabs: [t('fix-cart', 'running'), t('idle', 'idle')], workspaces: [{ id: 'w' }] as never })
  assert.deepEqual([one.state, one.who], ['working', 'fix-cart'])
  assert.equal(stateOf({ tabs: [t('a', 'running'), t('b', 'running')], workspaces: [{ id: 'w' }] as never }).who, undefined)
})

// B23: an agent's window that waits is in the Inbox, as the badge counts it: its safe choices as buttons (alertAnswer),
// a form none (its click opens it); the count and the Inbox agree
test('B23: a waiting window in the Inbox: its choices answer it, a form opens; the badge count and the Inbox agree', () => {
  const v = { ...view([tab({ id: 't1', status: 'idle' })]), popups: [
    { id: 'p1', title: 'Which layout?', name: 'claude', ws: 'w1', at: 2, till: 9e15, choices: ['Left', 'Right'] },
    { id: 'p2', title: 'Deploy where?', name: 'claude', ws: 'w1', at: 1, till: 9e15 },
  ] }
  const l = inboxOf(v)
  assert.deepEqual(l.map(x => [x.tab, x.kind, x.popup?.choices]), [['@popup:p2', 'ask', []], ['@popup:p1', 'ask', ['Left', 'Right']]])
  assert.equal(stateOf(v).needs, l.filter(x => x.kind === 'ask').length, 'the count and the Inbox agree')
  const [form, pick] = inboxCards(l)
  assert.deepEqual(pick.actions, [{ text: 'Left', alert: { id: 'p1', choice: 'Left' } }, { text: 'Right', alert: { id: 'p1', choice: 'Right' } }])
  assert.deepEqual([form.tab, form.actions], ['@popup:p2', []], 'a form: no buttons, its click opens it')
  assert.equal(inboxCards([{ ...l[1], tab: '@popup:other' }]).length, 0, "a popup item whose tab isn't its own: none")
})

test('B38: the Inbox has one row a bot that asks, with its options; a click answers its question, by its id and in its chat; none of its own: its chat opens', () => {
  const bots = [{ id: 'b1', name: 'Helper', state: 'asks', at: 2, ask: { id: 'q1', text: 'Merge it?', options: ['Yes', 'No'], thread: { id: 't1', title: 'Docs' } } }, { id: 'b2', name: 'Keeper', state: 'asks', at: 1, ask: { id: 'q2', text: 'Type the key', options: [], vault: true } }, { id: 'b3', name: 'Off', off: true, state: 'asks', ask: { id: 'q3', text: 'x', options: ['a'] } }]
  const v = { ...view([tab({ id: 'w', status: 'waiting' })]), bots } as never
  const cards = inboxCards(inboxOf(v))
  assert.deepEqual(cards.slice(1).map(c => [c.key, c.to, c.title, c.body, c.actions.map(a => a.text)]), [
    ['inbox:bot:q2', 'laki://bots/b2', 'Keeper asks you', 'Type the key', []],
    ['inbox:bot:q1', 'laki://bots/b1?thread=t1', 'Helper asks you', 'Merge it?', ['Yes', 'No']],
  ])
  assert.deepEqual(cards[2].actions[1], { text: 'No', bot: { chat: 'bot:b1:t1', id: 'q1', n: 1 } })
  assert.equal(stateOf(v).state, 'waiting')
  assert.deepEqual(inboxCards([{ tab: '', kind: 'ask', title: 'x', body: 'y', bot: { id: '../x', card: 'c', options: [{ n: 0, label: 'a' }] } }]), [], 'not an id')
})
