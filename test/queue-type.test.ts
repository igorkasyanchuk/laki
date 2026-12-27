// R24, R25: what's typed into a tab: a queued message whose session ends on the way is kept, first in the queue; a
// failed one never stops the next (daemon/queue.ts typeInto, deliver)
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { until } from './helpers.ts'

const home = mkdtempSync(join(tmpdir(), 'laki-queue-'))
Object.assign(process.env, { HOME: home, LAKI_HOME: join(home, 'data') }) // core reads them as it loads: never yours
mkdirSync(join(home, 'data'))
const core = await import('../src/daemon/core.ts')
core.load()
const { rtOf, sessions, state } = core // state: as loaded
const { deliver, noteFirst, typeInto } = await import('../src/daemon/queue.ts')
const { Session } = await import('../src/daemon/session.ts')
const unhandled: unknown[] = []
process.on('unhandledRejection', e => unhandled.push(e))

// an agent's stand-in: cat says back each line it's given
const start = (tab: string) => {
  const s = new Session(tab, '/bin/sh', ['-c', 'echo ready; exec cat'], { cwd: '/tmp', env: { PATH: process.env.PATH ?? '' }, cols: 80, rows: 12 })
  sessions.set(tab, s)
  return s
}
const ready = (s: InstanceType<typeof Session>) => until(() => s.screenText(12).includes('ready'), 'it runs')
test.after(() => [...sessions.values()].forEach(s => s.pty.kill('SIGKILL')))
process.on('exit', () => rmSync(home, { recursive: true, force: true })) // after its last save

test('R25: a message that fails (its text, the terminal) resolves false and the next one is typed; nothing unhandled', async () => {
  const s = start('t-fail')
  await ready(s)
  assert.equal(await typeInto(s, Promise.reject(new Error('boom'))), false)
  assert.equal(await typeInto(s, 'second'), true)
  await until(() => s.screenText(12).split('second').length > 2, 'typed, and said back by cat')
  const write = s.pty.write
  s.pty.write = () => {
    s.pty.write = write
    throw new Error('EIO')
  }
  assert.deepEqual(await Promise.all([typeInto(s, 'lost'), typeInto(s, 'third')]), [false, true])
  await until(() => s.screenText(12).split('third').length > 2, 'the one after it')
  assert.ok(!s.screenText(12).includes('lost'))
  s.pty.kill('SIGKILL')
  await until(() => s.exited, 'ended')
  assert.equal(await typeInto(s, 'nobody'), false)
  assert.equal(s.write('x'), false)
  assert.deepEqual(unhandled, [])
})

test('U98: a /command or a ! line goes alone, also with colors before it; a slash inside a sentence does not; Send all refuses it, the queue as it was', async () => {
  const { queueSendAll, sendsAlone } = await import('../src/daemon/queue.ts')
  assert.deepEqual(['\x1b[31m/compact\x1b[0m', ' !ls', '\x07/clear', 'use src/a.ts or b/c', 'wait! go', ''].map(sendsAlone), [true, true, true, false, false, false])
  const queue = ['first', '\x1b[31m/compact\x1b[0m']
  const tab = { id: 't-alone', workspace: 'w', kind: 'agent', preset: 'claude', name: 'claude', queue: [...queue] } as (typeof state.tabs)[number]
  state.tabs.push(tab)
  assert.throws(() => queueSendAll(tab.id), /a \/command or ! line is queued for claude/)
  assert.deepEqual(tab.queue, queue)
  state.tabs.splice(state.tabs.indexOf(tab), 1)
})

test("the project's note goes before words, never before a /command or a ! line: the next message has it", () => {
  const tab = { id: 't-note' } as (typeof state.tabs)[number]
  rtOf(tab.id).noteDue = 'a note'
  assert.deepEqual([noteFirst(tab, '/status'), noteFirst(tab, '!ls')], ['/status', '!ls'])
  assert.match(noteFirst(tab, 'hello'), /a note[^]*hello$/)
  assert.equal(noteFirst(tab, 'again'), 'again')
})

