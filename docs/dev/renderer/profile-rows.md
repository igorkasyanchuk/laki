### Profile rows (Settings › Agents & profiles, U27)

Each profile is a `ProfileRow` (renderer/ProfileRow.tsx): its switch, its name (the input once open, saved on blur or
Enter, a warning line when another profile has it: the first one starts), a button (`.profile-row`, `aria-expanded`)
with shared/profileSays.ts' `profileBadges` (model, effort, mode, account, fast, sandbox, wrapper, ACP, a command's
program; never env, flags or a command's arguments; a bypass, by its mode or its flags, `data-tone="bad"`, on or off)
and *default* where `settings.agent` (unset: `claude`) is its name, then ⋯ (ui.tsx `useMenu`, one slot for the page).
Open, the form every profile had, as it was (the agent's select on top). ai.ts' `profilesAsk` says a profile with the
same badges.

Settings.tsx keeps the list (`profileActs(i)`): Duplicate (`freeProfile`, under the original, opened with its name
focused, as *Add command*'s is), Make default (an on one), Move up and down inside its agent's group (the list's order
is the menus'), Turn off and Remove (not the last one). A rename moves the default with it; turning the default off or
removing it sets `agent: null` (the window saves the whole settings, so `undefined` would keep the old one; null reads
as none everywhere, as presetSave's unset). Remove's toast Undo puts it back at its index in the list as it is then, its
key and the default with it (through onSave once the page is closed). Rows open by `keys.current`, the list's keys kept
in step on each insert, swap and removal. Keys on a row: ↑ ↓ (the page's `.profile-row` buttons), Enter or Space, ⌘D.

The page's order: the intro, the agents' pills (a count each; *not installed* only while the list is the defaults, the
one place the view says which agents are found), each agent's group (`Group`'s `id`: `profiles-<agent>`), Reset, then
Versions, the three switches, *What agents call* and MCP servers. A Settings search for a field inside a profile's form
opens the first profile (the spot effect's `again`) and finds it there. Nothing new in the daemon: settingsSet, the
window's alone for presets (gates.ts). test:ui's profiles steps; `test/profile-says.test.ts`.

## The model picker (U16, U17)

Every place a model is picked uses `ModelPicker.tsx`: a profile's row, Settings › AI's Model and Fast model, a bot's
and each fallback's, a group's (GroupEdit), a workflow's agent step, the Done check's second opinion, and New
workspace's model chip (`useModelMenu`, its own chip kept). `useAgentModels(agent, preset)` keeps one list per agent
and profile in a module Map for the window's life, shared by every picker, with its status (`idle`, `loading`, `ok`,
`err`); a failure or an empty list is never kept as the answer, so the next picker to open asks again (agentModels'
own MODELS_RETRY still spaces the CLI's runs), and *Refresh models* sends `refresh: true`, which skips it. The menu
(`modelItems`): the filter, Favorites (settings.favModels, `<agent>:<id>`, folded by favFolded), default, the
agent's models (each its name, line and context window, *200k* or *1M*, where models.json or its own name says one: C33, the daemon's
`ctxSaid` on `agentModels`' answer, so models.json stays out of the bundle; MODEL_SAYS' price pill for claude's own, else *default* on its default),
*Loading models…* or why none came back, *Another model by name…* and *Refresh models*. It is drawn again in place
(useMenu's third: the items while it's open, its filter kept) as a list comes. `EffortPick` offers only the model's
efforts (`effortsFor`: its own, its default's when none is picked, else the agent's fixed list). OpenRouter, an
endpoint and a custom command have no list: a box for the id, as before. No new daemon method. test:ui's
`profile-model` and `model-star` steps; `test/units-more.test.ts` (modelRows, effortsFor); `test/presets.test.ts` (U16).
