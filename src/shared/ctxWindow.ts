// R17: a model's context window by its name, for a bot's Fresh chat at its % (botWork.ts botRotate): a [1m] or 1M one,
// a size its name says (an endpoint's or a local model's: …-32k, :128k), gemini's and gpt-4.1's 1M, grok-4-fast's 2M,
// grok's 256k, gpt-5's and codex's 400k, else 200k (claude's, the default). ponytail: by its name, not a provider's list
export function ctxWindow(model = ''): number {
  const m = model.toLowerCase()
  if (/\[1m\]|(^|[-_:/.])1m($|[-_:/.])/.test(m)) return 1e6
  const k = /(?:^|[-_:/.])(\d{2,4})k(?:$|[-_:/.])/.exec(m)
  if (k) return Number(k[1]) * 1e3
  if (/grok-4[.-]?\d*-fast/.test(m)) return 2e6
  if (/gemini|gpt-4\.1/.test(m)) return 1e6
  if (/grok/.test(m)) return 256e3
  if (/gpt-5|codex/.test(m)) return 400e3
  return 200e3
}
