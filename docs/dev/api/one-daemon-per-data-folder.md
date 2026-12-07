### One daemon per data folder

main.ts `takeLock` (top level, before anything else): `<data>/daemon.lock` hard-linked from a file already holding the
pid, so no one reads it empty. A lock whose pid isn't a live daemon (`isDaemon`: `ps`) is stale, unless daemon.json's
port still answers `/rpc`'s ping with its token (`answering`: a live daemon whatever the pid says), which refuses the
start. Replacing a stale lock is one starter at a time: `mkdir <data>/daemon.lock.d` (atomic; removed in a `finally`,
and one older than `LOCK_DIR_STALE`, 10 s, from a starter that died there, is taken), the lock judged again under it,
renamed aside, and put back if it isn't the one judged. Tested in `test/api.test.ts` (four at once over a stale lock; a
dead pid with daemon.json answering; an old mutex folder).
