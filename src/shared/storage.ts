// F14: one storage convention ($LAKI_STORAGE_FOLDER, a workspace's): its folders, the kinds of what's in them, who writes
// them and how they're tidied. kindOf: what an artifact is (artifacts.ts' list, count and pick; storage.ts' tidy and
// full); storageNote: what agents are told (core.ts STORAGE_NOTE, the skill). No imports from the daemon
// ponytail: no migration: a file already loose in the folder (or an older folder's) gets its kind by its extension
export const KINDS = {
  screenshots: ['png', 'jpg', 'jpeg', 'webp'],
  recordings: ['mp4', 'mov', 'webm', 'gif'],
  reports: ['html', 'htm', 'md', 'markdown', 'pdf'],
  data: ['csv', 'tsv', 'json', 'ndjson', 'xlsx', 'sqlite', 'db'],
} as const
export type ArtKind = keyof typeof KINDS | 'other' | 'laki' | 'scratch'
export const LAKI_OWN = ['proof', 'briefs', 'flows', 'chats'] // Laki's own folders (the Proof card, briefs, recorded flows, kept chats)
export const LAKI_FILES = ['canvas.html']
export const SCRATCH = 'scratch' // an agent's generators, temporary scripts and in-between files: never shown, gone after SCRATCH_DAYS
export const SCRATCH_DAYS = 7

// the first segment when it's a known folder, else the extension, else other
export function kindOf(path: string): ArtKind {
  const segs = path.split(/[\\/]+/).filter(s => s && s !== '.')
  const first = (segs[0] ?? '').toLowerCase()
  if (segs.length > 1) {
    if (LAKI_OWN.includes(first)) return 'laki'
    if (first === SCRATCH) return 'scratch'
    if (Object.hasOwn(KINDS, first)) return first as keyof typeof KINDS
  } else if (LAKI_FILES.includes(first)) return 'laki'
  const name = (segs.at(-1) ?? '').toLowerCase()
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : ''
  for (const [k, exts] of Object.entries(KINDS)) if ((exts as readonly string[]).includes(ext)) return k as keyof typeof KINDS
  return 'other'
}
// the user's: what the status bar counts, the pick offers, a full folder has
export const counted = (path: string) => (k => k !== 'laki' && k !== 'scratch')(kindOf(path))

// what agents are told (every start note, the laki skill): under 1,600 characters
export const storageNote = () =>
  `$LAKI_STORAGE_FOLDER (when set): this workspace's own folder, outside the repo, for what you make for the user to keep; every tab of the workspace shares it, and Laki shows it as the workspace's Artifacts. Save there when the user asks for such files or mentions it: \
${Object.entries(KINDS).map(([k, e]) => `\`${k}/\` (${e.join(', ')})`).join(', ')}, or a task's own subfolder (\`review-1234/\`). Lowercase names with dashes, no dates in a name; a new version goes over the old one. \`${SCRATCH}/\`: generators, temporary scripts, in-between files (never shown, gone after ${SCRATCH_DAYS} days). Never write into ${LAKI_OWN.map(f => `\`${f}/\``).join(', ')} (Laki's own). \
Whatever you publish for the user (a Claude artifact, a deployed site, a gist, a hosted page or file) gets a link there, without being asked: give its link in your last answer, as \`[a few words](link)\`, and Laki keeps Claude artifacts and sites on the usual hosts (vercel.app, netlify.app, pages.dev, github.io, gists…) on its own; \
anything else, save yourself as \`<a few words>.url\` holding \`[InternetShortcut]\` and, on the next line, \`URL=<the link>\` (\`printf '[InternetShortcut]\\nURL=%s\\n' "<link>" > "$LAKI_STORAGE_FOLDER/<a few words>.url"\`): https, or \`file:///<path>\` for a page you made on this Mac outside the folder. \
Laki files it with the workspace's links (the file goes; its name is the link's title), lists links first and opens them in the browser.`
