// Imported first by what starts a Laki of its own from this repo (every test run, the demo world, test:ui): run in a
// Laki tab, that tab's variables go, and its LAKI_HOME, which is your real data folder (docs/dev/in-laki.md)
import { leaveTab } from '../src/shared/env.ts'

if (leaveTab(process.env)) delete process.env.LAKI_HOME
