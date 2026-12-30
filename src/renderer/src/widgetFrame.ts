// F126: a JS extension's frame: its address (the daemon's GET /widget/<id>, its last fetch in it, so each one loads the page
// again), and when a page that takes new data itself (laki.onData: it said `live`) keeps the one it has: only its data
// moved. Anything else (its files, network, theme, cells, sample, workspace, settings) loads it again
export type FrameOf = { id: string; key: string; at?: number; rev?: number; net?: string /* netKey */; ws?: string; full?: boolean; sample?: boolean | string; size?: string; turn?: { tab: string; at: number }; hide?: string; cfg?: number; theme?: string }
export const frameSrc = (base: string, o: FrameOf) =>
  `${base}/widget/${encodeURIComponent(o.id)}?key=${o.key}${o.full ? '&full=1' : ''}${o.sample ? `&sample=${o.sample === true ? 1 : encodeURIComponent(o.sample)}` : ''}${o.size ? `&cells=${o.size}` : ''}${o.ws ? `&ws=${encodeURIComponent(o.ws)}` : ''}${o.turn ? `&turn=${o.turn.tab}:${o.turn.at}` : ''}&at=${o.at ?? 0}&rev=${o.rev}&h=${o.hide ?? ''}&net=${encodeURIComponent(o.net ?? '')}&c=${o.cfg ?? 0}&theme=${encodeURIComponent(o.theme ?? '')}`
export type Frame = { src: string; rest: string; live?: boolean } // rest: its address but for its last fetch
// the same object back: the page stays, its new data is posted to it
export function frameNext(was: Frame | undefined, base: string, o: FrameOf): Frame {
  const rest = frameSrc(base, { ...o, at: undefined })
  return was?.live && was.rest === rest ? was : { src: frameSrc(base, o), rest }
}
