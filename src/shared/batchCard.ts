// A bot's batch card (botBatch.ts batchPick; its act's text: the batch's id, <id>:held, <id>:reduce), what each of its
// options needs: 'answer' (Cancel), 'full' (run, run again, reduce: an answer-only phone can't), 'mac' (Allow the
// changes: files past its plan are seen and taken on the Mac). gates.ts and rpcGates.ts refuse it; this only hides it. A held
// batch's push is apart (M42, botBatch.ts phoneDo): its Retry and Reduce work at Answer, on purpose
export type BatchNeeds = 'answer' | 'full' | 'mac'
export function batchNeeds(text: string | undefined, n: number): BatchNeeds {
  const held = text?.split(':')[1]
  return n === 2 ? 'answer' : held && n === (held === 'reduce' ? 1 : 3) ? 'mac' : 'full'
}
// whether a window may pick it: bridge (the app's own), answerOnly (a phone's level)
export const batchMay = (text: string | undefined, n: number, bridge: boolean, answerOnly: boolean) => (w => w === 'answer' || bridge || (w === 'full' && !answerOnly))(batchNeeds(text, n))
