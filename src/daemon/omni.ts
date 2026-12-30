// Search everywhere (⌥⌘F: All, Chats, Specs & Notes, Diffs, Artifacts: omniArt.ts): the chats (meters.ts chatSearch), Notes, Specs &
// Brainstorms (their README.md) and each live worktree's diff against its base (a file's path, or a line it adds or
// takes out), at most OMNI_EACH of each (more: a kind with more than that), within OMNI_MS, or the wait asked for up to
// OMNI_WAIT (late: a kind cut by time, with what it had by then: the chats read so far, the worktrees whose diff came
// back, diffs: how many of how many; the window asks those kinds once more with the longer wait). A worktree's diff
// text is kept DIFF_KEEP_MS (diffKept: the second word typed runs no git; one still on its way is waited for, not begun
// again). Recording mode: no Private project's or workspace's anything (chatSearch's own rule). The user's alone (gates.ts)
// git diff leaves new (untracked) files out: they go in as added files (the first NEW_FILES, each up to 1 MB, a binary's
// path only: files.ts newText, as the sidebar's +/- reads them), kept with the diff. Hosts' worktrees aren't searched
// ponytail: a kept diff is up to DIFF_KEEP_MS old (an edit since isn't found until then); by its HEAD and a content
// fingerprint if that ever matters
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type ChatSkip, type OmniHit, type OmniKind, specsOn, type Workspace } from '../shared/types.ts'
import { git, state } from './core.ts'
import { artHits } from './omniArt.ts'
import { baseRef, NEW_FILES, newText } from './files.ts'
import { chatSearch } from './meters.ts'
import { noteList } from './notes.ts'
import { planList } from './plans.ts'

export const OMNI_KINDS: OmniKind[] = ['chat', 'note', 'spec', 'diff', 'artifact']
export const OMNI_EACH = 20
export const OMNI_MS = 200
export const OMNI_WAIT = 3000 // the longest wait a call may ask for (the window's second ask, for the kinds that were late)
const DIFF_WS = 12 // the live worktrees searched, the newest first
const DIFF_KEEP_MS = 15_000
const SPEC_YIELD = 10
const DIFF_KEEP_MAX = 2 << 20 // a diff's text past this isn't kept (searched each time)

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

// a worktree's diff against its base (git diff -U0), kept DIFF_KEEP_MS then dropped: by its workspace, the promise itself
// (one on its way is shared), at most DIFF_WS of them
const diffKept = new Map<string, { at: number; text: Promise<string> }>()
function diffText(w: Workspace, now = Date.now()): Promise<string> {
  const k = diffKept.get(w.id)
  if (k && now - k.at < DIFF_KEEP_MS) return k.text
  const text = Promise.all([
    baseRef(w).then(b => git(w, 'merge-base', b, 'HEAD')).then(base => git(w, 'diff', '-U0', '--no-color', '--no-ext-diff', '--src-prefix=a/', '--dst-prefix=b/', base)),
    git(w, '--no-optional-locks', 'ls-files', '-z', '--others', '--exclude-standard').then(l => newAsDiff(w, l)),
  ]).then(([d, n]) => d + n)
  diffKept.delete(w.id)
  diffKept.set(w.id, { at: now, text })
  while (diffKept.size > DIFF_WS) diffKept.delete(diffKept.keys().next().value!)
  const drop = () => diffKept.get(w.id)?.text === text && diffKept.delete(w.id)
  text.then(d => d.length > DIFF_KEEP_MAX && drop(), drop) // a failed one, a huge one: asked again next time
  setTimeout(drop, DIFF_KEEP_MS).unref() // and none stays in memory past its time (a workspace gone since, too)
  return text
}

// new files as git diff would show them added: a header each (its path matches), a text one's lines after it, while
// their text fits DIFF_KEEP_MAX (past it: the header only, so a search never reads more than that of a worktree's)
async function newAsDiff(w: Workspace, list: string) {
  let out = ''
  let left = DIFF_KEEP_MAX
  for (const f of list.split('\0').filter(Boolean).slice(0, NEW_FILES)) {
    const t = left > 0 ? await newText(w, f) : undefined
    out += `diff --git a/${f} b/${f}\n--- /dev/null\n+++ b/${f}\n`
    if (t && t.length <= left) (left -= t.length), (out += `@@ -0,0 +1 @@\n${t.replace(/\n$/, '').split('\n').map(l => `+${l}`).join('\n')}\n`)
  }
  return out
}

