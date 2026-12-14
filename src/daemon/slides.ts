// #8: a PowerPoint deck (.pptx) as slides for Files and the Artifacts gallery (fileRead's `slides`): the zip and its XML
// read as sheet.ts reads a workbook (its unzip, with the same inflate budget, and its one-pass walk, here into a small
// tree a part, NODES at most), in the same worker. Each slide's shapes where they sit (EMU), with their text (runs:
// size, bold, italic, color), fill and line; tables' cells; the deck's own pictures (data URLs, PICS_MAX in all);
// charts, SmartArt and other objects as labeled boxes. A placeholder with no place of its own takes its layout's, else
// its master's. Theme colors by name; their tints and shades (lumMod…) aren't applied. Refused: an encrypted deck or
// part, a part outside the deck (../, a URL), and an external link (never loaded: a labeled box). Pure:
// test/slides.test.ts
import { attr, unxml, unzip, walk } from './sheet.ts'

export type Run = { t: string; sz?: number; b?: true; i?: true; u?: true; color?: string }
export type Para = { runs: Run[]; align?: string; bullet?: true; lvl?: number }
export type SlideEl = { id: string; name: string; kind: 'shape' | 'table' | 'picture' | 'chart' | 'smartart' | 'object'; x: number; y: number; w: number; h: number; paras?: Para[]; fill?: string; line?: string; geom?: string; rows?: string[][]; src?: string; label?: string; ph?: string }
export type Slide = { n: number; els: SlideEl[]; bg?: string; ink?: string /* its text's color unless a run says */; cut?: true }
export type Deck = { w: number; h: number; slides: Slide[]; cut?: true }
export const SLIDES_MAX = 50 << 20 // the file
const SLIDES = 100
const ELS = 400 // a slide's shapes
const NODES = 200_000 // a part's tags
const PICS_MAX = 24 << 20 // pictures' bytes, in all

type X = { n: string; a: string; k: X[]; t: string }
function tree(xml: string): X {
  const root: X = { n: '', a: '', k: [], t: '' }
  const stack = [root]
  let count = 0
  walk(xml, (name, attrs, kind, text) => {
    const top = stack[stack.length - 1]
    if (text && top.n === 't') top.t += unxml(text) // a:t's words, the only text that shows
    if (kind === 'close') return void (stack.length > 1 && stack.pop())
    if (++count > NODES) return false
    const x: X = { n: name, a: attrs, k: [], t: '' }
    top.k.push(x)
    if (kind === 'open') stack.push(x)
  })
  return root
}
const kid = (x: X | undefined, n: string) => x?.k.find(k => k.n === n)
const at = (x: X | undefined, ...ns: string[]) => ns.reduce<X | undefined>((c, n) => kid(c, n), x)
const num = (x: X | undefined, a: string) => Number(attr(x?.a ?? '', a)) || 0
const find = (x: X, n: string): X | undefined => (x.n === n ? x : x.k.reduce<X | undefined>((f, k) => f ?? find(k, n), undefined))

// a part's name for a relationship's target, from the part that names it; null: outside the deck (../ past its root, a URL)
export function partOf(from: string, target: string): string | null {
  if (/^[a-z][\w+.-]*:/i.test(target) || target.includes('\\')) return null
  const parts = target.startsWith('/') ? [] : from.split('/').slice(0, -1)
  for (const s of target.replace(/^\/+/, '').split('/')) {
    if (s === '..') {
      if (!parts.length) return null
      parts.pop()
    } else if (s && s !== '.') parts.push(s)
  }
  return parts.join('/')
}

const SCHEME: Record<string, string> = { tx1: 'dk1', bg1: 'lt1', tx2: 'dk2', bg2: 'lt2' }
const PRESET: Record<string, string> = { black: '000000', white: 'FFFFFF', red: 'FF0000', green: '008000', blue: '0000FF', yellow: 'FFFF00', gray: '808080' }
const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp', svg: 'image/svg+xml' }

