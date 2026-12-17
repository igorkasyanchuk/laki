// Agents send a file to your phone (laki phone send <file>): a screenshot, a PDF, a short recording, into the workspace's
// Telegram topic (telegram.ts tgFile: a picture up to 10 MB as a photo, one Telegram won't take as a photo and anything
// else up to 50 MB as a document) and the workspace's Slack thread (slack.ts slackFile); a reply to it goes to that agent.
// Only what the workspace may show (showFile.ts: its worktree and storage folder, never an .env, .git or a secret's
// file), never text with a secret in it, and by your own rules for pushes: nothing while Do not disturb is on, from a
// muted workspace, one Recording mode hides, or to a Telegram that gets titles only. You send one too (U61: an artifact's
// Send to phone, byUser: the window's, never an agent's): while quiet too, as you asked for it now; the rest holds. A49: a
// bot too (chat: main.ts' word, never the caller's): what its chat may show, RATE of its own, none while Recording mode is on
// or its Alerts & popups are Off on its own turn; into its own topic and thread, a reply there its message
import { closeSync, constants, fstatSync, openSync, readFileSync, realpathSync } from 'node:fs'
import { basename, extname } from 'node:path'
import { secretsIn } from '../shared/secrets.ts'
import { HIDDEN } from '../shared/types.ts'
import { agentCaller, log, state } from './core.ts'
import { hidden, mutedWs } from './phone.ts'
import { aiOwnTurn } from './ai.ts'
import { botOf } from './bots.ts'
import { dndOn } from './queue.ts'
import { redact } from './share.ts'
import { showFile } from './showFile.ts'
import { slackFile, slackOn } from './slack.ts'
import { tgFile, tgOn } from './telegram.ts'

export const PHONE_FILE_MAX = 50 << 20
export const PHONE_PIC_MAX = 10 << 20
const CAPTION = 900 // Telegram takes 1,024 with the line that says who sent it
const RATE = 10 // in 10 minutes, from a workspace. ponytail: in memory
const sent = new Map<string, number[]>()
export type PhoneFile = { name: string; data: Buffer; pic: boolean; caption: string; who: string; tab?: string; ws: string /* or a bot's chat: bot:<id> */; bot?: { id: string; name: string } }
const UNSEEN = new RegExp(HIDDEN.source, 'gu')

