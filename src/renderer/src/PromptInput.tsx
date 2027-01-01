// A prompt for an agent: text, screenshots pasted or dropped in (the daemon saves them; their paths go
// after the text, and the agent opens them), other files too where the caller says how they're saved (saveFile: chips;
// a folder dropped in is its path, typed in), and voice: macOS dictation, or Settings › Voice's cloud (voice.ts). Its
// toolbar, as Claude's: + (images), the mic and its ⌄ (start, the microphone and language, or Voice's settings), then
// tools (the caller's pickers) on the right. App.tsx passes in how the daemon saves an image and how dictation starts.
import { hasCap } from '../../shared/caps'
import { Fragment, lazy, Suspense, type ReactNode, type Ref as ReactRef, type RefObject, useEffect, useId, useLayoutEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from 'react'
import { type ImproveAt, useImprove } from './Improve'
import { type ActionFile, type ArtPick, stripHidden, type Template, templatesFor, type View, wsShown } from '../../shared/types'
import { ArtPicker } from './ArtPick'
import { sendIs } from '../../shared/keys'
import { maskSecrets, secretNamed, secretsIn } from '../../shared/secrets'
import { linesOf, longPaste, pastedFile, plainKey, richPaste } from './paste'
import { ago, bytes } from '../../shared/widget'
import { api, bridge, openExternal } from './api'
import type { ChatDraft } from './drafts'
import { mentionText, useRefDrop } from './refDrop'
import { type AgentCommand, botMentionsOf, completeInto, lineRange, type Mention, completions, keepHow, pathText, type Ref, said, secretName, type Trigger, triggerAt, withPaths } from './text'
import type { PromptMode, PromptRec, PromptScope } from '../../shared/promptHistory'
import { promptModes, promptsIn, withRecent } from '../../shared/promptHistory'
import { askText, closeTo, Icon, keep, load, type MenuItem, openFrom, useMenu } from './ui'
import { useSecretHint } from './secretHint'
import { liveUsd } from '../../shared/talk'
import { cloudVoice, fnOn, historyOpen, liveSet, voiceLive, voiceLiveBy, voiceLiveHere, useHistory, useLevel, useVoice, voiceAgain, voiceAgents, voiceCopy, voiceSendTo, voiceIn, voiceSends, voiceStart, voiceStop } from './voice'

// what an extension's action gives a prompt box: its insert at the cursor, its files attached
// U347: a box's Insert button: the actions' menu; the Reader's and a bot's box have it too, only with something in it
export const InsertButton = ({ list, openMenu, onPick, onErr }: { list?: Inserts; openMenu: ReturnType<typeof useMenu>[1]; onPick: (t: Inserted) => void; onErr: (e: string) => void }) =>
  list?.length ? (
    <button type="button" className="ib" aria-label="Insert from an extension" aria-haspopup="menu" data-tip="Insert from an extension" onMouseDown={e => e.preventDefault()} onClick={e => openMenu(e, [{ head: 'Insert' }, ...list.map(x => ({ label: x.label, sub: x.sub, icon: 'panel' as const, run: () => void x.run().then(t => t && onPick(t), er => onErr(String(er?.message ?? er))) }))])}>
      <Icon name="panel" />
    </button>
  ) : null
// an action's files as a box shows them: a picture with its thumbnail (none: a chip), another a chip
export const filePics = (fs: ActionFile[]): Promise<Img[]> => Promise.all(fs.map(f => (f.image ? api.call<string>('aiImage', { path: f.path }).then(url => ({ path: f.path, url }), () => ({ path: f.path, size: f.size })) : { path: f.path, size: f.size })))
export type Inserted = { text: string; files?: ActionFile[] }
export type Inserts = { label: string; sub?: string; run: () => Promise<Inserted | undefined> }[] // a box's Insert menu: extensions' actions (show prompt)
export type Img = { path: string; url?: string; size?: number; text?: string; far?: true; secret?: string } // secret: #1's, attached on purpose (Attach › Secret…, /secret): its name, the value in its 0600 file at path; far: too big to attach, its own path (keepFile's local); saved file, and a data: URL for an image's thumbnail (none: another file, a chip; size: its bytes; text: a long paste's, #10)

// a Laki AI composer's unsent text and pasted images, per chat (laki.aiDrafts, by key; images as their paths, shown again
// through aiImage, one no longer kept left out): back as the chat opens again, after a restart too, until sent or emptied
type Draft = ChatDraft
type Held = { key: string; text: string; images: Img[]; ready: boolean; kept?: true } // ready: its images are back (nothing written till then)
const DRAFTS = 'laki.aiDrafts'
const stored = (key: string): Draft => chatDrafts()[key] ?? { text: '' }
// ⌘K's Drafts (DraftsSheet.tsx): all of them, and one deleted there, its box emptied too if it's drawn
export const chatDrafts = () => load<Record<string, Draft>>(DRAFTS, {})
// or put back (U40): its box, if drawn, shows what's kept now
const CHANGED = 'laki-chat-draft'
export function chatDraftSet(key: string, d?: Draft) {
  const { [key]: _, ...rest } = chatDrafts()
  const all = d ? { ...rest, [key]: d } : rest
  keep(DRAFTS, Object.keys(all).length ? all : undefined)
  dispatchEvent(new CustomEvent(CHANGED, { detail: key }))
}
// text into a chat's box, after what it has (C60, C61)
export const chatDraftAdd = (key: string, text: string) => (d => chatDraftSet(key, { ...d, text: d?.text.trim() ? `${d.text.trimEnd()}\n\n${text}` : text }))(chatDrafts()[key])
// a key's draft in the stored ones (a storage event's value)
const draftIn = (all: string | null, key: string) => {
  try {
    return JSON.stringify(JSON.parse(all ?? '{}')[key])
  } catch {}
}
const held = (key: string): Held => (d => ({ key, text: d.text ?? '', images: [], ready: !d.images?.length }))(stored(key))
export function useDraft(key: string) {
  const [h, setH] = useState(() => held(key))
  const cur = h.key === key ? h : held(key) // another chat in the same box: its own draft
  const [seen, setSeen] = useState(0) // changed from outside (chatDraftSet): read again
  useEffect(() => {
    if (h.key !== key || seen) setH({ ...held(key), kept: true })
    const paths = stored(key).images ?? []
    if (!paths.length) return
    let on = true
    void Promise.all(paths.map(path => api.call<string>('aiImage', { path }).then(url => ({ path, url }), () => null))).then(
      got => on && setH(x => (x.key === key ? { ...x, images: [...got.filter((i): i is NonNullable<typeof i> => !!i), ...x.images], ready: true } : x)),
    )
    return () => void (on = false)
  }, [key, seen])
  useEffect(() => {
    if (h.key !== key || !h.ready || h.kept) return // kept: as another window left it, never written back over what's typed there
    const all = chatDrafts()
    if (h.text.trim() || h.images.length) all[key] = { text: maskSecrets(h.text), ...(h.images.length && { images: h.images.map(i => i.path) }) } // a pasted secret kept masked (secretHint)
    else delete all[key]
    keep(DRAFTS, Object.keys(all).length ? all : undefined)
  }, [h])
  useEffect(() => {
    const on = (e: Event) => (e as CustomEvent<string>).detail === key && setSeen(n => n + 1)
    const other = (e: StorageEvent) => e.key === DRAFTS && draftIn(e.oldValue, key) !== draftIn(e.newValue, key) && setSeen(n => n + 1) // B40: typed in another window (a detached bot's)
    addEventListener(CHANGED, on)
    addEventListener('storage', other)
    return () => (removeEventListener(CHANGED, on), removeEventListener('storage', other))
  }, [key])
  const mine = (x: Held) => (x.key === key ? x : held(key))
  const setText = (text: string | ((had: string) => string)) => setH(x => (y => ({ ...y, kept: undefined, text: typeof text === 'function' ? text(y.text) : text }))(mine(x)))
  const setImages = (f: Img[] | ((imgs: Img[]) => Img[])) => setH(x => (y => ({ ...y, kept: undefined, images: typeof f === 'function' ? f(y.images) : f, ready: true }))(mine(x)))
  return [cur.text, setText, cur.images, setImages] as const
}

// V20: every prompt box's shell, one glass capsule (styles.css .composer.capsule, looks/frosted.css): compact (Side
// chat's, a spec's and the studio's chat, the quick window's), the default (Laki AI's, a bot's) or hero (New workspace's);
// running: its breath while a turn works. Reader's form is one too (its own row: the mode chip, a ghost prompt, Queue)
export function Composer({ size, running, className, ref, children }: { size?: 'compact' | 'hero'; running?: boolean; className?: string; ref?: ReactRef<HTMLDivElement>; children: ReactNode }) {
  return (
    <div ref={ref} className={['nw-card nw-composer composer capsule', size, className].filter(Boolean).join(' ')} data-run={running ? '' : undefined}>
      {children}
    </div>
  )
}
const MediaBig = lazy(() => import('./ChatMedia').then(m => ({ default: m.MediaBig }))) // out of the first load
// U171: a box's attached pictures shown big, ← → between them; the box keeps its text, caret and chips (its modal gives
// the focus back), nothing is sent. One taken off meanwhile closes it
export function useBig(imgs: Img[]) {
  const [big, setBig] = useState<string>()
  const pics = imgs.filter(i => i.url && !i.secret)
  const at = pics.findIndex(i => i.path === big)
  return {
    open: (i: Img) => (el: Element) => openFrom(el, () => setBig(i.path)),
    view: at >= 0 && (
      <Suspense fallback={null}>
        <MediaBig items={pics.map(i => ({ src: i.url!, name: i.path.split('/').pop() ?? 'picture', path: i.path }))} at={at} onClose={() => closeTo(() => setBig(undefined))} />
      </Suspense>
    ),
  }
}
// a pasted or dropped picture's thumbnail: a click shows it big (its mousedown leaves the caret where it is), × takes it
// off, the pencil draws on it (the app's screenshot editor); none of them: sent
export const Thumb = ({ i, onOpen, onRemove, onDraw }: { i: Img; onOpen?: (el: Element) => void; onRemove?: () => void; onDraw?: () => void }) => (
  <div className="prompt-image" data-tip={i.path}>
    <img src={i.url} alt="" />
    {onOpen && <button type="button" className="prompt-open" aria-label={`Show ${i.path.split('/').pop()} big`} onMouseDown={e => e.preventDefault()} onClick={e => onOpen(e.currentTarget.parentElement!)} />}
    {onRemove && (
      <button type="button" aria-label="Remove" onClick={onRemove}>
        ×
      </button>
    )}
    {bridge?.drawOn && onDraw && (
      <button type="button" className="prompt-draw" aria-label="Draw on it" data-tip="Draw on it: crop, arrows, text, boxes" onClick={onDraw}>
        <Icon name="pencil" size={11} />
      </button>
    )}
  </div>
)
// Done in the screenshot editor: the drawn PNG kept (null: closed without it)
export async function redrawn(i: Img, save: (base64: string, ext: string) => Promise<string>): Promise<Img | null> {
  const png = i.url && (await bridge?.drawOn?.(i.url.slice(i.url.indexOf(',') + 1)).catch(() => null))
  if (!png) return null
  const k = await keepFile(new File([Uint8Array.from(atob(png), c => c.charCodeAt(0))], 'drawn.png', { type: 'image/png' }), save)
  return { path: k.path, url: k.url }
}

// the prompt the agent gets: each picture's or file's path on a line of its own; a secret's, a line naming it and its
// file (never its value)
export const withImages = (text: string, imgs: { path: string; secret?: string }[]) => [text.trim(), imgs.map(i => (i.secret ? secretNamed(i.path, i.secret) : pathText(i.path))).join('\n')].filter(Boolean).join('\n\n')
// #1: a secret attached on purpose, as a chip above the box: its name, never its value
export const SecretChip = ({ name, onRemove }: { name: string; onRemove?: () => void }) => (
  <span className="prompt-file prompt-secret" data-tip={`${name}: its value is in a file only you and the agent can read; the agent gets its path`}>
    <Icon name="lock" size={13} />
    <span className="prompt-file-name">{name}</span>
    {onRemove && (
      <button type="button" aria-label={`Remove ${name}`} onClick={onRemove}>
        ×
      </button>
    )}
  </span>
)
// /secret in a box (DEPLOY_TOKEN after it: its name), sent: the secret's dialog instead of a message
export const SECRET_CMD = /^\/secret(?:\s+(\S+))?\s*$/
// its dialog: a name, then the value masked, into a 0600 file (the daemon's secretKeep, as a pasted one's Pass as a
// secret; a host's workspace refused there): its chip, or none (Cancel). PromptInput's and the Reader's. One /secret named
// already (U97): its value at once, the name in that dialog's title; its value typed there by mistake never becomes the
// name, which the prompt says: asked for one
export async function askSecret(named: string, ws?: string): Promise<Img | undefined> {
  const name = (!secretsIn(named).length && secretName(named)) || secretName(await askText('Attach a secret', { text: 'Its name, as the agent will know it. Its value comes next, hidden as you type.', placeholder: 'DEPLOY_TOKEN', ok: 'Next' }))
  if (!name) return
  // C57: a 1Password reference op couldn't read: the dialog again with why, the reference in it
  for (let ref = '', why = ''; ; ) {
    const value = await askText(`Secret · ${name}`, { text: why || 'Its value goes into a file only you and the agent can read. The prompt carries only that file’s path.', placeholder: 'Its value, or op://vault/item/field from 1Password', value: ref, secret: true, ok: 'Attach' })
    if (!value?.trim()) return
    try {
      return { path: (await api.call<{ path: string }>('secretKeep', { value, label: name, ws })).path, secret: name }
    } catch (e) {
      if (!/^\s*"?op:\/\//.test(value)) throw new Error(`${name}: ${(e as Error).message}`)
      ;(ref = value), (why = (e as Error).message)
    }
  }
}

export { linesOf, longPaste, pastedFile, plainKey, richPaste } from './paste'

// an attached file (fileSave's: <data>/files/<id>/<its name>): its icon, name and size, and its ✕ where it can go; a
// long paste's its lines, a click shows and edits it (onOpen)
export const FileChip = ({ path, size, lines, far, onOpen, onRemove }: { path: string; size?: number; lines?: number; far?: boolean; onOpen?: () => void; onRemove?: () => void }) => (
  <span className="prompt-file" data-tip={onOpen ? `${path} · click: read or edit it` : far ? `${path} · too big to attach: the agent reads it where it is` : path}>
    <Icon name="file" size={13} />
    {onOpen ? (
      <button type="button" className="link prompt-file-name" onClick={onOpen}>
        {path.split('/').pop()}
      </button>
    ) : (
      <span className="prompt-file-name">{path.split('/').pop()}</span>
    )}
    {lines !== undefined ? <span className="muted">{lines} lines</span> : size !== undefined && <span className="muted">{bytes(size)}</span>}
    {onRemove && (
      <button type="button" aria-label="Remove" onClick={onRemove}>
        ×
      </button>
    )}
  </span>
)

// what agents read (claude, codex): other images (HEIC, SVG, …) are refused

const read = (f: File) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(r.result as string)
    r.onerror = () => rej(r.error)
    r.readAsDataURL(f)
  })

