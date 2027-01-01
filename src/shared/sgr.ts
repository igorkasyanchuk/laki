// V109: a log's own colors (a CI log's dialog): its SGR codes kept (keepSgr: every other escape goes), then a line as
// pieces with a class each (sgrParts: the theme's tab colors by name, bold, dim; a 256 or true color: none)
const ESC = /\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\)?|[@-Z\\-_])/g
const SGR = /^\x1b\[([0-9;]*)m$/
export const keepSgr = (l: string) => l.replace(ESC, e => (SGR.test(e) ? e : ''))
export const noEsc = (l: string) => l.replace(ESC, '')
const COLORS = ['dim', 'red', 'green', 'yellow', 'blue', 'purple', 'cyan', ''] // 30 to 37, and 90 to 97
export function sgrParts(line: string): { t: string; c: string }[] {
  const out: { t: string; c: string }[] = []
  let [color, bold, dim] = ['', false, false]
  for (const p of line.split(/(\x1b\[[0-9;]*m)/)) {
    const m = SGR.exec(p)
    if (!m) {
      if (p) out.push({ t: p, c: [color && `sg-${color}`, bold && 'sg-b', dim && 'sg-dim'].filter(Boolean).join(' ') })
      continue
    }
    const codes = m[1].split(';').map(Number) // '' is 0
    for (let i = 0; i < codes.length; i++) {
      const n = codes[i]
      if (n === 0) (color = ''), (bold = dim = false)
      else if (n === 1) bold = true
      else if (n === 2) dim = true
      else if (n === 22) bold = dim = false
      else if (n === 39) color = ''
      else if ((n >= 30 && n <= 37) || (n >= 90 && n <= 97)) color = COLORS[n % 10]
      else if (n === 38 || n === 48) i += codes[i + 1] === 5 ? 2 : codes[i + 1] === 2 ? 4 : 0 // its numbers are no codes
    }
  }
  return out
}
