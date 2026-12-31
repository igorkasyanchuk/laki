// R163: what you attach to a message to a bot is copied into its artifacts, and only that: it reads it (now, later, handed on
// to another bot, after a restart, once Laki tidied the paste), and nothing else of Laki's or the Mac's
import assert from 'node:assert/strict'
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { botRefs } from '../src/renderer/src/botRefs.ts'
import { botsFor } from '../src/renderer/src/text.ts'
import { fresh, openrouter, reply, until } from './helpers.ts'

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const usage = { prompt_tokens: 10, completion_tokens: 2, cost: 0 }
const tool = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] }, usage)
const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64')

test('R163: a picture, a JPEG, a PDF, a text file and a binary reach the bot as copies in its artifacts; a later turn, another bot and a restart still have them', async t => {
  const next: ReturnType<typeof reply>[] = []
  const or = await openrouter(t, [], () => next.shift() ?? reply({ content: 'Seen.' }, usage))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  const other = await rig.rpc('botAdd', { name: 'Other' })
  const files = {
    pic: await rig.rpc('imageSave', { data: b64(png), ext: 'png' }), jpg: await rig.rpc('imageSave', { data: b64('jpeg bytes'), ext: 'jpg' }),
    pdf: await rig.rpc('fileSave', { name: 'plan.pdf', data: b64('%PDF-1.4 plan') }), txt: await rig.rpc('fileSave', { name: 'notes.txt', data: b64('the notes') }), bin: await rig.rpc('fileSave', { name: 'core.bin', data: b64(Buffer.from([0, 1, 2])) }),
  } as Record<string, string>
  await rig.rpc('botAsk', { id: bot.id, text: 'look at these', images: Object.values(files) })
  const chat = async (id: string) => (await rig.rpc('aiState', { chat: `bot:${id}` })).chat.findLast((m: any) => m.role === 'user')
  const said = await chat(bot.id)
  const own = join(rig.data, 'bots', bot.id, 'artifacts', 'from', 'you')
  const copies: string[] = [...said.images, ...[...said.text.matchAll(/^- (.*)$/gm)].map(m => m[1])]
  assert.equal(copies.length, 5)
  assert.ok(copies.every(c => c.startsWith(own) && (statSync(c).mode & 0o777) === 0o600), copies.join('\n'))
  assert.deepEqual(copies.map(c => readFileSync(c)), Object.values(files).map(f => readFileSync(f)), 'exactly those, in order')
  assert.ok(!JSON.stringify(said).includes('_global'))
  const sent = or.hits.at(-1)!.body.messages.findLast((m: any) => m.role === 'user').content
  assert.equal(sent.filter((x: any) => x.type === 'image_url').length, 2, 'its model sees both pictures')
  // the pastes go (imagesTidy): the bot's stay, a later turn with none too, and after a restart
  rmSync(join(rig.data, 'images'), { recursive: true })
  rmSync(join(rig.data, 'files'), { recursive: true })
  next.push(tool('laki_bot_read', { path: copies.find(c => c.endsWith('notes.txt')) }))
  await rig.rpc('botAsk', { id: bot.id, text: 'and that text file?' })
  assert.match(JSON.stringify(or.hits.at(-1)!.body.messages.at(-1)), /the notes/)
  // handed on: the other bot has copies of its own, the picture for its model too; not one of the first's other files
  writeFileSync(join(rig.data, 'bots', bot.id, 'artifacts', 'mine.txt'), 'private')
  const n = or.hits.length
  next.push(tool('laki_bot_message', { to: 'Other', text: 'what is in it?', files: copies.slice(0, 1) }))
  await rig.rpc('botAsk', { id: bot.id, text: 'ask Other' })
  const theirs = await until(() => chat(other.id), 'it came')
  assert.ok(theirs.images.length === 1 && theirs.images[0].startsWith(join(rig.data, 'bots', other.id, 'artifacts', 'from', 'Helper')), JSON.stringify(theirs.images))
  assert.deepEqual(readFileSync(theirs.images[0]), png)
  await until(() => or.hits.slice(n).some(h => h.body.messages.some((m: any) => Array.isArray(m.content) && m.content.some((x: any) => x.type === 'image_url'))), 'as a picture') // either bot's ask may be the last
  next.push(tool('laki_bot_read', { path: join(rig.data, 'bots', bot.id, 'artifacts', 'mine.txt') }))
  await until(() => rig.rpc('botAsk', { id: other.id, text: 'read this one' }).then(() => true, () => false), 'asked')
  assert.ok(!JSON.stringify(or.hits.at(-1)!.body.messages).includes('private'))
})

