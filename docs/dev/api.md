# The API and MCP: how they work

Split by topic, word for word: read the file for the part you change, and keep it up to date with the change.

- [API (1 of 6)](api/api-src-daemon-main-ts-api.md): `src/daemon/main.ts` `api`:
- [API (2 of 6)](api/api-when-everything-is-done-settings.md): when everything is done (`settings.whenDone`:
- [API (3 of 6)](api/api-backup-and-restore.md): Backup and restore (dataBackup.ts:
- [API (4 of 6)](api/api-expose-to-the-world.md): expose to the world: `cloudflared` (its version, none when missing;
- [API (5 of 6)](api/api-widgets-and-schedules.md): widgets (below):
- [Split](api/split.md): `splitPlan` (laki split --dry) and `wsSplitApply` (--apply, Ship's Split into stack…):
- [API (6 of 6)](api/api-the-agent-browser.md): the agent browser: `browse` (`ws`, `op`:
- [main.ts' guards, asks and search, in modules of their own](api/main-ts-guards-asks-and-search-in.md): `wsGuard.ts`: the sockets' and sealed calls' guards;
- [MCP](api/mcp.md): `src/cli/mcp.ts`, `laki mcp`:
- [Per-tab tokens (S12)](api/per-tab-tokens.md): `whoCalls` names a caller by its socket's process (`peerOf`);
- [The app's token (S1)](api/the-app-s-token.md): daemon.json's token says nothing of who calls:
- [Trusted clients (T1)](api/trusted-clients.md): S1 refuses a caller in no tab with no terminal (`core.WHO`):
- [Every method is classified (S5)](api/every-method-is-classified.md): **A new method must be classified**, in one place:
- [No daemon started from a tab (S4)](api/no-daemon-started-from-a-tab.md): A sandboxed claude runs `laki *` outside its sandbox (core.ts' `excludedCommands`), and the CLI honours `LAKI_HOME`:
- [MCP tool groups](api/mcp-tool-groups.md): `shared/tools.ts` `GROUPS`:
- [#5: shared MCP servers (`POST /mcp/<id>/<tab>`)](api/5-shared-mcp-servers.md): `daemon/mcpShare.ts`:
- [One daemon per data folder](api/one-daemon-per-data-folder.md): main.ts `takeLock` (top level, before anything else):
