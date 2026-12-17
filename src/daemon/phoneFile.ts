// Agents send a file to your phone (laki phone send <file>): a screenshot, a PDF, a short recording, into the workspace's
// Telegram topic (telegram.ts tgFile: a picture up to 10 MB as a photo, one Telegram won't take as a photo and anything
// else up to 50 MB as a document) and the workspace's Slack thread (slack.ts slackFile); a reply to it goes to that agent.
// Only what the workspace may show (showFile.ts: its worktree and storage folder, never an .env, .git or a secret's
// file), never text with a secret in it, and by your own rules for pushes: nothing while Do not disturb is on, from a
// muted workspace, one Recording mode hides, or to a Telegram that gets titles only
import { closeSync, constants, fstatSync, openSync, readFileSync, realpathSync } from 'node:fs'
import { basename, extname } from 'node:path'
import { secretsIn } from '../shared/secrets.ts'
import { HIDDEN } from '../shared/types.ts'
import { agentCaller, log, state } from './core.ts'
import { hidden, mutedWs } from './phone.ts'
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
export type PhoneFile = { name: string; data: Buffer; pic: boolean; caption: string; who: string; tab?: string; ws: string }
const UNSEEN = new RegExp(HIDDEN.source, 'gu')

export async function phoneSend(o: { path?: unknown; caption?: unknown; from?: { ws?: string; tab?: string } }) {
  const id = agentCaller(o.from) ?? o.from?.ws
  const ws = state.workspaces.find(w => w.id === id && !w.archived)
  if (!ws) throw new Error('laki phone send: in a workspace only (its tab: $LAKI_WORKSPACE)')
  if (hidden(ws)) throw new Error('not sent: Recording mode hides this workspace')
  if (mutedWs(ws)) throw new Error('not sent: this workspace is muted, so nothing goes to the phone from it')
  if (dndOn()) throw new Error('not sent: Do not disturb is on. Tell the user where the file is, or send it later')
  const f = showFile({ ws: ws.id }, o.path)
  if (f.kind === 'folder') throw new Error(`${String(o.path)}: a folder: send one file`)
  const t = state.telegram
  // each place it can go, or why not
  const tgNo = !tgOn() ? 'Telegram isn’t connected' : t?.detail ? 'Telegram gets no more than titles (Settings › Telegram › What a push says), so no files' : t?.pushOff && t.focus !== ws.id ? 'Telegram hears only when you ask there (Settings › Telegram › Only when I ask)' : ''
  const slNo = slackOn() ? '' : 'Slack isn’t connected'
  if (tgNo && slNo) throw new Error(`not sent: ${tgOn() ? tgNo : `${tgNo}, nor is Slack: Settings › Telegram sets them up`}`)
  const now = Date.now()
  const recent = (sent.get(ws.id) ?? []).filter(x => now - x < 600_000)
  if (recent.length >= RATE) throw new Error(`not sent: ${RATE} files in 10 minutes at most from a workspace`)

  const data = read(f.path)
  // the whole of a text is looked at (50 MB: under half a second); UTF-16 by its byte order mark, else it'd pass for a binary
  const wide = data[0] === 0xff && data[1] === 0xfe ? data : data[0] === 0xfe && data[1] === 0xff ? Buffer.from(data.subarray(0, data.length & ~1)).swap16() : undefined
  const text = wide ? wide.toString('utf16le') : data.subarray(0, 8000).includes(0) ? '' : data.toString('utf8')
  const found = text && secretsIn(text)[0]
  if (found) throw new Error(`not sent: ${basename(f.path)} has what looks like ${/^(an?|the) /i.test(found.kind) ? found.kind : `${/^[aeiou]/i.test(found.kind) ? 'an' : 'a'} ${found.kind}`} in it`)
  const tab = state.tabs.find(x => x.id === o.from?.tab && x.workspace === ws.id) ?? state.tabs.find(x => x.workspace === ws.id && x.kind === 'agent')
  const file: PhoneFile = {
    name: basename(f.path).replace(UNSEEN, '').replace(/["\r\n]/g, '') || 'file',
    data,
    pic: /^\.(png|jpe?g|webp)$/i.test(extname(f.path)) && data.length <= PHONE_PIC_MAX,
    caption: redact(String(o.caption ?? '').replace(UNSEEN, ' ').trim()).slice(0, CAPTION),
    who: [tab?.name, ws.name ?? ws.id].filter(Boolean).join(' · '),
    ...(tab && { tab: tab.id }),
    ws: ws.id,
  }
  sent.set(ws.id, [...recent, now])
  const tries: [string, Promise<unknown>][] = [...(tgNo ? [] : [['Telegram', tgFile(file)] as [string, Promise<unknown>]]), ...(slNo ? [] : [['Slack', slackFile(file)] as [string, Promise<unknown>]])]
  const got = await Promise.allSettled(tries.map(x => x[1]))
  const ok = tries.flatMap(([where], i) => (got[i].status === 'fulfilled' ? [where] : []))
  const failed = tries.flatMap(([where], i) => ((r => r.status === 'rejected' ? [`${where}: ${(r.reason as Error).message.replace(/^(Telegram|Slack): /, '')}`] : [])(got[i])))
  log(`phone file from ${ws.id}: ${file.name} (${data.length} bytes) to ${ok.join(', ') || 'nowhere'}${failed.length ? `; ${failed.join('; ')}` : ''}`)
  if (!ok.length) throw new Error(`not sent: ${failed.join('; ')}`)
  return { sent: ok, name: file.name, size: data.length, ...(failed.length && { failed }) }
}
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
