// V99: what of a tool run is drawn before you ask for all of it: a step's output (its first lines, a failed one's last:
// that's where the error is), a run's steps (the first ones and every failed one). Pure: test/reader.test.ts
export const OUT_LINES = 12
export const RUN_STEPS = 40

// cut: the lines the daemon left out of its middle (stepOut.ts), its own line saying so among text's
export function outLines(text: string, o: { failed?: boolean; cut?: number; all?: boolean } = {}): { text: string; fade?: 'top' | 'end'; more?: string; left?: string } {
  const l = text.split('\n')
  const n = o.cut ? l.length - 1 : l.length
  const left = o.cut ? `${o.cut} ${o.cut === 1 ? 'line' : 'lines'} of its middle left out` : undefined
  if (o.all || l.length <= OUT_LINES) return { text, ...(left && { left }) }
  return { text: (o.failed ? l.slice(-OUT_LINES) : l.slice(0, OUT_LINES)).join('\n'), fade: o.failed ? 'top' : 'end', more: o.cut ? `Show ${n} of ${n + o.cut} lines` : `Show all ${n} lines` }
}
export const runSteps = (n: number, bad: number[], all: boolean): number[] => Array.from({ length: n }, (_, i) => i).filter(i => all || n <= RUN_STEPS || i < RUN_STEPS || bad.includes(i))