// a pasted or dropped file to the daemon: an image (EXT) through save (imageSave), any other (HEIC, SVG too) through
// saveFile (fileSave), else refused; too big, refused before it's read (past the socket's maxPayload the connection drops).
// local (the agent on this Mac): one too big goes as its own path (a file picked or dropped: the app's pathOf), read
// where it is, never copied; a pasted one has none, nor does a phone's page (no bridge): refused as before
export async function keepFile(f: File, save: (base64: string, ext: string) => Promise<string>, saveFile?: (base64: string, name: string) => Promise<string>, local = false, dir = false): Promise<{ path: string; url?: string; far?: true }> {
  const { ext, at, no } = keepHow({ type: f.type, size: f.size, dir }, { files: !!saveFile, at: () => (local ? bridge?.pathOf?.(f) : undefined) })
  if (at) return { path: at, far: true }
  if (no) throw new Error(no)
  const url = await read(f)
  const data = url.slice(url.indexOf(',') + 1)
  return ext ? { path: await save(data, ext), url } : { path: await saveFile!(data, f.name) }
}

// what a box completes as you type (text.ts triggerAt): @ a file (its path), # an open PR or issue (its URL), / a
// prompt template (its text, the caret at {{prompt}}); each read as its menu first opens, kept a minute. None: no menu
// ponytail: a template's agent variables ({{branch}}…) go in as written, filled only where the box's sender fills them
export type Complete = {
  key?: string // whose they are (a workspace's, a project's): another's are read anew
  files?: () => Promise<{ files: string[]; changed?: string[] }>
  lines?: (path: string) => Promise<number | undefined> // how many lines one of them has (@app.ts#10-25); undefined: not known
  refs?: () => Promise<Ref[]>
  older?: (q: string) => Promise<Ref[]> // F120: issues past the newest 50, by GitHub's own search
  templates?: () => Template[]
  commands?: () => Promise<AgentCommand[]> // the agent's own commands and skills, under the templates
  agent?: string // whose commands: another agent's are read anew (the files and refs stay)
  mentions?: () => Mention[] // @: your workspaces and projects (bots too in a bot's chat), after the files where it has both (Reader's box)
}

