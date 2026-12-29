### Remote access on the local network (M54)

**The design, and why.** The daemon stays on 127.0.0.1. `lan.ts` opens a second server only while the mode runs: HTTPS,
bound to one private IPv4 address of this Mac (`lanIp`: Wi-Fi's or a cable's, never a VPN's or a container's; none: it
doesn't start), in front of the daemon as cloudflared and tailscale serve are. So the origin check, the link's key, the
PIN, its tries and waits (`remotePin`), the end-to-end seal (S14) and *Allow* on the Mac for a page whose code isn't pinned
(`quickHeld`) are remote access's own, not copies.

- **Never clear text.** Plain http would send the page's code and the PIN readable to the whole network, and a browser
  gives an `http://<IP>` page no `crypto.subtle`, which the seal needs. An `https` server ends a plain http connection.
- **The certificate** is self-signed, made by the system's `openssl` (macOS has one; none: it says so and doesn't start)
  into `<data>/lan` (0700; the key 0600; in DATA_SECRETS, not in BACKUP_KEEP). It's kept while the address is the same and
  it has a month left, so a browser's exception and an installed certificate hold. It must be a CA for iOS to list it
  under Certificate Trust Settings, so its critical name constraints allow this one IP and no DNS name, `pathlen:0`: a
  phone that trusts it trusts it for nothing else, even if the key leaks.
- **Browsers** (tried 2026-12-29): Chrome (desktop; Android's has the same network code) opens the page after its
  warning, and then `wss://` to the same address works, `crypto.subtle` too. Safari on iOS 27 (the Simulator), with the
  certificate trusted: page, `crypto.subtle` and `wss://` work. After *visit this website* alone, Safari is known to
  refuse the WebSocket; that path wasn't tried, so Settings asks an iPhone to install the certificate (by AirDrop: it comes
  from this Mac, not from whoever answers on the network). Settings shows its SHA-256 to compare with the browser's.
- **What passes** (`lanNo`): this address' own `Host` only. Until the link is opened with its PIN, the page's files (`/`,
  `/assets/…`, a file at the root) and `POST /pin`; everything else is refused at the door, the daemon never sees it.
  After it, anything but a GET and every WebSocket must name the page's `Origin` (the daemon takes a call with none from a
  program of this Mac's); then the daemon's own checks. What a client says of its address (`x-forwarded-*`, `cf-*`,
  `tailscale-*`) is dropped and the socket's put in its place.
- **It ends** with Stop, its time, a day's wrong PINs, no device for a while (T10), Laki's quit or restart (`keepRemote`
  never saves it), its server failing, and when this Mac leaves that network (`lanHere`, each `remoteTick`). Nothing
  starts it again by itself; each start has a new key and PIN. The port is 4870, or any free one.
- **Not a stable address** (`stable`): no paired devices, no passkeys, no service worker.
- macOS's firewall, when on, asks once whether *Laki Node* may take connections.

The rig's daemon never opens this Mac's own address: only `LAKI_LAN_IP` (a loopback stand-in; `test/lan.test.ts`).
