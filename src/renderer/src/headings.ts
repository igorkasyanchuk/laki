// V95: a rendered document's headings, as drawn (Markdown's and Word's: .md), not from its source: for the Outline menu
// (MarkdownView.tsx outlineItems) and the list beside a page (docPage.tsx). level: from the shallowest there is, 0 on
export type Heading = { el: HTMLElement; level: number; text: string }
export function headingsOf(root: Pick<ParentNode, 'querySelectorAll'> | null | undefined): Heading[] {
  const all = [...(root?.querySelectorAll<HTMLElement>('.md :is(h1, h2, h3, h4, h5, h6)') ?? [])].flatMap(el => (t => (t ? [{ el, level: Number(el.tagName[1]), text: t }] : []))(el.textContent?.trim() ?? ''))
  const top = Math.min(...all.map(h => h.level))
  return all.map(h => ({ ...h, level: h.level - top }))
}
