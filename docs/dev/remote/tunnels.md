### Tunnels

Expose to the world (`remote.ts` `tunnelStart`): `cloudflared tunnel --no-autoupdate --url http://localhost:<port>
[--allowed-mail=<m>…]`, a Cloudflare Quick Tunnel (`--no-autoupdate`: cloudflared's own updater restarts it, every
`cloudflare()`'s); the URL is the first `https://<name>.trycloudflare.com` in its
output that isn't `login.`. No emails: public, anyone with the link (the popup's default). Emails need
cloudflared 2026.9.3+ (`MAIL_VERSION`) and are kept in `settings.tunnelMails`. Tunnels run in the daemon (`tunnels`, in `WorkspaceView.tunnels`) and are kept in `state.tunnels`
(`keep`: ws, port, mails, until, host and `via`, the last url): stopped by `tunnelStop`, past `until` (`hours`: `SHARE_HOURS`, unset
8, 0 none; `tunnelTick`, every 15 s) and a workspace's teardown, gone from state then; shutdown (`tunnelsDown`) stops their
cloudflareds and keeps them, and `tunnelsBack` (main.ts, after `reapChildren`) starts each again whose workspace is live
and whose time hasn't passed. One that ends on its own, or can't start (not its first start: that error is
`tunnelStart`'s), is `again`: `down` (why, in the view: the popup's *Reconnecting*, the globe dimmed) and `AGAIN` later
(2, 5, 15, 30 s, then each minute) started again; a quick one's new URL broadcasts `tunnel` (`was`: the one before;
App's toast, *Copy it*). ponytail: no health check of a cloudflared that stays up but reaches nothing; it reconnects
its own edge connections.
Permanent ones (`host`; `settings.tunnel` `{ name, domain }`, Settings › Tunnels' `TunnelsSection`, `tunnelCheck`; the
popup's *Address* when `cloudflared`'s `named` is there): a locally managed named tunnel of yours (`cloudflared tunnel
login`'s `~/.cloudflared/cert.pem`, `tunnel create`'s `<id>.json`), `hostOf` (one label, `LABEL`, under the domain:
Cloudflare's universal certificate covers one level), `routeDns` (`tunnel route dns <name> <host>` once, never
`--overwrite-dns`: a record that's another's is refused), then `connect`: one cloudflared for all of them, `tunnel
--no-autoupdate --config <data>/cloudflared/ingress-<pid>-<n>.yml run <name>` (an ingress rule per hostname, then 404; a
file each, so the one before keeps its own), up at `Registered tunnel connection`, started again as the list changes (the
`key`) or when it ends (`connDown`, `AGAIN`). R19: a change starts the new one beside the one before (`prev`), which
serves till the new one registered, then `retire` stops it `CONN_GRACE` (1.5 s) later, or `OVERLAP_MAX` (10 s) after the
start if the new one is slow; a new one that fails while the one before runs goes back to it (`connDown`); `tunnelsDown`
stops the draining ones too;
`url` is `https://<host>` and stays. A tunnel's `via` is the named tunnel its record goes to: after another name in
Settings, `connect` leaves the others out, `down` (*stop it, remove that record…*). A random start on a port a permanent
one has is refused, as the other way round; the hostname is checked free again after `routeDns`. Who gets in is Cloudflare Access's (your dashboard): Laki sets none, and the popup
and Settings say so. An agent's `tunnelStart` with `host` is refused (main.ts `agentNo`; `tunnelStart` in `FROM`); S7: any other of an
agent's asks you in the app first (main.ts `exposeAsk`, *Expose localhost:<port> to the world?*), unless the project
has an `expose`, which `exposeRule` holds every caller to (only those addresses and domains, a bare domain as `*@` it;
never anyone with the link); a
remote client can't change `settings.tunnel` (`REMOTE_KEYS`). Resources' *Permanent tunnels* row stops them all
(`tunnel:named`). Tested in `test/tunnel.test.ts` (the fake `test/cloudflared`'s `tunnel list`, `route dns`, `run`).
Every `publisher` child (cloudflared, tailscale serve or funnel) runs in a process group of its own (`detached`) and is
stopped as one (`group`): Tailscale.app's Install CLI puts `/usr/local/bin/tailscale` on PATH as a sh script that runs
the app's binary without `exec`, and a SIGTERM to the script alone left that serve holding port 443 (the next start:
*listener already exists for port 443*, which `tailscale()` now follows with how to find it). Each is in
`<data>/children.json` (pid, `ps -o lstart=`, its binary) while it runs; `reapChildren`, as a daemon starts, SIGTERMs the
group of those still running with the same start time and command (a crash or a kill -9 left them) (L14). A foreground
serve's config goes with its process: `tailscale serve --https=443 off` can't remove it. One per workspace and port.

Shared tabs (`remote.ts` `shareStart`, `daemon/share.ts`; the app's *Share live view…*, *Shared live view* once on): a tab as a view-only page at `<tunnel>/s/<uuid>`. The pages
have their own `node:http` server on 127.0.0.1 (`shareServe`: `/s/<id>`, `.md` (`?download`), `.json?v=`; anything
else 404), so the one tunnel (`cloudflare`, no mails, Resources' `share`) never reaches the daemon's API; both start
with the first share and stop with the last (`stopShares`: a tab, a workspace's teardown, a closed tab, Resources,
shutdown). In memory only (`shares`), like tunnels; the view's `TabView.share` is `{url, until}` (`shareLink`):
`hours` (`SHARE_HOURS`) sets `until`; `shareTick` (every 15 s) and a reader's next ask stop one past it. `shareRead`
(at most every 1.5 s, on a request): claude's or codex's transcript (`tailOf`, the meters' too: `transcriptOf`, the tab's
account's folder, else the agent's own, a chat looked for every 10 s at most (2 minutes once it's been missing a minute; a turn's end looks at once), a new one at once; read on from `pos`, whole lines, `SHARE_READ` at
most; none on a host; into `said` by `chatOf`), else `screen` (5000 lines); a change bumps
`v`. `shareMd` (Copy, Download), `shareBody`/`sharePage` (`shared/markdown.ts`' tree, every string escaped, links
http(s)/mailto only, a picture as its link; a CSP with a nonce, no inline styles, `img-src data:`); what was said goes
through `redact` first (L9: `SECRETS`' token shapes as ••••); the page asks `.json?v=` every 2.5 s and swaps `main`
(a LIVE badge, ENDED or OFFLINE when it can't; chat bubbles, the prompts on the right; `#latest`, *New below*,
when something comes under where the reader is; a footer). Its `sub`: *Live · view-only · updates as it goes*.
Tested in `test/share.test.ts`.
