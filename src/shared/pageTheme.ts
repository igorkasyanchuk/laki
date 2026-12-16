// V26: a bot's HTML page (botWork.ts botPageHttp) in the app's colors: the frame's address has them (BotPage.tsx), each
// checked here, for a <style> put before the page's own, so the page's always win. --laki-bg, -panel, -fg, -muted, -accent
// and -border for any page; the colors themselves (and dark form controls, scrollbars) only for one with no background
// of its own, or that uses them: another keeps the white page and black text it was made on. Pure: test/bot-page.test.ts
const COLORS = ['bg', 'panel', 'fg', 'muted', 'accent', 'border'] as const
export type PageColors = Record<(typeof COLORS)[number], string> & { scheme: 'light' | 'dark' }
export const pageQuery = (c: PageColors) => `?${new URLSearchParams(c)}`

export function themedPage(html: string, query: URLSearchParams): string {
  const vars = COLORS.flatMap(k => (v => (v && /^#[0-9a-fA-F]{3,8}$/.test(v) ? [`--laki-${k}:${v}`] : []))(query.get(k)))
  const scheme = ['light', 'dark'].includes(query.get('scheme') ?? '') && query.get('scheme')
  if (vars.length !== COLORS.length || !scheme) return html // a whole theme or none: no text color without its background
  const own = /\bbackground(?:-color|-image)?\s*:|\bbgcolor\s*=/i.test(html) && !html.includes('--laki-')
  const css = `<style>:root{${own ? '' : `color-scheme:${scheme};`}${vars.join(';')}}${own ? '' : 'html{background:var(--laki-bg);color:var(--laki-fg)}a{color:var(--laki-accent)}'}</style>`
  // in its <head>, else after <html> or its doctype (before that, the page would be drawn in quirks mode)
  const at = [/<head(?:\s[^>]*)?>/i, /<html(?:\s[^>]*)?>/i, /^\s*<!doctype[^>]*>/i].map(r => r.exec(html)).find(m => m)
  const i = at ? at.index + at[0].length : 0
  return html.slice(0, i) + css + html.slice(i)
}
