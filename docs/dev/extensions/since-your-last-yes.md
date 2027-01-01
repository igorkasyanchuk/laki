S113 (`widgetSince.ts`): a guarded extension's yes (`widgetSet` with `seen`) copies its files to `<data>/widget-trusted/<id>/` (text, 256 KB each, 2 MB in all, else the
hash alone), only while `filesHash` is still what was seen; `widgetWhat` then has `since` (added, removed, changed with git's own `--no-index` diff, run with no
config; the facts of `widgetChanges.ts`). Reading help only: the yes is checked against the files on disk. It goes to the trash with the store.
