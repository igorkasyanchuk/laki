### Sidebar on the right

`settings.sideRight` (#9, not on a phone: `narrow`): App.tsx adds `.side-right` to `.app`; styles.css
reverses `.app`'s row and `.body`'s (the side panel and the info panel at the page's left), so nothing remounts (a
terminal, a webview, the Reader keep their nodes: ui-smoke's side-right step marks one). The borders, `.sp-handle`,
`.rail-auto` and its edge and pin, the rail's hairline (`::before`) and `.side-float`'s sidebar mirrored; the page's
heads (`.tabbar`, `.bare-bar`, `.settings-head`) keep the traffic lights' 76px. `SideHandle` takes `right` (its `right`
offset, the width from `innerWidth - clientX`); `PanelHandle` reads `.side-right` from its panel (`clientX - left`).
Menus and tips need nothing: both keep inside the window already.
