## Word marks in diffs

Diff.tsx `DiffRows` marks what changed inside a line (`wordMarks`): in each hunk, a run of deleted lines and the run of
added lines right after it, paired by index up to the shorter, 200 pairs a file at most; text.ts `wordDiff` splits
each into tokens (words and numbers, one punctuation mark, a run of spaces), takes their longest common run, and gives
each side `[text, changed]` spans, or none when over 60% changed or a line is over 500 characters. A changed span is a
`<mark class="wd wd-add|wd-del">`: the page's `--fg` on 15% of `--add`/`--del` (`test/contrast.test.ts` checks it in
every theme). DiffRows has no syntax highlighting to combine with. Tests: `test/template.test.ts`.
