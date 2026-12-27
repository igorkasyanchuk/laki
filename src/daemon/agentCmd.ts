// An agent's command line (agentCmd) and the files it names (Laki's note, MCP servers, a sandbox's network list), out
// of core.ts as they were (test/docs.test.ts CORE_MAX); core re-exports what other modules import from it. In core's
// cycle: nothing here reads another module's binding as it loads (test/load-order.test.ts).
import { randomUUID } from 'node:crypto'
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, realpathSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, sep } from 'node:path'
import { cursorHook } from '../shared/cursorHook.ts'
import { writeAtomic } from '../shared/conn.ts'
import { claudeMcpConfig, codexMcpArgs, type McpServer, mcpAll, mcpFor, mcpHomed, openCodeMcp, skillsOffArgs } from '../shared/mcp.ts'
import { type Agent, agentOffSaid, agentOn, EFFORTS, isAgent, FAST, SUBAGENTS, subagentsOk, type Net, netList, permArgs, permInArgs, type Tab } from '../shared/types.ts'
import * as agentCliMod from './agentCli.ts'
import { HISTORY_NOTE, historyOn } from './history.ts'
import { claudeFile, cliArgv, cliEnv, codexOwn, gitWrites, LAKI_NOTE, localHooks, memoryParts, memoryRoot, ownArgs, presetOf, PROGRESS_NOTE, projectConfig, rtOf, sandboxed, save, shell, state, wsLog } from './core.ts'
import { PIC_NOTE } from './naming.ts'
import { dir } from './dir.ts'
import { sharedFor } from './mcpShare.ts'
import { claudeShared, sharedFor as skillsShared, sharedIndex, shareOn } from './shareSkills.ts'
import { toolFlag } from './widgets.ts'
import { besideDirs, partNote } from './sparse.ts'
import { wrapCmd, wrapped } from './wrapBox.ts'

// S8: claude tabs started with no tool gate on (their PreToolUse hook doesn't wait for one): once a gate is on, the view
// marks them (ungated) and gateRestart starts the idle ones again, their chats resumed. ponytail: a closed tab's id stays
export const ungated = new Set<string>()

// Laki's note (its own and the project's memory) for an agent with no flag that adds instructions (agy): in front of the
// first message of a new chat, fenced, said to be background rules and not the task. memoryFile: OpenCode's, Pi's and
// Claude Code's (one that takes --append-system-prompt-file: agentCli's claudeNoteFile), a 0600 file of the tab's
// (<data>/<agent>/notes) its config's instructions or the flag name (gone with the tab: tabFilesGone), never on argv
export const memoryFirst = (note: string, text: string) => `Background rules from Laki for this project (context for the whole chat, not a task; the task follows after them):\n\n\`\`\`text\n${note.replace(/\`\`\`/g, "'''")}\n\`\`\`\n\n${text}`
function memoryFile(tab: Tab, note: string) {
  const f = join(dir, tab.preset === 'pi' || tab.preset === 'claude' || tab.preset === 'codex' || tab.preset === 'grok' ? tab.preset : 'opencode', 'notes', `${tab.id.replace(/[^\w.-]/g, '')}.md`)
  mkdirSync(dirname(f), { recursive: true, mode: 0o700 })
  writeAtomic(f, note, 0o600)
  return f
}
// codex's and grok's memory: codex's developer_instructions and grok's --rules go on argv (neither takes a file: core's
// agentCmd), so the user's own text (the project's memory, the profile's system prompt) goes in memoryFile's 0600 file
// and the note on argv names it for the agent to read (the wrapper sandbox reads that one)
export const codexMemory = (tab: Tab, mem: string) =>
  `The user's own instructions for this chat (their memory for this project, newest last, their profile's standing instructions, and the skills shared from their other agents; follow them) are in ${memoryFile(tab, mem)}. Read that file before you start the task.`
