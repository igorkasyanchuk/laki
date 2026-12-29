# Extensions: what their agents' runs cost

F135: an AI source's and an AI action's runs are counted a day (widgetSpend.ts: `Store.spent`, `aiLog`'s callback, its log on or off;
codex names none: `codexCost` of its tokens; `noCost`: no price known) and held to `capUsd` when you set one (none by default, as every spend limit: R367): `widgetRun`
(but the window's `over`, asked first) and `widgetAction` say `capSays`. The same calls are in Usage as Laki AI's *Extensions* source
(ai.ts `logCall`, `aiFromOf`): this is a count of its own, never added to it.
