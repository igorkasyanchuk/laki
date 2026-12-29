// U70: the keys a radiogroup, a tablist or a toolbar promise (WAI-ARIA's roving tabindex), pure: from item at of n, the
// one a key goes to: Left and Up the one before, Right and Down the next (both wrapping), Home the first, End the last;
// another key: undefined (not ours). ui.tsx useRoving applies it
export function rovingNext(key: string, at: number, n: number): number | undefined {
  if (n <= 0) return
  const i = at >= 0 && at < n ? at : 0
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (i - 1 + n) % n
  if (key === 'ArrowRight' || key === 'ArrowDown') return (i + 1) % n
  if (key === 'Home') return 0
  if (key === 'End') return n - 1
}
// V60: ⌘1…⌘9 on a page of tabs (My Desk's): the n-th of n, else none
export const digitTab = (key: string, n: number) => (/^[1-9]$/.test(key) && Number(key) <= n ? Number(key) - 1 : undefined)
// U305: ⇧⌘] and ⇧⌘[: the tab after or before the one in front, round the ends; undefined: no other one
export const stepTab = <T>(tabs: T[], at: T, dir: 1 | -1): T | undefined => (i => (tabs.length < 2 ? undefined : i < 0 ? tabs[dir > 0 ? 0 : tabs.length - 1] : tabs[(i + dir + tabs.length) % tabs.length]))(tabs.indexOf(at))
// U154: what ⌘W closes, the topmost in sight: a page over the tabs, nothing under a dialog that isn't one (Esc is its key),
// then a Browsers page, the file in the preview, the tab. place: the dialog is a page (AppParts.tsx isPlace)
export const closeWhat = (o: { dialog: boolean; place: boolean; browser: boolean; preview: boolean; tab: boolean }) => (o.dialog ? (o.place ? 'page' : undefined) : o.browser ? 'browser' : o.preview ? 'preview' : o.tab ? 'tab' : undefined)

// U177: the focus to a split's other pane, as a click in it: its terminal takes it as it's the active one, a Reader's box
// here; its edge lit a moment
export function paneTo(app: { selectTab: (id: string) => void }, id: string) {
  app.selectTab(id)
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>(`[data-pane="${CSS.escape(id)}"]`)
    el?.querySelector<HTMLElement>('textarea[data-send-next]')?.focus()
    el?.setAttribute('data-lit', '')
    setTimeout(() => el?.removeAttribute('data-lit'), 400)
  })
}
