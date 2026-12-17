// The look nobody has picked another for: on a Mac the Frosted design (its light follows the pointer: hoverLight, on
// unless false), High motion everywhere. Written into settings as Laki starts (core.ts load) and after Reset the
// interface, so every window and phone reads the same. A pick of yours (Classic, Low) stays, and so does Classic where
// the Try Frosted banner was answered with Keep Classic (frostedAsked). A test's daemon only with LAKI_TEST_LEAN=1
import type { Settings } from '../shared/types.ts'
import { inRig } from './dir.ts'

export const lookDefaults = (s: Settings = {}): Partial<Settings> =>
  inRig() && process.env.LAKI_TEST_LEAN !== '1'
    ? {}
    : {
        ...(s.design === undefined && process.platform === 'darwin' && !s.frostedAsked && { design: 'frosted', frostedAsked: true }),
        ...(s.motion === undefined && { motion: 'high' }),
      }
