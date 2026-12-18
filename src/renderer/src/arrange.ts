// U71: keyboard ways for what a drag does, pure. My Desk's Arrange: a tile a cell or a size at a time, kept inside the
// grid as a drag keeps it (its width 2 to the columns left, its height 2 to DESK_H rows); undefined at an edge (that
// item off). Workflows: the arrow keys move the picked blocks 10 px (Shift: 50), never past the canvas's top or left
import { DESK_COLS } from '../../shared/types.ts'

export type Box = { x: number; y: number; w: number; h: number }
export const DESK_H = 30
export const DESK_STEPS = { left: [-1, 0, 0, 0], right: [1, 0, 0, 0], up: [0, -1, 0, 0], down: [0, 1, 0, 0], wider: [0, 0, 1, 0], narrower: [0, 0, -1, 0], taller: [0, 0, 0, 1], shorter: [0, 0, 0, -1] } as const
export type DeskStep = keyof typeof DESK_STEPS
export function deskStep(t: Box, s: DeskStep): Box | undefined {
  const [dx, dy, dw, dh] = DESK_STEPS[s]
  const n = { x: t.x + dx, y: t.y + dy, w: t.w + dw, h: t.h + dh }
  return n.x >= 0 && n.y >= 0 && n.w >= 2 && n.h >= 2 && n.h <= DESK_H && n.x + n.w <= DESK_COLS ? n : undefined
}
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
export function nudge(pos: ReadonlyMap<string, readonly [number, number]>, ids: readonly string[], key: string, big = false): [string, [number, number]][] | undefined {
  const d = ARROWS[key]
  if (!d || !ids.length) return
  const n = big ? 50 : 10
  return ids.flatMap(id => (p => (p ? [[id, [Math.max(0, p[0] + d[0] * n), Math.max(0, p[1] + d[1] * n)]] as [string, [number, number]]] : []))(pos.get(id)))
}
