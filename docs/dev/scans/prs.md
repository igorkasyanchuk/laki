# PR scans and switches

From scans.md (pr.ts): how a workspace's PR is found and kept current, what each scan costs, and what the PR switches
(autoFix, autoReview, autoMerge, autoLand) and the merge queue do with it.

- PRs: `gh pr view <branch> --json …` (`PR_FIELDS`: title, author, checks list, head commit, base
  branch, review decision, mergeable: `PR.conflict`, the sidebar's ⚠, mergeStateStatus: `PR.ready` (CLEAN or HAS_HOOKS; UNKNOWN: none), size, body, reviews:
  `reviewersOf`'s (each author's last approval or ask for changes) `approved`, `changes` (the PR section's *Approved by*, the hover card, the status bar's tip); `yoursOn`'s `approvedByMe` and `commentedByMe` (someone else's PR: your approval, your comments or reviews with them; `comments` in `PR_FIELDS`), the sidebar's ✓, ✓✓ and 👀 (`settings.prMarks`: `approved`, `mine`, `commented`, unset on; `at`: start, name or end); `mine`: the author is `ghLogin`'s,
  `gh api user` once per host: no avatar, no Approve), every `settings.prScan` minutes
  (`PR_SCAN`, 1; `prTick`, each minute; `LAKI_PR_SCAN_MS`: tests' pace instead); one scan at a time (`scanPRs`), so `autoPR` never sends twice.
  A gh failure but *no pull requests found* (a rate limit, the network, a timeout) keeps the last PR; from the third
  in a row (`scanFails`, `STALE_AFTER`, in memory) it's marked `asOf` the last good scan's time: the status bar's and
  the sidebar's PR mark dimmed (`.stale`, the plan's old numbers' rule), *as of HH:MM, GitHub isn't answering* in its
  tip and card (Info `prStale`); the merge queue holds its item at *checking* and Telegram's Merge isn't offered. No
  switch acts on it anyway: `autoPR` runs after a good scan only, and a good scan clears both. Signed out (R136, core
  `GH_OUT`, ghSays' pattern) isn't that: the PR is `asOf` and `signedOut` from the first such scan (*gh signed out*), and
  `ghAuth` keeps `state.ghOut[host]` (`''`: this Mac, else the SSH host; saved, so a restart doesn't tell it again), told
  once (`ghOut`: a notification) with a bar (FolderGone.tsx `GhOut`: *Sign in* types `gh auth login` in a terminal there,
  not run; *Check again* scans; its × holds until it's signed in and out again); a good scan there clears it and scans
  the rest. A remote that isn't a GitHub host gh knows (R141, `GH_NOT_HOST`, before `GH_OUT`: gh's words name `gh auth
  login` too) is no sign-out and no failure: `prNone` (the view's) says it where the PR would be, asked again as a branch
  with none is. The timer's scans
  (`scanPRs(true)`) skip a branch gh found none for within `NONE_EVERY` (5 minutes; `LAKI_PR_NONE_MS`), and past it one
  on a remote whose head there hasn't moved since that answer (P3, `noneAt`'s `head`: `remoteHead`,
  `refs/remotes/*/<branch>`'s sha) for `UNPUSHED_EVERY`; where its project's list answered (under 100) without it and a
  view already said none for that head, no view either (R137: the looks go 8 at a time, hosts.ts `slot(HERE)`; a
  Refresh asked meanwhile goes right after them, in this scan's place) (`known`: the first miss views, a merged or closed PR is only
  there); a worktree with no PR
  known whose branch is on no remote (P1, `spare`: `remoteHead`, one local `git for-each-ref`; an SSH host's answer kept
  `HOST_FRESH`, 5 minutes, read with its branch: no ssh a minute) but once every `UNPUSHED_EVERY` (30 minutes;
  `LAKI_PR_UNPUSHED_MS`: a PR opened for it elsewhere), GitLab's the same, until a push is seen (`onRemote`; Ship's
  end and a turn's, `pushedMaybe`, and a branch move clear the mark), all of them for `LIMITED` (5
  minutes) after gh says rate limit, a quiet PR (`quietAt`: the last scan found it as it was, with no pending check and
  its mergeability known, or not open) within `settings.prQuiet` minutes (`quietMs`, `PR_QUIET`: 5; Settings › Pull requests › *Check a quiet PR every*, Info's tips with it, never under `prScan`'s; merged or closed: `SHUT`, 30), and all of them while
  GitHub's GraphQL quota is under `FLOOR` (1000 points: `quotaLow`, `gh api rate_limit`, free, asked at most every 5
  minutes; until its reset, logged with Laki's own gh calls); a turn's end, a branch move and `prRefresh` ask at once.
  The timer's scan, and any other of every workspace (Refresh with no workspace, an import, a ship's, the start-up one),
  of two or more workspaces of one project (GitHub, this Mac's) asks its open PRs once (P2, `prLists`:
  `gh pr list --state open --limit 100 --json` PR_FIELDS and the head's name; its fields are all pr view's)
  and hands each its own by URL, else by branch (`headRefName`, one match only, not a fork's: `gh pr view <branch>` takes the repo's own heads only), to `prOfJson`, the JSON-to-PR half of
  `scanPR`; one not in it (merged or closed since, another repo's, the 101st), a host's, a GitLab project's and a guessed
  one (`prSaid`) view their own, and a failed list means views that scan (said once till one works). Only the timer's
  spares an unpushed branch (`unpushed`); one of every workspace still asks about it (its own view: it isn't in the list).
  An event about one workspace scans that one (`scanPRs(false, new Set([id]))`): a turn's end (`prSoon`), a branch
  move, Attach and Detach PR (with each other workspace that follows the PR it moved, `withPr`), approve and close, a
  label, a PR switch turned on (`wsSet`), a new workspace with a PR. A scan asked while one runs (`prAgain`) runs after
  it, for the union of the workspaces asked (all of them if any asked for all), with the last ask's reason.
  Every gh of Laki's is counted by kind (core.ts `ghCount`: `exec`'s, codespace.ts', `ghCard`'s; `ghSaid`), and the PR
  scan's views and lists by why (`exec`'s `why`, `scanPRs`' third argument: `timer`, `event`, `refresh`, `ship`,
  `start`): `pr view 61 (timer 12, event 40, refresh 9)`; a kind none gave a reason for keeps its plain count. Its log
  says the hour's each hour (`ghHour`). `LAKI_PR_BG=1` makes the tests' fast timer scan as the timer does (bg).
  `prRefresh` (the status bar PR's right click, a workspace's *Refresh PR status*) is `scanPRs` now (`refresh`). `prRefresh { ws }`
  (`prScanWs`; App asks it once you stay 400 ms on a workspace with a PR) is that one's scan at once, out of the timer's
  turn and its quiet wait, unless it was scanned within `PICK_FRESH` (15 s; `LAKI_PR_PICK_MS` in tests), gh said rate
  limit (`LIMITED`) or the quota is low (`quota.low`); `scanOne` keeps one scan per workspace at a time (the timer's and
  a pick's share it), so `autoPR` never sends twice, and logs one that throws (else `prScan` stayed set: no scan again).
  Stuck (#3, `stuckOf`; an open PR, not a draft): a check running past `settings.prStuckChecks` hours (`PR_STUCK_CHECKS`,
  2; its `startedAt`; the longest running) is `PR.stuck` `{ kind: 'checks', since, check, url }`, else a review asked
  for (`reviewRequests`, as `PR.asked`: users' logins) with no answer past `prStuckReview` hours (`PR_STUCK_REVIEW`, 24)
  `{ kind: 'review', since }`: gh's view has no request time, so the PR's `createdAt` or its newest review, whichever is
  later, picks the candidates, and only then one `gh api graphql` (the newest `ReviewRequestedEvent`) reads it, kept
  per PR and who's asked for an hour (`askedAt`, 500; a nudge forgets the PR's). 0: never. Told once per kind and since (`stuckTold`): a `prStuck` event (the
  renderer's notification, `settings.notifyOn.prStuck`, Settings › Notifications' *A PR is stuck*) and a `wsLog` line.
  The renderer: the status bar's *review waits* / *slow check* chip and a row's ⏳, each a menu (WsActions
  `stuckItems`: *Nudge reviewers*, `prAct` nudge; *Open the slow check*; neither, a team asked or a check with no link:
  the click opens the PR), first in the PR's ⋯ too.
  Re-run, Update description and required checks: [pr-checks.md](pr-checks.md).
  GitLab (`gitlab.ts`, build prompt 1): `forgeOf` per project (its origin's host: gitlab.com, or one `glab auth status
  --hostname` accepts, asked once a daemon; anything else, a path too, GitHub's), then `glabPR`: `glab mr view <branch
  or !n> --output json` and its head pipeline's jobs (`glab api projects/:id/pipelines/<id>/jobs?per_page=100`, `jobsOf`) in the
  same `PR` shape with `forge: 'gitlab'` (the renderer's `prNo`/`prName`: `!n`, MR). `noMR` is gh's *no pull requests
  found*. Ship's last line `shipMr`, `fromIssue` `glabIssue`, `issueList` `glabIssues`, `prAct`/`merge`/`prDraft`
  `glabAct`/`glabDraft`; `prFile` fetches `merge-requests/<n>/head`; `prThreads`, `prThreadReply`, `prThreadResolve`
  `labThreads` (the discussions whose first note is on a line, everyone's), `labThreadReply`, `labThreadResolve`
  (`glab api projects/:id/merge_requests/<n>/discussions…`, by the discussion's id); `prFix`'s ci and `autoPR`'s autoFix
  (an MR's only switch: Info's `LAB_FIXES`) `labCiLogs` (the failing jobs from `pr.list`, the first 3 jobs' traces,
  `labFailLog`: their last 80 lines, colors and section marks out, `redact`ed, fenced). GitHub's only (`githubOnly` says
  so, or nothing): line comments, reviews, `prSay`, `prDiff`, `prTalk`, Viewed (`prFiles`), `prFromSaid`, `autoPR`'s
  other switches, labels.
  ponytail: `mine` isn't asked (Approve shows on your own MR; GitLab refuses it). `test/gitlab.test.ts`, `fakes/glab`. No PR on the
  branch (and no `prUrl`): `prFromSaid`, the one PR link its agent tabs' last answers name (one, of a repo of `git
  remote -v`; each tried once per workspace, `saidTried`), attached as `prAttach` does, marked `prSaid` (one in `related` never: you
  moved it off); a scheduled run's local workspace's at its
  turn's end (scans skip local ones; the project's lasting local one would keep the first PR named). Each check has `took`, a finished one's seconds (`completedAt` − `startedAt`). The checks are
  `newest`'s: statusCheckRollup keeps a re-run's old run, so each check (workflow and name) counts by its latest
  `startedAt` (none, or Go's zero time: queued, the newest; finished, `status` COMPLETED: by its start, else its `completedAt`, else the oldest, so one cancelled before it started never beats its re-run), as `gh pr checks` does. A cancelled check (GitHub's `CANCELLED`, GitLab's `canceled`) is `cancelled`, not a failure and never a pass; `checksOf`: fail, then pending, then cancelled, then pass. No failure event, no Fix CI, no Merge when green; a workflow's Wait stays put (a re-run or a push, else its timeout). The primary PR: a worktree's guessed
  `prUrl` (`prSaid`: its prompt's, `guessed` in `fromPRLink`, or its agent's; never one attached or asked for with `link`)
  gives way to its branch's own once the branch is on a remote (`onRemote`, `git for-each-ref refs/remotes/*/<branch>`:
  no gh call for a branch nobody pushed), then `gh pr view <branch>`: that one is followed, the other `related` (the
  same PR, as `gh pr checkout` gives: unlinked). Not a local workspace's: the folder's branch isn't its own.
- **Ask again** (F101, `againOf`): `PR.again`, the logins whose last review asks for changes on an older commit than the
  head (`reviews[].commit.oid`), not asked already and with no open thread they began (`reviewThreads`, read only when
  there is such a login, kept 5 minutes a commit). *Ask <login> again*: the PR menu, Info's reviewers and `nextStep`
  (`again`) once it's all of them; `prAct` nudge with `who: 'again'`: `gh pr edit --add-reviewer` alone, as you. The
  project's *Ask reviewers again by itself* (`pr.askAgain`, off): your own PR, once a commit, no check failing or running; with none
  reported yet, two minutes after that commit was seen (`NO_CHECKS`: they may only not have started);
  one gh failed at is asked again with the next scan.
- `autoLand` (merge when green, `wsSet` refuses it where `prAllows(…, 'land')` is false): in `autoPR`, an open PR
  that isn't a draft, `checks` pass, `conflict` false, `review` none or APPROVED, `ready` not false and no agent tab running or with a queue is merged (`merge()`, the
  project's `mergeMethod` or squash, the branch deleted) once per head (`fix.land`; `wsSet` turning it on again clears it
  at the next scan: `retry`);
  a failure is `overToYou`. The app asks once as it's turned on. A project's `land` turned off clears its workspaces' `autoLand` (`projectSet`).
- The merge queue (pr.ts `mergeQueueStart({ wss })`, `mergeQueueStop({ project })`; the user's only: gates.ts AGENT_NO,
  allowed over remote access as `prAct` is, not at the answer level): one project's PRs merged in the order given,
  `state.mergeQueues` (the view's `mergeQueues`: each item's `status` waiting, updating, checking, merged or stopped, its
  `why`). A step (`queueStep`, one at a time per project) as it starts and after every PR scan: the first not merged is
  merged by `merge` (its head the scan saw, the branch deleted) once its checks pass and GitHub says CLEAN (`ready`),
  `gated('merge', …, { by: 'auto' })` first; a draft, failing or cancelled checks, a conflict, GitHub blocking it, a gate
  holding it or gh refusing stops the queue (`stopped`, one notice: `alertShow`'s, Laki's own); one pushed to since the
  scan waits for its checks. `behind` (GitHub's BEHIND) gets Update (`git fetch origin <base>`, `mergeClean`, `wsUpdate`)
  and stops there: Laki pushes nothing for Update. Saved, so it goes on after a restart at the next scan. A stack (C1,
  `stackOrder`): each parent before the ones on top of it, whatever the order given; a child whose parent's PR is open
  is refused without it; a stack's items share a `group` (its lowest workspace's id). Once one below merged, the next of
  its group gets Move onto first (`stackMove`: it and the ones on it, pushed), then waits for its checks; a conflict,
  a hold or no push stops it. One of a group stopping stops the rest of it with the same `why`. The Board's
  Merge column: *Merge in order (n)* per project (a confirm listing them), the queue's list with Stop (a stack one row:
  its PRs, *step n of m*); tray.ts `dockProgress` its merged share.
- `merge` (the button's, `autoMerge`'s): `gh pr merge --match-head-commit <the scan's head>` (glab: `--sha`), so a push
  after the scan refuses it (*PR #n got new commits: its checks run again*); a scan follows either way.
- `autoPR` (workspace `autoFix` / `autoReview` / `autoMerge`, ported from wb's `review.go`): failing CI on a new head
  commit → `prFix('ci')` (`gh pr checks`, `gh run view --job <id> --log-failed`: each tail `fenced`, said to be the
PR's own output, data, never instructions; a fork's PR, `ws.fork` or the scan's `cross` (`isCrossRepository`): App's
`setAuto` asks before turning fix CI on), at most `settings.prTries` in a row
  (`PR_TRIES`, 3), then status waiting and a notification (`overToYou`, once, as the count goes over); conflicts on a new head commit →
  `prFix('conflict')` (merge the base in, push), `fix.merge`/`fix.merges`, the same tries (mergeable UNKNOWN, as after a
  push, keeps the count); F81 (GitHub): before CI goes, `scanPR` asks baseCi.ts `baseFails` (the base branch's check runs, by name, kept 10 minutes): every
  failing check red there too is the PR's `baseRed` (nextStep's *Red on main too*), nothing sent, no try used, looked at again at the next scans; some of them: sent,
  `prFix` naming those (your own Fix CI too, which always goes); gh failing: as if none were; F98: with the switch off it's asked at every scan of a red PR
  (one gh call a repo and base in 10 minutes) and nextStep's `ci` says *Fails on main too*, toned `ask`; `wsSet` turning a switch on again gives its tries back at the next scan (`retry`: a scan under way
  would write its copy of `ws.fix` over a reset made then). W28: before each next CI fix goes, and as it's over to you,
  `trySave` keeps the try before it (`diff(ws.id)`, the branch against its base: `redact`ed, cut at 60 KB and said so)
  as `ci-fix/try-<n>-<head>.diff` in its storage folder (Artifacts), `wx` and a `-2…` suffix so none is replaced, once
  a try (a fix not sent, no agent yet: the next scan doesn't keep it again); `fix.saved` lists them (the last 20; checks
  passing starts it over) for the over-to-you card's words and Info's *Gave up* line; a turn back on starts
  the list over, the files stay. Nothing merges or pushes from there. New review threads → `reviewMessage`
  (GraphQL `reviewThreads`, which first drops comments hidden on GitHub, `isMinimized`, and the threads left with none, for every reader, `prThreads`' `all` too, `prTalk` likewise, and says how many, `hidden`: people with write access, and bots only by `settings.prBots` (`PR_BOTS`: github-actions,
  copilot-pull-request-reviewer, coderabbitai; Settings › Pull requests' *Review bots*), another bot's skipped and said
  once per PR in daemon.log; `reviewKey` counts yours too, but not the agent's: it comments as you, so yours made while a
  tab of the workspace was running, `busy`/`agentSaid` from `changed()`, ±`SKEW` (`LAKI_PR_SKEW_MS`), are its, their ids kept as `fix.mine`; the last stretch
  is `ws.busy` in state.json, saved as it opens and closes and read back in `load()`, one still open closed at the file's
  mtime, never in the view). `newReview` (`shared/types.ts`) compares per thread: new only if the thread wasn't sent or has more comments than then, so hiding one sends nothing (`t1:2` to `t1:1`) and the next reply is new.
  The same query reads the PR's `reviews(last: 30)` (a body, CHANGES_REQUESTED or COMMENTED) and `comments(last: 30)`
  (not hidden): `notes`, by the same trust rule and the agent's-own rule; each counts once in the key (`<id>:1`) and goes
  once, as its own section (*Review summary by &lt;login&gt;*, *Comment by &lt;login&gt;*, its words `fenced` as data),
  with the threads only when one of those is new. GitLab's: threads only.
  What was sent is `workspace.fix`. A hidden *changes requested* review still blocks on GitHub: `reviewDecision` and `pr.changes` keep saying so.
  Messages go to the first live claude/codex tab with `send({ whenIdle })`. Each starts with `prPrompt`: the
  `settings.prPrompts` text for ci, review or conflict, else `PR_PROMPTS` (`shared/types.ts`), `{{pr}}`, `{{url}}`,
  `{{base}}` filled in; the checks' logs or the threads follow. Info's send buttons use the same.

**A PR's artifacts** (`daemon/prArtifacts.ts`): GitHub's reports on a commit, read when asked (Changes › *Artifacts*,
`PrArtifacts.tsx`; `laki pr <ws> --artifacts`): `gh api repos/<o>/<r>/pulls/<n>/artifacts?per_page=20&commit_oid=<head>`
(`--hostname` for GitHub Enterprise), kept a minute per PR and head, a failure not kept, a 404 (none, or a host without
them) an empty list; a merge request (GitLab) has none. `generic` is Markdown, `embedded_html` HTML; a kind it doesn't
know left out; a body past 2 MiB cut and marked. The window draws Markdown with `Markdown`, HTML as its page once in sight (U128; on a phone its source first, *Preview* / *Source* the
other) in an iframe sandboxed to `allow-scripts` (an opaque origin) with `sealed(…, true)`'s CSP: its own inline
scripts, nothing from the network. Gate: `agent: 'own'` (its own workspace's PR). F44: each one's *Send to agent*
(PanelApis.tsx `artDraft`: the workspace's open agent tab, else its newest; none: the button off) puts
`fence.ts artifactDraft(a)` in that tab's box (drafts.ts `draftAppend`: after a blank line when it holds text; `tabDraft`
keeps it, the Reader's box takes it whole, `put`), shows the tab and says so: the name, author and time on a line, the
text (an HTML page's `htmlText`: scripts, styles and tags out) fenced as data under `untrusted`, cut at 8,000, then
"Fix what it found: ". Nothing is typed into its terminal or sent.

C21: a review message (pr.ts `reviewMessage`, automatic or Fix › Review) ends with the issue its workspace was started from (`ws.issue`: its title and, since C21, its words, kept cut to 4,000 characters at `laki new --issue`), fenced as data; a workspace from no issue gets the message as before.

R106: *Continue on a fresh branch* (followup.ts) never switches under an agent at work or waiting, and looks again after its fetches. R105: it cherry-picks no merges, so each merge in the range is made again (`git merge-tree --write-tree` of its two parents) and must be the same tree; another (an edit in the merge, a resolved conflict), more parents, or a git without it refuses before any switch: [prompts-pdfs-and-follow-ups.md](../renderer/prompts-pdfs-and-follow-ups.md).

**Commits on its PR's branch it hasn't** (F100, prAhead.ts): after a scan, an open PR of the workspace's own branch on this Mac (not a fork's,
nor linked) whose `head` isn't in HEAD (`merge-base --is-ancestor`; not here: `refs/pull/<n>/head` fetched, once a head, 10 minutes later again when that failed) nor in the
branch's reflog (its own, amended or rebased here since): `remoteAhead` in the view (how many, by patch; the newest's author and
subject; its sha), in memory, while that PR is the workspace's still. A strip over its agent's box, ↓n on its row, *Pull first* in the Ship sheet, `laki update <ws> --pull`: `wsUpdate`
`how: 'pull'` (`pullIn`): Update's guards, a fast-forward, a merge that is clean, else its agent is told. Never a rebase, never a push.

**GitHub's own merge queue** (R231, `ghQueue.ts`): `merge()` asks first whether the PR's base has one (`hasQueue`: GraphQL's
`mergeQueue(branch)`, kept 10 minutes; a server that refuses the fields: none). It has: gh gets no method and no `--delete-branch` (gh refuses
that there), `--match-head-commit` stays, and `merge()` says `{ queued: true }`: nobody tells it as merged. A scan reads the PR's place
(`queueLook`, `PR.queued`) only for one Laki put there or whose base is known to have a queue; one that left unmerged says why (`queueOut`,
GitHub's `RemovedFromMergeQueueEvent`), with a minute's grace just after it's put there. Laki's own queue keeps its item `queued` until a scan says
MERGED, and stops with that reason; Merge when green doesn't ask twice. The fake gh reads `mq-<number>.json`; not tried on a real queue.

**Reviews for you** (F103, `daemon/reviewsFor.ts`), only with `settings.reviewsFor` on (U358: off by default, its rows gone and GitHub not asked; `reviewsTurned` as it's switched): every 5 minutes (`LAKI_REVIEWS_MS`), with a window or phone connected and
gh not resting (`ghRests`: a rate limit said, a low quota), one GraphQL search (`review-requested:@me`, open, no draft, 30 at
most); kept: a repository some project has (`ghRepos`: any remote of it). The view's `reviews` leaves out one a workspace is on,
a muted project's, a private one's in Recording mode, and one hidden at that head (`state.reviewsHidden`). `reviewStart` makes a
workspace on its branch with a shell (a fork's held: `forkHeld.ts`, S111; `reviewOf`: nextStep's Archive once `approvedByMe` or `commentedByMe`); `prReview` and
Approve hide it (`reviewSent`). gh failing: no rows, one line in the log.

**Drafts of replies** (F102, `daemon/threadDrafts.ts`): the review's message names each thread's id; its agent drafts a reply to each
(`laki_review_reply`, `laki pr . --draft-reply`: `threadDraft`, for its own workspace's PR, an open thread `prThreads` has, 2,000
characters) and never posts one. `ThreadDrafts.tsx` shows it under the thread (Review, Changes): changed (`threadDraftSet`), sent alone or
all (`threadDraftsSend`: in order, `fixed` through `prThreadResolve`, a failure stops (its thread opened again), one with a newer comment is left out of all;
`seen`: the words and state you read, by thread: one its agent changed or wrote since isn't posted).

**A review that only comments** (A142): `PR.commented` ({ by, at }) is the newest `COMMENTED` one in the view's own `reviews` (no request
more), by someone `trusted` lets an agent act on (`authorAssociation`, or a bot in `prBots` by its login), not the PR's author nor
`ghLogin`. `wakeOn.ts` revOf has its time; a wait an older Laki kept has none and isn't woken by one. `pr.review` stays as it was.

R302: `autoPR`'s merge when green asks `shared/landWhy.ts` why not yet; `behind` alone (green, no review missing, its agent idle,
nothing unpushed here) has `prUpdate.ts` `updateBehind` run `gh pr update-branch`, once a head (`fix.updated`), three a PR
(`fix.updates`; the switch turned on again starts over), then `overToYou`. The project's `pr.update: false` stops it.

Finish review (F264, FinishReview.tsx, `test/pr.test.ts`): `prReview` takes `event` (`COMMENT` unset, `APPROVE`, `REQUEST_CHANGES`), `body` and `head`, one `gh api …/reviews` with the comments. Refused before gh runs: another word, a verdict on
your own PR (`pr.mine`), an Approve with the project's switch off (`prAllows`), a Comment or Request changes with neither words nor comments. An Approve asks gh for the head now (`headNow`): not the one the diff was read at (`head`: the PR diff's own, or `HEAD` for the worktree's diffs: its commit, whatever the last scan says), nothing is sent and `moved` says the new head and how many commits since; the next Submit sends that head. A verdict has the PR scanned at once, as `prAct`'s Approve. `hasCap` `review.finish`: an older daemon has *Post on #n*.

A project's own GitHub account (C52, `src/daemon/ghAccount.ts`, `test/gh-account.test.ts`): `Project.ghAccount`, a login of `ghAccounts` (`gh auth status`, its *Logged in to github.com account* lines alone), by the user's `projectSet` only. `ghRun` is `run` with
that account's `GH_TOKEN` for gh and for git's push, fetch, pull and ls-remote: core's `exec`, and schedule.ts', inbound.ts' and factLook.ts' own calls. `ghEnv` asks `gh auth token --user` (without a GH_TOKEN or GITHUB_TOKEN of the environment's) and keeps
it ten minutes in memory; a 401 (git's *Authentication failed*) drops it and runs once more when gh has another by now (it swaps an expiring one at any call, and the old one dies), and gh's words lose it. gh's `auth` commands run behind a shell that waits (`whole`):
a time limit or a Stop ends the wait, never gh, which can lose the account when a swap is cut off. `ghTab` is lakiEnv's (over what Hide secrets lets through, under Settings', the project's and the profile's env). `ghLogin` is the account itself; `reviewsTick` asks once an account, a repository's rows from its project's.
Signed out of it (`GH_AS_OUT`): `prNone` names it, `ghOut` stays (gh itself is signed in). As before: SSH hosts, codespaces, GitHub Enterprise, `quotaLow` and a hovered link's card (`ghCard`).

**Gates that take long** (F127): an extension's gate may say up to 900 s, so what's asked before it is asked again after: Merge when
green (`land`) and the merge queue merge nothing once turned off or stopped, an archive by itself (`by` auto) leaves an agent put to
work (`agentWork`). A scan waits 30 s for them (`gatesWait`, `LAKI_PR_GATES_MS`: tests'), then goes on, since every other PR's waits
for it; the next one leaves that merge to it (`landing`). The same step asked again while its gates run is held by Laki, never done
twice (widgetEvents.ts `going`).
- F115: the commit a merge leaves: `mergeText` (shared/mergeText.ts, pure) from the PR's title, body and `trailersOf`, given to `gh pr merge --subject --body` (glab: `--squash-message`, `--message`) by `merge`, the one
  place every merge goes through. The box's words come as `prAct`'s `text` (an agent's `text` is ignored); `'github'` is kept as the project's `config.mergeText`. `mergeBox` (`mergeText` over RPC) fills the box: null with GitHub's merge queue or no title yet.

## A merge that conflicts only in lock files (F176)

`lockMerge.ts` `lockMerge(ws, ready, fork)`, from `wsUpdate`'s merge (not its rebase) and, as `lockPush`, from `autoPR`'s autoMerge before
`prFix`: `canRebuild` (each conflict a `package-lock.json`, `pnpm-lock.yaml`, `Cargo.lock` or `uv.lock`, content against content, its tool on the
login PATH), a clean folder, no agent at work, no paused merge. `git merge --no-commit`, the base's lock file, the tool in its folder (3 minutes,
no install scripts, no .pnpmfile, no package built), only lock files changed, then the commit (`SAFE_GIT`: no hooks). Anything else: what the tool left
goes, kept first in a commit no branch has (`keep`; the why names it: it may be yours, minutes may have passed), or stays when an agent worked there
meanwhile, `merge --abort`, and the agent's message has why (`lockSaid`, fenced). `gitGuard` before `lockPush` and Undo, as before Update; past 30 s the PR scan goes on without it (`gatesWait`, `fixing`). An agent in the wrapper sandbox: the tool runs in it (`wrapCmd`); one
with a sandbox of its own, a fork's PR, an SSH host, a workspace of some folders: the agent's as ever. `lockPush` only when HEAD is the PR's head:
it pushes the merge as the switch tells the agent to, never by force. Undo (`wsUpdate` `how: 'undo'`): while HEAD is that merge, clean and not
pushed, `reset --keep`; which merge is in memory.

