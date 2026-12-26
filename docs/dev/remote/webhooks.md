### Webhooks

`inbound.ts`' server (`hookServe`, once `settings.inHooks` has one; `hookStop` at shutdown): `127.0.0.1`, a random port,
never the daemon's; only `POST /hook/<name>` (404 else, `/rpc` too), `BODY_MAX` 1 MB (413), `RATE` 60 signed ones a minute per hook (an outsider's unsigned ones don't count)
(429 with Retry-After). `FAILS_MAX` 30 failed checks in a minute (`fails`, `LAKI_HOOK_MINUTE_MS` in tests) close the hook
till that minute ends: every request 429 with Retry-After before its body is read or hashed (`req.destroy()`), a signed
one too; logged once a minute with the count refused. `hookList` adds each hook's `last` `{ at, code }` and `refused`
`{ at, code, why }` (`signature`, `replayed`, `too many`, `locked`, `over 1 MB`), in memory only, dropped by `hookRm`:
Settings › Webhooks' row. Each request's check (`signed`, `timingSafeEqual`): `github` `X-Hub-Signature-256`
(`sha256=` + HMAC-SHA256 of the raw body), `linear` `Linear-Signature` (its hex), `key` `X-Laki-Signature` (`sha256=` +
HMAC-SHA256 of `<X-Laki-Timestamp>.<raw body>`, the timestamp as sent) when sent, else `X-Laki-Key`; a `key` hook with
`signed` (InHook; a new `key` hook's unless `hookAdd`'s `signed: false`, or Settings › Webhooks' *Signed only* through
`inHooks`) refuses the key alone. A failure 401, logged once a minute per hook (`told`), never the secret or a signature. A copy runs nothing (`replayed`, 409): GitHub's `X-GitHub-Delivery` (required: none or empty, 409) and its
`X-Hub-Signature-256` (a captured body sent under a fresh delivery id is still a copy) and
Linear's signature once each within `REPLAY_MS` (10 minutes), Linear's `webhookTimestamp` within it, a `key` hook's
optional `X-Laki-Timestamp` (Unix ms or seconds) within it and `X-Laki-Id` once within it (with no timestamp, a copy after that runs);
a signed one's timestamp required and its signature once within it (a copy with another `X-Laki-Id` is still refused); `<data>/hook-deliveries.json` (0600)
keeps them through a restart (`test/inbound.test.ts`). Then `webhook` `{ name, event, body, project? }`, 202. `hookAdd` (a name,
`NAME`; a kind; a project) keeps its secret by keychain.ts as `hook:<name>` (the Keychain where it's on, warmed at the start with the other names; else `<data>/hooks/<name>`, 0600, and a file from before is moved in as it's read; each read as the server starts, so a wrapped one unwraps as the window connects; one still locked, Laki's window closed and it not allowed With Laki closed, answers 503 `locked` and says so in the log, not as a bad signature; never state.json) and returns it once;
`hookSecret` reads it again, `hookRm` drops both, `hookList` the hooks with their local and public URLs. `hookExpose`
refuses while a `key` hook isn't signed (its secret in every request) unless `unsigned: true` (Settings asks first); while exposed without it, a `key` hook added or unsigned since is signed only (`pub.unsigned`);
remote.ts' `hookPublish`, a quick cloudflared tunnel to that port (`cloudflare`) or `tailscale funnel --https=8443`
(`tailscale`, funnel, `HOOK_PORT`: remote access over tailscale keeps 443; the URL says `:8443`), its `url`, `down` when
it went; 8443 held by another serve: tailscale refuses it and the error says how to find that one. All four but
`hookList` refused from an agent (`AGENT_NO`), and over remote access (`REMOTE_NO`). Settings › Tunnels › Webhooks
(SettingsConnect.tsx `WebhooksSection`). R185: what you exposed stays so: state.json's `hookPub` (how, the
address, the port; this Mac's alone, dataBackup.ts `MACHINE`; gone as you turn it off or the last hook goes). `hookServe`
listens on that port again (taken: another, logged), and `exposeAgain` starts the tunnel after a restart or its own end, `AGAIN` apart,
not in safe mode. A quick tunnel's new address is a notice, once each; down past 5 minutes, a row in Settings' health (`hooksDown`).
