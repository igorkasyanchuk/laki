// a Force Touch trackpad's tap (main's laki-haptic, macOS's app only): a swipe's action arming, a split's snap, an
// Allow. Settings › Appearance › Haptics (on unless false: App's setHaptics); none in a browser or off a Mac (no bridge)
export type Haptic = 'alignment' | 'levelChange' | 'generic'
let on = true
export const setHaptics = (v: boolean) => void (on = v)
const bridge = () => (globalThis as { laki?: { haptic?: (kind: Haptic) => void } }).laki?.haptic
export const hapticOk = () => !!bridge()
export const haptic = (kind: Haptic) => void (on && bridge()?.(kind))
export const allowTap = (label?: string) => void (/^(yes|allow|approve)\b/i.test(label ?? '') && haptic('generic')) // an ask's Allow (or Yes) picked
