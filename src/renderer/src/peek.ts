// A hovered file's or link's card (LinkPeek.tsx), its pure part: what shows a card, where it goes, how much of a text is
// drawn. test/link-peek.test.ts
import { GH_LINK } from '../../shared/types.ts'

export const IMAGE = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i
export const MD = /\.(md|markdown)$/i
// plain text that reads as it is (no .env: secrets on a hover)
export const TEXT = /\.(txt|log|json|jsonc|jsonl|ndjson|csv|tsv|ya?ml|toml|ini|cfg|conf|xml|diff|patch)$/i
export type PeekKind = 'gh' | 'img' | 'md' | 'text'
// what a hovered link shows: a GitHub card, a file's picture, Markdown or text, or nothing (a web picture: nothing)
export const peekOf = (uri: string): PeekKind | undefined => (u => (GH_LINK.test(uri) ? 'gh' : /^[a-z]+:/i.test(uri) ? undefined : IMAGE.test(u) ? 'img' : MD.test(u) ? 'md' : TEXT.test(u) ? 'text' : undefined))(uri.split(/[?#]/)[0])
// a text file as shown: JSON pretty-printed when it parses, else as it is
export const textShown = (src: string, name: string) => {
  if (/\.json$/i.test(name))
    try {
      return JSON.stringify(JSON.parse(src), null, 2)
    } catch {}
  return src
}
// U165: a text's card has it whole up to PEEK_TEXT; a bigger file its start, with its size (more: Open)
export const PEEK_TEXT = 500 * 1024
export type PeekText = string | { start: string; size: number }
export const peekText = (text: string | undefined, size = 0): PeekText | undefined => (text !== undefined && size > PEEK_TEXT ? { start: text.slice(0, PEEK_TEXT), size } : text)
// drawn a part at a time, to a line's end
export const PEEK_PART = 30_000
export const partTo = (s: string, n: number) => (s.length <= n ? s : s.slice(0, (i => (i > 0 ? i : n))(s.lastIndexOf('\n', n))))
// where a card goes for a pointer at x, y: the side of it with more room, no higher than that room, inside the window
export function peekPlace(at: { x: number; y: number }, win: { w: number; h: number }, width: number) {
  const above = at.y > win.h - at.y
  const w = Math.min(width, win.w - 16)
  return { left: Math.max(8, Math.min(at.x - 12, win.w - w - 8)), maxHeight: Math.max(80, (above ? at.y - 10 : win.h - at.y - 12) - 16), ...(above ? { bottom: win.h - at.y + 10 } : { top: at.y + 12 }) }
}
