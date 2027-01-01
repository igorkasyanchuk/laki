- expose to the world: `cloudflared` (its version, none when missing; the default emails; with `ws`, its project's
  `expose`: what the popup starts from; `named`: settings.tunnel's, when set), `tunnelStart`
  (`ws`, `port` (never the daemon's own), `mails`, `hours`: resolves with the URL; `host`: a permanent one, refused from an agent), `tunnelStop`,
  `tunnelCheck` (Settings › Tunnels: cloudflared, `cert.pem`, the named tunnel in `tunnel list`, its credentials file
  beside the certificate or in `~/.cloudflared`; `name`, `domain`: the form's as typed, Settings saving 300 ms later);
- worktree actions: `diff` (R153: with `have`, the `sig` it answered last (`''`: none), `{ same: true }` and no git diff while `diffSig`, a hash of the base, HEAD, git's status and its files' sizes and times, is that one (none with a submodule changed: always whole); Changes and Review send it, and `useLoad` draws nothing again for an answer equal to the last; not an SSH host's; git's text but its last newline: a hunk to revert must match; U1: every new file in `files`, the diffs of the first 100 only, `omitted: { untracked, truncated }` naming the ones left out or cut by the 4 MB cap (R137: this Mac's gits for new files 8 at a time, none more once the text is past it: those have their lines counted, `linesOf`), and `path` for one file's diff alone, Review's Load diff, which never counts one of those viewed till it's read; `since` a sha: from that commit of the branch instead, Changes' Since; `from`: the merge base, or
  `HEAD` when it has none with its base: deleted), `baseBranches` and `wsBase` (Changes' base: a worktree's local and
  origin's branches, `gone`; a new `Workspace.base`, local else `origin/<b>`, its own branch refused, agent-refused),
  `run`, `ship` (U5, the Ship sheet's, all optional: `files`, the paths to commit, each `inside` and one of
  `treeOf`'s changes against HEAD (no renames), the commit's tree HEAD's with only those taken from it, the rest left
  uncommitted; `hunks` (`{ path: [fingerprint or index] }`, a picked file changed in place: only those hunks of its `git diff HEAD
  <tree>`, `hunkPatch`, put on HEAD's by `git apply --cached` into the pick index; this Mac's only; U15: the sheet sends each
  hunk's fingerprint, `clipHash` of its @@ line and body, and one an edit since changed or moved matches none: refused, "<path> changed since Ship read it"); `title`/`body` gh's `--title`/`--body` (glab's `--description`) instead of `--fill`; `draft`; `base`,
  the PR's (said: always passed); `reviewers`, logins or org/team, `--reviewer`; `mode` `commit` or `push` stops the
  script there; `allowSecrets`: below), `shipBody` (Update description: scans.md), `shipDraft` (the sheet's start: `treeOf`'s files with +/−, `ahead` of the base, `secrets`: the secret check's finds over every uncommitted file, a `title` from the
  name, else the one commit's subject or how many there are, a `body` of the commits' subjects and the diff's size (U375: never the chat), no model asked;
  agent-refused; `owners`: ship.ts `ownersFor`, the CODEOWNERS owners of the PR's paths, its commits
  on the base and what it would commit, by the first of `CODEOWNERS_AT` at HEAD (shared/codeowners.ts, `test/codeowners.test.ts`),
  without gh's login (`ghLogin`); GitLab's none: its file has sections and groups glab's `--reviewer` doesn't take; the
  sheet's Reviewers start with them, chips to take out). An agent's `pr` ship (`agentCaller`) asks them all when it names
  no `reviewers`, and is refused one outside them (`test/ship-owners.test.ts`). The secret check (ship.ts `shipSecrets`, share.ts `findSecrets`: the masking's
  `SECRETS`, each with its kind) runs on the lines a push would publish: each commit of the branch that neither its base
  nor `origin/<branch>` has (`rev-list --no-merges`, 200 at most, oldest first; a key added, then taken out, is still in
  its history; a root commit against the empty tree; a merge's own lines aren't read; a rev-list that fails stops the
  ship), then HEAD to the tree it commits (`diff-tree -p -U0`); a find in a commit carries `commit` (its short hash), the
  sheet says it, the CLI too, and Untick isn't offered for it. A deleted file, a lockfile or a binary one skipped; a text
  file over 1 MB isn't read but named, as are the commits past the 200 newest (`shipDraft`'s `unscanned`, the sheet's
  line, the workspace's log on a ship). The push sends that commit (`<sha>:refs/heads/<branch>`, then its upstream set),
  never what HEAD is by then; signed when `commit.gpgsign` is on (commit-tree's `-S`: it doesn't read that setting). The commit is exactly the tree checked, on the HEAD read before it (`LAKI_PARENT`): `commit-tree`, then
  `update-ref HEAD <new> <parent>` (the branch moved meanwhile: nothing committed, ship again), never `git commit` on the
  worktree's index (the agent's, still writing); pre-commit, prepare-commit-msg, commit-msg and post-commit run as git
  commit runs them, pre-commit on a private index holding that tree (one that changes it stops the ship); the
  worktree's index is then reset to the new HEAD (`test/daemon.test.ts`). Thousands of paths never make one argument list past
  the OS's limit (E2BIG): `ls-tree` and `diff-tree` take them in parts (`chunked`: 500 paths or 100 KB), `treePick`'s
  `update-index` reads them on its stdin (`-z --index-info`; a host's in parts of argv). A find stops `ship` before the commit with
  `{ secrets: [{ file, line, kind, masked, hash }] }` (masked: `sk_l••••`, never the match; hash: sha-256 of the
  workspace's id and the match); `allowSecrets` passes it: `true` (`laki ship --allow-secrets`) once, or the hashes the
  sheet's *Not a secret* named, kept in `Workspace.secretOk` (200 at most; `wsOut` leaves them out of the view).
  `agentNo` refuses `allowSecrets` from an agent, as `ship` does itself; a workflow's Ship block fails with the list
  as its output. A PR's body ends with the last Done check's section (shared/proof.ts `proofMd`: `## Checked by Laki`,
  a line per script with pass or fail and its time, the second opinion's verdict, `touches:` for what the turn touched;
  no output, paths or words; masked by share.ts `redact`; core.ts `proofOf`), after the body given or the template's
  (none and no template: shipWords' body, the sheet's, so not `--fill`), when the proof's `tree` is the one shipped;
  `proof: true` (`laki ship --proof`) adds it also when stale, as *Checked before the latest changes*; `proof: false`
  (`--no-proof`) never; a body with the heading already gets none. `shipDraft` gives `proof` (`yes` or `stale`) and
  `checked`, the section, which the sheet puts at the body's end to edit (*Add what Laki checked*, on when `yes`) and
  ships with `proof: false`. `walk: true` (`laki ship --walk`, the sheet's *Add reading order*, off unless ticked, kept
  per project in `laki.shipWalk`) adds the Review tab's kept Walk through (ai.ts `reviewSteps` `kept`: no model call)
  as shared/walk.ts `walkMd`'s *How to read this*, masked by `redact`, after the proof; only one of this diff that
  `walkFresh` calls current (no more than a quarter of its hunks in Everything else); `shipDraft` gives it as `walk`
  (none: no box). `preShip` (X31, daemon/preShip.ts; Laki's window alone; `ws`, `left`: the unticked files; `can`: only
  whether it can run) has Apple's on-device model (ai.ts `aiHere`: never another backend, `fastElse` or not) read
  shared/preShip.ts' brief (6,000 characters, masked) and gives `notes` (5 at most; U47: `quickStale` by the files left out and `Stat.fp`, `quickAsk` a note fenced for the agent). The daemon writes it: the call carries a flag, never the text. A repo with a PR template (core.ts `prTemplate`: the first of shared/prTemplate.ts'
  `PR_TEMPLATES`, GitLab's `MR_TEMPLATES`, a regular file inside the worktree through `inside`, its first 20 KB; on a
  host one that isn't a link) gets `fillTemplate`'s body: its HTML comments gone, the answer and the task under its first
  heading like a description (What, Summary, Description, Changes), else before its first heading, its checklists as
  they are; `ship` with no `body` in `pr` mode (`laki ship` without `--body`) uses it too, a `body` given wins; Changes'
  Revert (not a `git: false` project): `hunkUndo` (`path`, `hunk`: the @@ line and its body as `diff` gave it, refused
  as "changed since you looked" when the diff read again hasn't it, or the file runs into the 4 MB cut; `lines`:
  indexes into its body; a forward patch from the worktree to the base, `git apply --check` then `git apply`: a temp
  file here, stdin over `sshIn` on a host; a new file taken whole goes, a deleted one comes back whole only),
  `fileUndo` (`path`: its status from `--name-status -M`, untracked as A; its content first kept by `hash-object -w`;
  `git restore --source=<base> --worktree`, an A removed, an R's old path restored and the new removed), `hunkRedo`
  (`id`: `git apply -R`, or the blobs written back; `undos`, the last 20 per workspace, kept in `<data>/undos/<ws>.json` too, 0700/0600, read on first use, rewritten on a
  push or a use, gone with the workspace (`dropWs`' `undoDrop`), a patch over 2 MB in memory only; not in the backup); nothing staged;
  `coverage` (F24; `ws`, `paths`: the diff's files: the LCOV report there, its path and time, each file's `hit` and `miss`
  lines, `old` when the file changed after it; null: none);
  the side panel's: `files` (also a prompt box's @, `lines: path` for one file's line count: `@app.ts#10-25`; T17: an agent lists its own workspace's only, never a project's; S16 below), `fileNew`, `imageRead` (a picture anywhere on this Mac by its full path, for a terminal link's hover card: an image's extension and bytes, 10 MB; not over remote access), `tabPath { tab, path }` (files.ts: a relative path ⌘-clicked in a terminal, from the shell's folder now (lsof) up, then the workspace's: `{ path }`, none when it's nowhere or on a host; an agent's never, AGENT_NO), `fileSearch { ws, q, case?, word?, regex? }` (the finder's Text: `git grep -n -I --untracked`, what git ignores out; `fileSearchAll` (`project`, the same options: each of its workspaces that isn't archived through `fileSearch`, `SEARCH_ALL` 2,000 matches in all; `{ groups: [{ ws, name, files: [{ path, hits, changed? }], total, cut }], skipped: [{ name, why }], cut }`, `changed`: the file differs from that workspace's base, `git diff --name-only <base>` and its untracked ones; an SSH host's workspace, or one that failed, in `skipped`; a bad regex is the error; AGENT_NO and FROM: an agent searches its own); a plain folder's `grep -rnI` without SKIP_DIRS (never git there: noNested); `-F` unless regex (`-E`), `-i` unless case, `-w`; the first 500 matches `{ files: { path, hits: { line, text } }[], total, cut }`, a line cut at 300; 15 s), `fileRead` (text up to 512 KB, an image as a data URL, or binary: size only; `lossy`: not UTF-8; `base`: an image as `git show <diffBase>:<path>`, for Changes' before), `fileWrite` (`text`, `was`: the text the edit started from, refused as "changed since you opened it" when the file isn't that any more, unless `force`; only a whole UTF-8 text file; written in place, its mode kept; on a host, `cat >` over `sshIn`), `prThreadReply { ws, thread, body }` and `prThreadResolve { ws, thread, resolved?, body? }` (#1: gh's GraphQL `addPullRequestReviewThreadReply`, `resolveReviewThread` / `unresolveReviewThread` by the thread's node id; a body first as a reply; GitHub's only; the user's: AGENT_NO), `prThreads` (each thread's `id`, `startLine`, `side`: LEFT when a range starts on the old file's, `hunk`: its first
  comment's `diffHunk`; comments hidden on GitHub left out, `prTalk`'s too), `prComment` (`path`,
  `line`, `startLine?` (a range's first), `side` LEFT/RIGHT, `body`: `gh api …/pulls/<n>/comments` at the PR's head commit; a 422 is "not in the
  PR's diff"), `prAct` (`act` nudge (#3): the review asked again of the PR's `asked` (`gh pr edit --remove-reviewer`, then `--add-reviewer`: GitHub asks no one already asked again; the add tried twice; `{ asked }`; none: refused; never an agent's); approve, close, merge or revert, each only where the project's `prAllows` says (`config.pr`:
  approve, close, merge, revert on unless false, `land` off unless true; the daemon refuses, the app hides); merge: `method`
  squash/merge/rebase, saved as the project's `mergeMethod`, revert: a MERGED one only, `prRevert`: GitHub's `revertPullRequest` through `gh api graphql` (the PR's id by `gh pr view --json id`), GitLab's `glabRevert` (a `revert-<sha>` branch, `commits/<sha>/revert`, `glab mr create`), `{ pr: { number, url, title } }` back; `deleteBranch`: `merge()`, `gh pr merge --<method>
  [--delete-branch] -R <host/owner/repo> -- <url>`: `-R` keeps gh off the worktree's git (no checkout, no local branch
  deleted), then a scan a second later), `prRerun` (`ws`, `check?`: Re-run, scans.md's PRs), `prLog` (`ws`, `job`: a GitHub Actions job id, `shared/types.ts` `jobOf` from a
  check's link; refused without a PR): `failedLog`, `gh run view --job <id> --log-failed`'s last 80 lines, colors and
  gh's job, step and time out, a `▸ <step>` line where each step starts (`steps`; prFix's own has none), gh's failure
  as `gh couldn't read the log: <its first line>`; Info's and Review's *Log* on a failing check with a job (`Checks`
  `onLog`, App's `ciLog` dialog: `CiLog.tsx`, with `whole` (V109: docs/dev/scans/pr-checks.md), read again each time it opens; *Send to the agent* is `prFix`
  `job`: that check's section only, `that check isn't failing … now` once it isn't), `prAttach` (`ws`, `pr`: a URL or number; the app's *Attach a PR…*, the status bar's *+ PR*, the right
  panel's Info: a git workspace on a branch, no PR found, and related's *Make it this workspace's PR*): `prHead`, then `prUrl`,
  and `prLinked` when its head isn't the workspace's branch, the one before (`prUrl`, else the branch's) to `related`; a scan follows), `prDetach`
  (`ws`: a linked `prUrl` to `related`, the PR ⋯'s *Not this workspace's PR*, the workspace menu's *PR #n ›* (App's `prSub`: `prMenu`, the status bar PR's right click) › *Detach PR*, `laki pr .
  --detach`; its branch's own too, kept off as `prOff`: the scan leaves it out until `prAttach`), `prDiff` (`gh pr diff` by the PR's URL, in `diff`'s shape: `diffFiles` reads each file's status and
  lines; Changes' *PR #n*), `prFiles` (GraphQL: the PR's node id and each file's `viewerViewedState`, VIEWED, UNVIEWED,
  DISMISSED; owner and repo from the PR's URL) and `prViewed` (`path`, `viewed`, `id`: `markFileAsViewed` /
  `unmarkFileAsViewed`; Changes' Viewed boxes, in both views, a ticked file folded and dimmed, *n/m viewed*), `prLabels` (the PR's repo's, `gh label list -R`, kept a minute per repo; a color only as GitHub's 6 hex digits: `labelOf`) and `prLabel` (`label`, `on`: `gh pr edit --add-label=` / `--remove-label=` `-R` by the PR's URL, shown at once, then a scan; a name with a comma refused: gh splits there): `PRSection`'s tag button (`LabelApi`), a PR's `labels` from the scan (`PR_FIELDS`), `prAct` (`act` approve or close: `gh pr review --approve` / `gh pr close` by the PR's URL, after the
  app's confirm; an open PR only), `imageSave` (the preview's screenshots too), `fileSave` (below; an agent's: its own folder or `_global`), `openIn` with a `file` (paths must stay inside the
  workspace: `inside`, links followed, by `realpath`);
