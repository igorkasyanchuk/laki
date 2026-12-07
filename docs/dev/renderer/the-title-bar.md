### The title bar (main window)

The main window's material follows it (`visualEffectState: 'followWindow'`: inactive with the window, as macOS's own);
the floating panels' stay `active`. A double click on the tab bar's or a page head's empty room (ui.tsx `titleDbl`: not
on a control, a tab or a field) sends `titlebar-dblclick` (main, `from(e)`: the app window only), which does what
macOS's *Double-click a window's title bar to* says (`AppleActionOnDoubleClick`, guards.ts `dblClickAction`: Minimize,
None, else zoom); off a Mac, zoom. ponytail: the talk pill keeps its solid pill: vibrancy fills the window's rectangle,
and its 39px-round pill would show it as a frame.
