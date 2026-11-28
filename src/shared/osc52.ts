// OSC 52 (a program's copy: vim's, tmux's, one over ssh): ESC ] 52 ; <targets> ; <base64> BEL, as xterm.js hands its
// data over ("<targets>;<base64>"). The text to put on the Mac's clipboard, or none: a read request ("?": never
// answered), a target set that isn't the clipboard (c), the selection (s) or empty (the default, c), base64 that isn't,
// over OSC52_MAX once decoded, or nothing at all. The text is the user's, as it is
export const OSC52_MAX = 100 * 1024 // bytes, decoded
const B64 = /^[A-Za-z0-9+/]*={0,2}$/
export function osc52(data: string): { text: string } | undefined {
  const at = data.indexOf(';')
  if (at < 0) return
  const targets = data.slice(0, at)
  const b64 = data.slice(at + 1).replace(/\s+/g, '')
  if (b64 === '?' || !/^[cpqs0-7]*$/.test(targets) || (targets && !/[cs]/.test(targets))) return
  if (!b64 || b64.length > Math.ceil(OSC52_MAX / 3) * 4 || b64.length % 4 === 1 || !B64.test(b64)) return
  let bin: string
  try {
    bin = atob(b64)
  } catch {
    return
  }
  if (bin.length > OSC52_MAX) return
  const text = new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)))
  return text ? { text } : undefined
}

// the paste guard: what a program last put on the clipboard (Body's clipCopy, once it's there): its text's hash, its
// tab, when. Pasted into another terminal tab, text that holds a line break is asked about first: each line may run there
export type Clipped = { hash: string; tab: string; at: number }
export const clipHash = (s: string) => {
  let h = 0x811c9dc5 // FNV-1a: an equality check, never a secret's
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return `${s.length}:${(h >>> 0).toString(36)}`
}
// ask or not: that text, a program's copy from another tab, with a line break (a trailing one runs it too); never your
// own copy, a paste back where it came from, or one line
export const pasteAsks = (last: Clipped | undefined, text: string, tab: string) => !!last && last.tab !== tab && /[\r\n]/.test(text) && last.hash === clipHash(text)
// "Paste, don't run": the final line break gone, the rest bracketed (a shell shows it to edit, its lines don't run),
// any bracket inside it taken out so the text can't end the paste early. bracketed: the program asked for bracketed
// paste (DECSET 2004); one that didn't would run each line break, so there its lines are joined into one by spaces
export const pasteSafe = (text: string, bracketed = true) =>
  (t => (bracketed ? `\x1b[200~${t.replace(/\r?\n/g, '\r')}\x1b[201~` : t.replace(/\r\n|\r|\n/g, ' ')))(text.replace(/\x1b\[20[01]~/g, '').replace(/[\r\n]+$/, ''))
