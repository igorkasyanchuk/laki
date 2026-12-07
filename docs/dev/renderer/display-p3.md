## Display P3

themes.ts `p3Sheet`, at the end of `applyTheme`: a `<style id="laki-p3">` with `@media (color-gamut: p3) { body { … } }`
setting `--accent`, `--running`, `--waiting`, `--done` and `--error` to `oklch()` values of the theme's own (color.ts
`p3Boost`: chroma up to 15%, as far as Display P3 holds it, lightness and hue kept). On `body`, so `css()` (it reads the
root: the terminal's theme, canvases) and `test/contrast.test.ts` keep the sRGB hex. Not for `OPAQUE_LOOKS` (flat and
bitmap looks: the sheet goes), and not the accent when you picked one in Settings (statuses only then). color.ts is pure
(`hexToOklch`, `oklchToHex`, `inP3`), tested in `test/units-more.test.ts`.
