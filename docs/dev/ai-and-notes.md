# Laki AI, Specs & Brainstorms, Notes: how they work

Split by topic, word for word: read the file for the part you change, and keep it up to date with the change.

- [Laki AI](ai-and-notes/laki-ai.md): `daemon/ai.ts` (`settings.ai`, `AiSettings`;
- [Specs & Brainstorms](ai-and-notes/specs-brainstorms.md): On unless `settings.specs` is false (`shared/types.ts` `specsOn`, Settings › General › *Pages*;
- [Brief (Labs)](ai-and-notes/brief.md): `settings.briefs`, `daemon/briefs.ts`, `briefs.tsx`, `Brief.tsx`: a page sent to an agent, kept in the workspace's storage folder;
- [Bots (Labs)](ai-and-notes/bots.md): `settings.bots` with Laki AI on, `daemon/bots.ts`, `Bots.tsx`: named assistants, each a Laki AI chat of its own (`bot:<id>`) kept to its projects;
- [Bots, later additions](ai-and-notes/bots-more.md): R11 on: fresh chats, done held, Workspaces at once, Pause all, side threads, memory's trail, teams, suggestions, pages (X18) and what came after
- [Rooms (X11)](ai-and-notes/rooms.md): `botRooms.ts`, `shared/roomRoute.ts`: a bot group's shared chat, routed
  without AI (@Name, @everyone, topics, a fallback); hand-ons held to BOT_SENDS and BOT_HOPS
- [Notes](ai-and-notes/notes.md): On unless `settings.notes` is false (Settings › General › *Pages*;
- [Your endpoint](ai-and-notes/your-endpoint.md): Settings › AI › Runs with:
- [Keys in the Keychain (`keychain.ts`)](ai-and-notes/keys-in-the-keychain.md): `keyRead(name, path)` and `keyWrite(name, path, key)` keep Laki AI's two keys (`openrouter`, `endpoint`):
