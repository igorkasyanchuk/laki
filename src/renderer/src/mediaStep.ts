// U194: the big picture's moves, without a window
// ← → round the ends, Home and End; undefined: a key that isn't a move, or one picture alone
export const stepOf = (at: number, n: number, key: string): number | undefined =>
  n < 2 ? undefined : key === 'ArrowLeft' ? (at + n - 1) % n : key === 'ArrowRight' ? (at + 1) % n : key === 'Home' ? 0 : key === 'End' ? n - 1 : undefined
// pictures that came while it's open: at the end, so the one shown stays where it is
export const picsMore = <T extends { src: string }>(was: T[], now: T[]): T[] => {
  const has = new Set(was.map(x => x.src))
  const more = now.filter(x => !has.has(x.src))
  return more.length ? [...was, ...more] : was
}