export function readSlides(buf: Buffer): Deck {
  if (buf.length >= 4 && buf.readUInt32BE(0) === 0xd0cf11e0) throw new Error('An encrypted deck (or a .ppt): open it in its app') // OLE: what a password-protected .pptx is
  const parts = unzip(buf)
  const trees = new Map<string, X>()
  const xml = (name: string) => trees.get(name) ?? (x => (trees.set(name, x), x))(tree(parts.get(name)?.().toString('utf8') ?? ''))
  type Rel = { part: string | null; type: string; external: boolean }
  const rels = (part: string) => {
    const out = new Map<string, Rel>()
    const slash = part.lastIndexOf('/')
    for (const r of xml(`${part.slice(0, slash + 1)}_rels/${part.slice(slash + 1)}.rels`).k.flatMap(k => k.k))
      if (r.n === 'Relationship') {
        const external = attr(r.a, 'TargetMode') === 'External'
        out.set(attr(r.a, 'Id'), { part: external ? null : partOf(part, attr(r.a, 'Target')), type: attr(r.a, 'Type').split('/').pop() ?? '', external })
      }
    return out
  }
  const pres = xml('ppt/presentation.xml')
  const root = kid(pres, 'presentation')
  if (!root) throw new Error('not a PowerPoint deck')
  const size = kid(root, 'sldSz')
  const w = num(size, 'cx') || 12192000
  const h = num(size, 'cy') || 6858000
  const presRels = rels('ppt/presentation.xml')
  const ids = kid(root, 'sldIdLst')?.k.filter(k => k.n === 'sldId') ?? []
  let pics = 0

  // the theme's colors by name (its master's theme)
  const themeOf = (master: string) => {
    const t = [...rels(master).values()].find(r => r.type === 'theme')?.part
    const scheme = t ? find(xml(t), 'clrScheme') : undefined
    const out = new Map<string, string>()
    for (const c of scheme?.k ?? []) {
      const v = c.k[0]
      const hex = v?.n === 'srgbClr' ? attr(v.a, 'val') : v?.n === 'sysClr' ? attr(v.a, 'lastClr') : ''
      if (/^[0-9a-f]{6}$/i.test(hex)) out.set(c.n, hex)
    }
    return out
  }
  const colorOf = (fill: X | undefined, theme: Map<string, string>) => {
    const c = fill?.k[0]
    if (!c) return undefined
    const v = attr(c.a, 'val')
    const hex = c.n === 'srgbClr' ? v : c.n === 'schemeClr' ? theme.get(SCHEME[v] ?? v) : c.n === 'sysClr' ? attr(c.a, 'lastClr') : c.n === 'prstClr' ? PRESET[v] : undefined
    return hex && /^[0-9a-f]{6}$/i.test(hex) ? `#${hex.toUpperCase()}` : undefined
  }
  // a layout's or master's placeholders' places: by idx, and by type
  const places = (part: string) => {
    const out = new Map<string, number[]>()
    const tree = at(xml(part), part.includes('slideMaster') ? 'sldMaster' : 'sldLayout', 'cSld', 'spTree')
    for (const sp of tree?.k ?? []) {
      const ph = at(sp, 'nvSpPr', 'nvPr', 'ph')
      const x = at(sp, 'spPr', 'xfrm')
      if (!ph || !x) continue
      const box = [num(kid(x, 'off'), 'x'), num(kid(x, 'off'), 'y'), num(kid(x, 'ext'), 'cx'), num(kid(x, 'ext'), 'cy')]
      if (attr(ph.a, 'idx')) out.set(`idx:${attr(ph.a, 'idx')}`, box)
      out.set(`type:${attr(ph.a, 'type') || 'body'}`, box)
    }
    return out
  }
  const placed = new Map<string, Map<string, number[]>>()
  const placesOf = (part: string) => placed.get(part) ?? (p => (placed.set(part, p), p))(places(part))
  const bgOf = (part: string, el: string, theme: Map<string, string>) => colorOf(at(xml(part), el, 'cSld', 'bg', 'bgPr', 'solidFill'), theme)

  const slides: Slide[] = []
  for (const [i, sid] of ids.slice(0, SLIDES).entries()) {
    const part = presRels.get(attr(sid.a, 'r:id'))?.part
    if (!part || !parts.has(part)) continue
    const sr = rels(part)
    const layout = [...sr.values()].find(r => r.type === 'slideLayout')?.part ?? undefined
    const master = layout ? ([...rels(layout).values()].find(r => r.type === 'slideMaster')?.part ?? undefined) : undefined
    const theme = master ? themeOf(master) : new Map<string, string>()
    const where = (ph: X) => {
      const keys = [attr(ph.a, 'idx') && `idx:${attr(ph.a, 'idx')}`, `type:${attr(ph.a, 'type') || 'body'}`, attr(ph.a, 'type') === 'ctrTitle' && 'type:title', attr(ph.a, 'type') === 'subTitle' && 'type:body'].filter(Boolean) as string[]
      for (const p of [layout, master]) for (const k of keys) if (p && placesOf(p).get(k)) return placesOf(p).get(k)
      return undefined
    }
    const els: SlideEl[] = []
    let cut = false
    // ox, oy, sx, sy: a group's children into the slide's space
    const walkTree = (list: X[], t: [number, number, number, number, number, number]) => {
      const [ox, oy, sx, sy, cx, cy] = t
      const map = (x: number, y: number, ww: number, hh: number) => [ox + (x - cx) * sx, oy + (y - cy) * sy, ww * sx, hh * sy]
      for (const s of list) {
        if (els.length >= ELS) return void (cut = true)
        const nv = s.k.find(k => k.n.startsWith('nv'))
        const c = kid(nv, 'cNvPr')
        const id = attr(c?.a ?? '', 'id') || String(els.length + 1)
        const name = attr(c?.a ?? '', 'name')
        const xf = s.n === 'graphicFrame' ? kid(s, 'xfrm') : at(s, s.n === 'grpSp' ? 'grpSpPr' : 'spPr', 'xfrm')
        const ph = at(nv, 'nvPr', 'ph')
        const box = xf ? [num(kid(xf, 'off'), 'x'), num(kid(xf, 'off'), 'y'), num(kid(xf, 'ext'), 'cx'), num(kid(xf, 'ext'), 'cy')] : ph ? where(ph) : undefined
        if (s.n === 'grpSp') {
          if (!xf) continue
          const ch = [num(kid(xf, 'chOff'), 'x'), num(kid(xf, 'chOff'), 'y'), num(kid(xf, 'chExt'), 'cx') || 1, num(kid(xf, 'chExt'), 'cy') || 1]
          const [gx, gy, gw, gh] = map(box![0], box![1], box![2], box![3])
          walkTree(s.k, [gx, gy, gw / ch[2], gh / ch[3], ch[0], ch[1]])
          continue
        }
        if (!box || !['sp', 'cxnSp', 'pic', 'graphicFrame'].includes(s.n)) continue
        const [x, y, ww, hh] = map(box[0], box[1], box[2], box[3])
        const el: SlideEl = { id, name, kind: 'shape', x, y, w: ww, h: hh, ...(ph && { ph: attr(ph.a, 'type') || 'body' }) }
        const sp = kid(s, 'spPr')
        if (sp && !kid(sp, 'noFill')) el.fill = colorOf(kid(sp, 'solidFill'), theme)
        if (sp) el.line = colorOf(at(sp, 'ln', 'solidFill'), theme)
        const geom = attr(kid(sp, 'prstGeom')?.a ?? '', 'prst')
        if (geom) el.geom = geom
        const body = kid(s, 'txBody')
        if (body) {
          const big = /title/i.test(el.ph ?? '') && el.ph !== 'subTitle'
          const listed = el.ph === 'body' || el.ph === 'obj' // a content placeholder: its master's bullets, unless buNone
          el.paras = body.k
            .filter(p => p.n === 'p')
            .map(p => {
              const pPr = kid(p, 'pPr')
              const runs: Run[] = []
              for (const r of p.k)
                if (r.n === 'br') runs.push({ t: '\n' })
                else if (r.n === 'r' || r.n === 'fld') {
                  const rp = kid(r, 'rPr')
                  const sz = num(rp, 'sz') || num(kid(p, 'endParaRPr'), 'sz')
                  const color = colorOf(kid(rp, 'solidFill'), theme)
                  runs.push({ t: kid(r, 't')?.t ?? '', ...(sz ? { sz: sz / 100 } : big ? { sz: 40 } : el.ph ? { sz: 28 } : {}), ...(attr(rp?.a ?? '', 'b') === '1' && { b: true }), ...(attr(rp?.a ?? '', 'i') === '1' && { i: true }), ...(/^(sng|dbl)/.test(attr(rp?.a ?? '', 'u')) && { u: true }), ...(color && { color }) })
                }
              const align = attr(pPr?.a ?? '', 'algn')
              const lvl = num(pPr, 'lvl')
              return { runs, ...(align && { align }), ...(kid(pPr, 'buChar') || kid(pPr, 'buAutoNum') || (listed && !kid(pPr, 'buNone')) ? { bullet: true as const } : {}), ...(lvl && { lvl }) }
            })
          if (!el.paras.some(p => p.runs.some(r => r.t.trim()))) delete el.paras
        }
        if (s.n === 'pic') {
          const blip = at(s, 'blipFill', 'blip')
          const r = sr.get(attr(blip?.a ?? '', 'r:embed') || attr(blip?.a ?? '', 'r:link'))
          const ext = r?.part?.split('.').pop()?.toLowerCase() ?? ''
          el.kind = 'picture'
          if (r?.external) el.label = 'A linked picture: not loaded'
          else if (!r?.part) el.label = r ? 'A picture outside the deck: refused' : 'A missing picture'
          else if (!MIME[ext]) el.label = `A picture Laki can't draw (${ext.toUpperCase() || 'unknown'})`
          else {
            const bytes = parts.get(r.part)?.()
            if (!bytes) el.label = 'A missing picture'
            else if (pics + bytes.length > PICS_MAX) el.label = 'A picture past what a preview holds'
            else (pics += bytes.length), (el.src = `data:${MIME[ext]};base64,${bytes.toString('base64')}`)
          }
        } else if (s.n === 'graphicFrame') {
          const data = at(s, 'graphic', 'graphicData')
          const uri = attr(data?.a ?? '', 'uri')
          const tbl = kid(data, 'tbl')
          if (tbl) {
            el.kind = 'table'
            el.rows = tbl.k.filter(r => r.n === 'tr').slice(0, 60).map(r => r.k.filter(c => c.n === 'tc').slice(0, 30).map(c => (kid(c, 'txBody')?.k ?? []).filter(p => p.n === 'p').map(p => p.k.map(r => kid(r, 't')?.t ?? '').join('')).join('\n')))
          } else if (uri.endsWith('/chart')) (el.kind = 'chart'), (el.label = 'Chart')
          else if (uri.endsWith('/diagram')) (el.kind = 'smartart'), (el.label = 'SmartArt')
          else (el.kind = 'object'), (el.label = 'An object')
        }
        els.push(el)
      }
    }
    walkTree(at(xml(part), 'sld', 'cSld', 'spTree')?.k ?? [], [0, 0, 1, 1, 0, 0])
    const bg = bgOf(part, 'sld', theme) ?? (layout && bgOf(layout, 'sldLayout', theme)) ?? (master && bgOf(master, 'sldMaster', theme)) ?? (theme.get('lt1') && `#${theme.get('lt1')}`)
    const ink = theme.get('dk1')
    slides.push({ n: i + 1, els, ...(bg && { bg }), ...(ink ? { ink: `#${ink}` } : {}), ...((cut as boolean) ? { cut: true as const } : {}) })
  }
  return { w, h, slides, ...(ids.length > SLIDES && { cut: true as const }) }
}
