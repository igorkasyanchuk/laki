// F15: a ```laki-ui block in an answer (an agent's in the Reader, Laki AI's and a bot's in their chat): UI kit JSON
// drawn with the kit's own controls (renderer UiBlock.tsx). What may be drawn, the model's few lines about it, and the
// words it becomes where a chat's text leaves the app (Telegram, a push, the Bots list)
import { isElement, UI, uiCheck, type UiElement } from './widgetUi.ts'

export const UI_MAX = 16 << 10 // its JSON, as ai.ts LOOK_MAX
export const UI_BLOCKS = 4 // a message's first ones drawn, the rest code
// an element, or { ui, data }; past UI_MAX, not JSON, an element the kit hasn't or a uiCheck error: undefined (the code)
export function specOf(json: string): { ui: UiElement; data: Record<string, unknown> } | undefined {
  if (json.length > UI_MAX) return undefined
  try {
    const j = JSON.parse(json)
    const ui = isElement(j) ? j : j && typeof j === 'object' && isElement(j.ui) ? j.ui : undefined
    return ui && Object.hasOwn(UI, ui.type) && !uiCheck(ui).some(x => x.level === 'error') ? { ui, data: isElement(j) ? {} : j.data && typeof j.data === 'object' ? j.data : {} } : undefined
  } catch {
    return undefined
  }
}

const OPEN = /^\s*(`{3,}|~{3,})\s*laki-ui\s*$/i
// each laki-ui fence: its line, its opening fence, where its body starts and ends (a fence not closed: to the end)
function fences(lines: string[]) {
  const out: { at: number; end: number }[] = []
  for (let i = 0; i < lines.length; i++) {
    const m = OPEN.exec(lines[i])
    if (!m) continue
    let j = i + 1
    while (j < lines.length && !lines[j].trimStart().startsWith(m[1])) j++
    out.push({ at: i, end: j })
    i = j
  }
  return out
}
// a message's blocks past the first UI_BLOCKS stay code (json)
export function uiCap(text: string, max = UI_BLOCKS) {
  if (!text.includes('laki-ui')) return text
  const lines = text.split('\n')
  for (const f of fences(lines).slice(max)) lines[f.at] = lines[f.at].replace(/laki-ui/i, 'json')
  return lines.join('\n')
}
// a chat's button (do send): a prompt that is its label (trimmed, case aside) goes as your message; any other goes to the
// box for you to read and send: an answer can't make you say words you didn't read
export const sendOrFill = (label: string, prompt: string): 'send' | 'fill' => (!!label.trim() && label.trim().toLowerCase() === prompt.trim().toLowerCase() ? 'send' : 'fill')
// where words only go: each block one line; V22: a picture on a line of its own (![what it shows](its path)), its words
export const UI_WORDS = '(a chart: open Laki to see it)'
const PIC_LINE = /^\s*!\[([^\]]*)\]\([^)\s]+\)\s*$/
export function uiWords(text: string) {
  if (!text.includes('laki-ui') && !text.includes('![')) return text
  const lines = text.split('\n')
  for (const f of fences(lines).reverse()) lines.splice(f.at, f.end - f.at + 1, UI_WORDS)
  return lines.map(l => (m => (m ? `(${m[1].trim() || 'a picture'})` : l))(PIC_LINE.exec(l))).join('\n')
}

// the model's side (Laki AI's system text, a bot's): short, as every word is in every turn; test/ui-block checks it
export const UI_EXAMPLE = '{"ui":{"type":"chart","kind":"bars","each":"rows","x":"{{day}}","y":"{{n}}","label":"PRs merged"},"data":{"rows":[{"day":"Mon","n":3},{"day":"Tue","n":5}]}}'
export const UI_LINES = `For numbers over time, a comparison or a table of more than a few rows, add a fenced laki-ui block (the UI kit's JSON: an element, or {"ui", "data"}; the catalog is laki_extension_guide), drawn in the chat: \`\`\`laki-ui\n${UI_EXAMPLE}\n\`\`\`
Say the same in words too: Telegram and a notification show words only.
To show a picture or a video you saved, put it as a Markdown image on a line of its own (![what it shows](its path)); only your artifacts and your workspaces' storage folders are shown.`
