# Glossary

One word per thing, in the app, Help, the CLI and the docs. Code names (RPC methods, settings keys, section ids,
file names) stay as they are; only the words people read follow this page. `test/terms.test.ts` keeps the retired ones
out of Help and Settings.

| Say | For | Not |
|---|---|---|
| **Changes** | a workspace's local diff (the side panel's tab, ⌘D, Needs you's button) | Review (for this) |
| **Review** | the one full-page Review tab over the panes | the review |
| **PR comments** | the side panel's tab of a PR's threads | Review (for this) |
| **Second opinion** | the Done check's reviewer agent | review agent |
| **Looping** | an agent failing the same command with the same error (*looping ×n*) | stuck, retry loop |
| **Stop and send** | the queue strip's button that ends the turn under way (Esc) and types the first message; *Send all* goes into the turn | Send now (for this) |
| **Safe mode** | the daemon's start after three young crashes: nothing starts on its own | recovery mode, safe start |
| **Backlog** | the Board's first column: prompts waiting for a workspace | To do |
| **To-dos** | the personal checklist page | todo list |
| **Plan** | the agent's own to-do list, live | todos |
| **Extension** | a live page or button made of `widget.json` and its files; `laki ext` (= `laki widget`) | widget, plugin |
| **Workflow** | a run of blocks (the Workflows page; `laki flow` is the CLI's short form) | Flow, Flows |
| **Race** | one prompt to several agents, a worktree each (Compare); `--race` (= `--fan`) | fan, fan-out |
| **Agent** | Claude Code, Codex, Antigravity, Grok, OpenCode, Pi, Cursor | preset |
| **Profile** | an agent with its args, env and model (Settings › Agents & profiles) | preset |
| **Backend** | what Laki AI or a bot runs on: OpenRouter, Your endpoint, an agent's CLI or one of your profiles (Settings › AI › Backends) | provider, engine |
| **Side panel** | the panel right of the panes (⌥⌘B): Info, Files, Changes, PR comments… | right panel, info panel |
| **My Desk** | the page of extension tiles | the Desk |
| **Spec** | requirements for an agent to implement: a project's (Specs & Brainstorms), or one written from an agent tab's Spec button and sent to it (Labs, the code's brief); not a Canvas | brief, prompt page |
| **Bot** | a named assistant on Laki AI you give tasks to, with its own chat, projects and spend a day (Labs) | agent (that's a tab's CLI), assistant |
| **Desktop** | a named set of projects (Personal, Work), switched from the sidebar's top (Labs); not My Desk | space, profile |
| **Leftover** | a tab or a workspace in Laki's list whose workspace or project is gone; the sidebar's *Leftovers*, the only rows with *Remove* | orphan, dead row |
| **Collision radar** | where two worktrees (or the base) change the same lines; *Check overlaps* opens it | Overlaps (as a title) |
| **Inbox** | the panel the menu bar icon's click opens (Menu bar click: Inbox) | popover, tray panel |
| **Outside Laki** | a chat no Laki tab ran, counted on the Usage page by the folder it ran in | external, unmanaged |
| **Quota source** | a URL that says another provider's or hub's plan limits (Settings › Usage) | quota provider, usage hub |
| **Your endpoint** | Laki AI's own OpenAI-compatible server (Settings › AI) | custom provider, BYO endpoint |
| **End to end** | remote access sealed between the page and the Mac (S14) | E2E, encrypted tunnel |
