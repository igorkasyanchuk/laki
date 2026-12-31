// laki:// links (macOS opens the app with them): a workspace or tab, the new-workspace page filled in, Scheduled
// tasks, the board, achievements, the AI page, Usage, My Desk, the UI kit and its icons, the extension starters, Settings, Help,
// About and Get started (the app menu's). They select and fill in, never start anything: a link from anywhere can't run an agent.
import type { Block, Inline } from '../../shared/markdown'
// a bot's tabs, by the words over them (U157): what a link says; the chat is no tab in a place (text.ts botsPlace)
export type BotTab = 'chat' | 'tasks' | 'work' | 'acts' | 'arts' | 'memory' | 'term' | 'settings' | 'vault' /* A341: Settings, at its Vault */
const BOT_TAB: Record<string, BotTab> = { tasks: 'tasks', workspaces: 'work', activity: 'acts', artifacts: 'arts', memory: 'memory', terminal: 'term', settings: 'settings', vault: 'vault' }
const botTabOf = (word?: string) => (word && Object.hasOwn(BOT_TAB, word.toLowerCase()) ? BOT_TAB[word.toLowerCase()] : undefined)
export type Link =
  | { to: 'ws'; ws: string; tab?: string; file?: string; line?: number } // laki://ws/<id>/file?path=…&line=…: that file beside its tabs
  | { to: 'new'; project?: string; prompt?: string; name?: string; fromLink?: true } // never a preset (L12): the agent and its mode are yours to pick; fromLink (C9): its prompt is a link's, blank runs collapsed (the page holds Start till it's read)
  | { to: 'schedules'; project?: string; edit?: string }
  | { to: 'settings'; section?: string; spot?: string } // spot: a group's title, lit (the app menu's Check for Updates…)
  | { to: 'extension'; id: string; inspect?: boolean } // laki://settings/widgets/<id>[/inspect]: its page, or its inspector
  | { to: 'studio'; id: string } // laki://settings/widgets/new, laki://settings/widgets/<id>/studio: its page with Laki AI's chat ('': a new one)
  | { to: 'help' }
  | { to: 'board' }
  | { to: 'watch' }
  | { to: 'achievements' }
  | { to: 'ai' }
  | { to: 'bots'; id?: string; thread?: string; tab?: BotTab } // laki://bots[/<id>[?thread=|?tab=activity]]: Bots, on that bot's chat, a side thread of it or another tab (Labs)
  | { to: 'about' }
  | { to: 'onboard' }
  | { to: 'desk' }
  | { to: 'uikit'; icons?: boolean; can?: boolean } // laki://uikit[/icons|/can]: the UI kit's page, its icon gallery, or What it can do
  | { to: 'glance' } // laki://glance (F283)
  | { to: 'toolbar' } // laki://toolbar: Customize toolbar (View › Customize Toolbar…)
  | { to: 'flows' } | { to: 'notes' } // laki://workflows, laki://notes: those pages (U182: the menu bar's Go)
  | { to: 'usage'; range?: 'today' } // laki://usage: the Usage page (the menu bar Inbox's Today line); ?range=today: its Today (U90)
  | { to: 'workflows'; id: string; source: 'yours' | 'project'; project?: string; run?: boolean; open?: string } // laki://workflows/<id>?source=yours|project[&project=<id>][&run=1]: Workflows on it, its Run sheet with run (the talk pill's Run <workflow>); &open=<run id>: that run's page (a card's Open its run)
  | { to: 'starters' } // laki://starters: the starter picker (New extension from a starter…); a pick makes one
  | { to: 'specs'; project: string; kind: 'spec' | 'brainstorm'; slug: string } // laki://specs/<project>/<kind>/<slug>: the Specs page on it (U25)

// C9: runs of blank lines in a link's prompt as one (a long gap hides what comes after it)
export const blankRuns = (s: string) => s.replace(/\r\n?/g, '\n').replace(/\n[ \t]*\n(?:[ \t]*\n)+/g, '\n\n')
const decode = (s: string) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

export function parseLink(url: string): Link | null {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  if (u.protocol !== 'laki:') return null
  const q = (k: string) => u.searchParams.get(k) || undefined
  const parts = u.pathname.split('/').filter(Boolean).map(decode)
  const arg = parts[0] // laki://ws/<id>
  switch (u.host.toLowerCase()) {
    case 'ws':
      if (parts[1] === 'file') return arg && q('path') ? { to: 'ws', ws: arg, file: q('path'), ...(Number(q('line')) >= 1 && { line: Math.floor(Number(q('line'))) }) } : null
      return arg ? { to: 'ws', ws: arg, tab: q('tab') } : null
    case 'new':
      return (prompt => ({ to: 'new', project: q('project'), prompt, name: q('name'), ...(prompt && { fromLink: true as const }) }))(q('prompt') && blankRuns(q('prompt')!))
    case 'schedules':
      return { to: 'schedules', project: arg ?? q('project'), ...(q('edit') && { edit: q('edit') }) } // edit: on that task's form
    case 'settings':
      if (arg === 'widgets' && parts[1] === 'new' && !parts[2]) return { to: 'studio', id: '' }
      if (arg === 'widgets' && parts[1] && parts[2] === 'studio') return { to: 'studio', id: parts[1] }
      if (arg === 'widgets' && parts[1]) return { to: 'extension', id: parts[1], ...(parts[2] === 'inspect' && { inspect: true }) }
      return { to: 'settings', section: arg ?? q('section'), ...(q('spot') && { spot: q('spot') }) }
    case 'help':
      return { to: 'help' }
    case 'board':
      return { to: 'board' }
    case 'watch':
      return { to: 'watch' }
    case 'achievements':
      return { to: 'achievements' }
    case 'ai':
      return { to: 'ai' }
    case 'bots':
      return { to: 'bots', ...(arg && { id: arg }), ...(arg && q('thread') && { thread: q('thread') }), ...(t => arg && t && { tab: t })(botTabOf(q('tab'))) }
    case 'about':
      return { to: 'about' }
    case 'onboard':
      return { to: 'onboard' }
    case 'desk':
      return { to: 'desk' }
    case 'glance':
      return { to: 'glance' }
    case 'uikit':
      return { to: 'uikit', ...(arg === 'icons' && { icons: true }), ...(arg === 'can' && { can: true }) }
    case 'starters':
      return { to: 'starters' }
    case 'toolbar':
      return { to: 'toolbar' }
    case 'usage':
      return { to: 'usage', ...(q('range') === 'today' && { range: 'today' as const }) }
    case 'specs':
      return arg && (parts[1] === 'spec' || parts[1] === 'brainstorm') && parts[2] && !parts[3] ? { to: 'specs', project: arg, kind: parts[1], slug: parts[2] } : null
    case 'notes':
      return { to: 'notes' }
    case 'workflows':
      return arg ? { to: 'workflows', id: arg, source: q('source') === 'project' ? 'project' : 'yours', ...(q('project') && { project: q('project') }), ...(q('run') === '1' && { run: true }), ...(/^[\w-]{1,80}$/.test(q('open') ?? '') && { open: q('open')! }) } : { to: 'flows' }
  }
  return null
}

// an AI answer's workspaces in bold, as links: **name** → [**name**](laki://ws/<id>), not in a link or code it has
// already. linkWorkspaces(wss) makes the function once (one pattern, the longest names first); it's run per answer
export function linkWorkspaces(wss: { id: string; name: string }[]) {
  const ids = new Map(wss.map(w => [w.name, w.id]))
  if (!ids.size) return (text: string) => text
  const names = [...ids.keys()].sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const bold = new RegExp(`\\*\\*(${names.join('|')})\\*\\*`, 'g')
  // the parts between links ([…](…)) and code (`…`, ```…```): only those
  return (text: string) =>
    text
      .split(/(```[\s\S]*?```|`[^`\n]*`|\[[^\]\n]*\]\([^)\n]*\))/)
      .map((part, i) => (i % 2 ? part : part.replace(bold, (m, n: string) => `[${m}](${wsLink(ids.get(n)!)})`)))
      .join('')
}

export const specLink = (p: { project: string; kind: string; slug: string }) => `laki://specs/${[p.project, p.kind, p.slug].map(encodeURIComponent).join('/')}`
export const wsLink = (ws: string, tab?: string) => `laki://ws/${encodeURIComponent(ws)}${tab ? `?tab=${encodeURIComponent(tab)}` : ''}`

// U355: where a chat's shell block runs: the nearest laki://ws link before it in the same message (its words link, or the
// address as it is), never a file's. None: it isn't in the map
export type RunTo = { ws: string; tab?: string }
export function runTargets(tree: Block[]): Map<Block, RunTo> {
  const out = new Map<Block, RunTo>()
  let to: RunTo | undefined
  const inl = (xs: Inline[]): void =>
    xs.forEach(x => {
      if (typeof x === 'string' || !('kids' in x)) return
      const l = x.t === 'a' ? parseLink(x.href) : null
      if (l?.to === 'ws' && !l.file) to = { ws: l.ws, ...(l.tab && { tab: l.tab }) }
      inl(x.kids)
    })
  const walk = (bs: Block[]): void =>
    bs.forEach(b => {
      if (b.t === 'code') to && out.set(b, to)
      else if (b.t === 'h' || b.t === 'p') inl(b.inl)
      else if (b.t === 'quote') walk(b.blocks)
      else if (b.t === 'details') inl(b.summary), walk(b.blocks)
      else if (b.t === 'list') b.items.forEach(i => walk(i.blocks))
      else if (b.t === 'table') [b.head, ...b.rows].forEach(r => r.forEach(inl))
    })
  walk(tree)
  return out
}
// the terminal it types into: the tab the message names while it's a shell at its prompt, else with same (⌥-click) the
// workspace's last such one; none: a new one there. ws: the one meant (the link's, or the one open), gone: nowhere
export function runWhere<T extends { id: string; workspace: string; kind: string; status: string; runs?: unknown }>(ws: { id: string; archived?: boolean } | undefined, tabs: T[], tab?: string, same?: boolean): { gone: true } | { ws: string; tab?: T } {
  if (!ws || ws.archived) return { gone: true }
  const free = tabs.filter(t => t.workspace === ws.id && t.kind === 'shell' && t.status === 'idle' && !t.runs)
  const into = free.find(t => t.id === tab) ?? (same ? free.at(-1) : undefined)
  return { ws: ws.id, ...(into && { tab: into }) }
}
