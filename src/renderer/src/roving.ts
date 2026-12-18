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