// an agent's command line, and its values: a plain word goes in as it is, anything else in the tab's env (LAKI_ARG_n)
// named as "$LAKI_ARG_n", which sh, bash, zsh and fish all expand whole and never read as code (fish reads \' inside
// single quotes as an escape: q's quoting would let a prompt out). ponytail: the values are in the agent's environment
// and its children's
const PLAIN = /^[A-Za-z0-9_@+=:,./-]+$/
// a new chat's first prompt typed in once the agent's ready (its queue: core's deliver), not on its command line where ps
// shows it to every account (settings.promptTyped, off by default: a first-run dialog takes keys before the prompt box).
// claude and codex on this Mac: their hooks say when they're ready
export const promptLater = (tab: Tab, prompt: string | undefined, resume: boolean) => !!prompt && !resume && state.settings?.promptTyped === true && (tab.preset === 'claude' || tab.preset === 'codex')
export function agentCmd(tab: Tab, prompt: string | undefined, resume: boolean, h = localHooks): { cmd: string; env: Record<string, string> } {
  const env: Record<string, string> = {}
  let n = 0
  const arg = (s: string) => (PLAIN.test(s) ? s : ((env[`LAKI_ARG_${n}`] = s), `"$LAKI_ARG_${n++}"`))
  const pr = presetOf(tab)
  const ag = pr?.agent ?? tab.preset
  if (isAgent(ag) && !agentOn(state.settings, ag)) throw new Error(agentOffSaid(ag)) // never started: a new tab, a resume, a workflow's
  const again = resume && tab.resumeId // its chat, again
  let argv: string[]
  let ask = prompt && !resume ? [prompt] : [] // how the first prompt goes in: last, or after a flag
  // what it's told at the start: Laki (its preset's switch) and progress; a host has no laki CLI
  // and its profile's own system prompt (pr.system), on a host too: the user's own text, nothing of this Mac's
  const mem = h === localHooks && pr?.laki !== false ? (w => (p => memoryParts(p, p && memoryRoot(p, w)))(state.projects.find(p => p.id === w?.project)))(state.workspaces.find(w => w.id === tab.workspace)) : undefined
  const sys = pr?.system?.trim() && `The user's standing instructions for this profile (${pr.name}):\n${pr.system.trim()}`
  // codex and grok take their note on argv only (codexMemory): the user's memory and system prompt go in a 0600 file the
  // note names (a host's: its system prompt on argv, the host's ps)
  const cxFile = (tab.preset === 'codex' || tab.preset === 'grok') && h === localHooks
  const mine = cxFile ? [mem?.mem, sys, shareOn() && sharedIndex(tab.preset!)].filter(Boolean).join('\n\n') : mem?.mem // #5: Share my skills' index (shareSkills.ts)
  const memAt = mine && cxFile ? codexMemory(tab, mine) : mine
  const at = h === localHooks && (w => w && partNote(w))(state.workspaces.find(w => w.id === tab.workspace)) // F6: it starts in a folder of the worktree
  // #7: started from pictures and a few words: its name is a stand-in, the agent names it from what they show
  const pic = h === localHooks && pr?.laki !== false && state.workspaces.find(w => w.id === tab.workspace)?.picName && PIC_NOTE
  const told = [...(h === localHooks ? [pr?.laki !== false && LAKI_NOTE(), pr?.laki !== false && historyOn(state.workspaces.find(w => w.id === tab.workspace)?.project) && HISTORY_NOTE, pic, at, memAt, mem?.how, state.settings?.progress && PROGRESS_NOTE()] : []), !cxFile && sys].filter(Boolean).join('\n\n')
  // its permission mode and fast mode: the tab's (the new-workspace page's; '' and false: none over the profile's), else
  // its profile's; no mode when the profile's flags set one, or your shell's alias for it (this Mac's: ownArgs)
  const perm = permInArgs(tab.preset, h === localHooks ? ownArgs(tab.preset, pr?.args) : pr?.args) ? undefined : (tab.perm ?? pr?.perm)
  const fast = !!FAST[tab.preset as Agent] && !!(tab.fast ?? pr?.fast)
  // its sandbox: the tab's, else its profile's; none when bypass permissions turns it off (refused where it's set). The
  // git folders git commit writes in writable too (gitWrites: a worktree's live in the main repo's .git)
  const sandbox = sandboxed(tab)
  const gitDirs = sandbox && h === localHooks ? gitWrites(state.workspaces.find(w => w.id === tab.workspace)?.path, tab.preset === 'codex') : [] // ponytail: a host's aren't added (git commit there is refused in the sandbox)
  const beside = h === localHooks ? (w => (w ? besideDirs(w, sandbox) : []))(state.workspaces.find(w => w.id === tab.workspace)) : [] // F6: it starts in a folder of the worktree: the rest of it
  // the project's MCP servers on for this profile (shared/mcp.ts): by flags as it starts; a host's tab none (the file is
  // this Mac's). claude's in a 0600 file; codex's by -c, an env's values in its own environment (codexMcpArgs)
  const mcp = h === localHooks ? sharedFor(mcpOf(tab), tab.id) : [] // #6: every project's, then its own; #5: a shared one as its URL on the daemon (mcpShare.ts)
  if (tab.preset === 'claude') {
    const gated = existsSync(toolFlag())
    gated ? ungated.delete(tab.id) : ungated.add(tab.id) // S8: a gate turned on later doesn't reach it until it starts again
    argv = ['claude', ...skillsOffArgs('claude', state.workspaces.find(w => w.id === tab.workspace)?.skillsOff), ...[...gitDirs, ...beside].flatMap(d => ['--add-dir', d]), '--settings', (sandbox && h === localHooks && netFile(tab, pr?.net, claudeFile({ fast, gated, sandbox }))) || join(h.dir, claudeFile({ fast, gated, sandbox })), ...(h === localHooks ? ['--plugin-dir', join(dir, 'claude-plugin'), ...(s => (s ? ['--plugin-dir', s] : []))(claudeShared())] : [])] // /laki:new; --add-dir first: it takes every word after it up to a flag (the prompt too)
    if (again) argv.push('--resume', again)
    else if (tab.forkOf && !tab.resumeId) argv.push('--resume', tab.forkOf, '--fork-session')
    if (told && !pr?.args?.includes('--append-system-prompt')) argv.push(...(h === localHooks && agentCliMod.claudeNoteFile() ? ['--append-system-prompt-file', memoryFile(tab, told)] : ['--append-system-prompt', told])) // a preset's own wins; in a file when it takes one (ps shows argv), a host's as text
    // #6: Only Laki's MCP servers: none of claude's own config's, Laki's own tools kept (in the same file: the wrapper
    // sandbox reads that one only, and it goes with the tab)
    const only = !!pr?.mcpOnly && h === localHooks
    const own = only && !mcp.some(s => s.name === 'laki') ? [...mcp, lakiMcp()] : mcp
    if (own.length) argv.push('--mcp-config', mcpFile(tab, own)) // one more: a profile's own --mcp-config stays
    if (only) argv.push('--strict-mcp-config')
  } else if (tab.preset === 'codex') {
    argv = again ? ['codex', 'resume', again] : ['codex']
    // notify runs when a turn ends; a JSON string array is a TOML one too. ~/.codex stays untouched.
    argv.push('-c', 'notify=' + JSON.stringify([...h.argv, 'hook', 'done']))
    if (!sandbox) argv.push(...beside.flatMap(d => ['--add-dir', d]))
    // ponytail: Laki's note goes on argv, which ps shows to every account (SECURITY.md); the user's memory and system
    // prompt don't (codexMemory). codex 0.171 has no env var or per-run file for developer_instructions: -p reads
    // $CODEX_HOME/<name>.config.toml (~/.codex, never written), model_instructions_file replaces its own prompt. Move
    // the note too once codex takes a file of ours
    if (told && !pr?.args?.includes('developer_instructions') && !codexOwn()) argv.push('-c', 'developer_instructions=' + JSON.stringify(told)) // a JSON string is a TOML one
    if (pr?.ctx && !pr.args?.includes('model_context_window')) argv.push('-c', `model_context_window=${pr.ctx}`) // C17: a local model's context, the profile's
    const m = codexMcpArgs(mcp)
    argv.push(...m.args, ...skillsOffArgs('codex', state.workspaces.find(w => w.id === tab.workspace)?.skillsOff))
    Object.assign(env, m.env) // the servers' values: codex's environment, never its argv
    // settings.codexCompact: a full chat summed up beside the turn, not in its way. Only for a codex that lists it (an
    // unknown key stops codex), so not on a host, whose codex Laki hasn't asked; codex calls it under development and
    // says so at every start, so that line is turned off with it. The user's own word on it in the profile's flags wins
    if (state.settings?.codexCompact !== false && h === localHooks && !pr?.args?.includes('async_compaction') && agentCliMod.codexFeature('async_compaction')) argv.push(...(agentCliMod.codexFlag('enable') ? ['--enable', 'async_compaction'] : ['-c', 'features.async_compaction=true']), '-c', 'suppress_unstable_features_warning=true') // A86: --enable where it has it; the warning's switch has no flag
  } else if (tab.preset === 'gemini') {
    // Antigravity CLI (agy, Gemini CLI's successor; the agent's id stays gemini): its chat by the id it printed as it
    // exited (agyResume), else its folder's latest (-c: the workspace's worktree is its own). No hooks: it reads them
    // only from ~/.gemini/config or the repo's .agents, files Laki doesn't write; it says what it's doing over OSC 7501
    // ponytail: -c only for the workspace's one agy tab (two would both open the latest); a chat changed after the
    // exit line was read (agy's /resume) is resumed as the old one
    const solo = !state.tabs.some(t => t.id !== tab.id && t.workspace === tab.workspace && t.preset === 'gemini')
    argv = again ? ['agy', `--conversation=${again}`] : resume && solo ? ['agy', '-c'] : ['agy']
    // no flag or setting of its own adds instructions: a new chat's first message carries Laki's note (memoryFirst),
    // fenced; the prompt it starts with, else the first one Laki types into it. A resumed chat had it already
    if (told && !resume) ask.length ? (ask = [memoryFirst(told, ask[0])]) : (rtOf(tab.id).noteDue = told)
    if (ask.length) ask = ['-i', ...ask] // -p would answer it and exit
  } else if (tab.preset === 'grok') {
    // grok takes the id of a new chat, so the tab knows its chat from the start
    if (!again) (tab.resumeId = randomUUID()), save()
    argv = ['grok', again ? '--resume' : '--session-id', tab.resumeId!]
    if (told && !pr?.args?.includes('--rules')) argv.push('--rules', told) // "extra rules to append to the system prompt": each start (not in the chat, so a resume needs them again)
  } else if (tab.preset === 'opencode') {
    argv = again ? ['opencode', '--session', again] : ['opencode']
    if (ask.length) ask = ['--prompt', ...ask] // its positional is a folder
  } else if (tab.preset === 'cursor') {
    // cursor-agent (Cursor's CLI): Laki's plugin (<h.dir>/cursor-plugin, --plugin-dir: its hooks say a chat's id and
    // each turn's start and end; ~/.cursor is never written), --trust (the worktree is Laki's own: no question about
    // trusting it), its chat by the id its sessionStart hook said (--resume). No flag adds instructions: a new chat's
    // first message carries Laki's note (memoryFirst), as agy's. Never -w: the workspace is the worktree already
    if (h === localHooks && agentCliMod.cursorTooOld()) throw new Error('cursor-agent is too old for Laki (no --plugin-dir): update it with cursor-agent update')
    argv = ['cursor-agent', '--trust', '--plugin-dir', join(h.dir, 'cursor-plugin'), ...(again ? ['--resume', again] : [])]
    if (told && !resume) ask.length ? (ask = [memoryFirst(told, ask[0])]) : (rtOf(tab.id).noteDue = told)
    if (ask[0]?.startsWith('-')) ask = [` ${ask[0]}`] // its prompt is its last word: one that starts with - would be a flag
  } else if (tab.preset === 'pi') {
    // Pi (pi-coding-agent): no hooks or ACP of its own; Laki's extension (<data>/pi/laki.js, -e) reports its turns to laki
    // hook. Its chat by the session id the extension said (--session); Laki's note by --append-system-prompt (a 0600 file
    // of the tab's on this Mac: not on argv; a host's: the profile's own text); Laki's skills by --skill (skill.ts
    // piSkills: in Laki's data folder). ~/.pi is never written: flags only. No permission prompts, no MCP
    argv = ['pi', '-e', join(h.dir, 'pi', 'laki.js'), ...(again ? ['--session', again] : [])]
    if (told && !pr?.args?.includes('--append-system-prompt')) argv.push('--append-system-prompt', h === localHooks ? memoryFile(tab, told) : told)
    if (h === localHooks) for (const k of (() => { try { return readdirSync(join(dir, 'pi', 'skills')).sort() } catch { return [] } })()) argv.push('--skill', join(dir, 'pi', 'skills', k))
    if (h === localHooks && shareOn()) for (const s of skillsShared('pi')) argv.push('--skill', s.path) // #5: your other agents' (shareSkills.ts)
    if (ask[0]?.startsWith('-')) ask = [` ${ask[0]}`] // its prompt is its last word, and a word that starts with - is a flag to it (no --)
  } else {
    return { cmd: (pr?.agent === 'command' && pr.cmd?.trim()) || tab.cmd || 'true', env }
  }
  // the tab's model and effort (only claude and codex take one: EFFORTS), after the preset's args: picked for this
  // workspace, they win over a preset's own
  // a profile's model and effort when the workspace picked none
  const model = tab.turnOnly?.flags?.model || tab.model || pr?.model?.trim() // turnOnly: R144, this turn's
  const effort = tab.turnOnly?.flags?.effort || tab.effort || (EFFORTS[tab.preset as Agent]?.includes(pr?.effort ?? '') ? pr!.effort : undefined)
  // opencode's model goes in its inline config: some versions' TUI refuses -m ("Unrecognized flag"), every one reads
  // OPENCODE_CONFIG_CONTENT, over the one the tab's env has (its profile's, else its project's, else Settings')
  // its instructions too: Laki's note in a 0600 file of the tab's (<data>/opencode/notes), named in the config's
  // instructions with a preset's own (OpenCode reads them as rules, every start)
  const ocNote = tab.preset === 'opencode' && told && h === localHooks ? memoryFile(tab, told) : undefined
  if ((model || ocNote || mcp.length) && tab.preset === 'opencode') {
    let own: unknown = {}
    try {
      const ws = state.workspaces.find(w => w.id === tab.workspace)
      own = JSON.parse(pr?.env?.OPENCODE_CONFIG_CONTENT ?? (ws && projectConfig(ws).env?.OPENCODE_CONFIG_CONTENT) ?? state.settings?.env?.OPENCODE_CONFIG_CONTENT ?? '{}') // the tab's env's (tabEnv's order): this one replaces it
    } catch {}
    const o = (own && typeof own === 'object' && !Array.isArray(own) ? own : {}) as Record<string, unknown>
    const ownMcp = o.mcp && typeof o.mcp === 'object' && !Array.isArray(o.mcp) ? o.mcp : {}
    env.OPENCODE_CONFIG_CONTENT = JSON.stringify({ ...o, ...(model && { model }), ...(ocNote && { instructions: [...(Array.isArray(o.instructions) ? o.instructions : []), ocNote] }), ...(mcp.length && { mcp: { ...ownMcp, ...openCodeMcp(mcp) } }) }) // #6: its MCP servers too (env: its environment, never argv)
  }
  const noModes = tab.preset === 'grok' && !!perm && h === localHooks && !agentCliMod.grokModes()
  if (noModes) wsLog({ id: tab.workspace }, `${tab.name}: this grok has no --permission-mode: started without ${perm} (update it: grok update)`)
  const flags = [...(model && tab.preset !== 'opencode' ? [tab.preset === 'claude' || tab.preset === 'gemini' || tab.preset === 'pi' || tab.preset === 'cursor' ? '--model' : '-m', model] : []), ...(effort ? (tab.preset === 'claude' || tab.preset === 'gemini' ? ['--effort', effort] : tab.preset === 'pi' ? ['--thinking', effort] : ['-c', `model_reasoning_effort=${JSON.stringify(effort)}`]) : []), ...(noModes ? [] : permArgs(tab.preset, perm)), ...(fast && tab.preset === 'codex' ? ['-c', 'service_tier="fast"'] : []), ...(sandbox && tab.preset === 'codex' ? codexBox(perm, pr?.args, [...gitDirs, ...beside], pr?.net) : [])] // claude's fast and sandbox: its settings file
  // the most subagents at once: the tab's, its profile's, else Settings'; claude's in its env (a profile's own env var of
  // that name wins over Settings'), codex's a key (its flags' own stay last). Neither says: the CLI's own limit
  const own = (tab.preset === 'claude' && pr?.env?.CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS) || (tab.preset === 'codex' && /\bmax_(concurrent_)?threads/.test(pr?.args ?? ''))
  const subs = SUBAGENTS[tab.preset as Agent] ? (tab.subagents ?? pr?.subagents ?? (own ? undefined : state.settings?.subagents?.[tab.preset as 'claude' | 'codex'])) : undefined
  if (subagentsOk(subs)) tab.preset === 'claude' ? (env.CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS = String(subs)) : flags.push('-c', `agents.max_threads=${subs}`)
  // a preset's args go in as written (a shell runs the line), before the prompt
  const line = [argv.map(arg).join(' '), pr?.args?.trim(), flags.map(arg).join(' '), ask.map(arg).join(' ')].filter(Boolean).join(' ')
  // S12: the values emptied for the agent itself (sh, bash, zsh: an assignment before a command takes effect after its
  // words are expanded, and an alias still expands): its children don't inherit its prompt and note. fish sets an
  // assignment first (its args would be empty): each value goes to a local that isn't exported and the global is
  // erased, so the line still expands it and an alias or function of fish's still runs. ponytail: a host's shell is unknown: it keeps them
  const keys = Object.keys(env).filter(k => k.startsWith('LAKI_ARG_'))
  const fish = /(^|\/)fish$/.test(shell) && !wrapped(tab) // the wrapper's line runs in sh
  const clear = h !== localHooks || !n ? '' : fish ? keys.map(k => `set -lu ${k} "$${k}"; set -eg ${k}; `).join('') : `${keys.map(k => `${k}=`).join(' ')} `
  if (h === localHooks && wrapped(tab)) return wrapCmd(tab, `${clear}${line}`, env)
  return { cmd: `${clear}${line}`, env }
}

