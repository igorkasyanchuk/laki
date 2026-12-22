// U128: which of a list's page previews run by themselves, pure (AutoPages.tsx; test/page-auto.test.ts): the ones in sight,
// AUTO at most, the nearest the middle first. One you touched (its frame had the keyboard, or Open) runs till its Stop and
// takes none of that room; one you stopped waits for its Run
export const AUTO = 3
export type AutoCard = { k: string; far: number /* px from the viewport's middle */; seen: boolean /* in sight, in a tab, a page and a window that show */; touched?: boolean; stopped?: boolean }
export function autoLive(cards: readonly AutoCard[], max = AUTO): string[] {
  const go = cards.filter(c => !c.stopped)
  return [...go.filter(c => c.touched), ...go.filter(c => c.seen && !c.touched).sort((a, b) => a.far - b.far).slice(0, max)].map(c => c.k)
}
