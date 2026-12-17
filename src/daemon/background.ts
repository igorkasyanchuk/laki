// The window's background picture (main.ts' bgSet, bgGet), out of core.ts
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { settingsSet, state } from './core.ts'
import { dir } from './dir.ts'

// Settings › Appearance › Background image: one picture behind the window, <data>/background/<ms>.<ext> (the one before
// goes; no data: none). settings.background.file names it, so each window loads it again (bgGet) as it changes
const BG_FILE = /^\d+\.(png|jpe?g|gif|webp)$/
export function bgSet(p: { data?: string; ext?: string }) {
  const at = join(dir, 'background')
  let file: string | undefined
  if (p.data) {
    const ext = String(p.ext ?? '').toLowerCase()
    if (!['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) throw new Error('a PNG, JPEG, GIF or WebP picture')
    const buf = Buffer.from(p.data, 'base64')
    if (!buf.length || buf.length > 20 << 20) throw new Error('a picture up to 20 MB')
    mkdirSync(at, { recursive: true })
    writeFileSync(join(at, (file = `${Date.now()}.${ext}`)), buf)
  }
  for (const f of existsSync(at) ? readdirSync(at) : []) if (f !== file) rmSync(join(at, f), { force: true })
  settingsSet({ background: { ...state.settings?.background, file } })
  return { file }
}
// the picture as a data URL (null: none, or its file gone)
export function bgGet() {
  const f = state.settings?.background?.file
  const path = f && BG_FILE.test(f) ? join(dir, 'background', f) : ''
  if (!path || !existsSync(path)) return null
  const ext = f!.split('.').pop()
  return `data:image/${ext === 'jpg' ? 'jpeg' : ext};base64,${readFileSync(path).toString('base64')}`
}