test('R24: a queued message whose session ends while it is typed stays first in the queue, and goes once the tab is up again', async () => {
  state.workspaces.push({ id: 'w', project: 'p', path: '/tmp', branch: '', base: '', kind: 'local', created: 1, port: 0 } as (typeof state.workspaces)[number])
  const tab = { id: 't-queue', workspace: 'w', kind: 'agent', preset: 'claude', name: 'claude', queue: ['first', 'then this'] } as (typeof state.tabs)[number]
  state.tabs.push(tab)
  const r = rtOf(tab.id)
  Object.assign(r, { status: 'idle', noteDue: 'a note' })
  const s = start(tab.id)
  await ready(s)
  assert.equal(deliver(tab.id), true)
  assert.deepEqual([tab.queue, r.status, r.noteDue], [['then this'], 'running', undefined])
  r.status = 'idle'
  assert.equal(deliver(tab.id), false, 'one at a time')
  r.status = 'running'
  s.pty.kill('SIGKILL') // within the wait before its Enter
  await until(() => tab.queue?.length === 2, 'kept')
  assert.deepEqual([tab.queue, r.status, r.noteDue], [['first', 'then this'], 'idle', 'a note'])
  assert.equal(deliver(tab.id), false, 'no session: it waits')
  const again = start(tab.id)
  await ready(again)
  assert.equal(deliver(tab.id), true)
  await until(() => again.screenText(12).split('first').length > 2, 'typed in')
  assert.deepEqual(tab.queue, ['then this'])
  // closed meanwhile: nothing to put it back in
  await until(() => ((r.status = 'idle'), deliver(tab.id)), 'the next')
  state.tabs.splice(state.tabs.indexOf(tab), 1)
  again.kill()
  await until(() => again.exited, 'ended')
  assert.equal(tab.queue, undefined)
  assert.deepEqual(unhandled, [])
})

// R104: Stop all, or a session's end, while a queued message or Send all's is on its way
test('R104: Stop all before the paste types nothing, before the Enter sends none; the messages are kept apart and held; a session that ends restores them, and each its own bot', async () => {
  const { queueResume, queueSendAll, queueSet, stopAll } = await import('../src/daemon/queue.ts')
  const { followHooks, followOn } = await import('../src/daemon/botFollow.ts')
  const told: string[][] = []
  followHooks.tell = (tab, _what, _quoted, _end, only) => void told.push((tab.follows ?? []).filter(f => only?.includes(f.id)).map(f => f.bot))
  const tab = { id: 't-all', workspace: 'w', kind: 'agent', preset: 'claude', name: 'claude' } as (typeof state.tabs)[number]
  state.tabs.push(tab)
  const r = rtOf(tab.id)
  const fill = (...msgs: [string, string?][]) => {
    delete tab.follows
    delete tab.queueHeld
    tab.queue = []
    for (const [text, bot] of msgs) tab.queue.push(text), followOn(tab, bot ? { bot, name: bot } : undefined, text)
  }
  const wrote: string[] = []
  const gate = async () => {
    const s = start(tab.id)
    await ready(s)
    const write = s.pty.write.bind(s.pty)
    s.pty.write = (d: string | Buffer) => (wrote.push(String(d)), write(d as string))
    wrote.length = 0
    return s
  }
  const waits = () => (tab.follows ?? []).map(f => [f.bot, f.state, f.nth ?? 0])
  let s = await gate()
  // before the paste (another message is still being typed)
  fill(['one', 'ann'], ['two', 'bob'])
  r.status = 'running'
  let open = () => {}
  const first = typeInto(s, new Promise<string>(ok => (open = () => ok('earlier'))))
  queueSendAll(tab.id)
  assert.deepEqual([tab.queue, waits()], [undefined, [['ann', 'armed', 0], ['bob', 'armed', 0]]])
  assert.deepEqual(stopAll(tab.id).stopped, [tab.id])
  assert.deepEqual([tab.queue, tab.queueHeld, waits()], [['one', 'two'], true, [['ann', 'queued', 0], ['bob', 'queued', 0]]])
  open()
  await first
  await typeInto(s, 'after') // the stopped one's place in the line is past
  assert.ok(!wrote.some(w => /one|two/.test(w)), 'nothing of it typed')
  // after the paste, before its Enter
  fill(['one'], ['two'])
  wrote.length = 0
  queueSendAll(tab.id)
  await until(() => wrote.some(w => w.includes('one\n\ntwo')), 'pasted')
  stopAll(tab.id)
  await new Promise(ok => setTimeout(ok, 400))
  assert.ok(!wrote.includes('\r'), 'no Enter')
  assert.deepEqual([tab.queue, tab.queueHeld], [['one', 'two'], true])
  r.status = 'idle'
  assert.equal(deliver(tab.id), false, 'not again on its own')
  // a single queued one: the same; no turn began, so no Esc and it's idle again
  fill(['solo', 'ann'])
  wrote.length = 0
  assert.equal(deliver(tab.id), true)
  await until(() => wrote.some(w => w.includes('solo')), 'pasted')
  stopAll(tab.id)
  await new Promise(ok => setTimeout(ok, 400))
  assert.deepEqual([wrote.filter(w => w === '\r' || w === '\x1b'), tab.queue, tab.queueHeld, r.status, waits()], [[], ['solo'], true, 'idle', [['ann', 'queued', 0]]])
  // Resume queue sends it; once its Enter is written there is nothing to put back
  wrote.length = 0
  queueResume(tab.id)
  await until(() => wrote.includes('\r'), 'sent')
  stopAll(tab.id)
  assert.deepEqual([tab.queue, tab.queueHeld, waits()], [undefined, undefined, [['ann', 'armed', 0]]])
  // its session ends before the Enter: each message and each bot's wait as it was, two alike told apart
  fill(['same'], ['same', 'bob'], ['three', 'ann'])
  r.status = 'running'
  queueSendAll(tab.id)
  tab.queue = ['same'] // one more of the same meanwhile, cat's
  followOn(tab, { bot: 'cat', name: 'cat' }, 'same')
  s.pty.kill('SIGKILL')
  await until(() => tab.queue?.length === 4, 'restored')
  assert.deepEqual([tab.queue, waits()], [['same', 'same', 'three', 'same'], [['bob', 'queued', 1], ['ann', 'queued', 0], ['cat', 'queued', 2]]])
  told.length = 0
  queueSet({ tab: tab.id, was: tab.queue, queue: ['same', 'three', 'same'], places: [0, 2, 3] })
  assert.deepEqual(told, [['bob']], 'only its bot, once')
  state.tabs.splice(state.tabs.indexOf(tab), 1)
  delete followHooks.tell
  assert.deepEqual(unhandled, [])
})

