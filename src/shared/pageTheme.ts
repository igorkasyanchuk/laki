// V26: a bot's HTML page (botWork.ts botPageHttp) in the app's colors: the frame's address has them (BotPage.tsx), each
// checked here, for a <style> put before the page's own, so the page's always win. --laki-bg, -panel, -fg, -muted, -accent
// and -border for any page; the colors themselves (and dark form controls, scrollbars) only for one with no background
// of its own (ownBackground: the page's, not a button's), or that uses them: another keeps the white page and black text it
// was made on. Pure: test/bot-page.test.ts
const COLORS = ['bg', 'panel', 'fg', 'muted', 'accent', 'border'] as const
export type PageColors = Record<(typeof COLORS)[number], string> & { scheme: 'light' | 'dark' }
export const pageQuery = (c: PageColors) => `?${new URLSearchParams(c)}`

// V34: a background on the whole page: html, body, :root or * in a <style>, either tag's own style or bgcolor. Comments, a
// --background variable and a background taken off (none, transparent) don't count. ponytail: a linked stylesheet's isn't
// seen, nor one a script sets
const BG = /(?:^|[;\s])background(?:-color|-image)?\s*:(?!\s*(?:none|transparent|inherit|initial|unset|revert)\s*(?:[;!]|$))/i
const WHOLE = /^(?:html|body|:root|\*)(?:[.#:[][^\s>+~]*)?$/i
export function ownBackground(html: string): boolean {
  const page = html.replace(/<!--[\s\S]*?-->/g, '')
  for (const [tag] of page.matchAll(/<(?:html|body)\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi)) {
    const style = /\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag)
    if (/\sbgcolor\s*=/i.test(tag) || BG.test(style?.[1] ?? style?.[2] ?? '')) return true
  }
  const css = [...page.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1]).join('\n').replace(/\/\*[\s\S]*?\*\//g, '')
  return [...css.matchAll(/([^{};]+)\{([^{}]*)\}/g)].some(([, sel, rules]) => BG.test(rules) && sel.split(',').some(s => WHOLE.test(s.trim().split(/[\s>+~]+/).at(-1) ?? '')))
}

export function themedPage(html: string, query: URLSearchParams): string {
  const vars = COLORS.flatMap(k => (v => (v && /^#[0-9a-fA-F]{3,8}$/.test(v) ? [`--laki-${k}:${v}`] : []))(query.get(k)))
  const scheme = ['light', 'dark'].includes(query.get('scheme') ?? '') && query.get('scheme')
  if (vars.length !== COLORS.length || !scheme) return html // a whole theme or none: no text color without its background
  const own = !html.includes('--laki-') && ownBackground(html)
  const css = `<style>:root{${own ? '' : `color-scheme:${scheme};`}${vars.join(';')}}${own ? '' : 'html{background:var(--laki-bg);color:var(--laki-fg)}a{color:var(--laki-accent)}'}</style>`
  return intoHead(html, css)
}
// before anything of the page's own: in its <head>, else after <html> or its doctype (before that, the page would be
// drawn in quirks mode)
export function intoHead(html: string, what: string): string {
  const at = [/<head(?:\s[^>]*)?>/i, /<html(?:\s[^>]*)?>/i, /^\s*<!doctype[^>]*>/i].map(r => r.exec(html)).find(m => m)
  const i = at ? at.index + at[0].length : 0
  return html.slice(0, i) + what + html.slice(i)
}
