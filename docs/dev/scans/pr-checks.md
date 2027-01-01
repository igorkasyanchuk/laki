# PR checks and descriptions

From scans.md's PRs (pr.ts, ship.ts): what Laki does with a PR's checks past reading them, and its description.

- Re-run (`prRerun` `{ ws, check? }`, API 283): a failed check's run again, `shared/types.ts` `runOf` from its link,
  `gh run rerun <id> --failed -R <owner/repo>`; no check: every failed run of the head once (two jobs of one run: one
  call); GitLab: `glab ci retry <job>` (`labJobOf`); an outside status (neither): refused with why, named in `outside`
  when others ran. Under the project's Approve switch as prAct's `ci`; never an agent's, not Telegram's; a scan a second
  later. Info's *Re-run* beside a failed check's *Log*, *Re-run failed checks* in both PR menus (WsActions' `pr.rerun`).
- A paused merge, rebase, cherry-pick or revert (R122, ship.ts `ship`, pr.ts `opOf`): refused, whatever the mode or
  the caller: its tree would commit the conflict marks with one parent. The sheet has panels.tsx' `GitOpStrip` (Resolve,
  By hand, Continue) in Ship's place, from the view's `gitOp`, scanned again as shipDraft runs. Not an SSH host's.
- Commit trailers (ship.ts `trailersOf`, API 290): the project's `trailers` (projectSet refuses a line that isn't
  shared/prTemplate.ts `TRAILER`, or more than five), else a trusted .laki.json's (its odd lines dropped), each filled
  with `wsVars` and `{{agent}}` as the first agent tab's display name; `withTrailers` puts the ones the message lacks
  (token any case, same value) in its last paragraph when that is trailers, else after a blank line, into `$LAKI_MSG`
  (not `git commit --trailer`: that needs git 2.32, and Laki asks for no version). shipDraft's `trailers` is the
  sheet's + line; laki ship and a workflow's ship go through the same ship().
- The ticket's key (ship.ts `shipWords`' `pr`): a workspace's linked ticket (tickets.ts `ticketOf`) whose key neither
  its title nor its branch has (any case) starts shipDraft's `title` (`KEY: title`); `message`, the commit's, stays
  plain. The project's `ticketTitle: false` (the app's only, beside the Ticket script) turns it off. Only the draft:
  `laki ship` without `--title` lets gh fill it.
- Closes #n (ship.ts `closesOf`, API 289): a workspace's issue (`ws.issue`, laki new --issue) of the repo its PR goes
  to (the gh-resolved remote, else origin; its URL as git expands it or as set) is shipDraft's `closes`: the sheet's
  *Close #n when merged* puts `Closes #n` at the body's end (shared/prTemplate.ts `withCloses`, never twice: `closesSaid`),
  and ship with no body adds it (not with `close: false`, `laki ship --no-close`); shipBody's draft keeps it; GitLab's
  MR the same. Another repo's issue: none (GitHub needs owner/repo#n there).
