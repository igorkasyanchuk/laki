// R17: a model's context window, for a bot's Fresh chat at its % (botWork.ts botRotate). C3: models.dev's (models.json,
// npm run prices: dated, never fetched by the app) by its id, else that id without a provider's prefix (openrouter's
// anthropic/…); then by its name: a [1m] or 1M one, a size its name says (an endpoint's or a local model's: …-32k,
// :128k), gemini's and gpt-4.1's 1M, grok-4-fast's 2M, grok's 256k, gpt-5's and codex's 400k, else 200k (claude's)
import MODELS from './models.json' with { type: 'json' }

const TABLE = MODELS.models as Record<string, { ctx: number }>
const known = (id: string) => (Object.hasOwn(TABLE, id) ? TABLE[id].ctx : undefined)
export const modelsDate = (): string => MODELS.date
// C33: what the table or the model's own name says, none when it'd be a guess by its family (the model menu's line)
export function ctxSaid(model = ''): number | undefined {
  const own = known(model) ?? known(model.slice(model.lastIndexOf('/') + 1))
  if (own) return own
  const m = model.toLowerCase()
  if (/\[1m\]|(^|[-_:/.])1m($|[-_:/.])/.test(m)) return 1e6
  const k = /(?:^|[-_:/.])(\d{2,4})k(?:$|[-_:/.])/.exec(m)
  if (k) return Number(k[1]) * 1e3
}
export function ctxWindow(model = ''): number {
  const said = ctxSaid(model)
  if (said) return said
  const m = model.toLowerCase()
  if (/grok-4[.-]?\d*-fast/.test(m)) return 2e6
  if (/gemini|gpt-4\.1/.test(m)) return 1e6
  if (/grok/.test(m)) return 256e3
  if (/gpt-5|codex/.test(m)) return 400e3
  return 200e3
}
