### Servers (X10, a spike)

`servers.ts` reads another Laki through its remote access, read only, into the sidebar (`RemoteServers.tsx`
`ServersSide`: each server's projects and workspaces with their agents' state, its asks with *Open*) and Settings ›
Remote access › Servers (`ServersSection`: add by its link and PIN, remove). `serverAdd` trades the link's one-time
key for a token of its own as a page's `/pin` does (its PIN if it has one), keeps `{ id, name, url }` in
`state.servers` and the token and the link's secret in the Keychain (`server-<id>`, never in state.json or the view).
Each server: a `ws` socket dialed by the daemon with the server's Origin, its salt in clear then every frame sealed as
its page's (`e2e.ts` `channel(keyOf(secret, salts), PAGE)`), `{ auth: token }` first; each `state` view read into a
`ServerSnap` (`snapOf`: projects, live workspaces by `wsShown` with waiting > running > idle from their tabs, waiting
tabs' asks, S28: `redact`ed, and their text `waits for you` in a `masked` view: an agent's, the CLI's, a phone's); a view older than `SERVER_API` is `update` ("Update Laki on <server>"). A drop or a refusal: `down`, its
lists emptied (nothing stale shows), dialed again in 30 s (`LAKI_SERVERS_RETRY_MS`). Tests dial a tunnel's origin on
this Mac (`LAKI_SERVERS_DIAL`, 127.0.0.1 only): `test/multi-daemon.test.ts`, two daemons.

What the spike found, and what two-way would need:
- **The window can't dial it.** Remote access checks its page's Origin; the app's is `app://laki` and a browser
  can't set another. So the daemon dials and the window reads the snapshot; a live terminal or a diff would need a
  proxy for each over the window's own socket (a stream per server and tab).
- **Cloudflare Access.** A tunnel for one email puts Cloudflare's sign-in in front: a daemon has no browser to pass
  it. It works where nothing stands in front (anyone with the link, Tailscale, a LAN); one email would need a
  Cloudflare service token, which remote access doesn't make yet.
- **A view a change.** Each change sends the whole (masked) view; `?patch=1` (P2) would cut it, `apply` in the
  daemon.
- **Writes.** An answer, a message or Stop would go through the server's own gates as its paired device (its level:
  Answer or Full); the window would need each id kept apart from its own (a server's workspace isn't this daemon's),
  so every call by id would carry the server. Asks *Open* its page in a Browsers tab instead.
- **Needs you** shows them under the server's own head, not merged into this Laki's list (`NeedsList` sorts tabs of
  this daemon's view).