// @ # / for a text box (PromptInput's, Send later's): the trigger the caret is in (one Esc closed stays closed: shut,
// its start), the row lit, what's been read. The box's own handlers call look (a change, a caret move), blur and key
// (true: the menu took it); menu goes beside the box, in a parent with position: relative
export function useComplete(box: RefObject<HTMLTextAreaElement | null>, complete: Complete | undefined, onChange: (v: string) => void, onSecret?: () => void /* #1: its /secret row: the secret's dialog */) {
  const [trig, setTrig] = useState<Trigger | null>(null)
  const list = useId()
  const [shut, setShut] = useState(-1)
  const [lit, setLit] = useState(0)
  const [got, setGot] = useState<{ files?: string[]; changed?: string[]; refs?: Ref[]; commands?: AgentCommand[]; lines?: Record<string, number>; err?: string; loading?: boolean }>({})
  const read = useRef<Record<string, number>>({})
  const whose = complete?.key ?? ''
  const now = useRef(whose)
  now.current = whose
  const agentNow = useRef(complete?.agent) // likewise for the commands: another agent picked meanwhile drops the answer
  agentNow.current = complete?.agent
  useEffect(() => ((read.current = {}), setGot({})), [whose]) // another project or agent picked: not the last one's
  const source = (t: Trigger | null) => t && (t.ch === '@' ? (complete?.files ?? complete?.mentions) : t.ch === '#' ? complete?.refs : complete?.templates ?? complete?.commands)
  const look = () => {
    const el = box.current
    if (!complete || !el) return
    const t = el.selectionStart === el.selectionEnd ? triggerAt(el.value, el.selectionStart, complete.mentions?.(), !!complete.files || !complete.mentions) : null // U21: a name's space keeps @ open
    const next = t && source(t) ? t : null
    if (!next) setShut(-1) // a space, or the caret out of it: the next one opens again
    const words = (t: Trigger | null) => t && ((t.ch === '@' && lineRange(t.q)?.q) || t.q) // a line range typed after it: the row lit stays
    if (next?.from !== trig?.from || words(next) !== words(trig)) setLit(0)
    setTrig(next)
  }
  useEffect(() => {
    const k = trig?.ch === '@' && complete?.files ? 'files' : trig?.ch === '#' ? 'refs' : trig?.ch === '/' && complete?.commands ? 'commands' : ''
    const rk = k === 'commands' ? `commands:${complete?.agent ?? ''}` : k // per agent
    if (!k || !complete || Date.now() - (read.current[rk] ?? 0) < 60_000) return
    read.current[rk] = Date.now()
    const of = whose
    const ag = complete.agent
    // an answer for the one picked before: dropped (another agent's commands: read again when it's picked again)
    const put = (x: Partial<typeof got>) => now.current === of && (k === 'commands' && agentNow.current !== ag ? ((read.current[rk] = 0), setGot(g => ({ ...g, loading: false }))) : setGot(g => ({ ...g, ...x, loading: false })))
    setGot(g => ({ ...g, err: undefined, loading: true }))
    ;(k === 'files' ? complete.files!().then(r => put({ files: r.files.slice(0, 20000), changed: r.changed })) /* T17: 20,000 at most */ : k === 'refs' ? complete.refs!().then(refs => put({ refs })) : complete.commands!().then(commands => put({ commands }))).catch(e => ((read.current[rk] = 0), put({ err: String(e?.message ?? e) })))
  }, [trig?.ch, whose, complete?.agent])
  // F120: few of the refs here have the words: the older issues that do, once typing rests; an answer for other words is dropped
  const ask = trig?.ch === '#' ? trig.q.replace(/^#/, '').trim() : ''
  const [older, setOlder] = useState<{ key: string; refs: Ref[] }>()
  const olderKey = `${whose}\n${ask}`
  const few = !!ask && !!got.refs && completions(trig!, { refs: got.refs }).length < 3
  useEffect(() => {
    if (!few || !complete?.older || (ask.length < 2 && !/^\d+$/.test(ask))) return
    const t = setTimeout(() => void complete.older!(ask).then(refs => setOlder({ key: olderKey, refs }), () => {}), 300) // it failed: what's here stays
    return () => clearTimeout(t)
  }, [few, olderKey])
  useEffect(() => setGot(g => (g.commands ? { ...g, commands: undefined } : g)), [complete?.agent]) // another agent picked: not the last one's
  const shown = trig && trig.from !== shut ? trig : null
  const rows = shown ? completions(shown, { ...got, older: older?.key === olderKey ? older.refs : undefined, mentions: shown.ch === '@' ? complete?.mentions?.() : undefined, templates: shown.ch === '/' ? complete?.templates?.() : undefined, commands: shown.ch === '/' ? got.commands : undefined, secret: !!onSecret }) : []
  // the lit file's lines, once a range is typed after it: one past its end isn't put in
  const lined = rows[Math.min(lit, rows.length - 1)]?.file
  useEffect(() => {
    if (!lined || !complete?.lines || Date.now() - (read.current[`lines:${lined}`] ?? 0) < 60_000) return
    read.current[`lines:${lined}`] = Date.now()
    const of = whose
    complete.lines(lined).then(n => n !== undefined && now.current === of && setGot(g => ({ ...g, lines: { ...g.lines, [lined]: n } })), () => {}) // not known: the range goes in as typed
  }, [lined, whose])
  const pick = (r: (typeof rows)[number]) => {
    const el = box.current
    if (!el || !shown) return
    if (r.secret) return onChange(el.value.slice(0, shown.from) + el.value.slice(el.selectionStart)), setTrig(null), onSecret?.() // its trigger's word out, the dialog up
    const c = completeInto(el.value, shown, el.selectionStart, r.value, !!r.template)
    onChange(c.value)
    setTrig(null)
    setTimeout(() => (el.focus(), el.setSelectionRange(c.caret, c.caret))) // once the new value is in
  }
  const key = (e: KeyboardEvent) => {
    if (!shown || e.nativeEvent.isComposing) return false
    if (e.key === 'Escape') return e.preventDefault(), setShut(shown.from), true // the text stays as typed (claude's own /commands)
    if (!rows.length) return false
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') return e.preventDefault(), setLit(i => (i + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length), true
    if ((e.key === 'Enter' && !e.metaKey && !e.shiftKey && !e.altKey) || (e.key === 'Tab' && !e.shiftKey)) return e.preventDefault(), pick(rows[Math.min(lit, rows.length - 1)]), true
    return false
  }
  useEffect(() => void document.getElementById(`${list}-${lit}`)?.scrollIntoView({ block: 'nearest' }), [lit, list]) // U21: 12 rows and heads scroll; void: it returns a Promise (scrolls.d.ts)
  const up = !!shown && !!box.current && box.current.getBoundingClientRect().bottom + 260 > innerHeight // no room under the box: over it
  const menu = shown && (rows.length > 0 || got.loading || got.err) && (
    <div id={list} className={`pi-complete ${up ? 'up' : ''}`} role="listbox" onMouseDown={e => e.preventDefault() /* the box keeps the focus */}>
      {rows.map((r, i) => (
        <Fragment key={r.value + i}>
          {r.group && r.group !== rows[i - 1]?.group && <div className="pi-group" role="presentation">{r.group /* U21: @'s kinds */}</div>}
          <div id={`${list}-${i}`} role="option" aria-selected={i === lit} className={`pi-row ${i === lit ? 'on' : ''}`} onMouseEnter={() => setLit(i)} onClick={() => pick(r)}>
            <span className="pi-label">{r.hits?.length ? [...r.label].map((ch, k) => (r.hits!.includes(k) ? <b key={k}>{ch}</b> : ch)) : r.label /* T17: what matched, bold */}</span>
            {r.range && <span className="pi-range">{r.range}</span>}
            {r.past !== undefined && <span className="pi-off">Has {r.past} line{r.past === 1 ? '' : 's'}: the whole file goes in</span>}
            {r.off && <span className="pi-off" data-tip={r.off}>outside Projects</span>}
            {!!r.blocked && <span className="pi-off" data-tip={`Blocked by ${r.blocked} open issue${r.blocked === 1 ? '' : 's'}`}>Blocked</span>}
            {r.sub && <span className="pi-sub">{r.sub}</span>}
          </div>
        </Fragment>
      ))}
      {!rows.length && <div className="pi-row muted">{got.err ?? 'Loading…'}</div>}
      <div className="pi-foot">↑↓ · ⏎ or ⇥ picks · esc {shown.ch === '/' ? `keeps /${shown.q}` : 'closes'}</div>
    </div>
  )
  // T17: a screen reader follows the lit row from the box (its aria-activedescendant)
  const aria = menu ? { 'aria-controls': list, 'aria-expanded': true, 'aria-activedescendant': rows.length ? `${list}-${lit}` : undefined, 'aria-autocomplete': 'list' as const } : { 'aria-expanded': false }
  return { look, key, menu, aria, blur: () => setTrig(null) }
}

// what a box can complete from the view: a workspace's files (else, files: true, the project's own folder's), the
// project's open PRs and issues (a git one), its prompt templates and the global ones. None outside a project
// agent: whose own / commands, skills, plugins' and built-ins come after the templates (daemon's skill.ts agentCommands)
export function completeOf(view: View | null, o: { ws?: string; project?: string; files?: boolean; agent?: string }): Complete | undefined {
  const w = o.ws ? view?.workspaces.find(x => x.id === o.ws) : undefined
  const proj = view?.projects.find(x => x.id === (w?.project ?? o.project))
  if (!view || !proj || proj.kind) return undefined
  type Item = { number: number; title: string; url: string; assignees?: string[]; prs?: { number: number; state: string }[]; repo?: string; blocked?: number; closed?: true } // an issue's: who has it, the PRs that close it, the open issues it waits on; repo: several GitHub remotes'
  const issueRef = (x: Item): Ref => ({ n: x.number, title: x.title, url: x.url, kind: 'issue', assignees: x.assignees, prs: x.prs, repo: x.repo, blocked: x.blocked, ...(x.closed && { closed: true }), in: (i => i && wsShown(i))(view.workspaces.find(y => !y.archived && y.issue?.url.toLowerCase() === x.url.toLowerCase())) })
  return {
    key: w?.id ?? proj.id,
    agent: o.agent,
    files: w || o.files ? () => api.call<{ files: string[]; changed: Record<string, string> }>('files', w ? { ws: w.id } : { project: proj.id }).then(r => ({ files: r.files, changed: Object.keys(r.changed) })) : undefined,
    lines: path => api.call<{ lines?: number }>('files', { ...(w ? { ws: w.id } : { project: proj.id }), lines: path }).then(r => r.lines),
    refs:
      proj.git !== false
        ? () =>
            Promise.all([api.call<Item[]>('prList', { project: proj.id, who: 'all' }), api.call<Item[]>('issueList', { project: proj.id }).catch(() => [] as Item[])]).then(([prs, issues]) =>
              [...prs.map(x => ({ n: x.number, title: x.title, url: x.url, kind: 'PR' as const, repo: x.repo })), ...issues.map(issueRef)].sort((a, b) => b.n - a.n),
            )
        : undefined,
    older: proj.git !== false && hasCap(view, 'issues.q') ? q => api.call<Item[]>('issueList', { project: proj.id, q }).then(l => l.map(issueRef)) : undefined,
    templates: () => templatesFor(view.settings?.templates, proj.config?.templates, proj.repoTemplates),
    commands: o.agent ? () => api.call<AgentCommand[]>('agentCommands', { agent: o.agent!, project: proj.id }) : undefined, // none of its own (a shell): []
  }
}
// U21: Laki AI's box: # and / for the project in the context, and @ a bot, a project or a workspace (a bot's chat's
// list: botMentionsOf), sent with its Mentioned: block (Ai.tsx): context only, no bot is messaged
export const aiCompleteOf = (view: View | null, project?: string): Complete => ({ ...completeOf(view, { project }), mentions: () => botMentionsOf(view, { id: '' }) })

// your prompts (the daemon's, newest first) for a box: ↑ in an empty one, or Settings › Keys' Prompt history (App sends
// laki-history to a [data-history] box), a menu to search them; a pick replaces the box's text, for you to edit and
// send. U18: scope, where the box is: its strip's here (This chat, This bot…: its own, with recent's messages the file
// doesn't have yet), Project and All (where each went); it opens on the first that has any. Short, above the box.
// The filter reads every prompt whole (20,000 characters of each), then draws 300 (U307)
export type HistScope = PromptScope & { here?: string; recent?: () => { text: string; at: number }[] }
export function usePromptHistory(box: RefObject<HTMLTextAreaElement | null>, pick: (text: string) => void, scope: HistScope = {}): [ReactNode, () => void] {
  const [menu, openMenu] = useMenu()
  const open = () => {
    const el = box.current
    if (!el) return
    void api.call<(PromptRec & { where?: string })[]>('prompts').then(all => {
      const at = el.getBoundingClientRect() // one anchor: a scope's switch keeps the menu where it is, its filter as typed
      const here = withRecent(promptsIn(all, scope, 'here'), scope.recent?.() ?? [])
      const of = (m: PromptMode) => (m === 'here' ? here : promptsIn(all, scope, m))
      const modes = promptModes(scope)
      const first = modes.find(m => of(m).length) ?? modes[0]
      const names: Record<PromptMode, string> = { here: scope.here ?? 'Here', project: 'Project', all: 'All' }
      const show = (m: PromptMode) => {
        const list = of(m)
        openMenu(at, [
          { filter: list.length ? `Search ${list.length} prompt${list.length === 1 ? '' : 's'}…` : 'No prompts yet', cap: true, max: 300 },
          ...(modes.length > 1 ? [{ seg: modes.map(x => ({ label: names[x], on: x === m, run: () => show(x) })), ...(m === first && first !== modes[0] && { note: `None from ${names[modes[0]].toLowerCase()} yet` }) }] : []),
          ...list.map(x => ({ label: x.text.replace(/\s+/g, ' ').slice(0, 120), find: x.text.length > 120 ? x.text.slice(0, 20000).replace(/\s+/g, ' ').toLowerCase() : undefined, sub: [m !== 'here' && (x as { where?: string }).where, ago(x.at)].filter(Boolean).join(' · '), tip: x.text.length > 120 ? x.text.slice(0, 600) : undefined, run: () => (pick(x.text), requestAnimationFrame(() => (el.focus(), el.setSelectionRange(x.text.length, x.text.length)))) }) as MenuItem),
        ])
      }
      show(first)
    }, (e: Error) => void said(Promise.reject(e), 'Prompt history'))
  }
  useEffect(() => {
    const el = box.current
    el?.addEventListener('laki-history', open)
    return () => el?.removeEventListener('laki-history', open)
  })
  return [menu, open]
}
// ↑ in an empty box, no key held: the history's (usePromptHistory)
export const historyKey = (e: KeyboardEvent, empty: boolean) => e.key === 'ArrowUp' && empty && !e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey

// U170: where the caret was in a box you left with words in it (to another page): put there again as it's drawn, not at the
// first letter. ponytail: by the words, this window's newest 20: two boxes with the same words share it
const carets = new Map<string, [number, number]>()
export function PromptInput(p: {
  value: string
  onChange: (v: string) => void
  images: Img[]
  onImages: (f: (imgs: Img[]) => Img[]) => void
  save: (base64: string, ext: string) => Promise<string> // the saved file's path
  dictate?: () => void
  dictationSettings?: () => void
  onSubmit?: () => void // ⌘⏎
  enter?: boolean // ⏎ submits too (a chat's), ⇧⏎ a new line
  onBusy?: (busy: boolean) => void // images still saving: their paths aren't in yet
  placeholder?: string
  rows?: number
  tools?: ReactNode // the toolbar's right end (pickers: a send button goes in send)
  lead?: ReactNode // pickers right after +: then the mic goes to the right end, before send
  send?: ReactNode // the toolbar's last button, the box's send: Voice's Stop and send takes its place while it listens
  focus?: boolean // false: not focused as it mounts (its page focuses it, without scrolling)
  shot?: { n: number; png: string; quiet?: boolean } // Screenshot to Laki AI's (a PNG, base64): each new one added as a pasted one, and the mic on (quiet: not, Q7's drawing back from the editor)
  inserts?: Inserts // extensions' actions (show prompt): what one prints goes in at the cursor, its files (#26) with the images
  files?: (fs: File[]) => void // other files too (attached, pasted, dropped): the caller's (none: images only)
  saveFile?: (base64: string, name: string) => Promise<string> // other files kept by the daemon (fileSave): chips, their paths in the prompt like images'
  complete?: Complete
  ws?: string // a pasted secret's file is kept for it (Pass as a secret, secrets.ts; none: a new workspace's)
  improve?: ImproveAt | false // ✨ Improve my prompt (Improve.tsx): whose chat and memory it reads (none: no button)
  artifacts?: () => Promise<ArtPick[]> // ＋ › Artifacts… (artifactPick): picked ones attached by their paths (ArtPick.tsx); with local only
  vault?: (value: string) => void // a bot's box: a pasted secret's Save to vault… (secretHint), never sent
  local?: boolean // its agent runs on this Mac (not an SSH host's or a codespace's): a file too big to attach goes as its path (keepFile)
  history?: HistScope // U18: where its ↑ history looks first (usePromptHistory)
}) {
  const bigOf = useBig(p.images)
  const box = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = box.current!
    const at = carets.get(el.value)
    if (at) el.setSelectionRange(...at)
    return () => {
      if (!el.value.trim()) return
      carets.delete(el.value)
      carets.set(el.value, [el.selectionStart, el.selectionEnd])
      if (carets.size > 20) carets.delete(carets.keys().next().value!)
    }
  }, [])
  const wrap = useRef<HTMLDivElement>(null)
  // a workspace's sidebar row dropped on the box (refDrop.ts): the @ list's mention of it, at the cursor
  useRefDrop(wrap, p.complete?.mentions && (id => (t => t && (box.current?.focus(), insertText(t)))(mentionText(id, p.complete!.mentions!()))))
  const hint = useSecretHint(p.value, p.onChange, { ws: p.ws, send: p.onSubmit, vault: p.vault })
  const imp = useImprove(box, p.value, p.onChange, p.improve)
  const [err, setErr] = useState('')
  const [menu, openMenu] = useMenu()
  const [arts, setArts] = useState(false) // ＋ › Artifacts…' picker open
  // #1: Attach › Secret… (or /secret): its name, then its value masked, into a 0600 file (the daemon's secretKeep, as a
  // pasted one's Pass as a secret); a chip above the box, and the prompt carries its path. An agent on this Mac only (a
  // host's can't read the file), never a bot's box
  const secrets = !!p.local && !p.vault
  const secretAdd = async (named = '') => {
    await askSecret(named, p.ws).then(i => i && p.onImages(x => [...x, i]), (e: Error) => setErr(e.message))
    box.current?.focus()
  }
  const submit = () => (m => (secrets && m ? (p.onChange(''), void secretAdd(m[1] ?? '')) : hint.guard(() => p.onSubmit?.())))(SECRET_CMD.exec(p.value.trim()))
  const pickFile = useRef<HTMLInputElement>(null)
  // dictation types into what macOS sees as the text field, which it learns from the web view a moment after focus:
  // started at once, it finds none and stops (the start sound, then nothing)
  const dictate = () => (box.current?.focus(), setTimeout(() => p.dictate!(), 150))
  // Voice's cloud: a click starts recording into this box, the next one writes it down here (as letting go of Fn does)
  const voice = useVoice()
  const cloud = cloudVoice()
  const talk = () => (voice.phase === 'listening' ? voiceStop() : (box.current?.focus(), void voiceStart()))
  const said = useHistory().list.length > 0
  const [histMenu, history] = usePromptHistory(box, t => p.onChange(t), p.history)
  // an extension's text at the cursor (over what's selected), the box focused after it
  const insertText = (t: string) => {
    const el = box.current
    const v = el?.value ?? p.value // the box as it is now: typed into while the action ran
    const [a, b] = el ? [el.selectionStart, el.selectionEnd] : [v.length, v.length]
    if (a > 0 && /\S/.test(v[a - 1]) && /^\S/.test(t)) t = ` ${t}` // right after a word: a space, not one long word
    p.onChange(v.slice(0, a) + t + v.slice(b))
    requestAnimationFrame(() => el && (el.focus(), el.setSelectionRange(a + t.length, a + t.length)))
  }
  // an action's insert, and its files with the box's own: an image (imageSave's copy) with its thumbnail, any other a chip
  // where the box takes them (saveFile), else its path typed (Laki AI's)
  const inserted = (t: Inserted) => {
    const kept = (t.files ?? []).filter(f => f.image || p.saveFile)
    const typed = withPaths(t.text, (t.files ?? []).filter(f => !kept.includes(f)).map(f => f.path))
    if (typed) insertText(typed)
    if (kept.length) void filePics(kept).then(x => p.onImages(i => [...i, ...x]))
  }
  const cmp = useComplete(box, p.complete, p.onChange, secrets ? () => void secretAdd() : undefined)
  const saving = useRef(0)
  const add = async (files: File[]) => {
    setErr('')
    p.onBusy?.(++saving.current > 0)
    for (const f of files) {
      try {
        const k = await keepFile(f, p.save, p.saveFile, p.local)
        p.onImages(x => [...x, k.url ? { path: k.path, url: k.url } : { path: k.path, size: f.size, ...(k.far && { far: true as const }) }])
      } catch (e) {
        setErr(`${f.name || 'image'}: ${(e as Error).message}`)
      }
    }
    p.onBusy?.(--saving.current > 0)
  }
  // Screenshot to Laki AI's picture, as if pasted; then the mic, once the window has the keyboard (dictation needs it:
  // the AI window comes up as the screenshot ends), not later than that: a click into it a while after would start it
  useEffect(() => {
    if (!p.shot) return
    void add([new File([Uint8Array.from(atob(p.shot.png), c => c.charCodeAt(0))], 'screenshot.png', { type: 'image/png' })])
    if (!(cloud || p.dictate) || p.shot.quiet) return
    const go = () => (cloud ? (box.current?.focus(), void voiceStart()) : dictate())
    if (document.hasFocus()) return void go()
    window.addEventListener('focus', go, { once: true })
    const t = setTimeout(() => window.removeEventListener('focus', go), 5000)
    return () => (clearTimeout(t), window.removeEventListener('focus', go))
  }, [p.shot?.n])
  // a picture drawn on in the screenshot editor (the app's): Done keeps the drawn PNG in its place, as if pasted there
  const drawOn = async (i: Img) => {
    try {
      const k = await redrawn(i, p.save)
      if (k) p.onImages(x => x.map(y => (y === i ? k : y)))
    } catch (e) {
      setErr(`drawn picture: ${(e as Error).message}`)
    }
  }
  const filesOf = (l: DataTransferItemList | FileList) => Array.from(l as ArrayLike<DataTransferItem | File>).map(x => (x instanceof File ? x : x.kind === 'file' ? x.getAsFile() : null)).filter((f): f is File => !!f)
  // images to the daemon, other files to the caller's files, else saveFile's (neither: left out); false: nothing taken
  const take = (fs: File[]) => {
    const kept = fs.filter(f => f.type.startsWith('image/') || (p.saveFile && !p.files))
    const rest = p.files ? fs.filter(f => !f.type.startsWith('image/')) : []
    if (kept.length) add(kept)
    if (rest.length) p.files!(rest)
    return kept.length + rest.length > 0
  }
  const paste = (e: ClipboardEvent) => {
    if (take(filesOf(e.clipboardData.items))) return e.preventDefault()
    const md = richPaste(e.clipboardData, e.currentTarget instanceof HTMLTextAreaElement ? e.currentTarget.value : '') // formatted text: its Markdown
    const { text: t, removed } = hidden.clean(md ?? e.clipboardData.getData('text/plain'))
    if (p.saveFile && longPaste(t)) return e.preventDefault(), void pasteKeep(t)
    if (removed || md !== undefined) e.preventDefault(), document.execCommand('insertText', false, t) // as typed: the box's own undo has it
  }
  // #10: a long paste kept as a file, a chip after the others (was: the one it replaces, edited)
  const pasteKeep = async (t: string, was?: Img) => {
    setErr('')
    p.onBusy?.(++saving.current > 0)
    try {
      const k = await keepFile(pastedFile(t), p.save, p.saveFile)
      p.onImages(x => (was && x.includes(was) ? x.map(y => (y === was ? { path: k.path, size: t.length, text: t } : y)) : [...x, { path: k.path, size: t.length, text: t }]))
    } catch (e) {
      setErr(`pasted text: ${(e as Error).message}`)
    }
    p.onBusy?.(--saving.current > 0)
  }
  // #10: a chip's ✕ is an undo step: ⌘Z puts it back where it was once the text is as it was then (your typing since
  // undone first, by the box's own undo), ⇧⌘Z takes it off again. Its file stays kept; the steps go once the box's
  // chips are cleared by anything else (sent)
  type Step = { i: Img; at: number; v: string }
  const gone = useRef<Step[]>([])
  const back = useRef<Step[]>([])
  const ours = useRef(false)
  useEffect(() => void (ours.current ? (ours.current = false) : !p.images.length && ((gone.current = []), (back.current = []), hidden.reset())), [p.images]) // sent: the hidden-characters line goes too
  const unchip = (i: Img) => {
    gone.current.push({ i, at: p.images.indexOf(i), v: box.current?.value ?? p.value })
    back.current = []
    ours.current = true
    p.onImages(x => x.filter(y => y !== i))
    box.current?.focus()
  }
  const chipUndo = (e: KeyboardEvent) => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || e.key.toLowerCase() !== 'z') return false
    const [from, to] = e.shiftKey ? [back, gone] : [gone, back]
    const top = from.current.at(-1)
    if (!top || top.v !== (box.current?.value ?? p.value)) return false
    e.preventDefault()
    to.current.push(from.current.pop()!)
    ours.current = true
    p.onImages(x => (e.shiftKey ? x.filter(y => y.path !== top.i.path) : x.some(y => y.path === top.i.path) ? x : [...x.slice(0, top.at), top.i, ...x.slice(top.at)]))
    return true
  }
  const hidden = useHiddenPaste(box, p.value, (was, now) => (i => i && void pasteKeep(was, i))(p.images.find(i => i.text === now)))
  const pasteOpen = (i: Img) => void askText('Pasted text', { multi: true, value: i.text, ok: 'Save' }).then(t => t !== null && t !== i.text && (t.trim() ? pasteKeep(t, i) : p.onImages(x => x.filter(y => y !== i))))
  // handled here: the default prevented tells the window's own drop (folders become projects) to keep out. A folder is
  // its path, typed in at the cursor (quoted), as a terminal's drop: never read
  const drop = (e: DragEvent) => {
    const all = Array.from(e.dataTransfer.items).flatMap(i => (f => (f ? [{ f, dir: !!i.webkitGetAsEntry()?.isDirectory }] : []))(i.kind === 'file' ? i.getAsFile() : null))
    const dirs = all.filter(x => x.dir).map(x => x.f)
    if (dirs.length) bridge?.pathOf ? insertText(`${dirs.map(f => pathText(bridge!.pathOf!(f))).join(' ')} `) : setErr(`${dirs[0].name}: a folder; drop the files in it`)
    if (take(all.filter(x => !x.dir).map(x => x.f)) || dirs.length) return e.preventDefault()
    const dropped = hidden.clean(e.dataTransfer.getData('text/plain')) // text dragged in: its hidden characters go too
    if (dropped.removed) e.preventDefault(), box.current?.focus(), document.execCommand('insertText', false, dropped.text)
  }
  const live = cloud && voiceLive()
  const liveItem = voiceLiveHere() ? [{ label: 'Live transcription', icon: 'mic' as const, toggle: voiceLive(), tip: `Your words in the bar as you say them, ${voiceLiveBy() === 'cloud' ? 'written by a model on OpenRouter' : 'heard on this Mac'}`, run: () => liveSet(!voiceLive()) }] : []
  const mic = (cloud || p.dictate) && (
    <span className="mic-split">
      <button
        type="button"
        className={`ib${cloud && voice.phase !== 'idle' ? ` voice-${voice.phase}` : ''}`}
        aria-label={cloud && voice.phase === 'listening' ? 'Stop and insert' : 'Dictate'}
        data-tip={cloud ? (voice.phase === 'listening' ? 'Stop and insert (or let go of Fn); Esc drops it' : 'Dictate: click, talk, then ⏎ or click again; or hold Fn') : 'Dictate (macOS dictation; or press Fn twice)'}
        disabled={cloud && voice.phase === 'writing'}
        onMouseDown={e => e.preventDefault() /* the text box keeps the focus */}
        onClick={cloud ? talk : dictate}
      >
        <Icon name="mic" />
        {live && <i className="live-dot" aria-hidden />}
      </button>
      {(cloud || p.dictationSettings) && (
        <button
          type="button"
          className="ib caret"
          aria-label="Dictation options"
          aria-haspopup="menu"
          data-tip={live ? 'Voice: live transcription' : cloud ? 'Voice: cloud' : 'Dictation: microphone and language'}
          onMouseDown={e => e.preventDefault()}
          onClick={e =>
            openMenu(
              e,
              cloud
                ? [
                    { head: 'Voice · cloud' },
                    { label: voice.phase === 'listening' ? 'Stop and insert' : 'Start dictating', icon: 'mic', hint: 'hold Fn', run: talk },
                    ...liveItem,
                    ...(said ? [{ label: 'Last transcripts…', icon: 'history' as const, hint: '⌥Fn', run: () => (box.current?.focus(), historyOpen(true)) }] : []),
                    { label: 'Voice settings…', icon: 'settings', hint: 'Settings › Voice', run: () => openExternal('laki://settings/voice') },
                  ]
                : [
                    { head: 'Dictation · macOS' },
                    { label: 'Start dictating', icon: 'mic', hint: 'Fn Fn', run: dictate },
                    ...liveItem,
                    { label: 'Microphone and language…', icon: 'settings', hint: 'System Settings › Keyboard', run: p.dictationSettings! },
                    null,
                    { label: 'Voice settings…', icon: 'mic', hint: 'Settings › Voice', tip: 'macOS dictation or Laki’s cloud speech to text, Hold Fn, sending as you stop', run: () => openExternal('laki://settings/voice') },
                  ],
            )
          }
        >
          <Icon name="chevron" size={11} />
        </button>
      )}
    </span>
  )
  return (
    <div ref={wrap} className="prompt-input" data-ref-drop={p.complete?.mentions ? '' : undefined} onDragOver={e => e.dataTransfer.types.includes('Files') && e.preventDefault()} onDrop={drop}>
      {hidden.line}
      <textarea
        ref={box}
        rows={p.rows ?? 4}
        value={p.value}
        autoFocus={p.focus !== false}
        placeholder={p.placeholder ?? 'What should the agent do? Paste or drop screenshots here.'}
        onChange={e => (p.onChange(e.target.value), cmp.look())}
        onSelect={cmp.look}
        onBlur={cmp.blur}
        {...cmp.aria}
        onPaste={paste}
        onKeyDown={(e: KeyboardEvent) => {
          plainKey(e)
          if (chipUndo(e)) return
          if (cmp.key(e)) return
          if (historyKey(e, !p.value)) return e.preventDefault(), history() // an empty box: your prompts
          if (e.key === 'Enter' && (e.metaKey || (p.enter && sendIs(e) && !e.nativeEvent.isComposing))) e.preventDefault(), submit() // a chat's: Settings › Keys › Send with; a pasted secret's line first (secretHint); /secret: its dialog
        }}
        data-voice-send={p.onSubmit ? '' : undefined} // Send as you stop talking: voice.ts presses its ⌘⏎
        data-history // App's Prompt history key: laki-history
      />
      {hint.line}
      {imp.pill}
      {cmp.menu}
      {histMenu}
      {bigOf.view}
      {p.images.length > 0 && (
        <div className="prompt-images">
          {p.images.map(i =>
            i.secret ? (
              <SecretChip key={i.path} name={i.secret} onRemove={() => unchip(i)} />
            ) : i.url ? (
              <Thumb key={i.path} i={i} onOpen={bigOf.open(i)} onRemove={() => unchip(i)} onDraw={() => void drawOn(i)} />
            ) : (
              <FileChip key={i.path} path={i.path} size={i.size} far={i.far} lines={i.text === undefined ? undefined : linesOf(i.text)} onOpen={i.text === undefined ? undefined : () => pasteOpen(i)} onRemove={() => unchip(i)} />
            ),
          )}
        </div>
      )}
      <div className="prompt-tools">
        {(p.artifacts && p.local) || secrets ? (
          // with artifacts or secrets to attach: a menu, the file picker, Secret… or Artifacts…
          <button type="button" className="ib" aria-label="Attach" aria-haspopup="menu" data-tip={`Attach images, files${p.artifacts && p.local ? ', artifacts' : ''} or a secret (or paste or drop them in)`} onMouseDown={e => e.preventDefault()} onClick={e => openMenu(e, [{ label: p.files || p.saveFile ? 'Images or files…' : 'Images…', icon: 'file', run: () => pickFile.current?.click() }, ...(secrets ? [{ label: 'Secret…', icon: 'lock' as const, hint: '/secret', sub: 'A key or password, its value hidden: the agent gets a file’s path', run: () => void secretAdd() }] : []), ...(p.artifacts && p.local ? [{ label: 'Artifacts…', icon: 'files' as const, sub: "This workspace's, other workspaces', deleted ones'", run: () => setArts(true) }] : [])])}>
            <Icon name="plus" />
          </button>
        ) : (
          <label className="ib" data-tip={p.files || p.saveFile ? 'Attach images or files (or paste or drop them in)' : 'Attach images (or paste or drop them in)'}>
            <Icon name="plus" />
            <input type="file" accept={p.files || p.saveFile ? undefined : 'image/*'} multiple hidden onChange={e => (take(filesOf(e.target.files!)), (e.target.value = ''))} />
          </label>
        )}
        {((p.artifacts && p.local) || secrets) && <input ref={pickFile} type="file" accept={p.files || p.saveFile ? undefined : 'image/*'} multiple hidden onChange={e => (take(filesOf(e.target.files!)), (e.target.value = ''))} />}
        {arts && p.artifacts && <ArtPicker load={p.artifacts} onClose={() => setArts(false)} onPick={l => (setArts(false), p.saveFile ? p.onImages(i => [...i, ...l.filter(a => !i.some(x => x.path === a.path)).map(a => ({ path: a.path, size: a.size }))]) : insertText(withPaths('', l.map(a => a.path))), box.current?.focus())} />}
        {p.lead}
        {!p.lead && mic}
        {imp.button}
        <InsertButton list={p.inserts} openMenu={openMenu} onPick={inserted} onErr={setErr} />
        {err && <span className="warn small">{err}</span>}
        {(p.tools || p.lead || p.send) && (
          <span className="prompt-tools-end">
            {p.tools}
            {p.lead && mic}
            {cloud && voice.phase === 'listening' && voice.enter === 'send' && voiceIn(box.current) ? (
              // its own Send is off while the box is empty: this one ends the recording and sends what was said
              <button type="button" className="primary ai-send" aria-label="Stop and send" data-tip="Stop and send what you said (⏎)" onMouseDown={e => e.preventDefault()} onClick={() => voiceStop(true, false, undefined, true)}>
                <Icon name="arrowRight" size={14} />
              </button>
            ) : (
              p.send
            )}
          </span>
        )}
      </div>
      {menu}
    </div>
  )
}

