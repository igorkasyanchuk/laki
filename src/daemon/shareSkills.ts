// #5: Settings › Agents & profiles › Share my skills between agents (settings.shareSkills): a skill you wrote for one
// agent, in its own folder, given to the others for that session only; nothing is written to the agents' folders.
// Claude Code: a plugin of Laki's (<data>/shared-skills, --plugin-dir) whose skills/ links to them; Pi: --skill each
// (core.ts agentCmd). Codex and Grok take no skill from outside their own folders for one session: an index of them
// (sharedIndex) goes in the tab's 0600 note file, and the wrapper sandbox lets them read those folders (wrapBox.ts).
// Antigravity, Cursor and Copilot share theirs but get none; OpenCode reads ~/.claude/skills itself.
import { closeSync, constants, existsSync, fstatSync, mkdirSync, openSync, readdirSync, readSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { dir } from './dir.ts'
import { log, state } from './core.ts'
import { piDir } from './share.ts'
import { skillIndex } from '../shared/skillAudit.ts'

export const LAKI_OWN = new Set(['laki', 'laki-widget', 'laki-orchestrate', 'laki-specs']) // skill.ts' SKILLS: every agent has them already
const SHARE_MAX = 100
// each agent's own skills folders (OpenCode's ~/.claude/skills too: it reads Claude's); skill.ts skillAudit's too
export const homes = (): Record<string, string[]> => {
  const h = homedir()
  return {
    claude: [join(h, '.claude', 'skills')],
    codex: [join(h, '.codex', 'skills'), join(h, '.agents', 'skills')],
    gemini: [join(h, '.gemini', 'config', 'skills')],
    grok: [join(h, '.grok', 'skills')],
    opencode: [join(h, '.config', 'opencode', 'skills'), join(h, '.claude', 'skills')],
    cursor: [join(h, '.cursor', 'skills')],
    copilot: [join(h, '.copilot', 'skills')],
    pi: [join(piDir({ ...process.env, ...state.settings?.env }), 'skills'), join(h, '.agents', 'skills')],
  }
}
export const skillsIn = (d: string) => {
  try {
    return readdirSync(d).filter(n => /^[\w.-]{1,80}$/.test(n) && !n.startsWith('.') && existsSync(join(d, n, 'SKILL.md')))
  } catch {
    return []
  }
}
// the skills the other agents have that this one doesn't: name and folder (the first of a name wins), Laki's own left out
export function sharedFor(agent: string): { name: string; path: string }[] {
  const all = homes()
  const mine = new Set((all[agent] ?? []).flatMap(skillsIn))
  const own = new Set(all[agent] ?? [])
  const out = new Map<string, string>()
  for (const d of [...new Set(Object.values(all).flat())]) {
    if (own.has(d)) continue
    for (const n of skillsIn(d)) if (!mine.has(n) && !LAKI_OWN.has(n) && !out.has(n) && out.size < SHARE_MAX) out.set(n, join(d, n))
  }
  return [...out].map(([name, path]) => ({ name, path }))
}
export const shareOn = () => state.settings?.shareSkills === true
// codex's and grok's: the shared ones' index (skillIndex: each SKILL.md's front matter, its first 64 KB read, by its real
// path: what the wrapper lets it read); one gone or unreadable meanwhile: left out
export function sharedIndex(agent: string): string {
  const head = (f: string) => {
    const fd = openSync(f, constants.O_RDONLY | constants.O_NONBLOCK) // a FIFO named SKILL.md never holds the daemon
    try {
      if (!fstatSync(fd).isFile()) throw new Error('not a file')
      const buf = Buffer.alloc(64 << 10)
      return buf.subarray(0, readSync(fd, buf, 0, buf.length, 0)).toString('utf8')
    } finally {
      closeSync(fd)
    }
  }
  return skillIndex(sharedFor(agent).flatMap(s => {
    try {
      const f = realpathSync(join(s.path, 'SKILL.md'))
      return [{ name: s.name, path: f, text: head(f) }]
    } catch {
      return []
    }
  }))
}
// claude's: the plugin folder, its skills/ links made again for this start (a skill added or gone since); none to give:
// undefined (no --plugin-dir)
export function claudeShared(): string | undefined {
  const list = shareOn() ? sharedFor('claude') : []
  const at = join(dir, 'shared-skills')
  try {
    rmSync(join(at, 'skills'), { recursive: true, force: true }) // links only: rm never follows them
    if (!list.length) return
    mkdirSync(join(at, 'skills'), { recursive: true, mode: 0o700 })
    mkdirSync(join(at, '.claude-plugin'), { recursive: true })
    writeFileSync(join(at, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'shared', description: "Your other agents' skills, shared by Laki (Settings › Agents & profiles)", author: { name: 'Laki' } }, null, 2))
    for (const s of list) if (statSync(realpathSync(s.path)).isDirectory()) symlinkSync(s.path, join(at, 'skills', s.name))
    return at
  } catch (e) {
    log(`shared skills: ${(e as Error).message}`)
  }
}
