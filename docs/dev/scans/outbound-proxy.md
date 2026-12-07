### Outbound proxy

`src/daemon/outProxy.ts`: Settings › General › *Outbound proxy* (`settings.outProxy`, `http(s)://[user:password@]host:port`;
unset or `''`: the launch environment's). `outFetch` (main.ts, as the daemon starts) wraps `globalThis.fetch` once and
reads the setting at each call, so every daemon fetch (Laki AI, Usage's prices and plan limits, phone pushes, Telegram,
widgets', agents' versions…) goes through it from the next request on; nothing goes into `process.env`, so terminals and
agents keep theirs. Each call gets a `dispatcher`: node's own undici `Agent` class (its global dispatcher's constructor,
`undici.globalDispatcher.2`, `.1` before node 26; none when it isn't an `Agent`, as under `NODE_USE_ENV_PROXY`) with a
`connect` that opens a CONNECT tunnel (TLS to an https proxy, `Proxy-Authorization: Basic` from the URL's user and
password), then TLS to the site inside it for an https one; one cached per URL. `localhost`, `127.*` and `[::1]` go direct.
A proxy down, refusing (not 2xx) or slow (30 s) fails the request as `through the outbound proxy host:port: why` (its
`cause` kept, the password never in it) and a log line; nothing falls back to a direct connection. `outProxyOk`
(main.ts' `settingsSet`) checks the value; `maskSettings` masks its password (`http://•••@host:port`), sent back
unchanged is kept. A value with a user or password (userinfo) is kept out of `state.json` as the webhook's URL is
(envKeys.ts' `proxy:out`: whole, null in the file and its dated copies, restored on load, dropped as it's cleared); the
store not giving it back (`outProxyUnread`): every request fails and says so, never direct. Agents can't set it (`AGENT_SETTINGS_NO`), nor remote access's page (`REMOTE_KEYS`). netAddr's
`getPublic` (a page's https picture, a quota source's numbers) goes through it too (`proxyVia`: the same tunnel, its
failures in the same words): by name, after the checks a name allows (https only, no private or loopback IP literal, no
localhost name, none this Mac resolves to a private address); the address the proxy resolves isn't pinned, accepted as
the proxy is the user's own exit. Unset, it pins the address it checked, as before. Tested in `test/outproxy.test.ts`
and `test/net-addr.test.ts`.
