F300 (`widgetInstall.ts`, `test/widget-install.test.ts`): `widgetInstall { source, id? }`, `widgetUpdate { id }`, `widgetExport { id, out? }`,
the user's alone (gates.ts), not from a phone.

- **Trust**: `Store.origin` (`WidgetOrigin`) makes an extension `guarded` (widgets.ts), so a repo's rules hold: on only with `seen`, `trusted`
  read before each run, off as a file changes (`untrust`), `sinceOf`'s diff at the next look. `repoFiles` walks its hidden files and `node_modules` too, as
  an agent-linked folder's. The store is written before its files move in: never there unguarded. The view has `origin { from, git, commit }`.
- **From Git**: `git init` without a template, `fetch --depth 1` of the ref (https alone; ssh only as your own `insteadOf` makes it; `file:` in a rig),
  its size by `ls-tree` before the checkout, which reads none of your config (`GIT_CONFIG_GLOBAL=/dev/null`: no LFS or other filter). `.git` goes; `linksIn` refuses a
  link out of the folder, or an absolute one.
- **A bundle**: checked by its listing before it's unpacked, as a backup's is (dataBackup.ts `tar`, `listedBytes`).
- **An id** is given only if nothing of an earlier one is left (`idFree`: its folder, store, secrets, chat), so a new one never reads
  another's secrets.
- **An update** is `snapshot`, the new files, `scanWidgets`: one whose files didn't change stays on. A ref that is a tag or a commit stays where it is.
- **An export** has the files the hash has (`shareNames`), each read through `ownFile`.
