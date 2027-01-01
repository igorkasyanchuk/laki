- **CSV** (`SidePanel.tsx` `CsvTable`, `text.ts` `csvSep`/`parseCsv`/`toCsv`): a `.csv`/`.tsv` preview's Table (or
  Raw, `laki.csv`); editing a cell rewrites the file through `toCsv` (`parseCsv`'s `quoted`, cell by cell: a quoted cell stays quoted, a
  new row's like the row above, a new column's like the cell before; LF only: FilePreview's save puts CRLF back), saved like the
  text edit. An Excel workbook (`.xlsx`, `.xlsm`): fileRead's `sheets` (the daemon's `sheet.ts` `readSheets`: the zip
  through node's zlib, each sheet's values; dates by their cell's number format, the 1904 system too; `SHEET_ROWS`,
  `SHEET_COLS`, `SHEET_CELLS`, 20 MB, a part inflated past 64 MB refused, 96 MB inflated in all; each part inflated and
  read once per call (20 sheets that point at one part: one read), shared strings no more than `SHEET_CELLS`; one pass
  over each part's tags (`walk`), no pattern that can run to the end per start; no table on a host: a file card). It
  runs in a worker (`files.ts` `sheetsOf`, the entry `sheetWorker.ts`, `out/main/sheetWorker.js`): 256 MB of heap, 3 s,
  past either or a limit a file card with *Too big to show as a table* (`why`), so a crafted workbook never stalls the
  daemon, shown read only by
  `CsvTable`'s `grid`, a `.seg` tab per sheet (`.pv-sheets`). A PowerPoint deck (`.pptx`, `SLIDES_MAX` 50 MB): fileRead's
  `slides` (`daemon/slides.ts` `readSlides`, in the same worker with `kind: 'slides'`, on `sheet.ts`' `unzip`/`walk`): each
  slide's elements in EMU (groups flattened through their transforms; placeholders placed from the layout, then the master;
  theme colors through the master's theme), text runs, pictures as data URLs (`PICS_MAX` 24 MB in all; a linked one, a
  part outside the deck (`partOf`) or an unknown type: a label), tables, a label for a chart, SmartArt or object; `SLIDES`
  100, `ELS` 400 a slide, `NODES` 200k (`cut`). A `.ppt` or an OLE file (an encrypted `.pptx`): `why`. `SlidesView.tsx`
  (lazy, `slides.css`) draws them in `cqw` units; a click picks an element and its note goes out as a file comment
  (`FileNote.where`: *slide n, its label*). The Artifacts gallery's big view draws them too. A Word
  document (C24: `.docx`, `.docm`, `DOC_MAX` 50 MB): fileRead's `doc` (`daemon/doc.ts` `readDoc`, the same worker, `kind:
  'doc'`): blocks in order, a heading (its style's name or outline level, so a localized id too), a paragraph, a list item, a
  table's row; an item has its list's kind and its own number (V83: `word/numbering.xml`, counted per `numId` and level, a deeper
  level starting over; `shared/docList.ts` `listsOf` nests them, `itemMark` says them as text), a row `head` when Word marks it a
  header row, else a table's first; no pictures, macros, link addresses, comments or headers; deleted (`delText`) and moved-away text and a box's
  second copy (`Fallback`) left out; `DOC_BLOCKS` 5,000 or 500,000 characters (`cut`). A `.doc`, an encrypted one, a zip without
  `word/document.xml` or one past the limits: `why`. `DocView.tsx` (lazy, `doc.css`, on Markdown's `.md`) draws it as
  React text, never the file's markup; the gallery its first lines, then all of it big. A SQLite database (#1: `.sqlite`, `.sqlite3`, `.db`,
  `.db3` with SQLite's header, 2 GB at most; `daemon/db.ts`) comes with its tables (`fileRead`'s `db`; each count stops
  past `DB_COUNT_MAX`, 10,000: `more`, *10,000+ rows*), and `DbView`
  asks `dbRead` (FilePreview's `db`, the `file.db` cap) for a table's rows (`DB_ROWS`, sorted by a column's head,
  filtered by words in any column: `LIKE` with `%` and `_` escaped), its schema (its CREATE, indexes and triggers) or a
  query (SELECT or WITH only, one statement, `DB_QUERY_ROWS`), opened read-only, in a worker (`files.ts` `dbOf`,
  `dbWorker.ts`: 256 MB, 5 s); Copy as CSV. ponytail: no editing yet, nor a host's database. Math: `shared/markdown.ts`
  reads Pandoc's dollar rules (`inline`'s `math`, `display` for `$$…$$` in a sentence; `parse`'s `math` block for `$$`
  on lines of its own, no blank line inside: `mathBlock`; `texOf` as written, what `markdownHtml` and `cellText` give);
  `MarkdownView.tsx` `MathTex` draws it with KaTeX (`katex`, the copy mermaid takes, named in package.json's devDependencies at the same version; its CSS and its fonts, bundled files, and
  `katex/contrib/copy-tex` imported on the first formula: out of the first load), `trust: false`, `throwOnError` (an error:
  the TeX as written, the error its tip); `MathBlock` is the card (`.md-math`, Copy LaTeX). ```` ```mermaid ```` blocks: `MarkdownView.tsx` `Mermaid`, the `mermaid` package imported on first use
  (`securityLevel: strict`), each chart an `<img>` of its SVG (inline, a brainstorm's 50 were 18k nodes that every
  next chart laid out again), in `FONT` (an image has no web fonts), drawn once ui.tsx' `useNear` says it nears the
  screen, one at a time with a yield between (`turn`), kept by theme and text (`pics`, 200). Drawn, it's ui.tsx' `ZoomPic`: ⌘-scroll
  or a pinch (a wheel with ctrlKey, a non-passive listener; a touch screen's two pointers) zooms 1× to 8× about the pointer (a `transform` on the
  `<img>`), a drag pans once zoomed, a double click zooms 2× there or fits it and drops its height, its corner's + − Fit (`.zoom-ctl`); CSS `resize: vertical` is its grip.
  A picture shown big (`BigPic`, `.zoom-pic`: the artifacts' big view, the Reader's, Laki AI's, a terminal link's card) is the same, a plain scroll panning it, + − Fit always shown. `useNear` also holds back
  diagram.tsx' `DiagramView` (a React Flow each) until scrolled to; a prototype's frame is `loading="lazy"`.

U184, the Files tab's own file actions: FilesTab.tsx (lazy) renames in the row (`ren`; `want`: the row to focus once the list has it) and hands *Rename…*, *Duplicate*, *Delete* to `PanelApi.menu` as `more`.
`PanelApi.fileOps` loads fileActs.ts; App's `movedFile` puts open previews on the new path. The daemon's fileMoves.ts: every path through `inside` and never `.git`; `fileRm` keeps each file as a blob
(`hash-object --no-filters`, so byte for byte), its folders and which are programs in an Undo record (`gone`), which `hunkRedo` refuses to put over a file made since (one there as it was is left: an Undo cut short goes on, and a delete that stops half way is taken back by it); `{ ask }`: no Undo there, call again with `sure`.