- Update description (ship.ts `shipBody`, API 285): Ship's script marks a PR it made (`$LAKI_MADE`, `<turn index>.made`,
  after `gh pr create` or `glab mr create`; one already there leaves none), and its exit (`bodyKeep`) keeps `ws.prBody`
  `{ pr, hash, files, lines }`: the body as the forge has it (`bodyNow`: `gh pr view --json body`, `glab mr view`; the
  scan's is cut at 4,000), sha256, and `git diff --numstat <base>...HEAD`. `shipDraft`'s `grown` once files or lines
  grew by a third (`outgrown`); `shipBody {ws}`: the body now, a draft (shipWords' and the Done check's section, as
  the first) and `edited` (no record, or another hash); `{ws, body}` runs `gh pr edit --body=` or `glab mr update
  --description=` and keeps the new hash and size; edited only with `replace`, refused from an agent. The sheet's line
  and its diff (shared/ask.ts `lineDiff`), or both side by side to pick; `laki ship --update-body [--replace]`.
- Required checks (`requiredOf`, pr.ts): when a scan of an open GitHub PR sees a failed check, `gh pr checks --required
  --json name -R <repo> -- <url>` once per head commit (`requiredAt`, in memory; gh exits 1 on a failure, its JSON on
  stdout all the same; counted by `exec`'s `ghCount`). A repo that requires none answers with an error or `[]`: every
  check counts as before (no `required`). Else the PR keeps `required` (the names), each check the base doesn't require
  gets `optional`, and `failedOptional` when every failed one is optional. `checks` stays `fail`: Land, merge when green
  and the merge queue are as before. autoPR's Fix CI leaves a `failedOptional` PR (a
  `wsLog` line) unless the project's PR switch `optional` (`PRAllow`, off: `PR_OFF` with `land`) is on. The renderer:
  amber (`--waiting`, components.css `.ws-pr.ci.opt`, `.ci-mark.opt`) and *optional failed* (Info's `ciText`, the
  sidebar's mark, `rowFact`, `prPill`, WsActions' facts and merge verdict), *optional* beside each such check in Info's
  list. GitLab: not yet (a ponytail mark: `allow_failure` isn't read from the jobs).
- The base after a merge (F174, `landWatch.ts`): `merge` tells `landHook`, which keeps the PR in `state.landed` (20, a day). `landTick`
  (60 s, slow, not while `ghRests`) reads its merge commit and that one's first parent (`gh pr view --json mergeCommit`), then the check
  runs of both (`baseCi.ts` `checkRuns`; a parent with no check of its own, a rebase's, is looked past): one failing there that passed
  before it is `red`, a card (`landRed` in the view), one notice and one push (`phoneNote`); red before it, not known, or a card of that
  base already: dropped, and one green 10 minutes after the merge. The base's newest commit passing them ends it; the merge's own, run again, takes the card away and is watched on. `landAct`
  (`revert`, `fix`, `drop`) is the user's alone.
- What an agent reads of a failed log (R305, `shared/ciLog.ts`): `ciLogs` and gitlab.ts `labCiLogs` hand `ciTexts` a reader; six logs at
  most, two at a time, each cut by `ciExcerpt` (`testFails` over all of it, 10 lines before and 30 after the first error, 20 of its
  end; one among the last 80 lines: all of those; one that says only that a step failed: the 80 up to it; none of these: 80 lines; the tests' names in a fence), alike ones (the same tests, or the same error with its numbers out) as one, three told. A workflow's
  `{{steps.<id>.log}}` and F174's Fix forward get the same; `prLog`, the CLI's, stays the last 80 lines.
- V109, the window's log (`CiLog.tsx`, lazy): `prLog { whole }` (`ciWhole.ts`): the newest 5,000 lines or 1 MB of the failed steps, SGR
  codes kept (`shared/sgr.ts`), `redact`ed without them (a line that held a secret loses its colors), `cut` in words. `ciErrors` (ciLog.ts:
  the same walk as `ciExcerpt`'s first error, a run one place, 50 at most) are where it opens and F8 goes; `logPaths.ts` finds the workspace's files in a line.
  GitHub Actions only: a GitLab job has no Log button.
- F173, *Fix failing CI*'s own re-run (`ciRerun.ts` `rerunFirst`, from `autoPR` before `prFix`): `shared/ciWhy.ts` `ciWhy` on each failed job's
  log (6 at most, one without a job id: the code's): `runner`, `network` (only under a command that installs or fetches, no other command's
  error beside it), `flaky` (every failed test in `Project.flakes`), else `code`; several jobs: all of them. Not the code's: `rerunFailed`
  (prRerun's inner part, its permission asked first), once the run's other jobs end. `PRFix.rerun`: the head, why, the job ids (the same ones
  still red within 10 minutes: the old result), the flaky tests (`flakySeen` once it passes). Code: `prFix` gets the logs read, no second download.
