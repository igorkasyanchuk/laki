# Scans, schedules, notifications, updates and meters: how they work

Split by topic, word for word: read the file for the part you change, and keep it up to date with the change.

- [Scans](scans/scans.md): issue.labeled (`inbound.ts` `issueTick`, 60 s):
- [PR scans and switches](scans/prs.md): `gh pr view <branch>`, `scanPRs`, `prLists`, `autoPR`, `autoLand`, the merge queue;
- [PR checks and descriptions](scans/pr-checks.md): Re-run (`prRerun`), Update description (`shipBody`), required checks (`requiredOf`);
- [Disk (Settings › Resources)](scans/disk.md): `resources.ts` `diskScan`; Laki's own work (`toolStop.ts` `ownWork`):
- [A folder that doesn't answer](scans/folder-facts.md): `folderFacts.ts`, a project on a network disk.
- [Scheduled tasks](scans/scheduled-tasks.md): `schedule.ts` `scheduleSet`, `scheduleTick` (every 30 s), `runSchedule`;
- [Notifications](scans/notifications.md): Out loud (Settings › Voice › *Speak asks*, *Speak when done*:
- [A terminal that asks](scans/shell-asks.md): `shellWaits.ts`, a shell or a script stopped at [y/N] or a password.
- [Telegram and Slack: what came late, albums, bots](scans/messenger-more.md)
- [Updates](scans/updates.md): `src/main/update.ts` (main) and `src/shared/update.ts` (pure, tested in `test/update.test.ts`;
- [Usage](scans/usage.md): Laki AI's OpenRouter credits (ai.ts `aiCredits`, `Usage.tsx` `creditsPart`;
- [Meters](scans/meters.md): Claude's status line (`settings.statusBridge`, on unless false;
- [Outbound proxy](scans/outbound-proxy.md): `src/daemon/outProxy.ts`:
