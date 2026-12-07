### End to end (S14)

`e2e.ts` (node:crypto) and the page's `renderer/src/e2e.ts` (WebCrypto): a connection's key `keyOf(secret, salt)`,
HKDF-SHA-256, info `laki-remote-e2e-v1`; a frame `seal`/`open`: 12 bytes of nonce (4 of direction, `PAGE` 0 and
`DAEMON` 1, then an 8-byte counter), the ciphertext, the 16-byte tag; `channel` keeps each side's counter, refusing one
not higher than the last. The secret: `RemoteRun.e2e` (32 random bytes a start, new when a quick tunnel's address moves;
kept for a stable address as `state.remote.e2e`, so its pages reconnect after a restart; the same across Add a device),
in the link as `&k=` (base64url) beside `#t=`; or a paired device's own (`SavedDevice.ek`: `wrap`ped with a key from
its cookie's token with a random nonce, so state.json alone opens nothing; `deviceKeyNew` makes one the first time a device's socket opens
sealed and main.ts sends it as `{ ev: 'e2e-device', key }` inside it, past a locked page's filter). `e2eSecrets(cookie)`:
the device's then the link's; `first` opens a connection's first frame with whichever fits.

The socket (main.ts' upgrade, remote origin only): the daemon sends `{ e2e: 1, salt }` in clear, then the first message
within 5 s must be the page's own 16 bytes of salt followed by a sealed `{ auth }`, the key from both salts (so a
provider can't play an old session's frames to either side by sending its salt again) (S11's token, or `device` with its cookie): a clear one closes 4426 (`OLD_PAGE`:
open a new link), one no secret opens 4401 `bad key`. Then every frame both ways is sealed (`Conn.send` seals, a
message that doesn't open, or opens out of order, closes 4400). `/rpc` from the remote origin: a salt of the page's own
in `x-laki-e2e` (16 bytes; one seen in 10 minutes: 400, a replay; kept by its bytes' own base64, so another of the 16
spellings of the same bytes is the same salt), its body a sealed frame with `at` (when it was
sealed: over 5 minutes from now, `SEALED_AGE`, refused, so one older than the salts kept can't come back), the answer sealed
(`application/octet-stream`); none: 426 after the token check (so the page's `whyNot` still tells a dead link by 401).
A salt is kept (`saltKeep`) only once its call opened with the page's key and its `at` passed: the tunnel sees the bearer
and the header in clear, and its junk never fills `saltsSeen`. It's reserved while its body streams (`saltsBusy`, freed
as the response closes), so two copies in flight can't both pass. None younger than 2 × `SEALED_AGE` is dropped:
`SALTS_MAX` (20,000) live ones and a call is refused, 503. They're kept in `<data>/e2e-salts.json` (0600, a line
`<salt> <ms>` appended before the call runs: one short write a call, not the whole map), so a restart forgets none;
compacted (`saltsCompact`, `writeAtomic`, the old ones out) as the daemon starts, every 10 minutes and each 1,000 lines;
`saltsRead` takes the file of before (one JSON object, rewritten as lines at the start) and only whole lines (a last one
cut short by a crash, or a failed append, makes the next call rewrite the file before its line goes on); a write that fails takes the salt back out and refuses the call (503:
it never runs unguarded, and the same call goes through once the file can be written); refusing an `at` before the daemon's start would refuse a phone whose
clock is behind for that long after every start. A sealed call that fails (a salt again, not its key, too old) counts
against its address (`farWho`: X-Forwarded-For's last entry, the hop the proxy appended, else CF-Connecting-IP;
`sealedFailed`): `FAILS_MAX` (20) in a minute and it's refused (429) till the minute's out; a tunnel that lies about
it dodges that, the salts kept only after a call opens are what hold.
The page (`api.ts`): `pageToken` takes `k` out of the hash as it does `t`; `sealUp` imports it (not extractable),
keeps it in IndexedDB (`laki-e2e`, `keys`: `link`, `device`), and seals with this tab's link key, else the device's, else
a kept link one; sends go through `out` one after another (their counters in order), frames are opened in the order
they came. A 4426 or a `bad key` close says so on the splash. The rig's `tokenOf` keeps a link's secret by origin for
`farFetch` and `FarWs` (test/helpers.ts).
