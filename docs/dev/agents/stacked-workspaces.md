### Stacked workspaces (`daemon/stack.ts`)

`wsNew`'s `on` (`laki new --on <ws>`, the new-workspace page's base menu *On top of …*, `ws.stack` cap): a worktree cut
from that workspace's branch (`stackNew`: its base the parent's branch, `parent`, `parentBase` the parent's base then,
`parentTip` its branch's commit then; refused for another project's, an archived one or a `base` that isn't the
parent's branch). Ship (ship.ts) opens its PR against the parent's branch while the parent's PR is open, else the
parent's base (`stackBase`). The PR scan, seeing the parent's PR merged, sets the children's `parentMerged`
(`stackMerged`): nextStep's `restack`, *Move onto <base>* (a click: `wsRestack`, AGENT_NO, not while its agent works):
`git rebase --onto <the parent's base> <where the two branches part, else parentTip>`, or `git merge <base>` where the
project merges with merge commits (`config.mergeMethod`); conflicts put back and over to its agent (as `wsUpdate`; a merge or rebase paused in it: refused, `noneOpen`); then
its base is that one, the stacking fields go, and with an open PR its branch is pushed with `--force-with-lease
--force-if-includes` and `gh pr edit <n> --base <base>`. R125: refused first (Fold too) while origin's copy of its branch
has a commit neither HEAD nor the branch's reflog has (`originAhead`: a teammate's, fetched by anyone; its own, rebased or
amended since, don't count); one that lands after that look is git's to refuse, and `held` says so. The sidebar draws a child right under its parent, indented (App's `underParent`,
`.ws-child`); deleting or archiving a parent with children says so in its question (App's `rmFacts`, `rmVerdict`'s
`kids`). A child with children of its own reads *Move stack (n)* (nextStep's `above`, shared `stackAbove`; its ⋯ keeps
*Move onto <base> only*), `stackMove` (`laki restack <ws> --all`): breadth-first from it, each whose parent's PR merged
moved as above, and each whose parent this call just moved followed (`wsRestack`'s `was`: `git rebase --onto <the
parent's branch> <where the two parted before it moved>`, no fetch, its parent and `parentTip` kept, its PR's base
`stackBase`); the first conflict (to that one's agent) or refusal stops it, the ones above as they were.
Fold (C7, `stackFold { ws, dry? }`, cap `stack.fold`, AGENT_NO; the workspace's ⋯ *Fold the stack into this workspace…*, a
confirm with `dry`'s list): every workspace above it (by `parent`, a level at a time), each one's commits past the
branch below it, merges aside, a patch already picked or on its branch left out (`git cherry HEAD <its branch> <the one
below>` in the scratch worktree: the one below moved onto a new base, a fold done before), cherry-picked in a scratch `git worktree add --detach`; a
conflict aborts there, no ref moves. Refused while an agent works in one of them, one has uncommitted changes or a merge or
rebase paused in it, and (R143) while origin has a commit of any of them it never had: the open PRs' branches are fetched
first, and one that can't be stops it. Then
its branch `merge --ff-only` to the result, pushed with Move onto's checks (`pushChecked`: secrets, hooks) while its PR
is open; each child's open PR `gh pr close <n> --comment 'Folded into #N'`, each child archived (the top one first).
Its PR open and the push held or failed: the others, their PRs and worktrees stay (`held` says why); fold again once
it's pushed (nothing is picked twice).