export async function phoneSend(o: { path?: unknown; caption?: unknown; ws?: unknown; chat?: string; byUser?: unknown; by?: unknown; from?: { ws?: string; tab?: string } }) {
  const mine = o.byUser === true
  if (mine && (agentCaller(o.from) || o.by === 'ai' || o.chat)) throw new Error("an agent can't send a file as the user: leave byUser out")
  const id = mine ? String(o.ws ?? '') : agentCaller(o.from) ?? o.from?.ws
  const bot = !mine && !agentCaller(o.from) && o.chat ? botOf(o.chat) : undefined
  if (bot && state.settings?.recording) throw new Error('not sent: Recording mode is on, and a bot sends nothing while it is')
  if (bot && bot.alerts === 'off' && !aiOwnTurn(o.chat!)) throw new Error(`not sent: ${bot.name}'s Settings › Alerts & popups is Off on its own. Say it in the chat`)
  const at = bot ? showFile({ chat: o.chat! }, o.path) : undefined
  const ws = state.workspaces.find(w => w.id === (at ? at.ws : id) && !w.archived)
  if (!ws && !bot) throw new Error(mine ? 'not sent: its workspace is gone' : 'laki phone send: in a workspace only (its tab: $LAKI_WORKSPACE)')
  if (hidden(ws)) throw new Error('not sent: Recording mode hides this workspace')
  if (mutedWs(ws)) throw new Error('not sent: this workspace is muted, so nothing goes to the phone from it')
  if (!mine && dndOn()) throw new Error('not sent: Do not disturb is on. Tell the user where the file is, or send it later')
  const f = at ?? showFile({ ws: ws!.id }, o.path)
  if (f.kind === 'folder') throw new Error(`${String(o.path)}: a folder: send one file`)
  const t = state.telegram
  // each place it can go, or why not
  const tgNo = !tgOn() ? 'Telegram isn’t connected' : t?.detail ? 'Telegram gets no more than titles (Settings › Telegram › What a push says), so no files' : t?.pushOff && (bot || t.focus !== ws!.id) ? 'Telegram hears only when you ask there (Settings › Telegram › Only when I ask)' : ''
  const slNo = slackOn() ? '' : 'Slack isn’t connected'
  if (tgNo && slNo) throw new Error(`not sent: ${tgOn() ? tgNo : `${tgNo}, nor is Slack: Settings › Telegram sets them up`}`)
  const now = Date.now()
  const count = mine ? 'you' : bot ? `bot:${bot.id}` : ws!.id // yours don't use up its agents'
  const recent = (sent.get(count) ?? []).filter(x => now - x < 600_000)
  if (recent.length >= RATE) throw new Error(`not sent: ${RATE} files in 10 minutes at most${mine ? '' : bot ? ' from a bot' : ' from a workspace'}`)

  const data = read(f.path)
  const found = secretInFile(data, f.path)
  if (found) throw new Error(`not sent: ${basename(f.path)} has what looks like ${/^(an?|the) /i.test(found.kind) ? found.kind : `${/^[aeiou]/i.test(found.kind) ? 'an' : 'a'} ${found.kind}`} in it`)
  const packed = isPacked(data, f.path)
  const said = redact(String(o.caption ?? '').replace(UNSEEN, ' ').trim())
  const tab = bot ? undefined : (state.tabs.find(x => x.id === o.from?.tab && x.workspace === ws!.id) ?? state.tabs.find(x => x.workspace === ws!.id && x.kind === 'agent'))
  const file: PhoneFile = {
    name: basename(f.path).replace(UNSEEN, '').replace(/["\r\n]/g, '') || 'file',
    data,
    pic: /^\.(png|jpe?g|webp)$/i.test(extname(f.path)) && data.length <= PHONE_PIC_MAX,
    caption: packed ? [said.slice(0, CAPTION - PACKED.length - 1), PACKED].filter(Boolean).join('\n') : said.slice(0, CAPTION),
    who: [mine ? 'from you' : (bot ?? tab)?.name, ws && (ws.name ?? ws.id)].filter(Boolean).join(' · '),
    ...(tab && { tab: tab.id }),
    ws: bot ? `bot:${bot.id}` : ws!.id,
    ...(bot && { bot: { id: bot.id, name: bot.name } }),
  }
  sent.set(count, [...recent, now])
  const tries: [string, Promise<unknown>][] = [...(tgNo ? [] : [['Telegram', tgFile(file)] as [string, Promise<unknown>]]), ...(slNo ? [] : [['Slack', slackFile(file)] as [string, Promise<unknown>]])]
  const got = await Promise.allSettled(tries.map(x => x[1]))
  const ok = tries.flatMap(([where], i) => (got[i].status === 'fulfilled' ? [where] : []))
  const failed = tries.flatMap(([where], i) => ((r => r.status === 'rejected' ? [`${where}: ${(r.reason as Error).message.replace(/^(Telegram|Slack): /, '')}`] : [])(got[i])))
  log(`phone file from ${file.ws}: ${file.name} (${data.length} bytes) to ${ok.join(', ') || 'nowhere'}${failed.length ? `; ${failed.join('; ')}` : ''}`)
  if (!ok.length) throw new Error(`not sent: ${failed.join('; ')}`)
  return { sent: ok, name: file.name, size: data.length, ...(failed.length && { failed }), ...(packed && { note: PACKED }) }
}
// S54: the first secret in a file, the whole of it looked at (50 MB: under a second). A text as UTF-8; one with a zero
// byte (a database, UTF-16, an archive that isn't compressed) byte by byte, and again with each zero after a plain
// character dropped: UTF-16's, either order, with its mark or none. Only a real picture or video is taken as it is (its
// noise reads like anything)
const MEDIA = /^\.(png|jpe?g|webp|gif|avif|heic|mp4|m4v|mov|webm)$/i
const isMedia = (d: Buffer, path: string) => MEDIA.test(extname(path)) && (d.readUInt32BE(0) === 0x89504e47 || d.readUInt16BE(0) === 0xffd8 || d.readUInt32BE(0) === 0x1a45dfa3 || /^(GIF8|RIFF....WEBP|....(ftyp|moov|mdat|wide|free|skip))/s.test(d.toString('latin1', 0, 12)))
export function secretInFile(d: Buffer, path: string) {
  if (d.length >= 12 && isMedia(d, path)) return undefined
  if (!d.includes(0)) return secretsIn(d.toString('utf8'))[0]
  const thin = Buffer.allocUnsafe(d.length)
  let n = 0
  for (let i = 0; i < d.length; i++) {
    thin[n++] = d[i]
    if (d[i] && d[i] < 128 && d[i + 1] === 0) i++
  }
  return secretsIn(d.toString('latin1'))[0] ?? secretsIn(thin.toString('latin1', 0, n))[0]
}
// a compressed one can't be looked into: it goes, and says so
const PACKED = 'Archive: contents not checked for secrets'
const isPacked = (d: Buffer, path: string) => /\.(zip|docx|xlsx|pptx|jar|epub|gz|tgz|bz2|xz|zst|7z|rar|dmg)$/i.test(path) || /^(PK\x03\x04|\x1f\x8b|BZh|\xfd7zXZ|7z\xbc\xaf|\x28\xb5\x2f\xfd|Rar!)/.test(d.toString('latin1', 0, 6))
// the file the path named as it was checked: no link in its place since
function read(path: string) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW)
  try {
    const st = fstatSync(fd)
    if (!st.isFile() || realpathSync(path) !== path) throw new Error(`${basename(path)}: it changed meanwhile: try again`)
    if (!st.size) throw new Error(`${basename(path)} is empty`)
    if (st.size > PHONE_FILE_MAX) throw new Error(`not sent: ${basename(path)} is ${Math.ceil(st.size / (1 << 20))} MB, and a phone gets 50 MB at most`)
    return readFileSync(fd)
  } finally {
    closeSync(fd)
  }
}
