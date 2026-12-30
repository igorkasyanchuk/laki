// U349: a step back (or on) of My Desk's layout, pure: the tiles and tabs as they were, fitted to what's there now
import type { DeskTab, DeskTile } from '../../shared/types.ts'

export type DeskState = { tiles: DeskTile[]; tabs: DeskTab[] }
// on: the extensions on the Desk now. One that left since stays as it's kept now, one placed since stays where it is; a
// tile whose tab is gone goes to the first tab, its cell another tab's
export function deskBack(was: DeskState, now: DeskState, on: string[]): DeskState {
  const back = was.tiles.filter(t => on.includes(t.id))
  const tiles = [...back, ...now.tiles.filter(t => !back.some(x => x.id === t.id))]
  const first = was.tabs[0]?.id
  return { tabs: was.tabs, tiles: tiles.map(t => (!t.tab || t.tab === 'main' || was.tabs.some(x => x.id === t.tab) ? t : { id: t.id, w: t.w, h: t.h, ...(first && { tab: first }) })) }
}
export const deskSame = (a: DeskState, b: DeskState) => JSON.stringify([a.tiles, a.tabs]) === JSON.stringify([b.tiles, b.tabs])
