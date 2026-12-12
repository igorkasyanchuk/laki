# SSH hosts, tunnels and remote access: how they work

Split by topic, word for word: read the file for the part you change, and keep it up to date with the change.

- [SSH hosts](remote/ssh-hosts.md): A project with `host` (`projectAdd` `host:path`, `REMOTE` in `shared/types.ts`:
- [Tunnels](remote/tunnels.md): Expose to the world (`remote.ts` `tunnelStart`):
- [Webhooks](remote/webhooks.md): `inbound.ts`' server (`hookServe`, once `settings.inHooks` has one;
- [Remote access](remote/remote-access.md): T10, off by itself: `remoteSeen` (main.ts:
- [End to end (S14)](remote/end-to-end.md): `e2e.ts` (node:crypto) and the page's `renderer/src/e2e.ts` (WebCrypto):
- [The page pinned (#P1)](remote/the-page-pinned.md): `shared/pins.ts`. main.ts `pinsNow`:
- [Servers (X10, a spike)](remote/servers.md): `servers.ts`: another Laki's workspaces and asks, read only, through
  its remote access, sealed as its page; what two-way would need
- [What's open (Settings › Security)](remote/what-s-open.md): `shared/whatsOpen.ts` `whatsOpen(view, settings, clients)`:
