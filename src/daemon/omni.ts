// Search everywhere (⌥⌘F: All, Chats, Specs & Notes, Diffs): the chats (meters.ts chatSearch), Notes, Specs &
// Brainstorms (their README.md) and each live worktree's diff against its base (a file's path, or a line it adds or
// takes out), at most OMNI_EACH of each, the whole within OMNI_MS (what isn't back by then is left out, said as more).
// Recording mode: no Private project's or workspace's anything (chatSearch's own rule). The user's alone (gates.ts)
// ponytail: a diff's untracked files aren't searched (git diff leaves them out); Changes shows them
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type OmniHit, type OmniKind, specsOn, type Workspace } from '../shared/types.ts'
import { git, state } from './core.ts'
import { chatSearch } from './meters.ts'
import { noteList } from './notes.ts'
import { planList } from './plans.ts'

export const OMNI_KINDS: OmniKind[] = ['chat', 'note', 'spec', 'diff']
export const OMNI_EACH = 20
export const OMNI_MS = 200
const DIFF_WS = 12 // the live worktrees searched, the newest first

const hidden = (w: Workspace) => !!state.settings?.recording && (!!w.private || !!state.projects.find(p => p.id === w.project)?.private)
const snip = (text: string, q: string) => {
  const at = text.toLowerCase().indexOf(q)
  return (at > 60 ? `…${text.slice(at - 40)}` : text).replace(/\s+/g, ' ').trim().slice(0, 200)
}

// a diff (git diff -U0) to its hits: a path that has q, a changed line that has it (its line in the new file)
export function diffHits(ws: string, text: string, q: string, max = 5): Extract<OmniHit, { kind: 'diff' }>[] {
  const out: Extract<OmniHit, { kind: 'diff' }>[] = []
  let path = ''
  let line = 0
  let head = true // a file's header (diff --git … to its first @@): its --- and +++ are paths, never lines
  for (const l of text.split('\n')) {
    if (out.length >= max) break
    if (l.startsWith('diff --git ')) head = true
    else if (head && l.startsWith('--- ')) path = l.replace(/^--- (a\/)?/, '') // a deleted file's (+++ /dev/null)
    else if (head && l.startsWith('+++ ')) {
      path = (p => (p === '/dev/null' ? path : p))(l.replace(/^\+\+\+ (b\/)?/, ''))
      if (path !== '/dev/null' && path.toLowerCase().includes(q)) out.push({ kind: 'diff', ws, path, text: '' })
    } else if (l.startsWith('@@')) (head = false), (line = Number(/\+(\d+)/.exec(l)?.[1] ?? 0))
    else if (!head && (l.startsWith('+') || l.startsWith('-')) && path && path !== '/dev/null') {
      if (l.slice(1).toLowerCase().includes(q)) out.push({ kind: 'diff', ws, path, text: snip(l.slice(1), q), ...(l[0] === '+' && { line }), ...(l[0] === '-' && { gone: true }) })
      if (l[0] === '+') line++
    }
  }
  return out
}

export async function omniSearch(p: { q?: unknown; kinds?: unknown }): Promise<{ hits: OmniHit[]; more?: OmniKind[] }> {
  const q = String(p?.q ?? '').replace(/\s+/g, ' ').trim().toLowerCase()
  if (!q) throw new Error('search for what?')
  const kinds = new Set(Array.isArray(p.kinds) ? OMNI_KINDS.filter(k => (p.kinds as unknown[]).includes(k)) : OMNI_KINDS)
  const end = Date.now() + OMNI_MS
  const more = new Set<OmniKind>()
  const late = <T>(kind: OmniKind, go: Promise<T[]>) =>
    Promise.race([go.catch(() => [] as T[]), new Promise<T[]>(ok => setTimeout(() => (more.add(kind), ok([])), Math.max(0, end - Date.now())))])
  const words = q.split(' ')
  const all = (s: string) => (t => words.every(w => t.includes(w)))(s.toLowerCase())
  const parts = await Promise.all([
    kinds.has('chat') ? late('chat', chatSearch({ q, limit: OMNI_EACH }).then(r => (r.more && more.add('chat'), r.hits.map(chat => ({ kind: 'chat', chat }) as OmniHit)))) : [],
    kinds.has('note') && state.settings?.notes !== false
      ? (() => {
          try {
            return noteList({ q }).slice(0, OMNI_EACH).map(n => ({ kind: 'note', id: n.id, title: n.title, text: snip(n.preview, words[0]), at: n.at }) as OmniHit)
          } catch {
            return []
          }
        })()
      : [],
    kinds.has('spec') && specsOn(state.settings)
      ? (() => {
          const out: OmniHit[] = []
          for (const s of planList()) {
            if (out.length >= OMNI_EACH || Date.now() > end) return (more.add('spec'), out)
            if (state.settings?.recording && state.projects.find(x => x.id === s.project)?.private) continue
            let md = ''
            try {
              md = readFileSync(join(s.path, 'README.md'), 'utf8').slice(0, 200_000)
            } catch {}
            if (all(`${s.title}\n${md}`)) out.push({ kind: 'spec', project: s.project, planKind: s.kind, slug: s.slug, title: s.title, text: snip(md.split('\n').find(l => l.toLowerCase().includes(words[0])) ?? '', words[0]), at: s.at })
          }
          return out
        })()
      : [],
    kinds.has('diff')
      ? late(
          'diff',
          Promise.all(
            state.workspaces
              .filter(w => w.kind === 'worktree' && !w.archived && !w.host && !hidden(w))
              .sort((a, b) => (b.created ?? 0) - (a.created ?? 0))
              .slice(0, DIFF_WS)
              .map(w =>
                git(w, 'merge-base', w.base, 'HEAD')
                  .then(base => git(w, 'diff', '-U0', '--no-color', '--no-ext-diff', '--src-prefix=a/', '--dst-prefix=b/', base))
                  .then(d => diffHits(w.id, d, q), () => []),
              ),
          ).then(r => r.flat().slice(0, OMNI_EACH)),
        )
      : [],
  ])
  return { hits: parts.flat(), ...(more.size && { more: [...more] }) }
}
