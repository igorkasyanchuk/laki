### Rooms (X11)

`botRooms.ts`, `shared/roomRoute.ts` and Bots.tsx `BotRoomView`: a bot group's shared chat, opened from
the group's ⋯ › *Open room* (`Grouped`'s `groupMenu`). `state.botRooms` (`BotRoom`: the group, each member's topics,
a fallback, its last 100 messages; the view's `botRooms` with Bots on). `routeRoom` is pure and the same in the
daemon and the composer's preview (no AI call): @everyone, then @Name (longest names first, case aside; an address's
`me@name` isn't one), then the topics' whole words: exactly one member's routes there; none or several the fallback,
else `needMention` and `botRoomSay` refuses ("Name a bot with @"), the draft kept. Each bot it goes to answers in its
own turn (`botRun`: its own chat, spend, vault, projects and rights), asked with the room's last 20 messages fenced as
data, never instructions; its answer goes in the room under its name. An answer that names another member hands it on
as `botMessage` does (A77: a message of yours is a `Wave`: who answers it now, the view's `answering`, and one
`AbortController` whose signal every `botRun` of it has; `botRoomStop` aborts the room's waves: nothing more is handed on, one line says so): `BOT_SENDS` a day on the sender, `BOT_HOPS` a chain, `ROOM_WAVE` (6) hand-offs in all for one
message of yours (S31: answers that each name several bots grow round on round), then a Laki line says it stopped (the
wave's once); @everyone is one round (no hand-ons). S31: another bot's words reach the next one fenced, after an
`untrusted` line (botMessage's way); the user's come as they are. Off bots aren't members; a bot moved out of the group stops being one.
A144: who was asked is in the room's `waits` till its answer, error or Stop is said; what a restart finds there gets one
Laki line (`roomsStart`) with `again`, and *Ask again* (`botRoomAgain`) asks those bots your same message once. A hand-on is only named.
A113: a workspace started or messaged in a room's turn is one more thing owed (`Bot.owes` with `room`, beside A109's asker): the bot's
accepted Done: comes to the room under its name (`result`, no turn, no hand-on), or Laki's line why none does (`owesTick`).
The answer that started it keeps `ws`; the page draws each one's state from the view.
