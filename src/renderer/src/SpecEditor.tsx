// A spec's editor (experimental, loaded only as a Specs page opens one): BlockNote, as specdrop has it (its
// web/editor.tsx), with specdrop's diagram block (diagram.tsx) and its slash menu items. Pasted and dropped files and a
// diagram's PNG go to the spec's files/ (planUpload): blocks keep that path, shown through resolve (a data URL).
// Every change goes to onChange with its Markdown (specmd.ts), which the Specs page saves as README.md.
import { BlockNoteSchema, defaultBlockSpecs, filterSuggestionItems, insertOrUpdateBlockForSlashMenu } from '@blocknote/core'
import { BlockNoteView } from '@blocknote/mantine'
import '@blocknote/mantine/style.css'
import { en } from '@blocknote/core/locales'
import { createReactBlockSpec, getDefaultReactSlashMenuItems, SuggestionMenuController, useCreateBlockNote } from '@blocknote/react'
import { type DragEvent, type ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { type Diagram, DiagramEditor, DiagramLinksCtx, DiagramView, DiagramViewer, KINDS } from './diagram'
import { doneOf } from './nodeState'
import type { SpecMention } from './nodeState'
import './plans.css'
import { type Block, blocksToMarkdown, liftDiagrams, readmeBody, restoreBlocks } from './specmd'
import { openExternal } from './api'
import { ask, useEscape } from './ui'

export type SpecFiles = { upload: (f: File) => Promise<string>; resolve: (url: string) => Promise<string>; open?: (path: string) => void /* U308: an attachment that isn't a picture, clicked */ }
// the links a document keeps: BlockNote's own list (http, https, mailto, tel…, or a path) and laki://
const linkOk = (href: string) => !/^[a-z][a-z0-9+.-]*:/i.test(href.replace(/[\0-\s]/g, '')) || /^(https?|ftps?|mailto|tel|laki):/i.test(href.trim())

export { useEscape } // moved to ui.tsx (X18: a bot's page modal has it too)

// blocks just inserted from the slash menu open their editor at once (not on later loads): one drawn before its insert
// returns (BlockNote draws a block as it's made) is opened through openers, one drawn after finds itself in openOnMount
const openOnMount = new Set<string>()
const openers = new Map<string, () => void>()

const DiagramBlock = createReactBlockSpec(
  { type: 'diagram', propSchema: { kind: { default: 'flowchart' }, data: { default: '' }, png: { default: '' } }, content: 'none' },
  {
    render: ({ block, editor }) => {
      // parsed again only as it changes: a new value each time would lay its diagram out and redraw it again
      const value = useMemo((): Diagram => {
        try {
          return JSON.parse(block.props.data) as Diagram
        } catch {
          return { kind: block.props.kind, nodes: [], edges: [] }
        }
      }, [block.props.data, block.props.kind])
      const [open, setOpen] = useState(() => openOnMount.has(block.id))
      const [reading, setReading] = useState(false)
      useEffect(() => {
        openers.set(block.id, () => setOpen(true))
        return () => void openers.delete(block.id)
      }, [block.id])
      const close = () => (openOnMount.delete(block.id), setOpen(false))
      const remove = () => void ask('Delete this diagram?', { text: value.nodes?.length ? 'It goes from the spec, with everything drawn on it.' : 'It goes from the spec.', ok: 'Delete', danger: true }).then(y => y && editor.removeBlocks([block]))
      const empty = !value.nodes?.length
      const links = useContext(DiagramLinksCtx)
      const done = doneOf(value.nodes ?? [], links?.stateOf) // V21: "2 of 6 done"
      return (
        <div className="sd-block" contentEditable={false}>
          <div className="sd-block-head">
            <span className="eyebrow">{KINDS[value.kind]?.title ?? value.kind} diagram</span>
            {done && <span className="muted small">{done}</span>}
            <span className="row-actions">
              {!empty && <button onClick={() => setReading(true)}>View</button>}
              <button onClick={() => setOpen(true)}>Edit</button>
              <button onClick={remove}>Delete</button>
            </span>
          </div>
          {empty ? <div className="sd-empty">Empty: click Edit</div> : <DiagramView value={value} />}
          {open &&
            createPortal(
              <Modal onEsc={() => {} /* Esc never closes the editor: its Close asks when something isn't saved */}>
                <DiagramEditor
                  value={value}
                  onCancel={close}
                  onSave={async (next, png) => {
                    // ponytail: the old PNG stays in files/; a stale one is never linked again. One that fails to upload: the
                    // drawing is kept without it (README.md then has its text only)
                    const url = png ? await (editor.uploadFile!(new File([png], 'diagram.png', { type: 'image/png' })) as Promise<string>).catch(() => '') : ''
                    editor.updateBlock(block, { props: { data: JSON.stringify(next), png: url } })
                    close()
                  }}
                />
              </Modal>,
              document.querySelector('.app') ?? document.body, // in it: plans.css's rules for it start there
            )}
          {reading && <ReadDiagram value={value} onClose={() => setReading(false)} />}
        </div>
      )
    },
  },
)

function Modal({ onEsc, children }: { onEsc: () => void; children: ReactNode }) {
  useEscape(onEsc)
  return <>{children}</>
}
export function ReadDiagram({ value, title, onClose }: { value: Diagram; title?: string; onClose: () => void }) {
  useEscape(onClose)
  return <DiagramViewer value={value} title={title} onClose={onClose} />
}

const schema = BlockNoteSchema.create({ blockSpecs: { ...defaultBlockSpecs, diagram: DiagramBlock() } })
type Editor = typeof schema.BlockNoteEditor

const diagramItems = (editor: Editor) =>
  Object.entries(KINDS).map(([kind, k]) => ({
    title: `${k.title} diagram`,
    subtext: k.says ?? 'Boxes and arrows',
    aliases: ['diagram', 'draw', kind, ...(k.aliases ?? [])],
    group: 'Diagrams',
    icon: <span className="slash-icon">◇</span>,
    onItemClick: () => (id => (openers.get(id) ?? (() => openOnMount.add(id)))())(insertOrUpdateBlockForSlashMenu(editor, { type: 'diagram', props: { kind } } as never).id),
  }))

// files on the clipboard or in a drop become blocks of their own; rich text carrying a picture (Excel, Docs) pastes as text
function droppedFiles(dt: DataTransfer | null): File[] {
  const files = [...(dt?.files ?? [])]
  const html = dt?.getData('text/html')
  const rich = html && new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim()
  return rich ? [] : files
}
const blockType = (mime: string) => (['image', 'video', 'audio'].find(t => mime.startsWith(`${t}/`)) ?? 'file') as 'image' | 'video' | 'audio' | 'file'
async function insertFiles(editor: Editor, files: File[], at: { id: string }, placement: 'before' | 'after' = 'after') {
  let ref: { id: string; content?: unknown } = editor.getBlock(at.id)!
  for (const file of files) {
    const partial = { type: blockType(file.type), props: { name: file.name } } as never
    const empty = Array.isArray(ref.content) && !ref.content.length
    const block = empty ? editor.updateBlock(ref as never, partial) : editor.insertBlocks([partial], ref as never, placement)[0]
    ref = block
    placement = 'after'
    try {
      editor.updateBlock(block, { props: { url: String(await editor.uploadFile!(file, block.id)) } } as never)
    } catch (e) {
      editor.updateBlock(block, { type: 'paragraph', content: `⚠ couldn't save ${file.name}: ${(e as Error).message}` } as never)
    }
  }
}

// light or dark, as the theme is now: BlockNote's menus follow it, plans.css paints the rest with the theme's colors
const scheme = () => (getComputedStyle(document.documentElement).colorScheme.includes('light') ? 'light' : 'dark')

// initial: spec.json's blocks, or README.md's text (an agent's, or a new one's headings) parsed; keep: the blocks it
// had before README.md changed, so what came back the same stays itself (specmd.ts restoreBlocks: drawings, attachments)
// onReady: what it holds as it opens (a title change saves it before any edit)
// tick: a check-list item set from outside (a Spec's briefCheck), in place: not an edit, what's typed kept; onReady hears
// the document after it
// badges: A37's, words after an item's text as CSS (SpecChecks.tsx badgeCss): the blocks are the editor's to draw
export function SpecEditor({ initial, files, onReady, onChange, placeholders, tick, mentions, badges }: { badges?: string; initial: { blocks?: unknown[]; markdown?: string; keep?: unknown[] }; files: SpecFiles; onReady?: (d: { blocks: unknown[]; markdown: string }) => void; onChange: (blocks: unknown[], markdown: string) => void; placeholders?: Record<string, string>; tick?: { block: string; checked: boolean }; mentions?: () => SpecMention[] }) {
  const editor = useCreateBlockNote({
    schema,
    // laki:// links stay links (BlockNote drops a scheme it doesn't know); a click goes through the app (a laki:// one
    // selects, never starts anything; others in the browser)
    links: { isValidLink: linkOk, onClick: e => void ((a => a && openExternal(a.href))((e.target as Element).closest?.('a'))) },
    ...(placeholders && { dictionary: { ...en, placeholders: { ...en.placeholders, ...placeholders } } }), // an empty block's words (To-dos': not BlockNote's "List")
    initialContent: initial.blocks?.length ? (initial.blocks as never) : undefined,
    uploadFile: f => files.upload(f),
    // only images show in the text (planFile's data URL); a video, audio or other file block is a row (plans.css), and a
    // click opens it (files.open)
    resolveFileUrl: url => (url.startsWith('files/') ? files.resolve(url) : Promise.resolve(url)),
    pasteHandler: ({ event, editor, defaultPasteHandler }) => {
      const dropped = droppedFiles(event.clipboardData)
      if (!dropped.length) return defaultPasteHandler()
      void insertFiles(editor as Editor, dropped, editor.getTextCursorPosition().block)
      return true
    },
  })
  // README.md in: parsed once, as the editor's first content (not a change of the user's: no save)
  const last = useRef<string>(undefined)
  const loading = useRef(false) // its own replaceBlocks fires onChange: not an edit
  useEffect(() => {
    const ready = () => onReady?.({ blocks: editor.document, markdown: blocksToMarkdown(editor.document as Block[]) })
    if (!initial.blocks?.length && initial.markdown !== undefined) queueMicrotask(() => { // past this effect: a drawing's block draws itself with flushSync, which React refuses inside one
      const lifted = liftDiagrams(readmeBody(initial.markdown!))
      const parsed = restoreBlocks(editor.tryParseMarkdownToBlocks(lifted.md) as Block[], initial.keep as Block[] | undefined, lifted.diagrams) as ReturnType<typeof editor.tryParseMarkdownToBlocks>
      // a heading with nothing under it (a new one's): an empty line there to write in
      const blocks = parsed.flatMap((b, i) => (b.type === 'heading' && (!parsed[i + 1] || parsed[i + 1].type === 'heading') ? [b, { type: 'paragraph' } as never] : [b]))
      loading.current = true
      if (blocks.length) editor.replaceBlocks(editor.document, blocks)
      loading.current = false
      last.current = JSON.stringify(editor.document)
      ready()
    })
    else ready()
  }, [editor])
  useEffect(() => {
    const b = tick && editor.getBlock(tick.block)
    if (!tick || !b || (b.props as { checked?: boolean }).checked === tick.checked) return
    loading.current = true
    editor.updateBlock(b, { props: { checked: tick.checked } } as never)
    loading.current = false
    last.current = JSON.stringify(editor.document)
    onReady?.({ blocks: editor.document, markdown: blocksToMarkdown(editor.document as Block[]) })
  }, [tick])
  // BlockNote fires onChange on a remount too: only a real edit saves
  last.current ??= JSON.stringify(editor.document)
  const changed = () => {
    if (loading.current) return
    const doc = JSON.stringify(editor.document)
    if (doc === last.current) return
    last.current = doc
    onChange(editor.document, blocksToMarkdown(editor.document as Block[]))
  }
  // U308: an attachment's row, clicked: opened by the page, not BlockNote's (it only knows a link)
  const onFile = (e: React.MouseEvent) => {
    const b = (e.target as Element).closest?.<HTMLElement>('.bn-block-content[data-url^="files/"]')
    if (!b || !files.open || !/^(file|video|audio)$/.test(b.dataset.contentType ?? '')) return
    e.preventDefault()
    e.stopPropagation()
    files.open(b.dataset.url!)
  }
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    const dropped = droppedFiles(e.dataTransfer)
    const target = (e.target as Element).closest?.('[data-id]')
    const at = target && editor.getBlock(target.getAttribute('data-id')!)
    if (!dropped.length || !at) return
    e.preventDefault()
    e.stopPropagation()
    const r = target.getBoundingClientRect()
    void insertFiles(editor, dropped, at, e.clientY < (r.top + r.bottom) / 2 ? 'before' : 'after')
  }
  return (
    <div className="editor-wrap" onDropCapture={onDrop} onClickCapture={onFile}>
      {badges && <style>{badges}</style>}
      <BlockNoteView editor={editor} theme={scheme()} slashMenu={false} onChange={changed}>
        <SuggestionMenuController triggerCharacter="/" getItems={async q => filterSuggestionItems([...getDefaultReactSlashMenuItems(editor), ...diagramItems(editor)], q)} />
        {/* U25: @ picks a workspace, a PR, a spec or a bot and leaves "@name" linked to it. ponytail: a plain link, not an
            inline content type of its own: README.md carries it as [@name](laki://…) and any Markdown reader keeps it */}
        {mentions && (
          <SuggestionMenuController
            triggerCharacter="@"
            getItems={async q =>
              filterSuggestionItems(
                mentions().map(m => ({ title: m.name, subtext: m.sub, group: m.group, onItemClick: () => editor.insertInlineContent([{ type: 'link', href: m.href, content: `@${m.name}` }, ' ']) })),
                q,
              )
            }
          />
        )}
      </BlockNoteView>
    </div>
  )
}
export default SpecEditor