test('R163: only what you attached: a link, a path elsewhere on the Mac, one gone and an eleventh are refused, nothing said; an agent brings none; a link the bot left in its folder is never written through', async t => {
  const or = await openrouter(t, [], () => reply({ content: 'Seen.' }, usage))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  const pic: string = await rig.rpc('imageSave', { data: b64(png), ext: 'png' })
  const secret = join(rig.home, 'secret.png')
  writeFileSync(secret, 'mine')
  const link = pic.replace(/[^/]+$/, `${Date.now()}-abcdef.png`)
  symlinkSync(secret, link)
  const ask = (images: string[], text = 'see') => rig.rpc('botAsk', { id: bot.id, text, images })
  await assert.rejects(ask([link]), /attach it again/)
  await assert.rejects(ask([pic, secret]), /isn't one of your attachments/)
  await assert.rejects(ask([`${pic}x.png`]), /isn't kept any more/)
  await assert.rejects(ask(Array.from({ length: 11 }, (_, i) => (copyFileSync(pic, `${pic}${i}.png`), `${pic}${i}.png`))), /10 files a message at most/)
  const own = join(rig.data, 'bots', bot.id, 'artifacts')
  assert.equal(existsSync(join(own, 'from')), false, 'nothing copied')
  assert.equal((await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat.length, 0)
  // an agent's request: its words name a paste of yours: left as words, no copy
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', noSetup: true })
  const tab = await until(() => rig.tab(w.id), 'its agent')
  await rig.rpc('botAsk', { id: bot.id, text: `read\n${pic}`, images: [secret], from: { ws: w.id, tab: tab.id } })
  assert.equal(existsSync(join(own, 'from')), false)
  // Telegram's and Slack's: the path on a line of the words
  await rig.rpc('botAsk', { id: bot.id, text: `what is it?\n${pic}` })
  const m = (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat.findLast((x: any) => x.role === 'user')
  assert.ok(m.text.split('\n')[1] === m.images[0] && m.images[0].startsWith(join(own, 'from', 'you')))
  // its from/you a link out of its artifacts: refused, nothing written there
  rmSync(join(own, 'from'), { recursive: true })
  mkdirSync(join(rig.home, 'out'))
  symlinkSync(realpathSync(join(rig.home, 'out')), join(own, 'from'))
  await assert.rejects(ask([pic]), /a link out of its storage folder/)
  assert.equal(existsSync(join(rig.home, 'out', 'you')), false)
  chmodSync(own, 0o700)
})

test("C61: # in a bot's box: its projects' issues and PRs, the repository on each when several, one from each in turn; one gh can't read left out; none it may not see", async () => {
  const gh = (repo: string, n: number) => ({ n, title: `t${n}`, url: `https://github.com/acme/${repo}/issues/${n}`, kind: 'issue' as const })
  const view = { projects: [{ id: 'api' }, { id: 'web' }, { id: 'bad' }, { id: 'notes', git: false }, { id: 'term', kind: 'terminals' }], workspaces: [{ project: 'web', created: 9 }, { project: 'api', created: 5 }] } as never
  const asked: string[] = []
  const of = (project: string) => (asked.push(project), { refs: async () => { if (project === 'bad') throw new Error('gh: not found'); return [gh(project, 2), gh(project, 1)] }, older: async (q: string) => (project === 'bad' ? [] : [gh(project, Number(q))]) })
  const one = botRefs(view, { projects: ['api'] }, of)
  assert.deepEqual(await one.refs!(), [gh('api', 2), gh('api', 1)], 'one project: no repository named')
  assert.deepEqual(asked.splice(0), ['api'], 'the others never asked')
  const all = await botRefs(view, {}, of).refs!()
  assert.deepEqual(asked, ['web', 'api', 'bad'], 'the one with the newest workspace first; a folder and Terminals none')
  assert.deepEqual(all.map(r => [r.repo, r.n]), [['acme/web', 2], ['acme/api', 2], ['acme/web', 1], ['acme/api', 1]])
  assert.deepEqual((await botRefs(view, {}, of).older!('7')).map(r => r.url), [gh('web', 7).url, gh('api', 7).url])
  await assert.rejects(botRefs(view, { projects: ['bad'] }, of).refs!(), /not found/, 'none could be read: said')
  assert.deepEqual(botRefs(view, { projects: ['notes'] }, of), {})
  const bots = [{ id: 'a', name: 'All' }, { id: 'b', name: 'Api', projects: ['api'] }, { id: 'c', name: 'Off', off: true }]
  const on = { ai: { on: true }, bots: true }
  assert.deepEqual(botsFor({ settings: on, bots } as never, 'web').map(b => b.id), ['a'])
  assert.deepEqual(botsFor({ settings: on, bots } as never, 'api').map(b => b.id), ['a', 'b'])
  assert.deepEqual(botsFor({ settings: { ...on, bots: false }, bots } as never, 'api'), [], 'bots off: no item')
})
