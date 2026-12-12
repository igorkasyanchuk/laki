// U6: a prompt that is only a list (a checklist, bullets, numbered), 2 to 10 items, as that many tasks: New workspace's
// "Create N workspaces". Strict, so a normal prompt never splits: every non-empty line is a top-level item (an indented
// line under one goes with it), one kind of marker throughout, no code fence, no heading or paragraph around it. Pure
export const BATCH_MIN = 2
export const BATCH_MAX = 10
const ITEM = /^(?:[-*+] \[[ xX]\] |[-*+] |\d{1,2}[.)] )(.*)$/
const kindOf = (l: string) => (/^[-*+] \[[ xX]\] /.test(l) ? 'check' : /^[-*+] /.test(l) ? 'bullet' : 'number')
export function parseBatchTasks(text: string): string[] | undefined {
  if (!text || text.includes('```') || text.includes('~~~')) return undefined
  const tasks: string[] = []
  let kind: string | undefined
  for (const raw of text.replace(/\r\n?/g, '\n').trim().split('\n')) {
    if (!raw.trim()) continue
    const m = ITEM.exec(raw)
    if (m) {
      const k = kindOf(raw)
      if (kind && k !== kind) return undefined
      kind = k
      tasks.push(m[1].trim())
    } else if (/^\s{2,}\S/.test(raw) && tasks.length) tasks[tasks.length - 1] += `\n${raw.trim()}` // its own detail
    else return undefined // a line that isn't an item: a prompt with a list in it, not a list
  }
  const out = tasks.filter(Boolean)
  return out.length === tasks.length && out.length >= BATCH_MIN && out.length <= BATCH_MAX ? out : undefined
}

// U6: ⌘K's `new <project> <prompt>`: the project by its whole name (the longest that fits, any case), else the one whose
// name the word begins (only one); the rest is the prompt. None, or no prompt: undefined
export function quickNew<P extends { id: string; name: string }>(q: string, projects: P[]): { project: P; prompt: string } | undefined {
  const m = /^new\s+(\S.*)$/i.exec(q.trim())
  if (!m) return undefined
  const rest = m[1]
  const low = rest.toLowerCase()
  const whole = projects.filter(p => p.name && low.startsWith(`${p.name.toLowerCase()} `)).sort((a, b) => b.name.length - a.name.length)[0]
  if (whole) return (prompt => (prompt ? { project: whole, prompt } : undefined))(rest.slice(whole.name.length).trim())
  const [word, ...more] = rest.split(/\s+/)
  const by = projects.filter(p => p.name.toLowerCase().startsWith(word.toLowerCase()))
  const prompt = more.join(' ').trim()
  return by.length === 1 && prompt ? { project: by[0], prompt } : undefined
}
