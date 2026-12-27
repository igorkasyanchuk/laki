// F124: Search everywhere in the artifacts: each storage folder's Markdown, HTML (tags off), text, CSV and JSON up to 1 MB
// and Word files, of live, archived and deleted workspaces (kept ones), the newest FILES; Laki's own folders, scratch/ and
// hidden ones never (artifacts.ts artNo), a link or a FIFO neither. A file whose path has the words first, then the ones
// that say them. What was read is kept by path, time and size, KEEP in all, and dropped DROP after the last search
import { lstatSync, realpathSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname, join } from 'node:path'
import type { OmniHit } from '../shared/types.ts'
import { artNo, keptList, walkFiles } from './artifacts.ts'
import { first, marksOf } from './artMark.ts'
import { state } from './core.ts'
import { officeText } from './officeText.ts'
import { redact } from './share.ts'
import { readIn } from './storageIO.ts'

type Hit = Extract<OmniHit, { kind: 'artifact' }>
const FILES = 300
const BIG = 1 << 20
const KEEP = 16 << 20
const DROP = Number(process.env.LAKI_ART_DROP_MS) || 5 * 60_000
const YIELD = 10
const TEXT = /\.(md|markdown|txt|html?|csv|jsonl?|docx)$/i
const texts = new Map<string, string>() // by path, time and size: the oldest read first
let held = 0
let timer: NodeJS.Timeout | undefined
export const artHeld = () => held // the test's
const dropAll = () => (texts.clear(), (held = 0))
const keep = (key: string, text: string) => {
  if (text.length > KEEP / 4) return
  texts.set(key, text), (held += text.length)
  for (const [k, t] of texts) if (held > KEEP) texts.delete(k), (held -= t.length)
  else break
}
const bare = (html: string) => html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_, e) => ({ nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e as string]!)
async function read(root: string, path: string, size: number) {
  const abs = join(root, path)
  if (/\.docx$/i.test(path)) return lstatSync(abs).isFile() ? ((await officeText(abs, size))?.text ?? '') : ''
  const text = readIn(realpathSync(root), join(realpathSync(root), path), BIG).toString('utf8')
  return /\.html?$/i.test(path) ? bare(text) : text
}

export async function artHits(words: string[], end: number, hidden: (ws: string) => boolean, max: number, snip: (text: string, word: string) => string): Promise<{ hits: Hit[]; more?: true; late?: true }> {
  clearTimeout(timer)
  timer = setTimeout(dropAll, DROP).unref()
  const roots = [
    ...state.workspaces.filter(w => w.storage && !w.host && !hidden(w.id)).map(w => ({ root: w.storage!, ws: w.id, name: w.name ?? w.id, dir: undefined as string | undefined })),
    ...(await keptList()).map(k => ({ root: k.path, ws: k.id, name: k.name, dir: k.dir })),
  ]
  const files = (await Promise.all(roots.map(async r => (marks => walkFiles(r.root).then(l => l.filter(p => TEXT.test(p) && !artNo(p)).map(path => ({ ...r, path, ...(marks.has(path) && { important: true as const }) }))))(new Set(marksOf(r.root)))))).flat()
  const all = first((await Promise.all(files.map(f => stat(join(f.root, f.path)).then(s => ({ ...f, at: s.mtimeMs, size: s.size }), () => null)))).filter(f => !!f).sort((a, b) => b.at - a.at)).slice(0, FILES)
  const has = (s: string) => (t => words.every(w => t.includes(w)))(s.toLowerCase())
  const hit = (f: (typeof all)[number], text: string, line?: number): Hit => ({ kind: 'artifact', ws: f.ws, name: f.name, path: f.path, text, at: f.at, ...(f.important && { important: f.important }), ...(f.dir && { dir: f.dir }), ...(line && { line }) })
  const byName = all.filter(f => has(f.path))
  const hits = byName.map(f => hit(f, ''))
  let n = 0
  for (const f of all) {
    if (hits.length > max) break
    if (byName.includes(f)) continue
    if (Date.now() > end) return { hits: hits.slice(0, max), late: true }
    if (++n % YIELD === 0) await new Promise(ok => setImmediate(ok))
    if (f.size > BIG && !/\.docx$/i.test(f.path)) continue
    const key = `${f.root}/${f.path}\n${f.at}\n${f.size}`
    let text = texts.get(key)
    if (text === undefined) {
      try {
        text = await read(f.root, f.path, f.size)
      } catch {
        continue // gone since, a link put there, a Word file that isn't one
      }
      keep(key, text)
    }
    if (!has(text)) continue
    const lines = text.split('\n')
    const at = Math.max(0, lines.findIndex(l => has(l)) < 0 ? lines.findIndex(l => l.toLowerCase().includes(words[0])) : lines.findIndex(l => has(l)))
    hits.push(hit(f, redact(snip(lines[at], words[0])), /^\.(html?|docx)$/i.test(extname(f.path)) ? undefined : at + 1))
  }
  return { hits: hits.slice(0, max), ...(hits.length > max && { more: true as const }) }
}
