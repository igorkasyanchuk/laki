# A terminal that asks (U378)

A terminal that asks (U378, `shellWaits.ts` `plainTick`, every 2 s, no window needed): a shell, script, dev or setup tab quiet for 4 s whose last
line, the cursor right after it, is a yes or no or a password (`shared/shellAsk.ts`), with its program in front (`cmdBusy`: marks, else `ps`).
`Session.plain` holds the line; the tab's status is `waiting`, its `ask` has `shell`, and core's `told` tells it as an agent's. Anything printed
ends it unless the line is still the last one. `answer` types y or n (the word for `(yes/no)`) after reading the line again, never with words, and ⏎ 250 ms later if that line is still the last one (a program that takes one key has gone on); agents
and bots can't (`AGENT_NO`, `botCant`). A bot that waits on the command (`joinHooks.asks`) hears it asks. Not seen: an SSH host's shell that doesn't mark its commands.
