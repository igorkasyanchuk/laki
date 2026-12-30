// Settings › Security › What's open: everything that can reach Laki from outside the window now, one row each, the
// riskiest first (open to anyone with the link, full access, bound to something, read only), then the most recently
// used. Each row's act closes it through the method its own page already calls, or opens the page where it's turned
// off when there's none (a profile that never asks). Nothing secret: no link, token, PIN or address beyond what those
// pages show (a tunnel by its port, a shared tab by its name). Not here: an SSH host, which can't reach Laki (its
// connection goes out from this Mac; its one forward binds localhost here, to reach the host). Pure: test/whats-open.test.ts
import { neverAsks, type Preset, type RemoteDevice, type Settings, type TelegramView, type View } from './types.ts'

export type OpenKind = 'remote' | 'device' | 'telegram' | 'client' | 'share' | 'tunnel' | 'profile'
export type OpenRisk = 'anyone' | 'full' | 'bound' | 'read'
export const RISK_WORDS: Record<OpenRisk, string> = { anyone: 'anyone with the link', full: 'full access', bound: 'bound', read: 'read only' }
const RANK: Record<OpenRisk, number> = { anyone: 0, full: 1, bound: 2, read: 3 }
// call: a daemon method and its params (ask: the question first); open: a Settings section
export type OpenCall = 'remoteStop' | 'remoteDeviceRm' | 'telegramSet' | 'clientRm' | 'shareStop' | 'tunnelStop'
export type OpenAct = { call: OpenCall; params?: Record<string, unknown>; label: string; ask?: string } | { open: string; label: string }
export type OpenRow = { id: string; kind: OpenKind; label: string; risk: OpenRisk; act: OpenAct; since?: number; lastUsed?: number; until?: number; unused?: true; notBound?: true }
// a trusted client as clientList gives it (not in the view)
export type OpenClient = { id: string; label: string; scopes: string[]; at: number; lastAt?: number; bind?: true; bound?: { name: string }; projects?: string[] }
export type OpenFrom = Pick<View, 'remote' | 'remoteDevices' | 'tabs' | 'workspaces'> & { telegram?: TelegramView; presets?: Preset[] }

export const UNUSED_AFTER = 30 * 86_400_000
const clientRisk = (c: OpenClient): OpenRisk => (c.bound || c.projects?.length ? 'bound' : c.scopes.length ? 'full' : 'read')

export function whatsOpen(v: OpenFrom, s: Pick<Settings, 'remoteLevel'> = {}, clients: OpenClient[] = [], now = Date.now()): OpenRow[] {
  const rows: OpenRow[] = []
  const devices = (v.remoteDevices ?? []).filter((d: RemoteDevice) => !d.until || d.until > now)
  if (v.remote)
    rows.push({
      id: 'remote',
      kind: 'remote',
      label: `${v.remote.open ? 'Remote access, for anyone with the link' : v.remote.via === 'lan' ? 'Remote access on your local network, with a PIN' : v.remote.via === 'tailscale' ? 'Remote access on your tailnet' : `Remote access for ${v.remote.mail || 'one email'}`}${!v.remote.via && !v.remote.host ? ' (quick tunnel: page not pinned)' : ''}`,
      risk: v.remote.open ? 'anyone' : (v.remote.level ?? s.remoteLevel) === 'answer' ? 'bound' : 'full',
      ...(devices.length && { lastUsed: Math.max(...devices.map(d => d.seenAt)) }),
      ...(v.remote.until && { until: v.remote.until }),
      act: { call: 'remoteStop', label: 'Stop', ask: 'Stop remote access? Every page and device it lets in is cut off at once.' },
    })
  for (const d of devices)
    rows.push({ id: `device:${d.id}`, kind: 'device', label: `Paired device: ${d.name}`, risk: d.level === 'answer' ? 'bound' : 'full', since: d.addedAt, lastUsed: d.seenAt, act: { call: 'remoteDeviceRm', params: { id: d.id }, label: 'Revoke' } })
  const tg = v.telegram
  if (tg?.token && tg.user && !tg.off)
    rows.push({
      id: 'telegram',
      kind: 'telegram',
      label: `Telegram${tg.bot ? ` @${tg.bot.username}` : ''}, paired with ${tg.user.name}`,
      risk: tg.level === 'control' ? 'full' : tg.level === 'notify' ? 'read' : 'bound',
      since: tg.user.at,
      act: { call: 'telegramSet', params: { unpair: true }, label: 'Unpair' },
    })
  for (const c of clients)
    rows.push({ id: `client:${c.id}`, kind: 'client', label: `Trusted client: ${c.label}`, risk: clientRisk(c), since: c.at, ...(c.lastAt && { lastUsed: c.lastAt }), ...(!c.bind && !c.bound && { notBound: true as const }), act: { call: 'clientRm', params: { id: c.id }, label: 'Revoke', ask: `Revoke ${c.label}? Its token stops working at once.` } })
  for (const t of v.tabs) if (t.share) rows.push({ id: `share:${t.id}`, kind: 'share', label: `Shared tab: ${t.name}`, risk: 'anyone', ...(t.share.until && { until: t.share.until }), act: { call: 'shareStop', params: { tab: t.id }, label: 'Stop sharing' } })
  for (const w of v.workspaces)
    for (const t of w.tunnels ?? [])
      rows.push({ id: `tunnel:${w.id}:${t.port}`, kind: 'tunnel', label: `Tunnel to localhost:${t.port} (${w.name || w.id})`, risk: t.mails?.length ? 'bound' : 'anyone', ...(t.until && { until: t.until }), act: { call: 'tunnelStop', params: { ws: w.id, port: t.port }, label: 'Stop' } })
  for (const p of v.presets ?? [])
    if (!p.off && p.agent !== 'command' && neverAsks(p.agent, p.perm, p.args)) rows.push({ id: `profile:${p.name}`, kind: 'profile', label: `Profile ${p.name}: never asks before it acts`, risk: 'full', act: { open: 'presets', label: 'Change it' } })
  for (const r of rows) if (r.lastUsed !== undefined ? now - r.lastUsed > UNUSED_AFTER : r.since !== undefined && (r.kind === 'client' || r.kind === 'device') && now - r.since > UNUSED_AFTER) r.unused = true
  return rows.sort((a, b) => RANK[a.risk] - RANK[b.risk] || (b.lastUsed ?? -1) - (a.lastUsed ?? -1))
}
