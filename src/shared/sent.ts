// #4: what a send did, in words (laki send, laki_send)
// A66: an agent's message names its id, which a reply's re names (laki_inbox)
export const sentLine = (r: Parameters<typeof sentSaid>[0] & { id?: string }) => (w => (r.id ? `${w} (message ${r.id})` : w))(sentSaid(r))
function sentSaid(r: { sent?: boolean; steered?: boolean; interrupted?: boolean; queued?: number; over?: boolean; offline?: boolean; why?: string }) {
  if (r.offline) return `queued (${r.queued} waiting): this Mac is offline, so it goes as the network is back`
  if (r.over) return `queued (${r.queued} waiting): its workspace is over its spend cap, so it waits till you raise or remove it`
  if (r.interrupted) return r.sent ? 'interrupted its turn, then sent' : `interrupted its turn; queued (${r.queued} waiting): sent as its turn's end is seen`
  if (r.steered) return 'joined its running turn'
  if (r.sent) return 'sent'
  const ahead = (r.queued ?? 1) - 1
  return `queued, ${ahead ? `${ahead} ahead` : 'next'}: ${r.why && !/turn ends/.test(r.why) ? `${r.why}, sent once it can take it` : 'sent when its turn ends'}`
}
