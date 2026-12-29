// F128: an extension tool's long output, never cut without a word: all of it, its secrets masked, in a file the caller can
// read (its workspace's storage folder, scratch/tool-out: never among your artifacts, tidied with the rest of scratch; no
// workspace, or one on a host: a folder of Laki's own in the temp one), and its start with a last line that says so
import { lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { storageOf } from './core.ts'
import type { Workspace } from '../shared/types.ts'

export const TOOL_OUT = 16 << 10 // bytes an agent gets back
const KEEP = 20 // files an extension

// the first most bytes: to a line's end when there's one in the last 1 KB of them, never inside a character
export function headOf(text: string, most = TOOL_OUT): string {
  const b = Buffer.from(text)
  if (b.length <= most) return text
  let n = most
  while (n > 0 && (b[n] & 0xc0) === 0x80) n--
  const line = b.lastIndexOf(10, n - 1)
  return b.subarray(0, line > 0 && line >= n - 1024 ? line : n).toString('utf8')
}
// a folder the agent may write too: each step a folder of its own, never a link it put there
function ownDir(at: string, ...more: string[]) {
  for (const x of more) {
    at = join(at, x)
    mkdirSync(at, { recursive: true, mode: 0o700 })
    const st = lstatSync(at)
    if (!st.isDirectory() || st.uid !== process.getuid?.()) throw new Error(`${at} isn't a folder of yours`)
  }
  return at
}
export function toolOutput(id: string, out: string, mask: (t: string) => string, ws?: Workspace): { output: string; cut?: string } {
  const total = Buffer.byteLength(out)
  if (total <= TOOL_OUT) return { output: out }
  const whole = mask(out)
  const head = headOf(whole)
  const says = `${(Buffer.byteLength(whole) - Buffer.byteLength(head)).toLocaleString('en-US')} of ${Buffer.byteLength(whole).toLocaleString('en-US')} bytes left out`
  try {
    const root = ws && storageOf(ws)
    const dir = root ? ownDir(root, 'scratch', 'tool-out') : ownDir(tmpdir(), `laki-tool-out-${process.getuid?.() ?? ''}`)
    const safe = id.replace(/[^\w.-]/g, '_')
    const nOf = (f: string) => (f.startsWith(`${safe}-`) ? Number(/^(\d+)\.(json|txt)$/.exec(f.slice(safe.length + 1))?.[1] ?? 0) : 0)
    const mine = readdirSync(dir).filter(nOf).sort((a, b) => nOf(a) - nOf(b))
    const file = join(dir, `${safe}-${(mine.length ? nOf(mine.at(-1)!) : 0) + 1}.${/^\s*[[{]/.test(whole) ? 'json' : 'txt'}`)
    writeFileSync(file, whole, { mode: 0o600, flag: 'wx' }) // wx: never through a link there already
    for (const f of mine.slice(0, Math.max(0, mine.length + 1 - KEEP))) rmSync(join(dir, f), { force: true })
    return { output: `${head}\n… cut: ${says}; the whole output: ${file}`, cut: `${says}: kept in ${file}` }
  } catch (e) {
    return { output: `${head}\n… cut: ${says}, and they couldn't be kept (${(e as Error).message})`, cut: `${says}, not kept: ${(e as Error).message}` }
  }
}
