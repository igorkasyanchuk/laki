# What agents put on your screen

`popupShow` (laki_show, laki_popup of before, `laki show --view`, a workflow's Show you block) ends in a window or a corner
card of the app's. The queue is `shared/showQueue.ts`, pure; its state is App's `showQ`, fed by `useDaemon.ts`' `show`.

- **The queue (U56)**: `{ up, next, cards }`. One window is up; the ones that come meanwhile wait in `next`, in turn. A window
  that comes while you type (`TYPING_MS`, 1.5 s since the last key that writes, heard on `window` before xterm.js) or over
  another dialog (`dialog[open], .overlay`) is a card with *Show* instead. Nothing that asks (`choices`, or the event's
  `waits`) is ever dropped; cards that only tell are capped at 50. `showCards` draws three, the asking ones first, and
  *+N more: <who>* for the rest. Opening a run (`showAside`) turns what waited into cards.
- **The keyboard**: `ShownDialog` is a `Modal` (showModal, the top layer). Nothing in it takes the focus but the window
  itself, so a ⏎ meant for a terminal picks no choice; Esc is Modal's, for the top dialog alone. The next window uses the
  same Modal, so the focus goes back where it was once the last closes; one opened from its card, or a card answered, goes
  back to `before` (the last place outside them).
- **What it shows** (F34, F35, A45): `ShownBody.tsx`, loaded with the first one that has more than words. A file comes as
  its name, kind and path in its workspace; the bytes by `popupFile`. Two pictures: `ImageCompare`. A page or Markdown:
  `ArtifactPane`, the artifact viewer's inside (`Artifacts.tsx`, out of panels.tsx and loaded as one opens), its props from
  Dialogs.tsx' `artProps`. Anything without a viewer: a card with Quick Look, Open, Show in Finder.
- **A live page's answer**: the page's address has `?show=1` and the theme's colors. `showAnswer` takes a message only from
  that frame's `contentWindow`, while the window is up; it shows as JSON under the page, and *Send* waits half a second after
  each change, so a page can't swap it under your click. A bot's own page (`BotPage.tsx`) has no such bridge.
- **The UI kit**: `UiBlock`'s `onRun` (a form's submit, a select) is a popup's; without it (a chat's answer) those controls
  are off and say why (`runsOff`).
- **Web pictures** (`webPics.ts`): a picture from another site in a chat waits for a click (`WebPic`; a laki-ui block's by
  `gatePics`, before it's in the page), unless `settings.webPics` is `always`. Its way in is the daemon's `/img`.

Tests: `test/show-queue.test.ts`, `test/show.test.ts`, `test/show-page.test.ts`, `test/web-pics.test.ts`.