// R118: a message sent straight to an agent (no queue) is as safe as a queued one; a shell's is never kept
test('R118: a direct send whose session ends, or whose terminal drops it, goes first in the queue, once, its bot waiting on it there; a shell command does not', async () => {
  const { send } = await import('../src/daemon/queue.ts')
  const tab = { id: 't-direct', workspace: 'w', kind: 'agent', preset: 'claude', name: 'claude' } as (typeof state.tabs)[number]
  state.tabs.push(tab)
  const r = rtOf(tab.id)
  const by = { bot: 'ann', name: 'Ann' }
  const waits = () => (tab.follows ?? []).map(f => [f.bot, f.state])
  // idle, whose turn it would start; two at once, in order
  Object.assign(r, { status: 'idle', noteDue: 'a note' })
  let s = start(tab.id)
  await ready(s)
  assert.deepEqual(send({ target: tab.id, text: 'do this', follow: by }), { tab: tab.id, sent: true })
  send({ target: tab.id, text: 'and that' })
  assert.deepEqual([r.status, r.noteDue, waits()], ['running', undefined, [['ann', 'armed']]])
  s.pty.kill('SIGKILL')
  await until(() => tab.queue, 'kept')
  assert.deepEqual([tab.queue, r.status, r.noteDue, waits()], [['do this', 'and that'], 'idle', 'a note', [['ann', 'queued']]])
  await new Promise(ok => setTimeout(ok, 300))
  assert.equal(tab.queue!.length, 2, 'never twice')
  // its tab up again: typed in, once
  s = start(tab.id)
  await ready(s)
  assert.equal(deliver(tab.id), true)
  await until(() => s.screenText(12).split('do this').length > 2, 'typed in')
  assert.deepEqual([tab.queue, waits()], [['and that'], [['ann', 'armed']]])
  // into a running turn (steer), the terminal drops it: no Enter after a cut text; in the queue, on the bot's one wait
  delete tab.queue
  r.status = 'running'
  await new Promise(ok => setTimeout(ok, 300))
  const wrote: string[] = []
  s.pty.write = (d: string | Buffer) => (wrote.push(String(d)), false) as unknown as void
  assert.deepEqual(send({ target: tab.id, text: 'mind the gap', whenIdle: true, steer: true, follow: by }), { tab: tab.id, sent: true, steered: true })
  await until(() => tab.queue, 'kept')
  assert.deepEqual([tab.queue, wrote.length, r.status, waits()], [['mind the gap'], 1, 'running', [['ann', 'armed'], ['ann', 'queued']]])
  // a shell tab, and a text left in the prompt: as they were
  const sh = { id: 't-shell', workspace: 'w', kind: 'shell', name: 'zsh' } as (typeof state.tabs)[number]
  state.tabs.push(sh)
  const z = start(sh.id)
  await ready(z)
  send({ target: sh.id, text: 'rm important' })
  delete tab.queue
  send({ target: tab.id, text: 'half a thought', enter: false })
  z.pty.kill('SIGKILL'), s.pty.kill('SIGKILL')
  await until(() => z.exited && s.exited, 'both ended')
  await new Promise(ok => setTimeout(ok, 300))
  assert.deepEqual([sh.queue, tab.queue], [undefined, undefined])
  for (const t of [tab, sh]) state.tabs.splice(state.tabs.indexOf(t), 1)
  assert.deepEqual(unhandled, [])
})

