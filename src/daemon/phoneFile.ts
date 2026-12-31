// Agents send a file to your phone (laki phone send <file>): a screenshot, a PDF, a short recording, into the workspace's
// Telegram topic (telegram.ts tgFile: a JPEG up to 10 MB as a photo, anything else up to 50 MB as a document: Telegram
// makes a photo of a screenshot blurry; as: picks, M18) and a Slack thread of its own (slack.ts slackFile); a reply to it
// goes to that agent. M17: a paired phone's page has the last 10 too (sentKeep: phone/ in the workspace's storage folder), told by Web Push.
// Only what the workspace may show (showFile.ts: its worktree and storage folder, never an .env, .git or a secret's
// file), never text with a secret in it, and by your own rules for pushes: nothing while Do not disturb is on, from a
// muted workspace, one Recording mode hides, or to a Telegram that gets titles only. You send one too (U61: an artifact's
// Send to phone, byUser: the window's, never an agent's): while quiet too, as you asked for it now; the rest holds. A49: a
// bot too (chat: main.ts' word, never the caller's): what its chat may show, RATE of its own, none while Recording mode is on
// or its Alerts & popups are Off on its own turn; into its own topic and thread, a reply there its message
import { closeSync, constants, existsSync, fstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, extname, join } from 'node:path'
import { secretsIn } from '../shared/secrets.ts'
import { HIDDEN, type Workspace } from '../shared/types.ts'
import { agentCaller, changed, log, save, state } from './core.ts'
import { hidden, mutedWs, ownMute } from './phone.ts'
import { aiOwnTurn } from './ai.ts'
import { botOf } from './bots.ts'
import { phoneSaid } from './botSteps.ts'
import { sheetsOf } from './files.ts'
import { pushTo, webPush } from './push.ts'
import { dndOn } from './queue.ts'
import { redact } from './share.ts'
import { showFile } from './showFile.ts'
import { slackFile, slackOn } from './slack.ts'
import { levelAtLeast, tgFile, tgOn } from './telegram.ts'

export const PHONE_FILE_MAX = 50 << 20
export const PHONE_PIC_MAX = 10 << 20
const CAPTION = 900 // Telegram takes 1,024 with the line that says who sent it
const RATE = 10 // in 10 minutes, from a workspace. ponytail: in memory
const sent = new Map<string, number[]>() // what went (A52: a try that failed doesn't count)
const going = new Map<string, number>() // and what is on its way: calls at once don't get past it
const lately = (count: string) => (sent.get(count) ?? []).filter(x => Date.now() - x < 600_000)
export type PhoneFile = { name: string; data: Buffer; pic: boolean /* as a photo, else a document */; caption: string; who: string; tab?: string; ws: string /* or a bot's chat: bot:<id> */; bot?: { id: string; name: string } }
const UNSEEN = new RegExp(HIDDEN.source, 'gu')

