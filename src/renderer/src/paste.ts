// #10 (PromptInput's and the Reader's box): a long paste (over PASTE_LINES lines or PASTE_CHARS characters) kept as a file instead of filling the box, where
// the box keeps files: a chip, the agent gets its path. Not one with a secret in it (its line under the box takes it:
// secretHint), nor one right after ⇧⌘V (Edit › Paste and Match Style: as text, the old way)
// Pure: test/layout.test.ts
import { secretsIn } from '../../shared/secrets.ts'
import { mdOf } from './mdPaste.ts'
export const PASTE_LINES = 40
export const PASTE_CHARS = 4000
let plainAt = 0
export const plainKey = (e: { metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; key: string }) => void ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'v' && (plainAt = Date.now()))
export const linesOf = (t: string) => t.replace(/\n$/, '').split('\n').length
export const longPaste = (t: string) => Date.now() - plainAt > 1000 && (t.length > PASTE_CHARS || linesOf(t) > PASTE_LINES) && !(t.length < 200_000 && secretsIn(t).length) // past 200 KB unchecked, as secretHint
export const pastedFile = (t: string) => new File([t], 'pasted-text.txt', { type: 'text/plain' })
// a formatted paste as Markdown (mdPaste.ts), for a prompt box; undefined: its plain text as ever (⇧⌘V; a ! line, or into one (box: what it holds), the
// agent's shell; code, a terminal's or a spreadsheet's copy; nothing formatted; a huge one)
const HTML_MAX = 500_000
export function richPaste(d: Pick<DataTransfer, 'getData' | 'types'>, box = ''): string | undefined {
  const plain = d.getData('text/plain')
  if (Date.now() - plainAt <= 1000 || !plain.trim() || [plain, box].some(t => t.trimStart().startsWith('!'))) return undefined
  const own = d.getData('text/markdown')
  if (own.trim()) return own
  const html = d.getData('text/html')
  if (!html || html.length > HTML_MAX || d.types.includes('vscode-editor-data') || /urn:schemas-microsoft-com:office:excel|google-sheets-html-origin/i.test(html)) return undefined
  return mdOf(new DOMParser().parseFromString(html, 'text/html').body, plain)
}
