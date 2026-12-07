// docs/release-notes.md's one import site: a chunk of its own, loaded only when shown (App.tsx' What's new card,
// Settings › Release notes and its ⌘K item), never in the first load or the Settings chunk (npm run size)
export const releaseNotes = (): Promise<string> => import('../../../docs/release-notes.md?raw').then(m => m.default)