export async function phoneSend(o: { path?: unknown; caption?: unknown; as?: unknown; ws?: unknown; chat?: string; byUser?: unknown; by?: unknown; from?: { ws?: string; tab?: string } }) {
  const mine = o.byUser === true
  if (o.as !== undefined && o.as !== 'photo' && o.as !== 'document') throw new Error('as: photo or document')
  if (mine && (agentCaller(o.from) || o.by === 'ai' || o.chat)) throw new Error("an agent can't send a file as the user: leave byUser out")
  const id = mine ? String(o.ws ?? '') : agentCaller(o.from) ?? o.from?.ws
  const bot = !mine && !agentCaller(o.from) && o.chat ? botOf(o.chat) : undefined
  if (bot && state.settings?.recording) throw new Error('not sent: Recording mode is on, and a bot sends nothing while it is')
  if (bot && bot.alerts === 'off' && !aiOwnTurn(o.chat!)) throw new Error(`not sent: ${bot.name}'s Settings › Alerts & popups is Off on its own. Say it in the chat`)
  const at = bot ? showFile({ chat: o.chat! }, o.path) : undefined
  const ws = state.workspaces.find(w => w.id === (at ? at.ws : id) && !w.archived)
  if (!ws && !bot) throw new Error(mine ? 'not sent: its workspace is gone' : 'laki phone send: in a workspace only (its tab: $LAKI_WORKSPACE)')
  if (hidden(ws)) throw new Error('not sent: Recording mode hides this workspace')
  if (bot ? ownMute(ws) : mutedWs(ws)) throw new Error('not sent: this workspace is muted, so nothing goes to the phone from it') // its bot's own send: a bot's mute (botQuiet) is for its agents
  if (!mine && dndOn()) throw new Error('not sent: Do not disturb is on. Tell the user where the file is, or send it later')
  const f = at ?? showFile({ ws: ws!.id }, o.path)
  if (f.kind === 'folder') throw new Error(`${String(o.path)}: a folder: send one file`)
  const t = state.telegram
  // each place it can go, or why not
  const tgNo = !tgOn() ? 'Telegram isn’t connected' : t?.detail ? 'Telegram gets no more than titles (Settings › Telegram › What a push says), so no files' : !levelAtLeast('answer') ? 'Telegram is set to pushes only (Settings › Telegram): switch to Answer for files' : t?.pushOff && (bot || t.focus !== ws!.id) ? 'Telegram hears only when you ask there (Settings › Telegram › Only when I ask)' : ''
  const slNo = slackOn() ? '' : 'Slack isn’t connected'
  const hook = state.settings?.webhook
  const wp = !!ws?.storage && hook?.format === 'webpush' && !!webPush.devices?.().length // M17
  if (tgNo && slNo && !wp) throw new Error(`not sent: ${tgOn() ? tgNo : `${tgNo}, nor is Slack: Settings › Telegram sets them up`}`)
  const count = mine ? 'you' : bot ? `bot:${bot.id}` : ws!.id // yours don't use up its agents'
  const full = () => {
    if (lately(count).length + (going.get(count) ?? 0) >= RATE) throw new Error(`not sent: ${RATE} files in 10 minutes at most${mine ? '' : bot ? ' from a bot' : ' from a workspace'}`)
  }
  full()

  const data = read(f.path)
  const office = OFFICE.test(f.path) ? await secretInOffice(data, f.path) : undefined
  const found = secretInFile(data, f.path) ?? office?.found
  if (found) throw new Error(`not sent: ${basename(f.path)} has what looks like ${/^(an?|the) /i.test(found.kind) ? found.kind : `${/^[aeiou]/i.test(found.kind) ? 'an' : 'a'} ${found.kind}`} in it`)
  const packed = !office && isPacked(data, f.path)
  const picture = /^\.(png|jpe?g|webp)$/i.test(extname(f.path)) && data.length <= PHONE_PIC_MAX
  if (o.as === 'photo' && !picture) throw new Error(`not sent: ${basename(f.path)} can't go as a photo: a PNG, JPEG or WebP of 10 MB at most can`)
  const said = redact(String(o.caption ?? '').replace(UNSEEN, ' ').trim())
  const tab = bot ? undefined : (state.tabs.find(x => x.id === o.from?.tab && x.workspace === ws!.id) ?? state.tabs.find(x => x.workspace === ws!.id && x.kind === 'agent'))
  const file: PhoneFile = {
    name: basename(f.path).replace(UNSEEN, '').replace(/["\r\n]/g, '') || 'file',
    data,
    pic: picture && (o.as ? o.as === 'photo' : /^\.jpe?g$/i.test(extname(f.path))),
    caption: packed ? [said.slice(0, CAPTION - PACKED.length - 1), PACKED].filter(Boolean).join('\n') : said.slice(0, CAPTION),
    who: [mine ? 'from you' : (bot ?? tab)?.name, ws && (ws.name ?? ws.id)].filter(Boolean).join(' · '),
    ...(tab && { tab: tab.id }),
    ws: bot ? `bot:${bot.id}` : ws!.id,
    ...(bot && { bot: { id: bot.id, name: bot.name } }),
  }
  if (office) full() // others went on while it was read
  going.set(count, (going.get(count) ?? 0) + 1)
  let tries: [string, Promise<unknown>][] = []
  let got: PromiseSettledResult<unknown>[] = []
  let kept: ReturnType<typeof sentKeep>
  try {
    if (ws) kept = sentKeep(ws, f.path, file)
    tries = [
      ...(tgNo ? [] : [['Telegram', tgFile(file)] as [string, Promise<unknown>]]),
      ...(slNo ? [] : [['Slack', slackFile(file)] as [string, Promise<unknown>]]),
      // its name and where it is, never its bytes: the page reads it from here
      ...(wp && kept ? [['Laki on your phone', pushTo(hook!, { event: 'file', workspace: ws!.id, tab: '' /* its tag its own: never over that tab's ask */, agent: file.who, title: hook!.detail ? 'A file for you' : `${file.who}: ${file.name}`, question: said.slice(0, CAPTION), art: kept.path })] as [string, Promise<unknown>]] : []),
    ]
    got = await Promise.allSettled(tries.map(x => x[1]))
    if (got.some(x => x.status === 'fulfilled')) sent.set(count, [...lately(count), Date.now()])
    else kept?.drop()
  } finally {
    const n = (going.get(count) ?? 1) - 1
    n > 0 ? going.set(count, n) : going.delete(count)
  }
  const ok = tries.flatMap(([where], i) => (got[i].status === 'fulfilled' ? [where] : []))
  const failed = tries.flatMap(([where], i) => ((r => r.status === 'rejected' ? [`${where}: ${(r.reason as Error).message.replace(/^(Telegram|Slack): /, '')}`] : [])(got[i])))
  log(`phone file from ${file.ws}: ${file.name} (${data.length} bytes) to ${ok.join(', ') || 'nowhere'}${failed.length ? `; ${failed.join('; ')}` : ''}`)
  if (!ok.length) throw new Error(`not sent: ${failed.join('; ') || "its copy for your phone couldn't be written"}`)
  if (bot) phoneSaid(o.chat!, { path: f.path, name: file.name, size: data.length, ...(said && { caption: said.slice(0, CAPTION) }), to: ok, at: Date.now() })
  return { sent: ok, name: file.name, size: data.length, ...(failed.length && { failed }), ...(packed && { note: PACKED }) }
}
// M17: what went to the phone, for a paired phone's page (Phone.tsx' Sent from Mac): the bytes that were checked, in the
// workspace's storage folder's phone/, the newest SENT_KEEP, their names in state.json (Workspace.phone, so in the view).
// Its place there, and drop when it went nowhere. A copy that can't be written holds back no other send.
// ponytail: whole copies, 500 MB a workspace at worst; links to the originals if that bites
export const SENT_KEEP = 10
function sentKeep(ws: Workspace, from: string, f: PhoneFile) {
  if (!ws.storage) return
  try {
    const at = join(realpathSync(ws.storage), 'phone')
    mkdirSync(at, { recursive: true })
    if (realpathSync(at) !== at) throw new Error('phone/ is a link')
    const was = ws.phone ?? []
    const again = dirname(from) === at && was.find(x => x.path === `phone/${basename(from)}`) // one of these, sent again: moved up
    const ext = extname(f.name)
    const base = f.name.slice(0, f.name.length - ext.length).slice(0, 100) || 'file'
    let name = again ? basename(from) : `${base}${ext}`
    for (let n = 2; !again && existsSync(join(at, name)); n++) name = `${base}-${n}${ext}`
    if (!again) writeFileSync(join(at, name), f.data, { flag: 'wx', mode: 0o600 })
    const path = `phone/${name}`
    const next = [{ path, name: f.name, ...(f.caption && { caption: f.caption }), at: Date.now() }, ...was.filter(x => x.path !== path)]
    ws.phone = next.slice(0, SENT_KEEP)
    for (const x of next.slice(SENT_KEEP)) rmSync(join(at, basename(x.path)), { force: true })
    save(), changed()
    return {
      path,
      drop: () => {
        if (again) return
        ws.phone = ws.phone?.filter(x => x.path !== path)
        if (!ws.phone?.length) delete ws.phone
        rmSync(join(at, name), { force: true })
        save(), changed()
      },
    }
  } catch (e) {
    log(`phone file: no copy for the phone's page: ${(e as Error).message}`)
  }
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
// M35: an Office file's every part (sheet.ts officeSecret, in the worker): read from a copy of the bytes that go, so what was
// checked is what's sent. undefined: not looked into, or not the whole of it (locked, broken, past the reader's limits, an
// object or macros in it): it goes as an archive does
const OFFICE = /\.(doc[xm]|xls[xm]|pptx)$/i
async function secretInOffice(d: Buffer, path: string) {
  const at = mkdtempSync(join(tmpdir(), 'laki-send-'))
  try {
    const copy = join(at, `file${extname(path)}`)
    writeFileSync(copy, d, { mode: 0o600 })
    const { found, whole } = await sheetsOf(copy, 'secret')
    return found || whole ? { found } : undefined
  } catch (e) {
    log(`phone file: ${basename(path)} not looked into: ${(e as Error).message}`)
  } finally {
    rmSync(at, { recursive: true, force: true })
  }
}
// a compressed one can't be looked into: it goes, and says so
const PACKED = 'Archive: contents not checked for secrets'
const isPacked = (d: Buffer, path: string) => /\.(zip|doc[xm]|xls[xm]|pptx|jar|epub|gz|tgz|bz2|xz|zst|7z|rar|dmg)$/i.test(path) || /^(PK\x03\x04|\x1f\x8b|BZh|\xfd7zXZ|7z\xbc\xaf|\x28\xb5\x2f\xfd|Rar!)/.test(d.toString('latin1', 0, 6))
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
