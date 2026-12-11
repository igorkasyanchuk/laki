// a Force Touch trackpad's tap (main's laki-haptic, macOS's app only): a swipe's action arming, a split's snap, an
// Allow; V12: a segmented control's pick (slide.ts), a workflow block lining up with another (Workflows.tsx), voice's
// start and stop (voice.ts). Settings › Layout › Haptics (on unless false: App's setHaptics); none in a browser or off
// a Mac (no bridge). One of a kind at most every HAPTIC_GAP ms (a drag across a row of detents isn't a buzz), and it
// never throws: a bridge that fails is quiet
export type Haptic = 'alignment' | 'levelChange' | 'generic'
let on = true
export const setHaptics = (v: boolean) => void (on = v)
const bridge = () => (globalThis as { laki?: { haptic?: (kind: Haptic) => void } }).laki?.haptic
export const hapticOk = () => !!bridge()
export const HAPTIC_GAP = 60
const last = new Map<Haptic, number>()
export function haptic(kind: Haptic, t = performance.now()) {
  const send = on && bridge()
  if (!send || t - (last.get(kind) ?? -Infinity) < HAPTIC_GAP) return
  last.set(kind, t)
  try {
    send(kind)
  } catch {
    // ponytail: the trackpad's tap is a nicety: a bridge that throws (an old main) is ignored
  }
}
export const allowTap = (label?: string) => void (/^(yes|allow|approve)\b/i.test(label ?? '') && haptic('generic')) // an ask's Allow (or Yes) picked
