// V33: lining up as you drag: a diagram's nodes (diagram.tsx) and the Canvas tab's frames (Canvas.tsx). Pure:
// test/units-more.test.ts
export type Box = { x: number; y: number; w: number; h: number }
export type Guide = { x1: number; y1: number; x2: number; y2: number }
// Dragging one: its left / center / right (top / middle / bottom) snaps to another's within `tol`;
// the guides are the lines it then shares with the others, drawn from it to them
export function snap(b: Box, others: Box[], tol = 6): { x: number; y: number; guides: Guide[] } {
  const xs = (o: Box) => [o.x, o.x + o.w / 2, o.x + o.w], ys = (o: Box) => [o.y, o.y + o.h / 2, o.y + o.h]
  const nearest = (mine: number[], theirs: number[]) => {
    let d = Infinity
    for (const t of theirs) for (const m of mine) if (Math.abs(t - m) < Math.abs(d)) d = t - m
    return Math.abs(d) <= tol ? d : 0
  }
  const x = b.x + nearest(xs(b), others.flatMap(xs)), y = b.y + nearest(ys(b), others.flatMap(ys))
  const s = { ...b, x, y }
  const guides: Guide[] = []
  for (const o of others) {
    for (const t of xs(o)) if (xs(s).some((m) => Math.abs(m - t) < 0.5)) guides.push({ x1: t, x2: t, y1: Math.min(s.y, o.y), y2: Math.max(s.y + s.h, o.y + o.h) })
    for (const t of ys(o)) if (ys(s).some((m) => Math.abs(m - t) < 0.5)) guides.push({ y1: t, y2: t, x1: Math.min(s.x, o.x), x2: Math.max(s.x + s.w, o.x + o.w) })
  }
  return { x, y, guides }
}
