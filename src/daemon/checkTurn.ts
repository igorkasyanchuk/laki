// W68: a tab's turns whose ends asked for a Done check, counted: a check says which one it began for (core.ts checkEnds'
// turn), so one that ended while another's ran isn't told as that one's (botBatch.ts, bots.ts). A leaf: no import of core's cycle
import type { Tab } from '../shared/types.ts'

const turnNo = new Map<string, number>()
export const checkTurn = (tab: Pick<Tab, 'id'>) => turnNo.get(tab.id) ?? 0
export const checkTurnNext = (tab: Pick<Tab, 'id'>) => void turnNo.set(tab.id, checkTurn(tab) + 1)
// a check over for a turn before the newest one: that one's own check tells its end. A failed one is told as it was: it
// went back to the agent, and the newer turn's check isn't run (verify.ts check's finally)
export const checkOld = (status: string, turn: number | undefined, newest: number | undefined) => status !== 'failed' && turn !== undefined && turn < (newest ?? 0)
