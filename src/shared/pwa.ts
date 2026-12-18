// the remote page as an app (M4, docs/dev/remote.md): its manifest (main.ts serves it at a stable address), with three
// shortcuts on its icon's long press (Android; iOS has none), and the page's router for them: the plain fragment they
// open with, read once the page is unlocked, then taken off the address
const ICON = [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }]
export function manifestOf() {
  return {
    name: 'Laki',
    short_name: 'Laki',
    description: 'Your coding agents, from your phone',
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#171412',
    theme_color: '#171412',
    icons: [...ICON, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
    shortcuts: [
      { name: 'New task', short_name: 'New task', url: '/#new', icons: ICON },
      { name: 'Needs you', short_name: 'Needs you', url: '/#needs', icons: ICON },
      { name: 'Last workspace', short_name: 'Last', url: '/#last', icons: ICON },
    ],
    // a share from another app (a link, some text): the page at /?title=&text=&url=, read by shareOf at start-up
    share_target: { action: '/', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } },
  }
}
// a share to the installed page (the manifest's share_target) as the new task's prompt and the address to go on at:
// the title, the text and the link, each once (Android puts the link in the text too; one inside another: the longer),
// control characters out, at most SHARE_MAX; the address without them, at the plain #new (shortcutOf), so a reload
// doesn't share again. undefined: no share. Untrusted text: it only ever fills the prompt box, nothing runs until Create
export const SHARE_MAX = 10_000
const SHARE = ['title', 'text', 'url']
export function shareOf(href: string): { prompt?: string; to: string } | undefined {
  const u = new URL(href)
  if (!SHARE.some(k => u.searchParams.has(k))) return
  const vals = SHARE.map(k => (u.searchParams.get(k) ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '').trim()).filter(Boolean)
  const parts = vals.filter((v, i) => !vals.some((w, j) => j !== i && w.includes(v) && (w !== v || j < i)))
  for (const k of SHARE) u.searchParams.delete(k)
  const prompt = parts.join('\n\n').slice(0, SHARE_MAX)
  return { ...(prompt && { prompt }), to: `${u.pathname}${u.search}#new` }
}
// a shortcut's fragment (only a plain #new, #needs or #last) as what the page does: new, the new-task page (an Answer
// only device can't start agents: Needs you instead); needs, the Needs you list; last, the workspace you had open (App's
// laki.ws) if it's still there, else nothing. Locked (a PIN or passkey pending, no view yet): wait, the fragment kept.
// undefined: not a shortcut, the fragment left alone
// Continue on phone (a workspace's ⋯, Review's head): #ws=<id>&tab=<id>&panel=<name>, the workspace, its tab and side
// panel; a pairing link's k (or t) beside it is api.ts' and is skipped here. Only a live workspace; tab and panel as given
export type ShortcutGo = { to: 'new' } | { to: 'needs' } | { to: 'ws'; ws: string; tab?: string; panel?: string; art?: string } | { to: 'none' } | { to: 'wait' }
export function shortcutOf(hash: string, o: { locked: boolean; level?: 'answer' | 'full'; workspaces?: { id: string; archived?: boolean }[]; last?: string | null }): ShortcutGo | undefined {
  const at = spotOf(hash)
  if (at) {
    if (o.locked) return { to: 'wait' }
    return o.workspaces?.some(x => x.id === at.ws && !x.archived) ? { to: 'ws', ...at } : { to: 'none' }
  }
  const s = /^#(new|needs|last)$/.exec(hash)?.[1]
  if (!s) return
  if (o.locked) return { to: 'wait' }
  if (s === 'new') return o.level === 'answer' ? { to: 'needs' } : { to: 'new' }
  if (s === 'needs') return { to: 'needs' }
  const w = o.workspaces?.find(x => x.id === o.last && !x.archived)
  return w ? { to: 'ws', ws: w.id } : { to: 'none' }
}

// the fragment's spot, or undefined when it names no workspace
export function spotOf(hash: string): { ws: string; tab?: string; panel?: string; art?: string } | undefined {
  const h = new URLSearchParams(hash.replace(/^#/, ''))
  const ws = h.get('ws')
  if (!ws) return
  const tab = h.get('tab') || undefined
  const panel = h.get('panel') || undefined
  const art = h.get('art') || undefined // M17: one of its artifacts, as a sent file's push has it
  return { ws, ...(tab && { tab }), ...(panel && { panel }), ...(art && { art }) }
}
// the address to open it at: the remote page's origin only (never its pairing link's #t= or #k=, nor a PIN)
export function continueLink(url: string, at: { ws: string; tab?: string; panel?: string }): string {
  const h = new URLSearchParams({ ws: at.ws, ...(at.tab && { tab: at.tab }), ...(at.panel && { panel: at.panel }) })
  return `${new URL(url).origin}/#${h}`
}
