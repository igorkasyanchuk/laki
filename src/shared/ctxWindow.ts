// R17: a model's context window, for a bot's Fresh chat at its % (botWork.ts botRotate). C3: models.dev's (models.json,
// npm run prices: dated, never fetched by the app) by its id, else that id without a provider's prefix (openrouter's
// anthropic/…), with a dot between digits as a dash too (its claude-sonnet-5.5 is the table's claude-sonnet-5-5); then
// by its name: a [1m] or 1M one, a size its name says (an endpoint's or a local model's: …-32k, :128k); then (A92) a
// version the table lacks: its family's newest it has that isn't newer; then gemini's and gpt-4.1's 1M, grok-4-fast's
// 2M, grok's 256k, gpt-5's and codex's 400k, else 200k (claude's)
import MODELS from './models.json' with { type: 'json' }

export const MODEL_IDS = Object.keys(MODELS.models)

const TABLE = MODELS.models as Record<string, { ctx: number }>
const known = (id: string) => (Object.hasOwn(TABLE, id) ? TABLE[id].ctx : undefined)
export const modelsDate = (): string => MODELS.date
// C33: what the table or the model's own name says, none when it'd be a guess by its family (the model menu's line)
export function ctxSaid(model = ''): number | undefined {
  const id = model.slice(model.lastIndexOf('/') + 1)
  return known(model) ?? known(id) ?? known(dashed(id)) ?? sizeNamed(model)
}
const dashed = (id: string) => id.toLowerCase().replace(/(\d)\.(?=\d)/g, '$1-')
// a size its name itself says
export function sizeNamed(model = ''): number | undefined {
  const m = model.toLowerCase()
  if (/\[1m\]|(^|[-_:/.])1m($|[-_:/.])/.test(m)) return 1e6
  const k = /(?:^|[-_:/.])(\d{2,4})k(?:$|[-_:/.])/.exec(m)
  if (k) return Number(k[1]) * 1e3
}
// an id's family and version: claude-sonnet-5-7 is claude-sonnet-# at 5.7, gpt-6.3-astra gpt-#-astra at 6.3; a date is none
const VERSION = /(?:^|-)(\d{1,2}(?:-\d{1,2})*)(?=-|$)/
function familyOf(id: string) {
  const m = dashed(id).replace(/-\d{6,8}$/, '')
  const v = VERSION.exec(m)?.[1]
  return v ? { family: m.replace(v, '#'), at: v.split('-').map(Number) } : undefined
}
const older = (a: number[], b: number[]) => (i => (i < 0 ? 0 : (a[i] ?? 0) - (b[i] ?? 0)))(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => i).findIndex(i => (a[i] ?? 0) !== (b[i] ?? 0)))
const FAMILIES = Object.entries(TABLE).flatMap(([id, { ctx }]) => (f => (f ? [{ ...f, ctx }] : []))(familyOf(id)))
// what the table says of it, its name, or its family: none for one Laki knows nothing of
export function ctxKnown(model = ''): number | undefined {
  const said = ctxSaid(model)
  if (said) return said
  const f = familyOf(model.slice(model.lastIndexOf('/') + 1))
  return f && FAMILIES.filter(x => x.family === f.family && older(x.at, f.at) <= 0).sort((a, b) => older(b.at, a.at))[0]?.ctx
}
export function ctxWindow(model = ''): number {
  const said = ctxKnown(model)
  if (said) return said
  const m = model.toLowerCase()
  if (/grok-4[.-]?\d*-fast/.test(m)) return 2e6
  if (/gemini|gpt-4\.1/.test(m)) return 1e6
  if (/grok/.test(m)) return 256e3
  if (/gpt-5|codex/.test(m)) return 400e3
  return 200e3
}
