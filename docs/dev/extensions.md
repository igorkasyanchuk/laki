# Extensions (widgets): how they work

Split by topic, word for word: read the file for the part you change, and keep it up to date with the change.

- [Widgets (1 of 3)](extensions/widgets-daemon-widgets-ts-the-sdk-for-people.md): `daemon/widgets.ts` (the SDK for people:
- [Widgets (2 of 3)](extensions/widgets-events-streams-push.md): Events, streams, push (Part 5;
- [Agents' runs](extensions/agent-runs.md): what an AI source's and an AI action's runs cost a day, and the limit on it.
- [Widgets (3 of 3)](extensions/widgets-making-one-with-laki-ai-extension-tsx.md): Making one with Laki AI (Extension.tsx' `ExtensionPage`, above;

**tool.result** (C20): core's PostToolUse and PostToolUseFailure (claude's hooks: now every tool's failure, `*`, not Bash's only) call widgetEvents.ts `toolResult`: `tool`, `error`, `summary` (its `tool_response`, or its `error`, masked by `redact` and cut to 2,000 characters). Like tool.call it's built only when an extension answers it, kept out of the stream and never a workflow's start (shared/workflow.ts `check` says so).
- [Install, update, export](extensions/install-update-export.md): `widgetInstall.ts`, one from Git or a bundle, guarded as a repo's.
- [URL sources](extensions/url-sources.md): a method, headers with a secret, a body, the part of its answer to keep.
- [The sandbox](extensions/sandbox.md): `widgetBox.ts`, what someone else's extension may read and write.
- [What changed since your last yes](extensions/since-your-last-yes.md): `widgetSince.ts`, a repo's extension turned on again.
