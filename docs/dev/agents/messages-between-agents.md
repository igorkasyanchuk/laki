### Messages between agents

S63: a `send` whose caller is an agent's tab (core's `agentTab(from)`: the daemon's own reading of who calls, never a
`from` it typed) is rewritten before it's typed or queued (main.ts `send`): shared/fence.ts `fromAgent`, *[Laki] From
agent <its tab, @alias first> in <its workspace>, not from the user:* and its words fenced, so the agent that gets it
never takes it for the user's. The queue (`tab.queue`) keeps it signed. The Reader shows such a message (`agentSaid`) as
the sender's: *From <tab> in <workspace>* over its words. laki ask's `askAgent` finds its own question in a queue signed
or not. The user's own sends, a bot's (`byBot`) and a trusted client's go as they are.
