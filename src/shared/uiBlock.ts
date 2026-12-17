// F15: a ```laki-ui block in an answer (an agent's in the Reader, Laki AI's and a bot's in their chat): UI kit JSON
// drawn with the kit's own controls (renderer UiBlock.tsx). What may be drawn, the model's few lines about it, and the
// words it becomes where a chat's text leaves the app (Telegram, a push, the Bots list)
import { HIDDEN } from './types.ts'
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
// A45: a control that runs something (a form's submit, a select, a stepper). With a listener (a popup's, laki_show): its
// argument as the value that goes back, a form's fields as an object; with none (a chat's answer): off, and says why
export const uiValue = (arg: unknown): unknown => {
  const s = String(arg ?? '')
  try {
    return JSON.parse(s) as unknown
  } catch {
    return s
  }
}
export const RUN_OFF = "It can't answer from here: nothing in a chat listens to it. The agent can ask with a window instead (laki_show)"
export function runsOff(root: { querySelectorAll: (q: string) => Iterable<{ setAttribute: (k: string, v: string) => void }> }) {
  for (const b of root.querySelectorAll('[data-run], [data-change]')) b.setAttribute('disabled', ''), b.setAttribute('title', RUN_OFF)
}
// S30: a block's link, before it opens: none (undefined) for a hidden character, a sign-in in it or another scheme
// (httpsOnly, a chat's: https alone). confirm: you're asked first, unless the words you see name its whole host (not a
// part of another: hub.com in github.com), or it's one of trustedHosts (your repo's). A punycode one always asks
export function openUrlCheck(label: string, blockText: string, rawUrl: string, trustedHosts: readonly string[] = [], httpsOnly = false): { url: string; host: string; confirm: boolean } | undefined {
  if (HIDDEN.test(rawUrl) || !URL.canParse(rawUrl)) return undefined
  const u = new URL(rawUrl)
  if (!(u.protocol === 'https:' || (u.protocol === 'http:' && !httpsOnly)) || u.username || u.password) return undefined
  const host = u.hostname
  const named = new RegExp(`(?<![\\p{L}\\p{N}_.@-])${host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}_-]|\\.[\\p{L}\\p{N}])`, 'iu')
  return { url: u.href, host, confirm: /(^|\.)xn--/i.test(host) || !(named.test(label) || named.test(blockText) || trustedHosts.some(h => h.toLowerCase() === host)) }
}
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
export const UI_LINES = `For 3 or more numbers to compare, a trend, the state of several things or a choice to click, add a fenced laki-ui block (the UI kit's JSON: an element, or {"ui", "data"}), drawn in the chat: \`\`\`laki-ui\n${UI_EXAMPLE}\n\`\`\`
Before your first one in a chat, read laki_guide ui: which element fits, how to make it clear, checked examples. Words first, with the takeaway; the block is the detail. A chart's label says what it counts; each row's name as the user knows it, never a code; a unit on every number that isn't a count; largest first, or oldest first over time.
Say the same in words too: Telegram and a notification show words only.
To show a picture or a video you saved, put it as a Markdown image on a line of its own (![what it shows](its path)); only your artifacts and your workspaces' storage folders are shown.`

