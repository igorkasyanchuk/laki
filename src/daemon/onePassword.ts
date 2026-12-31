// C57: /secret given a 1Password reference (op://vault/item/field): 1Password's own op reads it once, on this Mac (its
// Touch ID), and only the value goes on, into the secret's 0600 file. Neither is op's output in an error or a log
import { execFile } from 'node:child_process'
import { onPath } from './core.ts'

// the reference in it: a vault, an item and a field, their names with spaces too, in the quotes 1Password copies it with
export const opRef = (value: string) => /^("?)(op:\/\/[^/"\n]+\/[^/"\n]+\/[^"\n]+)\1$/.exec(value.trim())?.[2]
const OP_MS = 60_000 // Touch ID waits for you

export function opRead(ref: string): Promise<string> {
  if (!onPath('op')) throw new Error("1Password's op isn't installed: brew install 1password-cli, then turn on 1Password › Settings › Developer › Integrate with 1Password CLI")
  return new Promise((ok, no) =>
    execFile('op', ['read', '--no-newline', ref], { timeout: OP_MS, maxBuffer: 1 << 20 }, (e, out, err) => {
      if (!e) return out.trim() ? ok(out) : no(new Error("1Password's field is empty"))
      const said = err.trim().split('\n').at(-1)?.replace(/^\[ERROR\]\s*[\d/]+\s+[\d:]+\s*/, '').slice(0, 300)
      no(new Error(e.killed ? "1Password didn't answer in a minute" : `1Password's op: ${said || `it ended with exit ${e.code}`}`))
    }),
  )
}
