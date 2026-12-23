### Remote access

T10, off by itself: `remoteSeen` (main.ts: each `/rpc` from the page's origin past its checks, each sealed WebSocket
frame) moves `lastRemoteAt`; `remoteStart` and `remoteBack` start it. `remoteTick` (every 15 s) compares it with
`idleLimit`: `settings.remoteIdleOff` hours (unset 12; `open` to anyone with the link: 2 at most; `never` only for one
email or Tailscale, else 12; `laki serve`'s run, `serve` (kept in `state.remote`), none: its only door). Ten minutes
before (at once for a limit that short), `remoteHooks.warn` (main.ts): `phoneRemoteIdle` (a push, with *Keep* where
taps come back: `awaiting`'s `keep`, which `stillAsks` holds until its 15 minutes, `remoteKeepHook`) and `remoteIdle` to the app's windows (a toast with *Keep*). At the
limit: logged, `remoteStop(why)` as Stop does (its token, origin and tunnel end; paired devices stay), then
`remoteHooks.off`: a notice *Remote access is off* with *Turn on again* (`remoteStart` with the run's own `start`
options, kept in `state.remote` so a restart's run has them too). `remoteKeep` (the user's, a device's: FROM, AGENT_NO, REMOTE_OK) starts the clock over; the view's
`idleOffAt` is Settings' countdown. `remoteIdleOff` is in REMOTE_KEYS (`remote.*`): never an agent's or a phone's.

D8, kept reachable: `remoteAwake` (the view's changed() asks it) holds core's `keepAwake` with the reason `remote` (one
caffeinate for `agents` and `remote`: `awakeFor`) while remote access runs, per `settings.remoteAwake` (`ac` unset: on
AC power, `pmset -g batt` read each `remoteTick`, none found counts as AC; `always`; `off`). `selfCheck`: the public
address's root (no token, `redirect: manual`, under 500 is up: Cloudflare's sign-in redirect counts; `CHECK_MS` 10 s),
or through Tailscale `tailscale status` (`tsReady`: connected, peers online; this Mac can't open its own tailnet
name), into `remote.check` (`ok`, `ms`, `at`, `what`, `why`); at start (`remoteStart`, `remoteAt`), after a wake (one
failure then restarts), every `CHECK_EVERY` 5 minutes (`remoteTick`, the test clock's `now`), and `remoteCheck`
(Settings' *Check*; one at a time: `checking`). `fails` in a row reaching 2: a log line, a `remote` event (App's
notification) and `restartTunnel` (a quick one's `remoteAgain` and a stop; My domain's connector down; Tailscale's own
end does it). The rig fetches only `LAKI_CHECK_URL` (`LAKI_CHECK_MS`), never the internet. App's status bar badge is
`unreachable` (yellow) with the why in its tip.

D9, while the Mac is locked: main's `powerMonitor` `lock-screen` / `unlock-screen` call `screenLock` (`locked`; the
app's only: FROM, AGENT_NO, REMOTE_NO). Locked, with `settings.remoteWhen` `locked` and `lockWhy()` empty (a stable
address, My domain or Tailscale, and a paired device; Settings' select is off with the same why), it starts
`remoteStart({ hours: 0, lock: true, … })` as Settings would (`byLock`); one already running is left alone. Unlocked: a
`byLock` one gets `graceUntil` a minute on, and `remoteTick` (the test clock's `now`) stops it then with *you came back
to the Mac*; locked again within it clears the grace. Devices stay paired. Headless never locks (no main).
The activity log (`remoteLog.ts`): `activity()` appends a JSON line (`at`, `device`, `method`, `line`) to
`<data>/remote-log.jsonl` (0600), moved to `remote-log.1.jsonl` past 1 MB (`LOG_MAX`); `activityList(n)` newest first,
both files. The session's events (started and how, stopped and why, a device paired, a passkey unlock, the link
opened, a wrong PIN) from remote.ts; a remote call's from main.ts' `call()`: `remoteLine` says what it did (a message
and an answer with their tab's workspace and agent, `clip80`'d; a new workspace or tab; typing, once a minute a tab),
skipping `READS` (D7's reading methods: the view, screens, diffs, chats). `remoteLog` (`n`, up to 1000; the app's only)
for Settings › Remote access › Activity (its last 200) and `laki remote log`.

`remote.ts` `remoteStart`: the same `cloudflare()` as a tunnel, in front of the daemon itself
(`http://127.0.0.1:<daemon port>`), with one `--allowed-mail` (`ONE_MAIL`: an address, never a
`*@domain`; kept as `settings.remoteMail`), or none only with `open: true` and no mail (Settings asks for *confirm*
typed, in a red box; `view.remote.open`, a red status bar badge: the token is then the only lock), for `REMOTE_HOURS` (1, 2, 4, 8, 12, 24, 48, 72, or 0: forever, no `until`; open: 24 at most, never 0). Each start makes a
link key (`token`) and the page's token (`access`: its hash); `remoteView` (`view.remote`) gives the link, `<url>/#t=<token>` (S11: in the hash, which a browser never sends, so
no proxy or Cloudflare log has it; Cloudflare's email sign-in sends the browser back without it, and the page then says
to open the link again, which still works: only `/pin` uses it), which the renderer (`api.ts`: no port) reads on the page's own origin, takes out of the address bar
(`pageToken`: `replaceState`; Cloudflare's sign-in page, an earlier history entry, still holds the link) and swaps once
(`pinNeed`: `POST /pin` `{ token }`, `remotePin` gives `{ need: false, token: access }` and sets `used`, the view's and
Settings' *Opened*) for the token it connects with, kept in the tab's `sessionStorage` `laki.token` for reconnects: the
link is dead after (L3). While it runs, `main.ts`
takes the tunnel's URL as an Origin, and that token only with it (a client with no Origin needs the daemon's own);
S11: its WebSocket carries no token in the URL: the upgrade goes through, and its first message must be
`{ auth: <token> }` within 5 s, else the socket closes (4401) with nothing sent (the app's window does the same since API 263, its own token in its first message, a node client may send `Authorization: Bearer`; a `?token=` in the URL is refused, the right token too: closed 4400 saying why, logged through `refusedWs`);
`remoteStop` drops both, so an old link is dead. A client from that Origin (`Conn.remote`, the `/rpc` call's) is
refused `REMOTE_NO` (gates.ts: every method is in `REMOTE_OK` or `REMOTE_NO`, checked as the daemon loads, as `ANSWER` and `ANSWER_NO` are; also the ticks and tidies, `accountSet`, `accountRm`, `tabAccount`, `webhookTest`, `uiReset`, `projectClone`, `device`, Laki AI's `aiShot` and `aiOpenApp` (apps' windows and apps, as `device`), and an extension's files: `widgetFileSave`, `widgetWrite`, `widgetNew`, `widgetRm`, `widgetRestore`, `widgetUndo`, `widgetRemix`, `widgetDev`, `widgetMock`, `widgetCheck`) (`remoteStart`, `cliInstall`, `cliRemove`, `shutdown`, `aiKey`, `skillSet`, `accountAdd`,
`accountLogin`), `widgetSet` with `on: true`, `net: true` or a `source`, and `settingsSet` changing a `REMOTE_KEYS`
setting (`remote*`, `webhook`, `widgetDirs`, `widgetDev`, `presets`, `env`, `tunnel`; sent back unchanged is fine: Settings saves
them all) (M4); S11: also `tunnelStart`, `scheduleSet`, `shareStart` with `hours` 0 (its default) and `projectSet` changing a
script (`SCRIPT_KEYS`: setup, teardown, run, test, lint, format, deploy, ticket, check, actions, env; a config replaces the
whole, so one left out counts as changed). A shell tab still opens from the phone: it's the user, signed in.
Webhooks (inbound.ts, S11): a signed delivery sent again runs nothing (409): GitHub's `X-GitHub-Delivery` (required) and signature, and Linear's
signature remembered 10 minutes (`replayed`), on disk too (`<data>/hook-deliveries.json`, 0600, written before the
delivery runs: a restart forgets none), Linear's `webhookTimestamp` within them. `pin` (Settings' *Sign in with* › PIN, `settings.remoteAuth`): no
`--allowed-mail`; a 6-digit `pin` (`randomInt`, shown in Settings): the link's token (`POST /pin`, `remotePin`, main.ts:
from the tunnel's origin) then says `need`, and `{ token, pin }` gives `access` (and `used`: a right PIN, once); a wrong PIN counts `left` down from `settings.remoteTries` (1-10, `REMOTE_TRIES` 2), the
last stops it and broadcasts `remote` (App: a toast and a notification). The page (`api.ts`) asks `/pin` before its
first connect (`pinNeed`), and App's splash shows `PinForm` (`api.pin`: the access token kept as the tab's token; one solid card, `.pin-*`: Laki's mark, a lock in a ring filling a sixth per digit, green with a check once it's right; *Unlock* always a button, short of six digits it says so). The page (`api.ts` `whyNot`), when its socket won't open twice: a
`fetch` of itself that redirects is Cloudflare's sign-in run out (a reload signs in again, once per 30 s), a 401/403 from
`/rpc` is a dead link, no answer or a 5xx is the Mac out of reach; App shows it on the splash and in the status bar
(the `problem` event). Retries back off to 10 s. `page` serves the HTML `no-store`, so a tab brought back or Back
goes through the sign-in instead of loading from the cache with every other request turned away; a build's file with its
hash in its name (`assets/<name>-<hash>.<ext>`) is `public, max-age=31536000, immutable`, any other `no-cache`. It ends for good by
`remoteStop` (you, Resources' Stop, a wrong PIN's stop) or at `until` (`remoteTick`, every 15 s): `state.remote` goes.

My domain (D1, `remoteStart`'s `host`, Settings' *Address* › *My domain*: `remoteAuth: 'domain'`, `remoteHost`): a word
(`''`: `laki`) under `settings.tunnel`'s domain (`hostOf`), its DNS record by `routeDns` at each start, then on the
permanent tunnels' connector (`connect`: its ingress gets `hostname: <host>` → `http://127.0.0.1:<daemon port>`
beside Expose's, `far`; a record of another named tunnel's leaves it out, `down` says so). Always with a PIN: cloudflared
alone can't make a Cloudflare Access application (that's the dashboard's or the API's: Zero Trust › Access controls ›
Applications › Self-hosted), so Laki's PIN is the lock and Settings says how to add Access for the email too. Its
origin is `https://<host>`, the same every start; `remoteOrigin` is it while it runs, as a quick one's. A tunnel can't
take its host (`namedStart`'s `taken`) and the other way round. `remoteUp` waits for the connector (`up`, its `key`
having the host). Resources' *Permanent tunnels* stop (`stopTunnels(undefined, true)`) stops it too.

Started again (D2): its cloudflared or tailscale ending on its own (`publisher`'s `ended`) is `remoteAgain`: `was`,
`down`, AGAIN's delays then a minute each, `remoteUp` again; My domain's connector restarts itself (`connDown` sets
`down`). `remoteAt`: the same address goes on as it was (the page's token, `access`, still good: `api.ts` retries and
reconnects); a new one (a quick tunnel's) gets a new link key, PIN and `used: false` (the old page's origin is gone),
`was` in the view (`moved`) and a `remote` event. `access` is the hash (sha256) of the page's token, never the token:
`remotePin`'s `use` makes it, `accessOk` compares (main.ts' `tokenOk`). `keepRemote` writes `state.remote`
(`SavedRemote`: mail, open, pin, via, funnel, host, named, until, `access` once used, the last url; no token or PIN) at
each start, use and return; `remoteBack` (main.ts, after `reapChildren`, before `tunnelsBack`) starts it again unless
`until` passed or a managed policy turned it off, with a new link key and PIN (the old key went with the daemon), so a
stable address's page reconnects with its token. `remoteDown` (shutdown) stops the process and keeps `state.remote`.
The timer's `remoteTick` (no `now`) notes a gap over a minute (the Mac slept): `awake` fetches the cloudflared address
(a 5xx or no answer: started again: a quick one's `remoteAgain`, My domain's `connDown`); not Tailscale's, which this
Mac can't reach.

Trusted devices (D3, at a stable address: `stable`, Tailscale or My domain): `remotePin`'s `use` there is `pair`: a
device token (`hex`, 32 bytes) in the `Set-Cookie` main.ts' `/pin` sends (`__Host-laki-device`, `Path=/`, `Max-Age` its
days, `HttpOnly; Secure; SameSite=Strict`), `state.remoteDevices` (`SavedDevice`: `id`, `name` from the user agent:
`deviceName`, `hash`, `addedAt`, `seenAt`, `until`: `settings.remoteDeviceDays`, 1-90, 30), the view's `remoteDevices`
without the hash, a `remote` event (*A new device joined*). `deviceOf(cookie)` (main.ts' `/rpc` when the bearer isn't the
page's token, and the far WebSocket's first message: any `auth` then, the page sends `device`) finds it while remote
access runs at a stable address and it hasn't expired, `seenAt` a minute apart; the Conn keeps its `device` (the
activity log's). `/pin` with a valid cookie says `{ device: true }` before any key or lock, so a new tab gets in
(`api.ts`: `pinNeed` first, even with no key; `DEVICE` kept as the tab's token). `remotePair` (Add a device): a new link
key, `keyUntil` 10 minutes, a new PIN; refused for a quick tunnel. `remoteDeviceRm` (`id` or `all`) and `devicesTidy`
(`remoteTick`: past `until`) call main.ts' `onGone`, which closes those devices' sockets (`devSocks`, 4401). Both RPCs
are FROM, AGENT_NO and REMOTE_NO. A quick tunnel keeps one tab's token (`access`, its hash). Its page waits for an
Allow on the Mac (`quickHeld`, main.ts' `quickAsk`): its socket opens as a locked `Conn` with `held`, sent only
`{ ev: 'awaitingMacApproval' }`, its calls refused (`/rpc` 423); the app's windows get `remoteQuickAsk` (`req`, `code`:
pins.ts `confirmCode` of SHA-256 of the daemon's salt then the page's, `from`: its user agent in two words), answered by
`remoteQuickAnswer` (the app's token only), `remoteQuickDone` after; allowed: `unlocked` (its state), and that token's
next sockets aren't held (`quickAllow`, in memory); denied or 60 s: closed (4401). A test's daemon only with
`LAKI_TEST_QUICK_ASK=1`.

PIN waits (D5, `settings.remoteWrong`: `wait`, unset too, or `stop`): the tries used (`left` 0), `lockUntil` is `LOCKS`
(1, 5, 30 minutes) by `locks` this start, and `left` comes back when it passes (`remoteTick` or the next ask); during
it `/pin` says `{ need, left: 0, wait }` and any PIN is refused. `wrong`: today's wrong PINs' times, `DAY_CAP` (20)
stops it (final). Each wrong PIN and each wait: a log line and a `remote` event with the time and main.ts' `ip`
(`CF-Connecting-IP` or `X-Forwarded-For`, Tailscale's `Tailscale-User-Login`; shown, never decided on). The view's
`locked`, `wrong`. `stop`: the last wrong PIN stops it as before.

The phone as an app (M4, a PWA). Design: remote access's token and origin end with each start, so the installed app
holds neither. What it keeps is the trusted device's cookie (D3, `HttpOnly`, the origin's own): its start URL `/`
opens with no link token, `api.ts`' `pinNeed` asks `/pin`, the cookie says `device`, and it connects; a new start (new
link key, PIN and page token) changes nothing for it while the device is paired, and a revoked or expired one gets the
PIN form, as a new tab does. So only a stable origin can hold an installed app: Tailscale's or My domain's (`stable`); a
quick tunnel's is new each start, and an app installed there would open a dead address. So a quick tunnel's page isn't
pinned: Settings › Remote access says *Page not pinned* (with *Use Tailscale* and *Set up a permanent address*), and What's
open's row too; both sides show a fingerprint to compare by eye (shared/pins.ts `pinPrint`: the first 8 hex of index.html's
SHA-256; the view's `remote.page`, remote.ts `pagePrint` from main.ts' `pinsNow`; the remote page hashes its own `/` again;
a manual check, not proof). `pwaOn()` (remote.ts): remote
access running at a stable address. main.ts' `PWA` routes, closed (404) unless `pwaOn()` (the icons: while remote
access runs at all): `GET /manifest.webmanifest` (name Laki, `display: standalone`, `start_url` and `scope` `/`, the
Laki theme's `bg` and `accent`; the icons `src/renderer/public/icon-192.png`, `icon-512.png`, `apple-touch-icon.png`,
copied to `out/renderer` by the build; shared/pwa.ts `manifestOf`, with three `shortcuts` on the icon's long press:
*New task* `/#new`, *Needs you* `/#needs`, *Last workspace* `/#last` (plain fragments, no query or secret), which App
routes through `shortcutOf` once the page is unlocked (a view; locked: `wait`, the fragment kept): the new-task page (an
Answer only device: Needs you instead), the drawer with Needs you unfolded, the workspace in `laki.ws`; then the
fragment is taken off the address; *Continue on phone* (a workspace's ⋯ and Review's head, this Mac's window, while
remote access is up: `continueLink`, the remote page's origin and `#ws=&tab=&panel=`, never its `#t=`, `#k=` or a
PIN) is routed the same way (`spotOf`: a pairing link's `k` beside it is api.ts' and stays), to a live workspace only;
a share from another app (the manifest's `share_target`: GET `/?title=&text=&url=`, the start URL) is read once at
start-up, before anything routes (pwa.tsx `pwaStart`: shared/pwa.ts `shareOf`, URL in, prompt out: each part once,
control characters out, 10,000 characters at most), the address replaced at once with the plain `/#new` (a reload
doesn't share again), the prompt kept in memory until the router opens New task with it (`takeShare`, as a laki://new
link's `prompt`: the page says it came from a link); nothing is sent until Create, and an Answer only device gets Needs
you and drops it. ponytail: GET only, no files (a screenshot would be POST multipart through the service worker into
the upload path; add it once GET has been tried on phones). A new ask on the page while it's on screen (`visible`, not
muted): `navigator.vibrate(10)` where there is one (pwa.tsx `buzz`; iOS has none)), `GET /sw.js` (`swJs`, versioned by the page's build: caches `/assets/` and the
icons only, network first; never `/rpc`, `/pin`, `/push`, `/tap`, the socket or the page itself (`no-store`, and it
holds no token anyway); a navigation with no network gets an inline *Offline: your Mac is not reachable* page with
Try again). The renderer's `pwa.ts` (the remote page only: http(s), no `bridge`) adds the manifest link and Apple's
meta tags, registers the worker when the manifest answers, and `PwaBar` (App, on a phone) says *Add Laki to your Home
Screen* (Android's install prompt when the browser offers one) or, when the manifest is closed (a quick tunnel), *Add to
Home Screen works with a stable address*; installed (`display-mode: standalone`), *Notifications* subscribes.
The icon's badge (10a): nextStep.ts `badgeOf(view)`, Needs you's count (Recording mode's hidden workspaces through
`veiled`, a muted tab, a muted or archived workspace aside), is `navigator.setAppBadge` on the page (App, no `bridge`;
`clearAppBadge` at 0; again as the page comes back in sight; feature-detected, every call caught) and each Web Push payload's
`badge` (`pushTo` fills it from `webPush.badge`, phone.ts: `badgeOf(view())`), which `swJs`' push handler sets as it
shows the notification, so the Home Screen icon counts what waits for you with the page closed.
Web Push (push.ts, `format: 'webpush'`, Settings › Phone pushes › *This phone (Web Push)*, no URL): VAPID keys made on
this Mac (`vapid.json`, 0600, P-256: `vapidNew`); `pushSub` (M4: only from a paired device's own sealed socket,
unlocked: main.ts `sockDevice`; its page calls it as it starts and as it unlocks) gives the public key (`{}`), keeps
`{ sub }` on that device (`SavedDevice.push`: endpoint, p256dh, auth; the view says `notify` only) or drops it
(`{ off: true }`); `POST /push` (the page's origin, a paired device's cookie) does the same for a page from before it,
refused (423) while that device is passkey-locked; only a browser vendor's push service takes one (`PUSH_HOSTS`: FCM,
Mozilla's, Apple's, Microsoft's; https). `pushTo` sends each paired, unexpired device's (`webPush.devices`, phone.ts)
`webPushRequest`: the payload (title, body, tag, at most 2 actions: the first and last choice) encrypted per RFC 8291
(`aes128gcm`: an ECDH P-256 key of its own, HKDF with the subscription's auth secret, AES-128-GCM, one record),
`Authorization: vapid t=<ES256 JWT, aud the endpoint's origin, 12 h>, k=<public key>`, `TTL` a day; a 404 or 410 drops
that subscription (`webPush.gone`). No relay of Laki's: the bytes go to the vendor's service and only the device can
read them. Actions: each is the tap ntfy's buttons send, `nonce:n:<tapSig>` (phone.ts' `awaiting`, `tapKey`); the
worker's `notificationclick` posts it to `POST /tap` (the page's origin, a paired device's cookie, the signature
checked: `tapOf`; 403 from a device with no subscription: `devicePushes`), and phone.ts' `takeTap` answers it exactly as a polled ntfy or Telegram tap. Nothing to poll, so
`listen` doesn't for webpush. A click elsewhere on the notification opens the app (its `url`, an https one: that page; else `/#ws=…&tab=…`, the
payload's `ws` and `tab`, the tab alone with Details none). M3: `clients.matchAll({ type: 'window', includeUncontrolled })`
first: a window of the page's origin is focused and posted `{ type: 'laki-open', url }` (pwa.tsx turns it into a
`laki-open` window event, App.tsx routes it as a `laki://ws` link, a tab alone by its workspace), never a second
window; none open, or another origin (D4: a new address), `openWindow`.

