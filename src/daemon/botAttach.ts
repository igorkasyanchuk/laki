// R163: what came with your message to a bot (the app's box, the phone, Telegram, Slack): exactly those files, copied into
// its artifacts, from/you/<day>/ (never a link, 0600, 10 a message, FILE_MAX each), and the copies' paths in the turn and
// the chat. A bot in its sandbox reads its artifacts, never Laki's own images/_global or files/_global, and a paste is
// tidied after its days while the chat still names it. Your own message only: an agent's or another bot's words bring none
import { lstatSync, mkdirSync, readFileSync, realpathSync } from 'node:fs'
import { basename, extname, join, sep } from 'node:path'
import { FILE_MAX } from '../shared/types.ts'
import { now } from '../shared/clock.ts'
import { dir } from './dir.ts'
import { createIn, inRoot } from './storageIO.ts'

const ATTACH_MAX = 10
const under = (root: string, path: string) => {
  try {
    return path.startsWith(realpathSync(root) + sep)
  } catch {
    return false
  }
}
export const isPic = (path: string) => /\.(png|jpe?g|gif|webp)$/i.test(path)
const artifacts = (bot: string) => join(dir, 'bots', bot, 'artifacts')

// a picture a chat may hold and a model may get: one Laki saved (imageSave: <data>/images), or a copy in a bot's artifacts
// (this one's, when it says which): nothing else of the Mac
export function imageOk(path: unknown, bot?: string) {
  if (typeof path !== 'string') return false
  try {
    const real = realpathSync(path)
    const own = real.slice(realpathSync(dir).length).split(sep)
    return under(join(dir, 'images'), real) || (isPic(real) && under(dir, real) && own[1] === 'bots' && (bot === undefined || own[2] === bot) && own[3] === 'artifacts' && own[4] === 'from')
  } catch {
    return false
  }
}

// paths: the box's attachments; Telegram and Slack name theirs in the words, a line each. One already in its artifacts (a
// message edited and sent again, a router's thread) stays as it is
export function botAttached(bot: string, text: string, paths: readonly unknown[] = []): { text: string; images: string[] } {
  const root = artifacts(bot)
  const saved = (p: string) => (p.startsWith('/') && !/[\r\n\0]/.test(p) ? ['images', 'files'].some(sub => p.startsWith(join(dir, sub) + sep)) : false)
  const lines = text.split('\n')
  const had = paths.filter((p): p is string => typeof p === 'string' && p.startsWith(join(root, 'from') + sep)) // its own already: kept if still there, never counted (a queue's messages go together)
  const given = [...new Set([...paths.filter((p): p is string => typeof p === 'string' && !had.includes(p)), ...lines.filter(saved)])]
  if (!given.length) return { text, images: had.filter(p => imageOk(p, bot)) }
  if (given.length > ATTACH_MAX) throw new Error(`${ATTACH_MAX} files a message at most`)
  // all checked before one is copied
  const from = given.map(p => {
    const name = basename(p)
    let real: string
    try {
      if (lstatSync(p).isSymbolicLink()) throw new Error('a link')
      real = realpathSync(p)
    } catch {
      throw new Error(`${name} isn't kept any more: attach it again`)
    }
    if (!under(join(dir, 'images'), real) && !under(join(dir, 'files'), real)) throw new Error(`${name} isn't one of your attachments: attach it again`)
    const st = lstatSync(real)
    if (!st.isFile() || st.nlink > 1) throw new Error(`${name}: not a plain file`)
    if (st.size > FILE_MAX) throw new Error(`${name}: over ${FILE_MAX >> 20} MB`)
    return { p, real }
  })
  const day = join(root, 'from', 'you', new Date(now()).toISOString().slice(0, 10))
  const to = new Map(from.map(f => {
    mkdirSync(root, { recursive: true, mode: 0o700 })
    for (const d of [join(root, 'from'), join(root, 'from', 'you')]) inRoot(root, d) // the bot writes here too: never through a link it left
    mkdirSync(day, { recursive: true, mode: 0o700 })
    const ext = extname(f.p)
    return [f.p, createIn(root, n => join(day, n === 1 ? basename(f.p) : `${basename(f.p, ext)}-${n}${ext}`), readFileSync(f.real))]
  }))
  const files = paths.filter((p): p is string => typeof p === 'string' && to.has(p) && !isPic(p)).map(p => to.get(p)!)
  const said = lines.map(l => to.get(l) ?? l).join('\n')
  return {
    text: files.length ? `${said}${said.trim() ? '\n\n' : ''}Files (copies, in your Artifacts):\n${[...new Set(files)].map(f => `- ${f}`).join('\n')}` : said,
    images: [...had.filter(p => imageOk(p, bot)), ...[...to].filter(([p]) => isPic(p)).map(([, t]) => t)],
  }
}
