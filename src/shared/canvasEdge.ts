// F48, F53: where an arrow between two canvas frames starts and ends (canvas px): side to side when one is left of the
// other, else from the first's bottom to the other's top. The Canvas tab's and the exported page's
type Box = { x: number; y: number; w: number; h: number }
export const edgeLine = (a: Box, b: Box): [x1: number, y1: number, x2: number, y2: number] =>
  a.x + a.w <= b.x ? [a.x + a.w, a.y + a.h / 2, b.x, b.y + b.h / 2] : b.x + b.w <= a.x ? [a.x, a.y + a.h / 2, b.x + b.w, b.y + b.h / 2] : [a.x + a.w / 2, a.y + a.h, b.x + b.w / 2, b.y]
