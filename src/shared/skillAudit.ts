// Settings › Agent skill › Your skills' audit (daemon/skill.ts skillAudit): each skill in the agents' own folders, read
// only: its SKILL.md's front matter (name, description), what it costs (an agent reads every skill's name and
// description at each start; the rest once it loads one), the ones two folders share a name of, and how many tabs loaded
// it. Pure: the daemon reads the files. ponytail: tokens by characters / 4, not a tokenizer (good to tell big from small)
export type SkillFlag = 'no-front-matter' | 'no-description' | 'long-description' | 'name-differs' | 'duplicate' | 'unused' | 'idle' // unused: never loaded; idle: not in IDLE_DAYS
export type SkillFile = { folder: string; path: string /* its SKILL.md, real */; agents: string[]; text: string }
export type AuditedSkill = { name: string; folder: string; path: string; agents: string[]; desc: string; tokens: number; meta: number; loads: number; last?: string /* the day a chat last loaded it */; ago?: number /* days since */; flags: SkillFlag[]; also?: string[] /* duplicate: the others' SKILL.md */ }
export type SkillAuditView = { skills: AuditedSkill[]; meta: number /* every name and description: at each start */; tokens: number /* every SKILL.md whole */; idle: { n: number; meta: number } /* the ones no chat loaded in IDLE_DAYS: their start-up tokens */ }
// the daemon's kept counts (meters.ts skillLoads): chats that loaded each skill and the last day one did
export type SkillLoad = { n: number; last?: string }

export const DESC_MAX = 1024 // Claude Code's and Codex's limit on a skill's description
export const tokensOf = (s: string) => Math.ceil(s.length / 4)
export const IDLE_DAYS = 30
// a local day as YYYY-MM-DD (sorts as it reads), and the days from one to another
export const ymd = (t: number) => (d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)(new Date(t))
export const daysFrom = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000)

// a YAML front matter's flat keys: `key: value`, quoted or not, a `>` or `|` block, or a value going on on indented
// lines; a nested map or list is left as its lines. null: none (no --- first)
export function frontMatter(text: string): Record<string, string> | null {
  const m = /^﻿?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
  if (!m) return null
  const out: Record<string, string> = {}
  const lines = m[1].split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const kv = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(lines[i])
    if (!kv) continue
    const more: string[] = []
    while (i + 1 < lines.length && (/^\s+\S/.test(lines[i + 1]) || (!lines[i + 1].trim() && /^\s+\S/.test(lines[i + 2] ?? '')))) more.push(lines[++i].trim())
    const v = kv[2].trim()
    const block = /^[>|][+-]?$/.exec(v)
    const plain = [v, ...more.filter(Boolean)].join(' ').trim() // a blank line in a folded value: ponytail, a space, not YAML's newline
    const quoted = /^(['"])([\s\S]*)\1$/.exec(plain)
    out[kv[1]] = block ? (v.startsWith('|') ? more.join('\n') : more.filter(Boolean).join(' ')).trim() : quoted ? quoted[2] : plain
  }
  return out
}

// Share my skills' index for an agent that takes no skill from outside its own folders (codex, grok: agentCmd.ts puts
// it in the tab's 0600 note file): each one's name, its description's first line (200 characters at most) and its
// SKILL.md, a table; a | or a line break in one never breaks it. None: ''
export function skillIndex(list: { name: string; path: string; text: string }[]): string {
  if (!list.length) return ''
  const cell = (s: string) => s.replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim()
  const cut = (s: string) => (s.length > 200 ? `${s.slice(0, 199)}…` : s)
  const rows = list.map(s => (fm => `| ${cell(fm?.name?.trim() || s.name)} | ${cell(cut((fm?.description ?? '').trim().split('\n')[0])) || '—'} | ${cell(s.path)} |`)(frontMatter(s.text)))
  return ["Skills from the user's other agents, shared by Laki for this chat (they aren't in your own skills folder): when one fits the task, read its SKILL.md and follow it.", '', '| Skill | When to use it | SKILL.md |', '| --- | --- | --- |', ...rows].join('\n')
}

// loads: the chats that loaded each skill, by its name, and the last day; today: YYYY-MM-DD (no clock of its own)
export function auditSkills(files: SkillFile[], loads: Record<string, SkillLoad>, today: string): SkillAuditView {
  const skills: AuditedSkill[] = files.map(f => {
    const fm = frontMatter(f.text)
    const name = fm?.name?.trim() || f.folder
    const desc = fm?.description?.trim() ?? ''
    const l = loads[name] ?? (name === f.folder ? undefined : loads[f.folder])
    const n = l?.n ?? 0
    const ago = l?.last ? daysFrom(l.last, today) : undefined
    const flags: SkillFlag[] = []
    if (!fm) flags.push('no-front-matter')
    else if (!desc) flags.push('no-description')
    if (desc.length > DESC_MAX) flags.push('long-description')
    if (fm?.name?.trim() && fm.name.trim() !== f.folder) flags.push('name-differs')
    if (!n) flags.push('unused')
    else if (ago !== undefined && ago > IDLE_DAYS) flags.push('idle')
    return { name, folder: f.folder, path: f.path, agents: f.agents, desc, tokens: tokensOf(f.text), meta: tokensOf(`${name}: ${desc}`), loads: n, ...(l?.last && { last: l.last, ago }), flags }
  })
  for (const s of skills) {
    const also = skills.filter(x => x !== s && x.name === s.name).map(x => x.path)
    if (also.length) s.flags.unshift('duplicate'), (s.also = also)
  }
  skills.sort((a, b) => a.name.localeCompare(b.name) || a.path.localeCompare(b.path))
  const idle = skills.filter(s => s.flags.includes('unused') || s.flags.includes('idle'))
  return { skills, meta: skills.reduce((n, s) => n + s.meta, 0), tokens: skills.reduce((n, s) => n + s.tokens, 0), idle: { n: idle.length, meta: idle.reduce((n, s) => n + s.meta, 0) } }
}
