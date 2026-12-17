// Chromium's scroll calls return a Promise now (TypeScript's DOM types still say void): an effect that gives one back
// (useEffect(() => el.scrollIntoView())) hands React a cleanup that isn't a function, and the page falls over on its next
// run. Typed as they are, the typecheck refuses it
type Scrolled = Promise<void>
interface Element {
  scroll(options?: ScrollToOptions): Scrolled
  scroll(x: number, y: number): Scrolled
  scrollBy(options?: ScrollToOptions): Scrolled
  scrollBy(x: number, y: number): Scrolled
  scrollTo(options?: ScrollToOptions): Scrolled
  scrollTo(x: number, y: number): Scrolled
  scrollIntoView(arg?: boolean | ScrollIntoViewOptions): Scrolled
}
