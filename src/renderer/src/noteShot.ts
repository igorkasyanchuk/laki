// #7, F59: a picture (or a video's frame now) with its numbered marks drawn on, as a PNG's base64: MediaNotes', and
// PdfView's for a page with a box on no words
const MAX_W = 1600 // px: at most this wide

export function markedShot(el: HTMLImageElement | HTMLVideoElement, ms: { n: number; x: number; y: number; w: number; h: number }[]) {
  const w0 = el instanceof HTMLVideoElement ? el.videoWidth : el.naturalWidth
  const h0 = el instanceof HTMLVideoElement ? el.videoHeight : el.naturalHeight
  const k = Math.min(1, MAX_W / (w0 || 1))
  const c = document.createElement('canvas')
  c.width = Math.round(w0 * k)
  c.height = Math.round(h0 * k)
  const g = c.getContext('2d')!
  g.drawImage(el, 0, 0, c.width, c.height)
  const ink = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#e8743b'
  const r = Math.max(10, c.width / 70)
  for (const m of ms) {
    const [x, y, w, h] = [m.x * c.width, m.y * c.height, m.w * c.width, m.h * c.height]
    g.lineWidth = Math.max(2, c.width / 400)
    g.strokeStyle = ink
    if (w || h) g.strokeRect(x, y, w, h)
    g.fillStyle = ink
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#fff'
    g.font = `bold ${Math.round(r * 1.2)}px system-ui, sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(String(m.n), x, y + 1)
  }
  return c.toDataURL('image/png').replace(/^data:image\/png;base64,/, '')
}
