# A bot's Settings

U130: `Bots.tsx` `BotSettings`: its icon, name and On over the parts (`PARTS`: General, Runs with, Limits, Folders,
Permissions, Vault, Tools). General, Runs with and Limits are cards (SettingsKit's `Group`, its heading an `h3`) of
fields: `botFields.ts` `BOT_CARDS` says which field is in which card and its name, `BotSettings`' `fields` draws each
one's control (a falsy one isn't shown: no other bots, no sign-in needed; a card with none goes too).
`test/bot-settings.test.ts` holds each field to one card, none lost. A new field: a line in `BOT_CARDS`, its control.

`BotTabs.tsx` `BotField`: the name, what it does (`.bot-says`), then the control. One control is a function given its
`aria-labelledby` and `aria-describedby`; several are a named group. A switch: `flip`, SettingsKit's `Says` in the
switch, so both are its name. A placeholder is only an example. The explanation's color is 45% of the text in the
hints' (`bots.css`; `test/contrast.test.ts` `SAYS`: 7:1 in Midnight, Laki and Laki light, 4.5:1 elsewhere). The rules
are under `.bot-set`: *New bot* and the team form share `.bot-form` and stay as they were.

General: `IconPick` (*Character* on or off, then ui.tsx `iconItems` in a menu; an icon picked clears `face`), the group
a datalist of the groups or a new name; Quick prompts `BotPromptsEdit`, Quiet hours `BotQuietEdit`, Fresh chat
`BotFresh`. Runs with: `BackendPick`, model, effort; the wake-up model; `BotSignIn`; R16's `BotFallbacks`. Limits:
Projects, Spend a day, Spend a month (A143: `Bot.capMonth`, cap.ts `botOver`: the month's first, then the day's; `spentMonth` keeps the days before today, `monthRoll`; lifted on the 1st or as the field is raised, never by today's raise) with `BotCost`, Idle wake-ups, Workspaces at once, `BotStorage`. Smoke's `bot-settings-parts` walks every part: each control named, each
explanation in sight; test:sheet has the page (`bot-settings`, the phone's too).

A189: `Bot.acts` (`merge`, `ship`, `archive`: `self`, `ask`, `never`; the window's alone, as `level`): `shared/actMay.ts` `actGate`,
asked by `aiMerge`, `aiShip` and laki_archive on a turn that isn't your message (ai.ts `actWay`). Unset is `self`, but a PR whose
`checks` are '' asks (refused with never ask on). `ask` with never ask is an Inbox card (`ownerAsk.ts`; a PR gone red or closed by
then isn't merged, nor a workspace shipped where an agent began to work since, and the card stays). A hand-off or a workspace it didn't start keeps its own, stricter rule.
A365: `acts.handed` (`merge`, `archive`, API 548) lets a hand-off that is another bot's message (`t.by`; not an agent's, nor a report's) go as its own turn would: only beside
`self`, its own workspaces, no red or pending PR, nothing an archive doesn't keep (`lose`: ignored files, submodules); `originOf` names the asker in Activity. `actsSay` is
`botSystem`'s sentence and laki_bot_workspaces' `byItself`. A bot's file (Export) doesn't carry it: permissions never go.

A337 (`botText.ts`): `botSet` keeps each of `about`, `instructions` and `goal` it changes as it was (`textsKeep`, once the whole change passed; an
empty one isn't kept) in `<data>/bots/<id>/texts.json` (0600, newest first, 10 a field), read by `botTextHistory { id, field }` (the user's
alone, API 509, cap `bot.texts`). Restore and the toast's Undo are a `botSet` with that text. The folder is out of every agent's reach.
