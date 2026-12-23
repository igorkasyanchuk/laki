// F68: what a canvas frame's right click has (Canvas.tsx). One with a path is a live route: no page of its own to open in
// the viewer or keep, but an address, and the Preview shows it. url: its address, none known: no Copy URL; preview:
// this window has the Preview pane for it
export type FrameAct = 'live' | 'size' | 'preview' | 'url' | 'open' | 'keep' | 'fit'
export const frameActs = (f: { path?: string }, o: { url?: string; preview?: boolean }): FrameAct[] => [
  'live',
  'size',
  ...(f.path ? [...(o.preview ? ['preview' as const] : []), ...(o.url ? ['url' as const] : [])] : ['open' as const, 'keep' as const]),
  'fit',
]