test("B31: the Inbox's and a notification's reply (whenIdle, steer, agent): a permission menu gets none of it, queued; a question in words is answered by a notification's; a working claude takes it, a shell never", async () => {
  const { send } = await import('../src/daemon/queue.ts')
  const tab = { id: 't-reply', workspace: 'w', kind: 'agent', preset: 'claude', name: 'claude' } as (typeof state.tabs)[number]
  const sh = { id: 't-reply-sh', workspace: 'w', kind: 'shell', name: 'shell' } as (typeof state.tabs)[number]
  state.tabs.push(tab, sh)
  const r = rtOf(tab.id)
  const s = start(tab.id)
  await ready(s)
  const wrote: string[] = []
  s.pty.write = (d: string | Buffer) => void wrote.push(String(d))
  const flags = { whenIdle: true, steer: true, agent: true }
  // its permission ask (its hook's), then a menu on screen with no hook's word of it
  Object.assign(r, { status: 'waiting', perm: { tool: 'Bash', what: 'rm -rf build' } })
  assert.deepEqual(send({ target: tab.id, text: '1', ...flags, words: true }), { tab: tab.id, queued: 1, why: 'it asks you something' })
  delete r.perm
  s.term.write('Do you want to proceed?\r\n❯ 1. Yes\r\n  2. No\r\n')
  await until(() => s.ask(), 'its menu read')
  assert.deepEqual(send({ target: tab.id, text: '1', ...flags, words: true }), { tab: tab.id, queued: 2, why: 'it asks you something' })
  assert.deepEqual([tab.queue, wrote], [['1', '1'], []], 'nothing typed')
  // a question in words, no menu: a notification's reply is its answer; the Inbox's (no words) waits
  delete tab.queue
  s.term.write('\x1b[2J\x1b[HWhich port should it use?\r\n')
  await until(() => !s.ask(), 'no menu')
  assert.equal(send({ target: tab.id, text: 'port 8080', ...flags }).queued, 1)
  delete tab.queue
  assert.equal(send({ target: tab.id, text: 'port 8080', ...flags, words: true }).sent, true)
  await until(() => wrote.join('').includes('port 8080'), 'typed')
  r.status = 'running'
  assert.deepEqual(send({ target: tab.id, text: 'and the tests', ...flags }), { tab: tab.id, sent: true, steered: true })
  assert.throws(() => send({ target: sh.id, text: 'ls', ...flags }), /isn't an agent/)
})

// R165: Send at once: yours into the running turn; a menu that comes up on the way gets no key, and what it held back goes
// in once, in order, as it's answered
test('R165: a menu before the paste, or before the Enter, gets no key; yours wait in the queue once, in order, and go into the turn after the answer; Laki\'s keeps the turn\'s end', async () => {
  const { joinTurn, send } = await import('../src/daemon/queue.ts')
  const tab = { id: 't-menu', workspace: 'w', kind: 'agent', preset: 'claude', name: 'claude' } as (typeof state.tabs)[number]
  state.tabs.push(tab)
  const r = rtOf(tab.id)
  const s = start(tab.id)
  await ready(s)
  const wrote: string[] = []
  let onPaste = () => {}
  s.pty.write = (d: string | Buffer) => {
    wrote.push(String(d))
    if (String(d) !== '\r') s.term.write(String(d)), onPaste()
  }
  const say = (text: string) => send({ target: tab.id, text, whenIdle: true, steer: true }) as { queued?: number; steered?: boolean; why?: string }
  const menu = '\r\nDo you want to proceed?\r\n❯ 1. Yes\r\n  2. No\r\n'
  const clear = async () => (s.term.write('\x1b[2J\x1b[H✻ Working… (esc to interrupt)\r\n'), await s.flushed())
  // a list you sent, drawn back over its working line, is no menu
  s.term.write('\x1b[2J\x1b[H❯ 1. fix the test\r\n  2. and the docs\r\n\r\n✻ Working… (esc to interrupt)\r\n')
  await s.flushed()
  r.status = 'running'
  assert.equal(say('first').steered, true)
  await until(() => wrote.at(-1) === '\r', 'sent')
  assert.deepEqual(wrote.splice(0), ['first', '\r'])
  // the menu is drawn after the send said yes, before its paste
  await clear()
  assert.deepEqual([say('A').steered, say('B').steered], [true, true])
  s.term.write(menu)
  await until(() => tab.queue?.length === 2, 'both back')
  assert.deepEqual([tab.queue, tab.queueMine, wrote.splice(0), r.status], [['A', 'B'], ['A', 'B'], [], 'running'])
  assert.deepEqual(say('C'), { tab: tab.id, queued: 3, why: 'it asks you something' })
  joinTurn(tab.id)
  assert.equal(tab.queue!.length, 3, 'its menu is up: nothing goes')
  // Laki's own, first in the queue: it holds none of yours, and waits for the turn's end itself
  tab.queue = ['a PR fix', ...tab.queue!]
  r.status = 'waiting'
  await clear()
  joinTurn(tab.id)
  assert.deepEqual(wrote, [], 'still asking, by its hook')
  r.status = 'running'
  joinTurn(tab.id)
  await until(() => wrote.length === 6, 'the three')
  assert.deepEqual([wrote.splice(0), tab.queue, tab.queueMine], [['A', '\r', 'B', '\r', 'C', '\r'], ['a PR fix'], undefined])
  // drawn between the paste and the Enter: no Enter; the text is in the box, so later its Enter alone
  await clear()
  onPaste = () => ((onPaste = () => {}), s.term.write(menu))
  assert.equal(say('half way').steered, true)
  await until(() => tab.queueMine?.length === 1, 'back')
  assert.deepEqual([wrote.splice(0), tab.queue], [['half way'], ['half way', 'a PR fix']])
  s.term.write('\x1b[2J\x1b[H✻ Working… (esc to interrupt)\r\n> half way')
  await s.flushed()
  joinTurn(tab.id)
  await until(() => wrote.length, 'its Enter')
  await new Promise(r => setTimeout(r, 300)) // nothing more: no second copy
  assert.deepEqual([wrote.splice(0), tab.queue], [['\r'], ['a PR fix']])
  // a short one the menu ate, its letters in the working line's words (tokens): not in the box, so typed again, never its Enter alone
  await clear()
  onPaste = () => ((onPaste = () => {}), s.term.write(menu))
  assert.equal(say('ok').steered, true)
  await until(() => tab.queueMine?.length === 1, 'back')
  assert.deepEqual(wrote.splice(0), ['ok'])
  s.term.write('\x1b[2J\x1b[H✻ Working… (8s · 534 tokens · esc to interrupt)\r\n> ')
  await s.flushed()
  joinTurn(tab.id)
  await until(() => wrote.length === 2, 'typed again')
  assert.deepEqual([wrote.splice(0), tab.queue], [['ok', '\r'], ['a PR fix']])
  // an answer in words, a menu drawn on the way: queued, and it asks still (running, its queue would go into the menu)
  await clear()
  r.status = 'waiting'
  assert.equal((send({ target: tab.id, text: 'port 8080', whenIdle: true, steer: true, words: true }) as { sent?: boolean }).sent, true)
  s.term.write(menu)
  await until(() => tab.queueMine?.length === 1, 'back')
  assert.deepEqual([wrote.splice(0), r.status], [[], 'waiting'])
  r.status = 'running'
  // a /command of yours keeps the turn's end, and yours after it wait behind it
  tab.queue = ['/compact', 'then this']
  tab.queueMine = ['/compact', 'then this']
  await clear()
  joinTurn(tab.id)
  assert.equal(tab.queue.length, 2)
  assert.equal(say('and this').why, 'an earlier one waits there')
  // its session ends midway: kept, once each, in order
  delete tab.queue
  delete tab.queueMine
  assert.deepEqual([say('x').steered, say('y').steered], [true, true])
  s.pty.kill('SIGKILL')
  await until(() => tab.queue?.length === 2, 'kept')
  assert.deepEqual([tab.queue, tab.queueMine], [['x', 'y'], ['x', 'y']])
  state.tabs.splice(state.tabs.indexOf(tab), 1)
})

test('R165: a tab still starting takes nothing before its prompt; an edited message of yours in the queue is still yours; an agent not checked queues', async () => {
  const { queueSet, send } = await import('../src/daemon/queue.ts')
  const tab = { id: 't-start', workspace: 'w', kind: 'agent', preset: 'claude', name: 'claude' } as (typeof state.tabs)[number]
  state.tabs.push(tab)
  const s = start(tab.id)
  await ready(s)
  rtOf(tab.id).status = 'running' // woken: until it's up
  const say = (text: string) => send({ target: tab.id, text, whenIdle: true, steer: true }) as { queued?: number; steered?: boolean }
  assert.equal(say('one').queued, 1)
  assert.equal(say('two').queued, 2)
  queueSet({ tab: tab.id, was: ['one', 'two'], queue: ['two', 'one, better'], places: [1, 0] })
  assert.deepEqual([tab.queue, tab.queueMine?.toSorted()], [['two', 'one, better'], ['one, better', 'two']])
  queueSet({ tab: tab.id, was: ['two', 'one, better'], queue: ['two'], places: [0] })
  assert.deepEqual(tab.queueMine, ['two'])
  Object.assign(tab, { preset: 'grok', queue: undefined, queueMine: undefined })
  s.term.write('\x1b]0;⠋ - Thinking - x - grok\x07')
  await s.flushed()
  assert.equal(say('to grok').queued, 1)
  state.tabs.splice(state.tabs.indexOf(tab), 1)
})

// C49: messages of yours merged into one
test('C49: three queued lines merged go as one, once, and stay yours; a changed queue refuses; Undo puts three back', async () => {
  const { queueSet, send } = await import('../src/daemon/queue.ts')
  const { queueMerge } = await import('../src/shared/queueText.ts')
  const tab = { id: 't-merge', workspace: 'w', kind: 'agent', preset: 'claude', name: 'claude' } as (typeof state.tabs)[number]
  state.tabs.push(tab)
  const s = start(tab.id)
  await ready(s)
  rtOf(tab.id).status = 'running' // woken: until it's up
  for (const text of ['fix the login', 'and its test', 'then push']) send({ target: tab.id, text, whenIdle: true, steer: true })
  const was = [...tab.queue!]
  const m = queueMerge(was, 'all', tab.queueMine)!
  assert.deepEqual(m, { queue: ['fix the login\n\nand its test\n\nthen push'], places: [[0, 1, 2]] })
  queueSet({ tab: tab.id, queue: m.queue, was, places: m.places })
  assert.deepEqual([tab.queue, tab.queueMine], [m.queue, m.queue])
  assert.throws(() => queueSet({ tab: tab.id, queue: m.queue, was, places: m.places }), /changed since you opened it/)
  queueSet({ tab: tab.id, queue: was, was: m.queue, places: [0, 0, 0] }) // Undo
  assert.deepEqual([tab.queue, tab.queueMine?.toSorted()], [was, was.toSorted()])
  queueSet({ tab: tab.id, queue: m.queue, was, places: m.places })
  delete tab.queueMine // at the turn's end, not into it
  rtOf(tab.id).status = 'idle'
  deliver(tab.id)
  await until(() => s.screenText(12).includes('then push'), 'typed')
  assert.equal(tab.queue, undefined)
  state.tabs.splice(state.tabs.indexOf(tab), 1)
})
