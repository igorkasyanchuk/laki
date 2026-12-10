### What's open (Settings › Security)

`shared/whatsOpen.ts` `whatsOpen(view, settings, clients)`: one row per way in from outside the window, as the view
has it (remote access and its devices, Telegram when paired and on, each tab's `share`, each workspace's `tunnels`,
the profiles `neverAsks` says never ask) plus `clientList`'s trusted clients: its kind, label, risk (`anyone`: open to
anyone with the link, remote access's `open`, a shared tab, a tunnel with no emails; `full`; `bound`: answer only, a
client bound to a program or kept to projects, Telegram's Answer, a tunnel for some emails; `read`), since, last used,
until, `unused` (last used, or never used and made, over 30 days ago: `UNUSED_AFTER`) and `notBound` (a client neither
bound nor to be on its first use), sorted by risk, then last used. Its act is the method the row's own page calls
(`remoteStop`, `remoteDeviceRm`, `telegramSet { unpair }`, `clientRm`, `shareStop`, `tunnelStop`; remote access and a
client ask first) or, for a profile, the Settings section that changes it: no new daemon method. Nothing secret: no
link, URL, token or PIN (a tunnel by its port, a shared tab by its name). SSH hosts aren't rows: the connection goes out
from this Mac and its one forward (`-L`) binds localhost here to reach the host. SettingsClients.tsx `WhatsOpen` draws
it at the top of Settings › Security (*bind it*: `clientRotate`, whose Allow card binds); ⌘K's *Security: what's open*.
Tested in `test/whats-open.test.ts` (test:fast) and test:ui's `settings-security` (a never-asking profile made for the
shot, removed at the next step).

**Back from the background** (api.ts `Api.resume`, reconnect.ts `onResume`; the remote page only, no bridge): as the page
turns visible or the network comes back (`visibilitychange`, `online`, one resume a second at most), a closed, closing or
stuck connecting socket reconnects now, the backoff's wait (`backoffMs`: 1, 2, 4, 8, 10 s) dropped and its count reset;
an open, sealed one is pinged and dropped as closed (its close's own cleanup: waiting calls fail, the outbox keeps what it
holds for the next view) when no answer comes in `PROBE_MS` (1.5 s: iOS Safari keeps a frozen tab's socket OPEN); one
mid-handshake (the E2E salt, a passkey's lock) is left to finish. The Mac's window (R8) backs off too, 1, 2, 4… up to
60 s, for each connect in a row that never opened (closed before open, or main's `refused`), and stops after `GIVE_UP`
(10, `nextTry`): the splash says so with Retry (`Api.retryNow`; a Restart of another Laki's daemon calls it too), and its
`focus` tries again. The daemon's refused-socket line names the other Laki's bundle (main.ts `otherLaki`). `test/reconnect.test.ts`.
