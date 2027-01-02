// npm run test:ui and test:sheet (--laki-smoke=<dir>, main's uiSmoke): the real window walked page by page, then the
// risky flows, each step waited for and screenshotted; index.ts starts it once the window has loaded
import { app, BrowserWindow, clipboard, ipcMain, Menu, nativeImage, session, webContents } from 'electron'
import { card, floater, floats, pinGo, pinned, setFront, talk, talkW } from './floater.ts'
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { frameNew, SHEET_CONTRAST, SHEET_PAGES, SHEET_PHONE, sheetSel } from '../shared/sheetPages.ts'
import { daemonInfo, dataDir, rpc } from '../shared/conn.ts'
import { spawnSync } from 'node:child_process'
import type { View } from '../shared/types.ts'
import { addCard, cards, cardWin, dropCards, inboxOpen, inboxWin } from './cards.ts'
import { botWins } from './botWindow.ts'
import { moreWin, openLink, panelW, quickW, RENDERER, tellWith } from './index.ts'
import { PREVIEW } from './guards.ts'
import { REF_ATTR, refSel, SNAP, SNAP_MAX, type Snap, snapText } from '../shared/browserSnap.ts'

// R8 --laki-smoke=<dir> (npm run test:ui): the real window walked page by page. Each step opens a page (its laki://
// link, a click, a key), waits for something only that page draws, and fails on ui.tsx' Boundary (.boom) or an error
// in the console; a screenshot each, result.json at the end, then the app quits (1: a step failed)

export async function uiSmoke(w: BrowserWindow, dir: string) {
  mkdirSync(dir, { recursive: true })
  const errors: string[] = []
  // V13: no view transitions in a smoke run (ui.tsx morph): its waits see each page as it lands; marked on every load
  const mark = () => void w.webContents.executeJavaScript("document.documentElement.dataset.smoke = ''").catch(() => {})
  w.webContents.on('dom-ready', mark)
  mark()
  // S18: view-as-page's outside picture, blocked on purpose; Chromium's ResizeObserver loop note: the observers' rest go
  // the next frame, nothing lost (a modal and a frame opening at once, once in a while)
  // (Blocked script: View as page's frame, sandboxed with no scripts on purpose)
  const benign = /^Blocked script execution in 'about:srcdoc'|^Loading the image 'https:\/\/pics\.invalid\/.*Content Security Policy|^ResizeObserver loop completed with undelivered notifications/
  w.webContents.on('console-message', (_e, level, message) => void (level >= 3 && !benign.test(message) && errors.push(message)))
  const js = <T>(code: string) => (w.webContents.executeJavaScript(code, true) as Promise<T>).catch((e: Error) => { throw new Error(/^Script failed/.test(e.message) ? `it threw: ${code.slice(0, 160)}` : e.message) }) // Electron says only that it failed
  const has = (sel: string) => js<boolean>(`!!document.querySelector(${JSON.stringify(sel)})`)
  const click = (sel: string) => () => js(`document.querySelector(${JSON.stringify(sel)})?.click()`)
  // U148: a live region is there, empty, before what it says comes into it (born with its words, a screen reader skips them):
  // watch notes how the next `item` comes; heardIn: into a region already there
  const watch = (region: string, item: string) => js(`(() => {
    const r = document.querySelector('${region}[role=status]')
    if (!r || !r.childElementCount && document.elementFromPoint(innerWidth - 40, innerHeight - 90)?.closest('${region}')) throw new Error('no ${region} region, or an empty one in the way')
    window.liveIn = undefined
    const o = new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && (n.matches('${item}') || n.querySelector('${item}'))) window.liveIn ??= n.matches('${item}') && m.target.matches('${region}[role=status]'), o.disconnect() })
    o.observe(document.body, { childList: true, subtree: true })
  })()`)
  const heardIn = () => js<boolean>('window.liveIn === true')
  const link = (url: string) => async () => w.webContents.send('deep-link', url)
  const pic = async (name: string) => (await new Promise(r => setTimeout(r, 300)), writeFileSync(join(dir, `${name}.png`), (await w.webContents.capturePage()).toPNG())) // a moment within a step
  // U171: in a box with `has` pictures already: one more, words, the caret at 3, the last picture big, 100%, Esc
  const picsBig = async (at: string, box: string, had = 0) => {
    const el = `document.querySelector(${JSON.stringify(box)})`
    const pics = `document.querySelectorAll('${at} .prompt-image').length`
    const said = await js<number>(`document.querySelectorAll('${at} :is(.rd-you, .ai-you)').length`)
    for (let n = had; n < 2; n++) {
      await js(`(async e => { const c = document.createElement('canvas'); c.width = 3000; c.height = 40 + ${n}; c.getContext('2d').fillRect(0, 0, 3000, 40); const d = new DataTransfer(); d.items.add(new File([await new Promise(ok => c.toBlob(ok))], 'pic${n}.png', { type: 'image/png' })); e.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })) })(${el})`)
      await waitFor(() => js<boolean>(`${pics} === ${n + 1}`), `picture ${n + 1}`)
    }
    await js(`(e => { e.focus(); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, 'look closely'); e.dispatchEvent(new Event('input', { bubbles: true })); e.setSelectionRange(3, 3) })(${el})`)
    await js(`document.querySelectorAll('${at} .prompt-image .prompt-open')[1].click()`)
    await waitFor(() => js<boolean>("/ · 2 of 2$/.test(document.querySelector('.modal .modal-title')?.textContent ?? '') && !!document.querySelector('.modal .zoom-at')"), 'the second one big')
    await js("[...document.querySelectorAll('.modal .zoom-ctl button')].find(b => b.textContent === '100%').click()")
    await waitFor(() => js<boolean>("document.querySelector('.modal .zoom-at').textContent === '100%'"), 'its actual size')
    await js("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))")
    await waitFor(() => js<boolean>("!document.querySelector('.modal')"), 'it closed')
    const now = await js<unknown[]>(`(e => [e.value, e.selectionStart, document.activeElement === e, ${pics}, document.querySelectorAll('${at} :is(.rd-you, .ai-you)').length])(${el})`)
    if (JSON.stringify(now) !== JSON.stringify(['look closely', 3, true, 2, said])) throw new Error(`after it closed: ${JSON.stringify(now)}`)
    for (let n = 2; n > 0; n--) await js(`document.querySelector('${at} .prompt-image button[aria-label="Remove"]').click()`), await waitFor(() => js<boolean>(`${pics} === ${n - 1}`), 'one taken off')
    await js(`(e => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, ''); e.dispatchEvent(new Event('input', { bubbles: true })) })(${el})`)
  }
  const key = (k: string, meta = false) => () => js(`window.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(k)}, metaKey: ${meta}, bubbles: true, cancelable: true }))`)
  // E3's flows: what you'd do, by its words (a menu's item, a dialog's button), a right click where you'd make one
  const q = JSON.stringify
  const hasText = (sel: string, words: string) => js<boolean>(`[...document.querySelectorAll(${q(sel)})].some(e => e.textContent.includes(${q(words)}))`)
  const clickText = (sel: string, words: string) => js(`[...document.querySelectorAll(${q(sel)})].find(e => e.textContent.includes(${q(words)}))?.click()`)
  // a tab's chat as the Reader or as its terminal: the bar's switch, or ⋯'s item on a phone held upright
  const readAs = async (as: 'Reader' | 'terminal') => {
    const sw = `.reader-switch button:${as === 'Reader' ? 'last' : 'first'}-child`
    if (await has(sw)) return click(sw)()
    await click('.ws-more')()
    await nap(300)
    return (await hasText('.menu .menu-item', `Show as ${as}`)) ? clickText('.menu .menu-item', `Show as ${as}`) : key('Escape')()
  }
  const ctx = (sel: string) => js(`(e => e && e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: e.getBoundingClientRect().x + 12, clientY: e.getBoundingClientRect().y + 6 })))(document.querySelector(${q(sel)}))`)
  const typeIn = (sel: string, text: string) => js(`(e => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, ${q(text)}); e.dispatchEvent(new Event('input', { bubbles: true })) })(document.querySelector(${q(sel)}))`)
  // U304: ⌘F on a page of text: its find bar, by its words; the word counted, the first one in sight; Esc closes the bar alone
  const findOn = async (what: string, word: string) => {
    await key('f', true)()
    await waitFor(() => has(`.diff-find input[placeholder="Find in ${what}"]`), `Find in ${what}`)
    await typeIn('.diff-find input', word)
    await waitFor(() => js<boolean>("/^1\\/\\d/.test(document.querySelector('.diff-find .find-count')?.textContent ?? '')"), `${word} found`)
    await waitFor(() => js<boolean>("(r => !!r && (b => b.height > 0 && b.top >= 0 && b.bottom <= innerHeight)(r.getBoundingClientRect()))([...(CSS.highlights.get('laki-find-on') ?? [])][0])"), `${word} in sight`)
    await pic(`find-${what.split(' ').pop()}`)
    await js("document.querySelector('.diff-find input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))")
    await waitFor(async () => !(await has('.diff-find')), 'the bar closed')
  }
  const nap = (ms: number) => new Promise(r => setTimeout(r, ms))
  // U162: a dialog has the keyboard as it opens, Tab from its last control stays in it, Esc closes it and the keyboard goes
  // back to what opened it
  // the page as the front window's: with another app in front no focus or blur event comes, and what waits for one stays
  const dev = w.webContents.debugger
  const front = async (on: boolean) => {
    if (!on) return dev.isAttached() ? dev.detach() : undefined
    if (!dev.isAttached()) dev.attach('1.3')
    await dev.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true })
  }
  const holdsKeys = async (opener: string, box: string) => {
    await waitFor(() => js<boolean>(`!!document.querySelector(${JSON.stringify(box)})?.contains(document.activeElement)`), `the keyboard in ${box}`)
    w.webContents.focus()
    await front(true)
    try {
      await tabsRound(box)
    } finally {
      await front(false)
    }
    await key('Escape')()
    await waitFor(async () => !(await has(box)), `${box} closed`)
    await waitFor(() => js<boolean>(`document.activeElement === document.querySelector(${JSON.stringify(opener)})`), `the keyboard back on ${opener}`)
  }
  const tabsRound = async (box: string) => {
    await js(`[...document.querySelectorAll(${JSON.stringify(`${box} :is(button, select, input, textarea):not([disabled])`)})].at(-1).focus()`)
    for (let i = 0; i < 3; i++) {
      for (const type of ['keyDown', 'keyUp'] as const) w.webContents.sendInputEvent({ type, keyCode: 'Tab' })
      await nap(80)
      const out = await js<string>(`((e, b) => (e.contains(b) || b.contains(e) ? '' : e.outerHTML.slice(0, 120)))(document.activeElement, document.querySelector(${JSON.stringify(box)}))`) // its own <dialog>, or body: Chromium's round past the last
      if (out) throw new Error(`Tab left ${box}: ${out}`)
    }
  }
  // U124, U161: ten letters typed in a chat's box draw none of its lines again; what writes in that box
  const typesQuiet = async (rows: string, box: string) => {
    const put = `((e, t) => (Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, t), e.dispatchEvent(new Event('input', { bubbles: true })), 0))`
    const write = (t: string) => js(`${put}(document.querySelector(${JSON.stringify(box)}), ${JSON.stringify(t)})`)
    // in one go: a view that comes from the daemon meanwhile draws them by right
    const again = await js<string>(`(async () => {
      const props = e => e[Object.keys(e).find(k => k.startsWith('__reactProps$'))]
      const was = [...document.querySelectorAll(${JSON.stringify(rows)})].map(e => [e, props(e)])
      for (let i = 1; i <= 10; i++) { ${put}(document.querySelector(${JSON.stringify(box)}), 'ten letter'.slice(0, i)); await 0 }
      await new Promise(requestAnimationFrame)
      return was.length ? String(was.filter(([e, p]) => props(e) !== p).length) : 'no lines'
    })()`)
    if (again !== '0') throw new Error(`typing drew ${again} of the chat's lines again`)
    return write
  }
  // U26: the Artifacts strip's chips, by label: their counts
  const chips = async () => Object.fromEntries((await js<[string, number][]>("[...document.querySelectorAll('.artifacts .art-chip')].map(b => [b.firstChild.textContent.trim(), Number(b.lastChild.textContent)])")).map(([k, n]) => [k, n])) as Record<string, number>
  // U2: two elements both drawn and apart (their boxes don't meet)
  const apart = (a: string, b: string) => js<boolean>(`(() => { const [x, y] = [${q(a)}, ${q(b)}].map(s => document.querySelector(s)?.getBoundingClientRect()); return !!x && !!y && x.width > 0 && y.width > 0 && (x.right <= y.left || y.right <= x.left || x.bottom <= y.top || y.bottom <= x.top) })()`)
  const waitFor = async (f: () => Promise<unknown>, what: string, ms = 8000) => {
    for (const at = Date.now(); !(await f()); await nap(100)) if (Date.now() - at > ms) throw new Error(`no ${what} after ${ms / 1000} s`)
  }
  const pick = async (sel: string, item: string) => (await waitFor(() => has(sel), sel), await ctx(sel), await waitFor(() => hasText('.menu-item', item), `${item} in the menu`), await clickText('.menu-item', item))
  // a menu's item by its label, whole (Work, not Workflows), the last one drawn (a submenu's); go: click it
  const item = (name: string, go = false) => js<boolean>(`(e => (e && ${go} && e.click(), !!e))([...document.querySelectorAll('.menu-item .menu-label > span:first-child')].filter(e => e.textContent === ${q(name)}).at(-1)?.closest('.menu-item'))`)
  const sayText = () => js<string>("document.getElementById('say')?.textContent ?? ''") // App's live region (announce.ts)
  let said = ''
  let second: BrowserWindow | undefined // Labs' New Window's (new-window)
  const answer = async (button: string) => (await waitFor(() => hasText('.ask-box button', button), `the dialog's ${button}`), await clickText('.ask-box button', button))
  const prev = () => webContents.getAllWebContents().find(x => x.getType() === 'webview' && x.session === session.fromPartition(PREVIEW))! // the Preview's page
  const named = async (n: string) => (await rpc<View>('state')).workspaces.find(x => x.name === n || x.id === n)!
  const row = (id: string) => `[data-row="ws:${id}"]`
  // a fake claude's tab up: its banner (the demo's scripted one, test/fakes/script.cjs, or the echo)
  const claudeUp = (id: string) => waitFor(async () => /fake claude|Welcome to Claude Code/.test(await rpc<string>('screen', { target: id, lines: 10 })), 'its claude started', 15000)
  // git in a workspace's folder; one that fails (the daemon's own git had the index) tried again a moment
  const git = async (cwd: string, ...a: string[]) => waitFor(async () => spawnSync('git', a, { cwd }).status === 0, `git ${a[0]}`, 5000)
  const setUp = (id: string) => waitFor(async () => !(await named(id)).setup, 'its setup done', 15000)
  let briefTab = '' // Brief's flow: its claude tab
  let briefName = ''
  let artNew = false // art-page: Reload showed the new version
  let quizTab = ''
  let setupWas: string | undefined // setup-failed's: the demo project's own
  let botAi: Server | undefined // Bots' flow: a fake OpenAI-compatible server on this Mac (Your endpoint), its one answer
  let schedId = '' // a task that runs in checkout-flow: its tab's pill // several questions' (the fake claude's quizzes)
  const fakeLog = () => (f => (existsSync(f) ? readFileSync(f, 'utf8') : ''))(join(process.env.HOME ?? '', 'fake.log'))
  const ws: Record<string, View['workspaces'][number]> = {}
  let webPage: Server | undefined // shot-saved's page
  let wfNodes = 0 // W33's: the phone editor's blocks before + Block
  let before = 0 // the quick bar's step: workspaces before it sends
  let clipWas: string | undefined // the osc52 step's: the clipboard before it, put back after, pass or fail
  let clipDone = false
  let swiped = '' // row-swipe's tab
  let designWas: View['settings']['design'] = 'classic' // schedule-title's and tab-fill's: the design before it
  let tabNames: { id: string; name: string }[] = [] // tab-fill's: as they were
  let tabWas = '' // and the one open then
  let calWas: boolean | undefined // calendar's: the Calendar page's switch before it, put back by usage
  let specsWas: boolean | undefined // spec-mention's: Specs' switch before it, put back after
  let mention = { project: '', slug: '' } // spec-mention's spec
  let helper: { bot: string; ws: string; project: string } | undefined // bots-work's bot and workspace, for bots-acts (the view lists bots only with Laki AI on)
  // a bot's answer, as said: one turn on a fake endpoint (Your endpoint) that answers text
  // call: a tool it calls first (its answer after the tool's result)
  const botSays = async (bot: string, content: string, call?: { name: string; args: object }, asks: () => Promise<unknown> = () => rpc('botAsk', { id: bot, text: 'Say it' })) => {
    const fake = createServer((q, r) => {
      let body = ''
      q.on('data', c => (body += c)).on('end', () => {
        const message = call && !(JSON.parse(body) as { messages: { role: string }[] }).messages.some(m => m.role === 'tool') ? { content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: call.name, arguments: JSON.stringify(call.args) } }] } : { content }
        r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ model: 'fake', choices: [{ message }], usage: { prompt_tokens: 10, completion_tokens: 2 } }))
      })
    })
    await new Promise<void>(ok => fake.listen(0, '127.0.0.1', ok))
    try {
      await rpc('settingsSet', { aiEndpoint: { url: `http://127.0.0.1:${(fake.address() as AddressInfo).port}/v1`, model: 'fake' } })
      await rpc('botSet', { id: bot, backend: 'endpoint' })
      await asks()
    } finally {
      fake.close()
    }
  }
  const cart = () => readFileSync(join(ws.cart.path, 'src/cart.js'), 'utf8')
  const checkout = () => join(ws.co.path, 'src/checkout.js')
  // one that asks for an answer has it in shownAnswer. The one before it closed, no page over the window, no key just pressed (it'd be a card)
  let shownAnswer: Promise<unknown> = Promise.resolve()
  const agentShows = async (o: object) => {
    for (let i = 0; i < 20 && (await has('.shown-modal')); i++) await click('.shown-modal .widget-modal-head button[aria-label^="Close"]')(), await nap(150)
    await key('Escape')()
    ws.cart ??= await named('fix-cart-total')
    await nap(1600)
    const tab = (await rpc<{ tabs: { id: string; workspace: string; kind: string }[] }>('state')).tabs.find(t => t.workspace === ws.cart.id && t.kind === 'agent')?.id
    shownAnswer = rpc('popupShow', { ...o, from: { ws: ws.cart.id, tab } }, 60_000)
    if (!('form' in o) && !('choices' in o)) await shownAnswer
    else shownAnswer.catch(() => {}) // its step says what came
  }
  const CHARTS = '# Charts\n\n```mermaid\nflowchart LR\n  cart --> pay --> done\n```\n\n```mermaid\nflowchart LR\n  cart --> --> [\n```\n'
  // a click of the mouse itself (focus, blur and mousedown as yours), not an element's click()
  const mouse = (type: 'mouseDown' | 'mouseMove' | 'mouseUp', x: number, y: number, held = false) => w.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1, ...(held && { modifiers: ['leftbuttondown'] }) })
  // a trackpad's pinch at a point of a page, as Chromium gives it: a wheel with ctrlKey, in a few steps
  const pinch = async (wc: Electron.WebContents, x: number, y: number, by: number) => {
    for (let i = 0; i < 4; i++) wc.sendInputEvent({ type: 'mouseWheel', x: Math.round(x), y: Math.round(y), deltaX: 0, deltaY: by, canScroll: true, modifiers: ['control'] }), await nap(40)
    await nap(300)
  }
  const press = async (sel: string, dx = 4, dy = 4) => {
    const p = await js<{ x: number; y: number }>(`(r => ({ x: r.x, y: r.y }))(document.querySelector(${q(sel)}).getBoundingClientRect())`)
    w.webContents.focus(), mouse('mouseMove', p.x + dx, p.y + dy), mouse('mouseDown', p.x + dx, p.y + dy), mouse('mouseUp', p.x + dx, p.y + dy)
    await nap(150)
  }
  // one of fix-cart-total's reports, big
  const report = async (file: string) => {
    if (await has('.shown-modal')) await nap(450) // one just up doesn't close yet (Shown.tsx EARLY_MS)
    await key('Escape')()
    const c = await named('fix-cart-total')
    if (!(await has('.artifacts'))) {
      await click(row(c.id))()
      await waitFor(() => hasText('button.port-main', 'Artifacts:'), "the status bar's Artifacts")
      await nap(300) // open there from before: its button would close it
      if (!(await has('.artifacts'))) await clickText('button.port-main', 'Artifacts:')
    }
    await waitFor(() => hasText('.artifacts .art-chip', 'Reports'), 'the chips')
    await clickText('.artifacts .art-chip', 'Reports')
    await waitFor(() => hasText('.artifacts .art-card', file), `${file}'s card`, 30_000) // one just written: at the next look at the folder, 25 s apart with nobody at the Mac (ticks.ts SLOW)
    await clickText('.artifacts .art-card', file)
  }
  // E26: the demo's reports/totals.pdf big, Box, a box dragged and a note typed (a draft of before stays as it was)
  const pdfMark = async () => {
    await report('totals.pdf')
    await waitFor(() => hasText('.pdf-mode button', 'Box'), "the PDF's Box button")
    if (await has('.pdf-page .pdf-mark')) return
    await clickText('.pdf-mode button', 'Box')
    await waitFor(() => has('.pdf-page .pdf-draw'), 'its page to draw on')
    const p = await js<{ x: number; y: number; w: number }>("(r => ({ x: r.x, y: r.y, w: r.width }))(document.querySelector('.pdf-page .pdf-draw').getBoundingClientRect())")
    const at = (type: 'mouseDown' | 'mouseMove' | 'mouseUp', x: number, y: number) => mouse(type, p.x + x * p.w, p.y + y * p.w, type === 'mouseMove')
    at('mouseMove', 0.1, 0.08), at('mouseDown', 0.1, 0.08), await nap(60)
    at('mouseMove', 0.3, 0.15), await nap(60), at('mouseMove', 0.45, 0.24), await nap(60)
    at('mouseUp', 0.45, 0.24)
    await waitFor(() => has('.pdf .art-draft input'), "the note's box")
    await typeIn('.pdf .art-draft input', 'Add the Q4 total')
  }
  // a line more in reader-kids' chat
  const readerSays = (type: 'user_message' | 'agent_message', message: string) => appendFileSync(join(process.env.HOME ?? '', '.codex/sessions/2026/12/02/rollout-2026-12-02T10-00-00-0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a50.jsonl'), `${JSON.stringify({ type: 'event_msg', payload: { type, message } })}\n`)
  // sent from the Reader's box
  const say = async (text: string) => (await js(`(t => (Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ${q(text)}), t.dispatchEvent(new Event('input', { bubbles: true }))))(document.querySelector('.rd-box textarea'))`), await click('.rd-box button.primary')())
  // a key pressed in the PDF's view (its root, or what's named)
  const pdfKey = (k: string, sel = '.pdf', meta = false) => js(`(e => { const m = document.activeElement; if (m !== e) e.focus(); e.dispatchEvent(new KeyboardEvent('keydown', { key: ${q(k)}, metaKey: ${meta}, bubbles: true, cancelable: true })) })(document.querySelector(${q(sel)}))`)
  // E26: a workspace whose PR is merged (gh's answer for its branch), its agent up
  const shipped = async () => {
    const had = (await rpc<View>('state')).workspaces.find(x => x.name === 'free-shipping' || x.id === 'free-shipping')
    if (had) return had
    const made = await rpc('wsNew', { project: (await named('fix-cart-total')).project, preset: 'claude', name: 'free-shipping' })
    writeFileSync(join(process.env.HOME ?? '', 'gh', `pr-${made.branch.replace(/\//g, '_')}.json`), JSON.stringify({ number: 38, state: 'MERGED', url: 'https://github.com/acme/shop/pull/38', title: 'Free shipping over $50', author: { login: 'demo' }, isDraft: false, headRefOid: 'abc138', mergeable: 'UNKNOWN', additions: 24, deletions: 3, updatedAt: new Date().toISOString(), reviews: [], statusCheckRollup: [] }))
    await setUp(made.id)
    await rpc('prRefresh', {})
    await waitFor(async () => (await named('free-shipping')).pr?.state === 'MERGED', 'its PR merged', 15000)
    return named('free-shipping')
  }
  // E23: charts.md's charts in that theme: the good one a picture that decodes, the broken one its code and why
  let themeWas: View['settings'] | undefined
  const charts = (scheme: string) => js<boolean>(`(async () => {
    if ((document.documentElement.style.colorScheme === 'light') !== ${scheme === 'light'}) return false
    const imgs = [...document.querySelectorAll('.modal .md :is(img.mermaid, .mermaid img)')]
    if (imgs.length !== 1 || !(await imgs[0].decode().then(() => imgs[0].naturalWidth > 0, () => false))) return false
    return [...document.querySelectorAll('.modal .md .warn')].some(e => e.textContent.startsWith("Mermaid can't draw it: ") && e.previousElementSibling?.textContent.includes('cart --> --> ['))
  })()`)
  const steps: [string, (() => Promise<unknown>) | null, string | (() => Promise<boolean>)][] = [
    // a row's words all or nothing: none visible shows under 8 characters before its ellipsis (styles.css .need-row-line)
    ['projects', null, async () => (await has('.sidebar .ws')) && js<boolean>("[...document.querySelectorAll('.need-row-last')].every(e => { const box = e.closest('.need-row-line')?.getBoundingClientRect(); const r = e.getBoundingClientRect(); return !box || !r.width || r.top >= box.bottom - 1 || e.scrollWidth <= e.clientWidth || e.clientWidth / (e.scrollWidth / e.textContent.length) >= 8 })")],
    // U362: Archived workspaces from the sidebar's foot: a search, Restore of one, Delete of a ticked one (asked, then Undo's to give back)
    ['archived', async () => {
      const p = (await rpc<View>('state')).projects.find(p => p.git !== false && !p.kind)!
      const made: string[] = []
      for (const name of ['put-by-one', 'put-by-two']) {
        const { id } = await rpc<{ id: string }>('wsNew', { project: p.id, preset: 'none', name, noSetup: true })
        made.push(id), await rpc('wsArchive', { id })
      }
      await waitFor(() => has('.side-archived'), 'its line at the foot')
      await click('.side-archived')()
      await waitFor(() => js<boolean>("document.querySelectorAll('[data-archived]').length >= 2"), 'its rows')
      await js("(e => (Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, 'put-by'), e.dispatchEvent(new Event('input', { bubbles: true })), 0))(document.querySelector('.archived input[type=search]'))")
      await waitFor(() => js<boolean>("document.querySelectorAll('[data-archived]').length === 2"), 'the two searched for')
      await pic('archived-list')
      await clickText(`[data-archived="${made[0]}"] button`, 'Restore')
      await waitFor(async () => !(await rpc<View>('state')).workspaces.find(w => w.id === made[0])!.archived, 'the first back')
      await js(`document.querySelector('[data-archived="${made[1]}"] input').click()`)
      await clickText('.archived-bar button', 'Delete selected (1)…')
      await waitFor(() => hasText('.ask-box button', 'Delete'), 'asked')
      await clickText('.ask-box button', 'Delete')
      await waitFor(async () => !(await rpc<View>('state')).workspaces.some(w => w.id === made[1]), 'the second gone')
      await waitFor(async () => !(await has('.ask-box')), 'the question gone')
      await click('.modal [aria-label^="Close"]')()
      await rpc('wsRm', { id: made[0] })
    }, async () => !(await has('.archived'))],
    // Needs you: the sidebar's cards from its head (the demo's checkout-flow waits on you); on a phone, in the drawer
    ['needs-you', async () => ((await has('.app.narrow')) && !(await has('.sidebar')) && (await click('.phone-bar .pb-item')()), await js("document.querySelector('.side-scroll')?.scrollTo(0, 0)")), '.needs-cards > .need'],
    // E34: a task an agent noticed: Suggested in Needs you; dismissed, it's gone
    ['needs-suggested', async () => rpc('suggest', { ws: (await rpc<View>('state')).workspaces.find(w => !w.archived && w.kind === 'worktree')!.id, title: 'Fix the flaky checkout test', why: 'It failed twice today', prompt: 'Make test/checkout reliable' }), () => hasText('.need-unans[data-suggested]', 'Fix the flaky checkout test')],
    ['needs-suggested-off', () => clickText('.need-unans[data-suggested] button', 'Dismiss'), async () => !(await has('.need-unans[data-suggested]'))],
    // U356: a PR that asks for your review: a card as the others, in two themes and a look with cards of its own; counted
    ['needs-review', async () => {
      const gh = join(process.env.HOME ?? '', 'gh')
      const n = () => js<number>("Number(document.querySelector('.needs-list .project-head').getAttribute('aria-label').split(' ').at(-1))")
      const before = await n()
      await rpc('settingsSet', { reviewsFor: true }) // U358: off till asked for
      writeFileSync(join(gh, 'reviews.json'), JSON.stringify({ data: { search: { nodes: [{ number: 71, title: 'Check operator descriptions', url: 'https://github.com/acme/shop/pull/71', isDraft: false, additions: 95, deletions: 41, createdAt: new Date(Date.now() - 864e5).toISOString(), headRefOid: 'h71', author: { login: 'someuser' }, repository: { nameWithOwner: 'acme/shop' } }] } } }))
      await waitFor(() => has('.need[data-review]'), 'its card')
      if ((await n()) !== before + 1) throw new Error(`the heading says ${await n()}, it said ${before} without the review`)
      const set = (await rpc<View>('state')).settings
      for (const o of [{ theme: 'laki', themeAuto: false }, { theme: 'laki-light', themeAuto: false }, { design: 'luna' as const }]) {
        await rpc('settingsSet', o), await nap(500)
        const off = await js<string>(`(() => {
          const look = (e, ks) => ks.map(k => getComputedStyle(e)[k]).join(' | ')
          const mine = document.querySelector('.need[data-review]')
          const other = document.querySelector('.needs-cards').appendChild(document.createElement('div')) // not one under the pointer, nor the newest: each has a mark of its own
          other.className = 'need need-wait'
          const card = ['backgroundColor', 'borderTopColor', 'borderTopWidth', 'borderLeftColor', 'borderLeftWidth', 'borderTopLeftRadius', 'boxShadow']
          const both = [look(mine, card), look(other, card)]
          other.remove()
          if (both[0] !== both[1]) return both.join(' is not ')
          const [a, b] = [...mine.querySelectorAll('button')].map(x => look(x, ['backgroundColor', 'borderTopColor', 'color']))
          return a === b ? '' : a + ' is not ' + b
        })()`)
        if (off) throw new Error(`${JSON.stringify(o)}: ${off}`)
        await pic(`needs-review-${Object.values(o)[0]}`)
      }
      await rpc('settingsSet', { theme: set.theme ?? null, themeAuto: set.themeAuto ?? null, design: set.design ?? 'classic' })
    }, () => has('.need[data-review]')],
    // R367: a turn a spend cap stopped: which limit and how much in its tab; Remove limit takes it off and it goes on
    ['stop-strip', async () => {
      const w = await named('fix-cart-total')
      const tab = async () => (await rpc<View>('state')).tabs.find(t => t.workspace === w.id && t.kind === 'agent')!
      await link(`laki://ws/${w.id}?tab=${(await tab()).id}`)()
      const t = await tab()
      if (!t.resumeId) throw new Error('its chat has no id')
      await waitFor(async () => /shows as 0\.30/.test(await rpc<string>('screen', { target: t.id })) && (await tab()).status === 'idle', 'its first answer', 15000)
      writeFileSync(join(process.env.HOME ?? '', '.claude/projects/-Users-demo-code-shop', `${t.resumeId}.jsonl`), `${JSON.stringify({ type: 'assistant', timestamp: new Date().toISOString(), message: { id: 'spent', model: 'claude-opus-4-6', usage: { input_tokens: 0, output_tokens: 125000 } } })}\n`) // $3.13
      await rpc('settingsSet', { capStop: true }) // A354: a cap holds the next turn, unless it's to stop the one at work
      await rpc('send', { target: t.id, text: 'slow work' })
      await waitFor(async () => (await tab()).status === 'running', 'its turn')
      await nap(400) // its keys read
      await rpc('wsSet', { id: w.id, cap: '$3' })
      await waitFor(() => hasText('.stop-strip', "Stopped by this workspace's spend cap: "), 'the strip', 15000) // the meters are read every 10 s
      await pic('stop-strip')
      await clickText('.stop-strip button', 'Remove limit')
      await waitFor(async () => !(await has('.stop-strip')), 'the strip gone')
      await waitFor(async () => (await tab()).status === 'idle' && !(await named('fix-cart-total')).capOver, 'it went on')
      await rpc('settingsSet', { capStop: null })
    }, async () => !(await named('fix-cart-total')).spend],
    // S111: that PR is a fork's: Review brings none of yours in; the strip over its terminal, Run setup…'s look, then it
    ['fork-held', async () => {
      const gh = join(process.env.HOME ?? '', 'gh')
      const was = await js<string | undefined>("document.querySelector('.ws.sel')?.closest('[data-row]')?.dataset.row.slice(3)")
      writeFileSync(join(gh, 'prhead.json'), JSON.stringify({ number: 71, title: 'Check operator descriptions', url: 'https://github.com/acme/shop/pull/71', headRefName: 'operators', baseRefName: 'main', isCrossRepository: true, headRepositoryOwner: { login: 'someuser' } }))
      writeFileSync(join(gh, 'checkout'), 'operators')
      await clickText('.need[data-review] button', 'Review')
      const made = async () => (await rpc<View>('state')).workspaces.find(w => w.forkHeld)
      await waitFor(async () => !!(await made()), 'its workspace')
      const { id } = (await made())!
      rmSync(join(gh, 'reviews.json'))
      await rpc('settingsSet', { reviewsFor: null })
      await waitFor(async () => (await has('.term-wrap[data-review]')) && (await js<string>("document.querySelector('.ws.sel')?.closest('[data-row]')?.dataset.row.slice(3)")) === id, 'its Review tab')
      await clickText('.tabbar .tab', 'shell')
      await waitFor(() => hasText('.fork-strip', 'PR #71 is from a fork (someuser)'), 'the strip')
      await clickText('.fork-strip button', 'Run setup…')
      await waitFor(() => hasText('.fork-strip .show-text', 'Changed in this PR'), 'the look')
      await pic('fork-held-look')
      await js("document.querySelector('.fork-strip .show-open button').click()")
      await waitFor(async () => !(await made()) && !(await has('.fork-strip')), 'let go')
      await rpc('wsRm', { id, allowLose: true })
      for (const f of ['prhead.json', 'checkout']) rmSync(join(gh, f))
      if (was) await link(`laki://ws/${was}`)(), await nap(500)
    }, async () => !(await has('.need[data-review]'))],
    ['switch-apart', null, () => apart('.reader-switch', '.pane.active .xterm-screen')], // U2: Terminal | Reader off the terminal's lines
    // Settings › Terminal › Smooth cursor (termCursor.ts): on, the focused terminal still takes keys and its cursor element
    // sits inside the screen at the prompt; off again for the rest
    ['term-cursor', async () => (await rpc('settingsSet', { termCursorGlide: true }), await js("document.querySelector('.pane.active .xterm-helper-textarea')?.focus()")), () => js<boolean>("(() => { const c = document.querySelector('.pane.active .term-cursor'); const s = document.querySelector('.pane.active .xterm-screen'); if (!c || c.hidden || !s) return false; const r = c.getBoundingClientRect(), b = s.getBoundingClientRect(); return r.width > 0 && r.left >= b.left - 1 && r.right <= b.right + 1 && r.top >= b.top - 1 && r.bottom <= b.bottom + 1 && document.activeElement?.classList.contains('xterm-helper-textarea') })()")],
    ['term-cursor-off', () => rpc('settingsSet', { termCursorGlide: false }), () => js<boolean>("!document.querySelector('.term-cursor')")],
    ['reader', async () => ((await has('.app.narrow .sidebar')) && (await key('Escape')()), await readAs('Reader')), '.reader'], // a phone's drawer (Needs you's) shut first
    // the AI button: in the status bar by default; floated again from its right click, it's off the Reader's Send (U2);
    // its – puts it back
    ['fab-apart', () => pick('.sb-ai', 'Float the button again'), () => apart('.ai-fab', '.rd-box button.primary')],
    ['fab-dock', click('.ai-fab-min'), '.sb-ai'],
    ['review', click('.review-tab'), '.full-review'],
    // U63: a line's comment box opens off the diff's flow (FullReview.tsx CommentPop): the diff no taller for it; the
    // same line's click closes it
    ['review-comment', async () => (await waitFor(() => has('.full-review .fr-diff .dl-add'), 'the diff'), await nap(300), await js("(d => (window.__h0 = d.scrollHeight, d.querySelector('.dl-add')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))))(document.querySelector('.full-review .fr-diff'))")), () => js<boolean>("!!document.querySelector('.fr-cpop .dl-comment textarea') && document.querySelector('.full-review .fr-diff').scrollHeight <= window.__h0")],
    ['review-comment-off', () => js("document.querySelector('.full-review .fr-diff .dl-add')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))"), () => js<boolean>("!document.querySelector('.fr-cpop')")],
    // U345: words typed on a line outlive a click on another: a mark in the gutter opens them again, Cancel drops them
    ['review-draft', async () => {
      const line = (n: number) => js(`document.querySelectorAll('.full-review .fr-diff .dl-add')[${n}].dispatchEvent(new MouseEvent('click', { bubbles: true }))`)
      await line(0)
      await waitFor(() => has('.fr-cpop textarea'), 'the box')
      await js("(e => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, 'Look at this later'); e.dispatchEvent(new Event('input', { bubbles: true })) })(document.querySelector('.fr-cpop textarea'))")
      await nap(100)
      await line(1)
      await waitFor(() => js<boolean>("document.querySelector('.fr-cpop textarea')?.value === '' && !!document.querySelector('.fr-diff .ld-mark')"), 'an empty box on the other line, the mark on the first')
      await click('.fr-diff .ld-mark')()
    }, () => js<boolean>("document.querySelector('.fr-cpop textarea')?.value === 'Look at this later'")],
    ['review-draft-off', () => clickText('.fr-cpop button', 'Cancel'), () => js<boolean>("!document.querySelector('.fr-cpop') && !document.querySelector('.fr-diff .ld-mark')")],
    // F264: Finish review…: its summary kept over Esc, the verdicts, Submit off with nothing to say
    ['review-finish', async () => {
      await clickText('.fr-notes-head button', 'Yours')
      const open = async () => (await clickText('.fr-send button', 'Finish review'), await waitFor(() => has('.fr-finish textarea'), 'its box'))
      await open()
      await js("(e => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, 'Two things first'); e.dispatchEvent(new Event('input', { bubbles: true })) })(document.querySelector('.fr-finish textarea'))")
      await js("document.querySelector('.fr-finish textarea').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
      await waitFor(async () => !(await has('.fr-finish')), 'Esc closes it')
      await open()
    }, () => js<boolean>("document.querySelector('.fr-finish textarea')?.value === 'Two things first' && document.querySelectorAll('.fr-ways input').length === 3 && !document.querySelector('.fr-finish .primary').disabled")],
    ['review-finish-off', async () => (await js("(e => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, ''); e.dispatchEvent(new Event('input', { bubbles: true })) })(document.querySelector('.fr-finish textarea'))"), await waitFor(() => js<boolean>("document.querySelector('.fr-finish .primary').disabled"), 'nothing to send'), await clickText('.fr-finish button', 'Close')), async () => !(await has('.fr-finish'))],
    // the change map (Diff.tsx ChangeMap) beside a diff taller than its scroller: a press near its bottom scrolls there
    ['review-map', async () => {
      // the demo's diff is short: its rows drawn 4 times as tall, then a shorter window (the map measures as it resizes)
      await js("document.querySelectorAll('.full-review .fr-diff > *').forEach(e => (e.style.zoom = '4')); document.querySelector('.full-review .fr-diff')?.scrollTo(0, 0)")
      await size(1440, 460)
    }, () => js<boolean>("(() => { const m = document.querySelector('.full-review :is(.cmap, .fr-map)'), d = document.querySelector('.full-review .fr-diff'); if (!m || !d || !m.querySelector('i')) return false; if (d.scrollTop > 0) return true; const r = m.getBoundingClientRect(); m.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, clientX: r.left + 2, clientY: r.bottom - 4 })); m.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 })); return false })()")], // a press near its bottom scrolls there (the next look sees it)
    ['review-map-off', async () => (await js("document.querySelectorAll('.full-review .fr-diff > *').forEach(e => (e.style.zoom = ''))"), await size(1440, 900)), '.full-review'],
    // U108: the Review scrolled, another workspace and back: the same file where it was
    ['review-place', async () => {
      const top = () => js<string>("(b => b && (t => (e => (e ? `${e.querySelector('[data-file]').dataset.file}:${Math.round(e.getBoundingClientRect().top - t)}` : ''))([...b.querySelectorAll('section.fr-file')].findLast(e => e.getBoundingClientRect().top <= t + 8)))(b.getBoundingClientRect().top))(document.querySelector('.full-review .fr-diff'))")
      const here = await js<string>("document.querySelector('[data-row^=\"ws:\"].on, [data-row^=\"ws:\"][aria-current]')?.dataset.row ?? ''")
      await js("document.head.append(Object.assign(document.createElement('style'), { id: 'tall', textContent: '.fr-file { min-height: 700px }' }))") // the demo's diff is short
      await nap(300)
      await js("document.querySelector('.full-review .fr-diff').scrollTo(0, 260)")
      await nap(300)
      const was = await top()
      if (!was || was.endsWith(':0')) throw new Error(`the diff didn't scroll: ${was} ${await js<string>("(b => [b.scrollTop, b.scrollHeight, b.clientHeight].join())(document.querySelector('.full-review .fr-diff'))")}`)
      await click(row((await named('dark-mode')).id))()
      await waitFor(async () => (await top()) !== was, 'the other workspace')
      await click(here ? `[data-row="${here}"]` : row((await named('fix-cart-total')).id))()
      const [f, y] = was.split(':')
      await waitFor(async () => (([a, b]) => a === f && Math.abs(Number(b) - Number(y)) < 3)(((await top()) ?? '').split(':')), `${was} again`)
    }, '.full-review'],
    ['review-place-off', () => js("document.getElementById('tall').remove(), document.querySelector('.full-review .fr-diff').scrollTo(0, 0)"), '.full-review'],
    // U125: a 3,000-line file's rows are blocks, few of them drawn; find's word far down opens its block and goes there
    ['review-long', async () => {
      const path = (await named('fix-cart-total')).path
      writeFileSync(join(path, 'long.txt'), Array.from({ length: 3000 }, (_, i) => `row ${i + 1}\n`).join(''))
      try {
        await waitFor(() => has('.full-review [data-file="long.txt"]'), 'the long file', 20_000)
        await js("document.querySelector('.full-review [data-file=\"long.txt\"]').scrollIntoView({ block: 'start' })")
        await waitFor(() => has('.full-review .dl-block .dl-add'), 'its first rows')
        const [blocks, rows] = await js<[number, number]>("[document.querySelectorAll('.full-review .dl-block').length, document.querySelectorAll('.full-review .dl-block .dl-add').length]")
        if (blocks !== 8 || rows > 2000) throw new Error(`${blocks} blocks, ${rows} rows drawn`)
        // the comment box on one of its first rows stays while the view is far down; so does a selection there
        const row = "document.querySelector('.full-review .dl-block').querySelectorAll('.dl-add')[5]"
        const far = async () => {
          await js("document.querySelectorAll('.full-review .dl-block')[5].scrollIntoView({ block: 'center' })")
          await waitFor(() => js<boolean>("!!document.querySelectorAll('.full-review .dl-block')[5].firstElementChild"), 'its far rows')
          await nap(400)
        }
        const near = () => js("document.querySelector('.full-review .dl-block').scrollIntoView({ block: 'start' })") // not its head: that sticks
        await js(`${row}.dispatchEvent(new MouseEvent('click', { bubbles: true }))`)
        await waitFor(() => has('.fr-cpop textarea'), 'the comment box')
        await far()
        if (!(await has('.fr-cpop textarea'))) throw new Error('the comment box went')
        await near()
        await waitFor(() => js<boolean>(`!!${row}`), 'its first rows')
        await js(`${row}.dispatchEvent(new MouseEvent('click', { bubbles: true }))`)
        await waitFor(async () => !(await has('.fr-cpop')), 'the comment box closed')
        await far()
        if (await js<boolean>("!!document.querySelector('.full-review .dl-block').firstElementChild")) throw new Error('its first rows still drawn')
        await near()
        await waitFor(() => js<boolean>(`!!${row}`), 'its first rows again')
        await js(`getSelection().selectAllChildren(${row})`)
        await far()
        if (!(await js<boolean>("getSelection().toString().includes('row 6')"))) throw new Error('the selection went')
        await js('getSelection().removeAllRanges()')
        // it alone: the change map marks the rows in view, their hunk's head in a block not drawn
        await js("(e => (Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, 'long.txt'), e.dispatchEvent(new Event('input', { bubbles: true })), 0))(document.querySelector('.full-review .fr-filter input, .full-review input.fr-filter'))")
        await waitFor(() => has('.full-review .cmap'), 'the change map')
        await far()
        await waitFor(() => js<boolean>("(m => { const [f, r] = [m.querySelector('b'), m].map(x => x.getBoundingClientRect()), y = f.top + f.height / 2; return [...m.querySelectorAll('i')].some(i => (b => b.top <= y && b.bottom >= y)(i.getBoundingClientRect())) })(document.querySelector('.full-review .cmap'))"), 'the map marked where you are')
        await js("(e => (Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, ''), e.dispatchEvent(new Event('input', { bubbles: true })), 0))(document.querySelector('.full-review .fr-filter input, .full-review input.fr-filter'))")
        await js("document.querySelectorAll('.full-review, .full-review *').forEach(e => e.dispatchEvent(new CustomEvent('laki-find')))")
        await waitFor(() => has('.full-review .diff-find input'), 'the find bar')
        await typeIn('.full-review .diff-find input', 'row 2950')
        await waitFor(() => js<boolean>("(b => [...document.querySelectorAll('.full-review .dl-add')].some(e => e.textContent.includes('row 2950') && (r => r.top > b.top && r.bottom < b.bottom)(e.getBoundingClientRect())))(document.querySelector('.full-review .fr-diff').getBoundingClientRect())"), 'row 2950 on screen')
        await clickText('.full-review .diff-find button', '×')
      } finally {
        rmSync(join(path, 'long.txt'))
      }
    }, async () => (await waitFor(async () => !(await has('.full-review [data-file="long.txt"]')), 'the file gone', 20_000), true)],
    // T18: two columns (its key's event) once the diff has 900px (the files and the comments folded away): each changed
    // line's row has an old and a new cell; then one again
    ['review-split', async () => {
      await click('.full-review button[aria-label="Hide the files"]')()
      await click('.full-review button[aria-label="Hide the comments"]')()
      await js("localStorage.getItem('laki.diffSplit') === 'split' || window.dispatchEvent(new CustomEvent('laki-diff-split'))")
    }, () => js<boolean>("(c => c.length > 0 && c.some(e => e.dataset.side === 'old') && c.some(e => e.dataset.side === 'new'))([...document.querySelectorAll('.full-review .sp-diff.split [data-side]')])")],
    ['review-unsplit', async () => {
      await js("window.dispatchEvent(new CustomEvent('laki-diff-split'))")
      await js("document.querySelectorAll('.full-review .fr-strip').forEach(b => b.click())") // the files and the comments back (each fold is remembered)
    }, async () => !(await has('.full-review .sp-diff.split')) && (await has('.full-review .sp-row'))],
    ['new-workspace', link('laki://new'), '.nw-composer'],
    // U182: the menu bar's Workspace menu follows the workspace; its Rename… is the window's own
    ['menu-ws', async () => {
      const items = () => Menu.getApplicationMenu()?.items.find(i => i.label === 'Workspace')?.submenu?.items ?? []
      await waitFor(async () => items().some(i => i.label.startsWith('Open Pull Request (#') && i.enabled) && !!items().find(i => i.label === 'Review')?.enabled, 'its items on')
      items().find(i => i.label === 'Rename…')!.click()
    }, () => has('dialog[open] input, .modal input')],
    ['menu-ws-off', key('Escape'), async () => !(await has('dialog[open], .modal'))],
    // U182: Go has the pages that are on (Notes as Settings say); its Workflows opens that page
    ['menu-go', async () => {
      const go = () => Menu.getApplicationMenu()?.items.find(i => i.label === 'Go')?.submenu?.items.map(i => i.label) ?? []
      const notes = (await rpc<View>('state')).settings?.notes !== false
      await waitFor(async () => go().includes('Workflows') && go().includes('Notes') === notes, 'its pages')
      Menu.getApplicationMenu()!.items.find(i => i.label === 'Go')!.submenu!.items.find(i => i.label === 'Workflows')!.click()
    }, '.wf-page, .sched-empty'],
    ['menu-go-off', async () => link(`laki://ws/${(await named('fix-cart-total')).id}`)(), async () => !(await has('.wf-page, .sched-empty'))],
    // E34: a file set aside (one Laki couldn't read) is a row under Needs attention; dismissed, it's gone
    ['settings-health', async () => {
      writeFileSync(join(dataDir(), `prompts.json.broken-${Date.now()}`), '{')
      await link('laki://settings')()
    }, () => has('.setting-box.health .row button')],
    ['settings-health-off', async () => {
      for (let n = 0; n < 10 && (await has('.setting-box.health')); n++) await js("document.querySelector('.setting-box.health [aria-label^=\"Dismiss\"]')?.click()"), await nap(100)
      for (const f of readdirSync(dataDir()).filter(f => f.startsWith('prompts.json.broken-'))) rmSync(join(dataDir(), f))
      await waitFor(async () => !(await has('.setting-box.health')), 'no row left')
      await click('.settings-page .settings-head button[aria-label^="Close"]')()
    }, async () => !(await has('.settings-page'))],
    ['settings', link('laki://settings'), '.settings-page .settings-nav > button.on'], // its content, not the page's frame: Settings loads as it opens (E8)
    // U10: Basic shows four heads, each only its cards (Look: Theme first); All again; Layout by its link
    // C52: a project's GitHub account: gh signed in to two, one picked
    ['settings-gh', async () => {
      const f = join(process.env.HOME ?? '', 'gh', 'auth')
      const was = existsSync(f) ? readFileSync(f, 'utf8') : undefined
      writeFileSync(f, 'github.com\n  Logged in to github.com account ann-work (keyring)\n  Logged in to github.com account ann (keyring)\n')
      try {
        await clickText('.settings-nav button', 'shop')
        await waitFor(() => has('select[aria-label="GitHub account"]'), 'the account')
        await js("(e => (e.scrollIntoView({ block: 'center' }), (Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(e, 'ann'), e.dispatchEvent(new Event('change', { bubbles: true })))))(document.querySelector('select[aria-label=\"GitHub account\"]'))")
        await waitFor(async () => (await rpc('state')).projects.some((p: { ghAccount?: string }) => p.ghAccount === 'ann'), 'kept')
      } finally {
        if (was === undefined) rmSync(f)
        else writeFileSync(f, was)
      }
    }, () => js<boolean>("document.querySelector('select[aria-label=\"GitHub account\"]')?.value === 'ann'")],
    ['settings-gh-off', async () => { const p = (await rpc('state')).projects.find((x: { ghAccount?: string }) => x.ghAccount)!; await rpc('projectSet', { id: p.id, ghAccount: '' }); await link('laki://settings')() }, () => js<boolean>("!document.querySelector('select[aria-label=\"GitHub account\"]')?.value")],
    // F275: the newest five versions, older ones a click
    ['settings-notes', async () => {
      await link('laki://settings/notes')()
      await waitFor(() => js<boolean>("document.querySelectorAll('.release-notes h2').length === 5"), 'five versions')
      await clickText('.release-notes button', 'Show older')
    }, () => js<boolean>("document.querySelectorAll('.release-notes h2').length === 25")],
    ['settings-basic', async () => { await waitFor(() => has('.settings-view button'), 'Basic | All'); await clickText('.settings-view button', 'Basic'); await waitFor(() => hasText('.settings-nav button', 'Git & PRs'), 'the Basic heads'); await clickText('.settings-nav button', 'Look') }, async () => (await has('.settings-main[data-basic]')) && (await js<string>("document.querySelector('.settings-main .set-group h3')?.textContent ?? ''")) === 'Theme' && !(await hasText('.settings-main h3', 'Rail'))],
    ['settings-layout', async () => (await clickText('.settings-view button', 'All'), await link('laki://settings/layout?spot=Rail')()), async () => !(await has('.settings-main[data-basic]')) && (await hasText('.settings-main h2', 'Layout')) && (await hasText('.settings-main h3', 'Rail'))],
    // All's list is taller than the window: it scrolls, no row squeezed under its text
    ['settings-rows', null, () => js<boolean>(`[...document.querySelectorAll('.settings-nav > button')].every(b => b.scrollHeight <= b.clientHeight + 1)`)],
    // C28: more than fits: how many older ones agents don't see, each muted
    ['settings-memory-cut', async () => {
      await click('.settings-page .settings-head button[aria-label^="Close"]')()
      await waitFor(async () => !(await has('.settings-page')), 'Settings closed')
      await rpc('settingsSet', { memory: Array.from({ length: 20 }, (_, i) => ({ id: `cut${i}`, text: `Rule ${i + 1}: ${'keep commits small. '.repeat(100)}`, at: Date.now() - 86400000 * (20 - i) })) })
      await nap(500) // the window has them: Settings shows what it opened with
      await link('laki://settings/memory')()
      await waitFor(() => has('.settings-main .mem.unseen'), 'a memory that does not fit')
    }, async () => {
      const ok = await js<boolean>(`(n => n > 0 && document.querySelectorAll('.settings-main .mem.unseen').length === n)(Number(/^(\\d+) older memories don't fit/.exec([...document.querySelectorAll('.settings-main .warn')].map(e => e.textContent).find(t => t.includes("don't fit")) ?? '')?.[1]))`)
      await js(`document.querySelector('.settings-main .mem.unseen').scrollIntoView({ block: 'center' })`)
      return ok
    }],
    // Terminal › Shell: the daemon's list came (the login shell first, Another path… last)
    ['settings-shell', link('laki://settings/terminal?spot=Shell'), () => js<boolean>(`[...document.querySelectorAll('.settings-main select')].some(s => s.options[0]?.textContent.startsWith('Your login shell') && s.options[s.options.length - 1].value === '…')`)],
    // Settings › Notifications: an old link to a setting General held lands there, its table drawn (6 rows and more)
    // Keep the screen on: under Keep the Mac awake while agents work, and only while that's on
    ['settings-screen', async () => {
      await link('laki://settings/git?spot=Keep the Mac awake while agents work')()
      await waitFor(() => hasText('.settings-main .switch-row', 'Keep the Mac awake'), 'General’s Power (an old link to it under Git & worktrees)')
      await clickText('.settings-main .switch-row', 'Keep the Mac awake')
      await waitFor(() => hasText('.settings-main .switch-row.sub', 'Keep the screen on'), 'its row')
      await clickText('.settings-main .switch-row.sub', 'Keep the screen on')
    }, () => hasText('.settings-main .switch-row.sub[aria-checked="true"]', 'Keep the screen on')],
    ['settings-screen-off', () => clickText('.settings-main .switch-row', 'Keep the Mac awake'), async () => !(await hasText('.settings-main .switch-row.sub', 'Keep the screen on'))],
    // U120: a setting not as Laki has it: a dot and Reset by it, and in the nav's Changed (n); Reset puts it back
    ['settings-changed', async () => {
      await link('laki://settings/layout?spot=Turn timers')()
      await waitFor(() => hasText('.settings-main .switch-row', 'Turn timers'), 'Layout')
      await clickText('.settings-main .switch-row', 'Turn timers')
      await waitFor(() => js<boolean>("!!document.querySelector('[aria-label=\"Changed. Reset Turn timers\"]')"), 'its Reset')
      await click('.settings-changed')()
    }, async () => (await hasText('.settings-nav > button', 'Turn timers')) && !(await hasText('.settings-nav > button', 'Achievements'))],
    ['settings-reset', async () => (await click('.settings-changed')(), await click('[aria-label="Changed. Reset Turn timers"]')()), async () => (await js<boolean>("!document.querySelector('[aria-label=\"Changed. Reset Turn timers\"]')")) && (await hasText('.settings-main .switch-row[aria-checked="false"]', 'Turn timers'))],
    ['settings-notify', link('laki://settings/general?spot=Quiet'), async () => (await hasText('.settings-nav > button.on', 'Notifications')) && (await js<number>("document.querySelectorAll('.nt-table tbody tr').length")) >= 6],
    // every section of Settings, its rows that fold open and the talk key's drawn: nothing past its card nor over the next
    // (sticks, below), at this width and in a narrow window with a wide font (Quiet's Start and Speak's Try ran past it)
    ['settings-fit', async () => {
      const was = (await rpc<View>('state')).settings
      const bad: string[] = []
      try {
        for (const [wd, font] of [[1440, was.uiFont ?? ''], [1000, 'Menlo']] as const) {
          await js("document.querySelector('.settings-page button[aria-label^=\"Close\"]')?.click()") // opened after: the page keeps the settings it opened with
          await waitFor(async () => !(await has('.settings-page')), 'Settings closed')
          await rpc('settingsSet', { talkOn: true, talkKey: '⌃⌥⇧⌘F19', uiFont: font, voice: { ...was.voice, engine: 'cloud' } }) // a key no one presses
          await size(wd, 900)
          await link('laki://settings')()
          await waitFor(() => has('.settings-nav > button.on'), 'Settings')
          const names = await js<string[]>("[...document.querySelectorAll('.settings-nav > button:not(.settings-changed, .settings-back)')].map(b => [...b.children].slice(1).map(x => x.textContent).join(''))")
          for (const [i, name] of names.entries()) {
            await js(`document.querySelectorAll('.settings-nav > button:not(.settings-changed, .settings-back)')[${i}]?.click()`)
            await nap(250)
            await js("document.querySelectorAll('.settings-main details').forEach(d => (d.open = true)); document.querySelectorAll('.settings-main [aria-expanded=\"false\"]:not([aria-haspopup])').forEach(b => b.click())")
            await nap(200)
            if (name.startsWith('Voice') && !(await hasText('.settings-main button', 'Try'))) bad.push(`${name}: the talk key's rows aren't drawn`)
            const past = await sticks()
            const wide = await js<number>("(m => (m ? m.scrollWidth - m.clientWidth : 0))(document.querySelector('.settings-main'))")
            bad.push(...past.map(p => `${name} at ${wd}: ${p}`), ...(wide > 1 ? [`${name} at ${wd}: ${wide}px wider than the window`] : []))
          }
        }
      } finally {
        await rpc('settingsSet', { talkOn: was.talkOn ?? false, talkKey: was.talkKey ?? '', uiFont: was.uiFont ?? '', voice: was.voice ?? {} })
        await size(1440, 900)
      }
      if (bad.length) throw new Error(bad.join('; '))
    }, '.settings-page'],
    // C68: a URL server's Bearer token, in dots; another's header with no value yet says so
    ['mcp-auth', async () => {
      const url = 'http://127.0.0.1:9/mcp'
      await link('laki://settings/notes')() // the list is read as its page opens
      await rpc('settingsSet', { mcp: [{ name: 'linear', url, headers: { Authorization: 'Bearer fake-bearer' } }, { name: 'sentry', url, headers: { 'X-API-Key': '' } }] })
      await link('laki://settings/presets?spot=MCP servers')()
      await waitFor(() => has('.mcp-server select[aria-label="Auth"]'), 'its Auth')
      await js("document.querySelector('.mcp-server').scrollIntoView({ block: 'center' })")
    }, async () => (await js<boolean>("(l => l[0].value === 'bearer' && l[1].value === 'headers')([...document.querySelectorAll('.mcp-server select[aria-label=\"Auth\"]')])")) && (await js<boolean>("(e => e.type === 'password')(document.querySelector('.mcp-server input[aria-label=\"Its token\"]'))")) && (await hasText('.mcp-server', "One with no value isn't sent"))],
    // its fields: a pasted Bearer goes once, a value keeps its space, a name HTTP refuses is said, and a URL being typed over keeps its token
    ['mcp-auth-typed', async () => {
      await typeIn('.mcp-server input[aria-label="Its token"]', 'Bearer fake-pasted')
      await typeIn('.mcp-server input[aria-label="Its value"]', 'Token fake key')
      await typeIn('.mcp-server input[aria-label="Command or URL"]', '')
      await typeIn('.mcp-server input[aria-label="Command or URL"]', 'http://127.0.0.1:9/new')
      await waitFor(async () => (await rpc<View>('state')).settings?.mcp?.[0]?.url?.endsWith('/new') === true, 'the new URL saved')
      await typeIn('.mcp-server input[aria-label="Header"]', 'X-API-Key:')
    }, async () => (await js<boolean>("(f => f('Its token') === 'fake-pasted' && f('Its value') === 'Token fake key')(l => document.querySelector(`.mcp-server input[aria-label=\"${l}\"]`).value)")) && !!(await rpc<View>('state')).settings?.mcp?.[0]?.headers?.Authorization && (await hasText('.mcp-server', "isn't saved"))],
    // Settings › Security: What's open drawn first, a profile that never asks in it (yolo, made for the shot, gone at
    // the next step) with its Change it
    ['settings-security', async () => (await rpc('presetSave', { name: 'yolo', add: true, set: { agent: 'claude', args: '--dangerously-skip-permissions' } }), await link('laki://settings/security')()), async () => (await hasText('.settings-nav > button.on', 'Security')) && (await hasText('.settings-main .open-row', 'Profile yolo'))],
    // U28: Quick add: three of Claude Code's ready-made profiles picked and added, then Undo; YOLO picked: its warning
    // (left unadded: board's link closes the page)
    ['quick-add', async () => {
      await link('laki://settings/presets')()
      await waitFor(() => has('.qa-head button'), 'Quick add')
      await click('.qa-head button')()
      await waitFor(() => has('.quick-add .qa-chip'), 'its chips')
      for (const c of ['Sonnet · medium · auto', 'Opus · high', 'Fable · medium']) await clickText('.quick-add .qa-chip', c)
    }, () => hasText('.quick-add .qa-foot .primary', 'Add 3 profiles')],
    ['quick-add-added', async () => {
      await click('.quick-add .qa-foot .primary')()
      const want = [{ name: 'sonnet-medium-auto', model: 'sonnet', effort: 'medium', perm: 'auto' }, { name: 'opus-high', model: 'opus', effort: 'high' }, { name: 'fable-medium', model: 'fable', effort: 'medium' }]
      await waitFor(async () => (v => want.every(w => v.presets.some(p => p.name === w.name && p.agent === 'claude' && p.model === w.model && p.effort === w.effort && p.perm === w.perm)))(await rpc<View>('state')), 'the three saved', 5000)
    }, '.toast-undo'],
    ['quick-add-undo', async () => {
      await click('.toast-undo')()
      await waitFor(async () => !(await rpc<View>('state')).presets.some(p => ['sonnet-medium-auto', 'opus-high', 'fable-medium'].includes(p.name)), 'the three gone', 5000)
    }, async () => !(await has('.quick-add'))],
    ['quick-add-keys', async () => {
      await js("(b => (b.focus(), b.click()))(document.querySelector('.qa-head button'))")
      await holdsKeys('.qa-head button', '.quick-add')
    }, async () => !(await has('.quick-add'))],
    ['quick-add-yolo', async () => (await click('.qa-head button')(), await waitFor(() => has('.quick-add .qa-chip'), 'its chips'), await clickText('.quick-add .qa-chip', 'YOLO')), '.quick-add .qa-warn'],
    // U27: each profile a closed row with badges (yolo's bypass marked); a click opens one; ⋯ Duplicate adds one under it;
    // Make default moves the mark (General › New workspaces says the same); Remove, then Undo, puts it back as it was
    ['profiles', async () => (await clickText('.quick-add .qa-foot button', 'Cancel'), await waitFor(async () => !(await has('.quick-add')), 'Quick add closed')), async () => (await js<number>(`(r => r.every(x => !x.classList.contains('open')) && r.some(x => x.querySelector('.pr-badge')) ? r.length : -1)([...document.querySelectorAll('.settings-main .preset')])`)) === (await rpc<View>('state')).presets.length && (await hasText('.settings-main .pr-badge[data-tone=bad]', 'bypass'))],
    ['profile-open', click('.settings-main .profile-row'), '.settings-main .preset.open input[aria-label="Profile name"]'],
    // U17: a profile's model is the one model picker (ModelPicker.tsx): Laki's menu, default, Refresh models, another by name
    ['profile-model', click('.settings-main .preset.open .model-pick'), async () => (await hasText('.menu-item', 'Refresh models')) && (await hasText('.menu-item', 'Another model by name')) && (await hasText('.menu-item', 'default'))],
    ['profile-model-shut', () => js("(b => b?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })))(document.querySelector('.menu-backdrop'))"), async () => !(await has('.menu'))],
    ['profile-dup', async () => {
      const first = (await rpc<View>('state')).presets.find(x => x.agent === 'claude')!.name
      await click('.settings-main .preset.open .preset-head > .ib')()
      await waitFor(() => item('Duplicate'), 'Duplicate')
      await item('Duplicate', true)
      await waitFor(async () => (l => l.findIndex(x => x.name === `${first}-2`) === l.findIndex(x => x.name === first) + 1)((await rpc<View>('state')).presets), 'the copy under it', 5000)
    }, async () => (await js<number>("document.querySelectorAll('.settings-main .preset.open').length")) === 2],
    ['profile-default', async () => {
      const dup = `${(await rpc<View>('state')).presets.find(x => x.agent === 'claude')!.name}-2`
      const more = `[...document.querySelectorAll('.settings-main .preset')].find(r => r.querySelector('input[aria-label="Profile name"]')?.value === ${q(dup)})?.querySelector('.preset-head > .ib')`
      await js(`${more}?.click()`)
      await waitFor(() => item('Make default'), 'Make default')
      await item('Make default', true)
      await waitFor(async () => (await rpc<View>('state')).settings.agent === dup, 'the default saved', 5000)
      await nap(600) // the window's view gets it a moment after the daemon (General's page starts from that view)
      await link('laki://settings/general')()
      await waitFor(() => has('select[aria-label="New workspaces start"]'), 'General')
    }, async () => (await js<string>(`document.querySelector('select[aria-label="New workspaces start"]').value`)) === `${(await rpc<View>('state')).presets.find(x => x.agent === 'claude')!.name}-2`],
    ['profile-remove', async () => {
      const dup = (await rpc<View>('state')).settings.agent!
      await link('laki://settings/presets')()
      await waitFor(() => hasText('.settings-main .pr-badge[data-tone=def]', 'default'), 'the default mark')
      await js(`[...document.querySelectorAll('.settings-main .preset')].find(r => r.querySelector('.pr-badge[data-tone=def]'))?.querySelector('.preset-head > .ib')?.click()`)
      await waitFor(() => item('Remove'), 'Remove')
      await item('Remove', true)
      await waitFor(async () => (v => !v.presets.some(x => x.name === dup) && !v.settings.agent)(await rpc<View>('state')), 'it gone, the default with it', 5000)
    }, '.toast-undo'],
    ['profile-undo', async () => {
      await click('.toast-undo')()
      await waitFor(async () => (v => !!v.settings.agent && (l => l.findIndex(x => x.name === v.settings.agent) === l.findIndex(x => x.agent === 'claude') + 1)(v.presets))(await rpc<View>('state')), 'it back at its place, the default', 5000)
    }, () => hasText('.settings-main .pr-badge[data-tone=def]', 'default')],
    // U26: the Artifacts strip with files of three kinds: a chip each with its count; Screenshots: only those cards
    ['art-chips', async () => {
      const part = (n: string) => `## ${n}\n\n${'Totals round to cents, each line on its own.\n\n'.repeat(14)}`
      const REVIEW = `# Review\n\n| a | b |\n|---|---|\n| ${'wide '.repeat(8)} | 2 |\n\n${part('Why')}### A smaller one\n\n${part('How')}${part('When')}` // art-sheet's headings
      await key('Escape')()
      const w = await named('fix-cart-total')
      if (!w.storage) throw new Error('fix-cart-total has no storage folder')
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
      for (const [f, body] of [['screenshots/home.png', png], ['screenshots/cart.png', png], ['reports/review.md', REVIEW], ['reports/charts.md', CHARTS], ['data/sales.csv', 'day,total\nmon,3\ntue,5\n']] as const) {
        mkdirSync(join(w.storage, f, '..'), { recursive: true })
        writeFileSync(join(w.storage, f), body)
      }
      await link(`laki://ws/${w.id}`)()
      await waitFor(() => hasText('button.port-main', 'Artifacts:'), "the status bar's Artifacts")
      await clickText('button.port-main', 'Artifacts:')
      await waitFor(() => has('.artifacts .art-chip'), 'the chips')
    }, async () => (c => c.Screenshots >= 2 && c.Reports >= 1 && c.Data >= 1)(await chips())],
    ['art-chip-pick', () => clickText('.artifacts .art-chip', 'Screenshots'), async () => (await js<number>("document.querySelectorAll('.artifacts .art-strip .art-card').length")) === (await chips()).Screenshots && (await hasText('.artifacts .art-dir', 'screenshots'))],
    // U190: two ⌘-clicked in Larger, Delete, Undo; one shown big deleted by ⌘⌫: the next in its place
    ['art-delete', async () => {
      const dir = (await named('fix-cart-total')).storage!
      const there = (n: string) => existsSync(join(dir, 'screenshots', n))
      const undo = async () => {
        await waitFor(() => js<boolean>("[...document.querySelectorAll('.toast')].some(t => /^Deleted/.test(t.innerText))"), 'said')
        await js("[...document.querySelectorAll('.toast')].filter(t => /^Deleted/.test(t.innerText)).at(-1).querySelector('.toast-undo').click()")
        await waitFor(async () => there('home.png') && there('cart.png'), 'both back')
      }
      await js("document.querySelector('.artifacts [aria-label^=\"Larger\"]').click()")
      await waitFor(() => js<boolean>("document.querySelectorAll('.art-gallery .art-gcard').length >= 2"), 'Larger')
      await js("[...document.querySelectorAll('.art-gallery .art-gcard')].filter(e => /\\b(home|cart)\\.png/.test(e.innerText)).forEach(e => e.dispatchEvent(new MouseEvent('click', { bubbles: true, metaKey: true })))")
      await waitFor(() => hasText('.art-picked', '2 picked'), 'both picked')
      await pic('art-picked')
      await clickText('.art-picked button', 'Delete')
      await waitFor(async () => !there('home.png') && !there('cart.png'), 'both gone')
      await undo()
      await waitFor(() => js<boolean>("[...document.querySelectorAll('.art-gallery .art-gcard')].some(e => /home\\.png/.test(e.innerText))"), 'its card back')
      await js("[...document.querySelectorAll('.art-gallery .art-gcard')].find(e => /\\b(home|cart)\\.png/.test(e.innerText)).click()")
      const title = () => js<string>("document.querySelector('.modal:has(.art-big)')?.innerText.split('\\n')[0] ?? ''")
      await waitFor(async () => /\.png/.test(await title()), 'one big')
      const was = await title()
      await js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', metaKey: true, bubbles: true }))")
      await waitFor(async () => there('home.png') !== there('cart.png'), 'it alone gone')
      await waitFor(async () => (t => !!t && t.split(' · ')[0] !== was.split(' · ')[0])(await title()), 'the next one big')
      await undo()
      await key('Escape')()
      await waitFor(async () => !(await has('.art-big')), 'the big view closed')
      if (await has('.art-gallery')) await key('Escape')()
    }, async () => !(await has('.modal'))],
    ['art-chip-data', async () => (await clickText('.artifacts .art-chip', 'Data'), await waitFor(() => has('.artifacts .art-data th'), 'the table')), () => hasText('.artifacts .art-rows', '2 rows')],
    // E23: a ```mermaid block drawn, not only read: its picture decodes, in the dark theme and the light one; one mermaid
    // can't read keeps its code, with why
    ['mermaid-dark', async () => {
      themeWas = (await rpc<View>('state')).settings
      await rpc('settingsSet', { theme: 'laki', themeAuto: false })
      await clickText('.artifacts .art-chip', 'Reports')
      await waitFor(() => hasText('.artifacts .art-card', 'charts'), "charts.md's card")
      await clickText('.artifacts .art-card', 'charts')
    }, () => charts('dark')],
    ['mermaid-light', () => rpc('settingsSet', { theme: 'laki-light', themeAuto: false }), () => charts('light')],
    ['mermaid-off', async () => (await rpc('settingsSet', { theme: themeWas?.theme ?? null, themeAuto: themeWas?.themeAuto ?? null }), await key('Escape')()), async () => (await has('.artifacts .art-chip')) && !(await has('.modal'))],
    // E26: a PDF's notes (#5): a box dragged on its page, a note typed, ready to send; not sent
    ['pdf-mark', pdfMark, async () => (await has('.pdf-page .pdf-mark.draft')) && (await js<boolean>("[...document.querySelectorAll('.modal .buttons button.primary')].some(b => !b.disabled && b.textContent.trim() === 'Send 1 note')"))],
    // U96: Esc leaves the note's field with its words kept; then b, t and + are the view's keys
    ['pdf-keys', async () => {
      await pdfKey('Escape', '.pdf .art-draft input')
      await pdfKey('+'), await pdfKey('t')
    }, () => js<boolean>("document.querySelector('.pdf .art-draft input')?.value === 'Add the Q4 total' && document.activeElement?.matches('.pdf') && !!document.querySelector('.modal') && document.querySelector('.pdf-mode button.on')?.textContent.trim() === 'Text' && document.querySelector('.pdf-bar .mono').textContent.trim() === '125%'")],
    // Esc not right after that one leaves the words be; added with Enter, the keys go on (nothing to click first); its
    // number leads back to its place, from the other page
    ['pdf-goto', async () => {
      await js("document.querySelector('.pdf').addEventListener('keydown', e => e.key === 'Escape' && e.stopPropagation(), { once: true })") // not the big view's this time
      await pdfKey('Escape')
      await pdfKey('0')
      if (!(await js<boolean>("document.querySelector('.pdf .art-draft input')?.value === 'Add the Q4 total'"))) throw new Error('one Esc outside the field took the words')
      await pdfKey('Enter', '.pdf .art-draft input')
      await waitFor(() => js<boolean>("!!document.querySelector('.pdf .art-note .pdf-goto') && document.activeElement?.matches('.pdf')"), 'the note added, the focus on the PDF')
      await js("document.querySelector('.pdf-scroll').scrollTo(0, 1e6)")
      await waitFor(() => hasText('.pdf-bar', 'page 2 / 2'), 'the second page')
      await click('.pdf .art-note .pdf-goto')()
    }, () => js<boolean>("(() => { const m = document.querySelector('.pdf-mark.lit')?.getBoundingClientRect(), s = document.querySelector('.pdf-scroll').getBoundingClientRect(); return !!m && m.top >= s.top && m.bottom <= s.bottom })()")],
    // U151: the view fills its window, its pages beside it; 9: a whole page in view; G, a page typed past the end: the last
    ['pdf-pages', async () => {
      await pdfKey('9')
      await waitFor(() => js<boolean>("(() => { const s = document.querySelector('.pdf-scroll').getBoundingClientRect(), p = document.querySelector('.pdf-page').getBoundingClientRect(), m = document.querySelector('.art-big').getBoundingClientRect(); return p.height <= s.height && p.height > s.height * 0.85 && (d => Math.abs(d.bottom - m.bottom) < 4 && Math.abs(d.top - m.top) < 4)(document.querySelector('.pdf').getBoundingClientRect()) && (b => b.scrollHeight <= b.clientHeight + 1)(document.querySelector('.art-big')) })()"), 'a whole page, the view as tall as its window')
      if (!(await js<boolean>("document.querySelectorAll('.pdf-thumbs button').length === 2 && document.querySelector('.pdf-thumbs [data-page=\"1\"] .art-n')?.textContent === '1'"))) throw new Error('no two pages beside it, the first with its note')
      await pdfKey('g')
      await waitFor(() => has('.pdf-page-no'), 'the field')
      await typeIn('.pdf-page-no', '40')
      await pdfKey('Enter', '.pdf-page-no')
    }, async () => (await hasText('.pdf-bar', 'page 2 / 2')) && (await has('.pdf-thumbs [data-page="2"][aria-current="page"]')) && !(await has('.pdf-page-no'))],
    ['pdf-off', async () => (await pdfKey('0'), await js("document.querySelector('.pdf-scroll').scrollTo(0, 0)"), await nap(100), await click('.pdf .art-note button[aria-label="Take it out"]')(), await key('Escape')()), async () => !(await has('.modal'))],
    // C24, E29: a Word document's text: its heading, its items, its table
    ['art-doc', () => report('plan.docx'), async () => (await hasText('.modal .doc-text h1', 'Q4 plan')) && (await js<boolean>("document.querySelectorAll('.modal .doc-text ul li').length === 2 && document.querySelectorAll('.modal .doc-text table th').length === 2 && document.querySelectorAll('.modal .doc-text table td').length === 2"))],
    // U134: words of it selected, Comment, a note: its words lit with a number, Send ready, not sent; Esc keeps what's typed
    ['art-doc-note', async () => {
      await js("(() => { const p = document.querySelector('.modal .doc-text li'); getSelection().selectAllChildren(p); const b = p.getBoundingClientRect(); p.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: b.left + 60, clientY: b.bottom })) })()")
      await waitFor(() => has('.text-notes-pill button'), 'the Comment button')
      await click('.text-notes-pill button')()
      await waitFor(() => has('.modal .art-draft input'), 'its field')
      await js("(e => { e.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, 'Say by when'); e.dispatchEvent(new Event('input', { bubbles: true })) })(document.querySelector('.modal .art-draft input'))")
      await nap(60)
      await js("document.querySelector('.modal .art-draft input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))")
    }, async () => (await hasText('.modal .art-draft button', 'Say by when')) && (await has('.modal .text-notes-over .art-n')) && (await js<boolean>("CSS.highlights.get('laki-notes')?.size === 1 && [...document.querySelectorAll('.modal .buttons button.primary')].some(b => !b.disabled && b.textContent.trim() === 'Send to the agent (1)')"))],
    ['art-doc-off', key('Escape'), async () => !(await has('.modal'))],
    // V95: a Markdown report as a centered page, its headings beside it, the one clicked marked; no Outline button then
    ['art-sheet', async () => {
      await report('review.md') // art-chips' own
      await waitFor(() => js<boolean>("document.querySelectorAll('.doc-toc button').length === 5 && document.querySelector('.doc-toc [aria-current]')?.textContent === 'Review'"), 'its headings beside it')
      const b = await js<{ w: number; left: number; right: number; toc: number; out: boolean }>("(r => { const m = document.querySelector('.art-big').getBoundingClientRect(), t = document.querySelector('.doc-toc').getBoundingClientRect(); return { w: r.width, left: r.left - m.left, right: m.right - r.right, toc: r.left - t.right, out: [...document.querySelectorAll('.modal .doc-outline')].some(x => x.offsetParent) } })(document.querySelector('.doc-sheet').getBoundingClientRect())")
      if (b.w > 761 || b.toc < 0 || b.toc > 40 || b.out) throw new Error(JSON.stringify(b))
      await clickText('.doc-toc button', 'When')
    }, () => js<boolean>("document.querySelector('.doc-toc [aria-current]')?.textContent === 'When' && document.querySelector('.art-big').scrollWidth <= document.querySelector('.art-big').clientWidth + 1")],
    ['art-sheet-off', key('Escape'), async () => !(await has('.modal'))],
    // U152: a page from the strip has the viewer's tools: 3 is a phone's width; written again, Reload says so and it stays
    ['art-page', async () => {
      const c = await named('fix-cart-total')
      const f = join(c.storage!, 'reports/tools.html')
      writeFileSync(f, '<h1>One</h1>'), utimesSync(f, Date.now() / 1000 - 10, Date.now() / 1000 - 10) // the next one is newer, whatever second it lands in
      artNew = false
      try {
        await report('tools.html')
        await waitFor(() => has('.modal .art-foot .seg'), 'its sizes')
        await key('3')()
        await waitFor(() => js<boolean>("document.querySelector('.modal .art-frame').getBoundingClientRect().width <= 390"), 'a phone wide')
        // E144: what the modal's own frame shows (not its card's still one), and whether it's the element kept before
        const shown = async () => {
          const text = await w.webContents.mainFrame.framesInSubtree.find(x => x.url.includes('/tools.html') && !x.url.includes('still=1'))?.executeJavaScript('document.body.innerText').catch(() => undefined) as string | undefined
          return js<boolean | undefined>("(e => e ? e === window.lakiArt : undefined)(document.querySelector('.modal .art-frame'))").then(same => (same === undefined || text === undefined ? undefined : { same, text }))
        }
        await waitFor(async () => (await shown())?.text.includes('One') ?? false, 'the first version')
        await js("window.lakiArt = document.querySelector('.modal .art-frame'); 0")
        writeFileSync(f, '<h1>Two, longer</h1>')
        await waitFor(() => has('.modal .art-newer'), 'a newer version, said', 15000)
        if (!(await js<boolean>("window.lakiArt === document.querySelector('.modal .art-frame')"))) throw new Error('it loaded again by itself')
        await click('.modal .art-newer')()
        await waitFor(async () => frameNew(await shown(), 'Two'), 'another frame, with the new version')
        artNew = !(await has('.modal .art-newer'))
      } finally {
        rmSync(f, { force: true })
        await js('delete window.lakiArt')
      }
    }, async () => artNew],
    // R158: its card's own live page is a picture 3 s after it loaded (no animation, frame or timer goes on)
    ['art-still', async () => {
      await key('Escape')()
      const c = await named('fix-cart-total')
      const f = join(c.storage!, 'reports/moving.html')
      writeFileSync(f, '<style>@keyframes a { to { rotate: 1turn } } h1 { animation: a 1s linear infinite }</style><h1>Moving</h1><script>let n = 0; (function go() { n++; requestAnimationFrame(go) })(); setInterval(() => n++, 5)</script>')
      await js("document.querySelector('.artifacts .art-head > .ib:last-of-type')?.click()") // opened again: its list read anew
      await waitFor(async () => !(await has('.artifacts')), 'the strip closed')
      await clickText('button.port-main', 'Artifacts:')
      const frame = () => w.webContents.mainFrame.framesInSubtree.find(x => x.url.includes('/moving.html') && x.url.includes('still=1'))
      await waitFor(async () => !!frame(), 'its card, live', 15000)
      const n = () => frame()!.executeJavaScript('n') as Promise<number>
      const [a, b] = [await n(), (await nap(300), await n())]
      if (b <= a) throw new Error('it never moved')
      await waitFor(async () => (x => nap(400).then(async () => (await n()) === x))(await n()), 'still', 8000)
      if (await frame()!.executeJavaScript("document.getAnimations().some(a => a.playState === 'running')")) throw new Error('an animation goes on')
      rmSync(f, { force: true })
    }, '.artifacts'],
    ['art-page-off', key('Escape'), async () => !(await has('.modal'))],
    ['art-close', async () => (await clickText('.artifacts .art-chip', 'All'), await js("document.querySelector('.artifacts .art-head > .ib:last-of-type')?.click()")), async () => !(await has('.artifacts'))],
    // U112: a .docx of the worktree beside the tabs: Open (its app), no Open in editor
    ['pv-doc', async () => {
      const c = await named('fix-cart-total')
      writeFileSync(join(c.path, 'plan.docx'), readFileSync(join(c.storage!, 'reports/plan.docx')))
      await link(`laki://ws/${c.id}/file?path=plan.docx`)()
    }, async () => (await hasText('.preview .doc-text h1', 'Q4 plan')) && (await js<boolean>("(l => l.includes('Open') && !l.includes('Open in editor'))([...document.querySelectorAll('.preview .pv-head button')].map(b => b.textContent.trim()))"))],
    ['pv-doc-off', async () => (await click('.preview .pv-head [aria-label^="Close"]')(), rmSync(join((await named('fix-cart-total')).path, 'plan.docx'), { force: true })), async () => !(await has('.preview .doc-text'))],
    // U25: a spec by its laki://specs link; @ in it lists the workspaces, a pick leaves @name linked (a chip), README.md
    // the link
    ['spec-mention', async () => {
      specsWas = (await rpc<View>('state')).settings.specs
      if (specsWas === false) (await rpc('settingsSet', { specs: true }), await nap(600)) // the window's view lags the daemon: the link before it says Specs are off
      const project = (await rpc<View>('state')).projects.find(p => !p.kind)!.id
      mention = { project, slug: (await rpc<{ slug: string }>('planNew', { project, kind: 'spec', title: 'Mention test', text: 'Start here.' })).slug }
      await link(`laki://specs/${project}/spec/${mention.slug}`)()
      await waitFor(() => has('.editor-wrap .bn-editor'), 'the editor')
      await js("(e => { e.focus(); const s = getSelection(); s.selectAllChildren(e); s.collapseToEnd() })(document.querySelector('.editor-wrap .bn-editor'))")
      for (const c of ' @fix') (w.webContents.sendInputEvent({ type: 'char', keyCode: c }), await nap(30))
      await waitFor(() => hasText('.bn-suggestion-menu-item', 'fix-cart-total'), 'the @ menu')
      for (const type of ['keyDown', 'char', 'keyUp'] as const) w.webContents.sendInputEvent({ type, keyCode: 'Return' })
    }, () => hasText(".editor-wrap a[href^='laki://ws/']", '@fix-cart-total')],
    ['spec-mention-saved', null, async () => /\[@fix-cart-total\]\(laki:\/\/ws\/[^)]+\)/.test((await rpc<{ markdown: string }>('planGet', { project: mention.project, kind: 'spec', slug: mention.slug })).markdown)],
    ['spec-find', async () => {
      const md = async () => (await rpc<{ markdown: string }>('planGet', { project: mention.project, kind: 'spec', slug: mention.slug })).markdown
      const was = await md()
      await findOn('this spec', 'start here')
      if ((await md()) !== was) throw new Error('the search wrote the spec')
    }, '.editor-wrap .bn-editor'],
    // F69: a brainstorm's Turn into a Spec: the new spec opens in its place, Start on it
    ['spec-promote', async () => {
      const b = await rpc<{ slug: string }>('planNew', { project: mention.project, kind: 'brainstorm', title: 'Turned idea', text: 'Why not.' })
      await link(`laki://specs/${mention.project}/brainstorm/${b.slug}`)()
      await waitFor(() => hasText('.plan-actions button', 'Turn into a Spec'), 'its button')
      await clickText('.plan-actions button', 'Turn into a Spec')
    }, async () => (await hasText('.plan-actions button.primary', 'Start')) && (await hasText('.editor-wrap .bn-editor', 'Source'))],
    // F70: files beside it: a .json as a tree, a .csv as a table
    ['spec-files', async () => {
      const at = { project: mention.project, kind: 'spec' as const, slug: 'turned-idea' }
      await rpc('planWrite', { ...at, path: 'prices.json', text: '{"plan":"pro","usd":12,"seats":[1,5,20]}' })
      await rpc('planWrite', { ...at, path: 'prices.csv', text: 'plan,usd\npro,12\nteam,40\n' })
      await link(`laki://specs/${at.project}/spec/${mention.slug}`)()
      await waitFor(async () => !(await hasText('.plan-title + *, .editor-wrap', 'Source')), 'the other spec')
      await link(`laki://specs/${at.project}/spec/${at.slug}`)()
      await waitFor(() => has('.out-json .jv'), 'the tree')
      await js("document.querySelector('.plan-out').scrollIntoView()")
    }, () => hasText('.out-csv td', 'team')],
    // U308: a video put in a spec is a row with its name and size; a click opens it over the page
    ['spec-attach', async () => {
      const at = { project: mention.project, kind: 'spec' as const, slug: (await rpc<{ slug: string }>('planNew', { project: mention.project, kind: 'spec', title: 'With a clip', text: 'See it.' })).slug }
      const { path } = await rpc<{ path: string }>('planUpload', { ...at, name: 'clip.mp4', data: Buffer.from('not really one').toString('base64') })
      await rpc('planSave', { ...at, blocks: [{ type: 'paragraph', content: 'See it.' }, { type: 'video', props: { url: path, name: 'clip.mp4' } }], markdown: `See it.\n\n[clip.mp4](${path})\n` })
      await link(`laki://specs/${at.project}/spec/${at.slug}`)()
      const row = ".bn-block-content[data-content-type='video'][data-url^='files/']"
      await waitFor(() => has(row), 'its row')
      const said = await js<string>(`(e => getComputedStyle(e, '::before').content + getComputedStyle(e, '::after').content)(document.querySelector("${row}"))`)
      if (!/clip\.mp4.*14 B · Open/.test(said)) throw new Error(`its row says ${said}`)
      if (await js<boolean>(`parseFloat(getComputedStyle(document.querySelector("${row}"), '::before').height) < 8`)) throw new Error('its name has no height')
      await click(row)()
      await waitFor(() => has('.modal .plan-shown video'), 'its viewer')
      await key('Escape')()
    }, async () => !(await has('.modal .plan-shown')) && (await has('.editor-wrap .bn-editor'))],
    ['spec-mention-off', async () => (await key('Escape')(), specsWas === false && (await rpc('settingsSet', { specs: false }))), async () => (await rpc<View>('state')).settings.specs === specsWas],
    ['board', async () => (await rpc('presetSave', { name: 'yolo', rm: true }).catch(() => {}), await rpc<View>('state').then(v => (v.settings.agent ? rpc('presetSave', { name: v.settings.agent, rm: true }) : undefined)).catch(() => {}), await link('laki://board')()), '.board'],
    // U159: the Board's words are there as you come back, its place too by Back; Bird view has the same filter, its counts with it
    ['board-kept', async () => {
      await typeIn('.board-q', 'cart')
      await waitFor(() => js<boolean>("(l => l.length > 0 && l.every(c => /cart/i.test(c.textContent)))([...document.querySelectorAll('.board .board-card:not(.board-todo)')])"), 'the Board filtered')
      await link('laki://usage')()
      await waitFor(async () => !(await has('.board')), 'another page')
      await js("window.dispatchEvent(new KeyboardEvent('keydown', { key: '[', metaKey: true, bubbles: true, cancelable: true }))")
      await waitFor(() => has('.board'), 'back')
      if (!(await js<boolean>("document.querySelector('.board-q').value === 'cart'"))) throw new Error('its words went')
      await typeIn('.board-q', '')
    }, '.board'],
    ['bird', async () => {
      if (!(await has('[aria-label^="Bird view"]'))) await click('[data-rail="projects"]')() // the sidebar's head has its eye
      await waitFor(() => has('[aria-label^="Bird view"]'), 'its eye')
      await click('[aria-label^="Bird view"]')()
      await waitFor(() => has('.bird-ws'), 'its sessions')
      const n = await js<number>("document.querySelectorAll('.bird-card').length")
      await typeIn('.board-q', 'cart')
      await waitFor(() => js<boolean>(`(c => c > 0 && c < ${n} && document.querySelector('.bird-show button').textContent.trim() === 'All ' + c)(document.querySelectorAll('.bird-card').length)`), 'fewer, its count with them')
      await pic('bird-filter')
      await typeIn('.board-q', 'no such words')
      await waitFor(() => hasText('.board-none', 'No matches for “no such words”'), 'none')
      await clickText('.board-none button', 'Clear filter')
    }, () => js<boolean>("document.querySelector('.board-q').value === '' && !!document.querySelector('.bird-ws')")],
    ['bird-off', link('laki://board'), '.board'],
    // U181: ⌘F puts the caret in the page's filter; Esc in it, empty, gives the keys back to the page
    ['board-find', key('f', true), () => js<boolean>("document.activeElement?.className === 'board-q'")],
    ['board-find-esc', () => js("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))"), async () => (await has('.board-q')) && !(await js<boolean>("document.activeElement?.className === 'board-q'"))],
    // behind a rail page the sidebar is hidden but keeps its box (its scroll with it), the main area over it; down to the
    // window's foot as the page (Frosted: it starts under the title row, the page in it)
    ['board-sidebar', null, () => js<boolean>(`(([s, m]) => getComputedStyle(s).visibility === 'hidden' && s.getBoundingClientRect().width > 0 && s.getBoundingClientRect().height > innerHeight / 2 && Math.abs(s.getBoundingClientRect().bottom - m.getBoundingClientRect().bottom) < 2 && m.getBoundingClientRect().left < s.getBoundingClientRect().right)([document.querySelector('.sidebar'), document.querySelector('.main')])`)],
    // U186: a Backlog to-do edited in place; one changed elsewhere meanwhile shows both
    ['board-todo-edit', async () => {
      const p = (await rpc<View>('state')).projects.find(x => x.name === 'shop')!
      const t = await rpc<{ id: string }>('todoAdd', { project: p.id, text: 'Fix teh total' })
      await waitFor(() => hasText('.board-card.todo .board-text', 'Fix teh total'), 'its card')
      await js("[...document.querySelectorAll('.board-card.todo .board-text')].find(x => x.textContent === 'Fix teh total').click()")
      await waitFor(() => has('.board-card.editing textarea'), 'its box')
      const put = (text: string) => js(`(b => (Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(b, ${JSON.stringify(text)}), b.dispatchEvent(new Event('input', { bubbles: true }))))(document.querySelector('.board-card.editing textarea'))`)
      await put('Fix the total')
      // a press on ＋ leaves the box its focus: else it closes before the file picker opens
      if (await js<boolean>("document.querySelector('.board-card.editing .prompt-tools label').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))")) throw new Error('a press on ＋ takes the focus out of the box')
      await rpc('todoSet', { id: t.id, text: 'Fix teh total, and tax' })
      await waitFor(() => hasText('.board-newer', 'and tax'), 'the newer one')
      await pic('board-todo-edit')
      await clickText('.board-newer button', 'Save mine over it')
      await waitFor(async () => !(await has('.board-card.editing')), 'saved')
      const now = (await rpc<View>('state')).todos!.find(x => x.id === t.id)
      if (now?.text !== 'Fix the total') throw new Error(`it is ${now?.text}`)
      await rpc('todoRm', { id: t.id })
    }, async () => !(await hasText('.board-card.todo .board-text', 'Fix the total'))],
    // Watch: the whole window, a tile per workspace at work (the demo's asks first, each read out by its label); Esc leaves
    ['watch', link('laki://watch'), async () => (await js<boolean>("(t => !!t && t.dataset.state === 'asking' && /, asking: /.test(t.getAttribute('aria-label')))(document.querySelector('.watch-tile'))")) && (await js<boolean>("(r => r.width === innerWidth && r.height === innerHeight)(document.querySelector('.watch').getBoundingClientRect())"))],
    ['watch-esc', key('Escape'), async () => !(await has('.watch'))],
    // R174: an agent's ask is told once, though the view comes again and again after it
    ['ask-told', async () => {
      await key('Escape')()
      const [d, co] = [await named('dark-mode'), await named('fix-cart-total')]
      await click(row(d.id))()
      await waitFor(() => has(`.ws.sel${row(d.id)}`), 'another workspace shown')
      const t = (await rpc<View>('state')).tabs.find(x => x.workspace === co.id && x.kind === 'agent')!
      const got: string[] = []
      const on = (_e: unknown, title: string, body: string, to: string) => to === t.id && got.push(`${title}: ${body}`)
      ipcMain.on('notify', on)
      try {
        await rpc('hook', { tab: t.id, state: 'waiting', payload: { hook_event_name: 'Notification', message: 'Claude needs your permission' } })
        await waitFor(async () => got.length > 0, 'its notification')
        for (const color of ['red', undefined]) await rpc('wsSet', { id: d.id, color: color ?? '' }), await nap(500) // new views
        if (got.length !== 1) throw new Error(`told ${got.length} times: ${got.join(' | ')}`)
      } finally {
        ipcMain.off('notify', on)
        await rpc('hook', { tab: t.id, state: 'done', payload: { hook_event_name: 'Stop', last_assistant_message: 'ok' } })
      }
    }, async () => true],
    // V102: a project's page: its head is lit, the workspace under it an edge; Help: Projects not lit on the rail, nothing picked
    ['side-page', async () => {
      await key('Escape')()
      const d = await named('dark-mode')
      await click(row(d.id))()
      await waitFor(() => has(`.ws.sel${row(d.id)}`), 'its row picked')
      await js("[...document.querySelectorAll('.project-head[aria-label=\"shop\"] .project-name')][0].click()")
      await waitFor(() => has('.project-head.sel[aria-current="page"]'), "the project's head lit")
      if (await has('.ws.sel') || !(await has(`.ws[data-behind]${row(d.id)}[aria-selected="false"]`))) throw new Error('the workspace under it still picked')
    }, '.rail .rail-kind.on[aria-label^="Projects"]'],
    ['side-page-help', async () => {
      const d = await named('dark-mode')
      await click(row(d.id))()
      await waitFor(() => has(`.ws.sel${row(d.id)}`), 'its row picked again')
      await link('laki://help')()
      await waitFor(async () => !(await has('.rail .rail-kind.on[aria-label^="Projects"]')), 'Projects not lit over Help')
    }, async () => !(await has('.project-head.sel')) && !(await has('.ws.sel'))],
    ['side-page-off', key('Escape'), async () => has('.ws.sel')],
    // its content starts under its title, whatever its length (the scroll edge's own margins once pushed it down the page)
    ['schedule', link('laki://schedules'), async () => (await has('.sched-empty, .sched-row, .ghosts')) && (await js<boolean>("(e => !e || e.getBoundingClientRect().top < 220)(document.querySelector('.page-body > .schedules'))"))],
    // a page's title large, then small in its glass head once scrolled past 40px (ui.tsx usePageTitle): room to scroll
    // under it (the demo's few tasks fit), then 200px down: the frame's data-scrolled and the small title shown, in any
    // design (test:sheet's page of that name, each look's)
    ['schedule-scrolled', () => js("(b => b && (b.style.paddingBottom = '100vh', b.scrollTop = 200))(document.querySelector('.settings-page > .page-body'))"), () => js<boolean>("(p => !!p?.hasAttribute('data-scrolled') && getComputedStyle(p.querySelector('.settings-head > .page-title-s')).opacity === '1')(document.querySelector('.settings-page'))")],
    // the motion itself where the head is glass (Soft): at the top the large title and no small one, then the swap; the
    // design that was set put back after
    ['schedule-title', async () => {
      designWas = (await rpc<View>('state')).settings.design ?? 'classic'
      await js("document.querySelector('.settings-page > .page-body')?.scrollTo(0, 0)")
      await rpc('settingsSet', { design: 'soft' })
      await waitFor(() => js<boolean>("(t => !!t && getComputedStyle(t).display === 'block' && getComputedStyle(t).opacity === '1' && getComputedStyle(document.querySelector('.settings-head > .page-title-s')).opacity === '0')(document.querySelector('.page-title-l'))"), 'its large title, the small one hidden')
      await js("document.querySelector('.settings-page > .page-body')?.scrollTo(0, 200)")
    }, () => js<boolean>("(p => !!p?.hasAttribute('data-scrolled') && getComputedStyle(p.querySelector('.settings-head > .page-title-s')).opacity === '1' && getComputedStyle(p.querySelector('.page-title-l')).opacity === '0')(document.querySelector('.settings-page'))")],
    ['schedule-title-off', () => rpc('settingsSet', { design: designWas }), async () => (await rpc<View>('state')).settings.design === designWas],
    // C26, E29: a task whose last run failed (a branch that's gone): Needs retry, first on the page, its Retry
    ['sched-retry', async () => {
      const v = await rpc<View>('state')
      const id = v.schedules?.find(s => s.name === 'Backport fixes')?.id ?? (await rpc<{ id: string }>('scheduleSet', { project: (await named('fix-cart-total')).project, preset: 'claude', ws: 'new', base: 'release/gone', prompt: 'Backport the fixes', when: 'fridays at 5pm', name: 'Backport fixes' })).id
      if (!v.runs?.some(r => r.schedule === id)) await rpc('scheduleRun', { id })
      await link('laki://schedules')()
      await waitFor(() => hasText('.sched-retry', 'Backport fixes'), 'its row')
    }, async () => (await hasText('.sched-retry', 'Needs retry')) && (await hasText('.sched-retry button', 'Retry'))],
    // V101: its row says its last run failed; a click: the log of it alone, and back
    ['sched-last', async () => {
      await waitFor(() => hasText('.sched-row .sched-last.failed', 'failed'), 'its last run on its row')
      await click('.sched-row .sched-last.failed')()
      await waitFor(() => hasText('.sched-of', 'Backport fixes'), 'the log of it alone')
      if (!(await js<boolean>("[...document.querySelectorAll('.sched-list:not(.sched-retry) > .sched-run b')].every(b => b.textContent.includes('Backport fixes'))"))) throw new Error("another task's run in it")
      if (await has('.sched-form')) throw new Error('its form opened')
      await click('.sched-of')()
    }, async () => !(await has('.sched-of'))],
    // C25: its spend limit, from the time limit's menu; saved
    ['sched-spend', async () => {
      await js("[...document.querySelectorAll('.sched-row .sched-main')].find(b => b.textContent.includes('Backport fixes'))?.click()")
      await waitFor(() => has('.sched-form'), 'its form')
      await js("[...document.querySelectorAll('.sched-form .nw-chip')].find(b => /time limit|stops after/.test(b.textContent))?.click()")
      await waitFor(() => item('An amount…', true), 'An amount…')
      await waitFor(() => has('.ask-box input'), 'its dialog')
      await typeIn('.ask-box input', '2')
      await click('.ask-box button.primary')()
      await waitFor(() => hasText('.sched-form .nw-chip-text', '$2'), 'the limit on the form')
      await clickText('.sched-form button.primary', 'Save')
    }, async () => (await rpc<View>('state')).schedules?.find(s => s.name === 'Backport fixes')?.maxUsd === 2],
    ['sched-dismiss', async () => (await link('laki://schedules')(), await waitFor(() => hasText('.sched-retry', 'Backport fixes'), 'its row'), await click('.sched-retry [aria-label^="Dismiss"]')()), async () => !(await hasText('.sched-retry', 'Backport fixes'))],
    ['sched-retry-off', async () => rpc('scheduleRm', { id: (await rpc<View>('state')).schedules!.find(s => s.name === 'Backport fixes')!.id }), async () => !(await has('.sched-retry'))],
    // the Calendar (⌘K's item; the rail's More): this week with a reminder in it (made once, 10 minutes ahead)
    ['calendar', async () => {
      await key('Escape')()
      calWas = (await rpc<View>('state')).settings.calendar
      if (calWas === false) await rpc('settingsSet', { calendar: true }) // a new install's Labs page: on for its picture
      if (!(await rpc<View>('state')).reminders?.some(r => !r.fired)) await rpc('reminderAdd', { at: Date.now() + 10 * 60_000, text: 'Check the release build' })
      await key('k', true)()
      await waitFor(() => has('.palette-input'), 'the palette')
      await typeIn('.palette-input', 'Calendar')
      await waitFor(() => hasText('.palette-item', 'Calendar'), 'Calendar in ⌘K')
      await clickText('.palette-item', 'Calendar')
    }, '.cal-main'],
    // F300: New ▾ › Install…: a bundle's path, its page opens off, and the sheet says where it's from and what it runs; Turn on
    ['ext-install', async () => {
      const d = join(dataDir(), 'smoke-bundle')
      mkdirSync(d, { recursive: true })
      writeFileSync(join(d, 'widget.json'), JSON.stringify({ name: 'Smoke triage', fetch: 'echo "{\\"n\\": 3}"', ui: { type: 'stat', value: '{{n}}' }, sample: { n: 1 } }))
      spawnSync('tar', ['-czf', join(dataDir(), 'triage.laki-ext.tgz'), '-C', d, 'widget.json'])
      await link('laki://settings/widgets')()
      await waitFor(() => hasText('.settings-main button', 'New ▾'), 'its New ▾')
      await clickText('.settings-main button', 'New ▾')
      await waitFor(() => hasText('.menu-item', 'Install…'), 'Install…')
      await clickText('.menu-item', 'Install…')
      await waitFor(() => has('.ask-box input'), 'where from')
      await typeIn('.ask-box input', join(dataDir(), 'triage.laki-ext.tgz'))
      await clickText('.ask-box button', 'Install')
      await waitFor(() => hasText('.ask-box', 'Turn on Smoke triage?'), 'what it runs', 20_000)
    }, async () => (await hasText('.ask-box', "Installed from triage.laki-ext.tgz: someone else's code")) && (await hasText('.ask-box', 'It runs this')) && !(await rpc<View>('state')).widgets?.find(x => x.id === 'triage')?.on],
    ['ext-installed', async () => (await clickText('.ask-box button', 'Turn on'), await waitFor(async () => !!(await rpc<View>('state')).widgets?.find(x => x.id === 'triage')?.on, 'on'), await waitFor(() => hasText('.ext button', 'Manage').then(async x => x || (await hasText('button', 'Manage'))), 'its page'), await clickText('button', 'Manage'), await waitFor(() => has('.menu-item'), 'its menu')), async () => (await hasText('.menu-item', 'Export bundle…')) && !(await hasText('.menu-item', 'Check for update'))],
    // F302: its card's Sandbox is on, as it's someone else's; off is asked first
    ['ext-sandbox', async () => {
      if (await has('.menu-item')) await key('Escape')()
      await waitFor(() => hasText('.ext .switch-row', 'Sandbox'), 'its Sandbox')
      await js("(e => (e.scrollIntoView({ block: 'center' }), e.click()))([...document.querySelectorAll('.ext .switch-row')].find(e => e.textContent.includes('Sandbox')))")
      await waitFor(() => has('.ask-box'), 'asked first')
    }, async () => (await hasText('.ask-box', 'with no sandbox?')) && (await rpc<View>('state')).widgets?.find(x => x.id === 'triage')?.sandbox === true],
    // F301: its Data tab's URL with a method, headers and a path; a token written out is refused, in words
    ['ext-url', async () => {
      if (await has('.ask-box')) await clickText('.ask-box button', 'Cancel')
      await clickText('.ext [role="tab"]', 'Data')
      await rpc('widgetSet', { id: 'triage', source: { kind: 'url', url: 'http://127.0.0.1:9/none.json' } })
      await waitFor(() => has('.wc-src details summary'), 'its request')
      await js("document.querySelector('.wc-src details').open = true")
      await js("(s => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, 'POST'); s.dispatchEvent(new Event('change', { bubbles: true })) })(document.querySelector('.wc-src select[aria-label=\"Method\"]'))")
      await waitFor(() => has('.wc-src textarea[name="body"]'), 'its body')
      await js("(h => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(h, 'Authorization: Bearer fake-token'); h.dispatchEvent(new Event('input', { bubbles: true })) })(document.querySelector('.wc-src textarea[name=\"headers\"]'))")
      await clickText('.wc-src form button', 'Save')
    }, () => hasText('.wc-src form .err', 'never written out')],
    ['ext-install-off', async () => (await key('Escape')(), await rpc('widgetRm', { id: 'triage' }), await link('laki://settings')()), async () => !(await rpc<View>('state')).widgets?.some(x => x.id === 'triage')],
    // V29: My Desk: an extension's tile, expanded over the window in the top layer (its frame the same one), and back
    ['desk-expand', async () => {
      const root = join(dataDir(), 'smoke-ext')
      const d = join(root, 'smoke-tile')
      mkdirSync(d, { recursive: true })
      writeFileSync(join(d, 'widget.json'), JSON.stringify({ name: 'Smoke tile', size: [4, 3] }))
      writeFileSync(join(d, 'widget.html'), '<p>Hello from a tile</p>')
      await rpc('settingsSet', { widgetDirs: [root] })
      await waitFor(async () => !!(await rpc<View>('state')).widgets?.some(x => x.id === 'smoke-tile'), 'the extension found', 20_000)
      const { hash } = await rpc<{ hash: string }>('widgetWhat', { id: 'smoke-tile' })
      await rpc('widgetSet', { id: 'smoke-tile', place: ['desk'], on: true, seen: hash })
      await key('Escape')()
      await click('[data-rail="desk"]')()
      await waitFor(() => has('.desk-tile [aria-label^="Expand"]'), 'its tile')
      await click('.desk-tile [aria-label^="Expand"]')()
    }, () => js<boolean>("(t => !!t && t.matches(':popover-open') && t.getBoundingClientRect().width > innerWidth * 0.8 && !t.querySelector('.desk-size'))(document.querySelector('.desk-tile.big'))")],
    ['desk-back', key('Escape'), async () => (await has('.desk-tile')) && !(await has('.desk-tile.big'))],
    // F126: a page of its own with laki.onData: two fetches later its number is new, what's typed and scrolled in it as it was
    ['widget-live', async () => {
      const d = join(dataDir(), 'smoke-ext', 'smoke-tile')
      const made = Date.now() // this try's page, not one from before
      writeFileSync(join(d, 'widget.json'), JSON.stringify({ name: 'Smoke tile', size: [4, 3], fetch: 'echo "{\\"n\\": $(date +%s)}"' }))
      writeFileSync(join(d, 'widget.html'), `<b id="n"></b><input id="q"><div style="height:3000px"></div><script>const made = ${made}, draw = () => (n.textContent = laki.data ? laki.data.n : 0); draw(); laki.onData(draw)</script>`)
      await rpc('widgetReload')
      const { hash } = await rpc<{ hash: string }>('widgetWhat', { id: 'smoke-tile' })
      await rpc('widgetSet', { id: 'smoke-tile', on: true, seen: hash })
      // a frame loading its page again may never answer: asked again then
      const page = <T>(code: string) => Promise.race([(w.webContents.mainFrame.framesInSubtree.find(f => f.url.includes('/widget/smoke-tile'))?.executeJavaScript(code) as Promise<T> | undefined)?.catch(() => undefined), nap(2000).then(() => undefined)])
      await waitFor(async () => ((await page<number>(`typeof made === 'number' && made === ${made} ? Number(n.textContent) : 0`)) ?? 0) > 0, 'its page, fetched')
      await waitFor(async () => (await page<number>('(scrollTo(0, 400), scrollY)')) === 400, 'its page laid out') // two loads within a moment left it blank (Widgets.tsx' blank)
      const was = await page<number>("(q.value = 'login', window.__stay = 1, Number(n.textContent))")
      for (let i = 0; i < 2; i++) await nap(1100), await rpc('widgetRun', { id: 'smoke-tile' })
      await waitFor(async () => ((await page<number>('Number(n.textContent)')) ?? 0) >= was! + 2, 'the new number')
      const now = await page<unknown[]>('[q.value, scrollY, window.__stay]')
      if (JSON.stringify(now) !== '["login",400,1]') throw new Error(`its page was loaded again: ${JSON.stringify(now)}`)
      // S114: the sites it may reach changed while it's open: loaded again, under the new rules
      const mark = () => page<unknown>('window.__stay ?? 0')
      for (const net of [['https://example.com'], ['https://example.com', 'https://example.com:8443']]) {
        await page('window.__stay = 1')
        await rpc('widgetSet', { id: 'smoke-tile', net })
        await waitFor(async () => (await mark()) === 0, `its page again with ${net.length} sites`)
      }
    }, '.desk-tile .widget-frame'],
    // U346: one the app draws: a filter and a ticked row outlive a fetch, the keyboard and the caret in the filter too
    ['widget-kept', async () => {
      const d = join(dataDir(), 'smoke-ext', 'smoke-tile')
      rmSync(join(d, 'widget.html'))
      writeFileSync(join(d, 'widget.json'), JSON.stringify({ name: 'Smoke tile', size: [4, 3], fetch: 'n=$(date +%s); echo "{\\"n\\": $n, \\"prs\\": [{\\"id\\": \\"$n\\", \\"t\\": \\"new login $n\\"}, {\\"id\\": \\"a\\", \\"t\\": \\"login page\\"}, {\\"id\\": \\"b\\", \\"t\\": \\"cart\\"}]}"', actions: { close: { run: 'true' } }, ui: { type: 'stack', children: [{ type: 'number', value: '{{n}}' }, { type: 'table', each: 'prs', filter: true, select: true, bulk: [{ label: 'Close', run: 'close' }], columns: [{ title: 'Title', value: '{{t}}' }] }] } }))
      await rpc('widgetReload')
      const { hash } = await rpc<{ hash: string }>('widgetWhat', { id: 'smoke-tile' })
      await rpc('widgetSet', { id: 'smoke-tile', on: true, seen: hash })
      const root = "document.querySelector('.desk-tile .widget-body')?.shadowRoot"
      await waitFor(() => js<boolean>(`!!${root}?.querySelector('[data-sel][value="a"]')`), 'its table')
      const was = await js<string>(`(r => (r.querySelector('[data-sel][value="a"]').click(), (f => (f.focus(), f.value = 'login', f.dispatchEvent(new Event('input', { bubbles: true })), f.setSelectionRange(2, 3)))(r.querySelector('[data-filter]')), r.textContent))(${root})`)
      await nap(1100)
      await rpc('widgetRun', { id: 'smoke-tile' })
      await waitFor(() => js<boolean>(`${root}.textContent !== ${JSON.stringify(was)}`), 'drawn again')
      const now = await js<unknown[]>(`(r => (f => [f.value, r.activeElement === f, f.selectionStart, f.selectionEnd, [...r.querySelectorAll('[data-sel]:checked')].map(x => x.value).join(), [...r.querySelectorAll('tr[data-row]')].filter(x => !x.hidden).length, r.querySelector('[data-bulk-n]').textContent])(r.querySelector('[data-filter]')))(${root})`)
      if (JSON.stringify(now) !== '["login",true,2,3,"a",2,"1 selected"]') throw new Error(`what was done in it: ${JSON.stringify(now)}`)
    }, '.desk-tile .widget-body'],
    // U162: its full view, from ⌘K: the keyboard stays in it, its body's own controls included
    ['widget-keys', async () => {
      writeFileSync(join(dataDir(), 'smoke-ext', 'smoke-tile', 'widget.html'), '<p>Hello from a tile</p><template full><button>Inside</button></template>')
      await rpc('widgetReload')
      await waitFor(async () => (await rpc<View>('state')).widgets?.some(x => x.id === 'smoke-tile' && x.full), 'its full view', 20_000)
      const { hash } = await rpc<{ hash: string }>('widgetWhat', { id: 'smoke-tile' })
      await rpc('widgetSet', { id: 'smoke-tile', on: true, seen: hash })
      await js("document.querySelector('[data-rail=\"desk\"]').focus()")
      await key('k', true)()
      await waitFor(() => has('.palette-input'), '⌘K')
      await js(`(e => (Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, 'Smoke tile'), e.dispatchEvent(new Event('input', { bubbles: true })), 0))(document.querySelector('.palette-input'))`)
      await waitFor(() => hasText('.palette-item', 'Extension: Smoke tile'), 'it in ⌘K')
      await clickText('.palette-item', 'Extension: Smoke tile')
      await holdsKeys('.xterm-helper-textarea', '.widget-modal') // ⌘K took the Desk page away: the terminal under it
    }, async () => !(await has('.widget-modal'))],
    // U361: a button's Sample on its page: the fixture's 0, not the live 7, and it does nothing; Live's click runs its action once
    ['widget-sample', async () => {
      const d = join(dataDir(), 'smoke-ext', 'smoke-tile')
      const ran = join(d, 'ran.txt')
      rmSync(join(d, 'widget.html'), { force: true })
      mkdirSync(join(d, 'fixtures'), { recursive: true })
      writeFileSync(join(d, 'fixtures', 'empty.json'), '{"n":0}')
      writeFileSync(join(d, 'widget.json'), JSON.stringify({ name: 'Smoke tile', place: ['rail', 'side', 'desk'], fetch: 'echo "{\\"n\\": 7}"', label: 'Send', badge: '{{n}}', tip: '{{n}} to send', click: 'go', actions: { go: { run: `echo x >> '${ran}'` } } }))
      await rpc('widgetReload')
      const { hash } = await rpc<{ hash: string }>('widgetWhat', { id: 'smoke-tile' })
      await rpc('widgetSet', { id: 'smoke-tile', place: ['rail'], on: true, seen: hash })
      await rpc('widgetRun', { id: 'smoke-tile' })
      await waitFor(async () => (await rpc<View>('state')).widgets?.find(x => x.id === 'smoke-tile')?.badge === '7', 'its live 7')
      await key('Escape')()
      await link('laki://settings/widgets/smoke-tile')()
      await waitFor(() => hasText('.ext-card-head [role=tab]', 'Sample'), 'its page')
      await clickText('.ext-card-head [role=tab]', 'Sample')
      const faces = () => js<string[]>("[...document.querySelectorAll('.ext-stage .widget-button')].map(b => [...b.children].slice(1).map(x => x.textContent).join(''))")
      await waitFor(async () => (l => l.length >= 5 && l.every(t => t === 'Send0'))(await faces()), 'the fixture in each place').catch(async e => { throw new Error(`${(e as Error).message}: ${JSON.stringify(await faces())}`) })
      if (!(await js<boolean>("document.querySelector('.ext-places').textContent.includes('tooltip: 0 to send')"))) throw new Error('its tip is the live one')
      await js("[...document.querySelectorAll('.ext-stage .widget-button')].forEach(b => { b.focus(); b.click(); for (const k of ['Enter', ' ']) b.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })) })")
      await press('.ext-stage .widget-button')
      await nap(500)
      if (existsSync(ran)) throw new Error('its Sample ran its action')
      await clickText('.ext-card-head [role=tab]', 'Live')
      await waitFor(async () => (l => l.length >= 5 && l.every(t => t === 'Send7'))(await faces()), 'live again')
      await js("document.querySelector('.ext-stage .widget-button').click()")
      await waitFor(async () => existsSync(ran), "Live's click")
      await nap(300)
      if (readFileSync(ran, 'utf8') !== 'x\n') throw new Error('ran more than once')
    }, '.ext-stage .widget-button'],
    ['desk-off', () => rpc('settingsSet', { widgetDirs: [] }), async () => !(await has('.desk-tile'))],
    // Usage: the demo's chat outside Laki (scripts/demo.ts) by model, its scan asked first
    ['usage', async () => (await key('Escape')(), calWas === false && (await rpc('settingsSet', { calendar: false })), await rpc('usageDays'), await link('laki://usage')()), '.usage-table'],
    // F283: Glance, on for this step: a card opened, its new mark gone
    // V133: the page's whole width in columns, each card under the one before; the rail's icon has a dot, never a number
    ['glance', async () => {
      await key('Escape')()
      await rpc('settingsSet', { glance: true })
      for (const c of (await rpc<{ cards: { id: string }[] }>('glanceList')).cards) await rpc('glanceRemove', { id: c.id })
      for (let i = 0; i < 7; i++) await rpc('glancePut', { key: `walk-${i}-${Date.now()}`, title: ['Release 0.9', 'Night build', 'Review queue', 'Disk space', 'Week in short', 'Docs cleanup', 'Open questions'][i], md: 'Two slow checks ran again. '.repeat([1, 30, 4, 1, 12, 2, 7][i]), ...(i === 0 && { checks: ['Read the notes'], links: ['https://example.com/pr/12'] }) })
      await waitFor(() => has('[data-rail="glance"] .rail-dot'), "its dot in the rail")
      if (await has('[data-rail="glance"] .rail-count')) throw new Error('a number on the Glance icon')
      await link('laki://glance')()
      await waitFor(() => has('.gl-new'), 'the new mark')
      const [wd, h] = w.getSize()
      const at = () => js<{ lefts: number; over: number }>("(cs => ({ lefts: new Set(cs.map(r => Math.round(r.left))).size, over: cs.filter(r => r.width > 700).length }))([...document.querySelectorAll('.gl-card')].map(e => e.getBoundingClientRect()))")
      const cols = async (width: number, ok: (n: number) => boolean) => {
        w.setSize(width, h)
        await waitFor(async () => (r => ok(r.lefts) && !r.over)(await at()), `its columns at ${width} px`)
      }
      try {
        await cols(1600, n => n > 2)
        await cols(700, n => n === 1)
      } finally {
        w.setSize(wd, h)
      }
      await js("[...document.querySelectorAll('.gl-title')].find(e => e.textContent === 'Release 0.9').click()")
    }, async () => has('.gl-card.open .gl-link')],
    ['glance-off', () => rpc('settingsSet', { glance: false }), async () => !(await has('.glance'))],
    ['ai', link('laki://ai'), '.ai-page'],
    ['ai-find', () => findOn('this chat', 'workspaces and agents'), '.ai-page'],
    // Bots' Work tab: a bot's workspace listed under its project (Bots on for this step, off after)
    ['bots-work', async () => {
      await rpc('settingsSet', { bots: true })
      const b = await rpc<{ id: string }>('botAdd', { name: 'Helper' })
      const project = (await rpc<View>('state')).projects.find(p => !p.kind)!.id
      // its own turn makes it (a bot's tool call counts only from its turn: botWork.ts botOfCall): a fake model that
      // calls laki_new_workspace, then says it's done
      const fake = createServer((q, r) => {
        let body = ''
        q.on('data', c => (body += c)).on('end', () => {
          const message = (JSON.parse(body) as { messages: { role: string }[] }).messages.some(m => m.role === 'tool') ? { content: 'Started bot-work.' } : { content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'laki_new_workspace', arguments: JSON.stringify({ project, prompt: 'look', preset: 'none', name: 'bot-work' }) } }] }
          r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ model: 'fake', choices: [{ message }], usage: { prompt_tokens: 10, completion_tokens: 2 } }))
        })
      })
      await new Promise<void>(ok => fake.listen(0, '127.0.0.1', ok))
      try {
        await rpc('settingsSet', { aiEndpoint: { url: `http://127.0.0.1:${(fake.address() as AddressInfo).port}/v1`, model: 'fake' } })
        await rpc('botSet', { id: b.id, backend: 'endpoint' })
        await rpc('botAsk', { id: b.id, text: 'Start bot-work' })
      } finally {
        fake.close()
      }
      const w = (await rpc<View>('state')).workspaces.find(x => x.fromBot?.id === b.id)
      if (!w) throw new Error('its turn made no workspace of its own')
      helper = { bot: b.id, ws: w.id, project }
      await link(`laki://bots/${b.id}`)()
      await waitFor(() => hasText('.bots-page .seg button', 'Workspaces 1'), 'its Workspaces tab')
      await clickText('.bots-page .seg button', 'Workspaces')
    }, async () => (await hasText('.bot-work-row', 'bot-work')) && (await hasText('.bot-work-row', 'idle of 6'))],
    // its Activity tab: what it did on its own (acts.jsonl, as the daemon's botActs.ts writes it), by day, the origin at the right
    ['bots-acts', async () => {
      if (!helper) throw new Error('bots-work made no bot')
      mkdirSync(join(dataDir(), 'bots', helper.bot), { recursive: true })
      writeFileSync(join(dataDir(), 'bots', helper.bot, 'acts.jsonl'), `${JSON.stringify({ at: Date.now(), kind: 'archive', ws: helper.ws, project: helper.project, label: 'bot-work', origin: 'routine: Tidy' })}\n`)
      await clickText('.bots-page .seg button', 'Activity')
    }, async () => (await hasText('.bot-acts .bot-work-row', 'Archived bot-work')) && (await hasText('.bot-acts .bot-work-row', 'routine: Tidy'))],
    // U7: a toast over its chat stays clear of Send (ui.tsx useToastLift: --toast-bottom over the composer): a toast's
    // box, as the window's CSS places one, never meets the Send button's
    // U89: no dollar amount on the list (spend: its ⋯ › Spend & details and its Settings); the dialog shows today and month
    ['bots-spend', async () => {
      await click('.bots-page [aria-label="Group, pins, duplicate, export, delete"]')()
      await waitFor(() => hasText('.menu-item', 'Spend & details'), 'Spend & details in its menu')
      await clickText('.menu-item', 'Spend & details')
    }, async () => !(await js<boolean>("/[$][0-9]/.test(document.querySelector('.bots-list')?.textContent ?? '')")) && (await hasText('.modal', 'Today:')) && (await hasText('.modal', 'This month:'))],
    ['bots-toast', async () => {
      await key('Escape')() // Spend & details' dialog
      await clickText('.bots-page .seg button', 'Chat')
      await waitFor(() => has('.ai-composer .ai-send'), 'its Send')
    }, () => js<boolean>("(() => { const t = document.createElement('div'); t.className = 'toasts'; t.innerHTML = '<div class=\"toast\">A toast over the chat, long enough to reach across</div>'; document.body.append(t); const a = t.firstElementChild.getBoundingClientRect(), b = document.querySelector('.ai-composer .ai-send').getBoundingClientRect(); t.remove(); return a.height > 0 && b.height > 0 && (a.bottom <= b.top || a.top >= b.bottom || a.right <= b.left || a.left >= b.right) })()")],
    // B40: detached: its chat in a window of its own; what's sent there shows in the app window's chat too
    ['bots-detach', async () => {
      if (!helper) throw new Error('bots-work made no bot')
      const item = async (words: string) => {
        await click('.bots-page [aria-label="Group, pins, duplicate, export, delete"]')()
        await waitFor(() => hasText('.menu-item', words), `${words} in its menu`)
        await clickText('.menu-item', words)
      }
      await item('Detach')
      await waitFor(async () => botWins().length === 1 && botWins()[0].isVisible(), 'its window')
      const there = <T>(code: string) => botWins()[0].webContents.executeJavaScript(code, true) as Promise<T>
      await waitFor(() => there<boolean>("!!document.querySelector('.bot-window .ai-composer .ai-send')"), 'its chat there')
      await there("document.querySelector('.bot-window .ai-composer [contenteditable], .bot-window .ai-composer textarea')?.focus()")
      await botWins()[0].webContents.insertText('said in its own window')
      await waitFor(() => there<boolean>("!document.querySelector('.bot-window .ai-composer .ai-send').disabled"), 'its Send on')
      await there("document.querySelector('.bot-window .ai-composer .ai-send').click()")
      await waitFor(() => hasText('.bots-page .ai-thread', 'said in its own window'), 'the app window has it')
      writeFileSync(join(dir, 'bots-detach-window.png'), (await botWins()[0].webContents.capturePage()).toPNG())
      await rpc('aiStop', { chat: `bot:${helper.bot}` }) // its fake endpoint is gone: it would try again for the next steps
      await item('Bring back into Laki')
      await waitFor(async () => !botWins().length, 'its window gone')
    }, () => hasText('.bots-page .ai-thread', 'said in its own window')],
    // U169: its turn's steps, one line once over; Enter opens it: each step, the workspace it started under its own
    ['bots-steps', async () => {
      await clickText('.bots-page .seg button', 'Chat')
      await waitFor(() => has('.bot-steps:not([open]) > summary'), 'its folded steps')
      await js("document.querySelector('.bot-steps > summary').focus()")
      for (const type of ['keyDown', 'char', 'keyUp'] as const) w.webContents.sendInputEvent({ type, keyCode: type === 'char' ? '\r' : 'Enter' }) // a real key: a summary opens on no other
      await waitFor(() => has('.bot-steps .step-list > li[data-step="ok"]'), 'its steps')
      await (await typesQuiet('.bots-page .ai-col .ai-msg, .bots-page .bot-steps li', '.bots-page .ai-composer textarea'))('')
    }, async () => (await hasText('.bot-steps > summary', '1 step')) && (await hasText('.bot-steps li', 'Started a workspace')) && (await hasText('.step-to li', 'bot-work')) && !(await hasText('.bot-steps', '"prompt"'))],
    // U304: in a folded step (nothing of it drawn): found, its steps open
    ['bots-find', async () => {
      await js("document.querySelectorAll('.bot-steps[open]').forEach(d => (d.open = false))")
      await waitFor(async () => !(await has('.bot-steps .step-list')), 'its steps folded')
      await findOn('this chat', 'started a workspace')
    }, '.bot-steps .step-list'],
    // U312: an important file of its own: a chip over its chat, a click opens it there
    ['bots-shelf', async () => {
      const at = join(dataDir(), 'bots', helper!.bot, 'artifacts')
      mkdirSync(at, { recursive: true })
      writeFileSync(join(at, 'week-report.md'), '# The week\n\nWhat shipped.\n')
      if (await has('.bot-shelf')) throw new Error('a shelf with nothing important')
      await rpc('botArtMark', { id: helper!.bot, path: 'week-report.md' })
      await waitFor(() => hasText('.bot-shelf .bot-chip', 'week-report'), 'its chip')
      await click('.bot-shelf .bot-chip')()
    }, () => hasText('.modal .bot-art-md', 'What shipped')],
    // U311: its own terminal opens in its tab, and no list of yours has it
    ['bots-terminal', async () => {
      await key('Escape')()
      const rows = () => js<number>("document.querySelectorAll('.sidebar [data-row^=\"ws:\"]').length")
      const was = await rows()
      await clickText('.bots-page .seg button', 'Terminal')
      await waitFor(() => has('.bot-term-body .xterm'), 'its shell')
      if ((await rows()) !== was) throw new Error('its terminal is in the sidebar too')
    }, () => hasText('.bot-term-head button', 'End terminal')],
    // U157: Back from another page opens the bot's tab you were on, not its chat
    ['bots-tab-back', async () => {
      await clickText('.bots-page .seg button', 'Activity')
      await link('laki://settings')()
      await waitFor(() => has('.settings-nav'), 'Settings') // .settings-page is every page's, the bot's too
      await key('[', true)()
      await waitFor(() => js<boolean>("[...document.querySelectorAll('.bots-page .seg button.on')].some(b => b.textContent.startsWith('Activity'))"), 'back on its Activity')
      const on = (name: string) => js<boolean>(`[...document.querySelectorAll('.bots-page .seg button.on')].some(b => b.textContent.startsWith('${name}'))`)
      for (let i = 0; i < 2; i++) { // the same link again after a click on another tab: it goes there again
        await clickText('.bots-page .seg button', 'Chat')
        await waitFor(() => on('Chat'), 'Chat')
        await link(`laki://bots/${helper!.bot}?tab=activity`)()
        await waitFor(() => on('Activity'), `Activity by its link (${i + 1})`)
      }
      await clickText('.bots-page .seg button', 'Chat')
    }, '.bots-page .ai-composer'],
    // X18: a page of its own on a line alone: a card with Run (no frame before it), a click makes its sandboxed frame;
    // the Artifacts tab opens it in the app's modal (never a file:// page in the browser); Esc closes it
    ['offline-frame', async () => {
      // S40: a bot's page that goes to a server of this Mac by itself (location.href, a data: page on the way): its script
      // runs, and not one request comes
      let hits = 0
      const server = createServer((_q, r) => (hits++, r.end())).listen(0, '127.0.0.1')
      await new Promise(ok => server.once('listening', ok))
      const to = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`
      const bot = (await rpc<View>('state')).bots![0]
      const art = join(dataDir(), 'bots', bot.id, 'artifacts')
      mkdirSync(art, { recursive: true })
      const bad = `<title>ran</title><script>setTimeout(() => { location.href = ${q(`${to}?said=1`)}; setTimeout(() => { location.href = 'data:text/html,<script>location.href=' + ${q(q(to))} + '</' + 'script>' }, 200) }, 100)</script>`
      writeFileSync(join(art, 'leaves.html'), bad)
      const src = `http://127.0.0.1:${daemonInfo()!.port}${(await rpc('botPage', { id: bot.id, path: 'leaves.html' })).src}`
      await js(`(f => { f.id = 'leaves'; f.sandbox = 'allow-scripts'; f.src = ${q(src)}; document.body.append(f) })(document.createElement('iframe'))`)
      const frame = () => w.webContents.mainFrame.framesInSubtree.find(f => /\/bot-page\/.*leaves\.html/.test(f.url))
      await waitFor(async () => (await frame()?.executeJavaScript('document.title')) === 'ran', "the page's script")
      await nap(900)
      const there = !!frame()
      await js("document.getElementById('leaves').remove()")
      server.close()
      rmSync(join(art, 'leaves.html'), { force: true })
      if (hits || !there) throw new Error(`an offline page left: ${hits} request${hits === 1 ? '' : 's'} came${there ? '' : ', its frame is elsewhere'}`)
    }, async () => true],
    ['bots-page', async () => {
      if (!helper) throw new Error('bots-work made no bot')
      mkdirSync(join(dataDir(), 'bots', helper.bot, 'artifacts'), { recursive: true })
      writeFileSync(join(dataDir(), 'bots', helper.bot, 'artifacts', 'demo.html'), '<h1>Demo</h1>')
      await botSays(helper.bot, 'Saved the page:\n\n`artifacts/demo.html`')
      await waitFor(() => has('.bot-page-card'), 'the page card') // U128: its frame by itself, no click
    }, () => js<boolean>("!!document.querySelector('.bot-page-card iframe[sandbox=\"allow-scripts\"]')?.src.includes('/bot-page/')")],
    // U128: a chat with four pages apart: the ones in sight run with no click, three at most, one far above doesn't till
    // it's scrolled to; none while the chat's tab isn't shown
    ['bots-page-auto', async () => {
      if (!helper) throw new Error('bots-work made no bot')
      for (const n of [1, 2, 3, 4]) writeFileSync(join(dataDir(), 'bots', helper.bot, 'artifacts', `page-${n}.html`), `<h1>Page ${n}</h1>`)
      const gap = Array.from({ length: 24 }, (_, i) => `Line ${i}.`).join('\n\n')
      await botSays(helper.bot, [1, 2, 3, 4].map(n => `\`artifacts/page-${n}.html\`\n\n${gap}`).join('\n\n'))
      const live = () => js<string[]>("[...document.querySelectorAll('.bot-page-card iframe')].map(f => f.title)")
      const to = (n: number) => js(`[...document.querySelectorAll('.bot-page-card')].find(c => c.textContent.includes('page-${n}.html'))?.scrollIntoView({ block: 'center' })`)
      await waitFor(async () => (await js<number>("document.querySelectorAll('.bot-page-card').length")) >= 5, 'the four cards')
      await to(4)
      await waitFor(async () => (await live()).includes('page-4.html'), 'the one in sight running')
      if ((await live()).includes('page-1.html')) throw new Error('one far above runs')
      await to(1)
      await waitFor(async () => (await live()).includes('page-1.html'), 'it, scrolled to')
      await waitFor(async () => !(await live()).includes('page-4.html'), 'the one left behind stopped')
      if ((await live()).length > 3) throw new Error(`${(await live()).length} run`)
      await clickText('.bots-page .seg button', 'Artifacts')
      await waitFor(async () => !(await live()).length, 'none with its tab away')
      await clickText('.bots-page .seg button', 'Chat')
    }, async () => (await js<number>("document.querySelectorAll('.bot-page-card iframe').length")) <= 3],
    ['bots-page-big', async () => {
      await clickText('.bots-page .seg button', 'Artifacts')
      await waitFor(() => hasText('.bot-art-open', 'demo.html'), 'its page in Artifacts')
      await clickText('.bot-art-open', 'demo.html')
    }, () => js<boolean>("!!document.querySelector('.bot-page-modal iframe[sandbox=\"allow-scripts\"]')?.src.includes('/bot-page/')")],
    ['bots-page-close', async () => (await key('Escape')(), await clickText('.bots-page .seg button', 'Chat')), async () => !(await has('.bot-page-modal'))],
    // U99: its text files in place: the arrows step and stop at the list's ends, Copy says Copied, Esc closes the file and not the page
    ['bots-files', async () => {
      if (!helper) throw new Error('bots-work made no bot')
      mkdirSync(join(dataDir(), 'bots', helper.bot, 'artifacts'), { recursive: true })
      for (const n of [1, 2]) writeFileSync(join(dataDir(), 'bots', helper.bot, 'artifacts', `notes-${n}.txt`), `note ${n}`)
      await clickText('.bots-page .seg button', 'Artifacts')
      await waitFor(() => hasText('.bot-art-open', 'notes-2.txt'), 'its files listed')
      const names = await js<string[]>("[...document.querySelectorAll('.bot-art-open')].map(e => e.textContent).map(x => x.match(/week-report|notes-\\d/)?.[0]).filter(Boolean)") // the ones the arrows step through, in the list's order: the important one first
      const press = (k: string, now: string) => js(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: ${q(k)}, bubbles: true, cancelable: true }))`).then(() => waitFor(() => js<boolean>(`document.querySelector('.bot-art-view .grow')?.textContent.includes(${q(now)}) && document.activeElement?.matches('.bot-art-view')`), `${now} after ${k}`))
      await clickText('.bot-art-open', names[0])
      await waitFor(() => has('.bot-art-view :is(pre, .bot-art-md)'), 'the first one open')
      await press('ArrowLeft', names[0])
      for (const n of [...names.slice(1), names.at(-1)!]) await press('ArrowRight', n)
      await js("navigator.clipboard.writeText = async () => {}, 0") // yours stays as it was
      await click('.bot-art-view [aria-label="Copy"]')()
    }, '.bot-art-view [aria-label="Copied"]'],
    ['bots-files-off', async () => {
      await js("document.querySelector('.bot-art-view').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))")
      await waitFor(async () => !(await has('.bot-art-view')), 'the file closed')
      if (!(await has('.bots-page .bot-art-open'))) throw new Error('Esc closed the page')
      await clickText('.bots-page .seg button', 'Chat')
    }, async () => (await has('.bots-page')) && !(await has('.bot-art-open'))],
    // F58: a PDF of its own in place: its page drawn, no notes to send
    ['bots-pdf', async () => {
      if (!helper) throw new Error('bots-work made no bot')
      const at = join(dataDir(), 'bots', helper.bot, 'artifacts')
      mkdirSync(at, { recursive: true })
      const page = new BrowserWindow({ show: false })
      await page.loadURL('data:text/html,<h1>Week in numbers</h1>')
      writeFileSync(join(at, 'week.pdf'), await page.webContents.printToPDF({}))
      page.destroy()
      await clickText('.bots-page .seg button', 'Artifacts')
      await waitFor(() => hasText('.bot-art-open', 'week.pdf'), 'it listed')
      await clickText('.bot-art-open', 'week.pdf')
      if (process.platform !== 'darwin') return
      await waitFor(() => js<boolean>("document.querySelector('.bot-art-pdf .pdf-page > img')?.naturalWidth > 100"), 'its page drawn', 20000)
      if (await has('.bot-art-pdf .pdf-mode')) throw new Error('its notes show, with nowhere to send them')
    }, '.bot-art-open'],
    ['bots-pdf-off', () => clickText('.bots-page .seg button', 'Chat'), async () => !(await has('.bot-art-open'))],
    // V22: two pictures and a video of its artifacts in a bot's answer: two thumbnails and a video card; a click, big
    ['bots-media', async () => {
      if (!helper) throw new Error('bots-work made no bot')
      const art = join(dataDir(), 'bots', helper.bot, 'artifacts')
      mkdirSync(art, { recursive: true })
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
      for (const f of ['before.png', 'after.png']) writeFileSync(join(art, f), png)
      writeFileSync(join(art, 'demo.mp4'), Buffer.alloc(64))
      await botSays(helper.bot, 'Before and after:\n\n![before](before.png)\n![after](after.png)\n\n![the flow](demo.mp4)')
      await waitFor(() => js<boolean>("document.querySelectorAll('.ai-answer .ai-media-pic img').length >= 2 && !!document.querySelector('.ai-answer .ai-media-video')"), 'two thumbnails and a video card')
      await click('.ai-answer .ai-media-pic')()
    }, () => js<boolean>(`(a => !!a?.querySelector('img') && !document.querySelector('.ai-answer .ai-media-video video') && ['', 'lp-big'].every(c => { // the terminal's larger picture too: both in the window's middle, whole
      if (c) a.classList.add(c)
      const r = a.closest('.modal').getBoundingClientRect()
      return (c && a.classList.remove(c)), r.top > 0 && Math.abs(r.top - (innerHeight - r.bottom)) < 3
    }))(document.querySelector('.modal > .art-big'))`)],
    // F15: laki-ui blocks in a bot's answer drawn with the UI kit: a stats row and a bars chart
    ['bots-ui', async () => {
      if (!helper) throw new Error('bots-work made no bot')
      await key('Escape')() // bots-media's big picture
      await botSays(helper.bot, 'This week:\n\n```laki-ui\n{"type":"stats","items":[{"label":"merged","value":"8"},{"label":"open","value":"3","tone":"warn"}]}\n```\n\n```laki-ui\n{"ui":{"type":"chart","kind":"bars","each":"rows","x":"{{day}}","y":"{{n}}","label":"PRs merged"},"data":{"rows":[{"day":"Mon","n":3},{"day":"Tue","n":5},{"day":"Wed","n":2}]}}\n```')
      await waitFor(() => js<boolean>("document.querySelectorAll('.ai-answer .rd-ui').length >= 2"), 'its two blocks')
    }, () => js<boolean>("(([a, b]) => !!a?.shadowRoot?.querySelector('.k-stats') && !!b?.shadowRoot?.querySelector('svg'))([...document.querySelectorAll('.ai-answer .rd-ui')].slice(-2))")],
    // its chart reads without a hover: each bar's day under it, its number over it, the scale at round steps
    ['bots-ui-chart', async () => {}, () => js<boolean>(`(r => r && [...r.querySelectorAll('.k-ch-xt > .c')].map(e => e.textContent).join() === 'Mon,Tue,Wed' && [...r.querySelectorAll('.k-ch-val')].map(e => e.textContent).join() === '3,5,2' && r.querySelectorAll('.k-ch-axis.ticks > span:not(.k-ch-w)').length >= 3 && [...r.querySelectorAll('.k-ch-xt > .c, .k-ch-val')].every(e => e.getBoundingClientRect().width > 0 && e.scrollWidth <= e.clientWidth + 1))([...document.querySelectorAll('.ai-answer .rd-ui')].at(-1)?.shadowRoot)`)],
    // U360: a button whose words aren't its label: a click shows them under the block (a hidden character said), nothing sent; Send sends them, once
    ['bots-ui-say', async () => {
      if (!helper) throw new Error('bots-work made no bot')
      const bot = helper.bot
      const said = () => js<number>("[...document.querySelectorAll('.ai-msg.ai-user')].filter(e => e.textContent.includes('tests first')).length")
      await botSays(bot, `Ready:\n\n\`\`\`laki-ui\n${JSON.stringify({ type: 'button', label: 'Release it', do: 'send', prompt: 'Release it: run the\u200b tests first' })}\n\`\`\``)
      const press = "[...document.querySelectorAll('.ai-answer .rd-ui')].at(-1)?.shadowRoot?.querySelector('[data-do]')?.click()"
      await waitFor(() => js<boolean>("!![...document.querySelectorAll('.ai-answer .rd-ui')].at(-1)?.shadowRoot?.querySelector('[data-do]')"), 'its button')
      await js(press)
      await waitFor(() => js<boolean>("document.querySelector('.ui-say pre')?.textContent === 'Release it: run the<U+200B> tests first'"), 'what it sends')
      await js(press)
      await waitFor(async () => !(await has('.ui-say')), 'closed by a second click')
      if (await said()) throw new Error('sent before Send')
      await js(press)
      await waitFor(() => has('.ui-say'), 'open again')
      await pic('bots-ui-say-open')
      await botSays(bot, 'On it.', undefined, async () => {
        await js("(b => (b?.click(), b?.click()))(document.querySelector('.ui-say button'))")
        await waitFor(() => js<boolean>("[...document.querySelectorAll('.ai-answer')].at(-1)?.textContent.includes('On it.')"), 'its answer')
      })
      if ((await said()) !== 1) throw new Error(`sent ${await said()} times`)
    }, async () => !(await has('.ui-say'))],
    // A22: its Artifacts tab's Pages: a page of its own (planNew, project bot:<id>) listed, opened in the Specs editor with its diagram
    ['bots-pages', async () => {
      if (!helper) throw new Error('bots-work made no bot')
      const p = await rpc<{ path: string; slug: string }>('planNew', { project: `bot:${helper.bot}`, kind: 'brainstorm', title: 'Map page', text: 'How the map loads.' })
      // V21: a timeline whose first node points at a workspace (its state under the label), and a Mermaid .mmd drawn
      const ws = (await rpc<View>('state')).workspaces.find(w => !w.archived)?.id ?? 'none'
      writeFileSync(join(p.path, 'flow.diagram.json'), JSON.stringify({ kind: 'roadmap', nodes: [{ id: 'a', label: 'Load', ref: `laki://ws/${ws}` }, { id: 'b', label: 'Draw' }], edges: [{ from: 'a', to: 'b' }] }))
      writeFileSync(join(p.path, 'steps.mmd'), 'graph LR\n  A[Load] --> B[Draw]\n')
      await clickText('.bots-page .seg button', 'Artifacts')
      await waitFor(() => hasText('.bot-art-open', 'Map page'), 'its page listed')
      await clickText('.bot-art-open', 'Map page')
      await waitFor(() => has('.bot-pages-open .plan-title'), 'the editor')
    }, async () => (await js<boolean>("document.querySelector('.bot-pages-open .plan-title')?.value === 'Map page'")) && (await has('.bot-pages-open .react-flow__node')) && (await has('.bot-pages-open .sd-state')) && (await has('.bot-pages-open .out-file .mermaid'))],
    // V33, F23: its diagram read in the whole window: the Copy buttons, and the map by its button (it has two shapes)
    ['bots-diagram', async () => {
      await js("[...document.querySelectorAll('.bot-pages-open .out-file')].find(e => e.querySelector('.react-flow'))?.querySelector('[aria-label^=\"Open it big\"]')?.click()")
      await waitFor(() => has('.sd-modal .react-flow__controls [aria-label="Map"]'), 'the diagram, its map button')
      await click('.sd-modal [aria-label="Map"]')()
    }, async () => (await has('.sd-modal .sd-map')) && (await hasText('.sd-modal button', 'Copy Mermaid')) && (await hasText('.sd-modal button', 'Copy SVG'))],
    ['bots-diagram-off', () => clickText('.sd-modal .sd-toolbar button', 'Close'), async () => !(await has('.sd-modal'))],
    ['bots-pages-back', async () => (await clickText('.bot-pages-open .link', '← Artifacts'), await clickText('.bots-page .seg button', 'Chat')), async () => !(await has('.bot-pages-open'))],
    // its chat opened again: at its very end, its bottom padding too (no last few px to scroll)
    ['bots-chat-end', () => nap(300), () => js<boolean>("(el => !!el && el.scrollHeight > el.clientHeight && el.scrollHeight - el.scrollTop - el.clientHeight < 2)(document.querySelector('.bots-page .ai-thread'))")],
    // U9: the Board: its three columns, the bot a card in Waiting; List again after
    // List | Board, the counts and Pause all: in the status bar, not the list's foot (usePageSlot)
    // U89: no spend there (its ⋯ › Spend & details): the counts only
    ['bots-bar', async () => {}, async () => (await hasText('.status .sb-page', 'Pause all')) && (await js<boolean>("/ (on|at work)$/.test(document.querySelector('.status .sb-page .sb-bots-stats > span')?.textContent ?? '') && !/[$][0-9]/.test(document.querySelector('.status .sb-page')?.textContent ?? '')")) && !(await has('.bots-foot'))],
    ['bots-board', () => clickText('.status .sb-bots-view button', 'Board'), async () => (await hasText('.bot-col-waiting .bot-card', 'Helper')) && (await js<boolean>("document.querySelectorAll('.bots-cols .bot-col').length === 3"))],
    // U163: a card closed on the board only: Show closed has it, Put back
    ['bots-card-closed', () => js("document.querySelector('.bot-col-waiting .bot-card [aria-label=\"Close this card\"]').click()"), async () => !(await hasText('.bots-cols .bot-card', 'Helper')) && (await hasText('.bots-off button', 'Show closed'))],
    ['bots-card-back', async () => (await clickText('.bots-off button', 'Show closed'), await waitFor(() => has('.bots-off .bot-card'), 'the closed card'), await clickText('.bots-off .bot-card button', 'Put back')), () => hasText('.bots-cols .bot-card', 'Helper')],
    ['bots-list', () => clickText('.status .sb-bots-view button', 'List'), '.bots-list'],
    // ⌘[ and ⌘]: a workspace, the rail's Bots (the bot you had last), the Board and another bot are each a place, and the
    // keys go on from a chat's box; back to the workspace, then forward again
    ['bots-nav', async () => {
      const go = (k: string) => js(`(document.querySelector('.bots-page .ai-composer textarea') ?? window).dispatchEvent(new KeyboardEvent('keydown', { key: ${q(k)}, metaKey: true, bubbles: true, cancelable: true }))`)
      const at = () => js<string>("document.querySelector('.bots-cols') ? 'board' : document.querySelector('.bots-page') ? document.querySelector('.bot-row.on b')?.textContent ?? '' : 'workspace'")
      const to = (where: string, how: string) => waitFor(async () => (await at()) === where, `${where} ${how}`)
      const first = await at()
      const other = 'Scout'
      const { id } = await rpc<{ id: string }>('botAdd', { name: other })
      await waitFor(() => hasText('.bot-row', other), 'a second bot')
      await click('[data-rail="projects"]')()
      await to('workspace', 'from the rail')
      await click('[data-rail="bots"]')()
      await to(first, 'from the rail')
      await clickText('.status .sb-bots-view button', 'Board')
      await to('board', 'picked')
      await js(`[...document.querySelectorAll('.bot-card')].find(e => e.textContent.includes(${q(other)}))?.querySelector('.bot-card-open')?.click()`)
      await to(other, 'from its card')
      for (const w of ['board', first, 'workspace']) await go('['), await to(w, 'with ⌘[')
      for (const w of [first, 'board', other]) await go(']'), await to(w, 'with ⌘]')
      await go('[')
      await to('board', 'before it goes')
      await rpc('botRm', { id }) // a deleted bot's place is skipped: nowhere forward
      await waitFor(async () => !(await hasText('.bot-card', other)), 'it gone')
      await go(']')
      await nap(300)
      if ((await at()) !== 'board') throw new Error("⌘] went to a deleted bot's page")
      await clickText('.status .sb-bots-view button', 'List')
      await to(first, 'again')
    }, '.bots-list'],
    // U37: its waiting tasks over its box: what each waits on, none in the waiting color when none is on you; ✓ ends one
    ['bots-waits', async () => {
      if (!helper) throw new Error('bots-work made no bot')
      await botSays(helper.bot, 'Noted.', { name: 'laki_bot_tasks', args: { op: 'add', text: 'A big wave of new cards, all 11 categories', state: 'waiting', waitOn: 'agent', ws: [helper.ws], waitNote: 'Step 3: its agent checks 91 ideas' } })
      await botSays(helper.bot, 'Noted too.', { name: 'laki_bot_tasks', args: { op: 'add', text: 'Take the finished cards out', state: 'waiting', waitOn: 'time', waitNote: 'at 11:00' } })
      await waitFor(() => js<boolean>("document.querySelectorAll('.bot-live-task').length === 2"), 'both tasks')
    }, async () => (await hasText('.bot-live-head', '2 tasks waiting, not on you')) && (await hasText('.bot-live-task', 'waits on a time: at 11:00')) && !(await has('.bot-live[data-tone="waiting"]'))],
    ['bots-waits-done', () => js("document.querySelector('.bot-live-task [aria-label=\"Mark done\"]').click()"), () => hasText('.bot-live-head', '1 task waiting, not on you')],
    // U355: ▷ Run goes where the message links to, not to the workspace open behind the page; back to the chat after
    ['bots-run-in', async () => {
      if (!helper) throw new Error('bots-work made no bot')
      const to = await named('checkout-flow')
      await botSays(helper.bot, `Run it here: [a shell](laki://ws/${to.id})\n\n\`\`\`sh\necho from the bot\n\`\`\``)
      await waitFor(() => hasText('.bots-page .md-run', 'Run in checkout-flow'), 'its button, by name')
      const had = (await rpc<View>('state')).tabs.map(t => t.id)
      await clickText('.bots-page .md-run', 'Run in checkout-flow')
      const made = async () => (await rpc<View>('state')).tabs.find(t => !had.includes(t.id) && t.kind === 'shell')
      await waitFor(async () => (async t => !!t && t.workspace === to.id && (await rpc<string>('screen', { target: t.id })).includes('echo from the bot'))(await made()), 'typed in a shell of that workspace')
      await rpc('tabClose', { id: (await made())!.id })
      await click('[data-rail="bots"]')()
    }, '.bots-page .ai-thread'],
    // U170: a bot's chat with its strip of background work open and the caret in its box, the window made shorter and
    // taller, under the page a terminal still as tall as before (it fits itself a frame later): the window's frame never
    // moves (the document was that much taller, so a focus or a scrollIntoView pulled the whole window up)
    // U357: While you were away closed a line at a time, kept over a page change; its bot's ✕ takes the rest
    ['bots-digest-line', async () => {
      if (!helper) throw new Error('bots-work made no bot')
      for (const x of ['the cards are in.', 'the page is checked.']) await botSays(helper.bot, `Done: ${x}`)
      const again = async () => (await click('[data-rail="projects"]')(), await waitFor(async () => !(await has('.bots-page')), 'Bots left'), await click('[data-rail="bots"]')(), await waitFor(() => has('.bots-digest'), 'the block'))
      const lines = () => js<number>("document.querySelectorAll('.bots-digest-done').length")
      await js(`localStorage.setItem('laki.digestSince', '${Date.now() - 3600e3}')`)
      await again()
      const n = await lines()
      if (n < 2) throw new Error(`${n} lines`)
      await js("document.querySelector('.bots-digest-done [aria-label=\"Dismiss this line\"]').click()")
      await waitFor(async () => (await lines()) === n - 1, 'one gone')
      await again()
      if ((await lines()) !== n - 1) throw new Error('it came back')
      await pic('bots-digest-closed')
      await waitFor(async () => (await js("document.querySelector('.bots-digest-row > [aria-label=\"Dismiss this bot\"]')?.click()"), !(await has('.bots-digest'))), 'every bot closed')
    }, () => js<boolean>("!localStorage.getItem('laki.digestSince')")],
    // A184: a question that says what it does with no answer: the time on that option, Wait for me takes it off
    ['bots-ask-auto', async () => {
      if (!helper) throw new Error('bots-work made no bot')
      await botSays(helper.bot, 'Asked.', { name: 'laki_ask', args: { question: 'Name the release branch?', options: ['release-2', 'rel/2.0'], default: 'release-2', by: '2h' } })
      await waitFor(() => js<boolean>("/^release-2 · at \\d\\d:\\d\\d$/.test(document.querySelector('.bots-page .ai-options button')?.textContent.trim() ?? '')"), 'the time on its option')
      await pic('bots-ask-auto')
      await clickText('.bots-page .ai-answer .link', 'Wait for me')
      await waitFor(async () => !(await hasText('.bots-page .ai-answer', 'Goes with')), 'the time off')
      await rpc('aiAsk', { chat: `bot:${helper.bot}`, text: 'release-2' }).catch(() => {}) // answered: its turn has no model to go on with
    }, async () => !(await hasText('.bots-page .ai-options button', '· at'))],
    ['bots-live', async () => {
      if (!helper) throw new Error('bots-work made no bot')
      const tasks = async () => (await rpc<View>('state')).bots!.find(b => b.id === helper!.bot)!.tasks ?? []
      const was = await tasks()
      for (let i = 0; i < 6; i++) await botSays(helper.bot, `Task ${i} is on the list.`, { name: 'laki_bot_tasks', args: { op: 'add', text: `Task ${i} that waits, a few words long` } })
      await rpc('botSet', { id: helper.bot, tasks: (await tasks()).map((t, i) => ({ ...t, state: 'waiting', waitOn: i % 3 ? 'you' : 'agent' })) })
      await clickText('.bots-page .seg button', 'Chat')
      await waitFor(async () => (await js<number>("document.querySelectorAll('.bot-live-item').length")) >= 6, 'its strip')
      const moved: string[] = []
      for (const [width, height] of [[1440, 620], [1000, 700], [1440, 900]]) {
        await size(width, height)
        const at = await js<{ up: number; root: number; high: number }>(`(() => {
          const top = e => Math.round(document.querySelector(e)?.getBoundingClientRect().top ?? 0)
          const was = top('.status') + top('.rail')
          const tall = document.createElement('div')
          tall.style.cssText = 'position: absolute; top: 0; width: 10px; height: calc(100vh + 300px)'
          document.querySelector('.main > .body')?.append(tall)
          const box = document.querySelector('.bots-page .ai-composer textarea')
          box.blur(), box.focus(), box.scrollIntoView({ block: 'start' })
          const r = { up: Math.max(document.scrollingElement.scrollTop, document.body.scrollTop, document.querySelector('.main').scrollTop, was - top('.status') - top('.rail')), root: document.getElementById('root').getBoundingClientRect().height, high: innerHeight }
          document.scrollingElement.scrollTop = 0
          tall.remove()
          return r
        })()`)
        if (at.up || Math.abs(at.root - at.high) > 1) moved.push(`at ${width}×${height} the window moved up by ${at.up}px, its frame ${at.root} of ${at.high}`)
      }
      await rpc('botSet', { id: helper.bot, tasks: was })
      if (moved.length) throw new Error(moved.join('; '))
    }, async () => (await js<number>("document.querySelectorAll('.bot-live-item').length")) < 6],
    // U170: a long session with no reload: words, a caret and a picture wait in the bot's box while pages, the strip, the
    // sidebar's filter, sizes, full screen, a hidden window and another display's scale come and go; the frame is where it
    // was after each. Then the state itself, its clip taken off and everything scrolled: put back at once (frameHold.ts)
    ['frame-long', async () => {
      if (!helper) throw new Error('bots-work made no bot')
      const box = '.bots-page .ai-composer textarea'
      const words = Array.from({ length: 9 }, (_, i) => `line ${i} of a long thought`).join('\n')
      const framed = async (at: string) => {
        await nap(250)
        const why = await js<string>(`(() => {
          const d = document.scrollingElement
          const quiet = e => { const s = getComputedStyle(e); return !/auto|scroll/.test(s.overflowX + ' ' + s.overflowY) }
          const off = [d, document.body, ...document.querySelectorAll('#root, .app, .main, .main > *, .bots-page, .bots-page *')].filter(e => (e.scrollTop || e.scrollLeft) && (e === d || (quiet(e) && !e.matches('input, textarea')))).map(e => (e.id || e.className || e.tagName) + ' scrolled ' + e.scrollTop + '/' + e.scrollLeft)
          const root = document.getElementById('root').getBoundingClientRect(), bar = document.querySelector('.status')?.getBoundingClientRect(), rail = document.querySelector('.rail')?.getBoundingClientRect()
          if (Math.abs(root.top) > 0.5 || Math.abs(root.height - innerHeight) > 1) off.push('the root at ' + root.top + ', ' + root.height + ' of ' + innerHeight)
          const at = window.frameAt ??= { rail: rail.top, bar: innerHeight - bar.bottom } // as it was before all this
          if (rail && Math.abs(rail.top - at.rail) > 1) off.push('the rail at ' + rail.top + ', not ' + at.rail)
          if (bar && Math.abs(innerHeight - bar.bottom - at.bar) > 1) off.push('the status bar ' + (innerHeight - bar.bottom) + ' over the foot, not ' + at.bar)
          return off.join('; ')
        })()`)
        if (why) throw new Error(`${at}: ${why}`)
      }
      const kept = async (at: string) => {
        await waitFor(() => js<boolean>(`document.querySelector(${q(box)})?.value === ${q(words)} && document.querySelectorAll('.bots-page .prompt-image').length === 1`), `its words and picture, ${at}`)
        const caret = await js<number>(`document.querySelector(${q(box)}).selectionStart`)
        if (caret !== 7) throw new Error(`${at}: the caret at ${caret}, not 7`)
      }
      const bots = async () => (await click('[data-rail="bots"]')(), await waitFor(() => has(box), 'its box'))
      await clickText('.bots-page .seg button', 'Chat')
      await bots()
      await js(`(e => { e.focus(); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, ${q(words)}); e.dispatchEvent(new Event('input', { bubbles: true })) })(document.querySelector(${q(box)}))`)
      await js(`(async e => { const c = document.createElement('canvas'); c.width = c.height = 40; c.getContext('2d').fillRect(0, 0, 40, 40); const f = new File([await new Promise(ok => c.toBlob(ok))], 'dot.png', { type: 'image/png' }); const d = new DataTransfer(); d.items.add(f); e.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })) })(document.querySelector(${q(box)}))`)
      await waitFor(() => has('.bots-page .prompt-image'), 'its picture')
      await js(`(e => (e.focus(), e.setSelectionRange(7, 7)))(document.querySelector(${q(box)}))`)
      await framed('grown'), await kept('grown')
      for (let i = 0; i < 2; i++) await js("document.querySelector('.bot-live-head')?.click()"), await framed('its strip toggled')
      await js("document.querySelector('.sidebar input, .bots-list input')?.focus()"), await framed("a filter's caret")
      await js(`document.querySelector(${q(box)}).focus()`), await framed('back in its box'), await kept('back in its box')
      const cart = await named('fix-cart-total')
      for (const to of [`ws/${cart.id}`, 'settings', 'board', 'usage', 'help', 'schedules']) await link(`laki://${to}`)(), await nap(350), await framed(to)
      await link(`laki://ws/${cart.id}`)(), await nap(300), await readAs('terminal'), await framed('its terminal'), await readAs('Reader'), await framed('its Reader')
      await bots(), await framed('from page to page'), await kept('from page to page')
      for (const [a, b] of [[1440, 620], [1000, 700], [1440, 900]]) await size(a, b), await framed(`${a}×${b}`)
      w.setSimpleFullScreen(true), await nap(700), await framed('full screen'), w.setSimpleFullScreen(false), await nap(700), await framed('full screen off')
      w.hide(), await nap(300), w.setSize(1300, 760), await nap(300), w.showInactive(), await nap(300), await framed('hidden, made shorter, shown')
      await size(1440, 900)
      await front(true)
      try {
        for (const scale of [1, 2, 1.25]) await w.webContents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', { width: 0, height: 0, deviceScaleFactor: scale, mobile: false }), await framed(`a display at ${scale}×`)
        await w.webContents.debugger.sendCommand('Emulation.clearDeviceMetricsOverride')
      } finally {
        await front(false)
      }
      await framed('its own display again'), await kept('after it all')
      // the state itself: no clip, something 300 px too tall, every box of the frame scrolled; then the caret goes in
      const css = await w.webContents.insertCSS('html { overflow: visible !important } body, #root, .app, .main { position: relative !important; overflow: hidden !important }')
      const was = await js<string>(`(async () => {
        const tall = document.createElement('div')
        tall.id = 'tall', tall.style.cssText = 'position: absolute; top: 0; width: 10px; height: calc(100vh + 300px)'
        document.querySelector('.main').append(tall)
        const all = [document.scrollingElement, document.body, document.getElementById('root'), document.querySelector('.app'), document.querySelector('.main')]
        for (const e of all) e.scrollTop = 300
        const most = Math.max(...all.map(e => e.scrollTop))
        document.querySelector(${q(box)}).scrollIntoView({ block: 'start' }), document.querySelector(${q(box)}).focus()
        await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)))
        return most < 200 ? 'nothing scrolled: the case is not tried (' + most + ')' : ''
      })()`)
      if (was) throw new Error(was)
      await framed('scrolled by force'), await kept('scrolled by force')
      await js("document.getElementById('tall')?.remove()"), await w.webContents.removeInsertedCSS(css)
      await framed('its clip back')
      await picsBig('.bots-page', box, 1)
      await js(`document.querySelector('.bots-page .prompt-image button[aria-label="Remove"]')?.click(), (e => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, ''); e.dispatchEvent(new Event('input', { bubbles: true })) })(document.querySelector(${q(box)}))`)
    }, () => js<boolean>("document.querySelector('.bots-page .ai-composer textarea')?.value === ''")],
    // A107: what its chat works on, over its box: the target and how much is checked; ✕ clears it
    ['bots-focus', async () => {
      if (!helper) throw new Error('bots-work made no bot')
      await botSays(helper.bot, 'The cart it is.', { name: 'laki_bot_focus', args: { op: 'set', kind: 'workspace', ref: helper.ws, title: 'The cart total', items: ['round the tax', 'a test for it', 'the changelog'] } })
    }, async () => (await hasText('.bot-goal', 'Working on')) && (await hasText('.bot-goal', 'The cart total')) && (await hasText('.bot-goal', '0 of 3'))],
    ['bots-focus-clear', () => js("document.querySelector('.bot-goal [aria-label=\"Clear what it works on\"]').click()"), async () => !(await hasText('.bot-goal', 'Working on'))],
    // E34, W73: a proposed batch over its chat: a step left out changes its card; run, its steps unfold; cancelled
    ['bot-plan', async () => {
      if (!helper) throw new Error('bots-work made no bot')
      await clickText('.bots-page .seg button', 'Chat')
      await botSays(helper.bot, 'Planned.', { name: 'laki_bot_plan', args: { project: helper.project, title: 'Read the docs', steps: [{ title: 'Install', prompt: 'hush: read docs/install.md' }, { title: 'Guide', prompt: 'hush: read docs/guide.md' }, { phase: 'reduce', title: 'Sum up', prompt: 'hush: sum it up' }] } })
    }, async () => (await js<number>("document.querySelectorAll('.bot-plan .bot-plan-step').length")) === 3],
    ['bot-plan-out', () => clickText('.bot-plan .bot-plan-step button', 'Leave out'), async () => (await has('.bot-plan-step[data-out]')) && (await hasText('.bots-page button', 'Run 1 of 2 steps'))],
    ['bot-batch-steps', async () => {
      await clickText('.bots-page button', 'Run 1 of 2 steps')
      await waitFor(() => has('.bot-batch-head'), 'its row')
      await click('.bot-batch-head')()
    }, async () => (await js<number>("document.querySelectorAll('.bot-batch-steps li').length")) === 3],
    ['bot-batch-cancel', () => clickText('.bot-batch button', 'Cancel'), async () => !(await has('.bot-batch'))],
    // U127: Created by in the status bar follows the open tab: the bot's, an agent's helper, yours; none in the tab bar
    ['made-by', async () => {
      if (!helper) throw new Error('bots-work made no bot')
      const cw = await named('fix-cart-total')
      const lead = (await rpc<View>('state')).tabs.find(t => t.workspace === cw.id && t.kind === 'agent')!
      await botSays(helper.bot, 'Opened.', { name: 'laki_new_tab', args: { ws: cw.id, preset: 'claude', name: 'bots-own' } })
      const his = (await rpc<View>('state')).tabs.find(t => t.byBot === helper!.bot && t.workspace === cw.id)
      if (!his) throw new Error('its turn opened no tab')
      const its = await rpc<{ id: string }>('tabNew', { ws: cw.id, preset: 'claude', name: 'agents-own', from: { tab: lead.id } } as never)
      const by = (words: string) => async () => (await hasText('.status .created-by', words)) && !(await hasText('.tabbar', 'Created by'))
      for (const [tab, words] of [[his.id, 'Created by Helper'], [its.id, `Created by ${lead.alias ? `@${lead.alias}` : lead.name}`], [his.id, 'Created by Helper']]) await link(`laki://ws/${cw.id}?tab=${tab}`)(), await waitFor(by(words), words)
      await link(`laki://ws/${cw.id}?tab=${lead.id}`)()
      await waitFor(async () => !(await has('.status .created-by')), 'no Created by on your own tab')
      // A132: both end a turn: the agent's helper has its card and notification, the bot's has none
      const got: string[] = []
      const on = (_e: unknown, _title: string, _body: string, to: string) => void got.push(to)
      const notifyOn = (await rpc<View>('state')).settings.notifyOn ?? {} // the demo's: a finish's off
      await rpc('settingsSet', { notifyOn: { ...notifyOn, done: true } })
      ipcMain.on('notify', on)
      try {
        await nap(300)
        for (const id of [his.id, its.id]) for (const [state, payload] of [['running', { hook_event_name: 'UserPromptSubmit', prompt: 'look' }], ['done', { hook_event_name: 'Stop', last_assistant_message: 'Looked.' }]] as const) await rpc('hook', { tab: id, state, payload })
        await waitFor(async () => got.includes(its.id) && (await has(`.need[data-swipe-tab="${its.id}"]`)), "the agent's helper told")
        await nap(500)
        if (got.includes(his.id) || (await has(`.need[data-swipe-tab="${his.id}"]`))) throw new Error("the bot's helper is told to you too")
      } finally {
        ipcMain.off('notify', on)
        await rpc('settingsSet', { notifyOn })
      }
      for (const id of [his.id, its.id]) await rpc('tabClose', { id })
      await link(`laki://bots/${helper.bot}`)()
    }, '.bots-page .ai-composer'],
    // U30: its laki_delete of three of the demo's workspaces: a row each (branch → base, project, PR, what it would lose),
    // their sum over them; left unanswered (workflows' botRm ends it); after bots-board, whose Helper waits
    ['ai-bulk-delete', async () => {
      if (!helper) throw new Error('bots-work made no bot')
      const ids = (await rpc<View>('state')).workspaces.filter(w => !w.archived && w.kind === 'worktree' && w.project === helper!.project).slice(0, 3).map(w => w.id)
      await botSays(helper.bot, 'Asked.', { name: 'laki_delete', args: { ids } })
      await waitFor(() => js<boolean>("document.querySelectorAll('.ai-answer .ask-row').length >= 3"), 'three rows')
    }, () => js<boolean>("!!document.querySelector('.ai-answer .ask-verdict') && !!document.querySelector('.ai-answer .ask-row .ask-row-sub')")],
    ['workflows', async () => {
      if (helper) { // bots-work's bot and its workspace gone: the bots step starts from none (test:sheet has no bots-work: its bot stays)
        const v = await rpc<View>('state')
        for (const b of v.bots ?? []) await rpc('botRm', { id: b.id })
        for (const w of v.workspaces.filter(x => x.id === helper!.ws)) await rpc('wsRm', { id: w.id, allowLose: true })
        await rpc('settingsSet', { bots: false })
      }
      await click('[data-rail="workflows"]')()
    }, '.wf-page, .sched-empty'],
    // place more: an extension's item in the foot's ⋯ menu, with Video, Meme and Timer (ui-smoke.ts' Docs)
    ['more-menu', click('.foot-more'), () => hasText('.menu-item', 'Docs')],
    ['palette', async () => (await key('Escape')(), await key('k', true)()), '.palette-input'],
    // U145: ⌘K, Find a file and Search chats name the lit row from the box, for a screen reader, as ↓ moves it; the count said once
    ['search-spoken', async () => {
      const spoken = async (at: string, row: string) => {
        await waitFor(() => js<boolean>(`document.querySelectorAll('${at} ${row}').length > 1`), `two rows or more in ${at}`)
        await js(`document.querySelector('${at} [role="combobox"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))`)
        await waitFor(() => js<boolean>(`(([b, rows]) => rows[1].matches('.sel[aria-selected="true"]') && b.getAttribute('aria-activedescendant') === rows[1].id && document.getElementById(b.getAttribute('aria-controls')).contains(rows[1]) && !rows.some(r => r.tabIndex >= 0))([document.querySelector('${at} [role="combobox"]'), [...document.querySelectorAll('${at} ${row}')]])`), `the second row named in ${at}`)
      }
      await key('Escape')(), await waitFor(async () => !(await has('.palette-input')), 'the one before gone')
      const was = await js<string | undefined>("document.querySelector('.ws.sel')?.closest('[data-row]')?.dataset.row.slice(3)")
      const at = await named('checkout-flow')
      const files = ['quokka-1.txt', 'quokka-2.txt'].map(f => join(at.path, f)) // changes for Search chats to find
      for (const f of files) writeFileSync(f, 'a quokka\n')
      await link(`laki://ws/${at.id}`)(), await nap(500) // it closes what's open: before ⌘K
      await key('k', true)(), await spoken('.palette', '.palette-item')
      await typeIn('.palette-input', 'Search chats')
      await waitFor(() => hasText('.palette .num-sr', 'result'), 'the count said')
      await clickText('.palette-item', 'Search chats')
      await waitFor(() => has('.chat-search input'), 'Search chats')
      await typeIn('.chat-search input', 'quokka')
      await spoken('.chat-search', '.ff-item')
      await js("document.querySelector('.chat-search input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
      await waitFor(async () => !(await has('.chat-search')), 'it closed')
      await key('p', true)(), await spoken('.finder', '.ff-item')
      await js("document.querySelector('.finder input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
      await waitFor(async () => !(await has('.finder')), 'closed too')
      for (const f of files) rmSync(f)
      if (was) await link(`laki://ws/${was}`)(), await nap(500) // where the walk was
      await key('k', true)()
    }, '.palette-input'],
    // U371: New project says a folder inside another repository, and says nothing outside one
    ['new-project-inside', async () => {
      const w = await named('fix-cart-total')
      await key('Escape')(), await waitFor(async () => !(await has('.palette-input')), 'the one before gone')
      await key('k', true)(), await waitFor(() => has('.palette-input'), 'the palette')
      await typeIn('.palette-input', 'New project')
      await waitFor(() => hasText('.palette-item.sel', 'an empty folder with git'), 'New project, first')
      await clickText('.palette-item.sel', 'an empty folder with git')
      await waitFor(() => js<boolean>("document.querySelectorAll('.form input').length === 2"), 'the dialog')
      await typeIn('.form label input', w.path)
      await waitFor(() => hasText('.form [role="status"]', 'Inside another git repository'), 'the note')
      await pic('new-project-inside')
      await typeIn('.form label input', '/')
      await waitFor(async () => !(await has('.form [role="status"]')), 'none outside one')
      await clickText('.form button', 'Cancel')
      await waitFor(async () => !(await has('.form')), 'it closed')
      await key('k', true)()
    }, '.palette-input'],
    // F61: a plain switch found and turned in ⌘K, then back as it was; the palette open again
    ['palette-setting', async () => {
      await key('Escape')(), await waitFor(async () => !(await has('.palette-input')), 'the one before gone')
      await key('k', true)(), await waitFor(() => has('.palette-input'), 'the palette')
      await typeIn('.palette-input', 'turn timers')
      await waitFor(() => hasText('.palette-item.sel', 'Turn timers'), 'the setting, first')
      await js("document.querySelector('.palette-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))")
      await waitFor(async () => (await rpc<View>('state')).settings.timers === true, 'turned on')
      await rpc('settingsSet', { timers: false })
      await key('k', true)()
    }, '.palette-input'],
    // C29: the default account switched from ⌘K: the open chats still on the one before, and Restart them (not pressed:
    // later steps need their agents as they are)
    ['account-switch', async () => {
      const a = await rpc<{ id: string }>('accountAdd', { agent: 'claude', name: 'Work' })
      await waitFor(async () => !!(await rpc<View>('state')).settings.accounts?.some(x => x.id === a.id), 'the account')
      await waitFor(async () => !(await has('.palette-input')), 'the palette before gone') // its step's Escape
      await key('k', true)()
      await waitFor(() => has('.palette-input'), 'the palette')
      await typeIn('.palette-input', 'Switch Claude')
      await waitFor(() => hasText('.palette-item', 'Switch Claude Code to Work'), 'its item')
      await clickText('.palette-item', 'Switch Claude Code to Work')
      await waitFor(() => hasText('.toast', 'still on the account before'), 'the toast')
      ws.account = a as View['workspaces'][number]
    }, async () => (await hasText('.toast-undo', 'Restart them')) && (await rpc<View>('state')).settings.accountUse?.claude === ws.account.id],
    ['account-switch-back', async () => {
      await rpc('settingsSet', { accountUse: {} })
      await rpc('accountRm', { id: ws.account.id })
    }, async () => !(await rpc<View>('state')).settings.accounts?.length],
    // F5: the Preview of a workspace's dev server (localhost) has Pick; then the side panel shut again
    ['preview-pick', async () => {
      await key('Escape')()
      await js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', code: 'KeyB', metaKey: true, altKey: true, bubbles: true, cancelable: true }))")
      await waitFor(() => has('[role=tab][aria-label="Preview"]'), 'the Preview tab')
      await click('[role=tab][aria-label="Preview"]')()
    }, '.web-tools .web-pick-btn'],
    // U301: ⌘B with the Preview's page focused is Laki's; a letter there is the page's
    ['page-keys', async () => {
      const side = () => js<boolean>("!!document.querySelector('.sidebar') && document.querySelector('.sidebar').getBoundingClientRect().width > 0")
      const press = (keyCode: string, modifiers: 'meta'[] = []) => { for (const type of ['keyDown', 'keyUp'] as const) prev().sendInputEvent({ type, keyCode, modifiers }) }
      const was = await side()
      await prev().executeJavaScript("window.__keys = []; addEventListener('keydown', e => __keys.push(e.key), true)", true)
      prev().focus()
      press('B', ['meta'])
      await waitFor(async () => (await side()) !== was, 'the sidebar, by ⌘B in the page')
      prev().focus()
      press('B', ['meta'])
      await waitFor(async () => (await side()) === was, 'and back')
      press('x')
      await waitFor(async () => (await prev().executeJavaScript('__keys.join()')) === 'x', "x, and nothing else, the page's")
    }, '.web-tools .web-pick-btn'],
    // Leave or Stay: the Preview's page asks to stay (a beforeunload, after a click there: Chromium's rule): Reload asks;
    // Stay keeps the page, Leave reloads it
    ['page-leave', async () => {
      await prev().executeJavaScript("window.__stay = 1; addEventListener('beforeunload', e => { e.preventDefault(); e.returnValue = '' })", true)
      await click('.web-tools button[aria-label="Reload"]')()
    }, '.page-ask[aria-label="Leave this page?"]'],
    ['page-stay', () => clickText('.page-ask button', 'Stay'), async () => !(await has('.page-ask')) && (await prev().executeJavaScript('window.__stay')) === 1],
    ['page-left', async () => {
      await click('.web-tools button[aria-label="Reload"]')()
      await waitFor(() => has('.page-ask'), 'the ask again')
      await clickText('.page-ask button', 'Leave')
    }, async () => !(await has('.page-ask')) && (await prev().executeJavaScript('window.__stay').catch(() => 1)) === undefined],
    // A6: snapshot's SNAP in the Preview's real page: a password field said filled, never its value; a ref finds its element
    ['browser-snapshot', () => prev().executeJavaScript(`document.body.insertAdjacentHTML('beforeend', '<form><input type=password aria-label=Pass value=hunter2><button type=button>Snap it</button></form>')`, true), async () => {
      const t = snapText((await prev().executeJavaScript(`(${String(SNAP)})(${JSON.stringify(REF_ATTR)}, ${SNAP_MAX})`, true)) as Snap)
      const ref = /\[(e\d+)\] button "Snap it"/.exec(t)?.[1]
      return /textbox "Pass" type=password filled/.test(t) && !t.includes('hunter2') && !!ref && (await prev().executeJavaScript(`document.querySelector(${JSON.stringify(refSel(ref))})?.textContent`, true)) === 'Snap it'
    }],
    // U310: the live card of a minute-old step: folded, and opened by you it stays; its picture big, Esc shuts that alone
    ['agent-live', async () => {
      const id = (await rpc<{ workspaces: { id: string; archived?: boolean; kind?: string }[] }>('state')).workspaces.find(x => x.kind === 'worktree' && !x.archived)!.id
      await link(`laki://ws/${id}`)()
      const jpeg = (await w.webContents.capturePage()).resize({ width: 640 }).toJPEG(60).toString('base64')
      w.webContents.send('agent-frame', { ws: id, op: 'open shop.test/cart', url: 'http://shop.test/cart', at: Date.now() - 60_000, jpeg })
      await new Promise(ok => setTimeout(ok, 500)) // the card a step opens, and folds at once (it's a minute old)
      await waitFor(() => has('.agent-live-pill'), 'its pill')
      await click('.agent-live-pill button')()
      await waitFor(() => has('.agent-live .al-pic img'), 'the card')
      await new Promise(ok => setTimeout(ok, 1200))
      await click('.agent-live .al-pic')()
      await waitFor(() => has('.modal .zoom-pic'), 'its picture big')
      await key('Escape')()
      await waitFor(async () => !(await has('.modal')), 'the picture shut')
    }, '.agent-live .al-url'],
    // F54: the agent browser itself (main's hidden window): a page taller than it whole in one picture, one element of it,
    // its dark colors, and a mock answering in a tab opened after it
    ['agent-shots', async () => {
      const page = `<!doctype html><style>body{margin:0;height:3000px;background:#fff}@media(prefers-color-scheme:dark){body{background:rgb(1,2,3)}}#el{position:absolute;top:2500px;left:20px;width:200px;height:50px;background:red}</style><div id=el></div><span id=t></span><script>fetch('/api/x').then(r=>r.text()).then(t=>{document.getElementById('t').textContent=t+' '+matchMedia('(prefers-color-scheme:dark)').matches})</script>`
      const server = createServer((q, r) => void r.writeHead(200, { 'content-type': 'text/html' }).end(q.url === '/api/x' ? 'real' : page)).listen(0, '127.0.0.1')
      await new Promise(ok => server.once('listening', ok))
      const home = `http://localhost:${(server.address() as AddressInfo).port}/`
      const op = (o: object) => Promise.race([js<{ png?: string; text?: string; size?: string }>(`window.laki.browse(${JSON.stringify({ ws: 'smoke-shots', home, ...o })})`), nap(15_000).then(() => { throw new Error(`no answer in 15 s to ${JSON.stringify(o)}`) })])
      try {
        await op({ op: 'open', url: home })
        const box = (r: { png?: string }) => (i => `${i.width}×${i.height}`)(nativeImage.createFromBuffer(Buffer.from(r.png ?? '', 'base64')).getSize())
        const [full, el] = [await op({ op: 'screenshot', full: true }), await op({ op: 'screenshot', selector: '#el' })]
        const by = Number(/^(\d+)/.exec(box(el))?.[1]) / 200 // the display's scale
        if (full.size !== '1280×3000' || box(full) !== `${1280 * by}×${3000 * by}` || el.size !== '200×50' || !(by >= 1)) throw new Error(`the whole page: ${full.size} (${box(full)}); the element: ${el.size} (${box(el)})`)
        const red = nativeImage.createFromBuffer(Buffer.from(el.png!, 'base64')).toBitmap()
        if (!(red[2] > 200 && red[1] < 80)) throw new Error('the element, below the window, is not in its picture')
        await op({ op: 'mock', url: `${home}api/x`, text: 'mocked' })
        await op({ op: 'emulate', text: 'dark' })
        await op({ op: 'tabs', act: 'new', url: home })
        await op({ op: 'tabs', act: 'select', n: 2 })
        const said = (await op({ op: 'text' })).text?.trim()
        if (said !== 'mocked true') throw new Error(`a tab opened after the mock and the theme says ${said}`)
      } finally {
        server.closeAllConnections()
        server.close()
      }
    }, async () => true],
    // L5: the side panel moved to its own window (its head's button): this window's panel goes, that one shows the
    // workspace's Changes (the app window's facts over BroadcastChannel); closed, the panel is back here
    ['panel-window', async () => {
      await click('.side-panel button[aria-label="Move to its own window"]')()
      const p = <T>(code: string) => (panelW && !panelW.isDestroyed() ? (panelW.webContents.executeJavaScript(code, true) as Promise<T>) : Promise.resolve(undefined))
      await waitFor(() => p<boolean>("!!document.querySelector('.panel-window .side-panel [role=tab][aria-selected=true]')"), 'the panel in its own window', 15000)
      await p("document.querySelector('.panel-window [role=tab][aria-label=\"Changes\"]')?.click()")
      await waitFor(() => p<boolean>("!!document.querySelector('.panel-window .side-panel :is(.sp-row, .sp-change)')"), "its Changes' files", 15000)
      await nap(500) // its page's fade in
      if (panelW && !panelW.isDestroyed()) writeFileSync(join(dir, 'panel-window.png'), (await panelW.webContents.capturePage()).toPNG())
    }, async () => !(await has('.side-panel'))],
    ['panel-back', async () => panelW?.close(), async () => (!panelW || panelW.isDestroyed()) && (await has('.side-panel'))],
    // E32: a PR's report draws nothing until it's opened; U185: Files' search ranks and marks as ⌘P does
    ['arts-shut', async () => {
      writeFileSync(join(dataDir(), '../gh/artifacts.json'), JSON.stringify([{ number: 1, name: 'Bundle size', type: 'generic', body: '**+2 KB**', commit_oid: 'abc123', updated_at: '2026-12-15T12:00:00Z', updated_by_actor: { login: 'ci-bot' } }]))
      await click('.side-panel [role=tab][aria-label="Changes"]')()
      await clickText('.side-panel button', 'Artifacts')
      await waitFor(() => has('.pr-art summary'), 'its report', 15000)
    }, async () => !(await has('.pr-art-md'))],
    ['arts-open', click('.pr-art summary'), () => hasText('.pr-art-md', '+2 KB')],
    ['files-find', async () => {
      await clickText('.side-panel button', '← Changes')
      await click('.side-panel [role=tab][aria-label="Files"]')()
      await waitFor(() => has('.side-panel .sp-tools input'), 'its search')
      await typeIn('.side-panel .sp-tools input', 'crtjs')
    }, () => js<boolean>("(r => !!r && /cart\\.js/.test(r.textContent) && r.querySelectorAll('b').length === 5)(document.querySelector('.side-panel .sp-tree .sp-row .sp-name'))")],
    ['files-back', async () => (await typeIn('.side-panel .sp-tools input', ''), await click('.side-panel [role=tab][aria-label="Changes"]')()), '.side-panel :is(.sp-row, .sp-change)'],
    // V109: a failing check's log opens at its first error, F8 to the next; the file it names opens at its line
    ['ci-log', async () => {
      const ws = (await named('fix-cart-total')).id
      await link(`laki://ws/${ws}`)()
      if (!(await has('.side-panel'))) await js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', code: 'KeyB', metaKey: true, altKey: true, bubbles: true, cancelable: true }))")
      await waitFor(() => has('.side-panel [role=tab][aria-label="Info"]'), 'the panel')
      await click('.side-panel [role=tab][aria-label="Info"]')()
      await waitFor(() => hasText('.side-panel button.pr-send', 'Log'), "the failing check's Log")
      await clickText('.side-panel button.pr-send', 'Log')
      await waitFor(() => hasText('.ci-log .ci-err.on', 'total rounds to cents'), 'the first error')
      await js("document.querySelector('.ci-log').dispatchEvent(new KeyboardEvent('keydown', { key: 'F8', bubbles: true, cancelable: true }))")
      await waitFor(() => hasText('.ci-log-at ~ .row [role=status]', 'error 2 of'), 'the next one')
      await waitFor(() => has('.ci-log .ci-ref'), 'the file it names')
    }, () => js<boolean>("!!document.querySelector('.ci-log .sg-green') && document.querySelector('.ci-log').scrollWidth <= document.querySelector('.ci-log').clientWidth + 1")],
    ['ci-log-file', click('.ci-log .ci-ref'), async () => !(await has('.ci-log')) && (await has('.side-panel .preview, .preview'))],
    ['ci-log-off', async () => (await key('Escape')(), await click('.side-panel [role=tab][aria-label="Changes"]')()), '.side-panel :is(.sp-row, .sp-change)'],
    ['preview-shut', () => js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', code: 'KeyB', metaKey: true, altKey: true, bubbles: true, cancelable: true }))"), async () => !(await has('.web-tools'))],
    // V9: behind another app the accent's fills and the picked row go neutral (the status colors don't); then back
    ['inactive', async () => (await key('Escape')(), w.webContents.send('front', false)), () => js<boolean>("document.documentElement.classList.contains('away') && getComputedStyle(document.querySelector('.app')).getPropertyValue('--accent').trim() !== getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()")],
    ['active', async () => w.webContents.send('front', true), () => js<boolean>("!document.documentElement.classList.contains('away')")],
    // Q1: the quick bar (its laki:// link), a line typed and sent: a new workspace in the demo's project, the bar gone
    ['quick-bar', async () => {
      before = (await rpc<View>('state')).workspaces.filter(x => !x.archived).length
      openLink('laki://quick')
      const q = <T>(code: string) => (quickW && !quickW.isDestroyed() ? (quickW.webContents.executeJavaScript(code, true) as Promise<T>) : Promise.resolve(undefined))
      await waitFor(() => q<boolean>("!!document.querySelector('.quick-bar textarea') && !!document.querySelector('.quick-chip')?.textContent.includes('New workspace in')"), 'the quick bar')
      // U187: its chip's list, whole in the window; Esc closes the list alone
      await q("document.querySelector('.quick-chip').click()")
      await waitFor(() => q<boolean>("(r => !!r && r.top >= 0 && r.bottom <= innerHeight && r.height > 60)(document.querySelector('.menu')?.getBoundingClientRect())"), 'its list, not clipped')
      if (quickW && !quickW.isDestroyed()) writeFileSync(join(dir, 'quick-bar-list.png'), (await quickW.webContents.capturePage()).toPNG())
      await q("document.querySelector('.menu').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))")
      await waitFor(() => q<boolean>("!document.querySelector('.menu') && !document.querySelector('.quick-bar.listed')"), 'the list closed, the bar still there')
      await q(`(e => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, 'Add a dark mode toggle'); e.dispatchEvent(new Event('input', { bubbles: true })) })(document.querySelector('.quick-bar textarea'))`)
      await nap(200)
      if (quickW && !quickW.isDestroyed()) writeFileSync(join(dir, 'quick-bar-window.png'), (await quickW.webContents.capturePage()).toPNG()) // its own window: the main one's screenshot doesn't have it
      await q("document.querySelector('.quick-bar button.primary').click()")
    }, async () => (!quickW || quickW.isDestroyed()) && (await rpc<View>('state')).workspaces.filter(x => !x.archived).length === before + 1],
    // Q7: show and tell, its screencapture skipped (a stub picture: the app's icon): the quick bar with the picture in
    // it and its hint, then Esc drops both
    ['show-and-tell', async () => {
      tellWith(readFileSync(join(RENDERER, 'icon-192.png')).toString('base64'))
      const q = <T>(code: string) => (quickW && !quickW.isDestroyed() ? (quickW.webContents.executeJavaScript(code, true) as Promise<T>) : Promise.resolve(undefined))
      await waitFor(() => q<boolean>("!!document.querySelector('.quick-bar .prompt-image img') && !!document.querySelector('.quick-tell')"), 'the picture in the quick bar')
      if (quickW && !quickW.isDestroyed()) writeFileSync(join(dir, 'show-and-tell-window.png'), (await quickW.webContents.capturePage()).toPNG())
      await q("document.querySelector('.quick-bar textarea').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
    }, async () => !quickW || quickW.isDestroyed()],
    // Q2: the talk key's pill at the pointer (no microphone opened in a smoke run): recording, who gets it; Esc drops it
    ['talk-pill', async () => {
      talk()
      const t = <T>(code: string) => (talkW && !talkW.isDestroyed() ? (talkW.webContents.executeJavaScript(code, true) as Promise<T>) : Promise.resolve(undefined))
      await waitFor(() => t<boolean>("!!document.querySelector('#talk.rec') && document.querySelector('.t-to').textContent.startsWith('→ ')"), 'the talk pill recording')
      if (talkW && !talkW.isDestroyed()) writeFileSync(join(dir, 'talk-pill-window.png'), (await talkW.webContents.capturePage()).toPNG())
      await t("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
    }, async () => !talkW || talkW.isDestroyed()],
    // Q14: a conversation's turn, no mic (a smoke run's utterance ends by itself as "smoke test"): listening, heard and
    // counted, sent (to Laki AI: no key in the demo world, so nothing read out), then listening again; Esc ends it
    ['talk-convo', async () => {
      const was = (await rpc<View>('state')).settings
      await rpc('settingsSet', { talkOn: true, talkKey: '⌃⌥⇧⌘F19', talkConvo: true, voice: { ...was.voice, engine: 'cloud' } }) // the talk key on (a key no one presses), Cloud's pill
      await waitFor(async () => floats.talkConvo === true, 'the conversation setting in main')
      talk()
      const t = <T>(code: string) => (talkW && !talkW.isDestroyed() ? (talkW.webContents.executeJavaScript(code, true) as Promise<T>) : Promise.resolve(undefined))
      await waitFor(() => t<boolean>("!!document.querySelector('#talk.rec') && document.querySelector('.t-to').textContent.startsWith('Conversation →')"), 'the conversation listening')
      await waitFor(() => t<boolean>("document.querySelector('.t-to').textContent.startsWith('Conversation · 1 ') && document.querySelector('.t-heard').textContent === '“smoke test”'"), 'its first turn heard')
      if (talkW && !talkW.isDestroyed()) writeFileSync(join(dir, 'talk-convo-window.png'), (await talkW.webContents.capturePage()).toPNG())
      await waitFor(() => t<boolean>("!!document.querySelector('#talk.rec') && document.querySelector('.t-note').textContent.startsWith('Listening')"), 'listening again')
      // B36: Broadcast mode turned on and off while it's open: the pill at once
      for (const on of [true, false]) await rpc('settingsSet', { broadcast: on }), await waitFor(() => t<boolean>(`document.documentElement.classList.contains('broadcast') === ${on}`), `Broadcast mode ${on ? 'on' : 'off'} in the pill`)
      await t("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
      await rpc('settingsSet', { talkOn: was.talkOn ?? false, talkKey: was.talkKey ?? '', talkConvo: false, voice: was.voice ?? {} })
    }, async () => !talkW || talkW.isDestroyed()],
    // U3: Get started never opened by itself; its bar opens it: the loop's five steps, the rest folded under Explore more
    ['get-started', async () => (await key('Escape')(), await click('.onboard-bar')()), async () => (await js<number>("document.querySelectorAll('.onboard > .ob-steps > .ob-step').length")) === 5 && (await has('.ob-more-head'))],
    // (a) archive with an uncommitted file: the dialog names it; (b) archived, then Undo brings it back
    ['flow-archive-asks', async () => {
      ws.dark = await named('dark-mode')
      writeFileSync(join(ws.dark.path, 'notes.txt'), 'mine\n')
      await pick(row(ws.dark.id), 'Archive workspace')
    }, () => hasText('.ask-box', 'notes.txt')],
    ['flow-archived', () => answer('Archive'), async () => (await has('.toast-undo')) && !(await has(row(ws.dark.id)))],
    ['flow-archive-undo', click('.toast-undo'), async () => (await has(row(ws.dark.id))) && !(await named('dark-mode')).archived && (await nap(1000), !(await has(`${row(ws.dark.id)} [data-fx]`)))], // V7b: its mark's effect gone after a second
    // U88: hidden for an hour, under Hidden with the time it comes back; Unhide brings it back
    ['sidebar-hidden', async () => {
      await rpc('wsHide', { ws: ws.dark.id, hours: 1 })
      await waitFor(() => has('.hidden-group .project-head'), 'the Hidden group')
      if (!(await has(`.hidden-group ${row(ws.dark.id)}`))) await click('.hidden-group .project-head')()
    }, () => has(`.hidden-group ${row(ws.dark.id)} .ws-hid`)],
    ['sidebar-unhide', click('.hidden-group .ws-unhide'), async () => !(await named('dark-mode')).hidden && !(await has('.hidden-group'))],
    // (c) the Review tab: a file reverted, then Undo
    ['flow-revert', async () => {
      ws.cart = await named('fix-cart-total')
      await click(row(ws.cart.id))()
      await nap(500) // its Review, when it was left open there
      if (!(await has('.full-review'))) await click('.review-tab')()
      await waitFor(async () => !(await has('.toast')), 'no toast left')
      await watch('.toasts', '.toast')
      await pick('.full-review .sp-row[data-tip^="src/cart.js "]', 'Revert this file')
      await answer('Revert')
    }, async () => (await has('.toast-undo')) && !cart().includes('Math.round') && (await heardIn())],
    ['flow-revert-undo', click('.toast-undo'), async () => cart().includes('Math.round')],
    // (d) F1: a kept turn (one made here when the demo's agent kept none), rewound, then the rewind undone
    // U136: its turn's card in the Reader: a file opened shows its lines under it
    // U143: the sidebar's filter by the keyboard: a tab's name finds it, ↓ marks a match, ⏎ opens it over Settings; Esc twice
    ['flow-side-filter', async () => {
      await link('laki://settings')()
      await waitFor(() => has('.settings-page'), 'Settings')
      await js("document.querySelector('.sidebar [data-key=filter], .sidebar button[aria-label^=\"Filter the workspaces\"]').click()")
      await waitFor(() => has('.side-find input'), 'the filter')
      await typeIn('.side-find input', 'checkout setup')
      await waitFor(() => js<boolean>("document.querySelectorAll('.sidebar .project-ws .ws').length === 1"), 'one match, by a tab')
      const press = (k: string) => js(`document.querySelector('.side-find input').dispatchEvent(new KeyboardEvent('keydown', { key: '${k}', bubbles: true, cancelable: true })), 0`)
      await press('ArrowDown')
      await waitFor(() => has('.sidebar .ws.find-at'), 'marked')
      await press('Enter')
    }, async () => !(await has('.settings-page')) && (await js<boolean>("document.querySelector('.ws.find-at')?.classList.contains('sel') && document.querySelector('.side-find input').getAttribute('aria-activedescendant') === document.querySelector('.ws.find-at').id"))],
    ['flow-side-filter-off', async () => {
      const esc = () => js("document.querySelector('.side-find input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })), 0")
      await esc()
      await waitFor(() => js<boolean>("document.querySelector('.side-find input')?.value === ''"), 'emptied')
      await esc()
    }, async () => !(await has('.side-find'))],
    // F79: a project's page by its name in ⌘K, first in the list
    ['flow-palette-place', async () => {
      await key('k', true)()
      await waitFor(() => has('.palette-list'), '⌘K')
      await typeIn('.palette input', 'shop')
      await waitFor(() => js<boolean>("document.querySelector('.palette-item')?.textContent.startsWith('Project: shop') ?? false"), 'its page, first')
      await js("document.querySelector('.palette input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })), 0")
    }, async () => !(await has('.palette-list')) && (await hasText('.main h2, .main h1', 'shop'))],
    // U140: ⌘2 with Settings over the terminals: the page goes, that tab's shown
    ['flow-digit-page', async () => {
      ws.co = await named('checkout-flow')
      await click(row(ws.co.id))()
      await waitFor(() => js<boolean>("document.querySelectorAll('[data-tabbar] .tab').length > 1 && !!document.querySelector('.review-tab')"), 'two tabs, the review first (its diff scanned: ⌘1 moves then)')
      await key('1', true)()
      await waitFor(() => js<boolean>("document.querySelector('[data-tabbar] .tab').classList.contains('sel')"), 'the first')
      await link('laki://settings')()
      await waitFor(() => has('.settings-page'), 'Settings')
      await key('2', true)()
    }, async () => !(await has('.settings-page')) && (await js<boolean>("document.querySelectorAll('[data-tabbar] .tab')[1].classList.contains('sel')"))],
    ['flow-digit-back', () => js("[...document.querySelectorAll('[data-tabbar] .tab')].find(e => e.textContent.includes('claude'))?.click()"), () => js<boolean>("document.querySelector('[data-tabbar] .tab.sel')?.textContent.includes('claude') ?? false")],
    ['flow-turn-file', async () => {
      if (await has('.full-review')) await click('.review-tab')()
      ws.co = await named('checkout-flow')
      await click(row(ws.co.id))()
      const tab = (await rpc<View>('state')).tabs.find(t => t.workspace === ws.co.id && t.kind === 'agent')!
      if (!(await rpc<unknown[]>('turnList', { tab: tab.id })).length) {
        await rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'add pay()' } }) // a turn as claude's hooks say it
        await nap(1000) // its snapshot first
        writeFileSync(checkout(), 'export const pay = () => true\n')
        await rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
        await waitFor(async () => (await rpc<unknown[]>('turnList', { tab: tab.id })).length, 'a kept turn')
      }
      await readAs('Reader')
      await waitFor(() => has('.rd-turn button.rd-turn-file'), "its turn's card")
      await click('.rd-turn button.rd-turn-file')()
    }, async () => (await has('.rd-turn-peek .sp-diff .dl-add')) && (await js<boolean>("document.querySelector('.rd-turn button.rd-turn-file').getAttribute('aria-expanded') === 'true'"))],
    ['flow-rewind', async () => {
      await readAs('terminal')
      await waitFor(() => has('.sb-turns'), "its Turns in the status bar")
      await click('.sb-turns')()
      await waitFor(() => hasText('.menu-item', '#'), 'its turns, newest first')
      await js(`document.querySelector('.menu-item')?.click()`) // the newest: its actions beside
      await waitFor(() => hasText('.menu-item', 'Rewind files'), 'Rewind in its menu')
      await clickText('.menu-item', 'Rewind files')
      await answer('Rewind')
    }, async () => !existsSync(checkout()) && (await rpc<{ rewind?: boolean }[]>('turnList', { tab: (await rpc<View>('state')).tabs.find(t => t.workspace === ws.co.id && t.kind === 'agent')!.id })).some(t => t.rewind)],
    ['flow-rewind-undo', async () => {
      await click('.sb-turns')()
      await waitFor(() => hasText('.menu-item', '· rewind'), 'the rewind, newest')
      await clickText('.menu-item', '· rewind')
      await waitFor(() => hasText('.menu-item', 'Undo this rewind'), 'Undo in its menu')
      await clickText('.menu-item', 'Undo this rewind')
      await answer('Undo the rewind')
    }, async () => existsSync(checkout())],
    // (e) a green PR merged from ⌘K: the fake gh's log has the merge
    ['flow-merge', async () => {
      const w = await named('checkout-flow')
      writeFileSync(join(process.env.HOME ?? '', 'gh', `pr-${w.branch!.replace(/\//g, '_')}.json`), JSON.stringify({ number: 63, state: 'OPEN', url: 'https://github.com/acme/shop/pull/63', title: 'One-page checkout', author: { login: 'ann' }, isDraft: false, headRefOid: 'fed321', reviewDecision: 'APPROVED', mergeable: 'MERGEABLE', mergeStateStatus: 'CLEAN', reviews: [], body: '', statusCheckRollup: [{ __typename: 'CheckRun', name: 'test', status: 'COMPLETED', conclusion: 'SUCCESS' }] }))
      await rpc('prRefresh', {}).catch(() => {})
      await waitFor(async () => (await named('checkout-flow')).pr?.checks === 'pass', 'its PR green', 20000)
      await click(row(w.id))()
      await key('k', true)()
      await waitFor(() => has('.palette-input'), 'the palette')
      await typeIn('.palette-input', 'Merge')
      await waitFor(() => hasText('.palette-item', 'Merge #63'), 'Merge #63 in ⌘K')
      await clickText('.palette-item', 'Merge #63')
      await answer('Squash and merge')
    }, async () => /gh pr merge/.test(fakeLog())],
    // U8: two agents ask to run npm test: Needs you's Allow all lists it once with both names, then answers both
    ['allow-all-asks', async () => {
      await key('Escape')()
      said = await sayText()
      const v = await rpc<View>('state')
      const ids = ['fix-cart-total', 'checkout-flow'].map(n => v.workspaces.find(x => x.name === n || x.id === n)!.id)
      // a claude tab of its own in each (the demo's have prompts of their own going in), started before it's asked
      const agents = await Promise.all(ids.map(id => rpc<{ id: string }>('tabNew', { ws: id, preset: 'claude' }).then(t => t.id)))
      for (const id of agents) await claudeUp(id)
      for (const id of agents) await rpc('send', { target: id, text: 'perm bash :: npm test' })
      await waitFor(() => hasText('.needs-allow-all', 'Allow all (2)'), 'Allow all (2) in Needs you')
      await click('.needs-allow-all')()
      await waitFor(() => has('.ask-box'), 'its confirm')
    }, async () => (await js<number>(`[...document.querySelectorAll('.ask-box *')].filter(e => !e.children.length && e.textContent.trim() === 'Bash: npm test').length`)) === 1 && (await hasText('.ask-box', 'fix-cart-total')) && (await hasText('.ask-box', 'checkout-flow'))],
    // screen readers: App's live region (announce.ts) said the asks, in other words than before them
    ['say-asks', async () => {}, async () => (t => t !== said && /(fix-cart-total|checkout-flow) needs you/.test(t))(await sayText())],
    ['allow-all-answered', () => answer('Allow all (2)'), async () => !(await rpc<View>('state')).tabs.some(t => t.status === 'waiting' && t.ask?.what === 'npm test')],
    // Labs' New Window (main's moreWin): a second app window, both drawn (each its own sidebar's rows), then closed: the
    // first stays
    // U29: the shop's three picked (⌘-click: fix-cart-total dirty with its open PR, checkout-flow merged by flow-merge,
    // dark-mode), the pick bar's Delete: a row each, the sum over them; then its Archive; Esc leaves each
    ['bulk-delete', async () => {
      const v = await rpc<View>('state')
      const ids = ['fix-cart-total', 'checkout-flow', 'dark-mode'].flatMap(n => v.workspaces.filter(w => (w.name === n || w.id === n) && !w.archived).map(w => w.id)) // as named() finds them
      if (ids.length < 2) throw new Error(`only ${ids.length} of the demo's workspaces left`)
      await click(row(ids[0]))() // the open one: the first ⌘-click picks it too
      for (const id of ids.slice(1)) await js(`document.querySelector(${JSON.stringify(row(id))})?.dispatchEvent(new MouseEvent('click', { bubbles: true, metaKey: true }))`)
      await waitFor(() => has('.pick-bar'), 'the pick bar')
      await click('.pick-bar button[aria-label^="Delete them"]')()
      await waitFor(() => js<boolean>("document.querySelectorAll('.ask-box .ask-row').length >= 2"), 'its rows')
    }, () => js<boolean>("!!document.querySelector('.ask-box.wide .ask-verdict') && /\\d+ of \\d+ ticked/.test(document.querySelector('.ask-rows-head')?.textContent ?? '')")],
    ['bulk-archive', async () => {
      await key('Escape')()
      await waitFor(async () => !(await has('.ask-box')), 'the ask closed')
      await click('.pick-bar button[aria-label="Archive them"]')()
      await waitFor(() => js<boolean>("document.querySelectorAll('.ask-box .ask-row').length >= 2"), 'its rows')
    }, () => hasText('.ask-box .ask-buttons', 'Archive')],
    ['bulk-done', async () => (await key('Escape')(), await waitFor(async () => !(await has('.ask-box')), 'the ask closed'), await key('Escape')()), async () => !(await has('.pick-bar'))],
    ['new-window', async () => {
      await rpc('settingsSet', { newWindow: true })
      second = moreWin()
      await new Promise<void>(r => second!.webContents.once('did-finish-load', () => r()))
    }, async () => !!second && !second.isDestroyed() && (await second.webContents.executeJavaScript("!!document.querySelector('.sidebar .ws')", true)) && (await has('.sidebar .ws'))],
    ['new-window-closed', async () => (second?.close(), await rpc('settingsSet', { newWindow: false })), async () => !!second?.isDestroyed() && (await has('.sidebar .ws'))],
    // Desktops (Labs): on; a desktop made from the head's menu (New desktop…, its name typed), the first project moved
    // there from Main (its menu's Move to desktop ›), then Work deleted with its projects moved back to Main. An item by
    // its name at the start, a capital after it (its key letter): Work, not the rail's Workflows
    ['desktops', () => rpc('settingsSet', { desktops: true }), '.side-desk'],
    ['desktop-new', async () => {
      await click('.side-desk')()
      await waitFor(() => item('New desktop…'), 'New desktop in its menu')
      await item('New desktop…', true)
      await waitFor(() => has('.ask-field input'), 'its name field')
      await typeIn('.ask-field input', 'Work')
      await answer('Create')
    }, async () => !!(await rpc<View>('state')).desktops?.some(d => d.name === 'Work') && (await has('.side-desk[aria-label^="Desktop: Work "]'))],
    ['desktop-move', async () => {
      await click('.side-desk')()
      await waitFor(() => item('Main'), 'Main in its menu')
      await item('Main', true)
      const p = (await rpc<View>('state')).projects.find(x => !x.kind)!
      await waitFor(() => has(`[data-row="project:${p.id}"] .project-head`), 'its project')
      await pick(`[data-row="project:${p.id}"] .project-head`, 'Move to desktop')
      await waitFor(() => item('Work'), 'Work in the submenu')
      await item('Work', true)
    }, async () => (v => { const d = v.desktops?.find(x => x.name === 'Work'); return !!d && v.projects.some(x => x.desktop === d.id) })(await rpc<View>('state'))],
    ['desktop-rm', async () => {
      if (!(await has('.side-desk[aria-label^="Desktop: Work "]'))) (await click('.side-desk')(), await waitFor(() => item('Work'), 'Work in its menu'), await item('Work', true)) // the open workspace's project followed there, or not
      await waitFor(() => has('.side-desk[aria-label^="Desktop: Work "]'), 'Work as the current one')
      await click('.side-desk')()
      await waitFor(() => item('Delete…'), 'Delete in its menu')
      await item('Delete…', true)
    }, () => js<boolean>("[...document.querySelectorAll('.ask-field select option')].map(o => o.textContent).join() === 'Main' && !!document.querySelector('.ask-buttons button.primary')?.textContent?.includes('Move')")],
    // its projects moved to the dropdown's pick (Main) by Move, Work gone
    ['desktop-rm-move', () => answer('Move'), async () => (v => v.desktops?.length === 1 && !v.projects.some(x => x.desktop && x.desktop !== 'main'))(await rpc<View>('state')) && (await has('.side-desk[aria-label^="Desktop: Main "]'))],
    // with only Main: a project's menu still has Move to desktop ›, its New desktop… makes one and moves it there
    ['desktop-first', async () => {
      const p = (await rpc<View>('state')).projects.find(x => !x.kind)!
      await pick(`[data-row="project:${p.id}"] .project-head`, 'Move to desktop')
      await waitFor(() => item('New desktop…'), 'New desktop in the submenu')
      await item('New desktop…', true)
      await waitFor(() => has('.ask-field input'), 'its name field')
      await typeIn('.ask-field input', 'Home')
      await answer('Create')
    }, async () => (v => { const d = v.desktops?.find(x => x.name === 'Home'); return !!d && v.projects.find(x => !x.kind)?.desktop === d.id })(await rpc<View>('state'))],
    ['desktops-off', async () => {
      const d = (await rpc<View>('state')).desktops?.find(x => x.name === 'Home')
      if (d) await rpc('desktopRm', { id: d.id, to: 'main' })
      await rpc('settingsSet', { desktops: false })
    }, async () => !(await has('.side-desk'))],
    // Q4: a waiting agent answered from its edge bubble: the bubbles shown (Laki behind another app), its circle's click
    // (main's pinGo, as floater-click: a synthetic pointer can't capture), the pinned card's first option
    ['bubble-answer', async () => {
      const v = await rpc<View>('state')
      const id = v.workspaces.find(x => x.name === 'checkout-flow' || x.id === 'checkout-flow')!.id
      const t = (await rpc<{ id: string }>('tabNew', { ws: id, preset: 'claude' })).id
      await claudeUp(t)
      await rpc('send', { target: t, text: 'perm bash :: npm run lint' })
      await waitFor(async () => floats.items.some(x => x.tab === t && x.status === 'waiting'), 'its bubble waiting')
      setFront(false)
      await waitFor(async () => !!card && !card.isDestroyed(), 'the card window')
      await nap(300)
      pinGo({ kind: 'click', tab: t, waiting: true })
      const c = <T>(code: string) => (card && !card.isDestroyed() ? (card.webContents.executeJavaScript(code, true) as Promise<T>) : Promise.resolve(undefined))
      await waitFor(() => c<boolean>("!!document.querySelector('#card.pinned [data-n]') && document.querySelector('#card.pinned .pin-what').textContent.includes('npm run lint')"), 'the pinned card with its options')
      writeFileSync(join(dir, 'bubble-answer-window.png'), (await card!.webContents.capturePage()).toPNG())
      await c("document.querySelector('#card.pinned [data-n]').click()")
      ws.answered = { id: t } as View['workspaces'][number]
    }, async () => !(await rpc<View>('state')).tabs.some(t => t.id === ws.answered.id && t.status === 'waiting') && !pinned.tab],
    // Q9: text and a picture (a synthetic DataTransfer: no file of its own, so it's saved) dropped on that circle: its
    // card pins with them, a line said, ⏎: the agent's terminal has it
    ['bubble-drop', async () => {
      const t = ws.answered.id
      await waitFor(async () => floats.items.some(x => x.tab === t) && !!floater && !floater.isDestroyed(), 'its bubble')
      const b = <T>(code: string) => (floater && !floater.isDestroyed() ? (floater.webContents.executeJavaScript(code, true) as Promise<T>) : Promise.resolve(undefined))
      await waitFor(() => b<boolean>(`!!document.querySelector('.fl-dot[data-tab="${t}"]')`), 'its circle')
      const png = readFileSync(join(RENDERER, 'icon-192.png')).toString('base64')
      await b(`(() => { const dt = new DataTransfer(); dt.setData('text/plain', 'see the header'); dt.items.add(new File([Uint8Array.from(atob(${q(png)}), c => c.charCodeAt(0))], 'shot.png', { type: 'image/png' })); const el = document.querySelector('.fl-dot[data-tab="${t}"]'); el.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true })); el.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`)
      const c = <T>(code: string) => (card && !card.isDestroyed() ? (card.webContents.executeJavaScript(code, true) as Promise<T>) : Promise.resolve(undefined))
      await waitFor(() => c<boolean>("!!document.querySelector('#card.pinned .drop-what .mono')"), 'the card with what was dropped')
      writeFileSync(join(dir, 'bubble-drop-window.png'), (await card!.webContents.capturePage()).toPNG())
      await c(`(e => { e.value = 'make it like this'; e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })) })(document.querySelector('#card.pinned input'))`)
    }, async () => !pinned.tab && (await rpc<string>('screen', { target: ws.answered.id, lines: 30 })).includes('make it like this')],
    // S59: Broadcast mode reaches the bubbles' windows: an ask whose command holds a fake token, its card pinned: the card
    // window's laki-broadcast highlight covers it; answered, Broadcast mode off again
    ['bubble-broadcast', async () => {
      const t = ws.answered.id
      await rpc('settingsSet', { broadcast: true })
      await rpc('send', { target: t, text: 'perm bash :: curl -d token=fake9not9real9Q8zr2LmX localhost' })
      await waitFor(async () => floats.items.some(x => x.tab === t && x.status === 'waiting') && floats.bc === true, 'its bubble waiting, Broadcast mode on')
      setFront(false)
      await waitFor(async () => !!card && !card.isDestroyed(), 'the card window')
      await nap(300)
      pinGo({ kind: 'click', tab: t, waiting: true })
      const c = <T>(code: string) => (card && !card.isDestroyed() ? (card.webContents.executeJavaScript(code, true) as Promise<T>) : Promise.resolve(undefined))
      await waitFor(() => c<boolean>("!!document.querySelector('#card.pinned .pin-what')?.textContent.includes('fake9not9real')"), 'the pinned card with the token')
      await waitFor(() => c<boolean>("(CSS.highlights.get('laki-broadcast')?.size ?? 0) > 0"), 'the token covered in the card window')
      writeFileSync(join(dir, 'bubble-broadcast-window.png'), (await card!.webContents.capturePage()).toPNG())
      await c("document.querySelector('#card.pinned [data-n]').click()")
      // B30: a card on screen too (ask.html, the Inbox's page as well), as it's drawn; off: as before, at once
      const k = <T>(code: string) => (cardWin && !cardWin.isDestroyed() ? (cardWin.webContents.executeJavaScript(code, true) as Promise<T>) : Promise.resolve(undefined))
      addCard({ key: 'bc', tab: '', ask: false, tone: 'info', at: Date.now(), title: 'A key', body: 'curl -d token=fake9not9real9Q8zr2LmX localhost', actions: [] })
      await waitFor(() => k<boolean>("document.body.textContent.includes('fake9not9real') && (CSS.highlights.get('laki-broadcast')?.size ?? 0) > 0"), 'the token covered on a card')
      await rpc('settingsSet', { broadcast: false })
      await waitFor(() => k<boolean>("document.body.textContent.includes('fake9not9real') && !CSS.highlights.get('laki-broadcast')"), 'the card uncovered as Broadcast mode goes off')
      dropCards(x => x.key !== 'bc')
    }, async () => !pinned.tab && !(await rpc<View>('state')).tabs.some(t => t.id === ws.answered.id && t.status === 'waiting')],
    ['bubble-front', async () => setFront(true), async () => !floater?.isVisible()],
    // U5: the Ship sheet on dark-mode (notes.txt uncommitted, its PR #42 open): its file with a box, the PR's title
    // drafted, Push to PR (the main button follows the PR)
    // R366: a failed teardown says so; Show log opens its output, unfolded
    ['script-log', async () => {
      const project = (await named('fix-cart-total')).project
      const was = (await rpc<View>('state')).projects.find(p => p.id === project)!.config ?? {}
      await rpc('projectSet', { id: project, config: { ...was, teardown: 'echo the database is still up; exit 3' } })
      const made = await rpc('wsNew', { project, preset: 'none', name: 'teardown-fails' })
      await rpc('wsRm', { id: made.id })
      await rpc('projectSet', { id: project, config: was })
      await waitFor(() => hasText('.toast', 'teardown-fails: teardown failed (exit 3)'), 'its toast')
      await clickText('.toast button', 'Show log')
      await waitFor(() => hasText('.log-run[open] .log-line', 'the database is still up'), 'its output')
    }, async () => (await key('Escape')(), await waitFor(async () => !(await has('.log-run')), 'closed'), true)],
    ['ship-sheet', async () => {
      await key('Escape')()
      ws.dark ??= await named('dark-mode')
      if (!existsSync(join(ws.dark.path, 'notes.txt'))) writeFileSync(join(ws.dark.path, 'notes.txt'), 'mine\n') // flow-archive-asks' (these steps alone)
      await click(row(ws.dark.id))()
      await waitFor(() => has('.tabbar [aria-label^="Ship:"]'), 'the Ship button')
      await click('.tabbar [aria-label^="Ship:"]')()
    }, async () => (await hasText('.ship-file', 'notes.txt')) && (await js<string>("document.querySelector('.ship-form input')?.value ?? ''")) !== '' && (await hasText('.ship button.primary', 'Push to PR'))],
    // U150: the description as GitHub draws it, then its field again with your words
    ['ship-preview', async () => {
      const put = (t: string) => js(`(e => (Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, ${q('')} + ${JSON.stringify(t)}), e.dispatchEvent(new Event('input', { bubbles: true })), 0))(document.querySelector('.ship-field'))`)
      await waitFor(async () => !(await has('.ship-form')), 'the sheet closed')
      await click('.tabbar [aria-label^="Ship:"]')()
      await waitFor(() => has('.ship-field'), 'the sheet again')
      const was = await js<string>("document.querySelector('.ship-field').value")
      await put('## What changed\n\n- The queue counts <b>all</b>\n')
      await clickText('.ship-body-head button', 'Preview')
      await waitFor(() => hasText('.ship-preview h2', 'What changed'), 'its heading')
      if (await has('.ship-preview b') || !(await hasText('.ship-preview li', '<b>all</b>'))) throw new Error('raw HTML drawn')
      await clickText('.ship-body-head button', 'Write')
      await put(was)
      await click('.ship-sheet [aria-label="Close (Esc)"]')()
    }, async () => !(await has('.ship-preview'))],
    // U188: a base picked from the branches; one the remote hasn't is said and holds Open PR only (this one has its PR: Push stays)
    ['ship-base', async () => {
      await waitFor(async () => !(await has('.ship-form')), 'the sheet closed')
      await click('.tabbar [aria-label^="Ship:"]')()
      await waitFor(() => has('.ship-base > button:not(:disabled)'), 'its base')
      const was = await js<string>("document.querySelector('.ship-base > button > span').textContent")
      await click('.ship-base > button')()
      await waitFor(async () => (await hasText('.menu', 'Another branch by name')) && (await hasText('.menu', 'main')), 'the branches')
      await nap(250)
      await pic('ship-base')
      await key('Escape')()
      await waitFor(async () => !(await has('.menu')), 'the menu closed')
      if ((await js<string>("document.querySelector('.ship-base > button > span')?.textContent ?? ''")) !== was) throw new Error('Esc in the menu closed the sheet or changed its base')
      await click('.ship-sheet [aria-label="Close (Esc)"]')()
    }, async () => !(await has('.ship-form'))],
    // U103: a title typed, the sheet closed and opened again: it's there, said so; Use the draft: Laki's again
    ['ship-again', async () => {
      const title = '.ship-form input[placeholder^="From the commits"]'
      const open = async () => (await waitFor(async () => !(await has('.ship-form')), 'the sheet closed'), await click('.tabbar [aria-label^="Ship:"]')(), await waitFor(() => js<boolean>(`!!document.querySelector(${q(title)})?.value`), 'its draft'))
      await open()
      const was = await js<string>(`document.querySelector(${q(title)}).value`)
      await typeIn(title, 'My own title')
      await click('.ship-file input[type=checkbox]')()
      await key('Escape')(), await nap(150), await key('Escape')() // words typed: the first one asks
      await open()
      await waitFor(() => js<boolean>(`document.querySelector(${q(title)})?.value === 'My own title' && document.querySelector('.ship-file input[type=checkbox]')?.checked === false`), 'your title and the file left out')
      await clickText('.ship-again button', 'Use the draft')
      await waitFor(() => js<boolean>(`document.querySelector(${q(title)})?.value === ${q(was)}`), "Laki's title")
    }, async () => !(await has('.ship-again')) && (await js<boolean>("document.querySelector('.ship-file input[type=checkbox]').checked"))],
    // V106: the sheet stays and shows the ship's steps: a pre-commit hook that fails stops it there (its push would go
    // nowhere all the same), its last line said; Back to the form, your words still in it
    ['ship-steps', async () => {
      const repo = (await rpc<View>('state')).projects.find(p => p.id === ws.dark.project)!.path
      const git = (...a: string[]) => spawnSync('git', ['-C', repo, ...a])
      const hook = join(repo, '.git/hooks/pre-commit')
      git('config', 'remote.origin.pushurl', join(repo, 'nowhere'))
      mkdirSync(join(repo, '.git/hooks'), { recursive: true })
      writeFileSync(hook, '#!/bin/sh\necho "lint: 2 problems in notes.txt"\nexit 1\n', { mode: 0o755 })
      try {
        await key('Escape')()
        await waitFor(async () => !(await has('.ship-form')), 'the last sheet gone')
        await click('.tabbar [aria-label^="Ship:"]')()
        await waitFor(() => js<boolean>("!!document.querySelector('.ship-form input')?.value && !document.querySelector('.ship button.primary').disabled"), 'its draft')
        await click('.ship button.primary')()
        await waitFor(() => hasText('.ship-steps [data-state="failed"]', 'Your hooks failed'), 'the step that failed', 30_000)
        await waitFor(() => hasText('.ship-said', 'lint: 2 problems'), 'its last line')
      } finally {
        rmSync(hook, { force: true })
        git('config', '--unset', 'remote.origin.pushurl')
      }
    }, async () => (await hasText('.ship-run-foot button', 'Show output')) && (await hasText('.ship-run-foot button', 'Copy')) && (await js<number>("document.querySelectorAll('.ship-steps > li').length")) >= 3],
    ['ship-steps-back', async () => {
      await clickText('.ship-run-foot button', 'Back to the form')
      await waitFor(() => js<boolean>(`!!document.querySelector('.ship-form input')?.value`), 'the form, its words kept')
    }, async () => !(await has('.ship-run')) && (await has('.ship-form'))],
    // Ship's Update from <base>: dark-mode one commit behind main (an empty commit on main, the stat scan's ↓1), the
    // button's merge, its chip up to date with main again, the sheet still open
    ['ship-behind', async () => {
      const repo = (await rpc<View>('state')).projects.find(p => p.id === ws.dark.project)!.path
      const r = spawnSync('git', ['-C', repo, '-c', 'user.name=Laki', '-c', 'user.email=smoke@example.invalid', 'commit', '--allow-empty', '-qm', 'On main meanwhile'], { encoding: 'utf8' })
      if (r.status !== 0) throw new Error(`git commit on main: ${r.stderr}`)
      await waitFor(async () => (await named('dark-mode')).stat?.behind === 1, 'dark-mode 1 behind main', 120_000) // the stat scan's 10 s, every 5th tick idle (a Mac untouched 10 minutes: a release's; once past 60 s): in the act, not the check's 8
    }, async () => (await named('dark-mode')).stat?.behind === 1],
    ['ship-update', async () => {
      // the sheet opened again (the bubble steps' tab focus can close the last one meanwhile), the last one faded out first
      await key('Escape')()
      await waitFor(async () => !(await has('.ship-form')), 'the last sheet gone')
      await click(row(ws.dark.id))()
      await waitFor(() => has('.tabbar [aria-label^="Ship:"]'), 'the Ship button')
      await click('.tabbar [aria-label^="Ship:"]')()
      await waitFor(() => hasText('.ship-check[data-tone="warn"] button', 'Update from'), 'Update from main in its chip')
      await clickText('.ship-check button', 'Update from')
    }, async () => (await hasText('.ship-check[data-tone="ok"]', 'Up to date with')) && (await has('.ship-file'))],
    // U11: the sidebar from the keyboard: its one tab stop, ↓ to another workspace's row, Enter opens it
    ['tree-keys', async () => {
      await key('Escape')()
      const press = async (keyCode: string) => (w.webContents.sendInputEvent({ type: 'keyDown', keyCode }), w.webContents.sendInputEvent({ type: 'keyUp', keyCode }), await nap(60))
      if ((await js<number>("document.querySelectorAll('.side-scroll [role=treeitem][tabindex=\"0\"]').length")) !== 1) throw new Error('not one tab stop in the tree')
      await js("document.querySelector('.side-scroll [role=treeitem][tabindex=\"0\"]').focus()")
      for (let i = 0; i < 12 && !(await js<boolean>("(e => !!e && e.matches('.ws[data-row]:not(.sel)'))(document.activeElement)")); i++) await press('Down')
      ws.keyed = (await named((await js<string>("document.activeElement?.dataset.row ?? ''")).slice(3)))
      await press('Enter')
    }, async () => !!ws.keyed && (await has(`.ws.sel${row(ws.keyed.id)}`))],
    // U13: What's new after an update (seenVersion another version's): one not in the notes, this version's lines and
    // its last row; versions skipped (0.75.0 seen), their range in the title; closed, it's seen: gone, not back after a reload
    ['whats-new', async () => (await key('Escape')(), await rpc('settingsSet', { seenVersion: '0.0.1' })), async () => (await has('.whats-new li')) && ((await hasText('.whats-new button', 'All changes')) || (await hasText('.whats-new button', 'more in Release notes')))],
    ['whats-new-skipped', async () => await rpc('settingsSet', { seenVersion: '0.75.0' }), async () => (await has('.whats-new li')) && (await hasText('.whats-new header b', 'New in 0.76 to '))],
    ['whats-new-once', async () => {
      await click('.whats-new header button')()
      await waitFor(async () => (await rpc<View>('state')).settings.seenVersion !== '0.75.0', 'seenVersion set')
      w.webContents.reload()
      await nap(1500)
      await waitFor(() => has('.sidebar, .welcome'), 'the window again')
    }, async () => !(await has('.whats-new'))],
    // R377: a page whose process ends says so, with Reload back to the same address
    ['browser-crashed', async () => {
      const server = createServer((_, r) => r.writeHead(200, { 'content-type': 'text/html' }).end('<title>Crash me</title><input aria-label=Note>')).listen(0, '127.0.0.1')
      await new Promise(ok => server.once('listening', ok))
      const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/crash`
      const page = () => webContents.getAllWebContents().find(x => x.getType() === 'webview' && x.getURL() === url)
      const alive = () => page()?.executeJavaScript('document.title').catch(() => undefined)
      const b = await rpc<{ id: string }>('quickNew', { kind: 'browsers', url })
      try {
        await waitFor(async () => (await link(`laki://ws/${b.id}`)(), await nap(300), (await alive()) === 'Crash me'), 'its page')
        page()!.forcefullyCrashRenderer()
        await waitFor(() => hasText('.browser-pane .note-empty', 'This page crashed'), 'the card')
        await pic('browser-crashed-card')
        await clickText('.browser-pane .note-empty button', 'Reload')
        await waitFor(async () => (await alive()) === 'Crash me' && !(await has('.browser-pane .note-empty')), 'the page again')
      } finally {
        server.close()
        await rpc('wsRm', { id: b.id })
      }
    }, async () => !(await has('.browser-pane:not(.hidden)'))],
    // F77: a browser deleted keeps its session: after a reload + › Browser › Kept opens the same address, its cookie sent
    // and its localStorage there; Kept once
    ['browser-kept', async () => {
      const cookies: string[] = []
      const server = createServer((q, r) => (q.url === '/kept' && cookies.push(q.headers.cookie ?? ''), r.writeHead(200, { 'content-type': 'text/html', 'set-cookie': 'laki_smoke=1; Max-Age=600' }).end("<title>Kept page</title><script>window.was = localStorage.kept ?? ''; localStorage.kept = 'yes'</script>"))).listen(0, '127.0.0.1')
      await new Promise(ok => server.once('listening', ok))
      const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/kept`
      const page = () => webContents.getAllWebContents().find(x => x.getType() === 'webview' && x.getURL() === url)
      const was = () => page()?.executeJavaScript('window.was').catch(() => undefined)
      const rows = async () => (await rpc<View>('state')).workspaces.filter(x => x.browser === url)
      try {
        const b = await rpc<{ id: string }>('quickNew', { kind: 'browsers', url })
        await waitFor(async () => (await link(`laki://ws/${b.id}`)(), await nap(300), (await was()) === ''), 'its page') // again until the window's view has it
        // another one deleted by its row while this one shows: this one stays on screen
        const more = [await rpc<{ id: string }>('quickNew', { kind: 'browsers', url: `${url}?2` }), await rpc<{ id: string }>('quickNew', { kind: 'browsers', url: `${url}?3` })]
        const [other, third] = more
        for (const x of more) await waitFor(() => has(row(x.id)), 'its row')
        await link(`laki://ws/${b.id}`)()
        await waitFor(() => has(`${row(b.id)}.sel`), 'the first one shown')
        await pick(row(other.id), 'Delete browser, keep session')
        await waitFor(async () => !(await has(row(other.id))), 'the other deleted')
        await nap(300)
        if (!(await has(`${row(b.id)}.sel`))) throw new Error('deleting another browser moved the window off this one')
        await rpc('wsRm', { id: third.id })
        await js("localStorage.removeItem('laki.closedPages')")
        w.webContents.reload() // the window's own copy of them too
        await nap(1500)
        await waitFor(() => has(row(b.id)), 'the window again')
        await pick(row(b.id), 'Delete browser, keep session')
        await waitFor(async () => !(await rows()).length, 'it deleted')
        w.webContents.reload()
        await nap(1500)
        const plus = '[aria-label="Add a project, a terminal or a browser"]'
        await waitFor(async () => (await hasText('.menu-item', 'Browser')) || (await js(`document.querySelector(${q(plus)})?.click()`), await nap(300), hasText('.menu-item', 'Browser')), 'the window again, its + menu')
        await clickText('.menu-item', 'Browser')
        await waitFor(() => hasText('.menu-item', '127.0.0.1'), 'it under Kept')
        await clickText('.menu-item', '127.0.0.1')
        await waitFor(async () => (await was()) === 'yes', 'the page with what it stored')
        if (cookies.at(-1) !== 'laki_smoke=1') throw new Error(`the cookie didn't come back: ${cookies.join(' | ')}`)
        const again = await rows()
        if (again.length !== 1 || (await js<number>("JSON.parse(localStorage.getItem('laki.closedPages') ?? '[]').length"))) throw new Error('not opened once')
        await rpc('wsRm', { id: again[0].id })
      } finally {
        server.close()
      }
    }, async () => true],
    // U126: the rail's Terminal with a browser open and no terminal: the empty view, no page left behind it; then two
    // terminals and a browser: a click on a terminal's row, the one shown already too, puts the keyboard in that one only
    ['term-rail', async () => {
      const v = await rpc<View>('state')
      for (const x of v.workspaces.filter(x => !x.archived && v.projects.find(p => p.id === x.project)?.kind === 'shells')) await rpc('wsRm', { id: x.id })
      const b = await rpc<{ id: string }>('quickNew', { kind: 'browsers', url: 'about:blank' })
      await waitFor(async () => (await link(`laki://ws/${b.id}`)(), await nap(300), has('.browser-pane:not(.hidden)')), 'the page') // again until the window's view has it
      await click('[data-rail="shells"]')()
      await waitFor(() => hasText('.main .empty', 'No terminals open.'), 'the empty view')
      if (await has('.browser-pane:not(.hidden)')) throw new Error('the browser stayed')
      const mk = async () => (x => ({ ...x, tab: '' }))(await rpc<{ id: string }>('quickNew', { kind: 'shells' }))
      const two = [await mk(), await mk()]
      for (const x of two) await waitFor(async () => (x.tab = (await rpc<View>('state')).tabs.find(t => t.workspace === x.id)?.id ?? ''), 'its shell')
      const type = async (text: string) => { for (const c of text) (w.webContents.sendInputEvent({ type: 'char', keyCode: c }), await nap(30)) }
      const screen = (x: { tab: string }) => rpc<string>('screen', { target: x.tab, lines: 30 })
      const said = [['one', 0], ['two', 1], ['three', 1], ['four', 0]] as const // three: the row selected already
      await click('[data-rail="browsers"]')()
      for (const [word, i] of said) {
        await click('[data-rail="shells"]')()
        await waitFor(() => has(row(two[i].id)), 'its row')
        await js("document.activeElement?.blur()")
        await click(row(two[i].id))()
        await nap(400)
        await type(word)
        await waitFor(async () => (await screen(two[i])).includes(word), `${word} in its terminal`)
        if ((await screen(two[1 - i])).includes(word)) throw new Error(`${word} reached the other terminal too`)
      }
      for (const x of [...two, b]) await rpc('wsRm', { id: x.id })
      await click('[data-rail="projects"]')()
    }, async () => true],
    // View as page: a changed HTML file of the worktree by its 🌐 in Changes: the sandboxed frame from GET /worktree,
    // its CSS and script beside it loaded (asked of the frame's own document); Back closes it
    ['view-as-page', async () => {
      await key('Escape')()
      const d = await named('dark-mode')
      mkdirSync(join(d.path, 'emails'), { recursive: true })
      writeFileSync(join(d.path, 'emails/mail.css'), 'body { font: 16px sans-serif; padding: 40px } h1 { color: rgb(1, 2, 3) }')
      writeFileSync(join(d.path, 'emails/mail.js'), 'document.title = "ran"; document.querySelector("p").textContent = "Its script ran."')
      writeFileSync(join(d.path, 'emails/welcome.html'), '<link rel="stylesheet" href="mail.css"><h1>Welcome to Shop</h1><p></p><script src="mail.js"></script><img src="https://pics.invalid/hero.png" alt="">')
      writeFileSync(join(d.path, 'PLAN.md'), '# Dark mode plan\n\n## Goals\n\nShip it.\n\n### Colors\n\nTokens first.\n\n<h2>Rollout</h2>\n\nBehind a flag.\n')
      await click(row(d.id))()
      if (!(await has('[role=tab][aria-label="Changes"]'))) await js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', code: 'KeyB', metaKey: true, altKey: true, bubbles: true, cancelable: true }))")
      await waitFor(() => has('[role=tab][aria-label="Changes"]'), 'the side panel')
      await click('[role=tab][aria-label="Changes"]')()
      await waitFor(() => has('.sp-change button[aria-label^="View as page"]'), 'its View as page', 15000)
      await click('.sp-change button[aria-label^="View as page"]')()
      await waitFor(() => has('iframe.art-frame[src*="/worktree/"]'), 'the frame')
    }, async () => {
      const f = w.webContents.mainFrame.framesInSubtree.find(f => f.url.includes('/worktree/'))
      return !!f && (await hasText('.modal button', 'Reload')) && (await f.executeJavaScript('document.title === "ran" && getComputedStyle(document.querySelector("h1")).color === "rgb(1, 2, 3)"').then(Boolean, () => false)) && (await hasText('.art-hosts', 'pics.invalid (1 image)')) // S18: its outside picture blocked, the bar says so
    }],
    // S18: Allow for this report: the bar gone, the page loaded again with the host (.invalid: no request leaves)
    ['art-allow', () => clickText('.art-hosts button', 'Allow for this report'), async () => !(await has('.art-hosts')) && (await has('iframe.art-frame[src*="/worktree/"]'))],
    // a pinch over the page enlarges it in its box, its layout as it was, and back
    ['art-pinch', async () => {
      // in the frame itself: sendInputEvent gives a wheel to the window's own page only
      const inFrame = async (by: number) => {
        const f = w.webContents.mainFrame.framesInSubtree.find(f => f.url.includes('/worktree/'))!
        for (let i = 0; i < 4; i++) await f.executeJavaScript(`dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, cancelable: true, deltaY: ${by}, clientX: 60, clientY: 40 }))`)
        await nap(300)
      }
      await inFrame(-25)
      ws.pinched = { ...(await named('dark-mode')), name: await js<string>("document.querySelector('iframe.art-frame').style.scale") }
      writeFileSync(join(dir, 'art-pinched.png'), (await w.webContents.capturePage()).toPNG())
      if (!/^\d\.\d× ✕$/.test(await js<string>("document.querySelector('.art-big > .pinch-cap')?.textContent ?? ''"))) throw new Error('no zoom capsule') // V82
      await js("document.querySelector('.art-big > .pinch-cap').click()")
      await nap(300)
      if (await has('.pinch-cap')) throw new Error('the capsule stays at 1×')
    }, async () => Number(ws.pinched?.name) > 1.2 && (await js<string>("document.querySelector('iframe.art-frame').style.scale")) === ''],
    ['view-as-page-back', () => clickText('.modal button', 'Back'), async () => !(await has('iframe.art-frame'))],
    // Outline: a Markdown file in Files, its headings under Go to heading…, a raw <h2> among them
    ['outline', async () => {
      await click('[role=tab][aria-label="Files"]')()
      await waitFor(() => hasText('.side-panel *', 'PLAN.md'), 'PLAN.md in Files', 15000)
      await js(`[...document.querySelectorAll('.side-panel *')].find(e => !e.children.length && e.textContent.trim() === 'PLAN.md')?.click()`)
      await waitFor(() => hasText('.pv-head button', 'Outline'), 'its Outline')
      await clickText('.pv-head button', 'Outline')
    }, async () => (await has('.menu .menu-filter')) && (await hasText('.menu-item', 'Rollout')) && (await hasText('.menu-item', 'Colors'))],
    // C32: an HTML file: its source first, no frame; Page: a sealed one, and a line that its own files don't load there
    ['html-page', async () => {
      await key('Escape')()
      await link(`laki://ws/${(await named('dark-mode')).id}/file?path=emails/welcome.html`)()
      await waitFor(() => hasText('.pv-head .seg button', 'Source'), 'its Source | Page')
      if (await has('.pv-page')) throw new Error('a frame before Page was picked')
      await clickText('.pv-head .seg button', 'Page')
    }, () => js<boolean>("document.querySelector('.pv-page')?.getAttribute('sandbox') === '' && !!document.querySelector('.pv-paged .muted')?.textContent.includes('load here')")],
    // the tab bar's overflow: a workspace with 9 tabs in a 1000px window shows +n, and the selected tab among the shown
    ['tab-overflow', async () => {
      const w = await named('checkout-flow')
      for (let i = 0; i < 8; i++) await rpc('tabNew', { ws: w.id, preset: 'shell' })
      await link(`laki://ws/${w.id}`)()
      await size(1000, 800)
    }, async () => (await has('.tab-list > .tab-more')) && (await has('.tab-list > .tab.sel')) && (await js<boolean>("[...document.querySelectorAll('.tab-list > .tab:not(.review-tab)')].every(t => (t.offsetWidth >= 140 || t.scrollWidth <= t.clientWidth) && t.offsetWidth <= 240) && document.querySelector('.tab-list > .review-tab')?.offsetWidth < 80"))], // the Review tab: its icon's width
    // U24: +N ▾ lists every tab, the hidden ones first, each with its state and an × to close it
    ['tab-overflow-menu', () => click('.tab-list > .tab-more')(), async () => (await hasText('.menu', 'Hidden (')) && (await hasText('.menu', 'Shown')) && (await js<boolean>("document.querySelectorAll('.menu .menu-x').length > 2"))],
    ['tab-overflow-off', async () => (await key('Escape')(), await size(1440, 900)), '.tab-list'],
    // with room, a short name keeps its own width (never stretched to --tab-min, the × right after it), and short tabs
    // fill the bar before +N (each counted at its own width): what's left is less than another tab's
    ['tab-short', async () => link(`laki://ws/${(await named('checkout-flow')).id}`)(), () => js<boolean>("(t => !!t && t.offsetWidth < 140)([...document.querySelectorAll('.tab-list > .tab')].find(t => t.textContent.includes('shell'))) && (l => !l.querySelector('.tab-more') || l.clientWidth - [...l.children].reduce((s, c) => s + c.offsetWidth, 0) < 170)(document.querySelector('.tab-list'))")],
    // a Terminals workspace: the Mac's free memory and disk in the status bar (FreeNow)
    ['terminal-free', async () => {
      const t = await rpc<{ id: string }>('quickNew', { kind: 'shells' })
      await waitFor(async () => (await link(`laki://ws/${t.id}`)(), await nap(300), has('.status .sb-free')), 'the terminal shown') // once the view has it
    }, async () => (await js<number>("[...document.querySelectorAll('.status .sb-free')].filter(e => / GB$/.test(e.textContent)).length")) === 2],
    // OSC 52: a shell's copy (printf's, as vim's or tmux's would send it) asks once, then reaches the Mac's clipboard and
    // the status bar says so; the clipboard as it was is put back
    ['osc52', async () => {
      clipWas = await clipboard.readText()
      const cw = await named('checkout-flow')
      const t = (await rpc<{ id: string }>('tabNew', { ws: cw.id, preset: 'shell' })).id
      await waitFor(async () => (await link(`laki://ws/${cw.id}?tab=${t}`)(), await nap(300), hasText('.tab-list > .tab.sel', 'shell')), 'the shell tab shown') // once the view has it
      w.focus()
      w.webContents.focus()
      await waitFor(async () => !!(await rpc<string>('screen', { target: t, lines: 5 })).trim(), 'its prompt')
      await nap(500)
      await rpc('input', { tab: t, data: "printf '\\033]52;c;%s\\007' aGkgdGhlcmU=\r" })
      await answer('Allow')
    }, async () => (clipDone ||= (await clipboard.readText()) === 'hi there' && (await hasText('.status .sb-say', 'Copied 1 line')))],
    // U68: Broadcast mode over a terminal: a fake token echoed in that shell gets an xterm bar over its cells (termBc.ts);
    // off, the bars go
    ['term-broadcast', async () => {
      await rpc('settingsSet', { broadcast: true })
      const t = await js<string>("document.querySelector('.pane.active')?.dataset.pane ?? ''")
      await rpc('input', { tab: t, data: 'echo token=fake9not9real9Q8zr2LmX\r' })
    }, () => js<boolean>("!!document.querySelector('.pane.active .xterm .bc-term')")],
    ['term-broadcast-off', () => rpc('settingsSet', { broadcast: false }), () => js<boolean>("!document.querySelector('.xterm .bc-term')")],
    // two fingers left across a Needs you card (swipe.ts: a trackpad's sideways wheel, 90px): Snooze, an hour; then
    // back, so the steps after see Needs you as it was
    ['row-swipe', async () => {
      const ids = (await rpc<View>('state')).tabs.filter(t => t.status !== 'running').map(t => t.id)
      swiped = await js<string>(`(ids => { const e = [...document.querySelectorAll('.side-scroll [data-swipe-tab]')].find(e => ids.includes(e.dataset.swipeTab)); if (!e) return ''; for (let i = 0; i < 3; i++) e.dispatchEvent(new WheelEvent('wheel', { deltaX: 30, deltaY: 0, bubbles: true })); return e.dataset.swipeTab })(${q(ids)})`)
    }, async () => !!swiped && ((await rpc<View>('state')).tabs.find(t => t.id === swiped)?.snoozed ?? 0) > Date.now()],
    ['row-swipe-off', () => rpc('tabSnooze', { tab: swiped, until: null }), async () => !(await rpc<View>('state')).tabs.find(t => t.id === swiped)?.snoozed],
    ['osc52-off', async () => clipWas !== undefined && (await clipboard.writeText(clipWas)), async () => clipWas === undefined || (await clipboard.readText()) === clipWas],
    // the phone (390×844): its bottom bar (five columns, each a finger's size, one lit, a capsule floating over the
    // bottom, in from both sides), nothing wider
    // than the screen; Projects opens the drawer over the whole width (the main area inert) with Needs you's counts, Esc
    // closes it; More's sheet has the rest and Quiet, Esc closes it
    ['phone-bar', async () => (await size(390, 844), await waitFor(() => has('.app.narrow .phone-bar'), 'the bottom bar')), () => js<boolean>("(() => { const bs = [...document.querySelectorAll('.phone-bar .pb-item')]; const r = document.querySelector('.phone-bar').getBoundingClientRect(); return bs.length === 5 && bs.every(b => (x => x.width >= 44 && x.height >= 44)(b.getBoundingClientRect())) && document.querySelectorAll('.phone-bar [aria-current=page]').length === 1 && r.bottom < innerHeight && innerHeight - r.bottom <= 40 && r.left >= 8 && innerWidth - r.right >= 8 && document.scrollingElement.scrollWidth <= innerWidth })()")],
    ['phone-drawer', click('.phone-bar .pb-item'), () => js<boolean>("(() => { const s = document.querySelector('.sidebar')?.getBoundingClientRect(); return !!s && Math.abs(s.width - innerWidth) < 1 && document.querySelector('main.main').inert && (!document.querySelector('.needs-list') || /to answer|failed|finished/.test(document.querySelector('.needs-counts')?.textContent ?? '')) && (c => !c || c.scrollWidth <= c.clientWidth)(document.querySelector('.needs-counts')) && (b => !b || b.getBoundingClientRect().left < 24)(document.querySelector('.side-head button')) })()")], // Needs you's counts whole (their own line, never cut); the sidebar's button at its left, no traffic lights' room
    ['phone-drawer-esc', key('Escape'), async () => !(await has('.sidebar')) && !(await js<boolean>("document.querySelector('main.main').inert"))],
    ['phone-more', click('.phone-bar .pb-item:last-child'), async () => (await hasText('.phone-sheet .ps-row', 'Settings')) && (await has('.phone-sheet .ps-quiet button'))],
    ['phone-more-esc', key('Escape'), async () => !(await has('.phone-sheet'))],
    // the phone's review: its thumb bar (Previous, Viewed n/total, Comment, Next) whole on the screen, over the bottom bar
    ['phone-review', async () => (await link(`laki://ws/${ws.co.id}`)(), await waitFor(() => has('.review-tab'), 'its Review tab'), await click('.review-tab')()), () => js<boolean>("(() => { const b = document.querySelector('.full-review .fr-thumb-bar'); if (!b) return false; const r = b.getBoundingClientRect(), p = document.querySelector('.phone-bar')?.getBoundingClientRect(); return b.querySelectorAll('button').length === 4 && /Viewed \\(\\d+\\/\\d+\\)|Ship|Merge|Next workspace|Open PR|Push/.test(b.textContent) && r.left >= 0 && r.right <= innerWidth && r.height > 0 && (!p || r.bottom <= p.top + 1) })()")],
    // W33: the phone's workflow editor (its palette hidden): + Block opens the Enter key's add-block menu, a pick adds one
    ['phone-wf-block', async () => {
      await rpc('flowSave', { id: 'smoke-phone', text: '# Smoke phone\nruns in: main\n\n## start\ninput: none\nnext: e\n\n## e\nend: success\n' })
      await link('laki://workflows/smoke-phone?source=yours')()
      await waitFor(() => has('.app.narrow .wf-add-block'), '+ Block')
      wfNodes = await js<number>("document.querySelectorAll('.wf-node').length")
      await click('.wf-add-block')()
    }, '.menu .menu-item'],
    ['phone-wf-block-add', () => js("document.querySelector('.menu .menu-item')?.click()"), async () => (await js<number>("document.querySelectorAll('.wf-node').length")) > wfNodes],
    ['phone-wf-off', async () => (await key('Escape')(), await rpc('flowRm', { id: 'smoke-phone', source: 'yours' }).catch(() => {})), async () => !(await has('.menu'))],
    // T8: the phone's layout with a notched phone's insets (set as styles.css' --safe-*, as env() would): its bottom
    // bar's buttons end 34px over the bottom, clear of the home indicator; the tab bar's sidebar button starts at the left
    // inset (20px here), not past a Mac's traffic lights; then back to the desktop's
    ['phone-safe', async () => {
      await size(390, 844)
      await waitFor(() => has('.app.narrow'), 'the phone layout')
      await js("(s => [['t', 47], ['r', 0], ['b', 34], ['l', 20]].forEach(([k, v]) => s.setProperty(`--safe-${k}`, `${v}px`)))(document.documentElement.style)")
      await nap(300)
    }, () => js<boolean>("(() => { const bs = [...document.querySelectorAll('.status button, .side-foot button, .phone-bar button')].filter(b => b.getBoundingClientRect().height > 0); return bs.length > 0 && bs.every(b => b.getBoundingClientRect().bottom <= innerHeight - 34) && (x => !x || (x.left >= 20 && x.left < 44))(document.querySelector('.tabbar > .side-show')?.getBoundingClientRect()) })()")],
    ['phone-safe-off', async () => (await js("['t', 'r', 'b', 'l'].forEach(k => document.documentElement.style.removeProperty(`--safe-${k}`))"), await size(1440, 900)), () => js<boolean>("!document.querySelector('.app.narrow')")],
    // #7: the Board's other looks: every workspace as a planet around its project's sun, then as a house on its street
    ['board-map', async () => (await key('Escape')(), await link('laki://board')(), await waitFor(() => has('.seg[aria-label="Look"]'), 'the looks'), await clickText('.seg[aria-label="Look"] button', 'Map')), '.am-sky .am-planet'],
    ['board-village', () => clickText('.seg[aria-label="Look"] button', 'Village'), '.am-village .am-house'],
    ['board-look-back', () => clickText('.seg[aria-label="Look"] button', 'Board'), '.board'],
    // #10: Usage's Custom range: two days of its own, the chart and totals for exactly those
    ['usage-custom', async () => (await key('Escape')(), await link('laki://usage')(), await waitFor(() => hasText('.seg button', 'Custom'), 'Custom'), await clickText('.seg button', 'Custom')), async () => (await js<number>("document.querySelectorAll('.usage-span input[type=date]').length")) === 2],
    // V105: the chart's numbers as a table: a row a column, its totals the tooltips', in tokens too; Table shows it
    ['usage-days', async () => {
      const same = () => js<boolean>("(([rows, cols]) => rows.length > 0 && rows.length === cols.length && rows.every((r, i) => cols[i].dataset.tip.split('\\n')[0] === `${r.cells[0].textContent} · ${r.cells[1].textContent}`))([[...document.querySelectorAll('.usage-days tbody tr')], [...document.querySelectorAll('.usage-col')]])")
      await clickText('.seg button', '30 days')
      if (!(await same())) throw new Error('the table is not the chart')
      await clickText('.seg button', 'Tokens')
      await waitFor(() => hasText('.usage-days caption', 'Tokens a day by agent'), 'in tokens')
      if (!(await same())) throw new Error('not in tokens')
      await click('.usage-as-table')()
    }, async () => (await has('.usage-days:not(.num-sr)')) && (await js<boolean>("document.querySelector('.usage-days').offsetHeight > 40"))],
    // #4: Phone pushes' What a push says; #6: Simulators' Sleep
    ['push-says', async () => (await key('Escape')(), await link('laki://settings/webhook?spot=What a push says')()), () => js<boolean>("document.querySelectorAll('.seg[aria-label=\"What a push says\"] button').length === 3")],
    ['sim-sleep', link('laki://settings/simulator?spot=Sleep'), async () => (await hasText('.settings-main', 'Sleep')) && (await js<number>("document.querySelectorAll('.settings-main select').length")) >= 2],
    // #9: a star on a model in New workspace's model menu: the menu again has it under Favorites, first
    ['model-star', async () => {
      await key('Escape')()
      await link('laki://new')()
      await waitFor(() => has('.nw-pick[data-tip^="Its model"]'), 'the model picker')
      await click('.nw-pick[data-tip^="Its model"]')()
      await waitFor(() => js<boolean>("document.querySelectorAll('.menu-star').length > 1"), 'stars in the menu')
      await js("document.querySelectorAll('.menu-star')[1].click()")
      await js("(b => b?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })))(document.querySelector('.menu-backdrop'))") // the menu shut, New workspace stays
      await waitFor(async () => !(await has('.menu')), 'the menu shut')
      await waitFor(async () => !!(await rpc<View>('state')).settings.favModels?.length, 'favModels saved')
      await click('.nw-pick[data-tip^="Its model"]')()
    }, async () => (await hasText('.menu-item', 'Favorites · 1')) && (await hasText('.menu-item', 'Refresh models'))],
    ['model-star-off', async () => (await key('Escape')(), await rpc('settingsSet', { favModels: [] })), async () => !(await has('.menu'))],
    // New workspace: the row over the prompt is where it's made only; the agent and the template are in the prompt's
    // toolbar, what the template sends is the prompt card's last strip
    ['nw-template', async () => {
      await rpc('settingsSet', { templates: [{ name: 'code review', text: 'Run advanced code review for {{prompt}}' }] })
      await link('laki://new')()
      await waitFor(() => has('.nw-composer .prompt-tools .nw-pick[data-tip^="A prompt template"]'), 'the template pick')
      await js("(t => (Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, 'https://github.com/acme/shop/pull/12'), t.dispatchEvent(new Event('input', { bubbles: true }))))(document.querySelector('.nw-composer textarea'))")
      await click('.nw-composer .prompt-tools .nw-pick[data-tip^="A prompt template"]')()
      await clickText('.menu-item', 'code review')
    }, async () => (await hasText('.nw-composer > .template-preview', 'Run advanced code review for https://github.com/acme/shop/pull/12')) && (await has('.nw-composer .prompt-tools .nw-agent')) && !(await has('.nw-top .nw-agent'))],
    ['nw-template-off', async () => (await clickText('.nw-foot button', 'Clear'), await rpc('settingsSet', { templates: [] })), async () => !(await has('.template-preview'))],
    // a worktree on a branch you have: the ones no worktree has first, how far it's ahead; a taken one says where, no Create
    ['nw-branch', async () => {
      const repo = (await rpc<View>('state')).projects.find(p => p.name === 'shop')!.path
      const say = (...a: string[]) => spawnSync('git', ['-c', 'user.name=Demo', '-c', 'user.email=demo@example.com', ...a], { cwd: repo, encoding: 'utf8' }).stdout.trim()
      let tip = say('rev-parse', 'HEAD')
      for (const m of ['Lock the login form', 'Test the lock', 'Say why']) tip = say('commit-tree', 'HEAD^{tree}', '-p', tip, '-m', m)
      await git(repo, 'branch', '-f', 'feature/login-fix', tip)
      await link('laki://new')()
      await waitFor(() => has('.nw-top .nw-base'), 'the page')
      await click('.nw-top .nw-pick[data-tip^="A worktree of its own"]')()
      await waitFor(() => hasText('.menu-item', 'Existing branch'), 'Existing branch')
      await clickText('.menu-item', 'Existing branch')
      await nap(500) // the page was open before the branch was made: it reads them again now
      await click('.nw-top button[aria-label="Pick the branch"]')()
      await waitFor(async () => (await hasText('.menu', 'Checked out')) && (await hasText('.menu-item', 'in dark-mode')), 'the branches, the taken ones under a head with where')
      await nap(300) // grown whole
      writeFileSync(join(dir, 'nw-branch-menu.png'), (await w.webContents.capturePage()).toPNG())
      await clickText('.menu-item', (await named('dark-mode')).branch)
      await waitFor(async () => (await hasText('.nw-branch', 'is checked out in dark-mode')) && (await hasText('.nw-branch button', 'Open it')) && (await has('.nw-send:disabled')), 'a taken one, said')
      await nap(400) // the menu gone, drawn
      writeFileSync(join(dir, 'nw-branch-taken.png'), (await w.webContents.capturePage()).toPNG())
      // V88: typed: how many match, and ⏎ takes the first; one that isn't there warns once you leave the field
      const field = '.nw-top input[aria-label="Existing branch"]'
      await js(`document.querySelector(${q(field)}).focus()`)
      await typeIn(field, 'nothing-like-it')
      await waitFor(async () => (await hasText('.nw-branch', 'No branch matches')) && !(await has('.nw-branch.nw-warn')), 'no warning while you type')
      await js(`document.querySelector(${q(field)}).dispatchEvent(new FocusEvent('focusout', { bubbles: true }))`) // a window without the focus fires none of its own
      await waitFor(() => hasText('.nw-branch.nw-warn', 'No local branch nothing-like-it in shop.'), 'the warning after it')
      await js(`document.querySelector(${q(field)}).focus()`)
      await typeIn(field, 'login')
      await waitFor(() => hasText('.nw-branch', '1 branch matches'), 'its matches')
      await js(`document.querySelector(${q(field)}).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))`)
    }, async () => (await hasText('.nw-branch', 'Reuses feature/login-fix (3 commits ahead of main). No new branch.')) && !(await has('.nw-send:disabled'))],
    ['nw-branch-new', click('.nw-send'), async () => (await rpc<View>('state')).workspaces.some(x => x.branch === 'feature/login-fix' && x.id === 'login-fix') && !(await has('.nw-composer'))],
    ['nw-branch-off', async () => (await rpc('wsRm', { id: 'login-fix' }), await link(`laki://ws/${(await named('dark-mode')).id}`)()), async () => !(await rpc<View>('state')).workspaces.some(x => x.id === 'login-fix')],
    // @file#from-to: the range in the row and what goes in; past the file's end, said, and the file alone
    ['at-lines', async () => {
      const type = async (t: string) => (await js(`(t => (t.focus(), Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ${q(t)}), t.dispatchEvent(new Event('input', { bubbles: true }))))(document.querySelector('.nw-composer textarea'))`), await nap(150))
      const enter = () => js("document.querySelector('.nw-composer textarea').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))")
      await link('laki://new')()
      await waitFor(() => has('.nw-composer textarea'), 'the page')
      await type('see @READ#900')
      await waitFor(() => hasText('.pi-row.on .pi-off', 'the whole file goes in'), 'past its end, said')
      await enter()
      await waitFor(() => js<boolean>("document.querySelector('.nw-composer textarea').value === 'see README.md '"), 'the file alone')
      await type('see @READ#1-2')
      await waitFor(() => hasText('.pi-row.on .pi-range', ':1'), 'its range')
      writeFileSync(join(dir, 'at-lines-row.png'), (await w.webContents.capturePage()).toPNG())
      await enter()
    }, () => js<boolean>("/^see README\\.md:1(-2)? $/.test(document.querySelector('.nw-composer textarea').value)")],
    ['at-lines-off', async () => (await clickText('.nw-foot button', 'Clear'), await key('Escape')()), async () => !(await has('.nw-composer'))],
    // #2: a codex chat's subagents in the Reader: each launch a row of its own (its task, its steps, its report), one done,
    // one at work; the rollouts written as codex writes them (a child's session_meta names its parent)
    ['reader-kids', async () => {
      const dm = await named('dark-mode')
      const tab = (await rpc<View>('state')).tabs.find(t => t.workspace === dm.id && t.kind === 'agent')!
      const day = join(process.env.HOME ?? '', '.codex', 'sessions', '2026', '12', '02')
      mkdirSync(day, { recursive: true })
      const [me, k1, k2] = ['0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a50', '0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a51', '0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a52']
      const l = (type: string, payload: object) => `${JSON.stringify({ type, payload })}\n`
      const call = (name: string, a: object, id: string) => l('response_item', { type: 'function_call', name, arguments: JSON.stringify(a), call_id: id })
      const said = (id: string, out: string) => l('response_item', { type: 'function_call_output', call_id: id, output: out })
      const sh = (cmd: string, id: string) => call('shell', { command: ['bash', '-lc', cmd] }, id)
      const kid = (id: string, task: string) => l('session_meta', { id, source: { subagent: { thread_spawn: { parent_thread_id: me } } } }) + l('event_msg', { type: 'task_started' }) + l('event_msg', { type: 'user_message', message: task })
      writeFileSync(join(day, `rollout-2026-12-02T10-00-00-${me}.jsonl`), l('session_meta', { id: me }) + l('event_msg', { type: 'user_message', message: 'add a dark mode: check the tests and the docs first\n# start from `--bg`:\n```css\n:root { --bg: #111; }\n```' }) +
        l('event_msg', { type: 'agent_message', message: 'Two helpers will look first: one runs the tests, one reads the docs.' }) + call('spawn_agent', { message: 'Run the test suite and report what fails' }, 'c1') + said('c1', JSON.stringify({ agent_id: k1 })) +
        call('spawn_agent', { message: 'Read docs/ and list what mentions colors or themes' }, 'c2') + said('c2', JSON.stringify({ agent_id: k2 })) + l('event_msg', { type: 'agent_message', message: 'Waiting on both before I change any styles.' }))
      writeFileSync(join(day, `rollout-2026-12-02T10-00-05-${k1}.jsonl`), kid(k1, 'Run the test suite and report what fails') + sh('npm test', 's1') + sh('npm test -- --grep theme', 's2') + l('event_msg', { type: 'task_complete', last_agent_message: 'All 48 tests pass. None covers the theme yet: **add one for the dark palette**.' }))
      writeFileSync(join(day, `rollout-2026-12-02T10-00-06-${k2}.jsonl`), kid(k2, 'Read docs/ and list what mentions colors or themes') + sh('rg -il "color|theme" docs', 's3') + sh('sed -n 1,80p docs/styles.md', 's4'))
      await rpc('hook', { tab: tab.id, state: 'done', payload: { 'thread-id': me, 'input-messages': ['add a dark mode: check the tests and the docs first'] } })
      await waitFor(async () => (await rpc<View>('state')).tabs.find(t => t.id === tab.id)?.resumeId === me, 'its chat named')
      await link(`laki://ws/${dm.id}?tab=${tab.id}`)()
      await waitFor(() => js<boolean>(`document.querySelector('.pane.active')?.dataset.pane === ${q(tab.id)} && !!document.querySelector('.reader-switch')`), 'its Reader switch')
      await click('.reader-switch button:last-child')()
      await waitFor(() => js<boolean>("document.querySelectorAll('.rd-kid').length === 2"), 'two subagent rows', 15000)
      await js("document.querySelector('.rd-kid')?.setAttribute('open', '')")
      await pic('reader-you-code')
    }, () => js<boolean>("[...document.querySelectorAll('.rd-kid')].some(e => e.textContent.includes('At work')) && !!document.querySelector('.rd-kid-report')")],
    // V111: that message's code drawn as code (a head with Copy, no Run), its # line as typed
    ['reader-you-code', async () => {}, () => js<boolean>("(e => !!e && e.querySelector('.md-code pre')?.textContent === ':root { --bg: #111; }' && !!e.querySelector('.md-copy') && !e.querySelector('.md-run, h1') && e.innerText.includes('# start from --bg:'))(document.querySelector('.rd-you'))")],
    // C31: a run of two steps opened, then its second: what that one returned, under its line alone
    ['reader-step', async () => {
      const f = join(process.env.HOME ?? '', '.codex/sessions/2026/12/02/rollout-2026-12-02T10-00-00-0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a50.jsonl')
      const l = (payload: object) => `${JSON.stringify({ type: 'response_item', payload })}\n`
      const ran = (id: string, cmd: string, output: string) => l({ type: 'function_call', name: 'shell', arguments: JSON.stringify({ command: cmd }), call_id: id }) + l({ type: 'function_call_output', call_id: id, output: JSON.stringify({ output, metadata: { exit_code: 0 } }) })
      appendFileSync(f, ran('st1', 'npm run lint', 'no problems') + ran('st2', 'npm run typecheck', ['Found 0 errors in 48 files.', ...Array.from({ length: 29 }, (_, i) => `src/part-${i + 2}.ts`)].join('\n')))
      // V90: its turn is over: in one capsule, a click opens it
      await waitFor(() => hasText('.rd-work', '2 steps'), 'its capsule')
      await js("[...document.querySelectorAll('.rd-work')].at(-1).click()")
      await waitFor(() => hasText('.rd-tool .rd-step', 'npm run typecheck'), 'its steps')
      await nap(400)
      await js("[...document.querySelectorAll('.rd-tool')].at(-1).querySelector('summary').click()")
      await nap(300)
      await js("[...document.querySelectorAll('.rd-tool')].at(-1).querySelectorAll('.rd-step-line button')[1].click()")
    }, async () => (await hasText('.rd-tool .rd-step pre', 'Found 0 errors')) && (await js<number>("document.querySelectorAll('.rd-step pre').length")) === 1],
    // V99: that output's first 12 lines, then all of them in the chat itself (no box that scrolls), and folded again in sight
    ['reader-step-all', async () => {
      if (await hasText('.rd-step pre', 'src/part-13.ts')) throw new Error('more than its first lines')
      await clickText('.rd-step button', 'Show all 30 lines')
      await waitFor(() => hasText('.rd-step pre', 'src/part-30.ts'), 'all of it')
      if (await js<boolean>("[...document.querySelectorAll('.rd-steps, .rd-step pre')].some(e => e.scrollHeight > e.clientHeight + 1 && getComputedStyle(e).overflowY !== 'visible')")) throw new Error('a scroll in the scroll')
      await clickText('.rd-step button', 'Show less')
      await nap(400)
    }, () => js<boolean>("(b => (l => l.top >= b.top - 1 && l.bottom <= b.bottom)([...document.querySelectorAll('.rd-step-line')].at(-1).getBoundingClientRect()))(document.querySelector('.rd-step').closest('.reader-scroll').getBoundingClientRect())")],
    // U95: the pinned prompt list stays as its own empty area and its no-match row are clicked, and goes at the chat's
    ['peek-pin', async () => {
      if (!(await has('.rd-jump'))) readerSays('user_message', 'then the settings page'), readerSays('agent_message', 'Done: it follows the theme too.')
      await waitFor(() => has('.rd-jump'), 'its ▲▼ (two prompts)')
      await front(true) // till peek-use: it goes as its search loses the focus
      await click('.rd-jump button[aria-label="Your prompts"]')()
      await waitFor(() => js<boolean>("document.activeElement?.matches('.rd-peek-q')"), 'its search focused')
      if (!(await js<boolean>("(r => document.elementFromPoint(r.x - 1, r.y + 6)?.className === 'rd-peek')(document.querySelector('.rd-peek-q').getBoundingClientRect())"))) throw new Error('no empty area by its search')
      await press('.rd-peek-q', -1, 6)
      if (!(await has('.rd-peek'))) throw new Error('its padding closed it')
      await typeIn('.rd-peek-q', 'zzz')
      await waitFor(() => has('.rd-peek-none'), 'no match')
      await press('.rd-peek-none')
    }, () => js<boolean>("!!document.querySelector('.rd-peek-none') && document.activeElement?.matches('.rd-peek-q')")],
    ['peek-leave', async () => press('.reader-scroll', 30, await js<number>("document.querySelector('.reader-scroll').clientHeight - 60")), async () => !(await has('.rd-peek'))],
    // F57: the lit prompt's pencil puts it in the box, whole, the caret at its end; nothing sent; the box emptied again
    ['peek-use', async () => {
      await front(false)
      await click('.rd-jump button[aria-label="Your prompts"]')()
      await waitFor(() => has('.rd-peek li.on .rd-peek-use'), 'the lit row\'s button')
      await click('.rd-peek li.on .rd-peek-use')()
      await waitFor(() => js<boolean>("(b => !!b?.value && document.activeElement === b && b.selectionStart === b.value.length)(document.querySelector('.rd-box textarea'))"), 'the prompt in the box')
      if (await has('.rd-peek')) throw new Error('the list stays open')
      await js("(b => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(b, ''); b.dispatchEvent(new Event('input', { bubbles: true })) })(document.querySelector('.rd-box textarea'))")
    }, () => js<boolean>("document.querySelector('.rd-box textarea').value === ''")],
    // U102: scrolled up, a button back to the end; New reply once the agent said more; a click goes there and stays
    ['reader-latest', async () => {
      readerSays('user_message', 'show me every token')
      for (let i = 0; i < 40; i++) readerSays('agent_message', `Token ${i}: a color, its dark one and where it is used.`)
      await waitFor(() => hasText('.reader .rd-agent', 'Token 39'), 'a long chat')
      await nap(500)
      if (!(await js<boolean>("(s => s.scrollHeight - s.scrollTop - s.clientHeight < 2)(document.querySelector('.reader-scroll'))"))) throw new Error('it stopped short of its end') // a long answer's height comes as it's painted
      await js("document.querySelector('.reader-scroll').scrollTo(0, 0)")
    }, () => hasText('.rd-end button', 'Latest')],
    ['reader-new-reply', async () => {
      readerSays('agent_message', 'One more: the focus ring.')
      await waitFor(() => hasText('.rd-end button', 'New reply'), 'New reply')
      if (await js<boolean>("document.querySelector('.reader-scroll').scrollTop > 0")) throw new Error('it left the place you were reading')
      await click('.rd-end:not(.rd-start) button')()
      await waitFor(async () => !(await has('.rd-end:not(.rd-start)')), 'the button gone')
      readerSays('agent_message', 'And the caret.')
      await waitFor(() => hasText('.reader .rd-agent', 'And the caret.'), 'the last one')
      await nap(500)
    }, () => js<boolean>("(s => s.scrollHeight - s.scrollTop - s.clientHeight < 2)(document.querySelector('.reader-scroll')) && !document.querySelector('.rd-end:not(.rd-start)')")],
    // something long opened at the end: your scroll down through it leaves the end, so the next line doesn't take you there
    ['reader-opened', async () => {
      await click('.reader .rd-agent:last-of-type')()
      await js("document.querySelector('.reader-col').append(Object.assign(document.createElement('div'), { id: 'tall', style: 'height:2000px' }))")
      await nap(200)
      await js("document.querySelector('.reader-scroll').scrollBy(0, 300)")
      await waitFor(() => has('.rd-end:not(.rd-start)'), 'the end left')
      await js("document.querySelector('#tall').remove()")
      await nap(200)
    }, async () => !(await has('.rd-end:not(.rd-start)'))],
    // ▼ with no prompt after it: the end too
    ['reader-next-end', async () => {
      await js("document.querySelector('.reader-scroll').scrollTo(0, document.querySelector('.reader-scroll').scrollHeight - 1200)")
      await waitFor(() => has('.rd-end:not(.rd-start)'), 'scrolled up')
      await click('.rd-jump button[aria-label="Your next prompt"]')()
      await nap(600)
    }, () => js<boolean>("(s => s.scrollHeight - s.scrollTop - s.clientHeight < 2)(document.querySelector('.reader-scroll')) && !document.querySelector('.rd-end:not(.rd-start)')")],
    // U376: the window away with the chat at its end, a long answer meanwhile: back, it's at the answer's start with its New
    // line, not at its end; the button takes you there and the line goes. A short one: its end, as ever
    ['reader-since', async () => {
      const away = (on: boolean) => js(on ? "document.hasFocus = () => false; dispatchEvent(new Event('blur'))" : "delete document.hasFocus; dispatchEvent(new Event('focus'))")
      const atEnd = () => js<boolean>("(s => s.scrollHeight - s.scrollTop - s.clientHeight < 2)(document.querySelector('.reader-scroll'))")
      readerSays('user_message', 'why is the count wrong?')
      await waitFor(() => hasText('.reader .rd-you', 'why is the count wrong?'), 'your words')
      await nap(300)
      await away(true)
      readerSays('agent_message', 'A short word.')
      await waitFor(() => hasText('.reader .rd-agent', 'A short word.'), 'the short one')
      await away(false)
      await nap(400)
      if ((await has('[data-since]')) || !(await atEnd())) throw new Error('a short answer: not at its end')
      await away(true)
      readerSays('user_message', 'and the whole story?')
      readerSays('agent_message', `Found why: the queue counted only the delivered ones.${Array.from({ length: 60 }, (_, i) => `\n\nStep ${i}: what it did, and what it should do.`).join('')}`)
      await waitFor(() => hasText('.reader .rd-agent', 'Step 59'), 'the long one')
      await away(false)
      await waitFor(() => has('.rd-agent[data-since]'), 'its New line')
      await nap(500)
      if (!(await js<boolean>("(([e, b]) => e.top > b.top + 56 && e.top < b.top + b.height / 3)([document.querySelector('.rd-agent[data-since]'), document.querySelector('.reader-scroll')].map(x => x.getBoundingClientRect()))"))) throw new Error('not at its start')
    }, () => hasText('.rd-end button', 'Latest')],
    ['reader-since-end', click('.rd-end:not(.rd-start) button'), async () => !(await has('[data-since]')) && !(await has('.rd-end:not(.rd-start)'))],
    // U124: ten letters typed in the box draw none of the chat's lines again (React's props of each are the very ones
    // they were: a drawn line has new ones), a new message does
    ['reader-type', async () => {
      const write = await typesQuiet('.reader-col > .rd-you, .reader-col > .rd-agent', '.rd-box textarea')
      readerSays('agent_message', 'And the semicolon.')
      await waitFor(() => hasText('.reader .rd-agent', 'And the semicolon.'), 'a new line')
      await write('')
    }, () => js<boolean>("delete window.lakiRows && !document.querySelector('.rd-box textarea').value")],
    // U108: scrolled up, another workspace and back: the same message where it was
    ['reader-place', async () => {
      const top = () => js<string>("(t => (e => (e ? `${e.dataset.i}:${Math.round(e.getBoundingClientRect().top - t)}` : ''))([...document.querySelectorAll('.reader-scroll [data-i]')].find(e => e.getBoundingClientRect().top >= t)))(document.querySelector('.reader-scroll')?.getBoundingClientRect().top)")
      // your last prompt a little under the top, whatever the pane's size: a message that starts in view
      await js("(s => s.scrollBy(0, [...s.querySelectorAll('.rd-you')].at(-1).getBoundingClientRect().top - s.getBoundingClientRect().top - 60))(document.querySelector('.reader-scroll'))")
      await waitFor(() => has('.rd-end:not(.rd-start)'), 'scrolled up')
      await nap(300)
      const was = await top()
      if (!was) throw new Error('no message starts in view')
      await click(row((await named('checkout-flow')).id))()
      await waitFor(async () => (await top().catch(() => '')) !== was, 'the other workspace')
      await nap(300)
      await click(row((await named('dark-mode')).id))()
      const [i, y] = was.split(':').map(Number)
      await waitFor(() => js<boolean>(`Math.abs((document.querySelector('.reader-scroll [data-i="${i}"]')?.getBoundingClientRect().top ?? -999) - (document.querySelector('.reader-scroll')?.getBoundingClientRect().top ?? 0) - ${y}) < 3`), `the message of before (${was})`).catch(async e => { throw new Error(`${e instanceof Error ? e.message : e}: at ${await top()}`) })
      if (!(await has('.rd-end:not(.rd-start)'))) throw new Error('no way back to the end')
      await click('.rd-end:not(.rd-start) button')()
      await nap(600)
    }, async () => !(await has('.rd-end:not(.rd-start)'))],
    // U107: Reply on the last answer puts a strip over the box: the chat stays at its end
    ['reader-reply-end', async () => {
      const at = () => js<boolean>("(s => s.scrollHeight - s.scrollTop - s.clientHeight < 2)(document.querySelector('.reader-scroll'))")
      if (!(await at())) throw new Error('not at its end before')
      await js("[...document.querySelectorAll('.reader .rd-agent .msg-acts button[aria-label^=\"Reply\"]')].at(-1).click()")
      await waitFor(() => has('.rd-box .rd-re'), 'the strip')
      await nap(300)
      if (!(await at())) throw new Error('its last lines are under the strip')
      await click('.rd-box .rd-re [aria-label^="Not a reply"]')()
    }, async () => !(await has('.rd-box .rd-re'))],
    // U106: one long line wraps: the box grows with it, up to 8 lines, and the chat stays at its end
    ['reader-grow', async () => {
      const box = () => js<number>("document.querySelector('.reader .rd-box textarea').clientHeight")
      const type = (t: string) => js(`(t => (t.focus(), Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ${q(t)}), t.dispatchEvent(new Event('input', { bubbles: true }))))(document.querySelector('.reader .rd-box textarea'))`)
      const one = await box()
      await type('one long line that wraps '.repeat(12))
      await nap(300)
      const some = await box()
      await type('one long line that wraps '.repeat(120))
      await nap(300)
      const most = await box()
      if (!(some > one * 1.8 && most > some && most < one * 9)) throw new Error(`${one}, ${some}, ${most} px high`)
      if (!(await js<boolean>("(s => s.scrollHeight - s.scrollTop - s.clientHeight < 2)(document.querySelector('.reader-scroll'))"))) throw new Error('the chat left its end')
      await type('one long line that wraps '.repeat(12))
      await nap(300)
    }, () => js<boolean>("(s => s.scrollHeight - s.scrollTop - s.clientHeight < 2)(document.querySelector('.reader-scroll'))")],
    ['reader-grow-off', () => js("(t => (Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ''), t.dispatchEvent(new Event('input', { bubbles: true })), t.blur()))(document.querySelector('.reader .rd-box textarea'))"), '.reader .rd-box textarea'],
    // U171: two pictures attached, words typed, the caret mid-word: the second shown big, zoomed, Esc: all as it was, nothing sent
    ['reader-pic', () => picsBig('.reader', '.reader .rd-box textarea'), async () => !(await has('.reader .rd-images'))],
    // U135: a file dropped on the box: a chip, nothing added as a project, no toast; ✕ takes it off
    ['reader-file', async () => {
      await js(`(d => (d.items.add(new File(['%PDF-1.4 small'], 'plan.pdf', { type: 'application/pdf' })), ['dragover', 'drop'].map(k => document.querySelector('.reader .rd-box').dispatchEvent(new DragEvent(k, { bubbles: true, cancelable: true, dataTransfer: d })))))(new DataTransfer()), 0`)
      await waitFor(() => hasText('.reader .rd-images .prompt-file', 'plan.pdf'), 'its chip')
    }, async () => !(await has('.toast.error, .rd-img-err')) && (await js<boolean>("!document.querySelector('.reader .rd-box button[type=submit]').disabled"))],
    ['reader-file-off', () => js("document.querySelector('.reader .rd-images .prompt-file button:last-child').click()"), async () => !(await has('.reader .rd-images'))],
    // U39: words selected in an agent's message: Reply under them as the mouse lets go (SelPill.tsx ReaderReply); a press hides it
    ['reader-reply', () => js("(() => { const p = [...document.querySelectorAll('.reader .rd-agent')].flatMap(e => [...e.querySelectorAll('p, li')]).find(e => e.textContent.trim().length > 3 && e.getBoundingClientRect().height); if (!p) return; const r = document.createRange(); r.selectNodeContents(p); const s = getSelection(); s.removeAllRanges(); s.addRange(r); const b = p.getBoundingClientRect(); p.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: b.left + 20, clientY: b.bottom })) })()"), '.reader .term-reply button'],
    ['reader-reply-off', () => js("document.querySelector('.reader .rd-agent')?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })), getSelection().removeAllRanges()"), () => js<boolean>("!document.querySelector('.reader .term-reply')")],
    // Reply on one answer: its strip over the box, kept with the draft over a change of tab, sent as a quote; Esc drops it
    ['reply-to', async () => {
      const type = async (t: string) => (await js(`(t => (t.focus(), Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ${q(t)}), t.dispatchEvent(new Event('input', { bubbles: true }))))(document.querySelector('.reader .rd-box textarea'))`), await nap(150))
      const reply = (n: number) => js(`document.querySelectorAll('.reader .rd-agent .msg-acts button[aria-label^="Reply"]')[${n}].click()`)
      const strip = () => js<string>("document.querySelector('.rd-box .rd-re')?.textContent ?? ''")
      await reply(0)
      await waitFor(async () => (await strip()).startsWith('Replying to: Waiting on both'), 'the strip')
      await js("document.querySelector('.reader .rd-box textarea').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))")
      await waitFor(async () => !(await strip()), 'Esc drops it')
      await reply(0)
      await type('do this one differently')
      const reader = await js<string>("document.querySelector('.reader').dataset.reader")
      await clickText('.tab-list > .tab', 'shell')
      await waitFor(async () => !(await has(`.reader[data-reader="${reader}"] .rd-box`)) || !(await js<boolean>(`!!document.querySelector('.reader[data-reader="${reader}"]').offsetParent`)), 'another tab')
      await clickText('.tab-list > .tab', 'codex')
      await waitFor(async () => (await has('.reader .rd-box .rd-re')) && (await has('.reader-scroll .rd-agent > .msg-acts')), 'back, its strip still there')
      // a point of the last answer in sight: by its left edge (Read from the start's chip stands over its middle), once the chat is back at its end
      const at = { x: 0, y: 0 }
      await waitFor(async () => Object.assign(at, await js<{ x: number; y: number } | null>("(e => (r => (p => (e.contains(document.elementFromPoint(p.x, p.y)) ? p : null))({ x: r.x + 24, y: r.bottom - 12 }))(e.getBoundingClientRect()))([...document.querySelectorAll('.reader-scroll .rd-agent:has(> .msg-acts)')].at(-1))")).x, 'its last answer in sight')
      mouse('mouseMove', at.x, at.y) // Copy and Reply under the answer it's over
      await waitFor(() => js<boolean>("getComputedStyle([...document.querySelectorAll('.reader-scroll .rd-agent > .msg-acts')].at(-1)).opacity === '1'"), 'its bar')
    }, async () => (await js<string>("document.querySelector('.rd-box .rd-re')?.textContent ?? ''")).startsWith('Replying to: Waiting on both') && (await js<string>("document.querySelector('.reader .rd-box textarea').value")) === 'do this one differently'],
    ['reply-to-source', click('.rd-box .rd-re .grow'), '.reader-scroll .rd-agent.rd-hit'], // U109: its quote goes to the message
    ['reply-to-off', () => js("document.querySelector('.rd-box .rd-re [aria-label^=\"Not a reply\"]').click()"), async () => !(await has('.rd-box .rd-re')) && (await js<string>("document.querySelector('.reader .rd-box textarea').value")) === 'do this one differently'],
    // V84: a split pane's Reader is too narrow for Copy and Reply beside the column: under the last line, never over it
    ['reader-narrow', async () => {
      const id = await js<string>("document.querySelector('.reader').dataset.reader")
      const was = await js<number>("document.querySelector('.reader').clientWidth")
      const made = await rpc('tabNew', { ws: (await named('dark-mode')).id, preset: 'shell', beside: id, edge: 'right' })
      await waitFor(() => js<boolean>(`document.querySelector('.reader').clientWidth < ${was} * 0.7`), 'the split')
      await nap(300)
      const met = await js<string>(`(e => {
        const r = document.createRange()
        r.selectNodeContents(e.querySelector('.md'))
        const a = [...r.getClientRects()].filter(x => x.width > 1).at(-1), b = e.querySelector('.msg-acts').getBoundingClientRect()
        return !a || !b.height ? 'nothing drawn' : a.right > b.left && a.bottom > b.top + 1 ? 'the last line ends at ' + a.bottom + ', its bar starts at ' + b.top : ''
      })([...document.querySelectorAll('.reader-scroll .rd-agent:has(> .msg-acts)')].at(-1))`)
      await rpc('tabClose', { id: made.id })
      await waitFor(() => js<boolean>(`document.querySelector('.reader')?.clientWidth === ${was}`), 'one pane again')
      if (met) throw new Error(met)
    }, '.reader .rd-box textarea'],
    // ⌘[ from the chat's own box leaves the workspace for the page before; ⌘] comes back to it
    ['reader-nav', async () => {
      const go = (k: string, from: string) => js(`document.querySelector(${q(from)}).dispatchEvent(new KeyboardEvent('keydown', { key: ${q(k)}, metaKey: true, bubbles: true, cancelable: true }))`)
      const board = '.board' // the workspace stays drawn under it
      await link('laki://board')()
      await waitFor(() => has(board), 'the Board')
      await click('[data-rail="projects"]')()
      await waitFor(async () => !(await has(board)), 'the workspace')
      await go('[', '.reader .rd-box textarea')
      await waitFor(() => has(board), 'the Board with ⌘[')
      await go(']', 'body')
      await waitFor(async () => !(await has(board)), 'the workspace with ⌘]')
    }, '.reader .rd-box textarea'],
    // U164: past 400 messages the oldest go off the top as new ones come: what you read stays where it is. A tall table
    // scrolls in its own box, its header in sight; Wrap wraps every code block of the chat
    ['reader-slide', async () => {
      for (let i = 0; i < 430; i++) readerSays(i % 2 ? 'agent_message' : 'user_message', `Slide ${i}: ${'a line of the long chat '.repeat(1 + (i % 7))}`)
      await waitFor(() => hasText('.reader .rd-agent', 'Slide 429'), 'a chat past 400')
      await nap(500)
      await js("(s => s.scrollTo(0, s.scrollHeight / 2))(document.querySelector('.reader-scroll'))")
      await waitFor(() => has('.rd-end:not(.rd-start)'), 'scrolled up')
      await nap(400)
      const first = () => js<string>("(t => (e => `${/Slide \\d+/.exec(e.textContent)}:${Math.round(e.getBoundingClientRect().top - t)}`)([...document.querySelectorAll('.reader-scroll .rd-agent')].find(e => e.getBoundingClientRect().top >= t)))(document.querySelector('.reader-scroll').getBoundingClientRect().top)")
      const was = await first()
      for (let i = 430; i < 470; i++) readerSays(i % 2 ? 'agent_message' : 'user_message', `Slide ${i}: one more.`), i % 10 === 9 && (await nap(300))
      await nap(1500)
      const [[a, y], [b, now]] = [was, await first()].map(x => x.split(':')) // a px of rounding isn't a move
      if (a !== b || Math.abs(+y - +now) > 1) throw new Error(`${was} went to ${b}:${now}`)
      readerSays('agent_message', `\`\`\`js\nconst long = '${'x'.repeat(400)}'\n\`\`\`\n\n| Token | Color |\n|---|---|\n${Array.from({ length: 70 }, (_, i) => `| token-${i} | #${i} |`).join('\n')}`)
      await click('.rd-end:not(.rd-start) button')()
      await waitFor(() => hasText('.reader .md-table', 'token-69'), 'its table')
      await nap(500)
      const table = await js<string>("(t => (t.scrollTo(0, 300), t.clientHeight > document.querySelector('.reader-scroll').clientHeight * 0.72 ? 'too tall' : Math.abs(t.querySelector('th').getBoundingClientRect().top - t.getBoundingClientRect().top) > 2 ? 'its header went' : ''))([...document.querySelectorAll('.reader .md-table')].at(-1))")
      if (table) throw new Error(`the table: ${table}`)
      await clickText('.reader .md-code-head button', 'Wrap')
      await nap(200)
    }, () => js<boolean>("(c => c.scrollWidth <= c.clientWidth)([...document.querySelectorAll('.reader .md-code.wrapped pre')].at(-1))")],
    ['reader-slide-off', () => clickText('.reader .md-code-head button', 'Wrap'), async () => !(await has('.md-code.wrapped'))],
    // U133: a long answer at the chat's end: Read from the start takes you to its first line; inside it a bar with your
    // question, the section and a line that fills
    ['reader-long', async () => {
      readerSays('user_message', 'Explain the whole token system')
      readerSays('agent_message', ['Alpha', 'Beta', 'Gamma'].map(h => `## ${h} tokens\n\n${Array.from({ length: 25 }, (_, i) => `${h} ${i}: what it colors and why.`).join('\n\n')}`).join('\n\n'))
      await waitFor(() => hasText('.reader .rd-agent', 'Gamma 24'), 'the long answer')
      await waitFor(() => hasText('.rd-end button', 'Read from the start'), 'the way to its start')
      await clickText('.rd-end button', 'Read from the start')
      await nap(400)
      await waitFor(() => js<boolean>("!document.querySelector('.reader-scroll').dataset.jumped"), 'it settled')
      const top = await js<number>("(s => [...s.querySelectorAll('.rd-agent')].at(-1).getBoundingClientRect().top - s.getBoundingClientRect().top)(document.querySelector('.reader-scroll'))")
      if (top < 0 || top > 90) throw new Error(`its first line is ${top} px from the top`)
      if (await has('.rd-read')) throw new Error('the bar over an answer whose start is in sight')
      await js("(s => s.scrollBy(0, [...s.querySelectorAll('.rd-agent h2')].at(-2).getBoundingClientRect().top - s.getBoundingClientRect().top + 60))(document.querySelector('.reader-scroll'))")
      await waitFor(() => hasText('.rd-read-asked', 'Explain the whole token system'), 'its question')
      await waitFor(() => hasText('.rd-read-head', 'Beta tokens'), 'its section')
      const line = await js<number>("document.querySelector('.rd-read-line').value")
      if (!(line > 0.2 && line < 0.7)) throw new Error(`${line} of the way`)
    }, '.rd-read-bar'],
    ['reader-long-end', async () => (await clickText('.rd-end button', 'Latest'), await nap(700)), async () => !(await has('.rd-read'))],
    // U132: what you send is in the chat at once, on its way, then the transcript's own in its place
    ['reader-sent', async () => {
      await js("(t => (t.focus(), Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, 'a word on its way'), t.dispatchEvent(new Event('input', { bubbles: true }))))(document.querySelector('.reader .rd-box textarea'))")
      await nap(100)
      await clickText('.reader .rd-box button', 'Send')
      await waitFor(() => hasText('.reader .rd-way', 'a word on its way'), 'its bubble')
    }, () => hasText('.reader .rd-way [role="status"]', 'Sent')],
    ['reader-landed', async () => readerSays('user_message', 'a word on its way'), async () => !(await has('.rd-way')) && (await hasText('.reader .rd-you:not(.rd-way)', 'a word on its way'))],
    // U165: a file's name in an answer: its card on a hover, inside the window, more of it as it scrolls; the wheel over it
    // leaves the chat; from the keyboard Tab goes in and Esc closes it
    ['reader-peek', async () => {
      const readme = join((await named('dark-mode')).path, 'README.md')
      const was = readFileSync(readme)
      writeFileSync(readme, Array.from({ length: 4000 }, (_, i) => `Line ${i} of the long readme.\n`).join('\n'))
      await front(true) // the card stays by its :focus-visible, which no page has with another app in front
      try {
        readerSays('agent_message', 'It is all in `README.md`: read it there.')
        await waitFor(() => hasText('.reader .md-file', 'README.md'), 'its link')
        await nap(400)
        const link = "[...document.querySelectorAll('.reader .md-file')].at(-1)"
        await js(`(e => (r => e.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, clientX: r.left + 5, clientY: r.top + 5 })))(e.getBoundingClientRect()))(${link})`)
        await waitFor(() => hasText('.link-peek .lp-md', 'Line 3'), 'its card')
        const out = await js<string>("(r => r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth ? JSON.stringify(r) : '')(document.querySelector('.link-peek').getBoundingClientRect())")
        if (out) throw new Error(`the card is past the window: ${out}`)
        const at = () => js<number>("document.querySelector('.reader-scroll').scrollTop")
        const chat = await at()
        const [x, y] = await js<number[]>("(r => [r.left + r.width / 2, r.top + r.height / 2].map(Math.round))(document.querySelector('.link-peek .lp-md').getBoundingClientRect())")
        w.webContents.sendInputEvent({ type: 'mouseMove', x, y })
        for (let i = 0; i < 6; i++) w.webContents.sendInputEvent({ type: 'mouseWheel', x, y, deltaX: 0, deltaY: -400, canScroll: true }), await nap(60)
        await waitFor(() => js<boolean>("document.querySelector('.link-peek .lp-md').scrollTop > 200"), 'the card scrolled')
        if ((await at()) !== chat) throw new Error('the chat scrolled under it')
        await js("(e => e.scrollTo(0, e.scrollHeight))(document.querySelector('.link-peek .lp-md'))")
        await waitFor(() => hasText('.link-peek .lp-md', 'Line 1600'), 'more of it')
        await js("document.querySelector('.link-peek .lp-md').focus()")
        // U166: read with the keyboard, it stays as the pointer leaves it
        await js("document.querySelector('.link-peek').dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }))")
        w.webContents.sendInputEvent({ type: 'mouseMove', x: 2, y: 2 })
        await nap(800)
        if (!(await has('.link-peek'))) throw new Error('the card you read went')
        await js("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))")
        await waitFor(async () => !(await has('.link-peek')), 'Esc closes it')
        if (!(await js<boolean>(`document.activeElement === ${link}`))) throw new Error('the focus is not back on its link')
        await js('document.activeElement.blur()')
      } finally {
        await front(false)
        writeFileSync(readme, was)
      }
    }, async () => !(await has('.link-peek'))],
    // Frosted's fill under the open tab follows it as a title changes its size, or an earlier tab's: never over the +
    ['tab-fill', async () => {
      designWas = (await rpc<View>('state')).settings.design ?? 'classic'
      const ids = await js<string[]>("[...document.querySelectorAll('.tabbar .tab-list > .tab[data-flip]')].map(t => t.dataset.flip)")
      const sel = ids.indexOf(await js<string>("document.querySelector('.tabbar .tab-list > .tab.sel').dataset.flip"))
      const on = () => js<{ off: number; wide: number; plus: number }>(`(() => {
        const g = document.querySelector('.tabbar .tab-list.slid'), t = g?.querySelector(':scope > .tab.sel'), f = g && getComputedStyle(g, '::before')
        if (!f) return { off: 999, wide: 999, plus: 999 }
        const left = g.getBoundingClientRect().left + g.clientLeft - g.scrollLeft + parseFloat(f.translate), r = t.getBoundingClientRect()
        return { off: Math.abs(left - r.left), wide: Math.abs(parseFloat(f.width) - r.width), plus: left + parseFloat(f.width) - g.querySelector('.newtab-btn').getBoundingClientRect().left }
      })()`)
      const fits = async () => (x => x.off < 1.5 && x.wide < 1.5 && x.plus <= 1)(await on())
      const follows = async (what: string) => { try { await waitFor(fits, what, 3000) } catch (e) { throw new Error(`${(e as Error).message}: ${JSON.stringify(await on())}`) } }
      const tabs = (await rpc<View>('state')).tabs
      const [first, open] = [ids[Math.max(1, sel) - 1], ids[Math.max(1, sel)]].map(id => tabs.find(t => t.id === id)!) // the open one and the one before it (the first open: the second's)
      tabWas = ids[sel]
      const name = async (t: { id: string }, to: string) => (await rpc('tabSet', { id: t.id, name: to }), await waitFor(() => hasText('.tabbar .tab-list > .tab', to), to))
      await rpc('settingsSet', { design: 'frosted' })
      await waitFor(() => js<boolean>("document.documentElement.dataset.look === 'frosted'"), 'Frosted')
      for (const t of [first, open]) await click(`.tabbar .tab-list > .tab[data-flip="${t.id}"]`)(), await nap(500)
      await follows('the fill under the picked tab')
      await name(open, 'a much longer tab title')
      await follows('the fill as wide as a longer title')
      await name(open, 'short')
      await follows('the fill as narrow as a shorter title')
      await name(first, 'a longer first title')
      await follows('the fill moved with the tab')
      tabNames = [first, open].map(t => ({ id: t.id, name: t.name }))
    }, '.tab-list.slid'],
    ['tab-fill-off', async () => { for (const t of tabNames) await rpc('tabSet', t); await rpc('settingsSet', { design: designWas }); await click(`.tabbar .tab-list > .tab[data-flip="${tabWas}"]`)() }, async () => (v => v.settings.design === designWas && tabNames.every(n => v.tabs.some(t => t.id === n.id && t.name === n.name)))(await rpc<View>('state'))],
    // a card on screen: Open tab goes to its tab and closes it, one with choices too (its caller hears opened); a card
    // whose choice is Open tab has that button once
    ['card-open', async () => {
      const on = () => js<string>("document.querySelector('.tabbar .tab-list > .tab.sel')?.dataset.flip ?? ''")
      const ids = await js<string[]>("[...document.querySelectorAll('.tabbar .tab-list > .tab[data-flip]')].map(t => t.dataset.flip)")
      const here = await on()
      const other = ids.find(x => x !== here)!
      const c = <T>(code: string) => (cardWin && !cardWin.isDestroyed() ? (cardWin.webContents.executeJavaScript(code, true) as Promise<T>) : Promise.resolve(undefined))
      const card = async (choices: string[], button: string) => {
        const said = rpc<{ closed?: boolean; opened?: boolean; choice?: string }>('alertShow', { text: 'Deploy it now?', choices, from: { tab: other } })
        await waitFor(() => c<boolean>(`!!document.querySelector('.card')?.textContent.includes('Deploy it now?') && document.querySelector('.card .opts button')?.textContent.includes(${q(choices[0])})`), 'its card') // the hidden window keeps the last card drawn
        const opens = await c<number>("[...document.querySelectorAll('.card button')].filter(b => b.textContent === 'Open tab').length")
        if (opens !== 1) throw new Error(`${opens} Open tab buttons`)
        await nap(400) // its page's fade in
        writeFileSync(join(dir, 'card-window.png'), (await cardWin!.webContents.capturePage()).toPNG())
        await c(`document.querySelector(${q(button)}).click()`)
        await waitFor(async () => (await on()) === other, 'its tab')
        await waitFor(async () => !cards.length && !cardWin?.isVisible(), 'the card gone')
        await click(`.tabbar .tab-list > .tab[data-flip="${here}"]`)()
        await waitFor(async () => (await on()) === here, 'the tab before')
        return said
      }
      const a = await card(['Ship', 'Wait'], '.card .foot .open')
      if (!a.closed || !a.opened) throw new Error(`its caller heard ${JSON.stringify(a)}`)
      const b = await card(['Open tab', 'Allow', 'Deny'], '.card .opts button')
      if (b.choice !== 'Open tab') throw new Error(`its caller heard ${JSON.stringify(b)}`)
    }, '.reader .rd-box textarea'],
    // a Markdown block in an answer: its source first; Preview draws it, its own code with no head or Run
    ['reader-doc', async () => {
      readerSays('agent_message', 'The release notes:\n\n```markdown\n# Release notes\n\nThis update makes setup **easier**.\n\n- Run the setup command\n- `npm test` passes\n\n~~~sh\nnpm test\n~~~\n```\n')
      await waitFor(() => hasText('.reader .md-code-lang', 'markdown'), 'the block')
      if (!(await hasText('.reader .md-code pre', '# Release notes'))) throw new Error('not its source first')
      await clickText('.reader .md-code-seg button', 'Preview')
      await nap(200)
      await js("[...document.querySelectorAll('.reader .md-code-doc')].at(-1)?.scrollIntoView({ block: 'center' })") // its picture
    }, async () => (await hasText('.reader .md-code-doc h1', 'Release notes')) && (await hasText('.reader .md-code-doc strong', 'easier')) && !(await has('.reader .md-code-doc .md-code-head'))],
    // M9: a workflow run that asks you, over the agents in Needs you, answered there: its row goes, the run ends
    ['needs-flow', async () => {
      await rpc('settingsSet', { workflows: true })
      await rpc('flowSave', { id: 'smoke-ask', text: '# Smoke ask\nruns in: main\n\n## start\ninput: none\nnext: q\n\n## q\nask: Which palette first?\n- Dark → e\n- Light → e\n\n## e\nend: success\n' })
      await rpc('flowStart', { workflow: 'smoke-ask', project: (await rpc<View>('state')).projects.find(p => !p.kind)!.id })
      await waitFor(() => has('.need-unans[data-run]'), 'its row')
      await js("document.querySelector('.side-scroll')?.scrollTo(0, 0)")
    }, () => hasText('.need-unans[data-run]', 'Which palette first?')],
    // U160: its run's page: the workflow's name leads to it, Edit this block to the block the run stands on
    ['flow-run-edit', async () => {
      const id = await js<string>("document.querySelector('.need-unans[data-run]').dataset.run")
      await clickText('.need-unans[data-run] button', 'Open')
      await waitFor(() => hasText('.wf-runview .btn', 'Edit this block'), "the run's page")
      if (!(await hasText('.crumbs button.crumb', 'Smoke ask'))) throw new Error('no crumb to its workflow')
      await clickText('.wf-runview .btn', 'Edit this block')
      await waitFor(() => js<boolean>("document.querySelector('.wf-node.sel')?.textContent.includes('Which palette first?')"), 'its block picked in the editor')
      // U306: ⌘D, then ⌘C and ⌘V: a copy each, picked; ⌘Z takes each back in one step
      const nodes = () => js<number>("document.querySelectorAll('.wf-node').length")
      const on = (k: string) => js(`document.querySelector('.wf-editor .wf-scroll').dispatchEvent(new KeyboardEvent('keydown', { key: ${q(k)}, metaKey: true, bubbles: true, cancelable: true }))`)
      const n = await nodes()
      await on('d')
      await waitFor(async () => (await nodes()) === n + 1, 'a copy by ⌘D')
      await on('c')
      await on('v')
      await waitFor(async () => (await nodes()) === n + 2, 'one more by ⌘V')
      await pic('flow-copy')
      for (const m of [1, 0]) await key('z', true)(), await waitFor(async () => (await nodes()) === n + m, '⌘Z')
      await key('[', true)()
      await waitFor(() => has('.wf-runview'), `Back: the run (${id})`)
    }, '.wf-runview'],
    ['flow-run-find', () => findOn('this run', 'started'), '.wf-runview'],
    ['needs-flow-answer', () => clickText('.need-unans[data-run] button', 'Dark'), async () => !(await has('.need-unans[data-run]')) && !!(await rpc<View>('state')).flows?.some(f => f.name === 'Smoke ask' && f.status === 'done')],
    // F19, V27, V28: a stacked workspace over one with a lock file, a picture and a block of code: the review says which
    // versions changed, compares the two pictures and marks the code that moved
    ['review-cards', async () => {
      const proj = (await rpc<View>('state')).projects.find(p => !p.kind)!
      const lock = (v: Record<string, string>) => `${JSON.stringify({ name: 'shop', lockfileVersion: 3, packages: { '': { name: 'shop', dependencies: Object.fromEntries(Object.keys(v).map(k => [k, '*'])) }, ...Object.fromEntries(Object.entries(v).map(([k, x]) => [`node_modules/${k}`, { version: x, resolved: `https://registry.npmjs.org/${k}/-/${k}-${x}.tgz` }])) } }, null, 2)}\n`
      const png = (r: number, g: number, b: number, at: number) => nativeImage.createFromBitmap(Buffer.from(Array.from({ length: 120 * 80 }, (_, i) => (i % 120 > at && i % 120 < at + 40 ? [b, g, r, 255] : [60, 50, 45, 255])).flat()), { width: 120, height: 80 }).toPNG()
      const block = Array.from({ length: 8 }, (_, i) => `  const step${i} = cart.items[${i}]?.price ?? 0 // the price of item ${i}`).join('\n')
      const base = await rpc('wsNew', { project: proj.id, preset: 'none', name: 'review-base' })
      await setUp(base.id)
      writeFileSync(join(base.path, 'package-lock.json'), lock({ react: '18.3.1', vite: '5.4.0', leftpad: '1.0.0' }))
      writeFileSync(join(base.path, 'logo.png'), png(220, 90, 60, 10))
      writeFileSync(join(base.path, 'src/a.js'), `export function prices(cart) {\n${block}\n  return [step0, step1]\n}\n`)
      writeFileSync(join(base.path, 'src/b.js'), 'export const b = 1\n')
      await git(base.path, 'add', '-A')
      await git(base.path, 'commit', '-qm', 'base')
      const rw = await rpc('wsNew', { project: proj.id, preset: 'claude', name: 'review-cards', on: base.id })
      await setUp(rw.id)
      writeFileSync(join(rw.path, 'package-lock.json'), lock({ react: '19.0.0', vite: '5.4.2', zod: '3.23.8' }))
      writeFileSync(join(rw.path, 'logo.png'), png(90, 170, 230, 60))
      writeFileSync(join(rw.path, 'src/a.js'), 'export function prices(cart) {\n  return []\n}\n')
      writeFileSync(join(rw.path, 'src/b.js'), `export const b = 1\nexport function moved(cart) {\n${block}\n}\n`)
      ws.review = await named('review-cards')
      await waitFor(() => has(row(rw.id)), 'its row')
      await link(`laki://ws/${rw.id}`)()
      await waitFor(() => has(`${row(rw.id)}.sel`), 'it open')
      await waitFor(() => has('.review-tab'), 'its Review tab')
      await click('.review-tab')()
      await waitFor(() => has('.full-review .lock-card b, .full-review .lock-card .mono'), 'the lock file said', 15000)
      // a moved block's pill stays in sight on a line wider than the diff
      await waitFor(() => js<boolean>("(() => { const ps = [...document.querySelectorAll('.full-review .dl-moved-to')]; return ps.length > 1 && ps.every(p => p.getBoundingClientRect().right <= p.closest('.fr-file').getBoundingClientRect().right) })()"), 'the moved pill in sight')
      await js("document.querySelector('.full-review .lock-card')?.scrollIntoView({ block: 'center' })")
    }, async () => (await hasText('.full-review .lock-card', 'react')) && (await has('.full-review .img-cmp')) && (await has('.full-review .dl-moved-to'))],
    // F17: the two changed one line: Update stops on the conflict, By hand opens it, one side picked
    ['conflicts-sheet', async () => {
      const rw = ws.review
      const b = await named('review-base')
      await git(rw.path, 'add', '-A')
      await git(rw.path, 'commit', '-qm', 'cards')
      writeFileSync(join(b.path, 'src/b.js'), "export const b = 'theirs'\n")
      await git(b.path, 'commit', '-qam', 'their b')
      writeFileSync(join(rw.path, 'src/b.js'), "export const b = 'mine'\n")
      await git(rw.path, 'commit', '-qam', 'my b')
      spawnSync('git', ['merge', b.branch!], { cwd: rw.path }) // it stops on the conflict, seen at the daemon's next look (slower with no window in front)
      await link(`laki://ws/${rw.id}?tab=${(await rpc<View>('state')).tabs.find(t => t.workspace === rw.id && t.kind === 'agent')!.id}`)()
      await waitFor(() => hasText('button', 'By hand'), 'By hand', 60000)
      await clickText('button', 'By hand')
      await waitFor(() => has('.cf .cf-place'), 'the conflict')
      // U86: Edit, typed, Edit again: cleared, and its toast's Undo brings the text back
      await js("document.querySelectorAll('.cf .cf-place .seg button')[3]?.click()")
      await waitFor(() => has('.cf .cf-place textarea'), 'Edit')
      await js(`(e => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, 'typed by hand\\n'); e.dispatchEvent(new Event('input', { bubbles: true })) })(document.querySelector('.cf .cf-place textarea'))`)
      await js("document.querySelectorAll('.cf .cf-place .seg button')[3]?.click()")
      await waitFor(async () => !(await has('.cf .cf-place textarea')) && (await has('.toast-undo')), 'cleared, with Undo')
      await click('.toast-undo')()
      await waitFor(() => js<boolean>("document.querySelector('.cf .cf-place textarea')?.value === 'typed by hand\\n'"), 'the text back')
      await js("document.querySelectorAll('.cf .cf-place .seg button')[0]?.click()")
    }, async () => (await has('.cf .cf-place.done')) && (await has('.cf button.primary:not(:disabled)'))],
    ['conflicts-off', async () => (await key('Escape')(), (await has('.cf')) && (await key('Escape')()) /* R66: typed in it (U86's step): the first Esc shakes it */, await rpc('wsRm', { id: ws.review.id, allowLose: true }).catch(() => {}), await rpc('wsRm', { id: (await named('review-base')).id, allowLose: true }).catch(() => {})), async () => !(await has('.cf'))],
    // #3: a page's sign-in (HTTP auth) as Laki's card, as main's page-ask brings a Browsers page's login; gone at its end
    ['page-ask', async () => w.webContents.send('page-ask', { id: 990001, guest: -1, kind: 'login', host: 'staging.shop.test', realm: 'Staging', url: 'http://staging.shop.test/' }), () => js<boolean>("!!document.querySelector('.page-ask input[type=password]') && document.activeElement?.getAttribute('aria-label') === 'Username'")],
    ['page-ask-end', async () => w.webContents.send('page-ask-end', 990001), async () => !(await has('.page-ask'))],
    // F102: an agent's drafts of its replies under the reviewer's threads, and Send all over them
    ['thread-drafts', async () => {
      const d = await named('dark-mode')
      mkdirSync(join(dataDir(), 'agent-notes'), { recursive: true })
      writeFileSync(join(dataDir(), 'agent-notes', `${d.id.replace(/[^\w-]/g, '_')}.threads.json`), JSON.stringify([
        { thread: 't1', text: 'Rounded to cents before the sum, with a test for 0.1 + 0.2.', state: 'fixed', at: Date.now(), agent: 'claude' },
        { thread: 't2', text: 'Kept as it is: an empty cart sums to 0 already.', state: 'wont', at: Date.now(), agent: 'claude' },
      ]))
      await link(`laki://ws/${d.id}`)()
      await rpc('uiDo', { do: 'panel', panel: 'review' })
      await waitFor(() => has('.sp-draft'), 'a draft')
      await js("document.querySelector('.sp-draft').scrollIntoView({ block: 'center' })")
    }, async () => (await js<number>("document.querySelectorAll('.sp-draft textarea').length")) >= 2 && (await hasText('button', 'Send all'))],
    // F119: a key of the repo's .env.example its .env hasn't, said over the agent's box
    ['env-missing', async () => {
      const d = await named('dark-mode')
      writeFileSync(join(d.path, '.env.example'), 'STRIPE_KEY=\nMAIL_FROM=\n')
      writeFileSync(join(d.path, '.env'), 'PORT=3000\n')
      spawnSync('git', ['add', '-f', '.env.example'], { cwd: d.path })
    }, () => hasText('.queue-strip .queue-what', 'STRIPE_KEY')],
    // #1: a workspace started from a GitHub issue has the Issue tab: the issue, its labels, its comments, a box to comment
    ['issue-tab', async () => {
      const gh = join(process.env.HOME ?? '', 'gh')
      mkdirSync(gh, { recursive: true })
      const url = 'https://github.com/acme/shop/issues/412'
      writeFileSync(join(gh, 'issue.json'), JSON.stringify({ number: 412, title: 'Login redirect loops on Safari', body: 'After sign-in Safari goes back to /login', url }))
      const note = (login: string, at: string, body: string) => ({ author: { login }, createdAt: at, body, bodyHTML: `<p>${body}</p>`, url: `${url}#issuecomment-${at.length}` })
      writeFileSync(join(gh, 'issueview.json'), JSON.stringify({ data: { repository: { issueOrPullRequest: { __typename: 'Issue', id: 'I_demo412', number: 412, title: 'Login redirect loops on Safari', url, state: 'OPEN', createdAt: '2026-11-29T10:00:00Z', author: { login: 'ana' },
        body: 'After sign-in **Safari 17** goes back to `/login`, again and again. Chrome and Firefox are fine.\n\n1. Sign in\n2. Get sent to /login', bodyHTML: '<p>After sign-in</p>', labels: { nodes: [{ name: 'bug', color: 'd73a4a' }, { name: 'p1', color: 'fbca04' }] },
        comments: { totalCount: 2, nodes: [note('igor', '2026-11-30T09:12:00Z', 'Repro on 17.2, not on 16. The session cookie comes back without SameSite.'), note('ana', '2026-12-01T16:40:00Z', 'Same on iPad. Happy to test a build.')] } } } } }))
      const proj = (await rpc<View>('state')).projects.find(p => !p.kind)!
      const iw = await rpc('wsNew', { project: proj.id, preset: 'none', name: 'safari-login', issue: url })
      await waitFor(() => has(row(iw.id)), 'its row') // the window's view has it: a link before that finds no workspace
      await link(`laki://ws/${iw.id}`)()
      await rpc('uiDo', { do: 'panel', panel: 'files' })
      await waitFor(() => has('[role=tab][aria-label="Issue"]'), 'the Issue tab')
      await click('[role=tab][aria-label="Issue"]')()
    }, '.sp-issue-title'],
    // #8: the Canvas tab: three frames on a workspace's canvas (two phone screens and a desktop page) at their sizes, the
    // panel wide for them; its right click has Keep as artifact
    ['canvas', async () => {
      const cw = await named('safari-login')
      const phone = (h: string, p: string, b: string) => `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:16px system-ui;background:#f6f4ff;color:#1d1b2c}main{padding:72px 28px}h1{font-size:30px;margin:0 0 12px}p{color:#5b5873;line-height:1.5}input{display:block;width:100%;box-sizing:border-box;margin:10px 0;padding:14px;border:1px solid #d6d2ea;border-radius:12px;font:inherit}button{width:100%;margin-top:18px;padding:15px;border:0;border-radius:12px;background:#6c4cf5;color:#fff;font:600 16px system-ui}</style><main><h1>${h}</h1><p>${p}</p>${b}</main>`
      const desk = '<!doctype html><meta charset="utf-8"><style>body{margin:0;font:18px system-ui;color:#14121f}nav{display:flex;gap:28px;padding:24px 64px;align-items:center}nav b{margin-right:auto;font-size:22px}header{padding:110px 64px;background:linear-gradient(135deg,#6c4cf5,#a684ff);color:#fff}h1{font-size:64px;margin:0 0 18px;max-width:780px}a.cta{display:inline-block;margin-top:24px;padding:16px 28px;border-radius:12px;background:#fff;color:#6c4cf5;font-weight:600;text-decoration:none}section{display:grid;grid-template-columns:repeat(3,1fr);gap:28px;padding:56px 64px}section div{padding:28px;border-radius:16px;background:#f6f4ff}</style>' +
        '<nav><b>Shop</b><span>Pricing</span><span>Docs</span><span>Sign in</span></nav><header><h1>Checkout that just works, on every browser.</h1><p>One line to add, no redirects to fix.</p><a class="cta" href="#">Start free</a></header><section><div><b>Fast</b><p>Pays in two taps.</p></div><div><b>Safe</b><p>Cookies done right.</p></div><div><b>Everywhere</b><p>Safari too.</p></div></section>'
      await rpc('canvasPut', { ws: cw.id, frames: [
        { name: 'sign-in', title: 'Sign in', html: phone('Welcome back', 'Sign in to pick up your cart where you left it.', '<input placeholder="Email"><input placeholder="Password" type="password"><button>Sign in</button>') },
        { name: 'signed-in', title: 'Signed in', html: phone('You’re in', 'Your cart has 3 items. Safari keeps you signed in now.', '<button>Go to the cart</button>') },
        { name: 'landing', title: 'Landing', size: 'desktop', html: desk },
      ] })
      await waitFor(async () => (await rpc<View>('state')).workspaces.find(x => x.id === cw.id)?.canvas === 3, 'its 3 frames counted')
      await js("localStorage.setItem('laki.panelW', '900'); localStorage.setItem('laki.panel', 'true')")
      w.webContents.reload() // the panel wide for them: its width is read as the window loads
      await waitFor(() => has(row(cw.id)), 'its row', 15000)
      await link(`laki://ws/${cw.id}`)()
      await waitFor(() => has('[role=tab][aria-label="Canvas"]'), 'the Canvas tab')
      await click('[role=tab][aria-label="Canvas"]')()
      await waitFor(() => js<boolean>("document.querySelectorAll('.cv-frame iframe').length === 3"), 'its 3 frames drawn', 15000)
      await nap(1500) // the frames' pages painted
    }, () => js<boolean>("(f => f.length === 3 && f.every(e => e.getBoundingClientRect().width > 20))([...document.querySelectorAll('.cv-frame')])")],
    ['canvas-menu', () => ctx('.cv-frame:nth-child(3)'), () => hasText('.menu-item', 'Keep as artifact')],
    ['canvas-keep', async () => (await clickText('.menu-item', 'Keep as artifact'), await js("localStorage.setItem('laki.panelW', '340')")), () => hasText('.cv-say', 'Kept as landing.html')],
    // F68: a live route's own menu: Open in Preview, at that route
    ['canvas-route', async () => {
      const cw = (await rpc<View>('state')).workspaces.find(x => x.canvas)!
      await rpc('canvasPut', { ws: cw.id, frames: [{ name: 'cart', path: '/cart' }] })
      await waitFor(() => has('.cv-frame:nth-child(4)'), 'its live frame', 8000)
      await ctx('.cv-frame:nth-child(4)')
      await waitFor(() => hasText('.menu-item', 'Copy URL'), 'its menu')
      await clickText('.menu-item', 'Open in Preview')
    }, () => js<boolean>("document.querySelector('.web-tools input')?.value.endsWith('/cart')")],
    // Brief (Labs), late (its claude tab would be one more to answer in the bubble steps): on; a new claude tab's tab bar Brief button, New brief…, a title and a checklist typed (BlockNote's
    // [ ] rule, keys as a person types them), Send: the fake claude echoes the two lines, the page closes on the agent's tab, kept
    ['brief', async () => {
      await rpc('settingsSet', { briefs: true })
      const cf = await named('checkout-flow')
      briefTab = (await rpc<{ id: string }>('tabNew', { ws: cf.id, preset: 'claude' })).id
      await claudeUp(briefTab)
      const name = (briefName = (await rpc<View>('state')).tabs.find(t => t.id === briefTab)!.name)
      await waitFor(async () => (await link(`laki://ws/${cf.id}?tab=${briefTab}`)(), await nap(300), hasText('.tab-list > .tab.sel', name)), 'its tab shown') // once the view has it
      await waitFor(() => has('.tb-brief'), 'the Brief button')
      await click('.tb-brief')()
      await waitFor(() => item('New spec…'), 'New brief in its menu')
      await item('New spec…', true)
      await waitFor(() => has('.brief .plan-title'), 'its title')
      await typeIn('.brief .plan-title', 'Check the login')
      await js("document.querySelector('.brief .bn-editor')?.focus()")
      for (const c of '[ ] works with SSO') (w.webContents.sendInputEvent({ type: 'char', keyCode: c }), await nap(20))
      await waitFor(() => has('.brief [data-content-type="checkListItem"]'), 'a checklist')
      for (const type of ['keyDown', 'char', 'keyUp'] as const) w.webContents.sendInputEvent({ type, keyCode: 'Return' })
      await nap(100)
      for (const c of 'works offline') (w.webContents.sendInputEvent({ type: 'char', keyCode: c }), await nap(20))
      await waitFor(() => js<boolean>("document.querySelectorAll('.brief [data-content-type=\"checkListItem\"]').length === 2"), 'two items')
      await click('.brief .plan-actions .primary')()
    }, async () => /Check the login/.test(await rpc<string>('screen', { target: briefTab, lines: 30 })) && /Spec: .*README\.md/.test((await rpc<string>('screen', { target: briefTab, lines: 30 })).replace(/\s*\n\s*/g, ''))],
    ['brief-closed', () => nap(300), async () => !(await has('.brief')) && (await hasText('.tab-list > .tab.sel', briefName)) && (await rpc<{ list: { title: string; sent?: unknown }[] }>('briefList', { ws: (await named('checkout-flow')).id })).list.some(b => b.title === 'Check the login' && !!b.sent)],
    // the agent ticks its first item (briefCheck, as laki spec done 1): the Spec button says 1/2
    ['brief-progress', async () => (await rpc('briefCheck', { ws: (await named('checkout-flow')).id, item: 1 })), () => js<boolean>("document.querySelector('.tb-brief .ib-label')?.textContent === '1/2'")],
    // its menu's Delete ›: the one there, after its confirm (its row in the submenu, the last of that name)
    ['brief-rm', async () => {
      await click('.tb-brief')()
      await waitFor(() => item('Delete'), 'Delete in its menu')
      await item('Delete', true)
      await waitFor(() => js<boolean>("[...document.querySelectorAll('.menu-item .menu-label > span:first-child')].filter(e => e.textContent === 'Check the login').length > 1"), 'its submenu')
      await item('Check the login', true)
      await answer('Delete')
    }, async () => (await rpc<{ list: unknown[] }>('briefList', { ws: (await named('checkout-flow')).id })).list.length === 0],
    ['brief-off', async () => (await rpc('tabClose', { id: briefTab }), await rpc('settingsSet', { briefs: false })), async () => !(await has('.tb-brief'))],
    // Bots (Labs): the rail's Bots on an empty list: New bot; a starter fills it in, made: its row and its chat's hello;
    // its Settings' Delete bot… after its confirm; off: the rail's button and the page go
    ['bots', async () => (await rpc('settingsSet', { bots: true }), await waitFor(() => has('[data-rail="bots"]'), "the rail's Bots"), await click('[data-rail="bots"]')()), () => hasText('.bots-page h2', 'New bot')],
    ['bot-new', async () => (await clickText('.bot-starter', 'Reviewer'), await waitFor(() => js<boolean>("document.querySelector('.bot-form input')?.value === 'Reviewer'"), 'the starter filled in'), await clickText('.bot-form button', 'Make the bot')), async () => (await hasText('.bot-row', 'Reviewer')) && hasText('.ai-hello h2', 'Give Reviewer a task')],
    ['bot-chat', async () => {
      botAi = createServer(async (q, r) => {
        let body = ''
        for await (const c of q) body += c
        const last = (JSON.parse(body) as { messages: { role: string; content?: unknown }[] }).messages.at(-1)!
        const asks = last.role === 'user' && JSON.stringify(last.content).includes('Which database') // bot-ask's
        r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ model: 'fake', choices: [{ message: asks ? { content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'laki_ask', arguments: JSON.stringify({ question: 'Which database?', options: ['Redis', 'Postgres'] }) } }] } : { content: 'On it: one workspace in shop.' } }], usage: { prompt_tokens: 10, completion_tokens: 5 } }))
      })
      await new Promise<void>(ok => botAi!.listen(0, '127.0.0.1', ok))
      await rpc('settingsSet', { aiEndpoint: { url: `http://127.0.0.1:${(botAi.address() as AddressInfo).port}/v1`, model: 'fake' } })
      await rpc('botSet', { id: (await rpc<View>('state')).bots![0].id, backend: 'endpoint' })
      await js(`(e => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, 'Look at the open PRs'); e.dispatchEvent(new Event('input', { bubbles: true })) })(document.querySelector('.ai-composer textarea'))`)
      await waitFor(() => js<boolean>("document.querySelector('.ai-send')?.disabled === false"), 'its Send on')
      await click('.ai-send')()
    }, async () => (await hasText('.ai-thread', 'Look at the open PRs')) && (await hasText('.ai-thread', 'On it: one workspace in shop.')) &&
      (await hasText('#say', `${(await rpc<View>('state')).bots![0].name} answered`)) && !(await has('.ai-thread[aria-live]'))], // U149: a screen reader hears one line of it, not the thread
    // U19: your message's bar: Edit puts its words in the box; Delete, its answer after it, asks first, then both go
    ['msg-edit', click('.ai-user .msg-acts [aria-label^="Edit:"]'), () => js<boolean>("document.querySelector('.ai-composer textarea')?.value === 'Look at the open PRs'")],
    ['msg-delete', async () => (await click('.ai-user .msg-acts [aria-label="Delete"]')(), await answer('Delete')), async () => (await waitFor(async () => !(await has('.ai-user')), 'the message gone'), !(await hasText('.ai-thread', 'On it: one workspace in shop.')))],
    // U18: the box's prompt history opens on this bot's (the strip's This bot), short, the keys' (no row lit under a
    // still mouse); All lists every one; Esc closes it
    ['history-scope', () => js(`document.querySelector('.ai-composer textarea').dispatchEvent(new Event('laki-history'))`), async () => (await hasText('.menu-seg [aria-selected="true"]', 'This bot')) && (await hasText('.menu .menu-item', 'Look at the open PRs')) && (await has('.menu[data-nav="key"]')) && js<boolean>("parseFloat(document.querySelector('.menu').style.maxHeight) <= 360")],
    ['history-all', () => clickText('.menu-seg button', 'All'), () => hasText('.menu-seg [aria-selected="true"]', 'All')],
    ['history-close', key('Escape'), async () => !(await has('.menu-seg'))],
    // Bots' list like the sidebar's rows, no × and no room kept past the lights (Page's close, flush); pinned on top and
    // on the rail; its Memory tab; ⋯ › Settings' tabs
    // @ in its box: the list, the lit row moved twice (a scroll call's Promise, kept as an effect's cleanup, took the page
    // down on the second), then shut with Esc
    ['bot-at', async () => {
      const box = '.bots-page .ai-composer textarea'
      const press = (k: string) => js(`document.querySelector(${q(box)}).dispatchEvent(new KeyboardEvent('keydown', { key: ${q(k)}, bubbles: true, cancelable: true }))`)
      const type = (t: string) => js(`(e => { e.focus(); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, ${q(t)}); e.dispatchEvent(new Event('input', { bubbles: true })) })(document.querySelector(${q(box)}))`)
      await type('@')
      await waitFor(() => has('.bots-page .pi-complete .pi-row.on'), 'the @ list')
      for (const k of ['ArrowDown', 'ArrowDown', 'Escape']) await press(k), await nap(150)
      await type('')
    }, async () => (await has('.bots-page .ai-composer textarea')) && !(await has('.pi-complete'))],
    // R164: its box from a line to its cap and scrolled, typed as you would: it never shrinks, and stays at the end as you
    // type there, where it was as you type in the middle; the caret readable, in front or not; Broadcast mode's copy as wide as its text
    ['bot-caret', async () => {
      const el = "document.querySelector('.bots-page .ai-composer textarea')"
      const add = async (t: string) => (await w.webContents.insertText(t), await nap(60)) // as typed; the scroll to the caret: the next frame's
      const at = () => js<{ h: number; top: number; left: number }>(`(e => ({ h: e.offsetHeight, top: Math.round(e.scrollTop), left: Math.round(e.scrollHeight - e.clientHeight - e.scrollTop) }))(${el})`)
      w.webContents.focus()
      await js(`${el}.focus()`)
      let was = await at()
      for (let i = 0; i < 30; i++) {
        await add(i % 5 === 2 ? 'one long line that wraps over the box, and then some more of it so it wraps at any width '.repeat(3) : `line ${i + 1}`)
        await add('\n')
        const now = await at()
        if (now.h < was.h || now.top < was.top || now.left > 24) throw new Error(`line ${i + 1}: ${JSON.stringify(was)} to ${JSON.stringify(now)}`)
        was = now
      }
      if (!was.top) throw new Error('never scrolled')
      for (const c of 'last') await add(c)
      if ((await at()).h !== was.h || (await at()).left > 24) throw new Error(`typed at the end: ${JSON.stringify(await at())}`)
      await js(`${el}.setSelectionRange(${el}.value.length >> 1, ${el}.value.length >> 1), ${el}.blur(), ${el}.focus()`)
      await add('m')
      const mid = await at()
      for (const c of 'iddle') await add(c)
      if ((await at()).top !== mid.top || (await at()).h !== mid.h) throw new Error(`typed in the middle: ${JSON.stringify(mid)} to ${JSON.stringify(await at())}`)
      const ink = () => js<boolean>(`(() => { const p = document.createElement('i'); p.style.color = 'var(--accent-ink)'; document.documentElement.append(p); const x = getComputedStyle(p).color; p.remove(); return getComputedStyle(${el}).caretColor === x })()`)
      for (const front of [false, true]) if (w.webContents.send('front', front), await nap(200), !(await ink())) throw new Error(`the caret's color, ${front ? 'in front' : 'behind another app'}`)
      await rpc('settingsSet', { broadcast: true })
      await add(' see /Users/someone/projects/shop ')
      await waitFor(() => js<boolean>(`document.querySelector('.bc-mirror')?.clientWidth === ${el}.clientWidth && document.querySelector('.bc-mirror').scrollHeight === ${el}.scrollHeight`), "Broadcast mode's copy, as wide as the text")
    }, async () => (await rpc('settingsSet', { broadcast: false }), await js(`(e => (e.select(), document.execCommand('delete')))(document.querySelector('.bots-page .ai-composer textarea'))`), await js<boolean>("document.querySelector('.bots-page .ai-composer textarea').value === '' && !document.querySelector('.bc-mirror')"))],
    // U350: its question answered from its row in Needs you, the page left as it is
    ['bot-ask', async () => {
      const id = (await rpc<View>('state')).bots![0].id
      await rpc('botAsk', { id, text: 'Which database do we take?' })
      await waitFor(() => js<boolean>("[...document.querySelectorAll('.need-bot .need-acts button')].map(b => b.textContent.trim()).join() === 'Redis,Postgres,Open chat'"), 'its options in Needs you')
      await clickText('.need-bot .need-acts button', 'Postgres')
    }, async () => !(await has('.need-bot')) && (await has('.bots-page')) && (await rpc<{ chat: { ask?: { picked?: string } }[] }>('aiState', { chat: `bot:${(await rpc<View>('state')).bots![0].id}` })).chat.some(m => m.ask?.picked === 'Postgres')],
    // B38: the same from the menu bar's Inbox: one card for the bot, its option answers it
    ['bot-inbox', async () => {
      await rpc('settingsSet', { menuBarClick: 'inbox' })
      await rpc('botAsk', { id: (await rpc<View>('state')).bots![0].id, text: 'Which database do we take?' })
      inboxOpen()
      const k = <T>(code: string) => (inboxWin && !inboxWin.isDestroyed() ? (inboxWin.webContents.executeJavaScript(code, true) as Promise<T>) : Promise.resolve(undefined))
      await waitFor(async () => (await k<number>("[...document.querySelectorAll('.card')].filter(c => /asks you/.test(c.textContent) && /Redis/.test(c.textContent)).length")) === 1, 'its card in the Inbox, once')
      writeFileSync(join(dir, 'inbox-window.png'), (await inboxWin!.webContents.capturePage()).toPNG())
      await k("[...document.querySelectorAll('.card button')].find(b => /Redis/.test(b.textContent)).click()")
      await waitFor(async () => !(await has('.need-bot')), 'answered')
      await rpc('settingsSet', { menuBarClick: 'menu' })
    }, async () => (await rpc<{ chat: { ask?: { picked?: string } }[] }>('aiState', { chat: `bot:${(await rpc<View>('state')).bots![0].id}` })).chat.some(m => m.ask?.picked === 'Redis')],
    ['bot-pins', async () => (botAi?.close(), await rpc('botSet', { id: (await rpc<View>('state')).bots![0].id, pinned: true, railPin: true }), await waitFor(() => has('.rail-pin[aria-label^="Reviewer"]'), 'its rail pin')), () => js<boolean>("!!document.querySelector('.bots-pinned .bot-row .glyph') && !document.querySelector('.settings-page[aria-label=\"Bots\"] > .settings-head [aria-label^=\"Close\"]') && document.querySelector('.main')?.dataset.flush === ''")],
    // A187, A186: its Tasks: the queue's switch and its line, a task moved up by its grip's arrow
    ['bot-tasks', async () => {
      const id = (await rpc<View>('state')).bots![0].id
      await rpc('botSet', { id, quiet: { from: '00:00', to: '23:59' } }) // nothing handed out here
      for (const text of ['Tidy the docs', 'Fix the login']) await rpc('botTask', { id, op: 'add', text })
      await clickText('.bot-bar [role=tab]', 'Tasks')
      await waitFor(() => js<boolean>("document.querySelectorAll('.bot-task-grip').length === 2"), 'two tasks')
      await js("(e => (e.focus(), e.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))))(document.querySelectorAll('.bot-task-grip')[1])")
      await waitFor(async () => (await rpc<View>('state')).bots![0].tasks?.[0].text === 'Fix the login', 'moved up')
      await click('.bot-part .switch-row')()
      await waitFor(() => hasText('.bot-part .switch-row', 'Next: “Fix the login” · waits: quiet till'), 'its line')
    }, async () => {
      const id = (await rpc<View>('state')).bots![0].id
      await rpc('botSet', { id, queue: null, quiet: null, tasks: [] })
      return !(await rpc<View>('state')).bots![0].queue
    }],
    ['bot-memory', () => clickText('.bot-bar [role=tab]', 'Memory'), () => has('.bot-mem-tab .mem-new textarea')],
    // U172: Settings from a bot's tab, two sections, Escape: that bot, that tab
    ['settings-back', async () => {
      await link('laki://settings')()
      await waitFor(() => has('.settings-page .settings-nav'), 'Settings')
      await clickText('.settings-nav > button', 'Voice')
      await key('Escape')()
    }, async () => !(await has('.settings-page .settings-nav')) && (await has('.bot-mem-tab .mem-new textarea'))],
    ['bot-settings', async () => {
      if (!(await has('.bot-bar'))) { // test:sheet's page: no walk before it
        const id = (await rpc<View>('state')).bots?.[0]?.id ?? (await rpc<{ id: string }>('botAdd', { name: 'Reviewer', about: 'Reads the open PRs and says what is risky.' })).id
        await waitFor(async () => (await link(`laki://bots/${id}`)(), await nap(300), has('.bot-bar')), 'its page')
      }
      await clickText('.bot-bar [role=tab]', 'Settings') // a tab of its own
      await nap(500) // its cards come in
    }, () => hasText('.bot-parts [role=tab]', 'Runs with')],
    // A337: its Instructions changed as you click away: said, Undo puts them back, History has both
    ['bot-texts', async () => {
      const b = async () => (await rpc<View>('state')).bots![0]
      const field = "[...document.querySelectorAll('.bot-set .bot-field')].find(e => /^Instructions/.test(e.innerText)).querySelector('textarea')"
      const type = (text: string) => js(`(e => (Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, ${JSON.stringify(text)}), e.dispatchEvent(new Event('input', { bubbles: true })), e.dispatchEvent(new FocusEvent('focusout', { bubbles: true })), 0))(${field})`)
      await type('Never merge on a Friday.')
      await waitFor(async () => (await b()).instructions === 'Never merge on a Friday.', 'saved')
      await nap(500) // the window has it too: what Undo goes back to
      await type('n')
      await waitFor(() => hasText('.toast', 'Instructions saved'), 'said')
      await waitFor(async () => (await b()).instructions === 'n', 'the slip saved')
      await nap(300) // its own toast, the newest
      await js("[...document.querySelectorAll('.toast')].filter(t => /Instructions saved/.test(t.innerText)).at(-1).querySelector('.toast-undo').click()")
      await waitFor(async () => (await b()).instructions === 'Never merge on a Friday.' && (await js<string>(`${field}.value`)) === 'Never merge on a Friday.', 'undone, in the field too')
      await js("[...document.querySelectorAll('.bot-set .bot-field')].find(e => /^Instructions/.test(e.innerText)).querySelector('.bot-was > summary').click()")
      await waitFor(() => js<boolean>("document.querySelectorAll('.bot-was[open] details').length >= 2"), 'both in History')
      await pic('bot-texts-history')
      await rpc('botSet', { id: (await b()).id, instructions: '' })
    }, () => has('.bot-set .bot-was')],
    // U130: each part: every control named, every aria-describedby at text in sight; Never ask me on and off, saved
    ['bot-settings-parts', async () => {
      const never = async () => !!(await rpc<View>('state')).bots![0].never
      for (const want of [true, false]) await clickText('.bot-set [role=switch]', 'Never ask me'), await waitFor(async () => (await never()) === want && (await hasText(`.bot-set [role=switch][aria-checked=${want}]`, 'Never ask me')), `Never ask me ${want ? 'on' : 'off'}`)
      for (const part of ['Runs with', 'Limits', 'Folders', 'Permissions', 'Vault', 'Tools', 'General']) {
        await clickText('.bot-parts [role=tab]', part)
        await waitFor(() => hasText('.bot-parts [aria-selected=true]', part), part)
        await nap(200)
        const bad = await js<string[]>(`(() => {
          const text = ids => (ids ?? '').split(' ').map(id => document.getElementById(id)?.innerText ?? '').join(' ').trim()
          const named = e => e.getAttribute('aria-label') || text(e.getAttribute('aria-labelledby')) || [...(e.labels ?? [])].some(l => l.innerText.trim()) || (e.role === 'switch' && e.innerText.trim())
          return [...document.querySelectorAll('.bot-set :is(input, select, textarea, [role=switch], [aria-describedby])')]
            .filter(e => (e.matches('input, select, textarea, [role=switch]') && !named(e)) || (e.hasAttribute('aria-describedby') && !text(e.getAttribute('aria-describedby'))))
            .map(e => e.outerHTML.slice(0, 120))
        })()`)
        if (bad.length) throw new Error(`${part}: no name or no text: ${bad.join(' | ')}`)
        if (await js<boolean>("(e => e.scrollWidth > e.clientWidth + 1)(document.querySelector('.bot-set').parentElement)")) throw new Error(`${part} scrolls sideways`)
      }
    }, () => hasText('.bot-set .set-head h3', 'Asking and alerts')],
    // A194: what its 7 days went on, by why each turn ran; wake-ups for nothing: Pick one opens the Wake-up model's part
    ['bot-spend-by', async () => {
      const turns = join(dataDir(), 'bots', (await rpc<View>('state')).bots![0].id, 'turns')
      mkdirSync(turns, { recursive: true })
      const rows = [['you', 0.42], ['routine', 0.2], ['wake', 0.05, true], ['wake', 0.05, true], ['checkin', 0.02], ['event', 0.08]] as const
      rows.forEach(([why, cost, quiet], i) => (at => writeFileSync(join(turns, `${at}.jsonl`), `${JSON.stringify({ kind: 'trigger', at, why, text: 'x' })}\n${JSON.stringify({ kind: 'end', at, ms: 5, cost, ...(quiet && { quiet }) })}\n`))(Date.now() - 60_000 * (i + 1)))
      await clickText('.bot-parts [role=tab]', 'Limits')
      await waitFor(() => hasText('.bot-by li', 'Routines 1, $0.20'), 'the split')
      await waitFor(() => hasText('.bot-costs', '2 of its 3 wake-ups found nothing new'), 'the empty ones')
      await js("document.querySelector('.bot-by-bar').scrollIntoView({ block: 'center' })")
      await pic('bot-spend-by')
      await clickText('.bot-costs button', 'Pick one')
    }, () => hasText('.bot-parts [aria-selected=true]', 'Runs with')],
    ['bot-rm', async () => (await click('.bot-bar [aria-label^="Group, pins"]')(), await clickText('[role=menu] [role^=menuitem]', 'Delete'), await answer('Delete')), async () => !(await rpc<View>('state')).bots?.length],
    // A191: back from Deleted (n), the same bot, off; then gone again
    ['bot-back', async () => {
      await waitFor(() => has('.bots-gone'), 'Deleted (n)')
      await click('.bots-gone')()
      await waitFor(() => item('Restore Reviewer'), 'its menu')
      await clickText('.menu-item', 'Restore Reviewer')
      await waitFor(async () => !!(await rpc<View>('state')).bots?.some(b => b.name === 'Reviewer' && b.off), 'back, off')
      await rpc('botRm', { id: (await rpc<View>('state')).bots!.find(b => b.name === 'Reviewer')!.id })
    }, async () => !(await rpc<View>('state')).bots?.length],
    // U23: Bots' rail button again keeps Bots (its aria-current page); Projects' leaves it
    ['bots-again', click('[data-rail="bots"]'), async () => (await has('.bots-page')) && (await has('[data-rail="bots"][aria-current="page"]'))],
    // V103: a workspace given to it says so in the status bar; its menu takes it back, and who made it is said again
    ['bots-followed', async () => {
      const { id } = await rpc<{ id: string }>('botAdd', { name: 'Follower' }) // its own: the earlier ones may be deleted by now
      const d = await named('dark-mode')
      await rpc('botKeepWs', { id, ws: d.id })
      await click(row(d.id))()
      await waitFor(() => hasText('.status .created-by', 'Followed by Follower'), 'Followed by')
      await click('.status .created-by')()
      await waitFor(() => item("Open Follower's chat"), 'its menu')
      await clickText('.menu-item', 'Take back from Follower')
      await waitFor(async () => !(await hasText('.status .created-by', 'Followed by')), 'taken back')
    }, async () => (await rpc<View>('state')).workspaces.every(w => !w.keptBy)],
    ['bots-off', async () => (await click('[data-rail="projects"]')(), await rpc('settingsSet', { bots: false })), async () => !(await has('[data-rail="bots"]')) && !(await has('.bots-page'))],
    // several questions at once on Needs you's card: where you are and the count, Skip (the first passed: 1 skipped,
    // its Change), Change back to it; its tab closed after
    ['ask-steps', async () => {
      const cf = await named('checkout-flow')
      quizTab = (await rpc<{ id: string }>('tabNew', { ws: cf.id, preset: 'claude', prompt: 'quizzes' })).id
    }, () => hasText('.ask-steps', '1 of 3 · 0 answered')],
    ['ask-skip', () => clickText('.ask-steps button', 'Skip'), async () => (await hasText('.ask-steps', '2 of 3 · 0 answered, 1 skipped')) && (await hasText('.ask-skipped', 'Skipped: Database'))],
    ['ask-change', () => clickText('.ask-skipped button', 'Change'), () => hasText('.ask-steps', '1 of 3 · 0 answered')],
    ['ask-steps-off', () => rpc('tabClose', { id: quizTab }), async () => !(await has('.ask-steps'))],
    // U147: Settings' Screen reader: On, a live terminal has its text for one (xterm's accessible tree), Off again none
    ['term-spoken', async () => {
      await link(`laki://ws/${(await named('checkout-flow')).id}`)()
      await waitFor(() => has('.pane .xterm'), 'its terminal')
      for (const [v, n] of [['on', 'some'], ['off', 'none']] as const) {
        await rpc('settingsSet', { screenReader: v })
        await waitFor(() => js<boolean>(`(document.querySelector('.pane .xterm .xterm-accessibility')?.textContent.trim() ?? '') ${n === 'some' ? '!==' : '==='} ''`), `${n} of its text in the tree with ${v}`)
      }
      await rpc('settingsSet', { screenReader: 'auto' })
    }, '.pane .xterm'],
    // U155: in Recent ⌘↓ goes to the next row as drawn, never to one folded away
    ['side-recent-keys', async () => {
      const rows = () => js<string[]>("[...document.querySelectorAll('.sidebar .recent [data-row^=\"ws:\"]')].map(x => x.dataset.row.slice(3))")
      const sel = () => js<string>("document.querySelector('.sidebar .ws.sel')?.dataset.row?.slice(3) ?? ''")
      await rpc('settingsSet', { sideView: 'recent' })
      await waitFor(async () => (await rows()).length > 2, 'Recent')
      const [a, b, c] = await rows()
      await js(`document.querySelector('.sidebar [data-row="ws:${a}"]').click()`)
      await waitFor(async () => (await sel()) === a, 'the first row')
      for (const want of [b, c]) await key('ArrowDown', true)(), await waitFor(async () => (await sel()) === want, `the row under it (${want})`)
      await key('ArrowUp', true)()
      await waitFor(async () => (await sel()) === b, 'back up')
      await key('b', true)() // the sidebar hidden: ⌘↓ goes on all the same
      await waitFor(async () => !(await has('.sidebar')), 'no sidebar')
      await key('ArrowDown', true)()
      await nap(300)
      await key('b', true)()
      await waitFor(async () => !!(await sel()) && (await sel()) !== b, 'another one picked with the sidebar hidden')
      await rpc('settingsSet', { sideView: null })
    }, '.sidebar .project:not(.recent)'],
    // U154: ⌘W on a page closes that page, never the tab hidden under it
    ['page-close', async () => {
      const n = (await rpc<View>('state')).tabs.length
      await link('laki://board')()
      await waitFor(() => has('.board'), 'the Board')
      await key('w', true)()
      await waitFor(async () => !(await has('.board')), 'the Board closed')
      if (await has('.ask-overlay')) throw new Error('it asks about the tab under it')
      if ((await rpc<View>('state')).tabs.length !== n) throw new Error('a tab closed with it')
    }, '.tab-list > .tab'],
    // U146: the tab bar by the keyboard: Tab goes from Review to a tab, its × beside its button; Enter opens it; one of them is the page you're on
    ['tab-keys', async () => {
      const tabs = await named('checkout-flow')
      await link(`laki://ws/${tabs.id}`)()
      await waitFor(() => has(`.ws.sel${row(tabs.id)}`), 'its row picked') // the Review tab before is another workspace's
      await waitFor(() => has('.review-tab'), 'its Review tab')
      const cur = (sel: string) => waitFor(() => js<boolean>(`(c => c.length === 1 && c[0].matches('${sel}'))(document.querySelectorAll('.tab-list [aria-current="page"]'))`), `only ${sel} is the page`)
      const enter = (sel: string) => js(`document.querySelector('${sel}').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))`)
      if (await has('.full-review')) await enter('.tab-list > .tab[data-gi] > .tab-go')
      await cur('.tab.sel > .tab-go')
      w.webContents.focus()
      await js("document.querySelector('.review-tab').focus()")
      for (const type of ['keyDown', 'keyUp'] as const) w.webContents.sendInputEvent({ type, keyCode: 'Tab' })
      await waitFor(() => js<boolean>("document.activeElement === document.querySelector('.tab-list > .tab[data-gi] > .tab-go')"), 'Tab from Review to the first tab')
      await enter('.review-tab')
      await cur('.review-tab')
      await waitFor(() => has('.full-review'), 'the review, opened by Enter')
      await enter('.tab-list > .tab[data-gi] > .tab-go')
      await cur('.tab.sel > .tab-go')
    }, () => js<boolean>("!document.querySelector('.full-review') && !document.querySelector('.tab-list [role=button] :is(button, [role=button])')")],
    // U144: a menu by the keys: its item has the focus, for a screen reader; Space picks (a submenu here); Esc gives it back to the button
    ['menu-keys', async () => {
      await link(`laki://ws/${(await named('checkout-flow')).id}`)()
      await waitFor(() => js<boolean>("(b => (b?.focus(), !!b && document.activeElement === b))(document.querySelector('.ws-more'))"), 'its ⋯')
      await js("document.querySelector('.ws-more').click()")
      const at = (n: number) => js<boolean>(`(i => i.length > 2 && document.activeElement === i[${n}])(document.querySelectorAll('.menu .menu-item'))`)
      await waitFor(() => at(0), 'its first item focused')
      await key('ArrowDown')()
      await waitFor(() => at(1), 'the second')
      const subs = await js<number>("[...document.querySelectorAll('.menu .menu-item')].findIndex(e => e.getAttribute('aria-haspopup'))")
      for (let i = 1; i < subs; i++) await key('ArrowDown')()
      if (subs > 0) await waitFor(() => at(subs), 'the one with a menu of its own'), await key(' ')(), await waitFor(() => js<boolean>("document.querySelectorAll('.menu').length === 2 && document.activeElement === document.querySelectorAll('.menu')[1].querySelector('.menu-item')"), "its submenu's first"), await key('Escape')(), await waitFor(() => at(subs), 'back on it')
      await key('Escape')()
    }, () => js<boolean>("!document.querySelector('.menu') && document.activeElement === document.querySelector('.ws-more')")],
    // U309: ⌘F in a Review of 50 files with the word: ⏎ goes through every one, 40 drawn at most, and round to the first
    ['review-find-far', async () => {
      const w = await named('dark-mode')
      const many = join(w.path, 'many')
      mkdirSync(many, { recursive: true })
      for (let i = 1; i <= 50; i++) writeFileSync(join(many, `f${String(i).padStart(2, '0')}.txt`), `one\nneedleword ${i}\nmany/x\n`)
      try {
        await click(row(w.id))()
        await waitFor(() => has('.review-tab'), 'the Review tab')
        await click('.review-tab')()
        await waitFor(async () => (await js<number>("document.querySelectorAll('.full-review section.fr-file [data-file^=\"many/\"]').length")) === 50, 'the fifty', 20_000)
        await js("document.querySelector('.full-review').closest('[data-find]')?.dispatchEvent(new CustomEvent('laki-find')) ?? document.querySelector('.full-review').dispatchEvent(new CustomEvent('laki-find'))")
        await waitFor(() => has('.diff-find input'), 'the find bar')
        await js("(e => (Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, 'needleword'), e.dispatchEvent(new Event('input', { bubbles: true }))))(document.querySelector('.diff-find input'))")
        await waitFor(() => hasText('.find-note', 'in 40 of 50 files'), 'how many of them')
        const at = () => js<string>("(r => r ? r.startContainer.parentElement.closest('section.fr-file').querySelector('[data-file]').dataset.file : '')([...(CSS.highlights.get('laki-find-on') ?? [])][0])")
        await waitFor(async () => (await at()).endsWith('f01.txt'), 'the first')
        const seen = [await at()]
        for (let i = 0; i < 50; i++) {
          await js("document.querySelector('.diff-find input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))")
          await waitFor(async () => (await at()) !== seen.at(-1), `on from ${seen.at(-1)}`)
          seen.push(await at())
        }
        if (new Set(seen).size !== 50 || seen.at(-1) !== seen[0]) throw new Error(`it went ${seen.map(x => x.slice(6, 8)).join(' ')}`)
        // find's 40, and those near the view (this workspace's own few): the ones round the last step's go once it has scrolled off
        await waitFor(async () => (await js<number>("document.querySelectorAll('.full-review section.fr-file .sp-diff').length")) <= 48, '48 files drawn at most')
        await pic('review-find-far')
        // U369: a tick a hit beside the scrollbar (close ones as one); a click goes to its hit; none once the bar closes
        await waitFor(() => js<boolean>("document.querySelectorAll('.full-review .find-ticks i').length > 5 && !!document.querySelector('.full-review .find-ticks i.on')"), 'the ticks')
        const count = () => js<string>("document.querySelector('.full-review .find-count').textContent")
        const to = await js<string>("(e => (e.click(), String(Number(e.dataset.hit) + 1)))([...document.querySelectorAll('.full-review .find-ticks i')].at(-2))")
        await waitFor(async () => (await count()).startsWith(`${to}/`), 'the tick’s hit')
        await waitFor(() => js<boolean>("document.querySelector('.full-review .find-ticks i.on')?.dataset.hit === String(Number(document.querySelector('.full-review .find-count').textContent.split('/')[0]) - 1)"), 'its tick marked')
        // a word in every path too: past the 40th, the 41st's own line, not its head and on to the 42nd's
        await js("(e => (Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, 'many/'), e.dispatchEvent(new Event('input', { bubbles: true }))))(document.querySelector('.diff-find input'))")
        await waitFor(async () => (await js<string>("document.querySelector('.find-count').textContent")) === '1/90' && (await at()).endsWith('f01.txt'), "50 heads and 40 files' lines")
        const on = (n: number) => js(`(e => { for (let i = 0; i < ${n}; i++) e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })) })(document.querySelector('.diff-find input'))`)
        await on(79), await waitFor(async () => (await at()).endsWith('f40.txt'), "the 40th's line")
        await on(1), await waitFor(async () => (await at()).endsWith('f41.txt'), 'the 41st')
        await on(1), await nap(100)
        if (!(await at()).endsWith('f41.txt')) throw new Error(`past its line, to ${await at()}`)
        await click('.diff-find [title^="Close"]')()
      } finally {
        rmSync(many, { recursive: true, force: true })
      }
    }, async () => !(await has('.diff-find'))],
    // U305: ⇧⌘] through its tabs and round to where it began
    ['tab-step', async () => {
      const at = () => js<number>("[...document.querySelectorAll('.tabbar .tab')].findIndex(t => t.classList.contains('sel'))")
      const press = (code: string) => js(`document.body.dispatchEvent(new KeyboardEvent('keydown', { key: ${q('')} + (${q(code)} === 'BracketRight' ? '}' : '{'), code: ${q(code)}, metaKey: true, shiftKey: true, bubbles: true, cancelable: true }))`)
      const [n, was] = [await js<number>("document.querySelectorAll('.tabbar .tab').length"), await at()]
      if (n < 2) throw new Error(`${n} tabs`)
      const seen = [was]
      for (let i = 0; i < n; i++) await press('BracketRight'), await nap(120), seen.push(await at())
      if (seen.at(-1) !== was || new Set(seen).size !== n) throw new Error(`it went ${seen.join(' › ')}`)
      await press('BracketLeft'), await waitFor(async () => (await at()) === seen.at(-2), 'back round the end')
      await press('BracketRight')
    }, () => has('.tabbar')],
    // F82: its setup script failed: the strip over its agent's box, Dismiss
    ['setup-failed', async () => {
      const cf = await named('checkout-flow')
      const p = (await rpc<View>('state')).projects.find(x => x.id === cf.project)!
      setupWas = p.config?.setup
      await rpc('projectSet', { id: p.id, config: { ...p.config, setup: "echo 'npm ERR! code E401'; echo 'npm ERR! a token is needed for this registry'; exit 3" } })
      const t = (await rpc<View>('state')).tabs.find(x => x.workspace === cf.id && x.kind === 'agent')!
      await rpc('run', { ws: cf.id, script: 'setup' })
      await waitFor(async () => !!(await named('checkout-flow')).setupFail, 'it failed')
      await link(`laki://ws/${cf.id}?tab=${t.id}`)()
    }, async () => (await hasText('.setup-strip .queue-what', 'Setup ended with code 3')) && (await hasText('.setup-strip .setup-tail', 'a token is needed')) && (await hasText('.setup-strip button', 'Open setup tab'))],
    ['setup-dismissed', async () => {
      await clickText('.setup-strip button', 'Dismiss')
      const cf = await named('checkout-flow')
      const s = await rpc<View>('state')
      await rpc('tabClose', { id: s.tabs.findLast(x => x.workspace === cf.id && x.kind === 'setup')!.id })
      await rpc('projectSet', { id: cf.project, config: { ...s.projects.find(x => x.id === cf.project)!.config, setup: setupWas } })
    }, async () => !(await has('.setup-strip'))],
    // a workspace's scheduled tasks on its agent tab: the pill, its menu (each task: Run now, Pause, Edit), Pause
    // ('Paused'), Edit (the Schedule page on its form); the task removed after
    ['sched-pill', async () => {
      const cf = await named('checkout-flow')
      schedId = (await rpc<{ id: string }>('scheduleSet', { project: cf.project, preset: 'claude', ws: cf.id, prompt: 'Check the build', when: 'every day at 8am', name: 'Morning check' })).id
      const t = (await rpc<View>('state')).tabs.find(x => x.workspace === cf.id && x.kind === 'agent')!
      await link(`laki://ws/${cf.id}?tab=${t.id}`)()
    }, () => hasText('.sched-pill', '1 scheduled · next')],
    ['sched-menu', click('.sched-pill'), async () => (await item('Morning check', true)) && (await waitFor(() => item('Pause'), 'Pause'), true)],
    ['sched-pause', async () => (await click('.sched-pill')(), await waitFor(() => item('Morning check', true), 'its row'), await waitFor(() => item('Pause', true), 'Pause')), () => hasText('.sched-pill', '1 scheduled · Paused')], // the menu anew: the screenshot's blur closes it
    ['sched-edit', async () => (await click('.sched-pill')(), await waitFor(() => item('Morning check', true), 'its row'), await waitFor(() => item('Edit…', true), 'Edit')), '.sched-form'],
    // #1: its form on away (Or when I step away…: 10 min unset), then back (its wait)
    ['sched-away', () => clickText('.sched-form .sched-missed', 'Or when I step away'), () => hasText('.sched-form .sched-event', 'when I step away for 10 min')],
    ['sched-back', async () => (await click('.sched-form .sched-event .nw-chip[aria-haspopup="menu"]')(), await waitFor(() => item('When I’m back', true), 'When I’m back')), () => has('.sched-form [aria-label="Wait after I’m back (minutes)"]')],
    // W112: another event: what comes too soon after a run waits, or is held
    ['sched-soon', async () => (await click('.sched-form .sched-event .nw-chip[aria-haspopup="menu"]')(), await waitFor(() => item('When CI fails', true), 'When CI fails'), await waitFor(() => hasText('.sched-soon', 'run it then'), 'it waits'), await click('.sched-soon')()), () => hasText('.sched-soon', 'hold it')],
    // #5: Report to: an agent tab picked from its chip's menu
    ['sched-report', async () => {
      const cf = await named('checkout-flow')
      const t = (await rpc<View>('state')).tabs.find(x => x.workspace === cf.id && x.kind === 'agent')!
      await click('.sched-form [data-field="reportTo"]')()
      await waitFor(() => item(`checkout-flow › ${t.name}`, true), 'its tab')
    }, () => hasText('.sched-form [data-field="reportTo"]', 'reports to checkout-flow ›')],
    ['sched-off', async () => (await rpc('scheduleRm', { id: schedId }), await click('.settings-page > .settings-head > button[aria-label="Close"]')()), async () => !(await has('.sched-pill')) && !(await has('.sched-form'))],
    // #2: build output of idle workspaces: a .next (git-ignored, a day old) in each worktree, a sweep, Settings ›
    // Resources › Disk's line, its button and its switch
    ['disk-build', async () => {
      const v = await rpc<View>('state')
      const repo = v.projects.find(p => !p.kind)!.path
      const common = spawnSync('git', ['-C', repo, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' }).stdout.trim()
      appendFileSync(join(common, 'info', 'exclude'), '\n.next/\n')
      const old = (Date.now() - 86400e3) / 1000
      for (const w of v.workspaces.filter(x => x.kind === 'worktree' && !x.archived && existsSync(x.path))) {
        mkdirSync(join(w.path, '.next', 'cache'), { recursive: true })
        writeFileSync(join(w.path, '.next', 'cache', 'build.bin'), Buffer.alloc(3 << 20))
        for (const f of ['.next/cache/build.bin', '.next/cache', '.next']) utimesSync(join(w.path, f), old, old)
      }
      await rpc('diskTidy', { what: 'build', days: 0 })
      await link('laki://settings/resources?spot=Disk')()
    }, async () => (await hasText('.disk-built', 'Freed')) && (await hasText('.disk-tidy', 'Build output of idle workspaces')) && hasText('.switch-row', 'Clear build output of idle workspaces')],
    ['disk-build-off', async () => (await key('Escape')(), (await has('.disk-built')) && (await click('.settings-page[role=dialog] .settings-head button[aria-label^="Close"]')())), async () => !(await has('.disk-built'))],
    // #9 Sidebar on the right: the rail right of the page, the side panel at its left, a terminal the same node after
    ['side-right', async () => {
      await js("document.querySelector('.pane.active .xterm')?.setAttribute('data-kept', '1')")
      await rpc('settingsSet', { sideRight: true })
    }, () => js<boolean>("(() => { const r = document.querySelector('.rail')?.getBoundingClientRect(), m = document.querySelector('.main')?.getBoundingClientRect(); return !!document.querySelector('.app.side-right') && !!r && !!m && r.left >= m.right - 1 && !!document.querySelector('.pane.active .xterm[data-kept]') })()")],
    ['side-right-off', () => rpc('settingsSet', { sideRight: false }), () => js<boolean>("(() => { const r = document.querySelector('.rail')?.getBoundingClientRect(), m = document.querySelector('.main')?.getBoundingClientRect(); return !document.querySelector('.app.side-right') && !!r && !!m && r.right <= m.left + 1 && !!document.querySelector('.pane.active .xterm[data-kept]') })()")],
    // E15: an agent's windows (laki_show: Shown.tsx, ShownBody.tsx): a picture, two compared, the UI kit's table, a form
    // whose answer the daemon gets as it's typed
    ['show-image', () => agentShows({ title: 'The cart, fixed', files: ['cart-after.png'] }), () => js<boolean>("!!document.querySelector('.shown-modal .art-big img') && !!document.querySelector('.shown-modal button[aria-label^=\"Draw and reply\"]') && (r => Math.abs(r.top - (innerHeight - r.bottom)) < 3)(document.querySelector('.shown-modal').getBoundingClientRect())")], // F38: the app's own button; in the window's middle
    // V110: a race's page: the files only one of them changed first, a file's diff under it, the facts' names at the left
    ['race', async () => {
      const project = (await named('fix-cart-total')).project
      const race = `walk${Date.now().toString(36)}`
      const made: { id: string; path: string }[] = []
      for (const name of ['race-a', 'race-b', 'race-c']) made.push(await rpc<{ id: string; path: string }>('wsNew', { project, preset: 'none', name, race }))
      made.forEach((m, i) => (writeFileSync(join(m.path, 'README.md'), `# Shop\n\nRacer ${i}.\n`), writeFileSync(join(m.path, `only-${i}.js`), 'export const n = 1\n'.repeat(i + 1))))
      await waitFor(() => has(row(made[0].id)), 'its row', 20_000)
      await js(`document.querySelector(${q(row(made[0].id))}).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 200, clientY: 300 }))`)
      await waitFor(() => hasText('.menu button', 'Compare the race'), 'its menu')
      await clickText('.menu button', 'Compare the race')
      await waitFor(() => js<boolean>("document.querySelectorAll('.compare-col').length === 3 && [...document.querySelectorAll('.compare-col')].every(c => /^only-/.test(c.querySelector('.compare-file .mono')?.textContent ?? ''))"), 'each one, its own file first', 20_000)
      await click('.compare-file')()
      await waitFor(() => has('.compare-files .sp-diff .dl-add'), "the file's diff")
    }, () => js<boolean>("(c => { c.scrollLeft = 200; const l = document.querySelector('.compare-labels').getBoundingClientRect(), y = s => [...document.querySelectorAll(s)].map(e => Math.round(e.getBoundingClientRect().top)); return l.left >= c.getBoundingClientRect().left - 1 && new Set(y('.at-size')).size === 1 })(document.querySelector('.compare'))")],
    ['race-off', async () => {
      for (const w of (await rpc<View>('state')).workspaces.filter(w => w.race && !w.archived)) await rpc('wsArchive', { id: w.id, force: true })
      await key('Escape')()
    }, async () => !(await has('.compare-col'))],
    ['show-compare', () => agentShows({ title: 'Before and after', files: ['cart-before.png', 'cart-after.png'], compare: true }), () => js<boolean>("document.querySelectorAll('.shown-modal .img-cmp-stack img').length === 2")],
    ['show-files', () => agentShows({ title: 'Two of them', files: ['cart-before.png', 'cart-after.png'] }), () => js<boolean>("document.querySelectorAll('.shown-modal .shown-thumbs > button img').length === 2")],
    // F67: a PDF as its pages, its notes going to that agent's tab
    ['show-pdf', () => agentShows({ title: 'The totals', files: ['totals.pdf'] }), () => js<boolean>("!!document.querySelector('.shown-modal .pdf-page > img') && !!document.querySelector('.shown-modal .pdf-mode')")],
    ['show-ui', () => agentShows({ title: 'Open PRs', ui: { ui: { type: 'table', each: 'rows', columns: [{ title: 'PR', value: '#{{n}}' }, { title: 'Title', value: '{{title}}' }] }, data: { rows: [{ n: 57, title: 'Dark mode' }, { n: 63, title: 'One-page checkout' }] } } }), () => js<boolean>("!!document.querySelector('.shown-modal .shown-ui > *')?.shadowRoot?.querySelector('table')")],
    ['show-form', () => agentShows({ title: 'Which look?', form: { properties: { copies: { type: 'integer', title: 'Copies', description: 'How many to print', minimum: 1, maximum: 9 }, look: { title: 'Look', options: [{ value: 'a', label: 'Calm', text: 'As it was', image: 'cart-before.png' }, { value: 'b', label: 'Bold', image: 'cart-after.png' }] } }, required: ['copies', 'look'] } }), '.shown-modal .shown-form .shown-card img'],
    ['show-form-sent', async () => {
      await typeIn('.shown-modal .shown-form input[type=number]', '3')
      await js("document.querySelectorAll('.shown-modal .shown-card input')[1].click()")
      await nap(450) // a click right after it came up answers nothing
      await click('.shown-modal .shown-foot button.primary')()
    }, async () => !(await has('.shown-modal')) && q(await shownAnswer) === q({ ...(await shownAnswer as object), values: { copies: 3, look: 'b' } })],
    // V58: a picture and two short choices: one capsule (.shown-seg), the strip still there; 2 picks the second; five
    // choices: the column of buttons as before
    ['show-choices', () => agentShows({ title: 'Ship it?', files: ['cart-after.png'], choices: ['Ship it', 'Not yet'] }), () => js<boolean>("document.querySelectorAll('.shown-modal .shown-seg > button').length === 2 && !!document.querySelector('.shown-modal .art-big img')")],
    ['show-choices-pick', async () => (await nap(450), await key('2')()), async () => !(await has('.shown-modal')) && (await shownAnswer as { choice?: string }).choice === 'Not yet'],
    ['show-choices-five', () => agentShows({ title: 'Which?', files: ['cart-after.png'], choices: ['One', 'Two', 'Three', 'Four', 'Five'] }), () => js<boolean>("!document.querySelector('.shown-modal .shown-seg') && document.querySelectorAll('.shown-modal .shown-foot > button').length === 5")],
    // U141: ⌘J with it up: a card, not over what's next; the walk comes round to it again
    ['show-next', async () => (await watch('.shown-pops', '.shown-pop'), await key('j', true)()), async () => !(await has('.shown-modal')) && (await has('.shown-pop')) && (await heardIn())],
    ['show-next-round', async () => {
      for (let i = 0; i < 20 && !(await has('.shown-modal')); i++) await key('j', true)(), await nap(250)
      await nap(450) // one just up takes no answer yet
    }, '.shown-modal .shown-foot > button'],
    ['show-choices-five-off', key('1'), async () => !(await has('.shown-modal'))],
    // V66: an empty workspace: its closed tabs under Recently closed, apart from the start cards; two of one name both there
    ['ready-reopens', async () => {
      await key('Escape')()
      const v = await rpc<View>('state')
      const w = await rpc<{ id: string }>('wsNew', { project: v.projects.find(p => !p.kind)!.id, preset: 'shell', name: 'ready-check' }, 60_000)
      for (let i = 0; i < 2; i++) await rpc('tabNew', { ws: w.id, preset: 'shell', name: 'logs' })
      for (const t of (await rpc<View>('state')).tabs.filter(t => t.workspace === w.id)) await rpc('tabClose', { id: t.id })
      await link(`laki://ws/${w.id}`)()
    }, () => js<boolean>("(l => l.filter(b => /Reopen logs/.test(b.textContent)).length === 2 && !document.querySelector('.ready-starts:not(.ready-reopens *) .ready-start.quiet'))([...document.querySelectorAll('.ready-reopens .ready-start.quiet')])")],
    // #5: the local main one commit ahead of origin's (its remote ref set a commit back): New workspace says so, Sync
    // moves it to main-backup and main to origin's, with Undo
    ['base-stray', async () => {
      const repo = (await rpc<View>('state')).projects.find(p => !p.kind)!.path
      const main = spawnSync('git', ['-C', repo, 'symbolic-ref', '--short', 'HEAD'], { encoding: 'utf8' }).stdout.trim()
      const r = spawnSync('git', ['-C', repo, 'update-ref', `refs/remotes/origin/${main}`, `${main}~1`], { encoding: 'utf8' })
      if (r.status !== 0) throw new Error(`git update-ref: ${r.stderr}`)
      await key('Escape')()
      await link('laki://new')()
    }, () => hasText('.nw-stray', 'only on your local')],
    ['base-sync', () => clickText('.nw-stray button', 'Sync'), () => hasText('.nw-stray', 'synced')],
    // E26: its PR merged: the strip over its agent's prompt offers a fresh branch
    ['followup-strip', async () => {
      await key('Escape')()
      const s = await shipped()
      const tab = (await rpc<View>('state')).tabs.find(t => t.workspace === s.id && t.kind === 'agent')!
      await link(`laki://ws/${s.id}?tab=${tab.id}`)()
    }, () => js<boolean>("(s => !!s && /PR #38\\s*merged/.test(s.textContent) && !s.querySelector('button.primary').disabled && document.getElementById(s.querySelector('button.primary').getAttribute('aria-describedby'))?.textContent === 'Commits made after the PR come along.')(document.querySelector('.followup-strip'))")],
    // U100: a file not committed: Continue waits, the card says why; narrow, its words wrap and its buttons stay whole
    ['followup-waits', async () => {
      writeFileSync(join((await shipped()).path, 'draft.txt'), 'not yet')
      await rpc('settingsSet', { diffStat: !!(await rpc<View>('state')).settings.diffStat }) // counted now, not at the next scan
      await waitFor(() => js<boolean>("document.querySelector('.followup-strip button.primary')?.disabled"), 'Continue off', 20000)
      await js("document.querySelector('.followup-strip').style.width = '300px'")
    }, () => js<boolean>("(s => /Commit or stash its 1 uncommitted file first\\./.test(s.querySelector('.followup-why').textContent) && s.querySelector('.queue-what').scrollWidth <= s.querySelector('.queue-what').clientWidth && [...s.querySelectorAll('button')].every(b => b.scrollWidth <= b.clientWidth + 1 && b.getBoundingClientRect().right <= s.getBoundingClientRect().right))(document.querySelector('.followup-strip'))")],
    ['followup-again', async () => (rmSync(join((await shipped()).path, 'draft.txt')), await rpc('settingsSet', { diffStat: !!(await rpc<View>('state')).settings.diffStat }), await js("document.querySelector('.followup-strip').style.width = ''"), await waitFor(() => js<boolean>("document.querySelector('.followup-strip button.primary')?.disabled === false"), 'Continue on again', 20000)), '.followup-strip'],
    // E26: /secret in the Reader's box: its dialog, over it
    ['secret-dialog', async () => {
      await key('Escape')()
      await click(row((await named('fix-cart-total')).id))()
      await readAs('Reader')
      await waitFor(() => has('.rd-box textarea'), "the Reader's box")
      await say('/secret')
    }, () => hasText('.ask-box', 'Attach a secret')],
    ['secret-off', key('Escape'), async () => !(await has('.ask-box'))],
    ['secret-named', () => say('/secret DEPLOY_TOKEN'), async () => (await hasText('.ask-box', 'Secret · DEPLOY_TOKEN')) && (await has('.ask-box input[type=password]'))], // U97: the value's dialog at once
    ['secret-pasted', async () => (await key('Escape')(), await say(`/secret github_pat_${'fake'.repeat(20)}`), (await has('.ask-box')) || (await click('.rd-box button.primary')())), () => hasText('.ask-box', 'Attach a secret')], // a key where its name goes, long as they are: asked for a name
    ['secret-named-off', key('Escape'), async () => !(await has('.ask-box'))],
    // a Browsers page's screenshot saved (into the walk's folder, never your Downloads): its toast attaches it to the
    // Reader's box you were last in, as a thumbnail, not sent
    ['web-page', async () => {
      webPage = createServer((_q, r) => void r.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>Totals</title><body style="margin:0;height:3000px;font:16px sans-serif;background:#fff"><h1>Cart totals</h1><p id=p>Small print</p>'))
      await new Promise<void>(r => webPage!.listen(0, '127.0.0.1', r))
      const t = await rpc<{ id: string }>('quickNew', { kind: 'browsers', url: `http://127.0.0.1:${(webPage.address() as AddressInfo).port}/` })
      ws.web = await named(t.id)
      await nap(600) // the window's view has it
      await waitFor(async () => (await link(`laki://ws/${t.id}`)(), await nap(300), has('.browser-pane:not(.hidden) webview')), 'the page')
      await waitFor(() => js<boolean>("document.querySelector('.browser-pane:not(.hidden) webview')?.getTitle?.() === 'Totals'"), 'it loaded')
    }, () => js<boolean>("!!document.querySelector('.browser-pane:not(.hidden) webview')")],
    // a pinch enlarges it around the fingers, two fingers move it, its layout and zoom as they were
    ['web-pinch', async () => {
      const page = webContents.getAllWebContents().find(x => x.getType() === 'webview' && x.getTitle() === 'Totals')!
      const look = () => page.executeJavaScript('[innerWidth, document.querySelector("#p").offsetTop, scrollY].join()') as Promise<string>
      const style = () => js<string>("(s => `${s.scale} ${s.translate}`)(document.querySelector('.browser-pane:not(.hidden) webview').style)")
      const was = await look()
      await pinch(page, 200, 100, 30)
      const [zoomed, at] = [await style(), await look()]
      writeFileSync(join(dir, 'web-pinched.png'), (await w.webContents.capturePage()).toPNG())
      page.sendInputEvent({ type: 'mouseWheel', x: 200, y: 100, deltaX: -60, deltaY: -60, canScroll: true })
      await nap(300)
      if (!(Number(zoomed.split(' ')[0]) > 1.5) || at !== was) throw new Error(`pinched: ${zoomed}; the page ${was}, then ${at}`)
      if ((await style()) === zoomed || (await look()) !== was) throw new Error(`two fingers: ${await style()}; the page ${await look()}`)
      await pinch(page, 200, 100, -60)
    }, () => js<boolean>("document.querySelector('.browser-pane:not(.hidden) webview').style.scale === ''")],
    ['shot-saved', async () => {
      app.setPath('downloads', dir)
      await click('.browser-pane:not(.hidden) .web-tools [aria-label^="Screenshot"]')()
      await waitFor(() => hasText('[role=menu] [role^=menuitem]', 'Save to Downloads'), 'its menu')
      await clickText('[role=menu] [role^=menuitem]', 'Save to Downloads')
    }, async () => (await hasText('.toast button', 'Attach to ')) && (await hasText('.toast button', 'Attach to…')) && (await hasText('.toast button', 'Open')) && (await hasText('.toast button', 'Reveal in Finder'))],
    ['shot-attach', () => clickText('.toast button', 'Attach to '), () => js<boolean>("!!document.querySelector('.rd-box')?.closest('.reader')?.querySelector('.rd-images img')")],
    // U96: ⌘⏎ from the note's field, twice at once: the notes in the agent's prompt, once: its terminal's, or the Reader's box
    // while that's shown (U347: after shot-attach it is)
    ['pdf-send', async () => {
      await pdfMark()
      await js("(e => { for (let i = 0; i < 2; i++) e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', metaKey: true, bubbles: true, cancelable: true })) })(document.querySelector('.pdf .art-draft input'))")
      await nap(1000) // a second one, if any, too
    }, async () => {
      const c = await named('fix-cart-total')
      const all = await Promise.all((await rpc<View>('state')).tabs.filter(t => t.kind === 'agent' && t.workspace === c.id).map(t => rpc<string>('screen', { target: t.id, lines: 60 })))
      const box = await js<string>("[...document.querySelectorAll('.rd-box textarea')].map(e => e.value).join('\\n')")
      return [...all, box].join('\n').split('Notes on the PDF').length === 2
    }],
    // U4, last (it empties the world): no project, Welcome; the demo's gh is signed out: its row has Sign in, what passes one line
    ['welcome', async () => {
      for (const w of (await rpc<View>('state')).workspaces) await rpc('wsRm', { id: w.id }).catch(() => {})
      for (const p of (await rpc<View>('state')).projects) await rpc('projectRm', { id: p.id }).catch(() => {})
      await waitFor(() => has('.welcome-checks .check'), 'its checks (each agent asked whether it is signed in)', 20_000)
    }, async () => (await has('.welcome')) && (await hasText('.welcome-checks .check', 'not signed in')) && (await hasText('.welcome-checks button', 'Sign in')) && (await has('.welcome-ready'))],
    // R197: its page dying twice in a row: at once again, then the plain page that says so, whose Reload brings Laki back. The last step
    ['window-died', async () => {
      const crash = async () => {
        const gone = new Promise(r => w.webContents.once('render-process-gone', r))
        w.webContents.forcefullyCrashRenderer()
        await gone
      }
      await crash()
      await waitFor(() => has('.app').catch(() => false), 'back at once')
      await crash()
      await waitFor(() => hasText('h1', "Laki's window keeps stopping").catch(() => false), 'the plain page')
      if (await js<boolean>("!!document.querySelector('script')")) throw new Error('a script in it')
      await js("[...document.querySelectorAll('a')].find(a => a.textContent === 'Reload').click()")
    }, () => has('.app').catch(() => false)],
  ]
  // the first run (LAKI_SMOKE_FIRST, ui-smoke.ts' own short launch on an empty data folder, before the demo's): Welcome
  const firstRun: typeof steps = [
    ['first-welcome', null, '.welcome'],
  ]
  // the README stills' desktop: a bright, macOS-like wallpaper (soft light from the top left, warm at the bottom right)
  const WALL = 'radial-gradient(60% 70% at 15% 10%, #bfe3ff, transparent 70%), radial-gradient(55% 60% at 85% 20%, #f6c6e8, transparent 70%), radial-gradient(70% 70% at 75% 95%, #ffd9a8, transparent 70%), linear-gradient(160deg, #9fc8f2, #e9b8d8 55%, #f7c99a)'
  // M1: the rich demo world (LAKI_DEMO_RICH): the README's stills instead of the walk, each in Laki's two themes (dark,
  // then light): Needs you with its answer buttons, a workspace's Done check and Collision radar, the phone's view
  const readme: typeof steps = []
  // the main panel's left edges (--pane-x): the terminal's text, the tab bar's first tab's icon, the check's icon and its
  // rows' marks start within 1px of one another (the words after an icon on --pane-x2)
  const aligned = () => js<boolean>("(() => { const x = s => document.querySelector(s)?.getBoundingClientRect().left; const term = document.querySelector('.check-strip') ? x('.pane.active .xterm-screen') ?? x('.xterm-screen') : undefined; const at = [x('.tab-list > :first-child :is(.icon-svg, .glyph)'), x('.check-strip .queue-head > :first-child'), x('.check-strip .check-mark')]; return term !== undefined && at.every(v => v !== undefined && Math.abs(v - term) <= 1) })()")
  // a still shows none of the demo's insides: the fakes, the temp folder (the page's words, and the terminals of the two
  // workspaces the stills show: canvas, not in its words)
  const leftovers = async () => {
    const tabs = (await rpc<View>('state')).tabs.filter(t => t.workspace === ws.cart?.id || t.workspace === ws.co?.id)
    const texts = [await js<string>('document.body.innerText'), ...(await Promise.all(tabs.map(t => rpc<string>('screen', { target: t.id, lines: 40 }).catch(() => ''))))]
    return texts.map(x => x.match(/fake|\/private\/tmp|laki-ui-/i)?.[0]).find(Boolean)
  }
  const size = (wd: number, h: number) => (w.isMaximized() && w.unmaximize(), w.setMinimumSize(Math.min(wd, 700), 400), w.setSize(wd, h), nap(600))
  if (process.env.LAKI_DEMO_RICH) {
    readme.push(['readme-setup', async () => {
      await size(1440, 900)
      // a desktop behind the glass (a capture has none: the window's vibrancy isn't in it): a bright wallpaper, the
      // hardest for a dark theme's text, so the stills show what glass reads like on a real one (themes.ts glassOf)
      await js(`document.head.insertAdjacentHTML('beforeend', ${q(`<style>html[data-wall] body::before { content: ''; display: block !important; position: fixed; inset: 0; z-index: -1; pointer-events: none; background: ${WALL} !important; }</style>`)}); document.documentElement.dataset.wall = ''`)
      ws.cart = await named('fix-cart-total')
      ws.co = await named('checkout-flow')
      await rpc('settingsSet', { radar: true })
      await rpc('projectSet', { id: ws.cart.project, config: { lint: 'echo "eslint: 0 problems"', test: 'echo "✖ total rounds to cents: 0.30000000000000004 !== 0.3"; exit 1', check: { steps: ['lint', 'test'] } } })
      // a collision: checkout-flow changes the lines fix-cart-total changes
      writeFileSync(join(ws.co.path, 'src/cart.js'), 'export function total(items) {\n  return items.reduce((s, i) => s + i.price * i.qty, 0)\n}\n')
      // two agents ask to run a command: Needs you's cards
      const v = await rpc<View>('state')
      const askers = await Promise.all(['rate-limiter', 'onboarding-screens'].map(async n => (await rpc<{ id: string }>('tabNew', { ws: (await named(n)).id, preset: 'claude' })).id))
      for (const id of askers) await claudeUp(id)
      for (const id of askers) await rpc('send', { target: id, text: 'perm bash :: npm test' })
      // fix-cart-total's agent finishes a turn: its Done check runs
      const tab = v.tabs.find(t => t.workspace === ws.cart.id && t.kind === 'agent')!
      await rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'fix the cart total rounding' } })
      await nap(300)
      await rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Totals round to cents now, so 0.1 + 0.2 shows as 0.30. Added a test for it.' } })
      await click(row(ws.co.id))()
      await click('.onboard-bar button')() // Get started's bar: hidden, as most have it by then
    }, () => hasText('.needs-allow-all', 'Allow all (2)')])
    for (const [theme, look] of [['laki', 'dark'], ['laki-light', 'light']]) {
      readme.push([`readme-needs-you-${look}`, async () => (await size(1440, 900), await key('Escape')(), await rpc('settingsSet', { theme, themeAuto: false }), await click(row(ws.co.id))(), await js("document.querySelector('.side-scroll').scrollTop = 0"), await nap(800)), '.needs-cards']) // Needs you from its head (the row's click scrolls; a still's sticky head isn't redrawn)
      // T7: the AI button over the check's strip, not on it (nothing docked at the bottom under it: data-dock); docked in
      // the status bar (its default), nothing floats there
      readme.push([`readme-check-radar-${look}`, async () => (await click(row(ws.cart.id))(), await waitFor(async () => (await has('.check-strip')) && (await has(`${row(ws.cart.id)} .ws-radar`)), 'its check and the radar', 30000)), async () => (await has('.check-strip')) && (await js<boolean>("(f => !f || [...document.querySelectorAll('[data-dock=\"bottom\"]')].every(d => (a => (b => b.height === 0 || b.right <= a.left || b.left >= a.right || b.bottom <= a.top || b.top >= a.bottom)(d.getBoundingClientRect()))(f.getBoundingClientRect())))(document.querySelector('.ai-fab-wrap'))")) && (await aligned())])
      readme.push([`readme-phone-${look}`, async () => (await click(row(ws.co.id))(), await size(390, 844), await waitFor(() => has('.phone-bar'), 'the bottom bar'), (await has('.sidebar')) || (await click('.phone-bar .pb-item')()), await waitFor(() => has('.side-scroll'), 'the drawer'), await js("document.querySelector('.side-scroll').scrollTop = 0"), await nap(1500)), '.app.narrow']) // the drawer (Projects on the bottom bar), Needs you at its top, its cards settled
    }
    readme.push(['readme-done', () => size(1440, 900), async () => true])
  }
  // test:sheet (scripts/ui-sheet.ts' LAKI_SHEET, JSON: { looks, themes }): the walk's pages in each look and theme at
  // 1440×900, then the phone's (390×844) for SHEET_PHONE's, each named <look>-<theme>-<page> with its layout facts; no
  // flows. Each page's picture waits for its sheetSel: what must show visible, what must not (left over from the page
  // before) gone; else the step fails, named
  const sheet: typeof steps = []
  const sheetWhy = new Map<string, () => Promise<string>>()
  const shown = (sel: string) => js<boolean>(`[...document.querySelectorAll(${q(sel)})].some(e => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 0)`)
  if (process.env.LAKI_SHEET) {
    const { looks, themes, set } = JSON.parse(process.env.LAKI_SHEET) as { looks: string[]; themes: string[]; set?: Record<string, unknown> } // set: LAKI_SHEET_SET's settings
    // LAKI_SHEET_WALL=bright|dark: a desktop behind the glass (the README stills' bright one, or a dark one), to compare a
    // look's glass over each (a capture has none: the window's vibrancy isn't in it)
    const wall = { bright: WALL, dark: 'radial-gradient(60% 70% at 15% 10%, #1f3a66, transparent 70%), radial-gradient(55% 60% at 85% 20%, #4a2347, transparent 70%), linear-gradient(160deg, #0d1424, #1c1026 55%, #2a1a10)' }[process.env.LAKI_SHEET_WALL ?? '']
    if (wall) await js(`document.head.insertAdjacentHTML('beforeend', ${q(`<style>html[data-wall] body::before { content: ''; display: block !important; position: fixed; inset: 0; z-index: -1; pointer-events: none; background: ${wall} !important; }</style>`)}); document.documentElement.dataset.wall = ''`)
    await rpc('settingsSet', { bots: true }) // bot-settings: the rail the same on every page
    await shipped() // E26: in every look's sidebar, not only from the first follow-up page on
    // Projects again: the Review tab closed as you would (its agent's tab clicked: the review's own key opens it), then
    // the workspace's row and its Terminal
    const back = async () => {
      await key('Escape')()
      if (await has('.settings-page[role=dialog]')) await click('.settings-page[role=dialog] .settings-head button[aria-label^="Close"]')() // a rail page (the Board: Esc stays) by its ×
      if (await has('.full-review')) await clickText('.tab-list > .tab[data-gi]', 'claude')
      ws.cart ??= await named('fix-cart-total')
      if (await has('.bots-page')) await link(`laki://ws/${ws.cart.id}`)(), await waitFor(async () => !(await has('.bots-page')), 'the Bots page gone') // no × of its own, and a phone has no row under it
      await click(row(ws.cart.id))()
      await readAs('terminal')
    }
    // every wide one first: a phone's row click hides the sidebar and the rail, which a wide page then lacks
    // macOS's Increase contrast emulated (prefers-contrast: more, through the DevTools protocol): the main pages again,
    // named <page>-contrast, first
    const contrast = async (on: boolean) => {
      if (!w.webContents.debugger.isAttached()) w.webContents.debugger.attach('1.3')
      await w.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-contrast', value: on ? 'more' : '' }] })
    }
    for (const look of looks)
      for (const theme of themes)
        for (const n of SHEET_CONTRAST) {
          const [, go] = steps.find(x => x[0] === n)!
          const name = `${look}-${theme}-${n}-contrast`
          const { want, not } = sheetSel(n, false)!
          sheetWhy.set(name, async () => `${n} (contrast) in ${look}, ${theme}: ${!(await shown(want)) ? `no ${want} shown` : `${not} still shown`}`)
          sheet.push([name, async () => {
            if (n === SHEET_CONTRAST[0]) await rpc('settingsSet', { ...set, design: look, theme, themeAuto: false }), await size(1440, 900), await contrast(true)
            if (n === 'projects') return back()
            return go?.()
          }, async () => (await shown(want)) && !(await shown(not))])
        }
    for (const [wd, h, pages] of [[1440, 900, SHEET_PAGES], [390, 844, SHEET_PHONE]] as const)
      for (const look of looks)
        for (const theme of themes)
          for (const n of pages) {
            const [, go] = steps.find(x => x[0] === n)!
            const first = n === pages[0]
            const name = `${look}-${theme}-${wd < 500 ? 'phone-' : ''}${n}`
            const { want, not } = sheetSel(n, wd < 500)!
            sheetWhy.set(name, async () => `${n}${wd < 500 ? ' (phone)' : ''} in ${look}, ${theme}: ${!(await shown(want)) ? `no ${want} shown` : `${not} still shown`}`)
            sheet.push([name, async () => {
              if (first) await rpc('settingsSet', { ...set, design: look, theme, themeAuto: false }), await size(wd, h), await contrast(false)
              if (n === 'projects') return back()
              return go?.()
            }, async () => (await shown(want)) && !(await shown(not))])
          }
  }
  // the sheet's layout facts, a report: text cut short where it doesn't fit (text-overflow: clip, its own words wider
  // than its box; a scroller's not), and what reaches past the window's sides unclipped; 20 of each at most
  // M4: and a page's own layout rules broken (layout): a phone's Reader box whose field is under 80% of its width
  const facts = () => js<{ clipped: string[]; over: string[]; layout: string[] }>(`(() => {
    const name = e => e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\\s+/).slice(0, 2).join('.') : '')
    const clipped = [], over = []
    const shut = e => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) if (getComputedStyle(a).overflowX !== 'visible') return true; return false } // clipped on the way: not seen past the side
    for (const e of document.querySelectorAll('body *')) {
      if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue
      const cs = getComputedStyle(e), r = e.getBoundingClientRect()
      const words = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())
      if (words && cs.textOverflow === 'clip' && !/auto|scroll/.test(cs.overflowX) && e.scrollWidth > e.clientWidth + 1) clipped.push(name(e))
      if (r.width && (r.right > innerWidth + 1 || r.left < -1) && !shut(e)) over.push(name(e))
    }
    const layout = []
    for (const b of document.querySelectorAll('.narrow .rd-box')) {
      const t = b.querySelector(':scope > textarea'), cs = getComputedStyle(b), inner = b.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
      const pct = t && inner > 0 ? Math.round((t.getBoundingClientRect().width / inner) * 100) : 100
      if (pct < 80) layout.push("the Reader box's field: " + pct + '% of its width (80% at least)')
    }
    // M5: a phone's status bar: each item inside the bar and its capsule (none cut mid-icon at their edges)
    for (const bar of document.querySelectorAll('.narrow .status')) for (const e of bar.querySelectorAll('button, .warn')) {
      const r = e.getBoundingClientRect(), box = (e.parentElement.closest('.sb-group') ?? bar).getBoundingClientRect()
      if (r.width && getComputedStyle(e).visibility !== 'hidden' && (r.right > box.right + 1 || r.left < box.left - 1)) layout.push('the status bar: ' + name(e) + ' cut at its edge')
    }
    // U8: Review's file list head (.fr-viewed) wraps: nothing in it, nor it, wider than its box (Mark all viewed cut to Mar)
    for (const v of document.querySelectorAll('.fr-viewed')) for (const e of [v, ...v.children]) if (!e.classList.contains('grow') && e.scrollWidth > e.clientWidth + 1) layout.push("Review's file list head: " + name(e) + ' ' + (e.scrollWidth - e.clientWidth) + 'px past its width')
    return { clipped: [...new Set(clipped)].slice(0, 20), over: [...new Set(over)].slice(0, 20), layout }
  })()`)
  // after every step: a control drawn past the card it's in, or over the one beside it (Settings' Quiet and Try were), in
  // sight, or cut in half by its box. Not one placed there (absolute: a badge, a card's ×) nor one a scroller cuts
  const sticks = () => js<string[]>(`(() => {
    const seen = e => e.checkVisibility({ visibilityProperty: true, opacityProperty: true })
    const name = e => e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\\s+/).slice(0, 2).join('.') : '') + ' "' + (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30) + '"'
    const set = (e) => /absolute|fixed|sticky/.test(getComputedStyle(e).position)
    const out = new Set()
    const all = [...document.querySelectorAll('button, select, input, textarea')].filter(e => !e.closest('.xterm, svg, .react-flow') && seen(e) && e.getBoundingClientRect().width > 0)
    for (const e of all) {
      const r = e.getBoundingClientRect()
      for (let p = e.parentElement, c = e; p && p !== document.body; c = p, p = p.parentElement) {
        if (set(c)) break
        const cs = getComputedStyle(p), b = p.getBoundingClientRect()
        // cut by its box: half a button in sight (a scroller's, or one wholly out of it, isn't)
        if (/hidden|clip/.test(cs.overflowX) && r.left < b.right - 4 && r.right > b.right + 4) out.add(name(e) + ' cut ' + Math.round(r.right - b.right) + 'px by ' + name(p).split(' "')[0])
        if (cs.overflowX !== 'visible') break
        if (cs.display === 'contents' || cs.display === 'inline' || !(parseFloat(cs.borderRightWidth) > 0 && cs.borderRightStyle !== 'none')) continue
        const by = Math.round(Math.max(r.right - b.right, b.left - r.left))
        if (by > 1) out.add(name(e) + ' ' + by + 'px past ' + name(p).split(' "')[0])
        break
      }
      for (let n = e.nextElementSibling; n; n = n.nextElementSibling) {
        if (!n.matches('button, select, input, textarea') || !seen(n) || set(e) || set(n)) continue
        const q = n.getBoundingClientRect(), w = Math.min(r.right, q.right) - Math.max(r.left, q.left), h = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top)
        if (w > 3 && h > 3) out.add(name(e) + ' over ' + name(n) + ' by ' + Math.round(w) + 'px')
      }
    }
    return [...out].slice(0, 10)
  })()`)
  // U170: after every step: nothing of the window's frame can scroll (the document, or a box that fills the window and
  // hides what's past it): a focus or a scrollIntoView then moves the whole window up, a bare band under its status bar
  const shifts = () => js<string[]>(`(() => {
    const d = document.scrollingElement
    const name = e => e === d ? 'the document' : e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\\s+/).slice(0, 2).join('.') : '')
    const big = [...document.querySelectorAll('body, body *')].filter(e => e.scrollHeight > e.clientHeight && e.clientHeight >= innerHeight * 0.6 && e.clientWidth >= innerWidth * 0.4 && /hidden/.test(getComputedStyle(e).overflowY) && !e.closest('.react-flow'))
    const out = []
    for (const e of [d, ...big]) {
      const was = e.scrollTop
      e.scrollTop = 1e6
      const by = Math.round(e.scrollTop)
      e.scrollTop = was
      if (by > 0 || was > 0) out.push(name(e) + ' scrolls ' + by + 'px' + (e === d ? ' (' + [...document.querySelectorAll('body *')].filter(x => x.getBoundingClientRect().bottom > innerHeight + 1 && x.offsetParent && x.offsetParent.getBoundingClientRect().bottom <= innerHeight + 1 && getComputedStyle(x).position === 'absolute').slice(0, 6).map(x => name(x) + ' in ' + name(x.offsetParent) + ' <' + name(x.parentElement) + '>').join(', ') + ')' : ''))
    }
    return out
  })()`)
  const out: { name: string; ok: boolean; ms: number; why?: string; again?: string /* it failed first, for this, then ran once more */; facts?: { clipped: string[]; over: string[]; layout: string[] } }[] = []
  // E8: the page's start to its first sidebar row painted (main.tsx' mark): what a lazy page saves shows here
  const first = await js<number>("performance.getEntriesByName('laki-sidebar')[0]?.startTime ?? -1").catch(() => -1)
  if (!process.env.LAKI_SMOKE_FIRST) out.push({ name: 'first-row', ok: first >= 0, ms: Math.round(first), ...(first < 0 && { why: 'no laki-sidebar mark' }) }) // Welcome has no row
  const only = process.env.LAKI_UI_STEPS ? new RegExp(process.env.LAKI_UI_STEPS) : undefined // the walk's steps named so alone, while you write one
  for (const [i, [name, go, sel]] of (process.env.LAKI_SMOKE_FIRST ? firstRun : sheet.length ? sheet : readme.length ? readme : only ? steps.filter(x => only.test(x[0])) : steps).entries()) {
    if (process.platform !== 'darwin' && /(^|-)pdf-\w+$/.test(name)) {
      out.push({ name, ok: true, ms: 0, why: 'skipped: macOS draws the PDF' })
      continue
    }
    const began = Date.now()
    const png = join(dir, sheet.length ? `${name}.png` : `${String(i + 1).padStart(2, '0')}-${name}.png`)
    const tried = async () => {
      const at = Date.now()
      const seen = errors.length
      let why: string | undefined
      try {
        await go?.()
        const ok = () => (typeof sel === 'string' ? has(sel) : sel())
        while (!(await ok()) && !(await has('.boom')) && Date.now() - at < 8000) await new Promise(r => setTimeout(r, 100))
        if (await has('.boom')) why = `the page threw: ${await js<string>("document.querySelector('.boom')?.textContent?.slice(0, 200) ?? ''")}`
        else if (!(await ok())) why = (await sheetWhy.get(name)?.()) ?? (typeof sel === 'string' ? `no ${sel} after 8 s` : 'not done after 8 s')
        else if (errors.length > seen) why = `console: ${errors.slice(seen).join(' | ').slice(0, 300)}`
        else if (/^readme-(needs|check|phone)/.test(name)) why = await leftovers().then(bad => bad && `it shows "${bad}"`)
      } catch (e) {
        why = (e as Error).message
      }
      await new Promise(r => setTimeout(r, 250)) // drawn
      writeFileSync(png, (await w.webContents.capturePage()).toPNG()) // a failed one's too: what it showed
      // one on its way in (a spring, a page half drawn) is where it belongs a moment later
      if (!why && !sheet.length && (await sticks().catch(() => [])).length) await nap(500), (why = (await sticks().catch(() => [])).join('; ') || undefined)
      if (!why && !sheet.length) why = (await shifts().catch(() => [])).join('; ') || undefined
      return why
    }
    let why = await tried()
    // E153: a step that failed once more, where it stands, as test:release runs a failed test file again (the sheet's only
    // look): failed twice, it fails the walk. Its first picture stays as <n>-<name>-first.png
    const again = sheet.length ? undefined : why
    if (again) renameSync(png, png.replace(/\.png$/, '-first.png')), await nap(1000), (why = await tried())
    out.push({ name, ok: !why, ms: Date.now() - began, ...(why && { why }), ...(again && { again }), ...(sheet.length && { facts: await facts().catch(() => undefined) }) })
    writeFileSync(join(dir, 'result.json'), JSON.stringify(out, null, 2)) // so far: a window killed midway shows where
    if (/(^|-)(palette|palette-setting|get-started|ship-sheet)$/.test(name)) await key('Escape')()
  }
  writeFileSync(join(dir, 'result.json'), JSON.stringify(out, null, 2))
  writeFileSync(join(dir, 'done'), '') // every step ran: a window quit midway exits 0 without it (ui-smoke.ts)
  app.exit(out.every(s => s.ok) ? 0 : 1)
}
// R2: the main process's own log, <data>/app.log (rotated as daemon.log is): what went wrong here used to leave no
