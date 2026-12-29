# Extensions: what their agents' runs cost

F135: an AI source's and an AI action's runs are counted a day (widgetSpend.ts: `Store.spent`, `aiLog`'s callback, its log on or off;
codex names none: `codexCost` of its tokens; `noCost`: no price known) and held to `capUsd` when you set one (none by default, as every spend limit: R367): `widgetRun`
(but the window's `over`, asked first) and `widgetAction` say `capSays`. The same calls are in Usage as Laki AI's *Extensions* source
(ai.ts `logCall`, `aiFromOf`): this is a count of its own, never added to it.

F281: an AI source's `schema` (`dataSchemaBad`: jsonSchema.ts' `schemaProblems`, its top an object or a list; `SCHEMA_MAX`) goes in
`aiSystem`; `sourceText` holds the answer to it (`schemaCheck`) before it's data: a mismatch throws (`shape`: kind bad-json, its paths
alone), so `keep` leaves the last data; one run, counted. It's in `aiKey` when set (Always is asked again), and in what a repo's runs.

U342: `widgetWrite` (widgetFiles.ts) that turns one off that was on (an agent's, a bot's, Laki AI's outside its page's chat), or a new one by an agent,
is a `widget-say` with `notify`: whose (`writerOf`: the agent's workspace, none named while Recording mode hides it), once a minute an
extension, a turn-off over a *made by* (`sayWritten`). Its looks alone, or your ask in its page's chat: nothing. The click opens its page while it's off.

F129: what Laki fetches by itself (`QUEUED`: schedule, open, select, reload, facts) goes through `soon`'s queue in widgets.ts, `FETCH_AT_ONCE` (4)
at work over all extensions, on-screen ones first, an instance once; the rest (Fetch now, dev, settings, a push, a workflow, an action, an event)
and an agent's source, which takes minutes, start at once, and take theirs off it; one past `SLOT_MS` (10 s) runs on but gives its place to the next. The view says `queued`; `widgetsStop` and safe mode empty it.
