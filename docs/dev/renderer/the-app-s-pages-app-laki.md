### The app's pages: app://laki (S9)

The built pages (`index.html`, `ask.html`, `floater.html`, `annotate.html`) load from `app://laki/`, not `file://`:
main registers `app` as a privileged standard scheme (`registerSchemesAsPrivileged`: standard, secure, fetch, code
cache, stream) and serves it on the default session only (`serveApp`, `protocol.handle`): guards.ts `appFile` maps a
URL to a file of `out/renderer` (another host, `..`, a NUL or a bad escape: 404), `net.fetch` of its `file:` URL gives
the type. The preview, Browsers and the agent browser have no `app:` scheme. `pageURL(file, query or hash)` is what
each window loads (dev: the dev server's URL instead). Why: on `file://` the CSP's `'self'` is any file on the disk,
so an HTML injection could load a script an agent wrote into its worktree beside the preload's bridge; on
`app://laki` it's out/renderer alone. The CSP (electron.vite.config.ts' `csp`, the build only) also says
`script-src 'self'` and `object-src 'none'`.
- guards.ts: `appPage` (the built origin by its prefix: node's URL gives a custom scheme's origin as `null`),
  `fromApp`, and `tokenPage`/`fromTokenPage`: `conn` (the daemon's port and the app's token) answers index.html's
  pages only (the app window, `?window=` new, ai, tab, sim, quick), never a card's, the bubbles' or the editor's.
- The daemon takes Origin `app://laki` (not `file://`) or none (the CLI); a dev renderer's (`LAKI_DEV_ORIGIN`,
  `http://127.0.0.1:<port>` or `localhost`) only in a dev run (wsGuard.ts `devOrigins`: a daemon from source, the rig's, or
  `LAKI_DEV=1`, which main sets for `npm run dev`'s built daemon, outside an installed app's bundle); elsewhere ignored,
  `LAKI_DEV_ORIGIN ignored: not a dev run` once in daemon.log. A daemon from before (API < 167, still
  running after an update) would refuse the window, which then can't see it's stale: main's `daemon()` pings it once
  and asks it to `shutdown { keep: true }`, then starts this bundle's.
- localStorage moved with the origin, once (`moveStorage`, userData's `storage-moved` marks it): a hidden window reads
  the `file://` origin's on an empty page, then writes what `app://laki` lacks on `icon-192.png` (no app script runs
  there). `moving` keeps that window's close from quitting on Linux (`window-all-closed`).
