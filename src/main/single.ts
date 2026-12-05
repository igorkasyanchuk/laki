// index.ts' first import: a second start of Laki (its Dock icon while another copy of Laki.app runs, open, a launcher)
// hands over to the one running (its second-instance brings the window forward) and ends here, before the rest of
// main loads (the shared chunks only). app.quit() waited for ready: each such start loaded all of main and stayed
// ~350 ms; app.exit() before the message loop runs ends it at once (~110 ms). macOS may still front it for a moment:
// floater.ts' did-resign-active waits that out. A start as node or --headless takes no lock (index.ts' own)
import { app } from 'electron'

if (!process.env.ELECTRON_RUN_AS_NODE && process.argv.indexOf('--headless') <= 0 && !app.requestSingleInstanceLock()) app.exit(0)