export async function omniSearch(p: { q?: unknown; kinds?: unknown; wait?: unknown }): Promise<{ hits: OmniHit[]; more?: OmniKind[]; late?: OmniKind[]; diffs?: { searched: number; of: number }; skipped?: ChatSkip[] /* F116 */ }> {
  const q = String(p?.q ?? '').replace(/\s+/g, ' ').trim().toLowerCase()
  if (!q) throw new Error('search for what?')
  const kinds = new Set(Array.isArray(p.kinds) ? OMNI_KINDS.filter(k => (p.kinds as unknown[]).includes(k)) : OMNI_KINDS)
  const wait = Math.max(OMNI_MS, Math.min(OMNI_WAIT, Math.floor(Number(p.wait) || OMNI_MS)))
  const end = Date.now() + wait
  const more = new Set<OmniKind>() // more of it than OMNI_EACH
  const late = new Set<OmniKind>() // cut by time: what it had by then
  let diffs: { searched: number; of: number } | undefined
  const words = q.split(' ')
  const all = (s: string) => (t => words.every(w => t.includes(w)))(s.toLowerCase())
  const live = kinds.has('diff')
    ? state.workspaces
        .filter(w => w.kind === 'worktree' && !w.archived && !w.host && !hidden(w))
        .sort((a, b) => (b.created ?? 0) - (a.created ?? 0))
        .slice(0, DIFF_WS)
    : []
  let skipped: ChatSkip[] | undefined // F116
  const parts = await Promise.all([
    // the chats: chatSearch's own clock, within this call's wait: what it read by then, never none for being slow
    kinds.has('chat')
      ? chatSearch({ q, limit: OMNI_EACH, ms: wait }).then(
          r => ((skipped = r.skipped), (r.late ? late : r.more ? more : undefined)?.add('chat'), r.hits.map(chat => ({ kind: 'chat', chat }) as OmniHit)),
          () => [] as OmniHit[],
        )
      : [],
    kinds.has('note') && state.settings?.notes !== false
      ? (() => {
          try {
            return noteList({ q }).slice(0, OMNI_EACH).map(n => ({ kind: 'note', id: n.id, title: n.title, text: snip(n.preview, words[0]), at: n.at }) as OmniHit)
          } catch {
            return []
          }
        })()
      : [],
    // the specs: a README read at a time, the daemon's other work let in every SPEC_YIELD of them (a long wait never
    // holds its one thread)
    kinds.has('spec') && specsOn(state.settings)
      ? (async () => {
          const out: OmniHit[] = []
          let n = 0
          for (const s of planList()) {
            if (out.length >= OMNI_EACH) return (more.add('spec'), out)
            if (Date.now() > end) return (late.add('spec'), out)
            if (++n % SPEC_YIELD === 0) await new Promise(ok => setImmediate(ok))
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
    // the diffs: each worktree against the clock on its own, so a slow one costs only its own hits
    Promise.all(
      live.map(w => {
        let timer: ReturnType<typeof setTimeout> | undefined
        const slow = new Promise<null>(ok => (timer = setTimeout(() => ok(null), Math.max(0, end - Date.now()))))
        return Promise.race([diffText(w).then(d => diffHits(w.id, d, q), () => [] as OmniHit[]), slow]).finally(() => clearTimeout(timer))
      }),
    ).then(each => {
      const back = each.filter(x => x !== null)
      if (back.length < each.length) late.add('diff'), (diffs = { searched: back.length, of: each.length })
      const hits = back.flat()
      if (hits.length > OMNI_EACH) more.add('diff')
      return hits.slice(0, OMNI_EACH)
    }),
    kinds.has('artifact')
      ? artHits(words, end, id => hidden(state.workspaces.find(w => w.id === id)!), OMNI_EACH, snip).then(r => ((r.late ? late : r.more ? more : undefined)?.add('artifact'), r.hits as OmniHit[]), () => [] as OmniHit[])
      : [],
  ])
  return { hits: parts.flat(), ...(more.size && { more: [...more] }), ...(late.size && { late: [...late] }), ...(diffs && { diffs }), ...(skipped && { skipped }) }
}
