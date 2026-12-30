// B40: a bot's chat in a window of its own over every app (main/botWindow.ts): when it hides and where it opens
type Rect = { x: number; y: number; width: number; height: number }
export type BotAt = Rect & { open?: boolean } // open: it was out at quit
export const BOT_WIN = { width: 420, height: 560, minWidth: 320, minHeight: 280 }
// hidden while an app window in front shows that bot's chat (two of one chat beside each other), back as you leave it
export const botHides = (bot: string, wins: { focused: boolean; bot?: string }[]) => wins.some(w => w.focused && w.bot === bot)
// as it was left when enough of it is on a screen that's there now (one unplugged: nothing, macOS's own place), no bigger
// than that screen; at: dropped there by a drag, its head under the pointer
export function botPlace(areas: Rect[], was?: Partial<Rect>, at?: { x: number; y: number }): Rect | undefined {
  const size = { width: Math.max(BOT_WIN.minWidth, was?.width ?? BOT_WIN.width), height: Math.max(BOT_WIN.minHeight, was?.height ?? BOT_WIN.height) }
  const r = at ? { x: at.x - size.width / 2, y: at.y - 14, ...size } : was && [was.x, was.y, was.width, was.height].every(Number.isFinite) ? { x: was.x!, y: was.y!, ...size } : undefined
  if (!r) return
  const on = (a: Rect) => [Math.min(r.x + r.width, a.x + a.width) - Math.max(r.x, a.x), Math.min(r.y + r.height, a.y + a.height) - Math.max(r.y, a.y)]
  const a = areas.filter(a => on(a)[0] >= 100 && on(a)[1] >= (at ? 1 : 50)).sort((x, y) => on(y)[0] * on(y)[1] - on(x)[0] * on(x)[1])[0]
  if (!a) return
  const [width, height] = [Math.min(r.width, a.width), Math.min(r.height, a.height)]
  const fit = (v: number, lo: number, room: number) => Math.round(Math.min(Math.max(v, lo), lo + room))
  return { x: fit(r.x, a.x, a.width - width), y: fit(r.y, a.y, a.height - height), width, height }
}
