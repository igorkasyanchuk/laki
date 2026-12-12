### Rooms (X11)

`botRooms.ts`, `shared/roomRoute.ts` and Bots.tsx `BotRoomView`: a bot group's shared chat, opened from
the group's ⋯ › *Open room* (`Grouped`'s `groupMenu`). `state.botRooms` (`BotRoom`: the group, each member's topics,
a fallback, its last 100 messages; the view's `botRooms` with Bots on). `routeRoom` is pure and the same in the
daemon and the composer's preview (no AI call): @everyone, then @Name (longest names first, case aside; an address's
`me@name` isn't one), then the topics' whole words: exactly one member's routes there; none or several the fallback,
else `needMention` and `botRoomSay` refuses ("Name a bot with @"), the draft kept. Each bot it goes to answers in its
own turn (`botRun`: its own chat, spend, vault, projects and rights), asked with the room's last 20 messages fenced as
data, never instructions; its answer goes in the room under its name. An answer that names another member hands it on
as `botMessage` does: `BOT_SENDS` a day on the sender, `BOT_HOPS` a chain, then a Laki line says it stopped; @everyone
is one round (no hand-ons). Off bots aren't members; a bot moved out of the group stops being one.
