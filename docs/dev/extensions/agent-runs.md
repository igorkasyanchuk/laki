# Extensions: what their agents' runs cost

F135: an AI source's and an AI action's runs are counted a day (widgetSpend.ts: `Store.spent`, `aiLog`'s callback, its log on or off;
codex names none: `codexCost` of its tokens; `noCost`: no price known) and held to `capUsd` when you set one (none by default, as every spend limit: R367): `widgetRun`
(but the window's `over`, asked first) and `widgetAction` say `capSays`. The same calls are in Usage as Laki AI's *Extensions* source
(ai.ts `logCall`, `aiFromOf`): this is a count of its own, never added to it.

F281: an AI source's `schema` (`dataSchemaBad`: jsonSchema.ts' `schemaProblems`, its top an object or a list; `SCHEMA_MAX`) goes in
`aiSystem`; `sourceText` holds the answer to it (`schemaCheck`) before it's data: a mismatch throws (`shape`: kind bad-json, its paths
alone), so `keep` leaves the last data; one run, counted. It's in `aiKey` when set (Always is asked again), and in what a repo's runs.
