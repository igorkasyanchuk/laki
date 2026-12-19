// A61: Laki AI on OpenRouter or an endpoint sends a turn's first round the core group (and a bot's chat its bot group)
// with laki_more, as laki mcp does: each round's schemas are context it pays for. laki_more({ group }) lists that group
// from the next round of this turn on; a tool of a group not listed yet (one it knew from before) still runs, and opens
// its group. A turn starts from the core again
import { GROUPS, obj, type Tool, toolGroup } from '../shared/tools.ts'

export const FIRST_KB = 26 // test/cli-more.test.ts: a first round's tools under this, a chat's and a bot's
export function lazyTools(tools: Tool[], bot: boolean) {
  const open = new Set(['core', ...(bot ? ['bot'] : [])])
  const groupOf = (name: string) => toolGroup(name) ?? 'core' // an extension's or a skill's: always there
  const offered = Object.keys(GROUPS).filter(g => !open.has(g) && tools.some(t => groupOf(t.name) === g))
  const more: Tool = {
    name: 'laki_more',
    title: 'More tools',
    does: 'read',
    description: `More of Laki's tools, a group at a time: call it before a laki_* tool you don't have yet; its tools are yours from the next round of this turn on. Groups:\n${offered.map(g => `- ${g}: ${GROUPS[g].words}`).join('\n')}`,
    inputSchema: obj({ group: { type: 'string', enum: offered } }, ['group']),
    run: async a => {
      const g = String(a.group ?? '')
      if (!offered.includes(g)) throw new Error(`no group ${g}: ${offered.join(', ')}`)
      open.add(g)
      return `${g}: ${tools.filter(t => groupOf(t.name) === g).map(t => t.name).join(', ')}`
    },
  }
  const all = [...tools.map(t => ({ ...t, run: (a: Record<string, unknown>) => (open.add(groupOf(t.name)), t.run(a)) })), ...(offered.length ? [more] : [])]
  return { all, shown: () => all.filter(t => t === more || open.has(groupOf(t.name))) }
}
