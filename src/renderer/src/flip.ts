// V18: rows that change place glide there (FLIP). flipMoves: each row's top now against the last order's, by its id;
// the ones that moved, by how much (from where it was), none new; null when more than max moved (a re-sort: a jump reads
// better). Pure: test/layout.test.ts
export function flipMoves(was: ReadonlyMap<string, number>, now: ReadonlyMap<string, number>, max = 40): [string, number][] | null {
  const moves: [string, number][] = []
  for (const [id, y] of now) {
    const y0 = was.get(id)
    if (y0 !== undefined && Math.abs(y0 - y) >= 1) moves.push([id, y0 - y])
  }
  return moves.length > max ? null : moves
}
// V24: the same both ways (flipXY.ts: the Board's cards, My Desk's tiles); left: it went to another list (in), a column's
export type Spot = { x: number; y: number; in?: string }
export function flipMovesXY(was: ReadonlyMap<string, Spot>, now: ReadonlyMap<string, Spot>, max = 40): { id: string; dx: number; dy: number; left: boolean }[] | null {
  const moves: { id: string; dx: number; dy: number; left: boolean }[] = []
  for (const [id, n] of now) {
    const w = was.get(id)
    if (w && (Math.abs(w.x - n.x) >= 1 || Math.abs(w.y - n.y) >= 1)) moves.push({ id, dx: w.x - n.x, dy: w.y - n.y, left: w.in !== n.in })
  }
  return moves.length > max ? null : moves
}
