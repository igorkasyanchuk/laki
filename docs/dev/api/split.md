# Split: a big diff as a stack of small ones

- `splitPlan { ws }` (X9, `laki split <ws> --dry`; files.ts, `shared/split.ts`): a plan to split a workspace's diff into a
  stack of small ones, read only. files.ts lists what changed against the base (`git diff --numstat --no-renames`, new
  files too) and reads each code file (1 MB, 2,000 files at most; a link out of the worktree and a host's files: not
  read) for the changed files it imports (`importsIn`, `importPath`: JS/TS relative imports); `splitPlan` (pure) puts
  docs and config first, tests last, code by how deep its imports of other changed files go (a circle of imports stays
  together: Tarjan), then merges neighbours until none is under `SPLIT_MIN` (40) changed lines and there are `SPLIT_MAX`
  (5) at most; each layer says which earlier ones it builds on (`needs`). An agent: its own workspace's only
  (`OWN_READS`); never a trusted client's or Telegram's. `test/split.test.ts`.
- `wsSplitApply { ws, layers? }` (X9b, `laki split <ws> --apply`, Ship's *Split into stack…*; stack.ts): the plan made, a
  committed local worktree only. Its commits first, in a scratch index (`GIT_INDEX_FILE`: read-tree of the layer before,
  `update-index --index-info` from `ls-tree HEAD`, write-tree, commit-tree): the source's worktree, index and branch stay as
  they are; the last one's tree checked equal to HEAD's before anything is made. Then `wsNew` stacked on the one below each
  (`preset: 'none'`, `noSetup`), its branch reset to its commit; a failure removes the ones made and their branches.
  `layers`: the caller's grouping, each changed path once. The user's only.