// what Voice's cloud is doing, wherever it started (the mic, hold Fn): listening, writing it down, then a line to say
// (it failed, or the text went to the clipboard). App's and the new-workspace and AI windows'
// the voice bar over every window's bottom: listening (its level, locked, the cap's countdown, nothing heard), writing
// it down, what came of it (Undo, Earlier: the last transcripts). Its buttons keep the focus where the text goes
const keepFocus = (e: React.MouseEvent) => (e.target as HTMLElement).tagName !== 'SELECT' && e.preventDefault()
export function VoiceBar() {
  const v = useVoice()
  const h = useHistory()
  const list = h.open && h.list.length > 0
  const how = voiceSends() ? 'send' : 'insert'
  return (
    <>
      {list && <VoiceHistory list={h.list} />}
      {v.failed && v.phase === 'idle' && !v.said && (
        <div className="voice-bar failed" role="alert" onMouseDown={keepFocus}>
          <span>Not written down: {v.failed.why}</span>
          <button type="button" className="link" data-tip="The same recording again; its text goes where it would have" onClick={() => v.failed!.retry()}>Retry</button>
          {v.failed.mac && <button type="button" className="link" data-tip="This recording by the Whisper on this Mac: nothing leaves it" onClick={() => v.failed!.retry(true)}>Use this Mac</button>}
          <button type="button" className="link" data-tip="Kept in memory only until you save it (a WAV file)" onClick={v.failed.save}>Save recording</button>
          <button type="button" className="link" onClick={v.failed.drop}>Dismiss</button>
        </div>
      )}
      {(v.phase !== 'idle' || v.said) && (
        <div className={`voice-bar ${v.phase}${v.quiet ? ' quiet' : ''}${v.liveMode ? ' live' : ''}`} role="status" onMouseDown={keepFocus}>
          {v.partial && <p className="voice-partial" aria-hidden /* said already: the text typed as it ends is what a screen reader gets */><span>{v.partial}</span></p>}
          {v.phase === 'idle' ? (
            <>
              <span>{v.said}</span>
              {v.swaps?.map((s, i) => (
                <button key={`${s.term}-${i}`} type="button" className="link voice-swap" data-tip={`Heard “${s.heard}”: click to put that back`} onClick={() => v.unswap?.(i)}>
                  {s.term}
                </button>
              ))}
              {v.undo && <button type="button" className="link" onClick={v.undo}>Undo</button>}
              {h.list.length > 0 && <button type="button" className="link" data-tip="The last transcripts (⌥Fn)" onClick={() => historyOpen(!h.open)}>Earlier</button>}
            </>
          ) : (
            <>
              <Icon name="mic" />
              {v.phase === 'listening' && v.liveMode && <b className="voice-live">LIVE</b>}
              {!!v.usd && <span className="muted" data-tip="What this recording cost so far, on OpenRouter">{liveUsd(v.usd)}</span>}
              {v.phase === 'listening' && <VoiceLevel />}
              <span>
                {v.phase !== 'listening' ? 'Writing it down… Esc drops it' : v.quiet ?? (v.locked ? `Locked: Fn to ${how} · Esc drops it` : v.held ? `Listening… let go of Fn to ${how} · Esc drops it` : v.enter === 'send' ? `Listening… ⏎ sends${how === 'send' ? '' : ', the mic inserts'} · Esc drops it` : v.enter ? `Listening… ⏎ or the mic to ${how} · Esc drops it` : `Listening… ${fnOn() ? 'Fn or the mic' : 'the mic'} to ${how} · Esc drops it`)}
                {v.phase === 'listening' && v.ends && <VoiceLeft ends={v.ends} />}
              </span>
            </>
          )}
        </div>
      )}
    </>
  )
}
function VoiceLevel() {
  return <LevelBars l={useLevel()} />
}
// a level as 5 bars, the middle tallest (styles.css .voice-level: scaleY, still under Reduce motion)
const SHAPE = [0.55, 0.8, 1, 0.8, 0.55]
export function LevelBars({ l, className = '' }: { l: number; className?: string }) {
  return (
    <span className={`voice-level ${className}`} aria-hidden>
      {SHAPE.map((s, k) => (
        <i key={k} style={{ transform: `scaleY(${Math.max(0.12, Math.min(1, l * s))})` }} />
      ))}
    </span>
  )
}
// the cap's countdown (Q6: its last 20 s)
function VoiceLeft({ ends }: { ends: number }) {
  const [, tick] = useState(0)
  useEffect(() => ((t => () => clearInterval(t))(setInterval(() => tick(n => n + 1), 1000))), [])
  return <b> · stops by itself in {Math.max(0, Math.ceil((ends - Date.now()) / 1000))} s</b>
}
// Q6: the last transcripts, newest first: typed again where the cursor is, copied, or sent to an agent
function VoiceHistory({ list }: { list: string[] }) {
  const agents = voiceAgents()
  return (
    <div className="voice-hist" role="dialog" aria-label="Last transcripts" onMouseDown={keepFocus}>
      <div className="voice-hist-head">
        <b>Last transcripts</b>
        <span className="muted small">in memory only: gone when Laki quits</span>
        <button type="button" className="ib" aria-label="Close" data-tip="Close (Esc)" onClick={() => historyOpen(false)}>
          <Icon name="x" />
        </button>
      </div>
      {list.map(t => (
        <div key={t} className="voice-hist-row">
          <span className="voice-hist-text" title={t}>{t}</span>
          <button type="button" data-tip="Type it again where the cursor is" onClick={() => voiceAgain(t)}>Insert</button>
          <button type="button" onClick={() => voiceCopy(t)}>Copy</button>
          {agents.length > 0 && (
            <select aria-label="Send to an agent" value="" onChange={e => e.target.value && void voiceSendTo(e.target.value, t)}>
              <option value="">Send to…</option>
              {agents.map(a => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          )}
        </div>
      ))}
    </div>
  )
}

// #6: a paste's hidden characters (stripHidden: tag characters, zero-width ones, direction marks) gone, and a line over
// the box says how many; Keep them puts that paste back as it was (in the box, else chip(was, now): a long paste's chip).
// Gone once the box is empty (sent)
export function useHiddenPaste(box: RefObject<HTMLTextAreaElement | null>, value: string, chip?: (was: string, now: string) => void) {
  const [hid, setHid] = useState<{ n: number; was: string; now: string } | null>(null)
  useEffect(() => void (!value && setHid(null)), [value])
  const clean = (t: string) => {
    const c = stripHidden(t)
    setHid(c.removed ? { n: c.removed, was: t, now: c.text } : null)
    return c
  }
  const keepThem = () => {
    const el = box.current
    const at = hid && el ? el.value.lastIndexOf(hid.now) : -1
    if (hid && el && at >= 0 && hid.now) el.focus(), el.setSelectionRange(at, at + hid.now.length), document.execCommand('insertText', false, hid.was)
    else if (hid) chip?.(hid.was, hid.now)
    setHid(null)
  }
  const reset = () => setHid(null)
  const line = hid && (
    <div className="paste-hidden" role="status">
      <Icon name="shield" size={12} />
      <span>
        {hid.n} hidden character{hid.n === 1 ? '' : 's'} removed: they can carry instructions you can't see
      </span>
      <button type="button" className="link" onClick={keepThem}>
        Keep them
      </button>
      <button type="button" className="link muted" aria-label="Dismiss" onClick={() => setHid(null)}>
        ✕
      </button>
    </div>
  )
  return { clean, line, reset }
}
