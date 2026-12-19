### Messages between agents

A65: `laki ask` (shared/tools.ts `askAgent`) keeps an agent's open ask in the daemon (askWaits.ts `askWait`: asker tab →
target tab, until its end or its minutes; one that would close a cycle, B asking A while A waits on B, is refused
before anything is sent), reads its target alone (`askNow`: status, last answer, queue, its question) each time the
view moves (`viewTick`'s long poll, not the whole view every second), and returns at once when the target waits for
the user: *(<target> is waiting for the user: <its question>; your question is queued for it…)*.

A64: a `send` between workspaces of one family (main.ts `familyOf`: a lead, the one a workspace's `from` names, else
itself, and every unarchived workspace it started) needs no card (`crossAsk` returns after `hiddenNo`, so Recording
mode still hides a private one); another family's still asks. A project's *Messages between agents* switch off
(`Project.teamMessages: 'ask'`, projectSet's `teamMessages`, `family` unsets it) makes a family ask too, a lead's own
to its worker excepted (never asked, as before). Only `send`: a screen or an event across still asks.

S63: a `send` whose caller is an agent's tab (core's `agentTab(from)`: the daemon's own reading of who calls, never a
`from` it typed) is rewritten before it's typed or queued (main.ts `send`): shared/fence.ts `fromAgent`, *[Laki] From
agent <its tab, @alias first> in <its workspace>, not from the user:* and its words fenced, so the agent that gets it
never takes it for the user's. The queue (`tab.queue`) keeps it signed. The Reader shows such a message (`agentSaid`) as
the sender's: *From <tab> in <workspace>* over its words. laki ask's `askAgent` finds its own question in a queue signed
or not. The user's own sends, a bot's (`byBot`) and a trusted client's go as they are.
