# SSH hosts, tunnels and remote access: how they work

Split by topic, word for word: read the file for the part you change, and keep it up to date with the change.

E24, E28: a button in any page (every `src/renderer/src/*.tsx` but `Settings*.tsx`; a wrapper's names typed `'a' | 'b'` too) that calls a `REMOTE_NO` method would show on a phone and
only fail there. `test/docs.test.ts` finds each such call; `test/remote-calls-baseline.txt` has the ones a phone never meets,
each with why (most: drawn only with `bridge`, the app's window). A new one: gate it, or change the method's class (gates.ts).

- [SSH hosts](remote/ssh-hosts.md): A project with `host` (`projectAdd` `host:path`, `REMOTE` in `shared/types.ts`:
- [Tunnels](remote/tunnels.md): Expose to the world (`remote.ts` `tunnelStart`):
- [Webhooks](remote/webhooks.md): `inbound.ts`' server (`hookServe`, once `settings.inHooks` has one;
- [Remote access](remote/remote-access.md): T10, off by itself: `remoteSeen` (main.ts:
- [On the local network (M54)](remote/local-network.md): `lan.ts`: an HTTPS door on this Mac's address, a PIN always; why HTTPS, the
  certificate, what each browser needs
- [End to end (S14)](remote/end-to-end.md): `e2e.ts` (node:crypto) and the page's `renderer/src/e2e.ts` (WebCrypto):
- [The page pinned (#P1)](remote/the-page-pinned.md): `shared/pins.ts`. main.ts `pinsNow`:
- [Servers (X10, a spike)](remote/servers.md): `servers.ts`: another Laki's workspaces and asks, read only, through
  its remote access, sealed as its page; what two-way would need
- [What's open (Settings › Security)](remote/what-s-open.md): `shared/whatsOpen.ts` `whatsOpen(view, settings, clients)`:

M28: a bot asked from Telegram or Slack keeps that chat (`Bot.via`: telegram's thread, Slack's channel and thread, in state.json) and its later lines go there too: a woken turn's `Done:` and a routine's answer (bots.ts `botOut`: redacted, 1,500 characters at most; none under Quiet, none about a workspace Recording mode hides), through `viaHooks` (telegram.ts `tgBotLine` while paired, slack.ts `slackBotLine`).

M30: Slack gets the long-turn and loop pushes (phone.ts `phoneLong`) and remote access's idle warning (`phoneRemoteIdle`) too, as plain posts (`slTaps: false`: no buttons; the idle warning's Keep is the Mac's or the phone's), under the same Quiet, muted, Recording mode and at-the-Mac rules.

C19: a reply under an agent's file in Slack goes into its running turn where its agent takes that (claude's and codex's, unless its profile's Send into the running turn is off: queue.ts `steerable`), else after it (`whenIdle`); the thread says which (_Sent into …'s turn_, _Queued for …_, _Sent to …_).

S75: the phone's talk answers a window's choice by a short phrase (talk.ts `phoneCall`, M22) by itself only when that's plain: one window with choices and no agent waiting. Otherwise the call carries `confirm` (the window's title) and the pill says it and waits for Send now, no 2-second send.

M29: a shared tab closed while its tunnel is checked is refused, and a request whose share was stopped or ran out while the tab was read answers 404 (remote.ts `shareStart`, `shareServe` `over`).
