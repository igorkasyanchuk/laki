### One Laki at a time, and Settings › Notifications

`src/main/single.ts` is index.ts' first import: a second start of Laki (its Dock icon while another copy runs, `open`, a
launcher) hands over to the one running (its `second-instance` brings the window forward) and ends there, before the rest
of main loads (only the shared chunks): `app.exit()` before the message loop runs ends it in ~110 ms, where `app.quit()`
waited for ready and loaded all of main (~350 ms). macOS may still front it for a moment: floater.ts' `did-resign-active`
waits that out. A start as node or `--headless` takes no lock (index.ts' own).

`SettingsNotify.tsx` (`NotifySection`, out of Settings.tsx for `SETTINGS_MAX`): Quiet, macOS notifications and their
sounds, the per-event table (macOS, card, phone, sound), the window's edge glow and the Dock's bounce; it saves through
Settings' own `set` (settingsSet), Quiet through the `quiet` it's handed.
