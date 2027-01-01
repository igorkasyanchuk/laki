// V109: a failing job's log for its dialog, whole (pr.ts prLog's { whole }): its newest 5,000 lines or 1 MB with their colors, every
// secret's shape masked; said in words when it's cut. What an agent gets is the short one still (shared/ciLog.ts)
import { keepSgr, noEsc } from '../shared/sgr.ts'
import { redact } from './share.ts'

export const WHOLE_LINES = 5000
export const WHOLE_BYTES = 1 << 20
export function ciWhole(all: string[]): { text: string; cut?: string } {
  let lines = all.slice(-WHOLE_LINES).map(keepSgr)
  let size = 0
  const from = lines.findLastIndex(l => (size += Buffer.byteLength(l) + 1) > WHOLE_BYTES)
  lines = lines.slice(from + 1)
  const bare = lines.map(noEsc)
  // masked without its colors first: a code in the middle would hide a secret's shape. A line that had one goes without its colors;
  // one over several lines (a key) changes how many there are: all of it without
  const masked = redact(bare.join('\n')).split('\n')
  const text = (masked.length === bare.length ? masked.map((m, i) => (m === bare[i] ? lines[i] : m)) : masked).join('\n')
  return { text, ...(lines.length < all.length && { cut: `The last ${lines.length.toLocaleString('en')} of its failed steps' ${all.length.toLocaleString('en')} lines` }) }
}