// codex's sandbox: workspace-write, unless its mode or its profile's flags pick a sandbox already (read-only is
// stricter; an approval flag alone picks none); its network on, so laki (the daemon on 127.0.0.1), npm and git push
// work; the git folders git commit writes in writable
function codexBox(perm: string | undefined, args: string | undefined, roots: string[], net?: Net) {
  const own = /(^|\s)(-s|--sandbox|--full-auto)(?=[\s=]|$)|\bsandbox_mode\s*=/.test(args ?? '') || perm === 'plan' || perm === 'acceptEdits'
  return [...(own ? [] : ['-s', 'workspace-write']), '-c', `sandbox_workspace_write.network_access=${net !== 'off'}`, ...(!roots.length ? [] : agentCliMod.codexFlag('add-dir') ? roots.flatMap(r => ['--add-dir', r]) : ['-c', `sandbox_workspace_write.writable_roots=${JSON.stringify(roots)}`])] // A86: --add-dir (writable under workspace-write, checked on 0.179); an older codex: the key (a JSON array is TOML's too)
}

// a sandboxed claude whose profile's network is its list (net: list): its settings file (the variant writeHooks wrote) with
// sandbox.network.allowedDomains, netList's for its project, as <data>/net/<tab>.json (0600, written at each start; the
// data folder is out of its sandbox's reach). Anything else: none (the variant as it is). ponytail: this Mac's tabs only
// S13: a claude tab's project MCP servers (their env too) in a 0600 file of its own, the path in argv
// Laki's own MCP server (skill.ts' mcpArgv, which core can't import): a profile with Only Laki's MCP servers keeps it (#6)
// #6: a tab's MCP servers: every project's, then its project's own, those on for its profile
export const mcpOf = (tab: Tab) => (w => mcpFor(mcpAll(state.settings?.mcp, state.projects.find(p => p.id === w?.project)?.config?.mcp), tab.profile ?? tab.preset ?? '', w?.mcp).map(s => mcpHomed(s, homedir())))(state.workspaces.find(w => w.id === tab.workspace))
const lakiMcp = (): McpServer => ({ name: 'laki', command: '/usr/bin/env', args: [...cliEnv, `LAKI_HOME=${dir}`, ...cliArgv, 'mcp'] })
function mcpFile(tab: Tab, list: McpServer[]): string {
  const file = join(dir, 'mcp', `${tab.id}.json`)
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  writeFileSync(file, JSON.stringify(claudeMcpConfig(list), null, 2), { mode: 0o600 })
  return file
}
function netFile(tab: Tab, net: Net | undefined, variant: string): string | undefined {
  if (net !== 'list') return
  const ws = state.workspaces.find(w => w.id === tab.workspace)
  const proj = state.projects.find(p => p.id === ws?.project)
  const s = JSON.parse(readFileSync(join(localHooks.dir, variant), 'utf8'))
  const hosts = netList(f => !!ws && existsSync(join(ws.path, f)), tab.preset ?? '', proj?.netAllow)
  s.sandbox = { ...s.sandbox, network: { ...s.sandbox?.network, allowedDomains: [...new Set(hosts.map(h => h.replace(/:\d+$/, '')))] } } // F41: claude's own sandbox takes names: a host:port is its host there
  const file = join(dir, 'net', `${tab.id}.json`)
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  writeFileSync(file, JSON.stringify(s, null, 2), { mode: 0o600 })
  return file
}

