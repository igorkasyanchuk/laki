// U171: a picture shown big (ui.tsx ZoomPic), pure: which wheel zooms it, and its scale in its own pixels
// A mouse's wheel zooms, a trackpad's two fingers move it, ⌘-scroll and a pinch (ctrlKey) always zoom. ponytail: told
// apart by its steps (lines, or whole ones of 40 px and more, straight down): a mouse that sends finer ones pans
export const wheelZooms = (e: Pick<WheelEvent, 'ctrlKey' | 'metaKey' | 'deltaMode' | 'deltaX' | 'deltaY'>) =>
  e.ctrlKey || e.metaKey || e.deltaMode !== 0 || (!e.deltaX && Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 40)
// 100%: a picture pixel to a CSS one, over as it fits (natural and shown: its widths), within ZoomPic's 1 to 8
export const fullZoom = (natural: number, shown: number) => (natural > 0 && shown > 0 ? Math.min(8, Math.max(1, natural / shown)) : 1)
export const zoomPercent = (z: number, natural: number, shown: number) => (natural > 0 && shown > 0 ? Math.round((z * shown * 100) / natural) : Math.round(z * 100))
