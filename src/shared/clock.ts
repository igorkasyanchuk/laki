// The time Laki's day-bound code goes by (schedule.ts' runs a day and next runs, the meters' day sums, a usage limit's
// reset): Date.now(), or in the test rig's daemon with LAKI_NOW (an ISO time) that time as of LAKI_NOW_AT (the real ms
// it was taken at: the daemon's start isn't a lag), running on from there, so a day-bound test passes at 23:55 and on a DST night alike (test/helpers.ts fresh({ now })). Only main.ts'
// clockSet(inRig()) reads LAKI_NOW (shared code knows no data folder): anywhere else, and before it, Date.now() as ever.
// LAKI_NOW is read nowhere else (test/docs.test.ts)
let off = 0
export function clockSet(rig: boolean) {
  const at = rig ? Date.parse(process.env.LAKI_NOW ?? '') : NaN
  off = Number.isFinite(at) ? at - (Number(process.env.LAKI_NOW_AT) || Date.now()) : 0
}
export const now = () => Date.now() + off
