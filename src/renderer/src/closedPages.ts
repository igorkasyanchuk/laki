// closed Browsers pages (App.tsx closePage), the newest last: Undo, ⇧⌘T on a Browsers page and the sidebar's + › Browser ›
// Kept open one again with its address, the name you gave it, its color, group and pin
export type ClosedPage = { project: string; url?: string; name?: string; color?: string; group?: string; pinned?: boolean }
export const CLOSED_MAX = 10
export const closedPush = (l: ClosedPage[], p: ClosedPage) => [...l, p].slice(-CLOSED_MAX)
// the one asked for (an Undo's), else the newest; and the list without it
export const closedPop = (l: ClosedPage[], p?: ClosedPage): [ClosedPage | undefined, ClosedPage[]] => (x => [x, l.filter(y => y !== x)])(p && l.includes(p) ? p : p ? undefined : l.at(-1))
// across restarts (laki.closedPages, ui.tsx load and keep): what's a page's own fields, anything else dropped
export const KEPT_KEY = 'laki.closedPages'
export function keptLoad(v: unknown): ClosedPage[] {
  if (!Array.isArray(v)) return []
  const text = (x: unknown) => (typeof x === 'string' && x ? x : undefined)
  return v
    .flatMap((x): ClosedPage[] => {
      const p = x && typeof x === 'object' ? (x as Record<string, unknown>) : {}
      const project = text(p.project), url = text(p.url), name = text(p.name), color = text(p.color), group = text(p.group)
      return project ? [{ project, ...(url && { url }), ...(name && { name }), ...(color && { color }), ...(group && { group }), ...(p.pinned === true && { pinned: true }) }] : []
    })
    .slice(-CLOSED_MAX)
}
// one in the + menu's Kept list: the name you gave it, else its site
export const keptName = (p: ClosedPage) => p.name ?? (p.url && URL.canParse(p.url) ? new URL(p.url).host || p.url : p.url || 'An empty page')
