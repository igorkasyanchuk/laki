// What of a memory list an agent gets (projectMemory.ts memoryParts) and what it doesn't (the lists in Project.tsx say
// so), pure: the newest MEMORY_MAX of each kind, each cut at MEMORY_SAYS characters, as many as fit its bytes from the
// newest back; one that doesn't fit ends it
import { type Memory, MEMORY_MAX } from './types.ts'

const MEMORY_SAYS = 2000
const ROOM = { global: 30000, mine: 40000 * 0.6, learned: 40000 * 0.4 } // bytes
const item = (m: Memory) => {
  const t = m.text.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '').trim()
  return `- ${m.auto ? `[${m.id}] ` : ''}${new Date(m.at).toISOString().slice(0, 10)}: ${(t.length > MEMORY_SAYS ? `${t.slice(0, MEMORY_SAYS)}…` : t).replace(/\n/g, '\n  ')}`
}
// one kind of a list: its lines, newest last, and the ones left out
export function memoryFit(list: Memory[] | undefined, kind: keyof typeof ROOM): { lines: string[]; left: Memory[] } {
  const all = (Array.isArray(list) ? list : []).filter(m => m && typeof m.text === 'string' && Number.isFinite(m.at) && !!m.auto === (kind === 'learned')) // an imported file's: only well-formed ones
  const lines: string[] = []
  let room = ROOM[kind]
  while (lines.length < Math.min(all.length, MEMORY_MAX)) {
    const s = item(all[all.length - 1 - lines.length])
    if ((room -= new TextEncoder().encode(s).length + 1) < 0) break
    lines.unshift(s)
  }
  return { lines, left: all.slice(0, all.length - lines.length) }
}
