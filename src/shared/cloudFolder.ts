// R381: who syncs a folder (iCloud Drive, Dropbox, Google Drive, OneDrive…), by its real path alone: a git repository there
// can lose files, renamed or sent away by the sync. ponytail: a Desktop or Documents folder iCloud syncs isn't told: its path
// is the usual one, and only an extended attribute says so, which node can't read without starting a tool
const NAMES: Record<string, string> = { GoogleDrive: 'Google Drive', ProtonDrive: 'Proton Drive', pCloud: 'pCloud' }
export function syncedBy(path: string, home: string): string | undefined {
  const h = home.replace(/\/+$/, '')
  if (!path.startsWith(`${h}/`)) return
  const [a, b, c] = path.slice(h.length + 1).split('/')
  if (a === 'Library' && b === 'Mobile Documents') return 'iCloud Drive'
  if (a === 'Library' && b === 'CloudStorage' && c) return ((name: string) => NAMES[name] ?? name)(c.split('-')[0]) // GoogleDrive-you@example.com, OneDrive-Work
  return /^Dropbox( \(.+\))?$/.test(a) ? 'Dropbox' : undefined
}
export const SYNC_RISK = 'Syncing can rename or remove files git needs. A folder outside it is safer.'