// laki_guide ui (laki guide ui): how to answer with a block that reads at a glance, read before the first one. Its
// examples are objects, so test/ui-block.test.ts checks each against the kit (no error, no warning) and draws it
const PRS = [
  { n: 412, title: 'Move billing to the new API', url: 'https://github.com/acme/web/pull/412', ci: 'failing', at: '2026-12-12T09:10:00Z' },
  { n: 418, title: 'Faster search on the orders page', url: 'https://github.com/acme/web/pull/418', ci: 'passing', at: '2026-12-12T07:40:00Z' },
  { n: 421, title: 'Dark mode for the settings page', url: 'https://github.com/acme/web/pull/421', ci: 'pending', at: '2026-12-11T16:00:00Z' },
]
export const UI_GUIDE_EXAMPLES: [string, unknown][] = [
  ['Categories compared (by section, repo, agent), largest first', {
    ui: { type: 'chart', kind: 'bars', each: 'rows', x: '{{name}}', y: '{{open}}', label: 'Open cards by section (37 of 182)' },
    data: { rows: [['Extensions', 14], ['Polish', 8], ['Memory', 5], ['Reader', 3], ['Setup', 3], ['Core', 2], ['Kits', 2]].map(([name, open]) => ({ name, open })) },
  }],
  ['A ranking with long names, or more than 8 rows', {
    ui: { type: 'chart', kind: 'hbars', each: 'rows', x: '{{repo}}', y: '{{prs}}', label: 'Open PRs by repo' },
    data: { rows: [['acme/web', 12], ['acme/billing-service', 7], ['acme/mobile-app', 4], ['acme/docs', 1]].map(([repo, prs]) => ({ repo, prs })) },
  }],
  ['Change over time, with a target', {
    ui: { type: 'chart', kind: 'line', each: 'days', x: '{{day}}', y: '{{ms}}', unit: ' ms', label: 'p95 latency, last 7 days', threshold: [{ value: 400, label: 'SLO 400 ms', tone: 'bad' }] },
    data: { days: [['Mon', 320], ['Tue', 340], ['Wed', 410], ['Thu', 380], ['Fri', 450], ['Sat', 300], ['Sun', 290]].map(([day, ms]) => ({ day, ms })) },
  }],
  ['Parts of a whole (2 to 6 parts)', {
    ui: { type: 'chart', kind: 'donut', each: 'states', x: '{{state}}', y: '{{n}}', label: 'tickets', tone: { open: 'warn', closed: 'good', blocked: 'bad' } },
    data: { states: [['closed', 31], ['open', 9], ['blocked', 2]].map(([state, n]) => ({ state, n })) },
  }],
  ['A few headline numbers', { type: 'stats', items: [{ label: 'merged this week', value: '12', delta: '+4' }, { label: 'open', value: '6' }, { label: 'failing CI', value: '1', tone: 'bad' }] }],
  ['Several things, a few facts each', {
    ui: { type: 'table', each: 'prs', limit: 8, columns: [{ title: 'PR', value: '#{{n}} {{title}}', href: '{{url}}' }, { title: 'CI', tag: '{{ci}}', tone: { failing: 'bad', passing: 'good', pending: 'warn' } }, { title: 'Updated', value: '{{ago at}}', align: 'right' }] },
    data: { prs: PRS },
  }],
  ['How far along', { type: 'progress', value: '18', max: '25', label: 'Sprint 42: 18 of 25 done' }],
  ['A blocker, then the next steps to click', {
    type: 'stack',
    children: [
      { type: 'callout', tone: 'bad', title: 'Tests fail on main too', text: 'billing.spec:88 is flaky; #412 didn’t break it.' },
      { type: 'row', children: [{ type: 'button', label: 'Rerun the checks', style: 'primary', do: 'send', prompt: 'Rerun the checks' }, { type: 'button', label: 'Merge anyway', do: 'send', prompt: 'Merge anyway' }] },
    ],
  }],
]
export const UI_GUIDE = `# Show it in the chat: laki-ui blocks

A fenced \`laki-ui\` block in your answer is drawn with Laki's UI kit in Laki's own colors: in a bot's chat, Laki AI's,
and an agent's answer in the Reader. Its JSON is one element, or \`{ "ui": <element>, "data": {…} }\` where the element
reads its rows from data (\`"each": "rows"\`, a row's fields as \`{{name}}\`). JSON that doesn't parse, an element the kit
hasn't, or one over 16 KB shows as code: build it from an example below.

## When a block, when words
- Words first: the answer and its takeaway in a sentence or two ("Extensions has the most left: 14 of 37 open"). The block
  is the detail, never the only place the point is: Telegram, a phone's notification and the Bots list show words only.
- A block when it says it better than words: 3 or more numbers to compare, a trend, the state of several things, a
  choice to click. One number or two: a sentence.
- One idea a block, 1 or 2 blocks an answer (only the first 4 are drawn). Never a chart of 1 or 2 numbers, a pie of 10
  slices, two charts of the same numbers, a table that repeats your words, or made-up numbers.

## Which element
- A few headline numbers (totals, spend today): \`stats\`, 2 to 5 items, each a \`label\`; \`delta\` ("+4", "-2%") for a change.
- Categories compared: \`chart\` \`kind: "bars"\`, up to 8 bars with short names, largest first. Long names or more rows: \`"hbars"\`.
- Change over time: \`chart\` \`kind: "line"\` (or \`"area"\`), oldest first, \`x\` the day or hour; \`threshold\` for a target.
- Parts of a whole: \`"donut"\` (2 to 6 parts, a \`tone\` map for states); parts of a fixed size (disk, budget): \`meter\` with \`max\` and \`unit\`.
- Several things with a few facts each (PRs, workspaces, tests): \`table\`, 2 to 4 columns, up to 8 rows (\`limit\`).
- Things to open: \`list\` (\`title\`, \`subtitle\`, \`href\`). Facts about one thing: \`kv\`.
- How far along: \`progress\`. Stages: \`steps\` (done, running, failed, skipped, todo). A to-do: \`checklist\`.
- What happened, newest first: \`timeline\`. A warning or a blocker: \`callout\` (\`tone\` warn or bad).
- Choices: a \`row\` of 2 or 3 \`button\`s.

## Make it clear
- A chart's \`label\` says what is counted and over what: "Open cards by section", "p95 latency, last 7 days", not "Data".
  Add the whole when it matters: "(37 of 182)".
- Each row's name as the user knows it ("Extensions", "acme/web", "Tue"), never an id or a one-letter code. All you have
  is a code? Write the name, or the code and the name ("X · Extensions").
- \`unit\` on every number that isn't a count: " ms", "%", " GB". Round: 2 or 3 significant digits ("3.2 s", not 3.2148).
  Times as people say them: \`{{ago at}}\` ("2 h ago"), a day name, not ISO or ms.
- Order means something: largest first for a comparison, oldest first for a trend, and the same order in your words.
- In the chat each bar shows its name under it and its number over it, and the scale marks round steps: give every row
  its \`x\`. Past 24 bars there are no numbers: show the top 10 and say how many more in words.
- Color carries meaning only through \`tone\` (good, warn, bad), never alone: the tag or the label says it too. One series
  is one color; bars that are different kinds of thing (verdicts, states) each take one: a \`tone\` map over their \`x\`
  when they mean good or bad, else \`colors\` (one per bar, in order). A legend only for 2 or more series.
- Labels short (20 characters or so); more in a \`subtitle\`, a \`tip\` or your words. A table's column \`title\` says what
  it holds, numbers \`"align": "right"\`, a state as a \`tag\` with a \`tone\` map.

## Buttons
\`{ "type": "button", "label": "Merge #412", "do": "send", "prompt": "Merge #412" }\`: when the label is the prompt, a click
sends it at once; another prompt goes into the box for the user to read and send. Name each with its verb and its
object, \`"style": "primary"\` on the likeliest. In a chat only \`do: "send"\`, \`copy\` and https links work: an \`action\`,
\`select\`, \`bulk\` and a \`form\` are off there. For an answer with fields, \`laki_show\` (its ui or form; laki_guide show).

## Examples (each one checked against the kit)
${UI_GUIDE_EXAMPLES.map(([what, j]) => `${what}:\n\`\`\`laki-ui\n${JSON.stringify(j)}\n\`\`\``).join('\n\n')}

Every element and its props: laki_extension_guide's catalog (\`laki widget kit\` in a terminal).`