The link to the phone (D4, `settings.remotePush`, off unless true; REMOTE_KEYS': not from a phone or an agent):
phone.ts `phoneRemote` pushes through the phone webhook (`pushOn`) when remote access starts (`remoteStart`: the link,
and *its PIN is on your Mac* with one), moves to a new address (`remoteAt` moved: the new link), stops on its own
(`remoteStop(why)`: its time is up, wrong PINs, My domain's tunnel stopped; never your Stop) or pairs a new device
(`pair`). Never when anyone with the link gets in (`open`): the webhook's host sees the link, so the page must ask for
more (a PIN, an email, the tailnet); never the PIN. A push's `url` is what a tap opens: ntfy's `Click` header,
Telegram's button, Slack's `<url|Open it>`, JSON's `url`, Web Push's payload (the worker opens it). Settings › Remote
access shows the switch only with a webhook and not open, and names whose server sees the link (`hookOf`; ntfy.sh is
a third party).

Passkeys (D6, `settings.remotePasskey`, on unless false; `remotePinFallback`, on unless false; `remoteIdle`, minutes,
15, 0: only on open). `passkey.ts` checks WebAuthn with node:crypto alone (pure, no core import): ES256 only, user
verification required; `register` takes the browser's `getPublicKey()` (SPKI) and `getPublicKeyAlgorithm()` with
attestation `none` instead of decoding the attestation object's CBOR (the trade-off is in its header), checks the
client data (type, challenge, origin, not cross-origin), the rpIdHash (the page's host), UP and UV and that the
credential id is the authenticator's, and keeps `{ id, jwk, count }` as `SavedDevice.pk` (never in the view: it says
`passkey`). `verifyGet`: the id, client data, rpIdHash, UV, the signature over `authenticatorData || SHA-256(clientData)`
(DER ECDSA) by the kept key, the counter never back (0 and 0 pass: Apple's keep none). remote.ts: `pair` gives the new
device `regUntil` (10 minutes) when passkeys are on; `passkeyOffer` (stable address, no key yet, in that time),
`passkeyOptions` and `passkeyRegister` (once: `regUntil` goes); `passkeyChallenge` (32 random bytes, single use, 60 s,
taken before the check, so a failed check uses it too; with `pin`: `pinFallback`, the setting and a PIN), `passkeyUnlock`,
`passkeyPin` (`pinIs`, a wrong one counted as `/pin`'s: `wrongPin`). `deviceLocks(id)`: on, running at a stable address,
the device has a key. main.ts: each socket of such a device starts `locked` (core's Conn): it gets `{ ev: 'locked', pin }`
and nothing else (`send` drops all but `LOCK_EVS` and the answers to the calls it made while locked: `asked`), and only
`UNLOCK`'s calls (ping and the three above), even if remote access stops meanwhile; `unlocked` then says hello, its asks
and notices, as a new page, and the page (api.ts) emits `open` once that state comes, so its terminals attach again, its
view is told and its lists come. `c.at`: its last call (set as it connects); a call after `idleMs` locks it first, and
`idleLock` (on `remoteTick`, every 15 s) locks an idle one at once; `lock` takes it off its terminals (no responder left
waiting on it). A locked page opens without a signature only when its lock is gone for good (`lockGone`: passkeys off, or
its passkey gone), at its next call or tick. `/rpc` with a locking device's cookie: 423. Stop (`remoteStop`) closes every
remote socket (`onStopped`, main.ts' `farSocks`): My domain's connector and Tailscale's serve outlive it. The page asks
for its challenge before the tap (api.ts `passkeyReady`, as the lock card or the offer shows; 50 s): Safari runs WebAuthn
only close to a tap. The page (App.tsx): `UnlockForm` on the splash (or over the window, `.lock-over`, when it locks mid-session) runs
`api.ts`' `passkeyUnlock` (`navigator.credentials.get`, `allowCredentials` its id), *Use PIN instead* opens PinForm on
`passkeyPin`; the `passkey` event's offer shows a bar, *Set up* runs `passkeySetUp` (`navigator.credentials.create`,
rp the page's host, `userVerification: 'required'`, `residentKey: 'discouraged'`). Settings › Remote access › Devices:
*Unlock with a passkey*, *Allow the PIN instead*, *Lock again after*. Tests: `test/passkey.test.ts` (a software P-256
authenticator).

Answer only (D7, `settings.remoteLevel`: a page with the link's token, a quick tunnel's tab, and what a device starts
with as it pairs; `SavedDevice.level`, the Mac's Devices › *Answer only* / *Give full access*: `remoteDeviceSet`, FROM,
REMOTE_NO and AGENT_NO; unset: full, today's rules). `levelOf(device)`: the device's, else the session's; a device no longer paired (revoked or expired while its Laki AI
ask runs) is answer. main.ts' `call`:
after REMOTE_NO, at answer `answerNo` lets only `ANSWER`'s methods through, an allowlist (as S5's for agents): reading
(the view, `screen`, diffs, files, turns, chats, PRs, extensions' and workflows' reads), answering (`answer`,
`aiAnswer`, `alertAnswer`, `widgetToolAnswer`, `flowAnswer`, `secretGive`), `voiceText` (the mic: words written down,
nothing sent, as Telegram's Answer), `send` to an agent tab only (`sendOk`:
`resolveTarget` as `send` does, `tracked`, never `enter: false`, never a tab that `tabNeverAsks`, never a line that starts with `!`: the agents' shell
mode, nor one that would once `typeInto` strips its controls: `bangLine`, `bangNo` and `noKeys`) and its draft (`tabDraft`),
Laki AI (`aiAsk` and its chat's own), `wsNew` and `tabNew` with an agent profile (`newOk`: no `cmd`, no `kind`,
no key outside `NEW_KEYS`, no mode that `neverAsks` nor a profile that does (`startsAskless`, as `clientNo`), no `sandbox: false` nor a profile with it, a prompt as `sendOk`'s text; `agentOf`: tabNew with no profile is a shell), `wsSet`'s `name`, `color`, `pinned` and
`railPin`, `timer`, the reminders; the rest refused (*answer only from here …: do that on the Mac itself, or give this
device full access there*). Every api method is in `ANSWER` or `ANSWER_NO`, checked as the daemon loads, so a new one is
classified before any test runs. The HTTP `/rpc` of a remote page calls with a Conn of its own (`remote`, its `device`),
and Laki AI's tools for a remote ask (`aiAsk`, `aiAnswer`'s rpc) go through that Conn's gates, REMOTE_NO and the level;
a message queued behind another's ask keeps its sender's rpc and runs with it (ai.ts `drain`: one sender's in a row as
one ask, main.ts `aiRpcOf` one rpc per caller: the Mac's, each remote socket's). The page's view has `remote.level` (main.ts'
`send` adds it per remote connection; the Mac's view has none; a page that asks for patches, P2, gets them diffed
against its own masked, leveled view): menus.ts keeps only the items that level may do (by
label), the rail only the Board, the Calendar and AI, and the terminals take no keys (`api.answerOnly`,
`disableStdin`). Tests: `test/api.test.ts` *D7*.

`main.ts` `page`: any GET serves a file of the built renderer (`out/renderer`: the folder with `assets`, never the dev
`src/renderer`; or `LAKI_PAGE`) whatever the
Origin: the files hold no secrets. Paths that leave the folder, or don't decode, are 404. The CSP's
`connect-src 'self'` lets the page reach its own daemon over `wss://`.

Through Tailscale (`via: 'tailscale'`, Settings' *Address* › *Tailscale*, `remoteAuth`; `remoteTsPin`, `remoteFunnel`): `tailscale serve
--https=443 http://127.0.0.1:<port>` (`funnel`: `tailscale funnel`, the internet, refused without `pin`) in the foreground (`publisher`, the same child-process shape as `cloudflare()`:
its URL, `TAILNET_URL`, from its output; stopping it unpublishes), after `tsReady` (`tailscaleBin`: PATH, else the
Mac app's `TAILSCALE_APP`; `status --json` Running; its online `Peer`s as the view's `peers`: 0 is Settings' warning, since a Mac can't reach its own tailnet address). No email; `open` never; a PIN if asked. The origin and token
checks are as for cloudflared.

Headless (`docs/headless.md`): the CLI's `serve` imports the daemon into its own process (or uses one running), then
`remoteStart` (`--tailscale [--pin]`, `--cloudflare --mail|--pin|--open`, `--hours`), prints `remoteText`, and stops
the daemon when remote access ends (a service's `Restart=always` starts it again, a new link: `laki remote`). Main's
`--headless` (first thing in `src/main/index.ts`: `spawnSync` of `cli.js serve` with `ELECTRON_RUN_AS_NODE`, before
Chromium touches a display) makes `Laki.AppImage --headless …` work with no X server and no `--no-sandbox` (tried in
Docker: `scripts/linux.sh`'s image without Xvfb). It passes `LAKI_HEADLESS_PARENT`: `serve` stops when its parent goes
(a kill of that pid alone), remote access with it.

The page's outbox (`renderer/src/outbox.ts`; the Mac's window's too, below): a `send`
or an `answer` whose call fails as the socket goes down (`not connected`, `disconnected`) or gets no reply in `OUT_WAIT`
(15 s) is kept, mirrored to sessionStorage (ids, the text and its send's switches; gone with the tab), and shown by
`OutboxStrip` with *Not sent yet* and Cancel; the call answers `{ kept }`. Each carries a client-made `cid`. With the next
view after a reconnect (`outFlush`), `outReplay` sends them in order: a message as typed; an answer only while its ask
still waits (its tab waiting since the same `needAt`), else dropped with *This question was already answered or is
gone*; one past `OUT_MAX` (30 min) dropped and said; the socket failing again stops it there. The daemon (`main.ts` `once`)
keeps the last 100 `cid`s of each paired device, else of the remote connection, else one list for the Mac's windows
(`app`, so a replay on the socket after a reconnect counts) and one for `/rpc`, with their call: a repeat gets the first
one's answer and isn't done again; a call that failed is forgotten. Nothing else is kept.

The Mac's window (`outDesk`, api.ts as it loads with the bridge): the same outbox while its daemon reconnects (a restart,
an update): `send`, `answer` and `wsNew` (`callKept`) whose call fails as the socket goes (no `OUT_WAIT` there: a call may
take long) wait at most `OUT_DESK` (2 minutes), flushed in order as the next view comes, a stale answer dropped as above;
the strip (now in every window) says *Reconnecting · n actions queued*, then *Sent now that Laki's daemon is back*.
Anything else (rm, merge, ship…) is never queued: the socket's failure is said at once (`reconnecting`: *Laki's daemon is
reconnecting: not done*), the caller's toast. Tested in `test/units-more.test.ts`.

Handoff (macOS, `settings.remoteHandoff`, off unless true: Settings › Remote access › *Offer on my nearby devices*): the window sends
the view's `remote` address (`url`, `via`, `host`; none while off or stopped) over the `handoff` IPC; main's `handoffUrl`
(guards.ts, pure: `test/main-guards.test.ts`) keeps only a lasting one (Tailscale's, My domain's; never a quick tunnel's),
https, with no # (the link's token or PIN), query or credentials. `handoffNow` offers it (`app.setUserActivity`,
`NSUserActivityTypeBrowsingWeb`) while a Laki window has the focus and Recording mode is off (the badge IPC's), and
`invalidateCurrentActivity` otherwise: remote access stopped or moved, Recording mode, Laki in the background. A paired
device gets in with its cookie; another sees the PIN page. ponytail: not tried across two devices yet.

M27: Laki AI's answer stays in the phone's talk pill (speak.ts `pillAnswer`: plain, 600 characters) till a tap or the next recording, and is read
out (`speakable`, `utter`) with Settings › Voice › Speak Laki AI's answers, never in Quiet or Recording mode. The phone's talk button (M22): a short phrase that names a waiting window's choice answers it (`popupAnswer`, remote's
`answer` level), *Picked: …*; a sentence still goes to the agent, a form never by voice (docs/dev/renderer/agents-windows.md). M24: while it listens, after `QUIET_MS` of nothing (talk.ts
`quietWatch`, the Mac bar's `FLAT` and `quietSay`), its pill says *I can't hear you* with the input's name, gone as it
hears something.
