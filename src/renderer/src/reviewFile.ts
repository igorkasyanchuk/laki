// #C1: a file to open in the Review tab (the status bar's conflicts list): kept until that workspace's Review shows it
// (FullReview reads it as its files come), and said by an event to one open already
export const reviewFile: { ws: string; path: string; n?: number /* U50: a line of it, lit */ } = { ws: '', path: '' }
export function reviewFileGo(ws: string, path: string, n?: number) {
  Object.assign(reviewFile, { ws, path, n })
  window.dispatchEvent(new CustomEvent('laki-review-file'))
}
// U44: the same for the side panel's Changes (a risk line on the island or an Inbox card): its file, opened and in sight.
// at: asked when; past CHANGES_FILE_MS it isn't waited for any more (a file not in those changes)
export const changesFile = { ws: '', path: '', at: 0 }
export const CHANGES_FILE_MS = 8000
export function changesFileGo(ws: string, path: string) {
  Object.assign(changesFile, { ws, path, at: Date.now() })
  window.dispatchEvent(new CustomEvent('laki-changes-file'))
}