// Cursor's hooks (`laki hook cursor`: core.ts hookFiles' plugin) as Laki's states (shared/cursorHook.ts, core.ts hook),
// a turn's end with its transcript's tail: only a .jsonl in cursor-agent's own folder (~/.cursor/projects, by its real
// path: the payload names it, and its words go on to the window and the phone), its last 256 KB
const TAIL = 256 << 10
function cursorTail(path: unknown): string {
  if (typeof path !== 'string' || !path.endsWith('.jsonl')) return ''
  try {
    const root = realpathSync(join(homedir(), '.cursor', 'projects')) + sep
    const real = realpathSync(path)
    if (!real.startsWith(root)) return ''
    const fd = openSync(real, 'r')
    try {
      const size = fstatSync(fd).size
      const buf = Buffer.alloc(Math.min(size, TAIL))
      readSync(fd, buf, 0, buf.length, size - buf.length)
      return buf.toString('utf8')
    } finally {
      closeSync(fd)
    }
  } catch {
    return '' // none yet (its first stop may come before the file), or gone
  }
}
let shellSaid: { call: string; out: string } | undefined // the last one's. ponytail: two tabs' commands ending at once: one's error is Cursor's own words
export function cursorHookOf<T extends { state: string; payload?: unknown }>(q: T): T {
  if (q.state !== 'cursor') return q
  const p = (q.payload && typeof q.payload === 'object' && !Array.isArray(q.payload) ? q.payload : {}) as Record<string, unknown>
  // F52: a command's output comes a hook before whether it failed: kept till then, by its call
  const call = typeof p.tool_use_id === 'string' ? p.tool_use_id : ''
  if (p.hook_event_name === 'afterShellExecution') shellSaid = { call, out: String(p.output ?? '').slice(0, 2000) }
  const shell = p.hook_event_name === 'postToolUseFailure' && call && shellSaid?.call === call ? shellSaid.out : ''
  return { ...q, ...cursorHook(p, p.hook_event_name === 'stop' ? cursorTail(p.transcript_path) : '', shell) }
}
