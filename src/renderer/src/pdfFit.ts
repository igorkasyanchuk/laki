// U151: a PDF's zoom and the page typed (PdfView.tsx). A zoom is a share of the width there is, or a fit: the page's width,
// or its whole page. Pure: test/pdf.test.ts
export type Zoom = number | 'width' | 'page'
export type Size = { w: number; h: number }
export const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2]
// the share of the room's width a page takes at a zoom: a whole page fits its height too, never wider than the room
export function shareOf(z: Zoom, room: Size, page: Size) {
  if (typeof z === 'number') return z
  if (z === 'width' || !(room.w > 0 && room.h > 0 && page.w > 0 && page.h > 0)) return 1
  return Math.min(1, (room.h * page.w) / (page.h * room.w))
}
// the step up (1) or down (-1) from a share, a fit's too: the nearest one past it; none left: undefined
export const zoomStep = (share: number, dir: 1 | -1) => (dir > 0 ? ZOOMS.find(z => z > share + 0.01) : ZOOMS.findLast(z => z < share - 0.01))
// a page as typed: past the last one drawn, that one; 0, or not a number: none
export const pageTyped = (text: string, last: number) => (/^\s*\d+\s*$/.test(text) && Number(text) > 0 ? Math.min(Number(text), last) : undefined)
