// V40: a diagram's nodes on their way to new places (Tidy, undo, redo: diagram.tsx' glide). Pure: test/units-more.test.ts
type At = { id: string; position: { x: number; y: number } }
export const GLIDE_MS = 260
export const GLIDE_MAX = 120 // nodes: past it they go at once
// to's nodes at t (0 to 1), each between its place in from and its own (ease out, cubic): a node from hasn't is in its
// place at once, one to hasn't is gone; at 1 they are to's own
export function lerpPositions<T extends At>(from: readonly At[], to: readonly T[], t: number): T[] {
  if (t >= 1) return [...to]
  const k = 1 - (1 - Math.max(0, t)) ** 3
  const was = new Map(from.map(n => [n.id, n.position]))
  return to.map(n => {
    const a = was.get(n.id)
    const b = n.position
    return !a || (a.x === b.x && a.y === b.y) ? n : { ...n, position: { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k } }
  })
}
