### Artifacts by kind: chips, the filter, From Laki (U26)

renderer/artChips.ts, pure: `artPick(files, links, chip, filter)` gives the
cards (a kind's, or the words', from the whole storage folder; All: links first) and each chip's count (the words
aside, so a chip stays put); a kind is shared/storage.ts' `kindOf` (a link: Links). `ArtifactsBar` keeps the chip per
workspace (localStorage `laki.artChip.<ws>`: this window's, as the page's other view choices); chips only with two
kinds or more, or with Laki's own files (`chips` empty: the head as it was); the filter from 12 artifacts up. A kind
or words: `here` is that flat list (the folder in each card's second line, ← → in the big view go through it); All
with none: today's folders and files, `agentsOwn` (scratch/, chats/ and Laki's own left out). From Laki: rows
(`lakiRows`: proof turns, briefs, flows, canvas.html), the Proof card through `ArtifactsApi.proof` (its tab, Dialogs'
`ws.proof.tab`), a brief through `brief` (its page, while Labs' Brief is on), else the newest file big. Larger: the
same tools on top, cards by day (fold.ts `recentGroups`, none running). A `.csv`/`.tsv` card: `DataHead`, its first 6
lines as a table, its rows' count when read whole (fileRead's `cut` unset). ponytail: no quoted fields in `csvHead`.
test:ui's `art-chips` steps.

V68: the Artifacts gallery in Frosted: its previews and kinds' chips as glass (`--f-fill`, `--f-hi`, `--f-edge`; a picked chip `--f-fill-up`), squircle corners where corner-shape is drawn. A preview's frame (`.art-gframe`) is the theme's `--bg` till its page loads (`.painted`, white then): no white box flashing in dark.

The viewer's and the strip's frames load from the daemon's address (App.tsx `base`, NewWindow.tsx `base`): read again on each connect, so a daemon started again on another port doesn't leave every HTML artifact blank.

**What it keeps in memory** (R159): `Artifacts.tsx`'s `seen` has each read file's content by path and time. `artStale` names
what goes as the list or `seen` changes: a rewritten or removed file's, then past 60 the ones used longest ago (`asked`, a
Set in that order); never a card's in view (`sight`, from `AutoThumb`'s `onSeen`) or the one shown big. One let go of is
read again as it comes in view.

**A card's live page** (U128, R158): `AutoPages.tsx` runs a list's page previews by themselves as they come in sight
(`pageAuto.ts` `autoLive`: the nearest the middle, the strip's 8, Larger's 24; the 3 newest you touched run on out of sight). The
strip's and Larger's ask for `?still=1`: `artifactPage` puts `ART_STILL` (shared/artHosts.ts) before the page's own scripts, and
3 s after its load and its first moment in sight (a card loads 200 px ahead, where Chromium draws no frame) its animations and media are paused and no frame or timer starts. Measured in a blank window, a page of
40 moving boxes and a canvas: 8 live take 20% CPU (renderer and GPU), 8 stilled 0; memory is the same (about 260 MB).

F171: *important*, first in every list. The daemon's `artMark.ts`: a workspace's files in `<storage>/.laki-important.json` (12 at
most, its pinned links among them: a link's mark is its pin, taken off the link stays), a bot's own files and links in `Bot.important`. `artMark({ ws, path |
url, important })` (you, Laki AI, a bot, an agent in its own workspace) and `botArtMark({ id, … })` (the window's). `artifactList`,
`botArtifacts` (with links), `artifactPick` and Search (`omniArt.ts`) give `important` and put them first; the strip has its chip
and cards first (`artChips.ts`), a right click marks. U312: `BotView.shelf`, read as artifacts are scanned (`shelvesNow`), is
`BotTabs.tsx` `BotShelf`, over the bot's chat.

U190 (`daemon/artRm.ts`; the user's alone, API 511, cap `art.rm`): `artifactRm { ws, paths }` looks at each first (`artFile`: no link, nothing hidden,
no `chats/` or `scratch/`, inside the folder; nor Laki's own, `kindOf`; one refused: none goes), then `storageIO.ts` `moveIn` puts it in
`scratch/.deleted/<id>/<its path>`, its time set to now (scratch is tidied by age). `artifactBack` undoes it as old as it was, unless a new
file has a name; what each deletion moved is in memory, so Undo is that run's. PanelApis.tsx `rmArts` (the toast), Artifacts.tsx `rm`, `picked`.

**A document as a page** (V95, `docPage.tsx`, `docPage.css`): a Markdown or Word artifact shown big, in the big view and
`ArtifactPane`, is `DocPage` around its `.art-md` (the notes' box stays the document alone): `.doc-sheet` 760 px at most, and
with three headings or more `.doc-toc` at its left from a 1,000 px container. `headings.ts` `headingsOf` reads the drawn
page (the Outline menu's too); one IntersectionObserver on `.art-big`, and its `scrollend`, mark the heading you're in. The
footer (`.doc-foot`) is a container of the same width: its Outline button goes while the list shows.
